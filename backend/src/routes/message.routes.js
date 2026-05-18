import express from "express";
import {
  deleteMessage,
  getMessages,
  markAsRead,
  sendMessage,
  updateMessage,
} from "../controllers/message.controller.js";
import { verifyJwt } from "../middlewares/auth.middleware.js";
const router = express.Router();

router.post("/send-message", verifyJwt, sendMessage);
router.delete("/delete-message/:messageId", verifyJwt, deleteMessage);
router.patch("/update-message/:messageId", verifyJwt, updateMessage);
router.get("/get-messages/:conversationId", verifyJwt, getMessages);
router.patch("/mark-as-read/:messageId", verifyJwt, markAsRead);

export default router;
