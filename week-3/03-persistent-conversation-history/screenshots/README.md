# Submission Screenshots Checklist — Week 3 Assignment 03

Save your sanitized screenshots in this folder before submitting.
Make sure **no secrets** appear in any image (never show `GEMINI_API_KEY`, `.env` contents, MongoDB Atlas passwords/connection strings, or personal data).

---

## Setup Before Taking Screenshots

Make sure MongoDB is running:
```bash
brew services start mongodb-community
```

**Terminal 1 — Backend (with sanitized trace logs):**
```bash
cd week-3/03-persistent-conversation-history
DEBUG_TRACE=true npm start
```
*(Runs on `http://localhost:5002`.)*

**Terminal 2 — Bonus React Frontend (for bonus UI screenshots):**
```bash
cd week-3/03-persistent-conversation-history/client
npm run dev
```
*(Opens on `http://localhost:5174`.)*

*(Optional cleanup before taking clean Postman screenshots)*:
```bash
curl -X DELETE http://localhost:5002/api/tutor/conversations/assignment3-chat-1
curl -X DELETE http://localhost:5002/api/tutor/conversations/assignment3-chat-2
curl -X DELETE http://localhost:5002/api/tutor/conversations/assignment3-long-title
```

---

## Required Screenshots

### 1. First Successful Conversation (Test 1)
1. **`01-test-1-first-chat-200.png`** *(Postman)*
   - `POST http://localhost:5002/api/tutor/chat`
   - Body:
     ```json
     {
       "conversationId": "assignment3-chat-1",
       "prompt": "Explain JavaScript closures."
     }
     ```
   - Capture **HTTP 200** with `{ "conversationId": "assignment3-chat-1", "response": "..." }`.

### 2. Second Turn & Memory Recall (Test 2)
2. **`02-test-2-second-turn-200.png`** *(Postman)*
   - `POST http://localhost:5002/api/tutor/chat`
   - Body:
     ```json
     {
       "conversationId": "assignment3-chat-1",
       "prompt": "Can you give me a practical example?"
     }
     ```
   - Capture **HTTP 200** showing the follow-up answer referring to JavaScript closures.

### 3. Conversation Isolation (Test 3)
3. **`03-test-3-isolation-chat-2-200.png`** *(Postman)*
   - `POST http://localhost:5002/api/tutor/chat`
   - Body:
     ```json
     {
       "conversationId": "assignment3-chat-2",
       "prompt": "Explain Python decorators."
     }
     ```
   - Capture **HTTP 200** for `assignment3-chat-2`.

### 4. Backend Restart Persistence (Test 4)
4. **`04-test-4-restart-terminal.png`** *(Terminal 1)*
   - Press `Ctrl + C` to stop the backend, then run `DEBUG_TRACE=true npm start` again.
   - Capture the server stopping, reconnecting to MongoDB, and the `[tutor-trace]` line after the follow-up request showing `historicalMessageCount: 4` and `roleSequence: ["system","user","assistant","user","assistant","user"]`.
5. **`05-test-4-after-restart-200.png`** *(Postman)*
   - After restarting, send `POST http://localhost:5002/api/tutor/chat`:
     ```json
     {
       "conversationId": "assignment3-chat-1",
       "prompt": "What programming concept did I ask you to explain in my very first message?"
     }
     ```
   - Capture **HTTP 200** showing Gemini correctly recalling **JavaScript closures** from MongoDB after restart.

### 5. Conversation Listing (Test 5)
6. **`06-test-5-list-conversations-200.png`** *(Postman)*
   - `GET http://localhost:5002/api/conversations`
   - Capture **HTTP 200** array sorted newest-updated first, with **only** `id`, `title`, and `updatedAt`.

### 6. Message Retrieval (Test 6)
7. **`07-test-6-get-messages-200.png`** *(Postman)*
   - `GET http://localhost:5002/api/conversations/assignment3-chat-1/messages`
   - Capture **HTTP 200** showing chronological `user`/`assistant` messages with **only** `role` and `content`.

### 7. Unknown Conversation (Test 7)
8. **`08-test-7-unknown-chat-404.png`** *(Postman)*
   - `GET http://localhost:5002/api/conversations/unknown-chat/messages`
   - Capture **HTTP 404** with clear JSON error message.

