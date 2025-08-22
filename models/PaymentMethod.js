import mongoose from "mongoose";

const pmSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: ["card", "paypal", "crypto"], required: true },
    label: String,
    details: Object,
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model("PaymentMethod", pmSchema);
