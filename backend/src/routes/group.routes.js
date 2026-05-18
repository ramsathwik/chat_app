import express from "express";
import { verifyJwt } from "../middlewares/auth.middleware.js";
import { upload } from "../middlewares/multer.middleware.js";
import {
  addMembers,
  createGroup,
  getGroup,
  promoteToAdmin,
  removeImage,
  removeMember,
  updateGroup,
} from "../controllers/group.controller.js";
const router = express.Router();

router.post("/create-group", verifyJwt, upload.single("avatar"), createGroup);
router.post("/add-members/:groupId", verifyJwt, addMembers);
router.post("/remove-member/:groupId/:memberId", verifyJwt, removeMember);
router.patch(
  "/update-group/:groupId",
  verifyJwt,
  upload.single("avatar"),
  updateGroup,
);
router.post("/remove-image/:groupId", verifyJwt, removeImage);
router.get("/get-group/:groupId", verifyJwt, getGroup);
router.post("/promote-to-admin/:groupId/:memberId", verifyJwt, promoteToAdmin);

export default router;
