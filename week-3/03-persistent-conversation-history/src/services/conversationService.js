import {
  Conversation as DefaultConversation,
  MAX_CONVERSATION_TITLE_LENGTH,
} from "../models/Conversation.js";
import { Message as DefaultMessage } from "../models/Message.js";

/**
 * Error thrown for MongoDB read/write failures.
 * Mapped strictly to HTTP 500 so database issues are never confused with
 * upstream AI provider errors (HTTP 502).
 */
export class DatabaseError extends Error {
  constructor(message = "A database error occurred while accessing conversation history.") {
    super(message);
    this.name = "DatabaseError";
    this.statusCode = 500;
  }
}

/**
 * Generate a conversation title from the first user prompt:
 * trim leading/trailing whitespace and truncate to 100 characters.
 */
export function generateConversationTitle(firstPrompt) {
  if (typeof firstPrompt !== "string") {
    return "Untitled conversation";
  }

  const trimmed = firstPrompt.trim();
  if (!trimmed) {
    return "Untitled conversation";
  }

  return trimmed.slice(0, MAX_CONVERSATION_TITLE_LENGTH);
}

/**
 * Create a conversation history service backed by Mongoose models.
 * Accepting optional model overrides allows deterministic unit testing of
 * database failure scenarios while using real Mongoose models in production
 * and integration tests.
 */
