import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DatabaseError,
  createConversationService,
  generateConversationTitle,
} from "../src/services/conversationService.js";
import {
  MAX_CONVERSATION_TITLE_LENGTH,
  Conversation,
} from "../src/models/Conversation.js";
import { Message } from "../src/models/Message.js";

function createFailingQuery(error) {
  return {
    select() {
      return this;
    },
    sort() {
      return this;
    },
    async lean() {
      throw error;
    },
  };
}

describe("conversationService & Mongoose schema unit tests", () => {
  it("generateConversationTitle trims whitespace and truncates to 100 characters", () => {
    assert.equal(
      generateConversationTitle("   Explain JavaScript closures.   "),
      "Explain JavaScript closures."
    );

    const longPrompt = `  ${"A".repeat(140)}  `;
    const title = generateConversationTitle(longPrompt);
    assert.equal(title.length, MAX_CONVERSATION_TITLE_LENGTH);
    assert.equal(title, "A".repeat(100));
  });

  it("Conversation schema uses String _id, required title <= 100, timestamps, and collection 'conversations'", () => {
    assert.equal(Conversation.collection.collectionName, "conversations");
    assert.equal(Conversation.schema.path("_id").instance, "String");
    assert.equal(Conversation.schema.path("title").instance, "String");
    assert.equal(Conversation.schema.path("title").options.required, true);
    assert.equal(Conversation.schema.path("title").options.maxlength[0], 100);
    assert.equal(Conversation.schema.path("createdAt").instance, "Date");
    assert.equal(Conversation.schema.path("updatedAt").instance, "Date");
  });

  it("Message schema uses ObjectId _id, logical conversationId, role enum, required content, timestamps, and compound index", () => {
    assert.equal(Message.collection.collectionName, "messages");
    assert.equal(Message.schema.path("_id").instance, "ObjectId");
    assert.equal(Message.schema.path("conversationId").instance, "String");
    assert.equal(Message.schema.path("role").instance, "String");
    assert.deepEqual(Message.schema.path("role").options.enum.values, [
      "user",
      "assistant",
    ]);
    assert.equal(Message.schema.path("content").options.required, true);
    assert.equal(Message.schema.path("createdAt").instance, "Date");
    assert.equal(Message.schema.path("updatedAt").instance, "Date");

    const indexes = Message.schema.indexes();
    const hasCompoundIndex = indexes.some(
      ([fields]) =>
        fields.conversationId === 1 &&
        fields.createdAt === 1 &&
        fields._id === 1
    );
    assert.equal(
      hasCompoundIndex,
      true,
      "Expected compound index { conversationId: 1, createdAt: 1, _id: 1 }"
    );
  });

  it("saveTurn attempts best-effort cleanup of ONLY the newly inserted user message when assistant write fails", async () => {
    const deletedFilters = [];
    const createdDocs = [];

    const mockConversation = {
      async findOneAndUpdate(filter, update) {
        return {
          _id: filter._id,
          title: update.$setOnInsert.title,
          createdAt: update.$setOnInsert.createdAt,
          updatedAt: update.$set.updatedAt,
        };
      },
    };

    const mockMessage = {
      async create(doc) {
        createdDocs.push(doc);
        if (doc.role === "user") {
          return { _id: "new-user-msg-id", ...doc };
        }
        throw new Error("Simulated assistant write failure");
      },
      async deleteOne(filter) {
        deletedFilters.push(filter);
        return { deletedCount: 1 };
      },
    };

    const service = createConversationService({
      Conversation: mockConversation,
      Message: mockMessage,
    });

    await assert.rejects(
      () => service.saveTurn("chat-cleanup", "Hello", "Hi there"),
      (err) => err instanceof DatabaseError && err.statusCode === 500
    );

    assert.equal(createdDocs.length, 2);
    assert.deepEqual(deletedFilters, [{ _id: "new-user-msg-id" }]);
  });

  it("wraps MongoDB read failures in DatabaseError (status 500) without leaking internals", async () => {
    const secretError = new Error(
      "connection failed to mongodb://secret:password@host:27017"
    );

    const service = createConversationService({
      Conversation: {
        findById: () => createFailingQuery(secretError),
        find: () => createFailingQuery(secretError),
      },
      Message: {
        find: () => createFailingQuery(secretError),
      },
    });

    await assert.rejects(
      () => service.getConversationById("chat-1"),
      (err) =>
        err instanceof DatabaseError &&
        err.statusCode === 500 &&
        !err.message.includes("secret:password")
    );

    await assert.rejects(
      () => service.listConversations(),
      (err) =>
        err instanceof DatabaseError &&
        err.statusCode === 500 &&
        !err.message.includes("secret:password")
    );

    await assert.rejects(
      () => service.getMessagesByConversationId("chat-1"),
      (err) =>
        err instanceof DatabaseError &&
        err.statusCode === 500 &&
        !err.message.includes("secret:password")
    );
  });

  it("saveTurn throws DatabaseError (500) when user message write fails without attempting message delete", async () => {
    let deleteCalled = false;

    const service = createConversationService({
      Conversation: {
        async findOneAndUpdate(filter, update) {
          return {
            _id: filter._id,
            title: update.$setOnInsert.title,
            createdAt: update.$setOnInsert.createdAt,
            updatedAt: update.$set.updatedAt,
          };
        },
      },
      Message: {
        async create() {
          throw new Error("Simulated user write failure");
        },
        async deleteOne() {
          deleteCalled = true;
        },
      },
    });

    await assert.rejects(
      () => service.saveTurn("chat-user-fail", "Question", "Answer"),
      (err) => err instanceof DatabaseError && err.statusCode === 500
    );
    assert.equal(deleteCalled, false);
  });
});
