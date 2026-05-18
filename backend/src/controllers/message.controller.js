import { asyncHandler } from "../utils/async-handler.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { Conversation } from "../models/conversation.models.js";
import { Message } from "../models/messages.models.js";
import { Group } from "../models/groups.model.js";
import { uploadOnCloudinary } from "../utils/cloud.js";
import { getIo } from "../utils/setupIo.js";

const sendMessage = asyncHandler(async (req, res) => {
  const io = getIo();
  const senderId = req.user._id;

  const { conversationId, receiverId, groupId, text } = req.body;

  let conversation = null;
  let newConversation = false;

  // 1️⃣ Find existing conversation
  if (conversationId) {
    conversation = await Conversation.findById(conversationId);
  }

  // 2️⃣ Create conversation if not exists
  if (!conversation) {
    // ===== GROUP MESSAGE =====
    newConversation = true;
    if (groupId) {
      const group = await Group.findById(groupId);

      if (!group) {
        throw new ApiError(404, "Group not found");
      }

      conversation = await Conversation.create({
        type: "group",
        participants: group.members, // source of truth
        groupName: group.groupName,
        groupId: group._id,
      });
    }

    // ===== PRIVATE MESSAGE =====
    else if (receiverId) {
      conversation = await Conversation.create({
        type: "private",
        participants: [senderId, receiverId],
      });
    } else {
      throw new ApiError(400, "Conversation data missing");
    }
  }

  // 3️⃣ Upload media
  let media = [];
  if (req.files && req.files.length > 0) {
    media = await Promise.all(
      req.files.map(async (file) => {
        const result = await uploadOnCloudinary(file.path);
        if (!result) throw new ApiError(500, "Upload failed");

        let type = "file";
        if (file.mimetype.startsWith("image/")) type = "image";
        else if (file.mimetype.startsWith("video/")) type = "video";

        return { url: result.url, type };
      }),
    );
  }

  // 4️⃣ Create message

  const newMessage = await Message.create({
    sender: senderId,
    conversationId: conversation._id,
    text,
    media,
    readBy: [senderId],
  });

  // 5️⃣ Update lastMessage
  conversation.lastMessage = newMessage._id;
  await conversation.save();

  if (newConversation) {
    conversation.participants.forEach((userId) => {
      io.to(userId.toString()).emit("conversation-created", { conversation });
    });
  }

  io.to(conversation._id.toString()).emit("newMessage", {
    message: newMessage,
  });

  res
    .status(200)
    .json(new ApiResponse(200, newMessage, "Message sent successfully"));
});

const deleteMessage = asyncHandler(async (req, res) => {
  const io = getIo();
  const userId = req.user._id;
  const messageId = req.params.messageId;
  const { deleteType } = req.body;

  const message = await Message.findById(messageId);
  if (!message) throw new ApiError(404, "Message not found");

  const conversation = await Conversation.findById(message.conversationId);
  if (!conversation) throw new ApiError(404, "Conversation not found");

  let canDeleteForEveryone = false;

  // sender can delete
  if (message.sender.equals(userId)) {
    canDeleteForEveryone = true;
  }

  // group admin can delete
  else if (conversation.type === "group") {
    const group = await Group.findById(conversation.groupId);
    if (!group) throw new ApiError(404, "Group not found");

    const isAdmin = group.admins.some((adminId) => adminId.equals(userId));

    if (isAdmin) canDeleteForEveryone = true;
  }

  // ===== DELETE TYPES =====

  if (deleteType === "everyone") {
    if (!canDeleteForEveryone) {
      throw new ApiError(403, "Not allowed to delete for everyone");
    }

    message.deletedForEveryOne = true;
  } else if (deleteType === "me") {
    if (!message.deletedFor.some((id) => id.equals(userId))) {
      message.deletedFor.push(userId);
    }
  } else {
    throw new ApiError(400, "Invalid delete type");
  }

  await message.save();

  // ===== Update last message =====
  if (conversation.lastMessage && conversation.lastMessage.equals(messageId)) {
    const lastMsg = await Message.findOne({
      conversationId: conversation._id,
      deletedForEveryone: false,
    }).sort({ createdAt: -1 });

    conversation.lastMessage = lastMsg ? lastMsg._id : null;
    await conversation.save({ validateBeforeSave: false });
  }

  io.to(conversation._id.toString()).emit("messageDeleted", {
    messageId,
    deleteType,
  });

  res
    .status(200)
    .json(new ApiResponse(200, null, "Message deleted successfully"));
});

