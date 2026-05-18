import express from "express";
import { verifyJwt } from "../middlewares/auth.middleware.js";
import {
  acceptFriendRequest,
  getAllRequests,
  getFriendsList,
  rejectFriendRequest,
  sendFriendRequest,
} from "../controllers/request.controller.js";
const router = express();

router.post("/send-request/:friendId", verifyJwt, sendFriendRequest);
router.get("/get-requests", verifyJwt, getAllRequests);
router.post("/accept-request/:requestId", verifyJwt, acceptFriendRequest);
router.post("/reject-request/:requestId", verifyJwt, rejectFriendRequest);
router.get("/get-friends", verifyJwt, getFriendsList);

export default router;
