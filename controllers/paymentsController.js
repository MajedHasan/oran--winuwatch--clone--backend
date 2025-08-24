// backend/controllers/paymentsController.js
import Stripe from "stripe";
import checkoutNodeJssdk from "@paypal/checkout-server-sdk";
import Coinbase from "coinbase-commerce-node";
import Bid from "../models/Bid.js";
import Competition from "../models/Competition.js";
import Transaction from "../models/Transaction.js";
import User from "../models/User.js";

// console.log("Stripe key:", process.env.STRIPE_SECRET_KEY);
// console.log("PayPal Client ID:", process.env.PAYPAL_CLIENT_ID);
// console.log("PayPal Secret:", process.env.PAYPAL_CLIENT_SECRET);

// Initialize providers
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: "2022-11-15",
});

// PayPal env
const paypalEnv =
  process.env.PAYPAL_MODE === "live"
    ? new checkoutNodeJssdk.core.LiveEnvironment(
        process.env.PAYPAL_CLIENT_ID,
        process.env.PAYPAL_CLIENT_SECRET
      )
    : new checkoutNodeJssdk.core.SandboxEnvironment(
        process.env.PAYPAL_CLIENT_ID,
        process.env.PAYPAL_CLIENT_SECRET
      );
const paypalClient = new checkoutNodeJssdk.core.PayPalHttpClient(paypalEnv);

// Coinbase commerce
const { Client: CoinbaseClient, resources } = Coinbase;
const { Charge } = resources;
CoinbaseClient.init(process.env.COINBASE_API_KEY || "");

// Helper: allocateTickets (simple deterministic algorithm avoiding duplicates)
async function allocateTickets(competitionId, quantity) {
  const comp = await Competition.findById(competitionId);
  if (!comp) throw new Error("Competition not found");
  if (comp.soldTickets + quantity > comp.maxTickets) {
    throw new Error("Not enough tickets remaining");
  }

  // gather used ticket numbers
  const bids = await Bid.find(
    { competition: comp._id },
    { "tickets.number": 1 }
  ).lean();
  const used = new Set();
  for (const b of bids) {
    if (Array.isArray(b.tickets)) {
      for (const t of b.tickets) {
        used.add(Number(t.number));
      }
    }
  }

  const newTickets = [];
  const maxAttempts = quantity * 10 + 2000;
  let attempts = 0;
  while (newTickets.length < quantity) {
    if (++attempts > maxAttempts)
      throw new Error("Failed to allocate tickets reliably");
    const candidate = Math.floor(Math.random() * comp.maxTickets) + 1;
    if (
      !used.has(candidate) &&
      !newTickets.some((t) => t.number === candidate)
    ) {
      newTickets.push({ number: candidate });
    }
  }

  comp.soldTickets += quantity;
  await comp.save();

  return newTickets;
}

// Helper: finalizeSuccessfulPayment (allocates tickets and inserts bid + transaction)
async function finalizeSuccessfulPayment({
  userId,
  competitionId,
  quantity,
  unitPrice,
  totalAmount,
  provider,
  providerTransactionId,
}) {
  // validate
  const comp = await Competition.findById(competitionId);
  if (!comp) throw new Error("Competition not found");

  if (comp.soldTickets + quantity > comp.maxTickets) {
    throw new Error("Not enough tickets remaining");
  }

  // allocate tickets
  const tickets = await allocateTickets(competitionId, quantity);

  // create Bid
  const bid = await Bid.create({
    user: userId,
    competition: competitionId,
    tickets,
    quantity,
    unitPrice,
    totalPrice: totalAmount,
    paymentStatus: "paid",
  });

  // create Transaction
  await Transaction.create({
    user: userId,
    type: "ticket_purchase",
    direction: "debit",
    amount: totalAmount,
    currency: "GBP",
    competition: competitionId,
    bid: bid._id,
    provider,
    providerTransactionId,
    status: "completed",
  });

  return { bid };
}

