import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import { Request } from "../models/requests.model.js";
import mongoose from "mongoose";
import { User } from "../models/user.models.js";
import { getIo } from "../utils/setupIo.js";

const sendFriendRequest = asyncHandler(async (req, res) => {
  const io = getIo();
  const userId = req.user._id;
  const { friendId } = req.params;

  if (userId.toString() === friendId.toString()) {
    throw new ApiError(400, "Cannot send request to yourself");
  }

  const otherUser = await User.findById(friendId);
  if (!otherUser) throw new ApiError(404, "User not found");

  // ✅ prevent duplicate request
  const existing = await Request.findOne({
    from: userId,
    to: friendId,
    status: "pending",
  });

  if (existing) throw new ApiError(400, "Request already sent");

  const newRequest = await Request.create({ from: userId, to: friendId });

  io.to(friendId.toString()).emit("friend_request", { newRequest });

  res.status(200).json(new ApiResponse(200, "Friend request sent"));
});

const getAllRequests = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, "User not found");
  }
  const requests = await Request.find({ to: userId, status: "pending" });
  res
    .status(200)
    .json(new ApiResponse(200, "Requests fetched Successfully", requests));
});

const acceptFriendRequest = asyncHandler(async (req, res) => {
  const io = getIo();
  const userId = req.user._id;
  const { requestId } = req.params;
  const request = await Request.findById(requestId);
  if (!request) {
    throw new ApiError(404, "Request not found");
  }
  if (request.status == "accepted") {
    throw new ApiError(400, "request accepted already");
  }
  if (request.status == "rejected") {
    throw new ApiError(400, "request rejected already");
  }
  const myId = request.to;
  if (userId.toString() != myId.toString()) {
    throw new ApiError("403", "not possible to accept friend request");
  }
  const otherUser = request.from;

  const user1 = await User.findById(userId);
  if (!user1) {
    throw new ApiError(404, "User Not Found");
  }
  const user2 = await User.findById(otherUser);
  if (!user2) {
    throw new ApiError(404, "User Not Found");
  }

  user1.friends.push(user2);
  await user1.save({ validateBeforeSave: false });
  user2.friends.push(user1);
  await user2.save({ validateBeforeSave: false });
  request.status = "accepted";
  await request.save();
  io.to(otherUser.toString()).emit("request_accepted", {
    request,
  });
  res
    .status(200)
    .json(
      new ApiResponse(200, "Friend Request accepted successfully", request),
    );
});

const rejectFriendRequest = asyncHandler(async (req, res) => {
  const io = getIo();
  const userId = req.user._id;
  const { requestId } = req.params;
  const request = await Request.findById(requestId);
  if (!request) {
    throw new ApiError(404, "Request not found");
  }
  if (request.status == "accepted") {
    throw new ApiError(400, "request accepted already");
  }
  if (request.status == "rejected") {
    throw new ApiError(400, "request rejected already");
  }
  const myId = request.to;
  if (userId.toString() != myId.toString()) {
    throw new ApiError("403", "not possible to accept friend request");
  }
  request.status = "rejected";
  await request.save({ validateBeforeSave: false });
  io.to(request.from.toString()).emit("request_rejected", {
    request,
  });

  res
    .status(200)
    .json(
      new ApiResponse(200, "Friend Request rejected successfully", request),
    );
});

const getFriendsList = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const myId = new mongoose.Types.ObjectId(userId);

  const result = await User.aggregate([
    { $match: { _id: myId } },

    // 🔹 get my private conversations
    {
      $lookup: {
        from: "conversations",
        let: { myId: "$_id" },
        pipeline: [
          { $match: { type: "private" } },
          {
            $match: {
              $expr: { $in: ["$$myId", "$participants"] },
            },
          },
        ],
        as: "myConversations",
      },
    },

    // 🔹 get friends details
    {
      $lookup: {
        from: "users",
        localField: "friends",
        foreignField: "_id",
        as: "friends",
        pipeline: [
          {
            $project: { _id: 1, imageUrl: 1, userName: 1 },
          },
        ],
      },
    },

    // 🔹 attach conversation for each friend
    {
      $addFields: {
        friends: {
          $map: {
            input: "$friends",
            as: "friend",
            in: {
              _id: "$$friend._id",
              imageUrl: "$$friend.imageUrl",
              userName: "$$friend.userName",

              conversation: {
                $first: {
                  $filter: {
                    input: "$myConversations",
                    as: "conv",
                    cond: {
                      $in: ["$$friend._id", "$$conv.participants"],
                    },
                  },
                },
              },
            },
          },
        },
      },
    },

    // 🔹 add flags
    {
      $addFields: {
        friends: {
          $map: {
            input: "$friends",
            as: "friend",
            in: {
              _id: "$$friend._id",
              imageUrl: "$$friend.imageUrl",
              userName: "$$friend.userName",

              hasConversation: {
                $cond: [
                  { $ifNull: ["$$friend.conversation", false] },
                  true,
                  false,
                ],
              },

              conversationId: "$$friend.conversation._id",
            },
          },
        },
      },
    },

    { $project: { _id: 0, friends: 1 } },
  ]);

  res
    .status(200)
    .json(
      new ApiResponse(200, "friends fetched successfully", result[0].friends),
    );
});

export {
  sendFriendRequest,
  getAllRequests,
  acceptFriendRequest,
  rejectFriendRequest,
  getFriendsList,
};
