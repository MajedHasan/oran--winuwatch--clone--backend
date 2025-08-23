// backend/routes/payments.js
import express from "express";
import paymentsController from "../controllers/paymentsController.js";
import { protect } from "../middlewares/auth.js";

const router = express.Router();

// Protected creation endpoints (assumes you have `protect` middleware to attach req.user)
router.post("/stripe/create", protect, paymentsController.createStripeSession);
router.post("/paypal/create", protect, paymentsController.createPaypalOrder);
router.post("/crypto/create", protect, paymentsController.createCoinbaseCharge);

// Provider return endpoints (called when user is redirected back)
router.get("/stripe/success", paymentsController.stripeSuccessReturn);
router.get("/paypal/return", paymentsController.paypalReturnHandler);
router.get("/coinbase/return", paymentsController.coinbaseReturnHandler);

// Webhooks (stripe requires raw body parser)
router.post(
  "/stripe/webhook",
  express.raw({ type: "application/json" }),
  paymentsController.stripeWebhook
);
router.post(
  "/coinbase/webhook",
  express.json(),
  paymentsController.coinbaseWebhook
);

// export
export default router;
