import express from "express";
import { protect } from "../middlewares/auth.js";
import {
  getProfile,
  updateProfile,
  listUsers,
  updateUserById,
  toggleUserStatus,
} from "../controllers/userController.js";

const router = express.Router();

// Current user profile
router.get("/me", protect, getProfile);
router.put("/me", protect, updateProfile);

// Admin / Users management
router.get("/", protect, listUsers); // list all users
router.put("/:id", protect, updateUserById); // update user by admin
router.patch("/:id/status", protect, toggleUserStatus); // toggle user status

export default router;
