# Week 3 — Assignment 01: Memory-Enabled Coding Tutor

An independent Node.js + Express backend implementing multi-turn conversation memory for a programming tutor using **LangChain (`@langchain/google` + `@langchain/core/messages`)**, **Google Gemini**, and a **native JavaScript `Map`** keyed by `conversationId`.

No LangChain memory abstractions, external memory libraries, MongoDB, or file persistence are used.

---

## Features

- **Three demonstrable stages** of conversation memory:
  1. **Stateless** (`demos/statelessDemo.js`) — sends only the system prompt and current user prompt on every call.
  2. **Single global array** (`demos/arrayMemoryDemo.js`) — educational intermediate stage demonstrating cross-conversation leakage.
  3. **Native `Map` keyed by `conversationId`** (`src/services/memoryService.js`, `demos/mapMemoryDemo.js`) — final API architecture with isolated histories.
- **Strict conversation isolation** via `conversationId`.
- **Safe turn persistence** — stores `{ role: "user" }` and `{ role: "assistant" }` messages only after a successful, non-empty Gemini response.
- **Defensive copies** returned from `getHistory()` so callers cannot mutate internal `Map` state.
- **Deterministic input validation** before calling Gemini (`HTTP 400` on invalid/missing/oversized inputs).
- **Consistent error handling** (`HTTP 502` on provider failure or empty response, `HTTP 500` on unexpected errors, never leaking stack traces or API keys).
- **Optional sanitized debug tracing** (`DEBUG_TRACE=true`) showing `conversationId`, `historicalMessageCount`, `roleSequence`, `currentPromptAppearsOnce`, and `historyAppended` without logging secrets or private content.
- **Automated unit and API tests** using Node's built-in `node:test` runner and `supertest` (zero live API calls required).

---

## Technology Stack

- **Runtime:** Node.js (ES Modules)
- **Web Framework:** Express 5 (`express`, `cors`)
- **AI Integration:** `@langchain/google` (`ChatGoogle`), `@langchain/core` (`SystemMessage`, `HumanMessage`, `AIMessage`)
- **Configuration:** `dotenv`
- **Memory Store:** Native JavaScript `Map` (in-memory only)
- **Testing:** `node:test`, `node:assert/strict`, `supertest`

---

## Folder Structure

```text
week-3/
└── 01-memory-enabled-tutor/
    ├── src/
    │   ├── config/
    │   │   ├── env.js              # Environment loader and defaults
    │   │   └── llm.js              # Lazy singleton ChatGoogle model wrapper
    │   ├── prompts/
    │   │   └── tutorPrompt.js      # Tutor system prompt
    │   ├── services/
    │   │   ├── memoryService.js    # Native Map-based memory operations
    │   │   └── tutorService.js     # Message assembly, LLM invocation, trace logs
    │   ├── controllers/
    │   │   └── tutorController.js  # Request validation and HTTP responses
    │   ├── routes/
    │   │   └── tutorRoutes.js      # /api/tutor routes
    │   ├── middleware/
    │   │   └── errorHandler.js     # Centralized safe error handling
    │   ├── utils/
    │   │   └── validation.js       # conversationId & prompt validation
    │   ├── app.js                  # Express app factory (testable)
    │   └── server.js               # Server entry point
    ├── demos/
    │   ├── statelessDemo.js        # Stage 1: Stateless demonstration
    │   ├── arrayMemoryDemo.js      # Stage 2: Global array leakage demo
    │   └── mapMemoryDemo.js        # Stage 3: Map isolation & safety demo
    ├── tests/
    │   ├── memoryService.test.js   # Dependency-free node:test unit tests
    │   └── tutorApi.test.js        # Supertest API & model-input assertions
    ├── package.json
    ├── .env.example
    ├── .gitignore
    └── README.md
```

---

## Prerequisites

- **Node.js** 18+ (tested with Node.js v26)
- **npm**
- A **Google Gemini API key** (optional for unit tests, API tests, and `--mock` demos; required for live `/api/tutor/chat` calls)
- MongoDB is **not** required for this assignment.

---

## Installation

```bash
cd week-3/01-memory-enabled-tutor
npm install
```

---

## Environment Configuration

Copy the placeholder template and add your Gemini API key locally (`.env` is gitignored):

```bash
cp .env.example .env
```

