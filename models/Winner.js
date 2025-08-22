import mongoose from "mongoose";

const winnerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    prize: { type: String, required: true },
    email: { type: String }, // optional
    competition: { type: String }, // or ref if you want
    profileImage: { type: String }, // uploaded image path
  },
  { timestamps: true }
);

export default mongoose.model("Winner", winnerSchema);
