import { Router } from "express";
import {
  handleChat,
  handleClearConversation,
} from "../controllers/tutorController.js";

const router = Router();

router.post("/chat", handleChat);
router.delete("/conversations/:id", handleClearConversation);

export default router;
