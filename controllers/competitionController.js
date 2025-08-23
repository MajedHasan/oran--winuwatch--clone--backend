import Competition from "../models/Competition.js";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// multer setup for uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) =>
    cb(null, path.join(__dirname, "../uploads/competitions")),
  filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
});
export const upload = multer({ storage });

// CREATE Competition
export async function createCompetition(req, res, next) {
  try {
    const images = (req.files || []).map(
      (f) => `/uploads/competitions/${path.basename(f.path)}`
    );
    const {
      title,
      description,
      entryPrice,
      watchValue,
      maxTickets,
      drawDate,
      status,
      brand,
      model,
      referenceNumber,
      movement,
      year,
      caliber,
      glass,
      bezelMaterial,
      braceletMaterial,
      papers,
      maximumEntries,
      maximumWinners,
      vipPacks,
    } = req.body;

    const comp = await Competition.create({
      title,
      description,
      images,
      entryPrice: Number(entryPrice || 25),
      watchValue: Number(watchValue || 10000),
      maxTickets: Number(maxTickets || 2000),
      drawDate: drawDate ? new Date(drawDate) : null,
      status: status || "active",
      brand,
      model,
      referenceNumber,
      movement,
      year: Number(year),
      caliber,
      glass,
      bezelMaterial,
      braceletMaterial,
      papers,
      maximumEntries: Number(maximumEntries),
      maximumWinners: Number(maximumWinners),
      vipPacks: vipPacks ? JSON.parse(vipPacks) : [],
    });
    res.status(201).json(comp);
  } catch (err) {
    next(err);
  }
}

// LIST Competitions
export async function listCompetitions(req, res, next) {
  try {
    const q = req.query.q || "";
    const status = req.query.status; // 👈 new optional status filter
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(24, Number(req.query.limit || 12));
    const skip = (page - 1) * limit;

    // build filter
    const filter = {};
    if (q) filter.title = { $regex: q, $options: "i" };
    if (status) filter.status = status; // 👈 apply only if provided

    const items = await Competition.find(filter)
      .skip(skip)
      .limit(limit)
      .sort({ createdAt: -1 });
    const total = await Competition.countDocuments(filter);
    res.json({ items, page, totalPages: Math.ceil(total / limit), total });
  } catch (err) {
    next(err);
  }
}

// 📌 List all competitions for select Competition
export async function listCompetitionsForSelect(req, res, next) {
  try {
    const competitions = await Competition.find()
      .select("_id title status drawDate") // only return fields needed for dropdown
      .sort({ createdAt: -1 });
    res.json(competitions);
  } catch (err) {
    next(err);
  }
}

// GET Competition
export async function getCompetition(req, res, next) {
  try {
    const comp = await Competition.findById(req.params.id);
    if (!comp) return res.status(404).json({ message: "Not found" });
    res.json(comp);
  } catch (err) {
    next(err);
  }
}

// UPDATE Competition
export async function updateCompetition(req, res, next) {
  try {
    const comp = await Competition.findById(req.params.id);
    if (!comp) return res.status(404).json({ message: "Not found" });

    // handle images if uploaded
    if (req.files && req.files.length > 0) {
      // delete old images from disk
      if (comp.images && comp.images.length > 0) {
        comp.images.forEach((imgPath) => {
          const filePath = path.join(__dirname, `..${imgPath}`);
          if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
          }
        });
      }

      // add new uploaded images
      const images = req.files.map(
        (f) => `/uploads/competitions/${path.basename(f.path)}`
      );
      comp.images = images;
    }

    const fields = [
      "title",
      "description",
      "entryPrice",
      "watchValue",
      "maxTickets",
      "drawDate",
      "status",
      "brand",
      "model",
      "referenceNumber",
      "movement",
      "year",
      "caliber",
      "glass",
      "bezelMaterial",
      "braceletMaterial",
      "papers",
      "maximumEntries",
      "maximumWinners",
      "vipPacks",
    ];

    fields.forEach((f) => {
      if (req.body[f] !== undefined) {
        if (f === "vipPacks") {
          try {
            comp[f] =
              typeof req.body[f] === "string"
                ? JSON.parse(req.body[f])
                : req.body[f];
          } catch {
            comp[f] = [];
          }
        } else if (
          f === "year" ||
          f === "entryPrice" ||
          f === "watchValue" ||
          f === "maxTickets" ||
          f === "maximumEntries" ||
          f === "maximumWinners"
        ) {
          comp[f] = Number(req.body[f]);
        } else {
          comp[f] = req.body[f];
        }
      }
    });

    await comp.save();
    res.json(comp);
  } catch (err) {
    next(err);
  }
}

// DELETE Competition
export async function deleteCompetition(req, res, next) {
  try {
    const comp = await Competition.findById(req.params.id);
    if (!comp) return res.status(404).json({ message: "Not found" });

    // delete images from disk
    if (comp.images && comp.images.length > 0) {
      comp.images.forEach((imgPath) => {
        const filePath = path.join(__dirname, `..${imgPath}`);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      });
    }

    await comp.deleteOne();
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
