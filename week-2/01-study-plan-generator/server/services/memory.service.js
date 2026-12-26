import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";

export async function getHistory(conversationId) {
  const messages = await Message.find({
    conversationId,
  })
    .sort({
      createdAt: 1,
      _id: 1,
    })
    .lean();

  return messages.map((message) => ({
    role: message.role,
    content: message.content,
  }));
}

export async function saveTurn(
  conversationId,
  userMessage,
  assistantMessage
) {
  await Conversation.updateOne(
    { _id: conversationId },
    {
      $setOnInsert: {
        title: userMessage.slice(0, 100),
      },
    },
    { upsert: true }
  );

  await Message.insertMany([
    {
      conversationId,
      role: "user",
      content: userMessage,
    },
    {
      conversationId,
      role: "assistant",
      content: assistantMessage,
    },
  ]);
}