const updateMessage = asyncHandler(async (req, res) => {
  const io = getIo();
  const userId = req.user._id;
  const { messageId } = req.params;
  const { text } = req.body;

  const message = await Message.findById(messageId);
  if (!message) throw new ApiError(404, "Message not found");

  // sender only
  if (!message.sender.equals(userId)) {
    throw new ApiError(403, "Not allowed to update this message");
  }

  // cannot edit if deleted for everyone
  if (message.deletedForEveryOne) {
    throw new ApiError(400, "Cannot edit a deleted message");
  }

  // prevent empty update
  if (!text || text.trim() === "") {
    throw new ApiError(400, "Message text cannot be empty");
  }

  message.text = text.trim();
  message.edited = true;

  await message.save();

  io.to(message.conversationId.toString()).emit("messageUpdated", {
    message,
  });

  res
    .status(200)
    .json(new ApiResponse(200, message, "Message updated successfully"));
});

const getMessages = asyncHandler(async (req, res) => {
  const io = getIo();
  const { conversationId } = req.params;
  const { cursor, limit = 20 } = req.query || {};
  console.log(cursor, limit);

  if (!conversationId) {
    throw new ApiError(400, "ConversationId is required");
  }

  let query = {
    conversationId,
    deletedForEveryOne: false,
    deletedFor: { $ne: req.user._id },
  };

  if (cursor) {
    query.createdAt = { $lt: new Date(cursor) }; // fetch older
  }

  const messages = await Message.find(query)
    .sort({ createdAt: -1 }) // newest first
    .limit(limit)
    .lean(); // ⚡ faster

  const formattedMessages = messages.reverse(); // oldest → newest

  const nextCursor =
    messages.length > 0 ? messages[messages.length - 1].createdAt : null;

  await Message.updateMany(
    {
      conversationId,
      deletedForEveryOne: false,
      deletedFor: { $ne: req.user._id },
      readBy: { $ne: req.user._id },
    },
    {
      $addToSet: { readBy: req.user._id },
    },
  );

  res.status(200).json(
    new ApiResponse(200, "Messages Fetched Successfully", {
      messages: formattedMessages,
      nextCursor,
      hasMore: messages.length === limit,
    }),
  );
});

const markAsRead = asyncHandler(async (req, res) => {
  const io = getIo();
  const userId = req.user._id;
  const { messageId } = req.params;

  const message = await Message.findById(messageId);
  if (!message) {
    throw new ApiError(404, "Message Not Found");
  }

  const conversation = await Conversation.findById(message.conversationId);
  if (!conversation) {
    throw new ApiError(404, "Conversation Not Found");
  }

  // check user belongs to conversation
  const isParticipant = conversation.participants.some((participantId) =>
    participantId.equals(userId),
  );

  if (!isParticipant) {
    throw new ApiError(403, "Not allowed");
  }

  // prevent duplicate read entries
  const alreadyRead = message.readBy.some((id) => id.equals(userId));

  if (!alreadyRead) {
    message.readBy.push(userId);
    await message.save({ validateBeforeSave: false });
  }
  io.to(conversation._id.toString()).emit("messageRead", {
    messageId,
    userId,
  });
  res.status(200).json(new ApiResponse(200, "Message marked as read", message));
});

export { sendMessage, deleteMessage, updateMessage, getMessages, markAsRead };
