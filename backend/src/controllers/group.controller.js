import { asyncHandler } from "../utils/async-handler.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { Conversation } from "../models/conversation.models.js";
import { Group } from "../models/groups.model.js";
import { Message } from "../models/messages.models.js";
import { User } from "../models/user.models.js";
import { uploadOnCloudinary, deleteFromCloudinary } from "../utils/cloud.js";
import { getPublicId } from "../utils/getPublicId.js";
import mongoose from "mongoose";
import { getIo } from "../utils/setupIo.js";

const isGroupAdmin = async (groupId, userId) => {
  const group = await Group.findById(groupId);
  if (!group) {
    throw new ApiError(404, "Group Not Found");
  }
  return group.admins.includes(userId);
};

const createSystemMessage = async (
  conversationId,
  systemAction,
  actionBy,
  actionOn = undefined,
) => {
  const systemMessage = await Message.create({
    sender: actionBy,
    conversationId,
    messageCategory: "system",
    systemAction,
    actionBy,
    actionOn,
  });
  return systemMessage;
};

const createGroup = asyncHandler(async (req, res) => {
  const io = getIo();
  const userId = req.user._id;
  let { groupName, description, members } = req.body;
  console.log(req.body);
  if (!members || !Array.isArray(members)) {
    throw new ApiError(400, "Members must be an array");
  }

  members = [
    ...new Set([userId.toString(), ...members.map((id) => id.toString())]),
  ];

  const users = await Promise.all(members.map((id) => User.findById(id)));

  if (users.some((u) => !u)) {
    throw new ApiError(404, "One or more users not found");
  }

  if (!groupName) {
    throw new ApiError(400, "Group Name is required");
  }
  if (!members || members.length < 2) {
    throw new ApiError(400, "Atleast two members are required");
  }
  const groupData = { groupName };
  if (description) {
    groupData["description"] = description;
  }
  if (req.file) {
    const result = await uploadOnCloudinary(req.file.path);
    if (!result) {
      throw new ApiError(500, "Something went wrong while uploading the image");
    }
    groupData["imageUrl"] = result.url;
  }
  groupData["admins"] = [userId];
  groupData["members"] = members;
  groupData["createdBy"] = userId;
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const newGroupArr = await Group.create([groupData], { session });
    const newGroup = newGroupArr[0]; // 👈 important

    const conversationArr = await Conversation.create(
      [
        {
          type: "group",
          participants: members,
          lastMessage: null,
          groupName: newGroup.groupName,
          groupId: newGroup._id,
        },
      ],
      { session },
    );

    const conversation = conversationArr[0];
    const systemMessage = await createSystemMessage(
      conversation._id,
      "group_created",
      userId,
    );

    io.to(conversation._id.toString()).emit("new_message", {
      message: systemMessage,
    });

    await session.commitTransaction();

    res.status(201).json(
      new ApiResponse(201, "Group Created successfully", {
        conversation,
        newGroup,
      }),
    );
  } catch (err) {
    await session.abortTransaction();
    throw new ApiError(500, err.message || "Group Creation failed");
  } finally {
    session.endSession();
  }
});

const addMembers = asyncHandler(async (req, res) => {
  const io = getIo();

  const userId = req.user._id;
  const { groupId } = req.params;
  const { members } = req.body;

  // 1️⃣ Validate members input
  if (!members || !Array.isArray(members) || members.length === 0) {
    throw new ApiError(400, "Members must be a non-empty array");
  }

  // 2️⃣ Check group existence
  const group = await Group.findById(groupId);

  if (!group) {
    throw new ApiError(404, "Group not found");
  }

  // 3️⃣ Check admin permission
  const isAdmin = await isGroupAdmin(groupId, userId);

  if (!isAdmin) {
    throw new ApiError(403, "Only admins can add members");
  }

  // 4️⃣ Remove duplicates from incoming array
  const uniqueMembers = [...new Set(members.map((id) => id.toString()))];

  // 5️⃣ Remove already existing members
  const existingMembers = group.members.map((id) => id.toString());

  const newMembers = uniqueMembers.filter(
    (id) => !existingMembers.includes(id),
  );

  if (newMembers.length === 0) {
    throw new ApiError(400, "All users are already members");
  }

  // 6️⃣ Validate users exist
  const users = await User.find(
    { _id: { $in: newMembers } },
    "_id username avatar",
  );

  if (users.length !== newMembers.length) {
    throw new ApiError(404, "One or more users not found");
  }

  // 7️⃣ Update group members
  const updatedGroup = await Group.findByIdAndUpdate(
    groupId,
    {
      $addToSet: {
        members: { $each: newMembers },
      },
    },
    { new: true },
  );

  if (!updatedGroup) {
    throw new ApiError(500, "Failed to update group");
  }

  // 8️⃣ Update conversation participants
  const conversation = await Conversation.findOneAndUpdate(
    { groupId },
    {
      $addToSet: {
        participants: { $each: newMembers },
      },
    },
    { new: true },
  );

  if (!conversation) {
    throw new ApiError(404, "Conversation not found");
  }

  // 9️⃣ Create system messages in parallel
  const systemMessages = await Promise.all(
    newMembers.map((memberId) =>
      createSystemMessage(conversation._id, "member_added", userId, memberId),
    ),
  );

  // 🔟 Emit messages to conversation room
  systemMessages.forEach((message) => {
    io.to(conversation._id.toString()).emit("new_message", {
      message,
    });
  });

  // 1️⃣1️⃣ Notify newly added users
  newMembers.forEach((memberId) => {
    io.to(memberId.toString()).emit("group_added", {
      group: updatedGroup,
      conversation,
    });
  });

  // 1️⃣2️⃣ Notify existing group members
  updatedGroup.members.forEach((memberId) => {
    io.to(memberId.toString()).emit("group_updated", {
      group: updatedGroup,
    });
  });

  res
    .status(200)
    .json(new ApiResponse(200, "Members added successfully", updatedGroup));
});

