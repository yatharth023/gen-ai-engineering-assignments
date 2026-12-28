import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";
import {
  AIMessage,
  HumanMessage,
  SystemMessage,
} from "@langchain/core/messages";
import { connectDB, disconnectDB } from "../src/config/db.js";
import { createApp } from "../src/app.js";
import { Conversation } from "../src/models/Conversation.js";
import { Message } from "../src/models/Message.js";
import { TUTOR_SYSTEM_PROMPT } from "../src/prompts/tutorPrompt.js";
import {
  DatabaseError,
  createConversationService,
} from "../src/services/conversationService.js";

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI ||
  "mongodb://127.0.0.1:27017/ai_tutor_persistent_history_test";

function createMockLLM(handler) {
  const calls = [];
  const client = {
    async invoke(messages) {
      calls.push(messages);
      if (handler) {
        return handler(messages, calls.length);
      }
      const last = messages[messages.length - 1]?.content || "";
      return new AIMessage(`Mock reply for: ${last}`);
    },
  };
  return { client, calls };
}

function summarizeMessages(messages) {
  return messages.map((msg) => {
    if (msg instanceof SystemMessage) {
      return { role: "system", content: msg.content };
    }
    if (msg instanceof HumanMessage) {
      return { role: "user", content: msg.content };
    }
    if (msg instanceof AIMessage) {
      return { role: "assistant", content: msg.content };
    }
    return { role: "unknown", content: msg?.content };
  });
}

