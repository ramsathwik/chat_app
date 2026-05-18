import mongoose from "mongoose";

const groupSchema = new mongoose.Schema(
  {
    imageUrl:{type:String},
    description:{type:String},
    groupName: { type: String, required: true },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    admins: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);

export const Group = mongoose.model("Group", groupSchema);
