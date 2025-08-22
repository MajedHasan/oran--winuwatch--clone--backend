// models/Bid.js
import mongoose from "mongoose";

const ticketSubSchema = new mongoose.Schema(
  {
    number: { type: Number, required: true }, // unique within a competition
    isWinner: { type: Boolean, default: false }, // set when draw happens
  },
  { _id: false }
);

const bidSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    competition: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Competition",
      required: true,
    },

    // EXACT tickets a user owns for this competition
    tickets: { type: [ticketSubSchema], required: true, default: [] },
    quantity: { type: Number, required: true, min: 1 }, // redundancy for easy filtering

    // Pricing at time of purchase
    unitPrice: { type: Number, required: true }, // snapshot of entryPrice
    discountCode: String,
    discountAmount: { type: Number, default: 0 }, // flat currency discount
    discountPercent: { type: Number, default: 0 }, // %
    totalPrice: { type: Number, required: true }, // after discounts
    currency: { type: String, default: "GBP" },

    // Payment lifecycle
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "refunded", "partially_refunded"],
      default: "pending",
    },
    transaction: { type: mongoose.Schema.Types.ObjectId, ref: "Transaction" },

    // Outcome after draw
    result: {
      type: String,
      enum: ["undrawn", "won", "lost", "cancelled"],
      default: "undrawn",
    },
    winningTickets: [Number], // subset of tickets[].number that won
    payoutAmount: { type: Number, default: 0 }, // if any cash/credit prize
    notifiedAt: Date,

    // Misc audit fields
    ipAddress: String,
    userAgent: String,
    metadata: mongoose.Schema.Types.Mixed,
  },
  { timestamps: true }
);

// Fast lookups
bidSchema.index({ competition: 1, createdAt: -1 });
bidSchema.index({ user: 1, competition: 1 });
bidSchema.index({ user: 1, createdAt: -1 });

// Enforce unique ticket numbers per competition across all bids.
// MongoDB unique index on an array field indexes each element distinctly.
bidSchema.index(
  { competition: 1, "tickets.number": 1 },
  { unique: true, sparse: true }
);

export default mongoose.model("Bid", bidSchema);