/* ----------------------
   Create Stripe Checkout Session (redirect)
   POST /api/payments/stripe/create
   body: { competitionId, selection, pricing, returnUrl, cancelUrl }
   ---------------------- */
export async function createStripeSession(req, res, next) {
  try {
    // protect middleware should provide req.user
    const userId = req.user?._id;

    console.log(userId);

    if (!userId) return res.status(401).json({ message: "Unauthorized" });

    const {
      competitionId,
      selection = {},
      pricing = {},
      returnUrl,
      cancelUrl,
    } = req.body;
    const comp = await Competition.findById(competitionId);
    if (!comp)
      return res.status(404).json({ message: "Competition not found" });

    // compute server-side pricing (do not trust front-end totals)
    const vipIndex =
      selection.mode === "vip" ? Number(selection.vipIndex) ?? null : null;

    const qty =
      selection.mode === "vip"
        ? Number(
            selection.vipPack?.tickets ??
              comp.vipPacks?.[vipIndex ?? 0]?.tickets ??
              1
          )
        : Number(selection.manualQty || 1);

    const unitPrice = Number(comp.entryPrice || 0);
    const total = unitPrice * qty;

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      mode: "payment",
      customer_email: req.user.email || undefined, // optional
      line_items: [
        {
          price_data: {
            currency: "gbp",
            product_data: { name: `Tickets for ${comp.title}` },
            unit_amount: Math.round(unitPrice * 100),
          },
          quantity: qty,
        },
      ],
      metadata: {
        userId: String(userId),
        competitionId: String(comp._id),
        quantity: String(qty),
        unitPrice: String(unitPrice),
        vipIndex: vipIndex != null ? String(vipIndex) : "",
      },
      success_url: `${
        process.env.SERVER_BASE_URL || `${req.protocol}://${req.get("host")}`
      }/api/payments/stripe/success?session_id={CHECKOUT_SESSION_ID}&redirect=${encodeURIComponent(
        returnUrl || `${req.protocol}://${req.get("host")}`
      )}`,
      cancel_url:
        cancelUrl ||
        (returnUrl
          ? returnUrl.replace("payment_status=success", "payment_status=cancel")
          : `${req.protocol}://${req.get("host")}`),
    });

    return res.json({ redirectUrl: session.url });
  } catch (err) {
    next(err);
  }
}

/* Stripe success return handler
   GET /api/payments/stripe/success?session_id=...&redirect=...
   - we will fetch session, retrieve metadata, confirm payment status, finalize, then redirect user to provided redirect url with ?payment_status=success
*/
export async function stripeSuccessReturn(req, res, next) {
  try {
    const { session_id, redirect } = req.query;
    if (!session_id) return res.status(400).send("Missing session_id");

    const session = await stripe.checkout.sessions.retrieve(session_id, {
      expand: ["payment_intent"],
    });
    if (!session) return res.status(400).send("Session not found");

    // check payment status
    if (session.payment_status !== "paid") {
      // if not paid, redirect to cancel
      const cancelUrl = redirect
        ? `${redirect}&payment_status=cancel&provider=stripe`
        : "/?payment_status=cancel&provider=stripe";
      return res.redirect(cancelUrl);
    }

    // metadata
    const userId = session.metadata?.userId;
    const competitionId = session.metadata?.competitionId;
    const quantity = Number(session.metadata?.quantity || 1);
    const unitPrice = Number(session.metadata?.unitPrice || 0);
    const amount = (session.amount_total || unitPrice * quantity * 100) / 100;

    // finalise (avoid duplicate processing: check existing transaction by providerTransactionId)
    const providerTransactionId = session.payment_intent.id;
    // optional: check Transaction collection for providerTransactionId to avoid duplication
    const exists = await Transaction.findOne({
      provider: "stripe",
      providerTransactionId,
    });
    if (!exists) {
      await finalizeSuccessfulPayment({
        userId,
        competitionId,
        quantity,
        unitPrice,
        totalAmount: amount,
        provider: "stripe",
        providerTransactionId,
      });
    }

    const successUrl = redirect
      ? `${redirect}&payment_status=success&provider=stripe`
      : `/?payment_status=success&provider=stripe`;
    return res.redirect(successUrl);
  } catch (err) {
    next(err);
  }
}