const removeMember = asyncHandler(async (req, res) => {
  const io = getIo();

  const userId = req.user._id;
  const { groupId, memberId } = req.params;

  if (!groupId || !memberId) {
    throw new ApiError(400, "groupId and memberId are required");
  }

  const group = await Group.findById(groupId);

  if (!group) {
    throw new ApiError(404, "Group not found");
  }

  // check member exists
  const isMember = group.members.some(
    (member) => member.toString() === memberId.toString(),
  );

  if (!isMember) {
    throw new ApiError(400, "Member not present in the group");
  }

  // creator cannot be removed
  if (group.createdBy.toString() === memberId.toString()) {
    throw new ApiError(403, "Creator cannot be removed");
  }

  // only admin can remove
  const isAdmin = await isGroupAdmin(groupId, userId);

  if (!isAdmin) {
    throw new ApiError(403, "Only admins can remove members");
  }

  // prevent self removal
  if (userId.toString() === memberId.toString()) {
    throw new ApiError(400, "Admins cannot remove themselves");
  }

  const updatedGroup = await Group.findByIdAndUpdate(
    groupId,
    {
      $pull: { members: memberId },
    },
    { new: true },
  );

  if (!updatedGroup) {
    throw new ApiError(500, "Failed to remove member");
  }

  const conversation = await Conversation.findOne({ groupId });

  if (!conversation) {
    throw new ApiError(404, "Conversation not found");
  }

  // system message
  const systemMessage = {
    sender: null,
    content: "A member was removed from the group",
    type: "system",
    createdAt: new Date(),
  };

  // notify remaining members
  updatedGroup.members.forEach((memberId) => {
    io.to(memberId.toString()).emit("group_updated", {
      group: updatedGroup,
    });
  });

  // notify removed member
  io.to(memberId.toString()).emit("removed_from_group", {
    groupId,
  });

  // send system message
  io.to(conversation._id.toString()).emit("new_message", {
    message: systemMessage,
  });

  res
    .status(200)
    .json(new ApiResponse(200, "Member removed successfully", updatedGroup));
});

const updateGroup = asyncHandler(async (req, res) => {
  const io = getIo();
  const userId = req.user._id;
  const groupId = req.params.groupId;
  const { groupName, description } = req.body || {};

  if (!groupId) {
    throw new ApiError(400, "groupId is required");
  }

  const isAdmin = await isGroupAdmin(groupId, userId);
  if (!isAdmin) {
    throw new ApiError(403, "Only admins can update the group");
  }

  const updateData = {};
  let changeConversation = false;

  if (groupName) {
    updateData.groupName = groupName;
    changeConversation = true;
  }
  if (description) updateData.description = description;

  if (req.file) {
    const result = await uploadOnCloudinary(req.file.path);
    if (!result) {
      throw new ApiError(500, "File upload failed");
    }
    updateData.imageUrl = result.url;
  }

  // ✅ check if object is empty
  if (Object.keys(updateData).length === 0) {
    throw new ApiError(400, "No fields provided to update");
  }

  const updatedGroup = await Group.findByIdAndUpdate(
    groupId,
    { $set: updateData },
    { new: true },
  );

  const conversation = await Conversation.findOne({
    groupId: updatedGroup._id,
  });

  if (changeConversation) {
    conversation.groupName = updateData.groupName;
    await conversation.save({ validateBeforeSave: false });
  }

  if (!updatedGroup) {
    throw new ApiError(404, "Group not found");
  }

  const systemMessage = await createSystemMessage(
    conversation._id,
    "group_updated",
    userId,
  );
  io.to(conversation._id.toString()).emit("new_message", {
    message: systemMessage,
  });

  res
    .status(200)
    .json(new ApiResponse(200, "Group updated successfully", updatedGroup));
});

