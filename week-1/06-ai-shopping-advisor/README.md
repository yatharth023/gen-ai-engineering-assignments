# Assignment 06 — AI Shopping Advisor and Market Comparison Agent

A clean, beginner-friendly Node.js + Express backend powered by **LangChain**, **Google Gemini (`ChatGoogle`)**, **Tavily Search (`TavilySearch`)**, and **Zod**.

The agent uses deterministic JavaScript business functions for all store catalogue lookups, filtering, stock checks, and optional bundle price calculations, while reserving Tavily exclusively for external market research and online price comparisons.

---

## Project Structure

```text
ai-shopping-advisor/
├── package.json
├── .env.example
├── .gitignore
├── README.md
├── postman-collection.json
├── postman-screenshots/
│   └── README.md
├── src/
│   ├── data/
│   │   └── products.js           # Exact fictional store catalogue (INR)
│   ├── services/
│   │   └── catalogueService.js   # Independent business functions (+ bonus calc)
│   ├── tools/
│   │   └── shoppingTools.js      # LangChain tool() definitions + Zod schemas
│   ├── config/
│   │   └── clients.js            # Reusable ChatGoogle & TavilySearch instances
│   ├── agent/
│   │   └── shoppingAgent.js      # Single createAgent() with all tools & rules
│   ├── routes/
│   │   └── shopping.js           # POST /shopping/chat with validation & logging
│   └── server.js                 # Express server entrypoint
└── tests/
    ├── business.test.js          # Business logic & Zod schema unit tests
    ├── api.test.js               # API validation, 400/502 & tool-logging tests
    └── acceptance.test.js        # Live 7-scenario acceptance test runner
```

---

## Prerequisites

- **Node.js** 18+ (tested with Node 26)
- A **Google Gemini API key** from [Google AI Studio](https://aistudio.google.com/)
- A **Tavily API key** from [Tavily](https://tavily.com/)

---

## Installation & Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create your `.env` file from the template:
   ```bash
   cp .env.example .env
   ```

3. Fill in your API keys in `.env`:
   ```env
   PORT=3000
   GOOGLE_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-2.5-flash
   TAVILY_API_KEY=your_tavily_api_key_here
   ```
   > **Note:** Never commit `.env` or hardcode API keys in source files. `.env` is excluded by `.gitignore`.

---

## Environment Variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `3000` | Port for the Express server |
| `GOOGLE_API_KEY` | Yes | — | Google Gemini API key used by `ChatGoogle` |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Gemini model identifier |
| `TAVILY_API_KEY` | Yes (for external research) | — | Tavily API key used by `TavilySearch` |

---

## Run Commands

```bash
# Start the server
npm start

# Start with auto-reload (Node watch mode)
npm run dev

# Run unit + API validation tests (no API keys required)
npm test

# Run only business logic & Zod schema tests
npm run test:unit

# Run only Express API validation & error-handling tests
npm run test:api

# Run all 7 live acceptance tests (requires valid keys in .env)
npm run test:acceptance
```

---

## Tools Registered with the Agent

All tools are registered with a single `createAgent()` instance:

1. **`search_product`** — Exact internal catalogue lookup by product name (case- and whitespace-insensitive).
2. **`filter_products`** — Filters internal products by `category`, optional inclusive `maxPrice` (INR), and optional `minRamGB`.
3. **`check_stock`** — Returns stock quantity and clear `In stock` / `Out of stock` status.
4. **`calculate_combined_price`** *(optional bonus)* — Sums selected catalogue products and quantities in JavaScript and compares the total against an optional budget without modifying stock.
5. **`tavily_search`** — External web search for current online prices, specs, and market comparisons (with real retrieved URLs).

---

## API Documentation

### `GET /health`

Health check endpoint.

**Response (`200 OK`):**
```json
{
  "status": "ok",
  "service": "ai-shopping-advisor"
}
```

### `POST /shopping/chat`

Send a natural-language shopping question to the AI advisor.

**Request Body:**
```json
{
  "prompt": "I am a software engineering student looking for a laptop within 60000 with at least 16GB RAM. What should I buy from your store?"
}
```

**Success Response (`200 OK`):**
```json
{
  "response": "..."
}
```

**Validation Error (`400 Bad Request`):**
Returned for missing, empty, whitespace-only, non-string prompts, or malformed JSON.
```json
{
  "error": "Invalid request. 'prompt' must be a non-empty string."
}
```

**Upstream Error (`502 Bad Gateway`):**
Returned when Gemini, Tavily, or the agent fails, or when no non-empty final AI response text is produced. No stack traces, credentials, or internal error details are exposed.
```json
{
  "error": "Upstream AI or search service failed. Please try again later."
}
```

**Terminal Tool Logging:**
Each request logs the actual tool names and arguments invoked during the turn (without logging credentials):
```text
[Tool Execution] tool=filter_products args={"category":"laptop","maxPrice":60000,"minRamGB":16}
```

---

## Example Requests (`curl`)

```bash
# 1. Internal price lookup
curl -X POST http://localhost:3000/shopping/chat \
  -H "Content-Type: application/json" \
  -d '{"prompt": "Price of MacBook Air?"}'

# 2. Inclusive price filter
curl -X POST http://localhost:3000/shopping/chat \
  -H "Content-Type: application/json" \
  -d '{"prompt": "Laptops under or equal to INR 60,000?"}'

# 3. Stock check (out-of-stock item)
curl -X POST http://localhost:3000/shopping/chat \
  -H "Content-Type: application/json" \
  -d '{"prompt": "Is Dell Inspiron available?"}'

# 4. Budget + RAM recommendation
curl -X POST http://localhost:3000/shopping/chat \
  -H "Content-Type: application/json" \
  -d '{"prompt": "Recommend an available 16GB laptop within INR 60,000."}'

# 5. Internal + external market comparison (Tavily)
curl -X POST http://localhost:3000/shopping/chat \
  -H "Content-Type: application/json" \
  -d '{"prompt": "Compare ASUS Vivobook with online prices."}'

# 6. Multi-tool laptop + accessories query
curl -X POST http://localhost:3000/shopping/chat \
  -H "Content-Type: application/json" \
  -d '{"prompt": "Laptop and accessories within INR 60,000."}'

# 7. General knowledge (no tools needed)
curl -X POST http://localhost:3000/shopping/chat \
  -H "Content-Type: application/json" \
  -d '{"prompt": "What is an operating system?"}'

# Bonus: Combined bundle price calculation
curl -X POST http://localhost:3000/shopping/chat \
  -H "Content-Type: application/json" \
  -d '{"prompt": "How much is 1 ASUS Vivobook, 1 Logitech Mouse, and 1 Mechanical Keyboard with a budget of INR 60,000?"}'
```

---

## Postman Testing

1. Open Postman and import `postman-collection.json`.
2. Ensure the server is running (`npm start`) with valid API keys in `.env`.
3. Run each request in the collection (covers all 7 acceptance scenarios, the bonus combined price scenario, and HTTP 400 validation checks).
4. Save screenshots of your Postman responses inside `postman-screenshots/` (see `postman-screenshots/README.md`).

---

## Scope Notes

- Store catalogue prices are fictional and in INR.
- Store inventory is the sole authority for availability.
- External prices returned by Tavily are separated from store prices and include retrieved source URLs.
- No frontend, database, RAG, embeddings, persistent memory, or LangGraph is included.
