import { Router } from "express";
import {
  handleGetConversationMessages,
  handleListConversations,
} from "../controllers/conversationController.js";

const router = Router();

router.get("/", handleListConversations);
router.get("/:id/messages", handleGetConversationMessages);

export default router;
