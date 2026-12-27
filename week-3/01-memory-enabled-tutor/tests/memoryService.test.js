import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  createMemoryService,
  getHistory,
  addTurn,
  clearHistory,
  hasConversation,
} from "../src/services/memoryService.js";

describe("memoryService (native Map unit tests)", () => {
  let memory;

  beforeEach(() => {
    memory = createMemoryService();
  });

  it("1. returns an empty history and hasConversation=false for a new conversation ID", () => {
    assert.equal(memory.hasConversation("new-chat"), false);
    assert.deepEqual(memory.getHistory("new-chat"), []);
  });

  it("2. stores user and assistant messages in chronological order when adding a turn", () => {
    memory.addTurn("chat-1", "Hello", "Hi! How can I help?");

    assert.equal(memory.hasConversation("chat-1"), true);
    assert.deepEqual(memory.getHistory("chat-1"), [
      { role: "user", content: "Hello" },
      { role: "assistant", content: "Hi! How can I help?" },
    ]);
  });

  it("3. isolates histories across different conversation IDs", () => {
    memory.addTurn("chat-A", "I prefer JavaScript.", "Got it, JavaScript!");
    memory.addTurn("chat-B", "I prefer Python.", "Got it, Python!");

    const historyA = memory.getHistory("chat-A");
    const historyB = memory.getHistory("chat-B");

    assert.equal(historyA.length, 2);
    assert.equal(historyB.length, 2);
    assert.match(historyA[0].content, /JavaScript/);
    assert.doesNotMatch(JSON.stringify(historyA), /Python/);
    assert.match(historyB[0].content, /Python/);
    assert.doesNotMatch(JSON.stringify(historyB), /JavaScript/);
  });

  it("4. clearing chat-A does not clear chat-B", () => {
    memory.addTurn("chat-A", "JS question", "JS answer");
    memory.addTurn("chat-B", "Python question", "Python answer");

    const deleted = memory.clearHistory("chat-A");

    assert.equal(deleted, true);
    assert.equal(memory.hasConversation("chat-A"), false);
    assert.deepEqual(memory.getHistory("chat-A"), []);
    assert.equal(memory.hasConversation("chat-B"), true);
    assert.deepEqual(memory.getHistory("chat-B"), [
      { role: "user", content: "Python question" },
      { role: "assistant", content: "Python answer" },
    ]);
  });

  it("5. clearing an unknown conversation is safe and idempotent", () => {
    assert.equal(memory.clearHistory("does-not-exist"), false);
    assert.equal(memory.clearHistory("does-not-exist"), false);
    assert.equal(memory.hasConversation("does-not-exist"), false);
  });

  it("6. returned history copies cannot mutate internal Map state", () => {
    memory.addTurn("chat-1", "Original user message", "Original assistant message");

    const copy = memory.getHistory("chat-1");
    copy.push({ role: "user", content: "Injected message" });
    copy[0].content = "Tampered message";

    const freshCopy = memory.getHistory("chat-1");
    assert.equal(freshCopy.length, 2);
    assert.equal(freshCopy[0].content, "Original user message");
    assert.equal(freshCopy[1].content, "Original assistant message");
  });

  it("7. preserves chronological ordering across multiple turns", () => {
    memory.addTurn("chat-multi", "Turn 1 user", "Turn 1 assistant");
    memory.addTurn("chat-multi", "Turn 2 user", "Turn 2 assistant");
    memory.addTurn("chat-multi", "Turn 3 user", "Turn 3 assistant");

    assert.deepEqual(memory.getHistory("chat-multi"), [
      { role: "user", content: "Turn 1 user" },
      { role: "assistant", content: "Turn 1 assistant" },
      { role: "user", content: "Turn 2 user" },
      { role: "assistant", content: "Turn 2 assistant" },
      { role: "user", content: "Turn 3 user" },
      { role: "assistant", content: "Turn 3 assistant" },
    ]);
  });

  it("8. refuses to store empty or non-string messages", () => {
    assert.throws(() => memory.addTurn("chat-1", "", "valid"));
    assert.throws(() => memory.addTurn("chat-1", "valid", "   "));
    assert.throws(() => memory.addTurn("chat-1", null, "valid"));
    assert.throws(() => memory.addTurn("chat-1", "valid", undefined));
    assert.equal(memory.hasConversation("chat-1"), false);
  });

  it("9. module-level named exports operate on the shared default Map", () => {
    const testId = "default-export-unit-test";
    clearHistory(testId);
    assert.equal(hasConversation(testId), false);
    assert.deepEqual(getHistory(testId), []);

    addTurn(testId, "Default user", "Default assistant");
    assert.equal(hasConversation(testId), true);
    assert.equal(getHistory(testId).length, 2);

    clearHistory(testId);
    assert.equal(hasConversation(testId), false);
  });
});
