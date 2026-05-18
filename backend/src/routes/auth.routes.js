import express from "express";
const router = express.Router();
import {
  registerUser,
  loginUser,
  verifyEmail,
  refreshAccessToken,
  forgotPassword,
  resendOtp,
  changePassword,
  updateProfile,
  updatePassword,
  requestEmailChange,
  verifyEmailChange,
  logOut,
} from "../controllers/auth.controller.js";
import { upload } from "../middlewares/multer.middleware.js";
import { verifyJwt } from "../middlewares/auth.middleware.js";

router.post("/register", upload.single("avatar"), registerUser);
router.post("/login", loginUser);
router.get("/verify-email", verifyEmail);
router.post("/refresh", refreshAccessToken);
router.post("/forgot-password", forgotPassword);
router.post("/change-password", changePassword);
router.patch(
  "/update-profile",
  verifyJwt,
  upload.single("avatar"),
  updateProfile,
);
router.post("/resend-otp", resendOtp);
router.post("/request-email-change", verifyJwt, requestEmailChange);
router.get("/verify-email-change", verifyEmailChange);
router.patch("/update-password", verifyJwt, updatePassword);
router.post("/logout", verifyJwt, logOut);

export default router;
