import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: String,
      ref: "Conversation",
      required: true,
    },

    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },

    content: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

messageSchema.index({
  conversationId: 1,
  createdAt: 1,
  _id: 1,
});

export default mongoose.model(
  "Message",
  messageSchema
);