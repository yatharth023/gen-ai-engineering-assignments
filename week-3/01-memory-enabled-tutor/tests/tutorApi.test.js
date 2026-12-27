import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import {
  AIMessage,
  HumanMessage,
  SystemMessage,
} from "@langchain/core/messages";
import { createApp } from "../src/app.js";
import { createMemoryService } from "../src/services/memoryService.js";
import { TUTOR_SYSTEM_PROMPT } from "../src/prompts/tutorPrompt.js";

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

function messageSummary(messages) {
  return messages.map((msg) => {
    if (msg instanceof SystemMessage) return { role: "system", content: msg.content };
    if (msg instanceof HumanMessage) return { role: "user", content: msg.content };
    if (msg instanceof AIMessage) return { role: "assistant", content: msg.content };
    return { role: "unknown", content: msg?.content };
  });
}

describe("Memory-Enabled Tutor API (/api/tutor)", () => {
  let memoryService;
  let mock;
  let app;

  beforeEach(() => {
    memoryService = createMemoryService();
    mock = createMockLLM();
    app = createApp({
      llmClient: mock.client,
      memoryService,
      debugTrace: false,
    });
  });

  it("GET /api/health returns 200 without MongoDB", async () => {
    const res = await request(app).get("/api/health");
    assert.equal(res.status, 200);
    assert.equal(res.body.status, "ok");
    assert.equal(res.body.storage, "in-memory-map");
  });

  it("1. first message to chat-A returns HTTP 200 and sends [system, current user]", async () => {
    const prompt = "My preferred programming language is JavaScript.";
    const res = await request(app)
      .post("/api/tutor/chat")
      .send({ conversationId: "chat-A", prompt });

    assert.equal(res.status, 200);
    assert.equal(res.body.conversationId, "chat-A");
    assert.equal(typeof res.body.response, "string");
    assert.ok(res.body.response.length > 0);

    assert.equal(mock.calls.length, 1);
    const sent = messageSummary(mock.calls[0]);
    assert.equal(sent.length, 2);
    assert.equal(sent[0].role, "system");
    assert.equal(sent[0].content, TUTOR_SYSTEM_PROMPT);
    assert.equal(sent[1].role, "user");
    assert.equal(sent[1].content, prompt);
  });

  it("2. follow-up in chat-A includes previous user and assistant messages in chronological order and current prompt exactly once", async () => {
    const firstPrompt = "My preferred programming language is JavaScript.";
    const firstRes = await request(app)
      .post("/api/tutor/chat")
      .send({ conversationId: "chat-A", prompt: firstPrompt });

    assert.equal(firstRes.status, 200);

    const followUp = "Which programming language did I say I prefer?";
    const secondRes = await request(app)
      .post("/api/tutor/chat")
      .send({ conversationId: "chat-A", prompt: followUp });

    assert.equal(secondRes.status, 200);
    assert.equal(mock.calls.length, 2);

    const sent = messageSummary(mock.calls[1]);
    assert.deepEqual(
      sent.map((m) => m.role),
      ["system", "user", "assistant", "user"]
    );
    assert.equal(sent[0].content, TUTOR_SYSTEM_PROMPT);
    assert.equal(sent[1].content, firstPrompt);
    assert.equal(sent[2].content, firstRes.body.response);
    assert.equal(sent[3].content, followUp);

    const currentOccurrences = sent
      .slice(1)
      .filter((m) => m.role === "user" && m.content === followUp).length;
    assert.equal(currentOccurrences, 1);
  });

  it("3. chat-B cannot access chat-A's history (strict conversation isolation)", async () => {
    await request(app).post("/api/tutor/chat").send({
      conversationId: "chat-A",
      prompt: "My preferred programming language is JavaScript.",
    });

    await request(app).post("/api/tutor/chat").send({
      conversationId: "chat-B",
      prompt: "My preferred programming language is Python.",
    });

    const followUpB = await request(app).post("/api/tutor/chat").send({
      conversationId: "chat-B",
      prompt: "Which programming language did I say I prefer?",
    });

    assert.equal(followUpB.status, 200);
    const sentToB = messageSummary(mock.calls[2]);
    assert.deepEqual(
      sentToB.map((m) => m.role),
      ["system", "user", "assistant", "user"]
    );
    assert.match(JSON.stringify(sentToB), /Python/);
    assert.doesNotMatch(JSON.stringify(sentToB), /JavaScript/);
  });

  it("4. Test C: previous assistant response appears in follow-up model input", async () => {
    const firstTurn = await request(app).post("/api/tutor/chat").send({
      conversationId: "chat-A",
      prompt: "Explain closures with a small example.",
    });

    const secondTurn = await request(app).post("/api/tutor/chat").send({
      conversationId: "chat-A",
      prompt: "Can you simplify the previous example?",
    });

    assert.equal(firstTurn.status, 200);
    assert.equal(secondTurn.status, 200);

    const sent = messageSummary(mock.calls[1]);
    assert.equal(sent[2].role, "assistant");
    assert.equal(sent[2].content, firstTurn.body.response);
  });

  it("5-6. clearing chat-A returns HTTP 204 with empty body and reusing chat-A starts fresh while chat-B stays intact", async () => {
    await request(app).post("/api/tutor/chat").send({
      conversationId: "chat-A",
      prompt: "My preferred programming language is JavaScript.",
    });
    await request(app).post("/api/tutor/chat").send({
      conversationId: "chat-B",
      prompt: "My preferred programming language is Python.",
    });

    const deleteRes = await request(app).delete("/api/tutor/conversations/chat-A");
    assert.equal(deleteRes.status, 204);
    assert.equal(deleteRes.text, "");

    // Reusing chat-A must start with empty history
    await request(app).post("/api/tutor/chat").send({
      conversationId: "chat-A",
      prompt: "What programming language did I previously mention?",
    });
    const sentA = messageSummary(mock.calls[2]);
    assert.deepEqual(sentA.map((m) => m.role), ["system", "user"]);
    assert.doesNotMatch(JSON.stringify(sentA), /JavaScript/);

    // chat-B must still have its history
    await request(app).post("/api/tutor/chat").send({
      conversationId: "chat-B",
      prompt: "Which programming language did I say I prefer?",
    });
    const sentB = messageSummary(mock.calls[3]);
    assert.deepEqual(
      sentB.map((m) => m.role),
      ["system", "user", "assistant", "user"]
    );
    assert.match(JSON.stringify(sentB), /Python/);
  });

  it("clearing a nonexistent conversation ID returns HTTP 204 safely", async () => {
    const res = await request(app).delete("/api/tutor/conversations/unknown-id-123");
    assert.equal(res.status, 204);
    assert.equal(res.text, "");
  });

  it("7. missing conversationId returns HTTP 400 without calling the model", async () => {
    const res = await request(app)
      .post("/api/tutor/chat")
      .send({ prompt: "Explain recursion." });

    assert.equal(res.status, 400);
    assert.equal(mock.calls.length, 0);
  });

  it("8. invalid conversationId returns HTTP 400 on POST and DELETE without calling the model", async () => {
    const invalidIds = [
      "",
      "   ",
      "chat with spaces",
      "chat$special!",
      "../secret",
      "a".repeat(101),
      12345,
    ];

    for (const id of invalidIds) {
      const res = await request(app)
        .post("/api/tutor/chat")
        .send({ conversationId: id, prompt: "Explain promises." });
      assert.equal(res.status, 400, `Expected 400 for conversationId=${JSON.stringify(id)}`);
    }

    const delInvalid = await request(app).delete(
      `/api/tutor/conversations/${"a".repeat(101)}`
    );
    assert.equal(delInvalid.status, 400);

    const delSpace = await request(app).delete("/api/tutor/conversations/bad%20id");
    assert.equal(delSpace.status, 400);

    assert.equal(mock.calls.length, 0);
  });

  it("9. missing, empty, whitespace-only, or non-string prompt returns HTTP 400 without calling the model", async () => {
    const invalidPrompts = [undefined, null, "", "   \n\t  ", 42, ["hi"], { text: "hi" }];

    for (const prompt of invalidPrompts) {
      const res = await request(app)
        .post("/api/tutor/chat")
        .send({ conversationId: "chat-1", prompt });
      assert.equal(res.status, 400, `Expected 400 for prompt=${JSON.stringify(prompt)}`);
    }

    assert.equal(mock.calls.length, 0);
  });

  it("10. oversized prompt (>10000 chars) returns HTTP 400 without calling the model", async () => {
    const res = await request(app).post("/api/tutor/chat").send({
      conversationId: "chat-1",
      prompt: "x".repeat(10001),
    });

    assert.equal(res.status, 400);
    assert.equal(mock.calls.length, 0);
  });

  it("malformed JSON body returns HTTP 400", async () => {
    const res = await request(app)
      .post("/api/tutor/chat")
      .set("Content-Type", "application/json")
      .send('{"conversationId": "chat-1", broken');

    assert.equal(res.status, 400);
    assert.equal(mock.calls.length, 0);
  });

  it("11 & 13. Gemini provider failure returns HTTP 502, hides secrets/stack traces, and does not mutate history", async () => {
    const secretSentinel = "AIza-SECRET-DO-NOT-LEAK";
    const failingMock = createMockLLM((messages, callNumber) => {
      if (callNumber === 1) {
        return new AIMessage("First successful answer.");
      }
      throw new Error(`Provider failed with key ${secretSentinel}`);
    });

    const testApp = createApp({
      llmClient: failingMock.client,
      memoryService,
    });

    const first = await request(testApp).post("/api/tutor/chat").send({
      conversationId: "chat-fail",
      prompt: "Initial valid prompt.",
    });
    assert.equal(first.status, 200);

    const second = await request(testApp).post("/api/tutor/chat").send({
      conversationId: "chat-fail",
      prompt: "Prompt that triggers provider failure.",
    });
    assert.equal(second.status, 502);
    assert.doesNotMatch(JSON.stringify(second.body), new RegExp(secretSentinel));
    assert.equal(second.body.stack, undefined);

    // History must still contain only the first successful turn
    assert.deepEqual(memoryService.getHistory("chat-fail"), [
      { role: "user", content: "Initial valid prompt." },
      { role: "assistant", content: "First successful answer." },
    ]);
  });

  it("12 & 13. empty Gemini output returns HTTP 502 and does not mutate history", async () => {
    const emptyOutputs = ["", "   ", { content: "" }, { content: "   " }, { content: [] }, null];

    for (let i = 0; i < emptyOutputs.length; i += 1) {
      const localMemory = createMemoryService();
      const localMock = createMockLLM((messages, callNumber) => {
        if (callNumber === 1) {
          return new AIMessage("Seeded valid answer.");
        }
        return emptyOutputs[i];
      });
      const testApp = createApp({
        llmClient: localMock.client,
        memoryService: localMemory,
      });

      const ok = await request(testApp).post("/api/tutor/chat").send({
        conversationId: "chat-empty",
        prompt: "Valid first prompt.",
      });
      assert.equal(ok.status, 200);

      const fail = await request(testApp).post("/api/tutor/chat").send({
        conversationId: "chat-empty",
        prompt: "Should not be stored.",
      });
      assert.equal(fail.status, 502);

      assert.deepEqual(localMemory.getHistory("chat-empty"), [
        { role: "user", content: "Valid first prompt." },
        { role: "assistant", content: "Seeded valid answer." },
      ]);
    }
  });

  it("Test F: creating a fresh app/memory instance (restart simulation) loses previous history", async () => {
    const beforeRestartMemory = createMemoryService();
    const beforeApp = createApp({
      llmClient: mock.client,
      memoryService: beforeRestartMemory,
    });

    await request(beforeApp).post("/api/tutor/chat").send({
      conversationId: "chat-restart",
      prompt: "Remember I am studying JavaScript closures.",
    });
    await request(beforeApp).post("/api/tutor/chat").send({
      conversationId: "chat-restart",
      prompt: "Give me another example.",
    });
    assert.equal(beforeRestartMemory.getHistory("chat-restart").length, 4);

    // Simulate process restart with a brand-new Map instance
    const afterRestartMemory = createMemoryService();
    const afterApp = createApp({
      llmClient: mock.client,
      memoryService: afterRestartMemory,
    });

    await request(afterApp).post("/api/tutor/chat").send({
      conversationId: "chat-restart",
      prompt: "What was I studying?",
    });

    const latestCall = messageSummary(mock.calls[mock.calls.length - 1]);
    assert.deepEqual(latestCall.map((m) => m.role), ["system", "user"]);
    assert.doesNotMatch(JSON.stringify(latestCall), /closures/);
  });
});
