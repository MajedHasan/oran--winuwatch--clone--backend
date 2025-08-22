import express from "express";
import { protect } from "../middlewares/auth.js";
import {
  createCompetition,
  listCompetitions,
  getCompetition,
  updateCompetition,
  deleteCompetition,
  upload,
  listCompetitionsForSelect,
} from "../controllers/competitionController.js";

const router = express.Router();

// create with image upload (field name "images")
router.post("/", protect, upload.array("images", 6), createCompetition);
router.get("/", listCompetitions);
router.get("/select", listCompetitionsForSelect);
router.get("/:id", getCompetition);

// FIXED: allow updating with image upload too
router.put("/:id", protect, upload.array("images", 6), updateCompetition);

router.delete("/:id", protect, deleteCompetition);

export default router;
