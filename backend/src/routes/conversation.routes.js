import express from "express";
const router = express.Router();
import { verifyJwt } from "../middlewares/auth.middleware.js";
import {
  getAllConversations,
  getConversation,
} from "../controllers/conversation.controller.js";

router.get("/get-conversations", verifyJwt, getAllConversations);
router.get("/get-conversation/:conversationId", verifyJwt, getConversation);

export default router;