/* Stripe webhook
   This handles payment_intent.succeeded if you prefer webhook-driven finalization.
*/
export async function stripeWebhook(req, res, next) {
  const sig = req.headers["stripe-signature"];
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    return res.status(500).send("Webhook secret not configured");
  }
  try {
    const event = stripe.webhooks.constructEvent(req.body, sig, secret);

    if (
      event.type === "checkout.session.completed" ||
      event.type === "payment_intent.succeeded"
    ) {
      // If checkout.session.completed we can fetch session and finalize
      const obj = event.data.object;
      let session = obj;
      if (event.type === "checkout.session.completed") {
        // retrieve expanded session to get metadata/payment details
        session = await stripe.checkout.sessions.retrieve(obj.id, {
          expand: ["payment_intent"],
        });
      } else if (event.type === "payment_intent.succeeded") {
        // nothing - metadata may be on the PaymentIntent, but our metadata was on the session
        // we try best-effort: fetch session by payment_intent? (omitted for brevity)
      }

      const metadata = session.metadata || {};
      const userId = metadata.userId;
      const competitionId = metadata.competitionId;
      const quantity = Number(metadata.quantity || 1);
      const unitPrice = Number(metadata.unitPrice || 0);
      const providerTransactionId =
        session.payment_intent?.id || event.data.object.id;
      const amount = (session.amount_total || unitPrice * quantity * 100) / 100;

      // avoid duplicate
      const exists = await Transaction.findOne({
        provider: "stripe",
        providerTransactionId,
      });
      if (!exists) {
        await finalizeSuccessfulPayment({
          userId,
          competitionId,
          quantity,
          unitPrice,
          totalAmount: amount,
          provider: "stripe",
          providerTransactionId,
        });
      }
    }

    res.status(200).json({ received: true });
  } catch (err) {
    console.error("Stripe webhook error:", err);
    res.status(400).send(`Webhook error: ${err.message}`);
  }
}

/* ----------------------
   PayPal: create order (server-side)
   POST /api/payments/paypal/create
   body: { competitionId, selection, pricing, returnUrl, cancelUrl }
   ---------------------- */
export async function createPaypalOrder(req, res, next) {
  try {
    const userId = req.user?._id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });

    const {
      competitionId,
      selection = {},
      pricing = {},
      returnUrl,
      cancelUrl,
    } = req.body;
    const comp = await Competition.findById(competitionId);
    if (!comp)
      return res.status(404).json({ message: "Competition not found" });

    const qty =
      selection.mode === "vip" && selection.vipPack
        ? Number(selection.vipPack.tickets || 1)
        : Number(selection.manualQty || 1);
    const unitPrice = Number(comp.entryPrice || 0);
    const total = unitPrice * qty;

    // build server-side return/cancel urls so PayPal redirects to our handler which will finalize
    const serverReturn = `${
      process.env.SERVER_BASE_URL || `${req.protocol}://${req.get("host")}`
    }/api/payments/paypal/return?competitionId=${encodeURIComponent(
      comp._id
    )}&quantity=${qty}&unitPrice=${unitPrice}&redirect=${encodeURIComponent(
      returnUrl || `${req.protocol}://${req.get("host")}`
    )}`;
    const serverCancel =
      cancelUrl ||
      (returnUrl
        ? returnUrl.replace("payment_status=success", "payment_status=cancel")
        : `${req.protocol}://${req.get("host")}`);

    const request = new checkoutNodeJssdk.orders.OrdersCreateRequest();
    request.prefer("return=representation");
    request.requestBody({
      intent: "CAPTURE",
      purchase_units: [
        {
          amount: {
            currency_code: "GBP",
            value: total.toFixed(2),
          },
          description: `Tickets for ${comp.title}`,
        },
      ],
      application_context: {
        brand_name: "YourSite",
        return_url: serverReturn,
        cancel_url: serverCancel,
      },
    });

    const order = await paypalClient.execute(request);
    const approve = order.result.links.find((l) => l.rel === "approve")?.href;
    return res.json({ redirectUrl: approve });
  } catch (err) {
    next(err);
  }
}

