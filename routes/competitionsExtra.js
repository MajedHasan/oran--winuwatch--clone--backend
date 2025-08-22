import express from "express";
import { protect, admin } from "../middlewares/auth.js";
import {
  drawCompetition,
  listParticipants,
} from "../controllers/competitionExtraController.js";

const router = express.Router();

router.post("/:id/draw", protect, admin, drawCompetition);
router.get("/:id/participants", listParticipants);

export default router;
