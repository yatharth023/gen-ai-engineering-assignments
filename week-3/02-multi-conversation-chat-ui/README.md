# Week 3 — Assignment 02: Multi-Conversation AI Chat UI

A React + Vite frontend that builds directly on top of **Week 3 Assignment 01 (`week-3/01-memory-enabled-tutor`)** to let students maintain independent, isolated study conversations — such as JavaScript interview preparation, React learning, Data Structures and Algorithms, and Backend development.

> **Continuation of Assignment 01:** This assignment does **not** create a second backend, LLM service, or memory store. It reuses the existing Assignment 01 Express server, Gemini configuration, and native JavaScript `Map` memory service (`POST /api/tutor/chat` and optional bonus `DELETE /api/tutor/conversations/:id`).

---

## Table of Contents

- [Features](#features)
- [Three-Layer Architecture (Important Concept)](#three-layer-architecture-important-concept)
- [Frontend State Architecture](#frontend-state-architecture)
- [UUID Generation & Reuse Strategy](#uuid-generation--reuse-strategy)
- [Asynchronous Response Routing](#asynchronous-response-routing)
- [Error Handling](#error-handling)
- [API Contract (Reused from Assignment 01)](#api-contract-reused-from-assignment-01)
- [Folder Structure](#folder-structure)
- [How to Run](#how-to-run)
- [Automated Tests](#automated-tests)
- [Testing with the Browser Network Tab](#testing-with-the-browser-network-tab)
- [Manual Acceptance Scenarios](#manual-acceptance-scenarios)
- [Screenshots to Capture](#screenshots-to-capture)
- [Key Conceptual Notes](#key-conceptual-notes)
- [Bonus Features](#bonus-features)

---

## Features

- Create new independent conversations with the **New Chat** button.
- Assign a native `crypto.randomUUID()` UUID to each conversation (never regenerated on render or per request).
- Sidebar showing all locally created conversations with title, creation time, message count, active highlight, pending indicator, and error indicator.
- Switch smoothly between conversations and restore each conversation's local transcript **without** calling the backend.
- Send `{ conversationId, prompt }` to `POST /api/tutor/chat` and validate `{ conversationId, response }`.
- Safe asynchronous response routing — switching chats while a request is pending still appends the reply strictly to the originating conversation.
- Per-conversation loading and error states so one pending or failed chat never blocks or leaks into another.
- Automatic one-time conversation title derived from the first user message (trimmed, collapsed whitespace, capped at 40 characters, no LLM call).
- Responsive layout supporting desktop and mobile screens.
- Keyboard ergonomics: `Enter` to send, `Shift+Enter` for a new line.
- Active conversation UUID displayed in the chat header with a **Copy** button for easy Network-tab verification.
- **Zero persistence:** React state memory only (no MongoDB, `localStorage`, `sessionStorage`, or `IndexedDB`).
- **Bonus:**
  - Local-only conversation deletion in the sidebar (clearly labeled; does not clear server `Map` memory).
  - **Clear server memory** button in the chat header calling `DELETE /api/tutor/conversations/:id`, with separate failure handling so local messages stay intact if the server clear fails.

---

## Three-Layer Architecture (Important Concept)

### 1. React UI state
- Stores the local conversation list, active conversation ID, visible transcripts, input text, and per-conversation pending/error flags.
- Controls which conversation the student is currently viewing.
- Disappears immediately after a browser refresh in this assignment.

### 2. Backend `Map` memory (`week-3/01-memory-enabled-tutor`)
- Stores successful `{ role: "user" | "assistant", content }` turns in Node.js server RAM keyed by `conversationId`.
- Uses `conversationId` strictly to isolate conversation histories.
- Disappears whenever the backend process restarts.

### 3. LLM model input (Gemini via LangChain)
- Each request explicitly sends `[SystemMessage, ...priorMatchingHistory, currentHumanMessage]`.
- Gemini does **not** automatically know the contents of React state or MongoDB.
- The Assignment 01 backend is responsible for retrieving only the matching `Map` entry and assembling the messages array.

> **Important:** A `conversationId` is a **history partitioning key**, **not** authentication or authorization. It does not prove user identity or ownership.

---

## Frontend State Architecture

All chat state lives inside [`src/components/ChatApp.jsx`](./src/components/ChatApp.jsx) using immutable React state updates:

- **`chatState`**: initialized in a **single lazy `useState` initializer** so `activeConversationId` always matches the initial conversation's UUID (even under React 19 `StrictMode` double-invocation):
  ```js
  {
    conversations: [
      {
        id: "uuid-from-crypto.randomUUID()",
        title: "New Chat",
        hasGeneratedTitle: false,
        messages: [
          { id: "uuid", role: "user", content: "...", createdAt: "ISO-timestamp" },
          { id: "uuid", role: "assistant", content: "...", createdAt: "ISO-timestamp" }
        ],
        createdAt: "ISO-timestamp"
      }
    ],
    activeConversationId: "uuid-from-crypto.randomUUID()"
  }
  ```
- **`input`**: current textarea value.
- **`pendingByConversationId`**: object map `{ [conversationId]: true }` tracking in-flight requests per chat.
- **`errorByConversationId`**: object map `{ [conversationId]: "error message" }` scoping errors strictly to the originating chat.
- **`noticeByConversationId`**: object map for bonus server-clear status notices.
- **`clearingByConversationId`**: object map tracking active `DELETE /api/tutor/conversations/:id` requests.
- **`pendingIdsRef`**: synchronous `Set` guard preventing duplicate submits before React re-renders.
- **`deletedIdsRef`**: synchronous `Set` guard ensuring late errors/responses never resurrect or pollute locally deleted chats.
- **Derived state:** The active conversation, visible transcript, loading indicator, and error banner are **derived** from `activeConversationId` — no duplicated message state.

---

## UUID Generation & Reuse Strategy

- Uses only the browser's native **`crypto.randomUUID()`** via `src/utils/conversationHelpers.js`.
- Generated **only** in:
  1. The lazy `useState` initializer for the initial empty conversation.
  2. The **New Chat** button handler (or fallback creation when deleting the last remaining conversation).
  3. Message creation helpers inside submit/response handlers.
- Never generates hardcoded IDs like `chat-1` or `chat-2`.
- Never generates a new conversation ID on render, on switching chats, or on follow-up messages.
- All messages in a conversation reuse that conversation's original UUID for its entire local lifetime.

---

## Asynchronous Response Routing

When the user submits a prompt:

1. Trim and validate non-empty input (empty/whitespace input aborts without calling the backend or clearing the input).
2. Capture `originatingId = activeConversation.id` and `submittedPrompt = trimmed` **before** any `await`.
3. Guard against duplicate submissions in that same conversation.
4. Immediately append the user message to `originatingId` and set the conversation title once (if `!hasGeneratedTitle`).
5. Set `pendingByConversationId[originatingId] = true` (other chats remain interactive).
6. Call `sendChatMessage(originatingId, submittedPrompt)`.
7. Validate that the response contains a non-empty string `response` and that `data.conversationId === originatingId`.
8. Immutably append the assistant reply **to `originatingId`** — never to whichever conversation happens to be active when the response resolves.
9. Clear `pendingByConversationId[originatingId]` in `finally` regardless of success or failure.

If the user switches from **Chat A** to **Chat B** while **Chat A**'s request is pending:
- **Chat B** shows no loading indicator and allows typing/sending independently.
- When **Chat A**'s response arrives, it appears only inside **Chat A**.
- Switching back to **Chat A** shows the completed reply.

---

## Error Handling

| Case | Behavior |
| --- | --- |
| **Empty / whitespace input** | Send disabled, Enter ignored, no request sent, no assistant bubble created, input preserved for correction. |
| **HTTP 502 / backend error** | Clear error banner scoped to the originating chat, no fake assistant reply added, user's message and prior history preserved, loading cleared for retry. |
| **Network failure** | Helpful connectivity error shown in the originating chat; prior successful turns preserved. |
| **Mismatched `conversationId`** | Rejected in `chatApi.js` (and defense-in-depth in `ChatApp.jsx`); never inserted into any transcript. |
| **Empty assistant reply** | Rejected in `chatApi.js`; error shown instead of inserting a blank assistant message. |
| **Server memory clear failure** | Local transcript is preserved and an explicit error is shown, distinguishing server failure from local state. |

---

## API Contract (Reused from Assignment 01)

- **Backend reused:** `week-3/01-memory-enabled-tutor` (default `http://localhost:5002`)
- **Chat endpoint:** `POST /api/tutor/chat`
  - **Request:**
    ```json
    {
      "conversationId": "THE_ORIGINATING_UUID",
      "prompt": "The user's message"
    }
    ```
  - **Success (`HTTP 200`):**
    ```json
    {
      "conversationId": "THE_SAME_UUID",
      "response": "The assistant response"
    }
    ```
- **Bonus clear endpoint:** `DELETE /api/tutor/conversations/:id` → `HTTP 204 No Content`
- **Configuration:** Read from `VITE_API_BASE_URL` in `.env` (defaults to `http://localhost:5002`). Leave empty to use Vite's dev proxy (`/api` → `http://localhost:5002`).
- **Secrets:** No Gemini API keys exist in the frontend; all LLM credentials stay strictly in `week-3/01-memory-enabled-tutor/.env`.

---

## Folder Structure

```text
week-3/
├── 01-memory-enabled-tutor/          # Reused backend (Express + Gemini + Map memory)
└── 02-multi-conversation-chat-ui/    # This assignment (React + Vite frontend)
    ├── index.html
    ├── package.json
    ├── vite.config.js
    ├── .env.example
    ├── .gitignore
    ├── README.md
    ├── src/
    │   ├── main.jsx
    │   ├── App.jsx
    │   ├── styles.css
    │   ├── services/
    │   │   └── chatApi.js            # Centralized fetch + validation service
    │   ├── utils/
    │   │   └── conversationHelpers.js # UUID, title, record & time helpers
    │   └── components/
    │       ├── ChatApp.jsx           # State, async routing, error & bonus actions
    │       ├── Sidebar.jsx           # Conversation list, New Chat, local delete
    │       ├── ChatHeader.jsx        # Title, UUID badge + copy, Clear server memory
    │       ├── MessageList.jsx       # Transcript, empty state, banners, loading
    │       ├── MessageBubble.jsx     # Distinct user vs assistant styling
    │       └── MessageInput.jsx      # Textarea, Enter/Shift+Enter, Send guard
    └── tests/
        ├── setup.js
        ├── chatApi.test.js           # API validation & title formatter unit tests
        └── ChatApp.test.jsx          # Component, isolation, routing & persistence tests
```

---

## How to Run

### 1. Start the Assignment 01 Backend

In Terminal 1:

```bash
cd week-3/01-memory-enabled-tutor
npm install
# Ensure .env exists with a valid GEMINI_API_KEY
DEBUG_TRACE=true npm start
```

Verify health:

```bash
curl http://localhost:5002/api/health
```

> Enabling `DEBUG_TRACE=true` prints sanitized metadata per turn (`conversationId`, `historicalMessageCount`, `roleSequence`, `currentPromptAppearsOnce`, `historyAppended`) so you can verify conversation isolation directly from backend traces without logging private prompt text or secrets.

### 2. Start the Assignment 02 Frontend

In Terminal 2:

```bash
cd week-3/02-multi-conversation-chat-ui
npm install
cp .env.example .env
npm run dev
```

Open the printed Vite URL (usually `http://localhost:5173`).

### 3. Production Build

```bash
npm run build
npm run preview
```

---

## Automated Tests

Tests use **Vitest**, **React Testing Library**, **@testing-library/user-event**, and **jsdom** with mocked API calls (zero live Gemini requests required):

```bash
cd week-3/02-multi-conversation-chat-ui
npm test
```

Coverage includes:
1. Initial load creates one empty conversation with a valid UUID v4.
2. **New Chat** generates a distinct UUID and starts with a blank transcript.
3. Follow-up messages in the same chat reuse the exact same UUID and preserve the title from the first message.
4. Switching chats restores the exact transcript without mixing messages or calling the backend.
5. Delayed response from Chat A is appended strictly to Chat A after switching to Chat B.
6. Empty/whitespace input does not call the backend or create messages.
7. HTTP 502 displays an error scoped to the originating chat, adds no fake assistant reply, preserves user messages, and clears loading.
8. Network failure displays a useful error and preserves prior successful messages.
9. Mismatched `conversationId` or empty response is rejected.
10. Refresh simulation (unmount + remount) clears local chat history and creates a new UUID.
11. Static and runtime checks confirm zero `localStorage`, `sessionStorage`, `IndexedDB`, or MongoDB usage.
12. Bonus local-only deletion and `DELETE /api/tutor/conversations/:id` behavior (including server-failure handling).

To also run the reused Assignment 01 backend test suite:

```bash
cd week-3/01-memory-enabled-tutor
npm test
```

---

## Testing with the Browser Network Tab

1. Open DevTools (`F12` or `Cmd+Opt+I`) → **Network** tab → filter by `Fetch/XHR`.
2. Send messages in Chat A and Chat B.
3. Click each `chat` request (`POST /api/tutor/chat`) and inspect:
   - **Payload / Request:** `{ "conversationId": "...", "prompt": "..." }`
   - **Response:** `{ "conversationId": "...", "response": "..." }`
4. Confirm:
   - Follow-ups inside Chat A send the **exact same** `conversationId`.
   - Chat B uses a **different** UUID.
   - Switching chats triggers **zero** network requests.

---

## Manual Acceptance Scenarios

- **Test A — Chat A:** Click **New Chat** → send `"I am learning JavaScript. Explain closures."` → send `"Can you simplify the previous example?"`. Confirm both requests share Chat A's UUID.
- **Test B — Chat B:** Click **New Chat** → send `"I am learning React. Explain components."` → send `"Explain the previous topic in simpler terms."`. Confirm both requests share a new UUID distinct from Chat A.
- **Test C — Conversation isolation:** In Chat B, ask `"What was the JavaScript example we discussed in the other conversation?"`. Verify both the answer and the backend `DEBUG_TRACE=true` log confirm Chat A's history was never included in Chat B's model input.
- **Test D — Switching:** Switch back to Chat A, verify its transcript is restored, send a follow-up, and verify it reuses Chat A's original UUID.
- **Test E — Switching during loading:** Throttle network (DevTools Network → Slow 3G) or use a delayed mock response; send a prompt in Chat A, immediately switch to Chat B, and wait for Chat A to complete. Confirm the reply appears in Chat A only.
- **Test F — Backend failure:** Stop the backend (or use an invalid `GEMINI_API_KEY` to trigger HTTP 502), send a prompt, and confirm a clear error banner appears, no fake assistant bubble is added, and prior messages remain intact.
- **Test G — Refresh:** Create two or more chats, refresh the browser, and confirm the local list resets to a single fresh empty chat with a new UUID.

---

## Screenshots to Capture

Capture sanitized screenshots (hide API keys and personal data) showing:
1. Two separate conversations listed in the sidebar (JavaScript vs. React).
2. **New Chat** creating a blank transcript with a new UUID.
3. Transcript restoration when switching back to Chat A.
4. Browser Network tab confirming stable UUIDs across follow-ups and a distinct UUID in Chat B.
5. Safe async response routing after switching chats during loading.
6. Failed request state (HTTP 502 or network error) with no fake assistant message.
7. Browser refresh resetting the local conversation list.

---

## Key Conceptual Notes

- **Why conversations disappear after refresh:** React state lives strictly in browser tab RAM. Because this assignment intentionally avoids MongoDB and browser storage (`localStorage`/`sessionStorage`/`IndexedDB`), refreshing re-initializes the app with a single new conversation.
- **Why this assignment does not require MongoDB:** The learning goal is managing UUID-keyed conversation isolation in React state while integrating with the Assignment 01 in-memory `Map` backend. Database persistence comes later when durable multi-session history is required.
- **Why `conversationId` is not security:** Anyone who obtains another `conversationId` can send prompts into or clear that `Map` entry. Real multi-user applications require authentication, session ownership checks, and database-level access control.

---

## Bonus Features

- **Local-only delete (sidebar trash icon):** Removes only the selected conversation from React state. If it was active, selects another remaining chat or creates a fresh empty one with a new UUID. Does **not** affect other chats and does **not** clear backend `Map` memory.
- **Clear server memory (header button):** Calls Assignment 01's `DELETE /api/tutor/conversations/:id` with the active UUID. Clears local messages only after the server confirms success; if the server request fails, local messages remain visible alongside an explicit error banner.