describe("Persistent AI Conversation History API (MongoDB Integration)", () => {
  let mock;
  let app;

  before(async () => {
    await connectDB(TEST_MONGODB_URI);
    await Promise.all([Conversation.syncIndexes(), Message.syncIndexes()]);
  });

  after(async () => {
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
    }
    await disconnectDB();
  });

  beforeEach(async () => {
    await Promise.all([Conversation.deleteMany({}), Message.deleteMany({})]);
    mock = createMockLLM();
    app = createApp({
      llmClient: mock.client,
      conversationService: createConversationService(),
      debugTrace: false,
    });
  });

  it("GET /api/health reports MongoDB storage and connected status", async () => {
    const res = await request(app).get("/api/health");
    assert.equal(res.status, 200);
    assert.equal(res.body.status, "ok");
    assert.equal(res.body.storage, "mongodb-mongoose");
    assert.equal(res.body.database, "connected");
  });

  it("Test 1: first successful conversation persists 1 Conversation doc and 2 Message docs", async () => {
    const res = await request(app).post("/api/tutor/chat").send({
      conversationId: "assignment3-chat-1",
      prompt: "Explain JavaScript closures.",
    });

    assert.equal(res.status, 200);
    assert.deepEqual(Object.keys(res.body).sort(), [
      "conversationId",
      "response",
    ]);
    assert.equal(res.body.conversationId, "assignment3-chat-1");
    assert.equal(typeof res.body.response, "string");
    assert.ok(res.body.response.length > 0);

    const conversations = await Conversation.find({}).lean();
    assert.equal(conversations.length, 1);
    assert.equal(conversations[0]._id, "assignment3-chat-1");
    assert.equal(conversations[0].title, "Explain JavaScript closures.");
    assert.ok(conversations[0].createdAt instanceof Date);
    assert.ok(conversations[0].updatedAt instanceof Date);

    const messages = await Message.find({
      conversationId: "assignment3-chat-1",
    })
      .sort({ createdAt: 1, _id: 1 })
      .lean();
    assert.equal(messages.length, 2);
    assert.equal(messages[0].role, "user");
    assert.equal(messages[0].content, "Explain JavaScript closures.");
    assert.equal(messages[1].role, "assistant");
    assert.equal(messages[1].content, res.body.response);

    // Ensure model received [system, current user]
    assert.equal(mock.calls.length, 1);
    const sent = summarizeMessages(mock.calls[0]);
    assert.deepEqual(
      sent.map((m) => m.role),
      ["system", "user"]
    );
    assert.equal(sent[0].content, TUTOR_SYSTEM_PROMPT);
    assert.equal(sent[1].content, "Explain JavaScript closures.");
  });

  it("Test 2: second turn preserves title, updates updatedAt, persists 4 messages, and passes history once", async () => {
    const firstRes = await request(app).post("/api/tutor/chat").send({
      conversationId: "assignment3-chat-1",
      prompt: "Explain JavaScript closures.",
    });
    assert.equal(firstRes.status, 200);

    const convAfterTurn1 = await Conversation.findById(
      "assignment3-chat-1"
    ).lean();

    // Ensure updatedAt measurably advances
    await new Promise((resolve) => setTimeout(resolve, 15));

    const secondPrompt = "Can you give me a practical example?";
    const secondRes = await request(app).post("/api/tutor/chat").send({
      conversationId: "assignment3-chat-1",
      prompt: secondPrompt,
    });
    assert.equal(secondRes.status, 200);

    const conversations = await Conversation.find({}).lean();
    assert.equal(conversations.length, 1);
    assert.equal(conversations[0].title, convAfterTurn1.title);
    assert.ok(
      conversations[0].updatedAt.getTime() > convAfterTurn1.updatedAt.getTime()
    );
    assert.equal(
      conversations[0].createdAt.getTime(),
      convAfterTurn1.createdAt.getTime()
    );

    const messages = await Message.find({
      conversationId: "assignment3-chat-1",
    })
      .sort({ createdAt: 1, _id: 1 })
      .lean();
    assert.equal(messages.length, 4);

    // Verify model received [system, u1, a1, u2] with u2 appearing once
    const sent = summarizeMessages(mock.calls[1]);
    assert.deepEqual(
      sent.map((m) => m.role),
      ["system", "user", "assistant", "user"]
    );
    assert.equal(sent[1].content, "Explain JavaScript closures.");
    assert.equal(sent[2].content, firstRes.body.response);
    assert.equal(sent[3].content, secondPrompt);

    const currentOccurrences = sent
      .slice(1)
      .filter((m) => m.role === "user" && m.content === secondPrompt).length;
    assert.equal(currentOccurrences, 1);
  });

  it("Test 3: conversation isolation prevents cross-conversation leakage", async () => {
    await request(app).post("/api/tutor/chat").send({
      conversationId: "assignment3-chat-1",
      prompt: "Explain JavaScript closures.",
    });

    await request(app).post("/api/tutor/chat").send({
      conversationId: "assignment3-chat-2",
      prompt: "Explain Python decorators.",
    });

    assert.equal(await Conversation.countDocuments(), 2);
    const chat2Messages = await Message.find({
      conversationId: "assignment3-chat-2",
    }).lean();
    assert.equal(chat2Messages.length, 2);

    const sentToChat2 = summarizeMessages(mock.calls[1]);
    assert.deepEqual(
      sentToChat2.map((m) => m.role),
      ["system", "user"]
    );
    assert.equal(sentToChat2[1].content, "Explain Python decorators.");
    assert.equal(
      sentToChat2.some((m) => m.content.includes("closures")),
      false
    );
  });

  it("Test 4: restart persistence retrieves MongoDB history after disconnect and fresh app creation", async () => {
    const firstTurn = await request(app).post("/api/tutor/chat").send({
      conversationId: "assignment3-restart-chat",
      prompt: "My favorite language is TypeScript.",
    });
    assert.equal(firstTurn.status, 200);

    // Simulate full backend stop and restart
    await disconnectDB();
    await connectDB(TEST_MONGODB_URI);

    const restartedMock = createMockLLM();
    const restartedApp = createApp({
      llmClient: restartedMock.client,
      conversationService: createConversationService(),
      debugTrace: false,
    });

    const followUp = await request(restartedApp).post("/api/tutor/chat").send({
      conversationId: "assignment3-restart-chat",
      prompt: "What did I say my favorite language is?",
    });
    assert.equal(followUp.status, 200);

    const sentAfterRestart = summarizeMessages(restartedMock.calls[0]);
    assert.deepEqual(
      sentAfterRestart.map((m) => m.role),
      ["system", "user", "assistant", "user"]
    );
    assert.equal(
      sentAfterRestart[1].content,
      "My favorite language is TypeScript."
    );
    assert.equal(sentAfterRestart[2].content, firstTurn.body.response);
    assert.equal(
      sentAfterRestart[3].content,
      "What did I say my favorite language is?"
    );
  });

  it("Test 5 & 11: GET /api/conversations returns [] when empty, sorts newest-first, projects exact fields, and never calls LLM", async () => {
    const emptyRes = await request(app).get("/api/conversations");
    assert.equal(emptyRes.status, 200);
    assert.deepEqual(emptyRes.body, []);

    await request(app).post("/api/tutor/chat").send({
      conversationId: "assignment3-chat-1",
      prompt: "Explain JavaScript closures.",
    });

    await new Promise((resolve) => setTimeout(resolve, 15));

    await request(app).post("/api/tutor/chat").send({
      conversationId: "assignment3-chat-2",
      prompt: "Explain React hooks.",
    });

    const callsBeforeGet = mock.calls.length;
    const listRes = await request(app).get("/api/conversations");

    assert.equal(listRes.status, 200);
    assert.equal(Array.isArray(listRes.body), true);
    assert.equal(listRes.body.length, 2);
    assert.equal(mock.calls.length, callsBeforeGet);

    // Most recently updated first
    assert.equal(listRes.body[0].id, "assignment3-chat-2");
    assert.equal(listRes.body[0].title, "Explain React hooks.");
    assert.equal(listRes.body[1].id, "assignment3-chat-1");
    assert.equal(listRes.body[1].title, "Explain JavaScript closures.");

    for (const item of listRes.body) {
      assert.deepEqual(Object.keys(item).sort(), [
        "id",
        "title",
        "updatedAt",
      ]);
      assert.equal(Number.isNaN(Date.parse(item.updatedAt)), false);
    }
  });

  it("Test 6 & 11: GET /api/conversations/:id/messages returns deterministic chronological messages with only role & content and never calls LLM", async () => {
    await request(app).post("/api/tutor/chat").send({
      conversationId: "assignment3-chat-1",
      prompt: "Explain JavaScript closures.",
    });
    await request(app).post("/api/tutor/chat").send({
      conversationId: "assignment3-chat-1",
      prompt: "Give me an example.",
    });

    const callsBeforeGet = mock.calls.length;
    const res = await request(app).get(
      "/api/conversations/assignment3-chat-1/messages"
    );

    assert.equal(res.status, 200);
    assert.equal(mock.calls.length, callsBeforeGet);
    assert.deepEqual(Object.keys(res.body).sort(), [
      "conversationId",
      "messages",
    ]);
    assert.equal(res.body.conversationId, "assignment3-chat-1");
    assert.equal(res.body.messages.length, 4);
    assert.deepEqual(
      res.body.messages.map((m) => m.role),
      ["user", "assistant", "user", "assistant"]
    );
    assert.equal(res.body.messages[0].content, "Explain JavaScript closures.");
    assert.equal(res.body.messages[2].content, "Give me an example.");

    for (const msg of res.body.messages) {
      assert.deepEqual(Object.keys(msg).sort(), ["content", "role"]);
    }
  });

  it("Test 6 (tie-breaker & empty existing conversation): resolves equal timestamps by _id and returns [] when existing conversation has 0 messages", async () => {
    const fixedTime = new Date("2026-12-28T10:00:00.000Z");
    await Conversation.create({
      _id: "tie-chat",
      title: "Tie-breaker test",
      createdAt: fixedTime,
      updatedAt: fixedTime,
    });

    // Empty conversation returns 200 with messages: []
    const emptyRes = await request(app).get(
      "/api/conversations/tie-chat/messages"
    );
    assert.equal(emptyRes.status, 200);
    assert.deepEqual(emptyRes.body, {
      conversationId: "tie-chat",
      messages: [],
    });

    // Insert three messages with identical timestamps and explicit ascending _ids
    const id1 = new mongoose.Types.ObjectId("677000000000000000000001");
    const id2 = new mongoose.Types.ObjectId("677000000000000000000002");
    const id3 = new mongoose.Types.ObjectId("677000000000000000000003");

    await Message.insertMany([
      {
        _id: id3,
        conversationId: "tie-chat",
        role: "user",
        content: "Third by _id",
        createdAt: fixedTime,
        updatedAt: fixedTime,
      },
      {
        _id: id1,
        conversationId: "tie-chat",
        role: "user",
        content: "First by _id",
        createdAt: fixedTime,
        updatedAt: fixedTime,
      },
      {
        _id: id2,
        conversationId: "tie-chat",
        role: "assistant",
        content: "Second by _id",
        createdAt: fixedTime,
        updatedAt: fixedTime,
      },
    ]);

    const res = await request(app).get("/api/conversations/tie-chat/messages");
    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.messages.map((m) => m.content),
      ["First by _id", "Second by _id", "Third by _id"]
    );
  });

  it("Test 7: unknown conversation returns HTTP 404 without calling LLM", async () => {
    const res = await request(app).get(
      "/api/conversations/unknown-chat/messages"
    );
    assert.equal(res.status, 404);
    assert.equal(typeof res.body.error, "string");
    assert.equal(mock.calls.length, 0);
  });

  it("Test 8: invalid inputs return HTTP 400 with zero LLM calls and zero DB writes", async () => {
    const invalidBodies = [
      { prompt: "Hello" },
      { conversationId: "", prompt: "Hello" },
      { conversationId: "bad id with spaces!", prompt: "Hello" },
      { conversationId: "valid-id" },
      { conversationId: "valid-id", prompt: "" },
      { conversationId: "valid-id", prompt: "   \n\t  " },
    ];

    for (const body of invalidBodies) {
      const res = await request(app).post("/api/tutor/chat").send(body);
      assert.equal(res.status, 400, `Expected 400 for ${JSON.stringify(body)}`);
    }

    const badGet = await request(app).get(
      "/api/conversations/bad%20id!/messages"
    );
    assert.equal(badGet.status, 400);

    assert.equal(mock.calls.length, 0);
    assert.equal(await Conversation.countDocuments(), 0);
    assert.equal(await Message.countDocuments(), 0);
  });

  it("Test 9: provider failure and empty AI response return HTTP 502 with nothing persisted", async () => {
    const failingApp = createApp({
      llmClient: {
        async invoke() {
          throw new Error("Simulated Gemini API failure");
        },
      },
      conversationService: createConversationService(),
      debugTrace: false,
    });

    const failRes = await request(failingApp).post("/api/tutor/chat").send({
      conversationId: "provider-fail-chat",
      prompt: "Explain promises.",
    });
    assert.equal(failRes.status, 502);
    assert.equal(await Conversation.countDocuments(), 0);
    assert.equal(await Message.countDocuments(), 0);

    const emptyApp = createApp({
      llmClient: {
        async invoke() {
          return new AIMessage("   ");
        },
      },
      conversationService: createConversationService(),
      debugTrace: false,
    });

    const emptyRes = await request(emptyApp).post("/api/tutor/chat").send({
      conversationId: "empty-ai-chat",
      prompt: "Explain async/await.",
    });
    assert.equal(emptyRes.status, 502);
    assert.equal(await Conversation.countDocuments(), 0);
    assert.equal(await Message.countDocuments(), 0);
  });

  it("Test 10: database read/write failures return HTTP 500 (never 502) and no false success", async () => {
    const failingReadService = {
      async getMessagesByConversationId() {
        throw new DatabaseError("Failed to retrieve conversation messages.");
      },
      async getConversationById() {
        throw new DatabaseError("Failed to retrieve conversation metadata.");
      },
      async listConversations() {
        throw new DatabaseError("Failed to list conversations.");
      },
      async saveTurn() {
        throw new DatabaseError("Failed to save turn.");
      },
      async deleteConversation() {
        throw new DatabaseError("Failed to delete conversation.");
      },
    };

    const readFailApp = createApp({
      llmClient: mock.client,
      conversationService: failingReadService,
      debugTrace: false,
    });

    const chatReadFail = await request(readFailApp)
      .post("/api/tutor/chat")
      .send({
        conversationId: "db-fail-chat",
        prompt: "Hello",
      });
    assert.equal(chatReadFail.status, 500);
    assert.equal(mock.calls.length, 0);

    const listFail = await request(readFailApp).get("/api/conversations");
    assert.equal(listFail.status, 500);

    const msgFail = await request(readFailApp).get(
      "/api/conversations/db-fail-chat/messages"
    );
    assert.equal(msgFail.status, 500);

    // Simulate write failure AFTER Gemini succeeds
    const failingWriteService = {
      async getMessagesByConversationId() {
        return [];
      },
      async saveTurn() {
        throw new DatabaseError("Failed to persist assistant message.");
      },
    };

    const writeFailApp = createApp({
      llmClient: mock.client,
      conversationService: failingWriteService,
      debugTrace: false,
    });

    const chatWriteFail = await request(writeFailApp)
      .post("/api/tutor/chat")
      .send({
        conversationId: "db-write-fail-chat",
        prompt: "Hello",
      });
    assert.equal(chatWriteFail.status, 500);
    assert.equal(chatWriteFail.body.response, undefined);
  });

  it("Test 12: long first prompt title is truncated to 100 chars and remains unchanged on turn 2", async () => {
    const longPrompt =
      "Please explain in great detail how JavaScript lexical scoping, closures, hoisting, and the event loop all work together in Node.js applications.";

    assert.ok(longPrompt.length > 100);

    const turn1 = await request(app).post("/api/tutor/chat").send({
      conversationId: "long-title-chat",
      prompt: `   ${longPrompt}   `,
    });
    assert.equal(turn1.status, 200);

    const conv1 = await Conversation.findById("long-title-chat").lean();
    assert.equal(conv1.title.length, 100);
    assert.equal(conv1.title, longPrompt.trim().slice(0, 100));

    const turn2 = await request(app).post("/api/tutor/chat").send({
      conversationId: "long-title-chat",
      prompt: "Now summarize that in one sentence.",
    });
    assert.equal(turn2.status, 200);

    const conv2 = await Conversation.findById("long-title-chat").lean();
    assert.equal(conv2.title, conv1.title);
  });

  it("DELETE /api/tutor/conversations/:id removes only that conversation from MongoDB", async () => {
    await request(app).post("/api/tutor/chat").send({
      conversationId: "chat-delete-a",
      prompt: "Keep nothing here.",
    });
    await request(app).post("/api/tutor/chat").send({
      conversationId: "chat-keep-b",
      prompt: "Keep everything here.",
    });

    const delRes = await request(app).delete(
      "/api/tutor/conversations/chat-delete-a"
    );
    assert.equal(delRes.status, 204);

    assert.equal(await Conversation.findById("chat-delete-a"), null);
    assert.equal(
      await Message.countDocuments({ conversationId: "chat-delete-a" }),
      0
    );
    assert.notEqual(await Conversation.findById("chat-keep-b"), null);
    assert.equal(
      await Message.countDocuments({ conversationId: "chat-keep-b" }),
      2
    );
  });

  it("verifies MongoDB compound index { conversationId: 1, createdAt: 1, _id: 1 } exists on messages collection", async () => {
    const indexes = await Message.collection.indexes();
    const found = indexes.some(
      (idx) =>
        idx.key &&
        idx.key.conversationId === 1 &&
        idx.key.createdAt === 1 &&
        idx.key._id === 1
    );
    assert.equal(found, true);
  });
});
