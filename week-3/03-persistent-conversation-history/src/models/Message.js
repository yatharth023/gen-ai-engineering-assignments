import mongoose from "mongoose";
import { CONVERSATION_ID_REGEX } from "./Conversation.js";

/**
 * Message schema (collection: "messages").
 *
 * Design decisions:
 * - `_id` uses MongoDB's default ObjectId, which also acts as a deterministic
 *   tie-breaker when two messages share the exact same `createdAt` timestamp.
 * - `conversationId` is a logical String reference to `Conversation._id`.
 *   MongoDB does not enforce a foreign-key constraint here; isolation and
 *   existence checks are handled explicitly by application queries.
 * - Messages live in their own collection rather than an unbounded embedded
 *   array inside Conversation to avoid the 16 MB document limit and keep
 *   metadata listing queries lightweight.
 * - Compound index `{ conversationId: 1, createdAt: 1, _id: 1 }` directly
 *   serves chronological history lookups for a single conversation without
 *   scanning other conversations or performing in-memory sorting.
 */
const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: String,
      required: true,
      trim: true,
      match: [
        CONVERSATION_ID_REGEX,
        "conversationId must be 1-100 characters of letters, numbers, hyphens, or underscores.",
      ],
    },
    role: {
      type: String,
      required: true,
      enum: {
        values: ["user", "assistant"],
        message: "role must be either 'user' or 'assistant'.",
      },
    },
    content: {
      type: String,
      required: true,
      validate: {
        validator: (value) =>
          typeof value === "string" && value.trim().length > 0,
        message: "content must be a non-empty string.",
      },
    },
  },
  {
    collection: "messages",
    timestamps: true,
    versionKey: false,
  }
);

// Compound index for fast, deterministic chronological retrieval per conversation.
messageSchema.index({ conversationId: 1, createdAt: 1, _id: 1 });

export const Message =
  mongoose.models.Message || mongoose.model("Message", messageSchema);

export default Message;