export function createConversationService(models = {}) {
  const Conversation = models.Conversation || DefaultConversation;
  const Message = models.Message || DefaultMessage;

  /**
   * 1. Fetch conversation metadata by ID (read-only).
   * Returns null if the conversation does not exist.
   */
  async function getConversationById(conversationId) {
    try {
      const conversation = await Conversation.findById(conversationId)
        .select({ _id: 1, title: 1, createdAt: 1, updatedAt: 1 })
        .lean();

      if (!conversation) {
        return null;
      }

      return {
        id: conversation._id,
        title: conversation.title,
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt,
      };
    } catch (error) {
      console.error(
        "Database read failed (getConversationById):",
        error?.name || "DatabaseError"
      );
      throw new DatabaseError("Failed to retrieve conversation metadata.");
    }
  }

  /**
   * 2. Fetch messages belonging strictly to one conversationId in
   * deterministic chronological order (`createdAt` ascending, `_id` ascending).
   *
   * Uses `.lean()` and projection so only `{ role, content }` are returned
   * without Mongoose document hydration overhead.
   */
  async function getMessagesByConversationId(conversationId) {
    try {
      const records = await Message.find({ conversationId })
        .sort({ createdAt: 1, _id: 1 })
        .select({ role: 1, content: 1, _id: 0 })
        .lean();

      return records.map((record) => ({
        role: record.role,
        content: record.content,
      }));
    } catch (error) {
      console.error(
        "Database read failed (getMessagesByConversationId):",
        error?.name || "DatabaseError"
      );
      throw new DatabaseError("Failed to retrieve conversation messages.");
    }
  }

  /**
   * 3. Create conversation metadata on the first successful turn or update
   * `updatedAt` on subsequent turns.
   *
   * `$setOnInsert` guarantees the original title and createdAt are only set
   * when the document is first created and never overwritten later.
   */
  async function upsertConversationMetadata(
    conversationId,
    firstPrompt,
    timestamp = new Date()
  ) {
    try {
      const title = generateConversationTitle(firstPrompt);

      const updated = await Conversation.findOneAndUpdate(
        { _id: conversationId },
        {
          $setOnInsert: {
            _id: conversationId,
            title,
            createdAt: timestamp,
          },
          $set: {
            updatedAt: timestamp,
          },
        },
        {
          upsert: true,
          new: true,
          runValidators: true,
          // Manage createdAt/updatedAt explicitly so $setOnInsert.createdAt
          // and $set.updatedAt never conflict under Mongoose upsert rules.
          timestamps: false,
          lean: true,
        }
      );

      return {
        id: updated._id,
        title: updated.title,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      };
    } catch (error) {
      console.error(
        "Database write failed (upsertConversationMetadata):",
        error?.name || "DatabaseError"
      );
      throw new DatabaseError("Failed to save conversation metadata.");
    }
  }

  /**
   * 4. Persist a successful turn (conversation metadata upsert + user message +
   * assistant message).
   *
   * Ordering & timestamp strategy:
   * - Both messages use the same `turnTimestamp` Date.
   * - The user message is inserted and awaited before the assistant message so
   *   its ObjectId `_id` is deterministically lower as a tie-breaker.
   *
   * Failure semantics (important):
   * - Without a multi-document transaction (standalone MongoDB does not enable
   *   transactions by default), these writes are NOT atomic.
   * - If inserting the assistant message fails after the user message was
   *   written, we perform a best-effort cleanup of ONLY the newly inserted
   *   user message document (`_id: savedUserMessage._id`), never touching any
   *   previous conversation history.
   * - Partial persistence (such as updated metadata or an orphaned user message
   *   if cleanup fails) is logged clearly and surfaced as HTTP 500.
   */
  async function saveTurn(conversationId, userContent, assistantContent) {
    if (
      typeof userContent !== "string" ||
      userContent.trim().length === 0 ||
      typeof assistantContent !== "string" ||
      assistantContent.trim().length === 0
    ) {
      throw new DatabaseError(
        "Both user and assistant messages must be non-empty strings."
      );
    }

    const turnTimestamp = new Date();

    // Step 1: Upsert conversation metadata (throws DatabaseError if it fails).
    const conversation = await upsertConversationMetadata(
      conversationId,
      userContent,
      turnTimestamp
    );

    // Step 2: Persist the user message.
    let savedUserMessage = null;
    try {
      savedUserMessage = await Message.create({
        conversationId,
        role: "user",
        content: userContent,
        createdAt: turnTimestamp,
        updatedAt: turnTimestamp,
      });
    } catch (error) {
      console.error(
        "Database write failed (user message; metadata may have been updated):",
        error?.name || "DatabaseError"
      );
      throw new DatabaseError("Failed to persist user message.");
    }

    // Step 3: Persist the assistant message sequentially.
    try {
      await Message.create({
        conversationId,
        role: "assistant",
        content: assistantContent,
        createdAt: turnTimestamp,
        updatedAt: turnTimestamp,
      });
    } catch (error) {
      console.error(
        "Database write failed (assistant message):",
        error?.name || "DatabaseError"
      );

      // Best-effort cleanup of ONLY the newly created user message to avoid
      // leaving a half-written turn while never deleting older history.
      try {
        await Message.deleteOne({ _id: savedUserMessage._id });
      } catch (cleanupError) {
        console.error(
          "Partial persistence cleanup failed (orphaned user message may remain):",
          cleanupError?.name || "DatabaseError"
        );
      }

      throw new DatabaseError("Failed to persist assistant message.");
    }

    return { conversation };
  }

  /**
   * 5. List all saved conversations in most-recently-updated-first order.
   * Projects only `_id`, `title`, and `updatedAt`, mapping `_id` -> `id`.
   */
  async function listConversations() {
    try {
      const records = await Conversation.find({})
        .sort({ updatedAt: -1, _id: 1 })
        .select({ _id: 1, title: 1, updatedAt: 1 })
        .lean();

      return records.map((record) => ({
        id: record._id,
        title: record.title,
        updatedAt: record.updatedAt,
      }));
    } catch (error) {
      console.error(
        "Database read failed (listConversations):",
        error?.name || "DatabaseError"
      );
      throw new DatabaseError("Failed to list conversations.");
    }
  }

  /**
   * Delete a single conversation and all of its messages from MongoDB.
   * Preserves Assignment 01's DELETE /api/tutor/conversations/:id contract.
   */
  async function deleteConversation(conversationId) {
    try {
      const messageResult = await Message.deleteMany({ conversationId });
      const conversationResult = await Conversation.deleteOne({
        _id: conversationId,
      });

      return {
        deletedMessages: messageResult?.deletedCount || 0,
        deletedConversation: (conversationResult?.deletedCount || 0) > 0,
      };
    } catch (error) {
      console.error(
        "Database write failed (deleteConversation):",
        error?.name || "DatabaseError"
      );
      throw new DatabaseError("Failed to delete conversation history.");
    }
  }

  return {
    getConversationById,
    getMessagesByConversationId,
    upsertConversationMetadata,
    saveTurn,
    listConversations,
    deleteConversation,
  };
}

const defaultConversationService = createConversationService();

export const getConversationById = (conversationId) =>
  defaultConversationService.getConversationById(conversationId);

export const getMessagesByConversationId = (conversationId) =>
  defaultConversationService.getMessagesByConversationId(conversationId);

export const upsertConversationMetadata = (
  conversationId,
  firstPrompt,
  timestamp
) =>
  defaultConversationService.upsertConversationMetadata(
    conversationId,
    firstPrompt,
    timestamp
  );

export const saveTurn = (conversationId, userContent, assistantContent) =>
  defaultConversationService.saveTurn(
    conversationId,
    userContent,
    assistantContent
  );

export const listConversations = () =>
  defaultConversationService.listConversations();

export const deleteConversation = (conversationId) =>
  defaultConversationService.deleteConversation(conversationId);

export default defaultConversationService;
