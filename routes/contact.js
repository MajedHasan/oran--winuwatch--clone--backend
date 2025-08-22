import express from "express";
import {
  createContact,
  getContacts,
  deleteContact,
} from "../controllers/contactController.js";

const router = express.Router();

router.post("/", createContact); // Add new contact
router.get("/", getContacts); // Get all contacts
router.delete("/:id", deleteContact); // Delete contact

export default router;