const removeImage = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const groupId = req.params.groupId;

  if (!groupId) {
    throw new ApiError(400, "groupId is required");
  }

  const group = await Group.findById(groupId);
  if (!group) {
    throw new ApiError(404, "Group not found");
  }

  const isAdmin = await isGroupAdmin(groupId, userId);
  if (!isAdmin) {
    throw new ApiError(403, "Only admins can remove the image");
  }

  if (!group.imageUrl) {
    throw new ApiError(400, "Group does not have an image");
  }

  const url = group.imageUrl;
  const publicId = getPublicId(url);

  // ✅ Remove from DB first
  group.imageUrl = undefined;
  await group.save({ validateBeforeSave: false });

  // ✅ Delete from cloudinary (non-blocking logic style)
  try {
    await deleteFromCloudinary(publicId);
  } catch (err) {
    console.error("Cloudinary deletion failed:", err.message);
  }

  res
    .status(200)
    .json(new ApiResponse(200, "Group avatar removed successfully", group));
});

const getGroup = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const myId = new mongoose.Types.ObjectId(userId);
  const groupObjectId = new mongoose.Types.ObjectId(req.params.groupId);

  if (!groupObjectId) {
    throw new ApiError(400, "Group Id is Required");
  }

  const result = await Group.aggregate([
    // ✅ match group
    {
      $match: { _id: groupObjectId },
    },

    // ✅ get member details
    {
      $lookup: {
        from: "users",
        localField: "members",
        foreignField: "_id",
        as: "memberDetails",
        pipeline: [
          {
            $project: {
              _id: 1,
              userName: 1,
              imageUrl: 1,
            },
          },
        ],
      },
    },

    // ✅ get all my private conversations
    {
      $lookup: {
        from: "conversations",
        let: { myId: myId },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$type", "private"] },
                  { $in: ["$$myId", "$participants"] },
                ],
              },
            },
          },
          {
            $project: {
              _id: 1,
              participants: 1,
            },
          },
        ],
        as: "conversations",
      },
    },

    // ✅ enrich members with admin + conversation
    {
      $addFields: {
        memberDetails: {
          $map: {
            input: "$memberDetails",
            as: "member",
            in: {
              _id: "$$member._id",
              userName: "$$member.userName",
              imageUrl: "$$member.imageUrl",

              isAdmin: { $in: ["$$member._id", "$admins"] },

              conversation: {
                $first: {
                  $filter: {
                    input: "$conversations",
                    as: "conversation",
                    cond: {
                      $in: ["$$member._id", "$$conversation.participants"],
                    },
                  },
                },
              },
            },
          },
        },
      },
    },

    // ✅ add flags
    {
      $addFields: {
        memberDetails: {
          $map: {
            input: "$memberDetails",
            as: "member",
            in: {
              _id: "$$member._id",
              userName: "$$member.userName",
              imageUrl: "$$member.imageUrl",
              isAdmin: "$$member.isAdmin",

              hasConversation: {
                $cond: [
                  { $ifNull: ["$$member.conversation", false] },
                  true,
                  false,
                ],
              },

              conversationId: {
                $ifNull: ["$$member.conversation._id", null],
              },
            },
          },
        },
      },
    },

    // ✅ cleanup
    {
      $project: { conversations: 0 },
    },
  ]);

  res
    .status(200)
    .json(new ApiResponse(200, "Group Info Fetched Successfully", result[0]));
});

const promoteToAdmin = asyncHandler(async (req, res) => {
  const io = getIo();
  const userId = req.user._id;
  const { groupId, memberId } = req.params;

  const group = await Group.findOneAndUpdate(
    {
      _id: groupId,
      admins: userId, // requester must be admin
      members: memberId, // member must exist
      admins: { $ne: memberId }, // avoid duplicate admin
    },
    {
      $addToSet: { admins: memberId }, // safer than push
    },
    { new: true },
  );

  if (!group) {
    throw new ApiError(
      400,
      "Promotion failed (not admin / member not found / already admin)",
    );
  }
  const conversation = await Conversation.findOne({ groupId: group._id });
  const systemMessage = await createSystemMessage(
    conversation._id,
    "admin_promoted",
    userId,
    memberId,
  );
  io.to(conversation._id.toString()).emit("new_message", {
    message: systemMessage,
  });

  res
    .status(200)
    .json(new ApiResponse(200, "member promoted to admin successfully", group));
});

export {
  createGroup,
  addMembers,
  removeMember,
  updateGroup,
  removeImage,
  getGroup,
  promoteToAdmin,
};
