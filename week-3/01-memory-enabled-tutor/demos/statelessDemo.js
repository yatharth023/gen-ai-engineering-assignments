/**
 * Stage 1 Demonstration — Stateless Tutor
 *
 * Proves that without application-managed memory, each model call receives
 * ONLY:
 *   1. The system prompt
 *   2. The current user prompt
 *
 * Run live (when GEMINI_API_KEY is set):
 *   npm run demo:stateless
 *
 * Run offline with a mock model:
 *   node demos/statelessDemo.js --mock
 */
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { config } from "../src/config/env.js";
import { geminiClient } from "../src/config/llm.js";
import { TUTOR_SYSTEM_PROMPT } from "../src/prompts/tutorPrompt.js";
import { extractTextFromAIResponse } from "../src/services/tutorService.js";

const useMock = process.argv.includes("--mock") || !config.geminiApiKey;

function createDemoClient() {
  if (!useMock) {
    return geminiClient;
  }

  return {
    async invoke(messages) {
      const lastUser = messages[messages.length - 1]?.content || "";
      if (lastUser.toLowerCase().includes("closures")) {
        return {
          content:
            "A closure is a function that remembers variables from its outer lexical scope. Example: function makeCounter() { let n = 0; return () => ++n; }",
        };
      }
      return {
        content:
          "I do not have any earlier messages in this request, so I do not know which programming language you prefer.",
      };
    },
  };
}

function getRoleLabel(message) {
  if (message instanceof SystemMessage) return "system";
  if (message instanceof HumanMessage) return "user";
  return message?.role || "unknown";
}

function summarizeInput(callNumber, messages) {
  console.log(`\n--- Model Call #${callNumber} Input Inspection ---`);
  console.log(`Total messages sent to model: ${messages.length}`);
  console.log(`Role sequence: ${JSON.stringify(messages.map(getRoleLabel))}`);
  console.log(
    `Previous conversation messages included: ${Math.max(0, messages.length - 2)}`
  );
  messages.forEach((msg, index) => {
    const label = getRoleLabel(msg);
    const preview =
      label === "system"
        ? `[System prompt omitted for brevity, ${msg.content.length} chars]`
        : JSON.stringify(msg.content);
    console.log(`  [${index}] (${label}) ${preview}`);
  });
}

async function runStatelessDemo() {
  const client = createDemoClient();
  const modeLabel = useMock
    ? process.argv.includes("--mock")
      ? "MOCK (--mock flag)"
      : "MOCK (no GEMINI_API_KEY configured)"
    : `LIVE GEMINI (${config.geminiModel})`;

  console.log("=========================================================");
  console.log("Stage 1: Stateless Coding Tutor Demonstration");
  console.log(`Mode: ${modeLabel}`);
  console.log("=========================================================");

  const prompts = [
    "I am a beginner learning JavaScript closures. Please explain closures with a small example.",
    "What was the programming language I told you I preferred?",
  ];

  for (let i = 0; i < prompts.length; i += 1) {
    // Deliberately stateless: NO history is stored or retrieved.
    const messages = [
      new SystemMessage(TUTOR_SYSTEM_PROMPT),
      new HumanMessage(prompts[i]),
    ];

    summarizeInput(i + 1, messages);

    const result = await client.invoke(messages);
    const text = extractTextFromAIResponse(result);
    console.log(`\nModel Response #${i + 1}:\n${text}`);
  }

  console.log("\n=========================================================");
  console.log("Why this application is stateless:");
  console.log(
    "- Even though Gemini generates fluent text on Call #2, the application"
  );
  console.log(
    "  did not store or resend Call #1's user or assistant messages."
  );
  console.log(
    "- Evidence: Call #2's input has role sequence [\"system\", \"user\"] and"
  );
  console.log("  0 historical messages.");
  console.log("=========================================================");
}

runStatelessDemo().catch((error) => {
  console.error("Stateless demo failed:", error?.name || "Error", error?.message);
  process.exit(1);
});
