import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/server.js";
import { createShoppingRouter } from "../src/routes/shopping.js";
import {
  buildShoppingAgent,
  getRegisteredTools,
  extractToolCalls,
  extractFinalResponseText,
} from "../src/agent/shoppingAgent.js";
import { TavilySearch } from "@langchain/tavily";
import { FakeListChatModel } from "@langchain/core/utils/testing";

async function withServer(app, fn) {
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

function createSilentLogger() {
  const logs = { info: [], error: [] };
  return {
    logs,
    info: (msg) => logs.info.push(msg),
    error: (msg) => logs.error.push(msg),
  };
}

describe("Agent tool registration & response extraction", () => {
  it("registers all required custom tools, bonus tool, and TavilySearch", () => {
    const testTavily = new TavilySearch({ tavilyApiKey: "test-placeholder-key" });
    const tools = getRegisteredTools(testTavily);
    const names = tools.map((t) => t.name);
    assert.deepEqual(names, [
      "search_product",
      "filter_products",
      "check_stock",
      "calculate_combined_price",
      "tavily_search",
    ]);

    // Verify createAgent() accepts all registered tools in a single agent instance
    const agent = buildShoppingAgent({
      model: new FakeListChatModel({ responses: ["ok"] }),
      tavilyTool: testTavily,
    });
    assert.equal(typeof agent.invoke, "function");
  });

  it("extracts tool calls across multiple turns", () => {
    const calls = extractToolCalls([
      { role: "user", content: "hi" },
      {
        role: "assistant",
        content: "",
        tool_calls: [
          { name: "search_product", args: { productName: "ASUS Vivobook" } },
          { name: "tavily_search", args: { query: "ASUS Vivobook price India" } },
        ],
      },
      { role: "tool", content: "{}" },
      { role: "assistant", content: "Final answer" },
    ]);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].name, "search_product");
    assert.equal(calls[1].name, "tavily_search");
  });

  it("extracts final text from string or content-block arrays", () => {
    assert.equal(
      extractFinalResponseText({
        messages: [{ _getType: () => "ai", content: "  INR 90,000  " }],
      }),
      "INR 90,000"
    );

    assert.equal(
      extractFinalResponseText({
        messages: [
          {
            _getType: () => "ai",
            content: [
              { type: "text", text: "ASUS Vivobook " },
              { type: "text", text: "is INR 55,000." },
            ],
          },
        ],
      }),
      "ASUS Vivobook is INR 55,000."
    );

    assert.equal(
      extractFinalResponseText({
        messages: [{ _getType: () => "tool", content: "raw tool output" }],
      }),
      ""
    );
  });
});

describe("POST /shopping/chat API validation & error handling", () => {
  it("returns 200 with { response } and logs tool executions", async () => {
    const logger = createSilentLogger();
    const fakeAgent = {
      async invoke() {
        return {
          messages: [
            {
              _getType: () => "ai",
              content: "",
              tool_calls: [{ name: "search_product", args: { productName: "MacBook Air" } }],
            },
            { _getType: () => "tool", content: '{"found":true}' },
            { _getType: () => "ai", content: "The MacBook Air costs INR 90,000 (3 in stock)." },
          ],
        };
      },
    };
    const app = createApp({ router: createShoppingRouter({ agent: fakeAgent, logger }) });

    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/shopping/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "Price of MacBook Air?" }),
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.deepEqual(body, {
        response: "The MacBook Air costs INR 90,000 (3 in stock).",
      });
      assert.ok(logger.logs.info.some((line) => line.includes("search_product")));
    });
  });

  it("returns 400 for missing, empty, whitespace-only, or non-string prompt", async () => {
    const logger = createSilentLogger();
    const fakeAgent = {
      async invoke() {
        throw new Error("Should not be called on invalid input");
      },
    };
    const app = createApp({ router: createShoppingRouter({ agent: fakeAgent, logger }) });

    await withServer(app, async (baseUrl) => {
      const invalidPayloads = [
        {},
        { prompt: "" },
        { prompt: "    \t\n  " },
        { prompt: 123 },
        { prompt: null },
        { prompt: ["hello"] },
      ];

      for (const payload of invalidPayloads) {
        const res = await fetch(`${baseUrl}/shopping/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        assert.equal(res.status, 400);
        const body = await res.json();
        assert.equal(typeof body.error, "string");
      }
    });
  });

  it("returns 400 for malformed JSON without exposing stack traces", async () => {
    const app = createApp({
      router: createShoppingRouter({
        agent: { async invoke() { return { messages: [] }; } },
        logger: createSilentLogger(),
      }),
    });

    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/shopping/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{bad json",
      });
      assert.equal(res.status, 400);
      const text = await res.text();
      assert.doesNotMatch(text, /SyntaxError|at\s+/);
    });
  });

  it("returns 502 on upstream agent failure without leaking internal errors or keys", async () => {
    const logger = createSilentLogger();
    const fakeAgent = {
      async invoke() {
        throw new Error("Simulated upstream failure with key SECRET_API_KEY_123");
      },
    };
    const app = createApp({ router: createShoppingRouter({ agent: fakeAgent, logger }) });

    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/shopping/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "Price of MacBook Air?" }),
      });
      assert.equal(res.status, 502);
      const text = await res.text();
      assert.doesNotMatch(text, /SECRET_API_KEY_123|Simulated upstream/);
      assert.doesNotMatch(logger.logs.error.join("\n"), /SECRET_API_KEY_123/);
    });
  });

  it("returns 502 when agent produces an empty final response", async () => {
    const logger = createSilentLogger();
    const fakeAgent = {
      async invoke() {
        return {
          messages: [{ _getType: () => "ai", content: "   " }],
        };
      },
    };
    const app = createApp({ router: createShoppingRouter({ agent: fakeAgent, logger }) });

    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/shopping/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "Price of MacBook Air?" }),
      });
      assert.equal(res.status, 502);
      const body = await res.json();
      assert.equal(typeof body.error, "string");
    });
  });

  it("serves GET /health", async () => {
    const app = createApp({
      router: createShoppingRouter({
        agent: { async invoke() { return { messages: [] }; } },
        logger: createSilentLogger(),
      }),
    });

    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/health`);
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.status, "ok");
    });
  });
});
