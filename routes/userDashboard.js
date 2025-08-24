// routes/dashboard.js
import express from "express";
import { getUserDashboardStats } from "../controllers/userDashboardController.js";
import { protect } from "../middlewares/auth.js";

const router = express.Router();

// Protected: user's own dashboard overview stats
router.get("/stats", protect, getUserDashboardStats);

export default router;
