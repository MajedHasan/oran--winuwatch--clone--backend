// models/Competition.js
import mongoose from "mongoose";

const vipPackSchema = new mongoose.Schema(
  {
    tickets: Number, // e.g., 15, 20, 25
    discount: String, // e.g., "10% off"
    chance: String, // e.g., "1/100 chance to win"
  },
  { _id: false }
);

const competitionSchema = new mongoose.Schema(
  {
    // --- YOUR EXISTING FIELDS (unchanged names) ---
    title: { type: String, required: true },
    slug: { type: String, index: true },
    description: String,
    images: [String], // uploaded image paths
    entryPrice: { type: Number, default: 25 },
    watchValue: { type: Number, default: 10000 },
    maxTickets: { type: Number, default: 2000 },
    soldTickets: { type: Number, default: 0 },
    drawDate: Date,
    status: {
      type: String,
      enum: ["draft", "upcoming", "active", "completed"],
      default: "active",
    },
    // Watch info
    brand: String,
    model: String,
    referenceNumber: String,
    movement: String,
    year: Number,
    caliber: String,
    glass: String,
    bezelMaterial: String,
    braceletMaterial: String,
    papers: String,
    // Tickets info
    maximumEntries: Number,
    maximumWinners: Number,
    // VIP packs
    vipPacks: [vipPackSchema],

    // --- ADDITIVE FIELDS (safe for your frontend) ---
    // For audit & draw transparency
    draw: {
      drawn: { type: Boolean, default: false },
      drawnAt: Date,
      drawnBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }, // admin who drew
      winningTicketNumbers: [Number], // one or many winning tickets
      notes: String, // optional notes about the draw
    },

    // Optional quick mirror (denormalized) of winners for convenience
    winners: [
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        ticketNumber: Number,
        prizeValue: Number, // what they won (if any valuation)
      },
    ],
  },
  { timestamps: true }
);

// Helpful indexes
competitionSchema.index({ status: 1, drawDate: 1 });
competitionSchema.index({ slug: 1 }, { unique: true, sparse: true });

export default mongoose.model("Competition", competitionSchema);