### 8. Invalid Inputs (Test 8)
9. **`09-test-8-invalid-id-400.png`** *(Postman)*
   - `POST http://localhost:5002/api/tutor/chat` with `{ "conversationId": "bad id!", "prompt": "Hello" }`
   - Capture **HTTP 400** validation error.
10. **`09b-test-8-empty-prompt-400.png`** *(Postman)*
    - `POST http://localhost:5002/api/tutor/chat` with `{ "conversationId": "assignment3-chat-1", "prompt": "   " }`
    - Capture **HTTP 400** validation error.

### 9. Provider Failure & Database Failure (Tests 9 & 10)
11. **`10-test-9-provider-failure-502.png`** *(Postman)*
    - Temporarily start the server with an invalid key: `GEMINI_API_KEY=invalid npm start` (do **not** show your real key).
    - Send `POST http://localhost:5002/api/tutor/chat` with `{ "conversationId": "fail-502-chat", "prompt": "Hello" }`.
    - Capture **HTTP 502** and confirm nothing was saved in MongoDB.
12. **`11-test-10-db-failure-500.png`** *(Postman)*
    - Temporarily start the server with an unreachable URI: `MONGODB_URI=mongodb://127.0.0.1:27099/bad npm start` or show `GET /api/conversations` returning **HTTP 500** from the automated test output (note: `server.js` connects on startup, so the easiest way to show HTTP 500 live is stopping MongoDB **after** the server starts, calling `GET /api/conversations`, capturing **500**, then restarting MongoDB with `brew services start mongodb-community`).

### 10. Title Truncation & Preservation (Test 12)
13. **`12-test-12-title-truncation.png`** *(Postman or MongoDB Compass)*
    - Send a first prompt longer than 100 characters to `assignment3-long-title`, then send a second short prompt (`"Summarize that."`).
    - Show the `title` is truncated to **100 characters** and stays unchanged after turn 2.

### 11. MongoDB Database Evidence (Section 11)
14. **`13-mongodb-conversations-collection.png`** *(MongoDB Compass)*
    - Open database `ai_tutor_persistent_history` → `conversations` collection.
    - Show `_id` matching `conversationId`, `title`, `createdAt`, and updated `updatedAt`.
15. **`14-mongodb-messages-collection.png`** *(MongoDB Compass)*
    - Open `messages` collection.
    - Show `_id` (`ObjectId`), `conversationId`, `role` (`user`/`assistant`), `content`, `createdAt`, `updatedAt`.
16. **`15-mongodb-compound-index.png`** *(MongoDB Compass → `messages` → Indexes tab)*
    - Show the compound index **`conversationId_1_createdAt_1__id_1`** (`{ conversationId: 1, createdAt: 1, _id: 1 }`).
17. **`16-verify-db-script.png`** *(Terminal)*
    - Run `npm run verify:db` and capture the collections, indexes, conversation metadata, and message previews.

### 12. Automated Tests
18. **`17-automated-backend-tests.png`** *(Terminal)*
    - Run `cd week-3/03-persistent-conversation-history && npm test` showing **21/21 passing**.

### 13. Bonus React Persistent UI (Section 9)
19. **`18-bonus-ui-after-refresh.png`** *(Browser)*
    - Open `http://localhost:5174`, press **`Cmd + R`** to refresh, and show saved MongoDB conversations still visible in the sidebar.
20. **`19-bonus-ui-reopen-conversation.png`** *(Browser + DevTools Network tab)*
    - Click a saved conversation in the sidebar.
    - Capture the loaded historical messages and the Network tab showing `GET /api/conversations` (`200`) and `GET /api/conversations/:id/messages` (`200`).
21. **`20-bonus-ui-tests-and-build.png`** *(Terminal)*
    - Run `cd week-3/03-persistent-conversation-history/client && npm test && npm run build` showing **5/5 passing** tests and a clean Vite build.

---

## How to Capture Clean Screenshots (macOS)

- **Whole window (recommended):** `Cmd + Shift + 4`, press `Space`, then click the Postman / MongoDB Compass / Terminal / Browser window.
- **Selected region:** `Cmd + Shift + 4`, drag to select the exact area.
- **Screenshot toolbar (set save folder directly):** `Cmd + Shift + 5` → **Options** → choose this `screenshots/` folder.
- **Before submitting:**
  - Verify no API key, `.env` file, or MongoDB credentials appear in any screenshot.
  - Run `git status` to ensure `.env` and `node_modules/` remain ignored.