```env
PORT=5002
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
LLM_TIMEOUT_MS=45000
DEBUG_TRACE=false
```

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `5002` | Port the Express server listens on |
| `GEMINI_API_KEY` | *(required for live calls)* | Google Gemini API key (`GOOGLE_API_KEY` is also accepted as fallback) |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model name passed to `ChatGoogle` |
| `LLM_TIMEOUT_MS` | `45000` | Upstream invocation timeout in milliseconds |
| `DEBUG_TRACE` | `false` | When `true`, prints sanitized metadata trace logs per turn |

---

## Running the Backend

```bash
# Production start
npm start

# Development watch mode
npm run dev

# Start with sanitized trace logging enabled
DEBUG_TRACE=true npm start
```

Health check:

```bash
curl http://localhost:5002/api/health
```

---

## Running Automated Tests

All automated tests mock the Gemini client and do **not** require a live API key:

```bash
# Run all tests (memoryService + tutorApi)
npm test

# Run only dependency-free Map memory unit tests
npm run test:memory

# Run only Supertest API tests
npm run test:api
```

---

## Running the Three Memory Demonstrations

Each script runs live Gemini automatically when `GEMINI_API_KEY` is set in `.env`, or falls back to a clearly labeled mock model when `--mock` is passed (or no key is configured).

```bash
# Stage 1 — Stateless tutor (no history sent on call #2)
npm run demo:stateless
node demos/statelessDemo.js --mock

# Stage 2 — Single global array (unsafe cross-conversation leakage)
npm run demo:array
node demos/arrayMemoryDemo.js --mock

# Stage 3 — Native Map-based memory (isolated histories, clear, failure safety)
npm run demo:map
node demos/mapMemoryDemo.js --mock
```

---

## API Documentation

### 1. Chat with the Tutor

- **Endpoint:** `POST /api/tutor/chat`
- **Request Body:**

```json
{
  "conversationId": "chat-1",
  "prompt": "I am a beginner learning closures. Explain with a small example."
}
```

- **Validation Rules:**
  - `conversationId`: required string matching `/^[A-Za-z0-9_-]{1,100}$/`
  - `prompt`: required string, non-empty after trimming, max `10000` characters
- **Success Response (`HTTP 200`):**

```json
{
  "conversationId": "chat-1",
  "response": "A closure is a function that remembers variables from its outer scope..."
}
```

- **Assembled Model Input Order:**
  1. `SystemMessage` — tutor instructions (kept separate from history)
  2. Prior `HumanMessage` / `AIMessage` turns for `conversationId` only, in chronological order
  3. Current `HumanMessage` — appended exactly once (not stored until generation succeeds)

### 2. Clear a Conversation

- **Endpoint:** `DELETE /api/tutor/conversations/:id`
- **Validation Rules:** `:id` must match `/^[A-Za-z0-9_-]{1,100}$/`
- **Success Response:** `HTTP 204 No Content` (empty body)
- **Behavior:** Deletes only that conversation's entry from the `Map`. Safe and idempotent on unknown IDs. Other conversations remain untouched.

### 3. Error Status Codes

| Situation | HTTP Status |
| --- | ---: |
| Successful chat | `200` |
| Successful clear (existing or unknown valid ID) | `204` |
| Missing or invalid `conversationId` | `400` |
| Missing, empty, invalid-type, or oversized `prompt` | `400` |
| Malformed JSON body | `400` |
| Gemini provider failure or timeout | `502` |
| Empty Gemini response | `502` |
| Unexpected application error | `500` |

> If Gemini fails or returns an empty response, existing conversation history is **never** modified.

---

## Postman Testing Instructions

Set `Base URL` to `http://localhost:5002` and run these requests in order to capture all acceptance scenarios:

1. **Test A — JavaScript isolation (`chat-A`)**
   - `POST /api/tutor/chat` with `{"conversationId":"chat-A","prompt":"My preferred programming language is JavaScript."}` → `200`
   - `POST /api/tutor/chat` with `{"conversationId":"chat-A","prompt":"Which programming language did I say I prefer?"}` → `200` (recalls JavaScript)
2. **Test B — Python isolation (`chat-B`)**
   - `POST /api/tutor/chat` with `{"conversationId":"chat-B","prompt":"My preferred programming language is Python."}` → `200`
   - `POST /api/tutor/chat` with `{"conversationId":"chat-B","prompt":"Which programming language did I say I prefer?"}` → `200` (recalls Python, not JavaScript)
