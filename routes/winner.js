import express from "express";
import { protect } from "../middlewares/auth.js";
import {
  createWinner,
  listWinners,
  getWinner,
  updateWinner,
  deleteWinner,
  upload,
} from "../controllers/winnerController.js";

const router = express.Router();

// create winner with profile image upload
router.post("/", protect, upload.single("profileImage"), createWinner);

// list all winners
router.get("/", listWinners);

// get single winner
router.get("/:id", getWinner);

// update winner with new profile image
router.put("/:id", protect, upload.single("profileImage"), updateWinner);

// delete winner
router.delete("/:id", protect, deleteWinner);

export default router;
