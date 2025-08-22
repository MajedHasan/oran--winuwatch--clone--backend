import express from "express";
import { protect, admin } from "../middlewares/auth.js";
import {
  getFAQs,
  createFAQ,
  updateFAQ,
  deleteFAQ,
} from "../controllers/faqController.js";

const router = express.Router();

// Public fetch
router.get("/", getFAQs);

// Admin CRUD
router.post("/", protect, admin, createFAQ);
router.put("/:id", protect, admin, updateFAQ);
router.delete("/:id", protect, admin, deleteFAQ);

export default router;