3. **Test C — Previous assistant response**
   - `POST /api/tutor/chat` with `{"conversationId":"chat-A","prompt":"Explain closures with a small example."}` → `200`
   - `POST /api/tutor/chat` with `{"conversationId":"chat-A","prompt":"Can you simplify the previous example?"}` → `200` (previous assistant message included in model input)
4. **Test D — Clear `chat-A`**
   - `DELETE /api/tutor/conversations/chat-A` → `204` (empty body)
   - `POST /api/tutor/chat` with `{"conversationId":"chat-A","prompt":"What programming language did I previously mention?"}` → `200` (no prior `chat-A` history sent)
5. **Test E — `chat-B` remains intact**
   - `POST /api/tutor/chat` with `{"conversationId":"chat-B","prompt":"Which programming language did I say I prefer?"}` → `200` (Python is still recalled)
6. **Test F — Process restart behavior**
   - Stop the Node.js server (`Ctrl+C`), restart with `npm start`, reuse `chat-B`, and confirm previous `Map` history is gone.
7. **Test G — Failure safety**
   - Temporarily misconfigure `GEMINI_API_KEY` (or run the automated failure test), call `POST /api/tutor/chat`, verify `HTTP 502`, and confirm the prior valid history is unchanged.
8. **Validation checks**
   - Missing `conversationId` → `400`
   - Invalid `conversationId` (`"bad id!"`) → `400`
   - Empty/whitespace `prompt` → `400`
   - Oversized `prompt` (`> 10000` chars) → `400`

---

## Core Concepts & Design Notes

### Stateless vs. Stateful Applications
- **Stateless application:** Every model invocation contains only the system prompt and current user prompt. Earlier turns are not stored or resent, even if the model produces fluent text.
- **Application-managed memory (stateful):** LLMs like Gemini do not inherently remember prior HTTP requests. The backend itself stores past turns and explicitly resends them on every turn.

### Why a Single Global Array Is Unsafe
Storing all messages in one module-level array (`sharedGlobalHistory.push(...)`) mixes turns from every user and every conversation together. When Conversation A asks a follow-up, Conversation B's messages are leaked into the prompt, causing cross-talk, wrong answers, and privacy breaches. Clearing the array also wipes all conversations at once.

### Native JavaScript `Map` Operations
`src/services/memoryService.js` wraps a single `new Map()`:

- **`map.get(conversationId)`** — retrieves only that conversation's message array (returned as defensive shallow copies).
- **`map.set(conversationId, messages)`** — initializes a new array for a previously unseen conversation ID.
- **`map.has(conversationId)`** — checks whether a conversation currently exists in memory.
- **`map.delete(conversationId)`** — removes only the specified conversation ID, leaving all other keys untouched.

### Conversation Isolation & Independent Deletion
Because each key in the `Map` points to its own array instance, reading or deleting `chat-A` cannot touch `chat-B`. Reusing `chat-A` after deletion starts with `[]`.

### Why Memory Disappears After Restart
`Map` lives strictly in Node.js process RAM. When the process exits or restarts, the heap is reclaimed and the new process initializes an empty `Map`. Persistent chat history requires a database such as MongoDB, PostgreSQL, or Redis.

### Why `conversationId` Is NOT Authentication or Authorization
A `conversationId` is solely a **history partitioning key**. It does not verify who sent the request, prove ownership, or authorize access. Anyone who guesses or knows another ID can read or delete that conversation's context. This implementation is strictly a local classroom exercise, not a secure multi-user chat platform.

### Concurrency Limitations
If two HTTP requests for the **same** `conversationId` arrive simultaneously:
- Both may call `getHistory()` before either finishes calling Gemini.
- Both will construct prompts without the other's in-flight turn.
- Whichever response finishes first appends its turn first, potentially reordering or interleaving turns.

Strict per-conversation ordering requires request queueing or locking (intentionally omitted here to keep the implementation focused on core `Map` memory).

### Unbounded Memory Growth
The `Map` retains every successful turn until the conversation is explicitly cleared or the server restarts. Long-running conversations or many unique IDs can grow RAM usage indefinitely and eventually exceed model context limits. Production systems address this with:
- **Sliding-window memory** (keeping only the last *N* turns)
- **Conversation summarization** (compressing older turns into a running summary)
- **TTL / LRU eviction** (expiring inactive conversation IDs)
