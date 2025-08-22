// models/Transaction.js
import mongoose from "mongoose";

const transactionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    // High-level classification for reporting
    type: {
      type: String,
      enum: [
        "wallet_topup", // user adds money to wallet
        "wallet_withdrawal", // withdraw to bank
        "ticket_purchase", // purchase tickets
        "refund", // refund to wallet or payment method
        "prize_payout", // payout after winning
        "admin_adjustment", // manual adjustments
        "fee", // any fee booking
      ],
      required: true,
    },

    // Direction on the user's ledger
    direction: { type: String, enum: ["credit", "debit"], required: true },

    // Amount and currency
    amount: { type: Number, required: true },
    currency: { type: String, default: "GBP" },

    // Optional strong links
    competition: { type: mongoose.Schema.Types.ObjectId, ref: "Competition" },
    bid: { type: mongoose.Schema.Types.ObjectId, ref: "Bid" },

    // Polymorphic reference for ANY other model (if needed later)
    refModel: { type: String }, // e.g., "Order", "PayoutBatch"
    refId: { type: mongoose.Schema.Types.ObjectId }, // the primary key for that model

    // Payment processor info (if external)
    provider: { type: String }, // e.g., stripe, paypal, bkash
    providerTransactionId: { type: String },
    providerRefundId: { type: String },

    // Status lifecycle
    status: {
      type: String,
      enum: ["pending", "completed", "failed", "cancelled"],
      default: "pending",
    },

    // Wallet snapshots (optional but useful for audits)
    balanceBefore: { type: Number, default: 0 },
    balanceAfter: { type: Number, default: 0 },

    // Free-form metadata for receipts, hooks, etc.
    metadata: mongoose.Schema.Types.Mixed,
  },
  { timestamps: true }
);

transactionSchema.index({ user: 1, createdAt: -1 });
transactionSchema.index({ type: 1, createdAt: -1 });
transactionSchema.index(
  { provider: 1, providerTransactionId: 1 },
  { unique: true, sparse: true }
);

export default mongoose.model("Transaction", transactionSchema);
