import express from "express";
import { protect, admin } from "../middlewares/auth.js";
import {
  createBid,
  listUserBids,
  listCompetitionBids,
  getBid,
  listBids, // new
} from "../controllers/bidController.js";

const router = express.Router();

router.post("/", protect, createBid);
router.get("/me", protect, listUserBids);
router.get("/:id", protect, getBid);

// Admin: list all bids or filter by competition
router.get("/", protect, admin, listBids);

// Backward compatible route
router.get("/competition/:id", protect, admin, listCompetitionBids);

export default router;
