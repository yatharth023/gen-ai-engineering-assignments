import {Router} from "express";
import {chat, getConversations} from "../controllers/ai.js";
const router=Router();


router.post("/chat",chat);
router.get("/conversations", getConversations);



export default router;
