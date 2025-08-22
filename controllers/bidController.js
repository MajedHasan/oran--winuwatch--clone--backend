import Bid from "../models/Bid.js";
import Competition from "../models/Competition.js";
import Transaction from "../models/Transaction.js";

/**
 * Helper: Allocate unique tickets
 */
async function allocateTickets(competitionId, quantity) {
  const comp = await Competition.findById(competitionId);
  if (!comp) throw new Error("Competition not found");
  if (comp.soldTickets + quantity > comp.maxTickets) {
    throw new Error("Not enough tickets remaining");
  }

  const tickets = [];
  for (let i = 0; i < quantity; i++) {
    let allocated = false;
    while (!allocated) {
      const num = Math.floor(Math.random() * comp.maxTickets) + 1;
      try {
        await Bid.updateOne(
          { competition: comp._id, "tickets.number": num },
          { $setOnInsert: { "tickets.$.number": num } },
          { upsert: true }
        );
        tickets.push({ number: num });
        allocated = true;
      } catch {
        // duplicate → retry
      }
    }
  }

  comp.soldTickets += quantity;
  await comp.save();

  return tickets;
}

// 📌 Create Bid (purchase tickets)
export async function createBid(req, res, next) {
  try {
    const { competitionId, quantity } = req.body;
    const comp = await Competition.findById(competitionId);
    if (!comp)
      return res.status(404).json({ message: "Competition not found" });

    const tickets = await allocateTickets(competitionId, quantity);

    const totalPrice = comp.entryPrice * quantity;

    const bid = await Bid.create({
      user: req.user._id,
      competition: comp._id,
      tickets,
      quantity,
      unitPrice: comp.entryPrice,
      totalPrice,
      paymentStatus: "paid",
    });

    await Transaction.create({
      user: req.user._id,
      type: "ticket_purchase",
      direction: "debit",
      amount: totalPrice,
      currency: "GBP",
      competition: comp._id,
      bid: bid._id,
      status: "completed",
    });

    res.status(201).json(bid);
  } catch (err) {
    next(err);
  }
}

// 📌 List user bids
export async function listUserBids(req, res, next) {
  try {
    const bids = await Bid.find({ user: req.user._id })
      .populate("competition", "title status drawDate")
      .sort({ createdAt: -1 });
    res.json(bids);
  } catch (err) {
    next(err);
  }
}

// 📌 List competition bids (admin)
export async function listCompetitionBids(req, res, next) {
  try {
    const bids = await Bid.find({ competition: req.params.id })
      .populate("user", "name email")
      .sort({ createdAt: -1 });
    res.json(bids);
  } catch (err) {
    next(err);
  }
}

// 📌 List all bids (admin) with optional competition filter
export async function listBids(req, res, next) {
  try {
    const { competitionId } = req.query;
    let filter = {};
    if (competitionId && competitionId !== "All") {
      filter.competition = competitionId;
    }

    const bids = await Bid.find(filter)
      .populate("user", "name email")
      .populate("competition", "title status drawDate")
      .sort({ createdAt: -1 });

    res.json(bids);
  } catch (err) {
    next(err);
  }
}

// 📌 Get single bid
export async function getBid(req, res, next) {
  try {
    const bid = await Bid.findById(req.params.id)
      .populate("competition", "title status")
      .populate("user", "name email");
    if (!bid) return res.status(404).json({ message: "Not found" });
    res.json(bid);
  } catch (err) {
    next(err);
  }
}
