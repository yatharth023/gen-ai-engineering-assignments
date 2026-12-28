# Week 3 — Assignment 03: Persistent AI Conversation History

A continuation of **Week 3 Assignment 01** (`week-3/01-memory-enabled-tutor`) and **Assignment 02** (`week-3/02-multi-conversation-chat-ui`). This project **completely replaces** the in-memory JavaScript `Map` storage from Assignment 01 with **MongoDB + Mongoose** persistence, adds read-only conversation listing and message retrieval endpoints, and connects a bonus React multi-conversation UI directly to MongoDB as the single source of truth.

> **Preservation notice:** Assignments 01 and 02 remain untouched in their original folders (`week-3/01-memory-enabled-tutor` and `week-3/02-multi-conversation-chat-ui`) so their original submissions, tests, and screenshots stay intact.

---

## 1. Assignment Objective

Persist multi-turn AI coding-tutor conversations in MongoDB so that:
- Messages survive backend process restarts and browser refreshes.
- Only messages belonging to the requested `conversationId` are fetched and sent to Gemini (strict isolation).
- Persisted MongoDB history is actually included in the next model request (not just logged).
- Conversations are listed newest-updated-first with their original first-prompt title preserved.
- Invalid input (`400`), unknown conversations (`404`), AI provider failures (`502`), and MongoDB failures (`500`) return distinct, accurate HTTP status codes.
- No Map-based memory or browser storage (`localStorage`, `sessionStorage`, `IndexedDB`) is used.

---

## 2. Technologies Used

- **Backend:** Node.js (ESM), Express 5, Mongoose 8, MongoDB, LangChain (`@langchain/core`, `@langchain/google`), Google Gemini, `dotenv`, `cors`
- **Testing:** Node.js built-in test runner (`node --test`), Supertest
- **Bonus Frontend (`client/`):** React 19, Vite 6, Vitest, React Testing Library

---

## 3. Project Folder Structure

```text
week-3/03-persistent-conversation-history/
├── src/
│   ├── config/
│   │   ├── db.js                  # Mongoose connect/disconnect helpers
│   │   ├── env.js                 # Environment variable loading
│   │   └── llm.js                 # Cached LangChain ChatGoogle Gemini client
│   ├── models/
│   │   ├── Conversation.js        # "conversations" collection schema
│   │   └── Message.js             # "messages" collection schema + compound index
│   ├── services/
│   │   ├── conversationService.js # All MongoDB read/write/upsert/delete logic
│   │   └── aiService.js           # History assembly, Gemini call, persistence flow
│   ├── controllers/
│   │   ├── tutorController.js     # POST /api/tutor/chat & DELETE /api/tutor/conversations/:id
│   │   └── conversationController.js # GET /api/conversations & GET /api/conversations/:id/messages
│   ├── routes/
│   │   ├── tutorRoutes.js
│   │   └── conversationRoutes.js
│   ├── prompts/
│   │   └── tutorPrompt.js         # Reused Coding Tutor system prompt
│   ├── middleware/
│   │   └── errorHandler.js        # Distinguishes 400 / 404 / 500 / 502 safely
│   ├── utils/
│   │   └── validation.js          # Shared conversationId & prompt validation
│   ├── app.js                     # Express app factory (testable)
│   └── server.js                  # Connects to MongoDB, starts HTTP server
├── scripts/
│   └── verifyDb.js                # Prints collections, indexes, and documents
├── tests/
│   ├── conversationService.test.js # Unit tests (schemas, title, errors, cleanup)
│   └── persistentTutorApi.test.js  # Integration tests against real MongoDB
├── client/                        # Bonus React UI connected to MongoDB endpoints
│   ├── src/
│   │   ├── components/            # ChatApp, Sidebar, ChatHeader, MessageList, MessageInput, MessageBubble
│   │   ├── services/chatApi.js    # fetchConversations, fetchConversationMessages, sendChatMessage, delete
│   │   └── utils/conversationHelpers.js
│   └── tests/ChatApp.test.jsx     # Vitest + RTL tests
├── .env.example
├── package.json
└── README.md
```

---

## 4. Environment Variables

Copy `.env.example` to `.env` and fill in your local values (never commit `.env`):

```env
PORT=5002
MONGODB_URI=mongodb://127.0.0.1:27017/ai_tutor_persistent_history
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
LLM_TIMEOUT_MS=45000
DEBUG_TRACE=false
```

- `PORT` — HTTP port for the Express API (default `5002`).
- `MONGODB_URI` — MongoDB connection string (local MongoDB or Atlas URI).
- `GEMINI_API_KEY` — Google Gemini API key (never hardcoded or logged).
- `GEMINI_MODEL` — Gemini model name (e.g., `gemini-2.5-flash` or `gemini-3.5-flash-lite`).
- `LLM_TIMEOUT_MS` — Timeout for upstream model calls in milliseconds.
- `DEBUG_TRACE` — When `true`, logs sanitized metadata traces (role sequence, counts, persistence status — never secrets or raw text).

---

## 5. MongoDB Setup

