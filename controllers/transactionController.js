import Transaction from "../models/Transaction.js";
import User from "../models/User.js";
import Bid from "../models/Bid.js";
import Competition from "../models/Competition.js";

// 📌 Create a transaction manually (admin only)
export async function createTransaction(req, res, next) {
  try {
    const {
      userId,
      type,
      direction,
      amount,
      currency = "GBP",
      competitionId,
      bidId,
      provider,
      providerTransactionId,
      status = "completed",
      metadata,
    } = req.body;

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    const transaction = await Transaction.create({
      user: userId,
      type,
      direction,
      amount,
      currency,
      competition: competitionId,
      bid: bidId,
      provider,
      providerTransactionId,
      status,
      metadata,
    });

    res.status(201).json(transaction);
  } catch (err) {
    next(err);
  }
}

// 📌 List all transactions (admin) with optional filters
export async function listTransactions(req, res, next) {
  try {
    const { userId, competitionId, type, status } = req.query;

    let filter = {};
    if (userId) filter.user = userId;
    if (competitionId && competitionId !== "All")
      filter.competition = competitionId;
    if (type) filter.type = type;
    if (status) filter.status = status;

    const transactions = await Transaction.find(filter)
      .populate("user", "name email")
      .populate("competition", "title status")
      .populate("bid", "tickets totalPrice")
      .sort({ createdAt: -1 });

    res.json(transactions);
  } catch (err) {
    next(err);
  }
}

// 📌 List user transactions (for dashboard)
export async function listUserTransactions(req, res, next) {
  try {
    const transactions = await Transaction.find({ user: req.user._id })
      .populate("competition", "title status drawDate")
      .populate("bid", "tickets totalPrice")
      .sort({ createdAt: -1 });

    res.json(transactions);
  } catch (err) {
    next(err);
  }
}

// 📌 Get single transaction
export async function getTransaction(req, res, next) {
  try {
    const transaction = await Transaction.findById(req.params.id)
      .populate("user", "name email")
      .populate("competition", "title status")
      .populate("bid", "tickets totalPrice");

    if (!transaction)
      return res.status(404).json({ message: "Transaction not found" });
    res.json(transaction);
  } catch (err) {
    next(err);
  }
}

// 📌 Update transaction (admin only)
export async function updateTransaction(req, res, next) {
  try {
    const transaction = await Transaction.findByIdAndUpdate(
      req.params.id,
      req.body,
      {
        new: true,
      }
    );
    if (!transaction)
      return res.status(404).json({ message: "Transaction not found" });
    res.json(transaction);
  } catch (err) {
    next(err);
  }
}

// 📌 Delete transaction (admin only)
export async function deleteTransaction(req, res, next) {
  try {
    const transaction = await Transaction.findByIdAndDelete(req.params.id);
    if (!transaction)
      return res.status(404).json({ message: "Transaction not found" });
    res.json({ message: "Deleted successfully" });
  } catch (err) {
    next(err);
  }
}
