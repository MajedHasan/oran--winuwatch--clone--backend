import Competition from "../models/Competition.js";
import Bid from "../models/Bid.js";

// 📌 Run Draw (admin)
export async function drawCompetition(req, res, next) {
  try {
    const comp = await Competition.findById(req.params.id);
    if (!comp) return res.status(404).json({ message: "Not found" });
    if (comp.draw?.drawn)
      return res.status(400).json({ message: "Already drawn" });

    const bids = await Bid.find({ competition: comp._id });
    if (bids.length === 0) return res.status(400).json({ message: "No bids" });

    const allTickets = bids.flatMap((b) =>
      b.tickets.map((t) => ({ bidId: b._id, userId: b.user, number: t.number }))
    );

    const winners = [];
    const winnerCount = Math.min(comp.maximumWinners || 1, allTickets.length);
    while (winners.length < winnerCount) {
      const rnd = Math.floor(Math.random() * allTickets.length);
      const chosen = allTickets.splice(rnd, 1)[0];
      winners.push(chosen);
    }

    // Update bids
    for (const w of winners) {
      await Bid.updateOne(
        { _id: w.bidId, "tickets.number": w.number },
        { $set: { "tickets.$.isWinner": true, result: "won" } }
      );
    }
    await Bid.updateMany(
      { competition: comp._id, result: "undrawn" },
      { $set: { result: "lost" } }
    );

    comp.draw = {
      drawn: true,
      drawnAt: new Date(),
      drawnBy: req.user._id,
      winningTicketNumbers: winners.map((w) => w.number),
    };
    comp.winners = winners.map((w) => ({
      user: w.userId,
      ticketNumber: w.number,
    }));
    comp.status = "completed";
    await comp.save();

    res.json({ winners });
  } catch (err) {
    next(err);
  }
}

// 📌 List participants (public)
export async function listParticipants(req, res, next) {
  try {
    const bids = await Bid.find({ competition: req.params.id })
      .populate("user", "name email")
      .select("tickets result user");
    res.json(bids);
  } catch (err) {
    next(err);
  }
}