/* PayPal return handler (captures then finalizes)
   GET /api/payments/paypal/return?token=...&competitionId=...&quantity=...&unitPrice=...&redirect=...
*/
export async function paypalReturnHandler(req, res, next) {
  try {
    const {
      token,
      competitionId,
      quantity = 1,
      unitPrice = 0,
      redirect,
    } = req.query;
    if (!token) return res.status(400).send("Missing token");

    // capture order
    const request = new checkoutNodeJssdk.orders.OrdersCaptureRequest(token);
    request.requestBody({});
    const capture = await paypalClient.execute(request);

    // get capture id
    const captureId =
      capture.result?.id ||
      capture.result?.purchase_units?.[0]?.payments?.captures?.[0]?.id;

    // double-check capture status
    const status =
      capture.result?.status ||
      capture.result?.purchase_units?.[0]?.payments?.captures?.[0]?.status;
    if (!/COMPLETED|SAVED|APPROVED/i.test(String(status))) {
      const cancelUrl = redirect
        ? `${redirect}&payment_status=cancel&provider=paypal`
        : "/?payment_status=cancel";
      return res.redirect(cancelUrl);
    }

    // finalize payment (we need a user context - if the user is logged in we can use their session,
    // otherwise this return endpoint is called by browser of the user who just paid,
    // so we assume cookie based auth is present; if not, you must use server-side pending-order storage)
    // For simplicity we try to read a cookie based user: if you are using JWT Authorization in headers you will not have it here.
    // You may want to create a pending order earlier and attach it to PayPal's purchase_unit.custom_id. (recommended)
    // Here we attempt best-effort: if req.user exists (protected), use it; otherwise return success redirect (webhook will finalize)
    if (!req.user) {
      // If you cannot get user from session/cookie here, rely on PayPal webhooks to finalize and redirect user now.
      const doneUrl = redirect
        ? `${redirect}&payment_status=success&provider=paypal`
        : "/?payment_status=success&provider=paypal";
      return res.redirect(doneUrl);
    }

    // finalize with req.user
    const providerTransactionId = captureId;
    await finalizeSuccessfulPayment({
      userId: req.user._id,
      competitionId,
      quantity: Number(quantity),
      unitPrice: Number(unitPrice),
      totalAmount: Number(Number(unitPrice) * Number(quantity) || 0),
      provider: "paypal",
      providerTransactionId,
    });

    const successUrl = redirect
      ? `${redirect}&payment_status=success&provider=paypal`
      : "/?payment_status=success&provider=paypal";
    return res.redirect(successUrl);
  } catch (err) {
    console.error("PayPal return error:", err);
    next(err);
  }
}

/* ----------------------
   Coinbase Commerce create charge (hosted_url)
   POST /api/payments/crypto/create
   ---------------------- */
