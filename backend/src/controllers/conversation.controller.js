import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import { Conversation } from "../models/conversation.models.js";
import mongoose from "mongoose";

const getAllConversations = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const myId = new mongoose.Types.ObjectId(userId);

  const conversations = await Conversation.aggregate([
    // 1️⃣ only conversations where I am participant
    {
      $match: {
        participants: myId,
      },
    },
    {
      $lookup: {
        from: "messages",
        let: { conversationId: "$_id" },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$conversationId", "$$conversationId"] },
                  { $ne: ["$sender", myId] },
                  { $not: { $in: [myId, "$readBy"] } },
                ],
              },
            },
          },
          {
            $count: "count",
          },
        ],
        as: "unreadCount",
      },
    },
    {
      $addFields: {
        unreadCount: {
          $ifNull: [{ $first: "$unreadCount.count" }, 0],
        },
      },
    },
    // 2️⃣ get group info
    {
      $lookup: {
        from: "groups",
        localField: "groupId",
        foreignField: "_id",
        as: "groupInfo",
        pipeline: [
          {
            $project: {
              _id: 1,
              imageUrl: 1,
              groupName: 1,
            },
          },
        ],
      },
    },

    // 3️⃣ find other participant (private chat)
    {
      $addFields: {
        otherParticipant: {
          $first: {
            $filter: {
              input: "$participants",
              as: "participant",
              cond: { $ne: ["$$participant", myId] },
            },
          },
        },
      },
    },

    // 4️⃣ get other user info
    {
      $lookup: {
        from: "users",
        localField: "otherParticipant",
        foreignField: "_id",
        as: "otherUser",
        pipeline: [
          {
            $project: {
              _id: 1,
              imageUrl: 1,
              userName: 1,
            },
          },
        ],
      },
    },

    // 5️⃣ decide name + image based on type
    {
      $addFields: {
        chatName: {
          $cond: [
            { $eq: ["$type", "group"] },
            { $first: "$groupInfo.groupName" },
            { $first: "$otherUser.userName" },
          ],
        },
        chatImage: {
          $cond: [
            { $eq: ["$type", "group"] },
            { $first: "$groupInfo.imageUrl" },
            { $first: "$otherUser.imageUrl" },
          ],
        },
      },
    },

    // 6️⃣ cleanup
    {
      $project: {
        groupInfo: 0,
        otherUser: 0,
        otherParticipant: 0,
      },
    },

    // 7️⃣ latest first
    {
      $sort: { updatedAt: -1 },
    },
  ]);

  res
    .status(200)
    .json(
      new ApiResponse(200, "Conversations fetched successfully", conversations),
    );
});

const getConversation = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const conversationId = req.params.conversationId;

  const conversationObjectId = new mongoose.Types.ObjectId(conversationId);
  const userObjectId = new mongoose.Types.ObjectId(userId);

  const conversation = await Conversation.aggregate([
    {
      $match: { _id: conversationObjectId },
    },

    // 👉 Group info if group chat
    {
      $lookup: {
        from: "groups",
        localField: "groupId",
        foreignField: "_id",
        as: "groupInfo",
        pipeline: [
          {
            $project: {
              _id: 1,
              imageUrl: 1,
              groupName: 1,
            },
          },
        ],
      },
    },

    // 👉 Find other user in private chat
    {
      $addFields: {
        otherMember: {
          $first: {
            $filter: {
              input: "$participants",
              as: "participant",
              cond: { $ne: ["$$participant", userObjectId] },
            },
          },
        },
      },
    },

    // 👉 Fetch other user info
    {
      $lookup: {
        from: "users",
        localField: "otherMember",
        foreignField: "_id",
        as: "otherParticipant",
        pipeline: [
          {
            $project: {
              _id: 1,
              imageUrl: 1,
              userName: 1,
            },
          },
        ],
      },
    },

    // 👉 Decide chat name & image
    {
      $addFields: {
        chatName: {
          $cond: [
            { $eq: ["$type", "group"] },
            { $first: "$groupInfo.groupName" },
            { $first: "$otherParticipant.userName" },
          ],
        },
        imageUrl: {
          $cond: [
            { $eq: ["$type", "group"] },
            { $first: "$groupInfo.imageUrl" },
            { $first: "$otherParticipant.imageUrl" },
          ],
        },
      },
    },

    {
      $project: {
        groupInfo: 0,
        otherParticipant: 0,
      },
    },
  ]);

  if (!conversation.length) {
    throw new ApiError(404, "Conversation Not Found");
  }

  res
    .status(200)
    .json(new ApiResponse(200, "Conversation fetched", conversation[0]));
});

export { getAllConversations, getConversation };
