import Winner from "../models/Winner.js";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// multer setup for profile uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) =>
    cb(null, path.join(__dirname, "../uploads/winners")),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
});
export const upload = multer({ storage });

/* ------------------- CREATE Winner ------------------- */
export async function createWinner(req, res, next) {
  try {
    const { name, prize, email, competition } = req.body;
    const profileImage = req.file
      ? `/uploads/winners/${path.basename(req.file.path)}`
      : null;

    const winner = await Winner.create({
      name,
      prize,
      email,
      competition,
      profileImage,
    });

    res.status(201).json(winner);
  } catch (err) {
    next(err);
  }
}

/* ------------------- LIST Winners ------------------- */
export async function listWinners(req, res, next) {
  try {
    const winners = await Winner.find().sort({ createdAt: -1 });
    res.json(winners);
  } catch (err) {
    next(err);
  }
}

/* ------------------- GET Winner ------------------- */
export async function getWinner(req, res, next) {
  try {
    const winner = await Winner.findById(req.params.id);
    if (!winner) return res.status(404).json({ message: "Not found" });
    res.json(winner);
  } catch (err) {
    next(err);
  }
}

/* ------------------- UPDATE Winner ------------------- */
export async function updateWinner(req, res, next) {
  try {
    const winner = await Winner.findById(req.params.id);
    if (!winner) return res.status(404).json({ message: "Not found" });

    if (req.file) {
      // delete old profileImage if exists
      if (winner.profileImage) {
        const oldPath = path.join(__dirname, `..${winner.profileImage}`);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
      winner.profileImage = `/uploads/winners/${path.basename(req.file.path)}`;
    }

    const fields = ["name", "prize", "email", "competition"];
    fields.forEach((f) => {
      if (req.body[f] !== undefined) winner[f] = req.body[f];
    });

    await winner.save();
    res.json(winner);
  } catch (err) {
    next(err);
  }
}

/* ------------------- DELETE Winner ------------------- */
export async function deleteWinner(req, res, next) {
  try {
    const winner = await Winner.findById(req.params.id);
    if (!winner) return res.status(404).json({ message: "Not found" });

    if (winner.profileImage) {
      const filePath = path.join(__dirname, `..${winner.profileImage}`);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }

    await winner.deleteOne();
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
