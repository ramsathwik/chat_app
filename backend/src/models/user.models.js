import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
const userSchema = new mongoose.Schema(
  {
    userName: {
      type: String,
      required: true,
    },
    refreshToken: {
      type: String,
    },
    imageUrl: {
      type: String,
    },
    dob: {
      type: Date,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    password: {
      type: String,
      required: [true, "Password is required"],
    },
    friends: [{ type: mongoose.Types.ObjectId }],
    emailVerificationToken: { type: String },
    emailVerificationExpiry: {
      type: Date,
    },
    tempMail: {
      type: String,
    },
    emailChangeToken: {
      type: String,
    },
    emailChangeExpiry: {
      type: Date,
    },
    forgotPasswordToken: { type: String },
    forgotPasswordExpiry: { type: Date },
    role: { type: String, enum: ["admin", "user"], default: "user" },
  },
  { timestamps: true },
);

userSchema.pre("save", async function () {
  if (!this.isModified("password")) {
    return;
  }
  this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.isPasswordCorrect = async function (password) {
  return await bcrypt.compare(password, this.password);
};

userSchema.methods.generateAccessToken = function () {
  const payload = {
    _id: this._id,
    userName: this.userName,
    email: this.email,
  };
  const mysecret = process.env.ACCESS_TOKEN_SECRET;
  const expires = process.env.ACCESS_TOKEN_EXPIRY;
  return jwt.sign(payload, mysecret, { expiresIn: expires });
};

userSchema.methods.generateRefreshToken = function () {
  const payload = {
    _id: this._id,
  };
  const mysecret = process.env.REFRESH_TOKEN_SECRET;
  const expires = process.env.REFRESH_TOKEN_EXPIRY;
  return jwt.sign(payload, mysecret, { expiresIn: expires });
};

userSchema.methods.generateRandomToken = function () {
  const unHashedToken = crypto.randomBytes(20).toString("hex");
  const hashedToken = crypto
    .createHash("sha256")
    .update(unHashedToken)
    .digest("hex");
  const tokenExpiry = Date.now() + 1000 * 60 * 5;
  return { unHashedToken, hashedToken, tokenExpiry };
};

export const User = mongoose.model("User", userSchema);
