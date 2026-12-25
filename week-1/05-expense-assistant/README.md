# Assignment 05 — AI Smart Expense Assistant

A Node.js + Express backend for an **AI Smart Expense Assistant** built with LangChain (`createAgent()` and `tool()`), Google Gemini (`@langchain/google` `ChatGoogle`), and Zod. All financial calculations are performed deterministically in JavaScript—never by the LLM.

## Features

- `POST /expenses/chat` endpoint accepting `{ "prompt": "..." }`
- Reusable `ChatGoogle` model initialized once outside Express request handlers (`src/config/geminiModel.js`)
- Exact simulated monthly dataset in INR with a monthly budget of `INR 20,000` (`src/data/expensesData.js`)
- Deterministic JavaScript business functions using `reduce()` and `filter()` (`src/services/expenseService.js`)
- Four required custom LangChain tools + optional guarded write tool (`src/tools/expenseTools.js`):
  - `get_total_expenses` — returns total expenditure and transaction count
  - `get_category_expenses` — returns expenditure for a specific category (or a clear not-found result)
  - `get_expense_breakdown` — groups spending by category and identifies the highest-spending category
  - `get_budget_status` — returns monthly budget, total spent, remaining balance, and optional deterministic `proposedAmount` affordability analysis
  - `add_expense` *(optional bonus)* — adds a validated in-memory expense only when explicitly authorized in application logic (`authorizeAddExpense: true` in the request body)
- LangChain `createAgent()` assistant (`src/services/expenseAgentService.js`) supporting natural-language queries, multi-tool combined queries, untrusted-prompt isolation (`<user_prompt>...</user_prompt>`), and strict anti-fabrication rules
- Terminal logging of every tool call name and input so tool execution can be demonstrated
- Extracts only the final AI-generated natural-language response (`{ "response": "..." }`) with `HTTP 200`
- Request validation (`HTTP 400` on missing, `null`, non-string, empty, whitespace-only prompts, or malformed JSON)
- Safe error handling (`HTTP 502` on Gemini/agent errors or empty final responses without leaking stack traces, raw agent history, or API keys)

## Starter Dataset (Simulated Month, INR)

| ID | Category | Amount (INR) |
| -- | ------------- | ------------ |
| 1 | food | 450 |
| 2 | travel | 1,200 |
| 3 | shopping | 2,500 |
| 4 | food | 800 |
| 5 | entertainment | 1,500 |
| 6 | travel | 600 |
| 7 | food | 950 |
| 8 | shopping | 3,000 |
| 9 | utilities | 1,800 |
| 10 | entertainment | 700 |

- **Monthly Budget:** `INR 20,000`
- **Reference Totals:** Food `2,200` | Travel `1,800` | Shopping `5,500` | Entertainment `2,200` | Utilities `1,800` | Total Spent `13,500` | Remaining Balance `6,500`

## Project Structure

```text
05-expense-assistant/
├── .env.example
├── .gitignore
├── package.json
├── postman_collection.json               # Ready-to-import Postman test collection
├── README.md
├── screenshots/                          # Store Postman response screenshots here
├── src/
│   ├── app.js                            # Express app and JSON error middleware
│   ├── server.js                         # Startup env/model/tools/agent setup and HTTP listener
│   ├── config/
│   │   ├── env.js                        # Loads dotenv and validates environment variables
│   │   └── geminiModel.js                # Reusable ChatGoogle instance outside request handlers
│   ├── controllers/
│   │   └── expenseController.js          # Request validation and safe HTTP 200/400/502 responses
│   ├── data/
│   │   └── expensesData.js               # Starter expenses array and monthlyBudget (INR)
│   ├── routes/
│   │   └── expenseRoutes.js              # Defines POST /expenses/chat
│   ├── services/
│   │   ├── expenseAgentService.js        # createAgent(), system prompt, invocation, response extractor
│   │   └── expenseService.js             # Deterministic business functions (reduce/filter/arithmetic)
│   ├── tools/
│   │   └── expenseTools.js               # Zod-validated LangChain custom tools
│   └── utils/
│       ├── requestContext.js             # AsyncLocalStorage per-request write authorization context
│       └── validateRequest.js            # Validates POST /expenses/chat request payload
└── test/
    ├── expenseService.test.js            # Unit tests for deterministic business functions
    └── toolsAndApi.test.js               # Unit & integration tests for tools, validation, and Express API
```

## Setup & Environment Configuration

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create `.env` from `.env.example`:

   ```bash
   cp .env.example .env
   ```

3. Configure your Gemini API key and model in `.env`:

   ```env
   PORT=3000
   GOOGLE_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```

   > `GEMINI_API_KEY` is also accepted as a fallback if `GOOGLE_API_KEY` is not set. `.env` is ignored by Git via `.gitignore` so secrets are never committed.

## Running the Server & Tests

Start the server:

```bash
npm start
```

Start in watch mode during development:

```bash
npm run dev
```

Run the automated unit and API test suite (`node --test`):

```bash
npm test
```

The server listens on `http://localhost:3000` (or the `PORT` configured in `.env`).

## Endpoint Documentation

### `POST /expenses/chat`

#### Request Body

```json
{
  "prompt": "Where am I spending the most money and how much budget is left?"
}
```

Optional field for the `add_expense` bonus feature:
- `authorizeAddExpense` (`boolean`, default `false`): Must be explicitly `true` in the request payload before `add_expense` can modify the in-memory `expenses` array. Added expenses are stored in memory only and reset when the server restarts.

#### Success Response (`200 OK`)

```json
{
  "response": "Your highest spending category is shopping at INR 5,500, and you have INR 6,500 remaining in your monthly budget of INR 20,000."
}
```

#### Validation Error (`400 Bad Request`)

Returned when `prompt` is missing, `null`, non-string, empty, whitespace-only, or when the request body is invalid JSON:

```json
{
  "error": "The \"prompt\" field must not be empty or whitespace-only."
}
```

#### Upstream / Agent Error (`502 Bad Gateway`)

Returned when Gemini/agent execution fails or produces an empty final response (never exposes stack traces, raw tool history, or API keys):

```json
{
  "error": "Unable to process your expense request right now. Please try again later."
}
```

## Example `curl` Requests & Postman Testing

Import [`postman_collection.json`](./postman_collection.json) into Postman and save screenshots of tested requests in [`screenshots/`](./screenshots/).

```bash
# 1. Total expenses
curl -X POST http://localhost:3000/expenses/chat \
  -H "Content-Type: application/json" \
  -d '{"prompt": "How much have I spent?"}'

# 2. Category expenses
curl -X POST http://localhost:3000/expenses/chat \
  -H "Content-Type: application/json" \
  -d '{"prompt": "How much did I spend on food?"}'

# 3. Proposed purchase calculation
curl -X POST http://localhost:3000/expenses/chat \
  -H "Content-Type: application/json" \
  -d '{"prompt": "Can I spend another INR 8,000?"}'

# 4. Combined multi-tool question
curl -X POST http://localhost:3000/expenses/chat \
  -H "Content-Type: application/json" \
  -d '{"prompt": "Where am I spending the most money and how much budget is left?"}'

# 5. Unknown category
curl -X POST http://localhost:3000/expenses/chat \
  -H "Content-Type: application/json" \
  -d '{"prompt": "How much did I spend on rent?"}'

# 6. Invalid prompt (400)
curl -X POST http://localhost:3000/expenses/chat \
  -H "Content-Type: application/json" \
  -d '{"prompt": "   "}'
```