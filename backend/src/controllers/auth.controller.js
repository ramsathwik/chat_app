import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import { uploadOnCloudinary } from "../utils/cloud.js";
import { User } from "../models/user.models.js";
import { createMailgenContent, sendMail } from "../utils/mail.js";
import crypto from "crypto";
import jwt from "jsonwebtoken";

async function generateAccessTokenAndRefreshToken(id) {
  const user = await User.findById(id);
  const accessToken = await user.generateAccessToken();
  const refreshToken = await user.generateRefreshToken();
  return { accessToken, refreshToken };
}

const refreshAccessToken = asyncHandler(async (req, res) => {
  const incomingToken =
    req.cookies?.refreshToken ||
    req.header("Authorization")?.replace("Bearer ", "");
  if (!incomingToken) {
    throw new ApiError(400, "Token is Required");
  }
  try {
    const decoded = jwt.verify(incomingToken, process.env.REFRESH_TOKEN_SECRET);
    const userId = decoded?._id;
    const user = await User.findById(userId);
    if (!user) {
      throw new ApiError(404, "User Not Found");
    }
    if (user.refreshToken !== incomingToken) {
      throw new ApiError(401, "Refresh token mismatch");
    }

    const { accessToken, refreshToken } =
      await generateAccessTokenAndRefreshToken(user._id);

    user.refreshToken = refreshToken;
    await user.save({ validateBeforeSave: false });
    res
      .status(200)
      .cookie("accessToken", accessToken, {
        httpOnly: true,
        secure: false,
        maxAge: 1000 * 60 * 60 * 24,
      })
      .cookie("refreshToken", refreshToken, {
        httpOnly: true,
        secure: false,
        maxAge: 1000 * 60 * 60 * 24 * 7,
      })
      .json(
        new ApiResponse(200, "token Refreshed Successfully", {
          accessToken,
          refreshToken,
        }),
      );
  } catch (err) {
    console.log(err);
    throw new ApiError(400, "Invalid Token or Expired");
  }
});

const registerUser = asyncHandler(async (req, res) => {
  const { userName, email, password, dob } = req.body;

  if (await User.findOne({ email })) {
    throw new ApiError(409, "User Already Exists");
  }

  const userData = { userName, email, password };

  if (dob) {
    const date = new Date(dob);
    if (isNaN(date.getTime())) throw new ApiError(400, "Invalid date");
    userData.dob = date;
  }

  if (req.file) {
    const upload = await uploadOnCloudinary(req.file.path);
    if (!upload) throw new ApiError(500, "Image upload failed");
    userData.imageUrl = upload.url;
  }

  const user = await User.create(userData);

  const { accessToken, refreshToken } =
    await generateAccessTokenAndRefreshToken(user._id);

  const { unHashedToken, hashedToken, tokenExpiry } =
    user.generateRandomToken();

  user.emailVerificationToken = hashedToken;
  user.emailVerificationExpiry = tokenExpiry;
  await user.save({ validateBeforeSave: false });

  sendMail(
    "chatApp.com",
    user.email,
    "Verify your email",
    createMailgenContent(
      user.userName,
      "VERIFY YOUR EMAIL",
      "Click below to verify",
      "Verify",
      `${req.protocol}://${req.get("host")}/api/v1/auth/verify-email?token=${unHashedToken}`,
    ),
  ).catch(console.error);

  res.status(201).json(
    new ApiResponse(201, "User registered successfully", {
      accessToken,
      refreshToken,
      user: { ...user.toObject(), password: undefined },
    }),
  );
});

const loginUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    throw new ApiError(400, "Email or Password is Missing");
  }
  const user = await User.findOne({ email });
  if (!user) {
    throw new ApiError(404, "User Not Found");
  }
  if (!(await user.isPasswordCorrect(password))) {
    throw new ApiError(400, "Invalid Credentials");
  }
  const { accessToken, refreshToken } =
    await generateAccessTokenAndRefreshToken(user._id);
  user.refreshToken = refreshToken;
  await user.save({ validateBeforeSave: false });
  const userObj = user.toObject();
  delete userObj.password;
  delete userObj.refreshToken;
  res
    .status(200)
    .cookie("accessToken", accessToken, {
      httpOnly: true,
      secure: false,
      maxAge: 1000 * 60 * 60 * 24,
    })
    .cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: false,
      maxAge: 1000 * 60 * 60 * 24 * 7,
    })
    .json(
      new ApiResponse(200, "User Logged In Successfully", {
        accessToken,
        refreshToken,
        userObj,
      }),
    );
});

const verifyEmail = asyncHandler(async (req, res) => {
  const incomingToken = req.query?.token;
  const hashedToken = crypto
    .createHash("sha256")
    .update(incomingToken)
    .digest("hex");
  const user = await User.findOne({
    $and: [
      { emailVerificationToken: hashedToken },
      { emailVerificationExpiry: { $gt: Date.now() } },
    ],
  });
  if (!user) {
    throw new ApiError(400, "Token Expired or Invalid");
  }
  user.isEmailVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpiry = undefined;
  await user.save({ validateBeforeSave: false });
  res.status(200).json(new ApiResponse(200, "Email Verified successfully"));
});

const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const user = await User.findOne({ email });
  if (!user) {
    throw new ApiError(404, "User Not Found");
  }
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const hashedToken = crypto.createHash("sha256").update(otp).digest("hex");
  const tokenExpiry = Date.now() + 1000 * 60 * 10;
  user.forgotPasswordToken = hashedToken;
  user.forgotPasswordExpiry = tokenExpiry;
  await user.save({ validateBeforeSave: false });
  const emailBody = {
    body: {
      name: user.userName,
      intro: "You requested to reset your password.",
      outro: `Your OTP is: ${otp}\n\nThis OTP is valid for 10 minutes.`,
    },
  };
  await sendMail(
    "chatApp.com",
    user.email,
    "Your Password Reset OTP",
    emailBody,
  );
  res.status(200).json(new ApiResponse(200, "Otp Sent Successfully"));
});