Make sure MongoDB is running locally or supply a MongoDB Atlas connection string in `MONGODB_URI`.

On macOS with Homebrew:

```bash
brew services start mongodb-community
```

The application automatically creates the `conversations` and `messages` collections and ensures indexes exist.

---

## 6. Installation Instructions

Backend dependencies:

```bash
cd week-3/03-persistent-conversation-history
npm install
cp .env.example .env
# Edit .env with your GEMINI_API_KEY and MONGODB_URI
```

Bonus React frontend dependencies:

```bash
cd client
npm install
```

---

## 7. How to Start the Backend

```bash
cd week-3/03-persistent-conversation-history
npm start
# or with auto-reload:
npm run dev
```

Verify MongoDB connection health:

```bash
curl http://localhost:5002/api/health
```

---

## 8. How to Start the Frontend (Bonus)

In a separate terminal while the backend is running on port `5002`:

```bash
cd week-3/03-persistent-conversation-history/client
npm run dev
```

Open the Vite URL printed in the terminal (default `http://localhost:5174`).

---

## 9. Mongoose Schemas and Their Relationship

### A. `Conversation` (`conversations` collection)

| Field | Type | Rules |
|---|---|---|
| `_id` | `String` | Primary key; stores the client-supplied `conversationId` (`/^[A-Za-z0-9_-]{1,100}$/`). |
| `title` | `String` | Required, trimmed, max `100` characters. Generated once from the first user prompt. |
| `createdAt` | `Date` | Timestamp when conversation was first persisted. |
| `updatedAt` | `Date` | Timestamp updated on every subsequent successful turn. |

### B. `Message` (`messages` collection)

| Field | Type | Rules |
|---|---|---|
| `_id` | `ObjectId` | Auto-generated MongoDB ObjectId; also used as a deterministic tie-breaker. |
| `conversationId` | `String` | Required logical reference matching `Conversation._id`. |
| `role` | `String` | Required enum: `"user"` or `"assistant"`. |
| `content` | `String` | Required non-empty string. |
| `createdAt` | `Date` | Creation timestamp. |
| `updatedAt` | `Date` | Update timestamp. |

### Relationship Design

- Messages live in a **separate collection** rather than an embedded array inside `Conversation` so listing conversations stays small and long chats never risk MongoDB's 16 MB document size limit.
- `Message.conversationId` is a **logical reference** to `Conversation._id`. MongoDB does **not** enforce foreign-key constraints automatically; application queries enforce existence checks and conversation scoping.

---

## 10. Compound Index and Why It Is Needed

`Message` defines the compound index:

```js
messageSchema.index({ conversationId: 1, createdAt: 1, _id: 1 });
```

Why this exact order matters:
1. `conversationId: 1` narrows the index scan directly to one conversation (equality prefix).
2. `createdAt: 1` returns that conversation's messages already sorted oldest-to-newest.
3. `_id: 1` provides a deterministic tie-breaker when two messages share the exact same `createdAt` millisecond without requiring an in-memory sort.

`Conversation` also defines `{ updatedAt: -1 }` to accelerate newest-first listing.

---

## 11. API Endpoints

### `POST /api/tutor/chat` (Existing Assignment 01 Contract)

Request:

```json
{
  "conversationId": "assignment3-chat-1",
  "prompt": "Explain JavaScript closures."
}
```

Response (`200 OK`):

```json
{
  "conversationId": "assignment3-chat-1",
  "response": "A closure is a function that remembers variables from its outer lexical scope..."
}
```

### `GET /api/conversations`

Returns all saved conversations sorted by `updatedAt` descending (never invokes Gemini). Returns `[]` if the collection is empty.

Response (`200 OK`):

```json
[
  {
    "id": "assignment3-chat-2",
    "title": "Explain Python decorators.",
    "updatedAt": "2026-12-28T10:05:00.000Z"
  },
  {
    "id": "assignment3-chat-1",
    "title": "Explain JavaScript closures.",
    "updatedAt": "2026-12-28T10:00:00.000Z"
  }
]
```

### `GET /api/conversations/:id/messages`

Returns chronological messages for one existing conversation (never invokes Gemini). An existing conversation with no messages returns `{ conversationId, messages: [] }` (`200 OK`).

Response (`200 OK`):

```json
{
  "conversationId": "assignment3-chat-1",
  "messages": [
    {
      "role": "user",
      "content": "Explain JavaScript closures."
    },
    {
      "role": "assistant",
      "content": "A closure is..."
    }
  ]
}
```

### `DELETE /api/tutor/conversations/:id` (Preserved Assignment 01 Endpoint)

Deletes the specified conversation metadata and its messages from MongoDB (`204 No Content`).

---

## 12. HTTP Status Codes

| Scenario | HTTP Status |
|---|---:|
| Invalid `conversationId`, missing/empty/whitespace `prompt`, malformed JSON | `400` |
| Valid `conversationId` not found on `GET /api/conversations/:id/messages` | `404` |
| Gemini provider error, timeout, or empty AI response | `502` |
| MongoDB read or write failure | `500` |
| Successful chat turn | `200` |
| Successful `GET` endpoint | `200` |
| Successful conversation deletion | `204` |

