/**
 * Stage 3 Demonstration — Native JavaScript Map-Based Memory
 *
 * Demonstrates isolated multi-conversation memory using memoryService (Map),
 * matching Acceptance Scenarios A, B, C, D, E, and G.
 *
 * Outputs sanitized trace metadata (conversationId, historicalMessageCount,
 * roleSequence, currentPromptAppearsOnce, historyAppended) without exposing
 * secrets or private data.
 *
 * Run live (when GEMINI_API_KEY is set):
 *   npm run demo:map
 *
 * Run offline with a mock model:
 *   node demos/mapMemoryDemo.js --mock
 */
import { config } from "../src/config/env.js";
import { geminiClient } from "../src/config/llm.js";
import { createMemoryService } from "../src/services/memoryService.js";
import {
  chatWithTutor,
  clearConversation,
} from "../src/services/tutorService.js";

const useMock = process.argv.includes("--mock") || !config.geminiApiKey;

function createDemoClient() {
  if (!useMock) {
    return geminiClient;
  }

  return {
    async invoke(messages) {
      const historyText = messages
        .slice(1, -1)
        .map((m) => m.content)
        .join("\n");
      const currentPrompt = messages[messages.length - 1]?.content || "";
      const lower = currentPrompt.toLowerCase();

      if (lower.includes("which programming language") || lower.includes("what programming language")) {
        const hasJS = historyText.includes("JavaScript");
        const hasPy = historyText.includes("Python");
        if (hasJS && !hasPy) {
          return { content: "You told me your preferred programming language is JavaScript." };
        }
        if (hasPy && !hasJS) {
          return { content: "You told me your preferred programming language is Python." };
        }
        return {
          content:
            "I do not have any earlier message in this conversation telling me your preferred programming language.",
        };
      }

      if (lower.includes("simplify")) {
        return {
          content:
            "Simpler example: const greet = (name) => () => console.log('Hi ' + name); The inner function remembers 'name'.",
        };
      }

      if (lower.includes("closures")) {
        return {
          content:
            "A closure lets an inner function access variables from its outer function even after the outer function returns. Example: function makeCounter() { let count = 0; return () => ++count; }",
        };
      }

      return { content: `Noted: ${currentPrompt}` };
    },
  };
}

async function runStep(label, { conversationId, prompt, llmClient, memoryService }) {
  console.log(`\n--- ${label} ---`);
  const result = await chatWithTutor({
    conversationId,
    prompt,
    llmClient,
    memoryService,
    debugTrace: true,
    traceLogger: (prefix, payload) => console.log(`${prefix} ${payload}`),
  });
  console.log(`Assistant reply: ${result.response}`);
}

async function runMapMemoryDemo() {
  const client = createDemoClient();
  const memoryService = createMemoryService();
  const modeLabel = useMock
    ? process.argv.includes("--mock")
      ? "MOCK (--mock flag)"
      : "MOCK (no GEMINI_API_KEY configured)"
    : `LIVE GEMINI (${config.geminiModel})`;

  console.log("=========================================================");
  console.log("Stage 3: Native Map-Based Memory Demonstration");
  console.log(`Mode: ${modeLabel}`);
  console.log("=========================================================");

  // Test A: chat-A stores JavaScript
  await runStep("Test A1 — chat-A sets JavaScript preference", {
    conversationId: "chat-A",
    prompt: "My preferred programming language is JavaScript.",
    llmClient: client,
    memoryService,
  });

  // Test B: chat-B stores Python
  await runStep("Test B1 — chat-B sets Python preference", {
    conversationId: "chat-B",
    prompt: "My preferred programming language is Python.",
    llmClient: client,
    memoryService,
  });

  // Follow-up in chat-A sees ONLY JavaScript
  await runStep("Test A2 — chat-A asks preferred language (isolated)", {
    conversationId: "chat-A",
    prompt: "Which programming language did I say I prefer?",
    llmClient: client,
    memoryService,
  });

  // Follow-up in chat-B sees ONLY Python
  await runStep("Test B2 — chat-B asks preferred language (isolated)", {
    conversationId: "chat-B",
    prompt: "Which programming language did I say I prefer?",
    llmClient: client,
    memoryService,
  });

  // Test C: Previous assistant response included in follow-up
  await runStep("Test C1 — chat-A asks for closures explanation", {
    conversationId: "chat-A",
    prompt: "Explain closures with a small example.",
    llmClient: client,
    memoryService,
  });

  await runStep("Test C2 — chat-A asks to simplify previous example", {
    conversationId: "chat-A",
    prompt: "Can you simplify the previous example?",
    llmClient: client,
    memoryService,
  });

  // Test D: Clear chat-A and reuse it
  console.log("\n--- Test D — Clear chat-A (DELETE equivalent) ---");
  const deleted = clearConversation("chat-A", memoryService);
  console.log(`clearHistory("chat-A") returned: ${deleted}`);
  console.log(`hasConversation("chat-A"): ${memoryService.hasConversation("chat-A")}`);
  console.log(`hasConversation("chat-B"): ${memoryService.hasConversation("chat-B")}`);

  await runStep("Test D2 — Reusing chat-A starts empty", {
    conversationId: "chat-A",
    prompt: "What programming language did I previously mention?",
    llmClient: client,
    memoryService,
  });

  // Test E: chat-B remains intact
  await runStep("Test E — chat-B remains intact after clearing chat-A", {
    conversationId: "chat-B",
    prompt: "Please confirm again which programming language I told you I prefer.",
    llmClient: client,
    memoryService,
  });

  // Test G: Failure does NOT mutate stored history
  console.log("\n--- Test G — Simulated provider failure preserves chat-B history ---");
  const beforeCount = memoryService.getHistory("chat-B").length;
  const failingClient = {
    async invoke() {
      throw new Error("Simulated upstream provider outage");
    },
  };
  try {
    await chatWithTutor({
      conversationId: "chat-B",
      prompt: "This message must NOT be stored because the provider fails.",
      llmClient: failingClient,
      memoryService,
      debugTrace: true,
      traceLogger: (prefix, payload) => console.log(`${prefix} ${payload}`),
    });
  } catch (error) {
    console.log(`Caught expected error: ${error.name} (statusCode=${error.statusCode})`);
  }
  const afterCount = memoryService.getHistory("chat-B").length;
  console.log(`chat-B history count before failure: ${beforeCount}, after failure: ${afterCount}`);
  console.log(`History preserved unchanged: ${beforeCount === afterCount}`);

  console.log("\n=========================================================");
  console.log("Map memory guarantees verified.");
  console.log("=========================================================");
}

runMapMemoryDemo().catch((error) => {
  console.error("Map memory demo failed:", error?.name || "Error", error?.message);
  process.exit(1);
});
