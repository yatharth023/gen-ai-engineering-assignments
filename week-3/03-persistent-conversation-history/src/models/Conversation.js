import mongoose from "mongoose";

export const MAX_CONVERSATION_TITLE_LENGTH = 100;
export const CONVERSATION_ID_REGEX = /^[A-Za-z0-9_-]{1,100}$/;

/**
 * Conversation metadata schema (collection: "conversations").
 *
 * Design decisions:
 * - `_id` is a String holding the client-supplied conversationId so lookups
 *   by ID hit the primary index directly without needing a separate unique key.
 * - `title` is initialized once on creation (via $setOnInsert) from the first
 *   user prompt, trimmed and truncated to 100 characters.
 * - `createdAt` and `updatedAt` are stored as Dates; `updatedAt` advances on
 *   every subsequent successful turn so listing can sort newest-first.
 *
 * Security note: A conversationId is only a partitioning key, not proof of
 * ownership or authentication.
 */
const conversationSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
      trim: true,
      match: [
        CONVERSATION_ID_REGEX,
        "conversationId must be 1-100 characters of letters, numbers, hyphens, or underscores.",
      ],
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: [
        MAX_CONVERSATION_TITLE_LENGTH,
        `title must not exceed ${MAX_CONVERSATION_TITLE_LENGTH} characters.`,
      ],
    },
  },
  {
    collection: "conversations",
    timestamps: true,
    versionKey: false,
  }
);

conversationSchema.index({ updatedAt: -1 });

export const Conversation =
  mongoose.models.Conversation ||
  mongoose.model("Conversation", conversationSchema);

export default Conversation;
