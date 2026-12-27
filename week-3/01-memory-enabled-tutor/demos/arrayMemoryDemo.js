/**
 * Stage 2 Demonstration — Single Global Array Memory (UNSAFE INTERMEDIATE DEMO)
 *
 * Educational exercise only. DO NOT use a shared global array in the final API.
 * Demonstrates cross-conversation history leakage when multiple conversations
 * share one global array of { role, content } objects.
 *
 * Run live (when GEMINI_API_KEY is set):
 *   npm run demo:array
 *
 * Run offline with a mock model:
 *   node demos/arrayMemoryDemo.js --mock
 */
import {
  AIMessage,
  HumanMessage,
  SystemMessage,
} from "@langchain/core/messages";
import { config } from "../src/config/env.js";
import { geminiClient } from "../src/config/llm.js";
import { TUTOR_SYSTEM_PROMPT } from "../src/prompts/tutorPrompt.js";
import { extractTextFromAIResponse } from "../src/services/tutorService.js";

const useMock = process.argv.includes("--mock") || !config.geminiApiKey;

// UNSAFE: single shared array for ALL conversations.
const sharedGlobalHistory = [];

function createDemoClient() {
  if (!useMock) {
    return geminiClient;
  }

  return {
    async invoke(messages) {
      const priorText = messages
        .slice(1, -1)
        .map((m) => m.content)
        .join(" | ");

      if (
        priorText.includes("JavaScript") &&
        priorText.includes("Python")
      ) {
        return {
          content:
            "Conflicting history detected! Earlier messages mention BOTH JavaScript and Python because conversations A and B share one array.",
        };
      }
      if (priorText.includes("JavaScript")) {
        return {
          content:
            "Based on the shared history so far, I already see JavaScript mentioned earlier.",
        };
      }
      if (priorText.includes("Python")) {
        return { content: "Noted that your preferred language is Python." };
      }
      return { content: "Noted! How can I help you with coding today?" };
    },
  };
}

function buildMessagesFromGlobalArray(currentPrompt) {
  return [
    new SystemMessage(TUTOR_SYSTEM_PROMPT),
    ...sharedGlobalHistory.map((entry) =>
      entry.role === "user"
        ? new HumanMessage(entry.content)
        : new AIMessage(entry.content)
    ),
    new HumanMessage(currentPrompt),
  ];
}

function roleLabel(message) {
  if (message instanceof SystemMessage) return "system";
  if (message instanceof HumanMessage) return "user";
  if (message instanceof AIMessage) return "assistant";
  return message?.role || "unknown";
}

async function sendTurn(client, conversationLabel, prompt) {
  const messages = buildMessagesFromGlobalArray(prompt);

  console.log(`\n--- ${conversationLabel}: "${prompt}" ---`);
  console.log(
    `Global array messages sent before reply: ${sharedGlobalHistory.length}`
  );
  console.log(`Role sequence: ${JSON.stringify(messages.map(roleLabel))}`);

  const result = await client.invoke(messages);
  const reply = extractTextFromAIResponse(result);

  sharedGlobalHistory.push(
    { role: "user", content: prompt },
    { role: "assistant", content: reply }
  );

  console.log(`Assistant reply: ${reply}`);
}

async function runArrayMemoryDemo() {
  const client = createDemoClient();
  const modeLabel = useMock
    ? process.argv.includes("--mock")
      ? "MOCK (--mock flag)"
      : "MOCK (no GEMINI_API_KEY configured)"
    : `LIVE GEMINI (${config.geminiModel})`;

  console.log("=========================================================");
  console.log("Stage 2: Single Global Array Memory (Cross-Talk Risk)");
  console.log(`Mode: ${modeLabel}`);
  console.log("WARNING: Educational demo only — NOT used in the API.");
  console.log("=========================================================");

  // Conversation A writes to the shared global array.
  await sendTurn(
    client,
    "Conversation A (Turn 1)",
    "My preferred programming language is JavaScript."
  );

  // Conversation B writes to the SAME shared global array.
  await sendTurn(
    client,
    "Conversation B (Turn 1)",
    "My preferred programming language is Python."
  );

  // Conversation A follows up — Python from Conversation B leaks in!
  await sendTurn(
    client,
    "Conversation A (Follow-up)",
    "Which programming language did I say I preferred?"
  );

  console.log("\n--- Final Contents of sharedGlobalHistory Array ---");
  sharedGlobalHistory.forEach((entry, index) => {
    console.log(
      `  [${index}] { role: "${entry.role}", content: ${JSON.stringify(entry.content)} }`
    );
  });

  console.log("\n=========================================================");
  console.log("Why a single global array is unsafe:");
  console.log(
    "- Both Conversation A (JavaScript) and Conversation B (Python) are pushed"
  );
  console.log("  into the same array with no conversationId boundary.");
  console.log(
    "- When Conversation A asks its follow-up, Conversation B's messages are"
  );
  console.log("  included in the model input (cross-conversation leakage).");
  console.log(
    "- Clearing the array wipes ALL conversations simultaneously."
  );
  console.log(
    "- Stage 3 fixes this using a native JavaScript Map keyed by conversationId."
  );
  console.log("=========================================================");
}

runArrayMemoryDemo().catch((error) => {
  console.error("Array memory demo failed:", error?.name || "Error", error?.message);
  process.exit(1);
});