---

## 13. How Persistent Conversation Memory Works

On every valid `POST /api/tutor/chat` request:
1. Validate `conversationId` (`/^[A-Za-z0-9_-]{1,100}$/`) and trimmed non-empty `prompt`.
2. Query MongoDB asynchronously for **only** that `conversationId`'s messages.
3. Assemble the LangChain message array:
   `[SystemMessage(TUTOR_SYSTEM_PROMPT), ...historicalMessages, HumanMessage(currentPrompt)]`.
   The current prompt appears **exactly once** at the end.
4. Invoke Gemini and verify the returned response text is non-empty.
5. Only after successful generation, upsert `Conversation` metadata and insert the `user` and `assistant` `Message` documents sequentially.
6. Return `{ conversationId, response }` **only after** all required writes resolve.

---

## 14. Why `.lean()` and Field Projection Are Used

- **`.lean()`** skips Mongoose document hydration and returns plain JavaScript objects, reducing memory and CPU overhead for read-only queries (`getConversationById`, `getMessagesByConversationId`, `listConversations`).
- **Field projection (`.select(...)`)** transfers only required fields from MongoDB (e.g., `role` and `content` for messages; `_id`, `title`, and `updatedAt` for listing) so internal metadata is neither unnecessarily loaded nor exposed in API responses.

---

## 15. How Chronological Ordering Works

When saving a turn, both the `user` message and the `assistant` message receive the same `turnTimestamp` Date, and the `user` message insert is awaited before the `assistant` message insert. Retrieval always sorts by:

```js
.sort({ createdAt: 1, _id: 1 })
```

If two messages have the same `createdAt`, MongoDB uses the ascending `ObjectId` (`_id`) as a deterministic tie-breaker so the `user` message always precedes the `assistant` reply.

---

## 16. How `$setOnInsert` Preserves the Original Title

`upsertConversationMetadata` calls `Conversation.findOneAndUpdate(...)` with `upsert: true`:

```js
{
  $setOnInsert: {
    _id: conversationId,
    title: generateConversationTitle(firstPrompt), // trimmed, max 100 chars
    createdAt: timestamp,
  },
  $set: {
    updatedAt: timestamp,
  },
}
```

- On the **first** turn, the document does not exist, so MongoDB inserts `_id`, `title`, `createdAt`, and `updatedAt`.
- On **subsequent** turns, `$setOnInsert` is ignored completely, so the original `title` and `createdAt` stay untouched while `updatedAt` advances to the new timestamp.

---

## 17. Provider Errors vs. Database Errors

- **Provider errors (`AIServiceError` → HTTP `502`):** Thrown only when Gemini fails, times out, or returns an empty response. No database writes happen when this occurs.
- **Database errors (`DatabaseError` / Mongoose errors → HTTP `500`):** Thrown when MongoDB reads or writes fail. Read failures abort before Gemini is called. Write failures prevent returning a false HTTP `200`. Neither error type exposes stack traces, API keys, or connection strings.

---

## 18. What Happens If a Write Fails Midway

Because standalone MongoDB instances do not enable multi-document transactions by default, persisting metadata + user message + assistant message is **not atomic**:
1. If metadata upsert fails → nothing is written; HTTP `500` is returned.
2. If user message insert fails after metadata upsert → metadata may have been created or its `updatedAt` updated, while no messages for this turn are stored. We do **not** delete existing conversation documents to avoid risking older history. HTTP `500` is returned.
3. If assistant message insert fails after user message insert → the service performs a best-effort `Message.deleteOne({ _id: savedUserMessage._id })` targeting **only** the newly created user message (never prior history). If cleanup itself fails, an orphaned user message may remain and is logged server-side. HTTP `500` is returned.

---

## 19. Why IDs Do Not Establish Ownership or Authorization

A `conversationId` is strictly a **partitioning key** for selecting which history bucket to read and write. Because this assignment has no user accounts, sessions, or JWT/OAuth authentication, any caller who knows or guesses a `conversationId` can read or append to that conversation. Treat IDs as identifiers, never as proof of ownership or access control.

---

## 20. Remaining Limitations

- **No authentication or authorization:** Conversation IDs are identifiers, not proof of ownership.
- **Concurrency:** Concurrent requests targeting the same `conversationId` can read stale history or produce interleaved message ordering. There is no distributed locking or optimistic concurrency control.
- **Unbounded history:** All previous messages in a conversation are sent to the model. Very long conversations will eventually exceed the model's context window.
- **Non-atomic writes:** Message-pair writes and metadata updates are not wrapped in a MongoDB transaction; partial persistence is possible on mid-turn write failures.
- **Persistence ≠ backup strategy:** Data survives backend restarts in MongoDB, but this does not provide automated backups, replication, retention policies, or disaster recovery.

---

## Verification & Testing

Run automated backend tests (unit + real MongoDB integration):

```bash
npm test
```

Inspect real MongoDB collections, indexes, and stored documents:

```bash
npm run verify:db
```

Run bonus React client tests and production build:

```bash
cd client
npm test
npm run build
```
