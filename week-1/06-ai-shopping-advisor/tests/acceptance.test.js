import "dotenv/config";
import { createApp } from "../src/server.js";

const SCENARIOS = [
  {
    id: 1,
    name: "Price of MacBook Air",
    prompt: "Price of MacBook Air?",
  },
  {
    id: 2,
    name: "Laptops under or equal to INR 60,000",
    prompt: "Laptops under or equal to INR 60,000?",
  },
  {
    id: 3,
    name: "Is Dell Inspiron available?",
    prompt: "Is Dell Inspiron available?",
  },
  {
    id: 4,
    name: "Recommend an available 16GB laptop within INR 60,000",
    prompt: "Recommend an available 16GB laptop within INR 60,000.",
  },
  {
    id: 5,
    name: "Compare ASUS Vivobook with online prices",
    prompt: "Compare ASUS Vivobook with online prices.",
  },
  {
    id: 6,
    name: "Laptop and accessories within INR 60,000",
    prompt: "Laptop and accessories within INR 60,000.",
  },
  {
    id: 7,
    name: "General knowledge (no tools)",
    prompt: "What is an operating system?",
  },
];

function isPlaceholder(val) {
  return !val || /your_.*_key_here/i.test(val);
}

async function runAcceptanceTests() {
  if (isPlaceholder(process.env.GOOGLE_API_KEY) || isPlaceholder(process.env.TAVILY_API_KEY)) {
    console.error(
      "Skipping live acceptance tests: GOOGLE_API_KEY and/or TAVILY_API_KEY are missing or still placeholders in .env."
    );
    console.error("Copy .env.example to .env, add valid API keys, and re-run: npm run test:acceptance");
    process.exitCode = 1;
    return;
  }

  const app = createApp();
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    for (const scenario of SCENARIOS) {
      console.log(`\n=== Scenario ${scenario.id}: ${scenario.name} ===`);
      console.log(`Prompt: ${scenario.prompt}`);

      const res = await fetch(`${baseUrl}/shopping/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: scenario.prompt }),
      });

      const body = await res.json();
      console.log(`HTTP Status: ${res.status}`);
      console.log("Response:", body.response || body.error);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

runAcceptanceTests().catch((error) => {
  console.error("Acceptance test runner failed:", error?.message || error);
  process.exitCode = 1;
});