const resendOtp = asyncHandler(async (req, res) => {
  const { email } = req.body;

  const user = await User.findOne({ email });

  if (!user) {
    throw new ApiError(404, "User Not Found");
  }

  const otp = Math.floor(100000 + Math.random() * 900000).toString();

  const hashedToken = crypto.createHash("sha256").update(otp).digest("hex");

  const tokenExpiry = Date.now() + 10 * 60 * 1000;

  user.forgotPasswordToken = hashedToken;
  user.forgotPasswordExpiry = tokenExpiry;

  await user.save({ validateBeforeSave: false });

  const emailBody = {
    body: {
      name: user.userName,
      intro: "Here is your new OTP to reset your password.",
      outro: `Your OTP is: ${otp}\n\nThis OTP is valid for 10 minutes.`,
    },
  };

  await sendMail(
    "chatApp.com",
    user.email,
    "Resend Password Reset OTP",
    emailBody,
  );

  res.status(200).json(new ApiResponse(200, "New OTP sent successfully"));
});

const changePassword = asyncHandler(async (req, res) => {
  const { email, otp, newPassword } = req.body;

  if (!email || !otp || !newPassword) {
    throw new ApiError(400, "All fields are required");
  }

  const user = await User.findOne({ email });

  if (!user) {
    throw new ApiError(404, "User Not Found");
  }

  const hashedOtp = crypto.createHash("sha256").update(otp).digest("hex");

  // Check token + expiry
  if (
    user.forgotPasswordToken !== hashedOtp ||
    user.forgotPasswordExpiry < Date.now()
  ) {
    throw new ApiError(400, "Invalid or Expired OTP");
  }

  // Update password
  user.password = newPassword;

  // Clear OTP fields
  user.forgotPasswordToken = undefined;
  user.forgotPasswordExpiry = undefined;

  await user.save();

  res.status(200).json(new ApiResponse(200, "Password changed successfully"));
});

const updateProfile = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, "User Not Found");
  }
  const { userName, dob } = req.body;
  const updateData = {};
  if (userName) {
    updateData["userName"] = userName;
  }
  if (dob) {
    const date = new Date(dob);
    if (isNaN(date.getTime())) {
      throw new ApiError(400, "Invalid Date Type");
    }
    updateData["dob"] = date;
  }
  if (req.file) {
    const result = await uploadOnCloudinary(req.file.path);
    if (!result) {
      throw new ApiError(500, "Image Upload failed");
    }
    const imageUrl = result.url;
    updateData["imageUrl"] = imageUrl;
  }

  const updatedUser = await User.findByIdAndUpdate(
    user._id,
    { $set: updateData },
    { new: true },
  ).select("-password");
  res
    .status(200)
    .json(new ApiResponse(200, "profile Updated Successfully", updatedUser));
});

const updatePassword = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, "User Not Found");
  }
  const { oldPassword, newPassword } = req.body;
  if (!(await user.isPasswordCorrect(oldPassword))) {
    throw new ApiError(400, "Old Password is Incorrect");
  }
  user.password = newPassword;
  await user.save({ validateBeforeSave: false });
  res.status(200).json(new ApiResponse(200, "Password Updated Successfully"));
});

const requestEmailChange = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, "User Not Found");
  }
  const { newMail } = req.body;
  const isExists = await User.find({ email: newMail });
  if (!isExists) {
    throw new ApiError(400, "Email Already Used");
  }

  const { unHashedToken, hashedToken, tokenExpiry } =
    await user.generateRandomToken();
  user.emailChangeToken = hashedToken;
  user.emailChangeExpiry = tokenExpiry;
  user.tempMail = newMail;
  await user.save();
  const content = createMailgenContent(
    user.userName,
    "request for email change",
    "click the below link to change email",
    "change mail",
    `${req.protocol}://${req.get("host")}/api/v1/auth/verify-email-change?token=${unHashedToken}`,
  );
  await sendMail("chatApp.com", newMail, "change your email", content);
  res
    .status(200)
    .json(new ApiResponse(200, "email sent successfully to change email"));
});

const verifyEmailChange = asyncHandler(async (req, res) => {
  const token = req.query?.token;
  if (!token) {
    throw new ApiError(400, "Token Not Found");
  }
  const hashedToken = crypto.createHash("sha256").update(token).digest("hex");
  const newUser = await User.findOne({
    $and: [
      { emailChangeToken: hashedToken },
      { emailChangeExpiry: { $gt: Date.now() } },
    ],
  });
  if (!newUser) {
    throw new ApiError(400, "Token Expired or Invalid");
  }
  newUser.email = newUser.tempMail;
  newUser.tempMail = undefined;
  newUser.emailChangeToken = undefined;
  newUser.emailChangeExpiry = undefined;
  await newUser.save({ validateBeforeSave: false });
  const updatedUser = await User.findById(newUser._id).select(
    "-password -refreshToken",
  );
  res
    .status(200)
    .json(new ApiResponse(200, "Email changed Successfully", updatedUser));
});

const logOut = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const user = await User.findById(userId)?.select("-password");
  if (!user) {
    throw new ApiError(404, "User Not Found");
  }
  user.refreshToken = undefined;
  await user.save({ validateBeforeSave: false });
  res
    .status(200)
    .clearCookie("accessToken")
    .clearCookie("refreshToken")
    .json(
      new ApiResponse(200, "User Logged Out Successfully", {
        accessToken: "",
        refreshAccessToken: "",
        user,
      }),
    );
});

export {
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
};
