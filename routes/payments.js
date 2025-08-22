import express from "express";
import { protect } from "../middlewares/auth.js";
import {
  addPaymentMethod,
  listPaymentMethods,
  removePaymentMethod,
} from "../controllers/paymentController.js";

const router = express.Router();

router.post("/", protect, addPaymentMethod);
router.get("/", protect, listPaymentMethods);
router.delete("/:id", protect, removePaymentMethod);

export default router;