export async function createCoinbaseCharge(req, res, next) {
  try {
    const userId = req.user?._id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });

    const {
      competitionId,
      selection = {},
      pricing = {},
      returnUrl,
      cancelUrl,
    } = req.body;
    const comp = await Competition.findById(competitionId);
    if (!comp)
      return res.status(404).json({ message: "Competition not found" });

    const qty =
      selection.mode === "vip" && selection.vipPack
        ? Number(selection.vipPack.tickets || 1)
        : Number(selection.manualQty || 1);
    const unitPrice = Number(comp.entryPrice || 0);
    const total = unitPrice * qty;

    const hostReturn = `${
      process.env.SERVER_BASE_URL || `${req.protocol}://${req.get("host")}`
    }/api/payments/coinbase/return?competitionId=${encodeURIComponent(
      comp._id
    )}&quantity=${qty}&unitPrice=${unitPrice}&redirect=${encodeURIComponent(
      returnUrl || `${req.protocol}://${req.get("host")}`
    )}`;

    const chargeData = {
      name: `Tickets for ${comp.title}`,
      description: `Purchase ${qty} ticket(s) for ${comp.title}`,
      local_price: { amount: total.toFixed(2), currency: "GBP" },
      pricing_type: "fixed_price",
      metadata: {
        userId: String(userId),
        competitionId: String(comp._id),
        quantity: String(qty),
      },
      redirect_url: hostReturn,
      cancel_url:
        cancelUrl ||
        (returnUrl
          ? returnUrl.replace("payment_status=success", "payment_status=cancel")
          : `${req.protocol}://${req.get("host")}`),
    };

    const charge = await Charge.create(chargeData);
    return res.json({ redirectUrl: charge.hosted_url });
  } catch (err) {
    next(err);
  }
}

/* Coinbase return handler (when user is redirected back)
   GET /api/payments/coinbase/return?charge_code=...&competitionId=...&quantity=...&unitPrice=...&redirect=...
   We will verify with Coinbase API if possible; otherwise rely on webhook
*/
export async function coinbaseReturnHandler(req, res, next) {
  try {
    const {
      code,
      competitionId,
      quantity = 1,
      unitPrice = 0,
      redirect,
    } = req.query;
    // Coinbase redirect may include ?chargeId or code; best practice is to confirm via webhook.
    // If req.user available, optionally try to fetch charge via Coinbase SDK and finalize.
    // For safety, if req.user not present, redirect back and let webhook finalize.
    if (!req.user) {
      const doneUrl = redirect
        ? `${redirect}&payment_status=success&provider=coinbase`
        : "/?payment_status=success&provider=coinbase";
      return res.redirect(doneUrl);
    }

    // Try to retrieve charge via Coinbase commerce API by code (if included)
    // Coinbase 'code' is not always provided in query; webhook is the reliable path.
    // So for now, we redirect to success and rely on webhook to finalize DB entries.
    const doneUrl = redirect
      ? `${redirect}&payment_status=success&provider=coinbase`
      : "/?payment_status=success&provider=coinbase";
    return res.redirect(doneUrl);
  } catch (err) {
    next(err);
  }
}

/* Coinbase webhook: finalize when 'charge:confirmed' or 'charge:resolved' */
export async function coinbaseWebhook(req, res, next) {
  try {
    const event = req.body;
    // event.data contains charge resource
    if (!event || !event.type)
      return res.status(400).json({ message: "No event" });

    if (event.type === "charge:confirmed" || event.type === "charge:resolved") {
      const charge = event.data;
      const metadata = charge.metadata || {};
      const userId = metadata.userId;
      const competitionId = metadata.competitionId;
      const quantity = Number(metadata.quantity || 1);
      const providerTransactionId = charge.code || charge.id;
      const amount = Number(charge.pricing?.local?.amount || 0);

      // avoid duplicates
      const exists = await Transaction.findOne({
        provider: "coinbase",
        providerTransactionId,
      });
      if (!exists) {
        await finalizeSuccessfulPayment({
          userId,
          competitionId,
          quantity,
          unitPrice: amount / quantity,
          totalAmount: amount,
          provider: "coinbase",
          providerTransactionId,
        });
      }
    }

    res.json({ ok: true });
  } catch (err) {
    console.error("Coinbase webhook error:", err);
    res.status(500).json({ message: err.message });
  }
}

export default {
  createStripeSession,
  stripeSuccessReturn,
  stripeWebhook,
  createPaypalOrder,
  paypalReturnHandler,
  createCoinbaseCharge,
  coinbaseReturnHandler,
  coinbaseWebhook,
};
