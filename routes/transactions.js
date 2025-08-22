import express from "express";
import {
  createTransaction,
  listTransactions,
  listUserTransactions,
  getTransaction,
  updateTransaction,
  deleteTransaction,
} from "../controllers/transactionController.js";
import { protect, admin } from "../middlewares/auth.js";

const router = express.Router();

// Admin routes
router.post("/", protect, admin, createTransaction);
router.get("/", protect, admin, listTransactions);
router.get("/:id", protect, admin, getTransaction);
router.put("/:id", protect, admin, updateTransaction);
router.delete("/:id", protect, admin, deleteTransaction);

// User routes
router.get("/my-transactions", protect, listUserTransactions);

export default router;
