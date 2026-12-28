# Submission Screenshots Checklist — Week 3 Assignment 02

Save your sanitized screenshots in this folder before submitting.
Make sure **no secrets** appear in any image (never show `GEMINI_API_KEY`, `.env` contents, or personal information).

---

## Setup Before Taking Screenshots

Open two terminals:

**Terminal 1 — Assignment 01 Backend (with sanitized trace logs):**
```bash
cd week-3/01-memory-enabled-tutor
DEBUG_TRACE=true npm start
```
*(Runs on `http://localhost:5002`.)*

**Terminal 2 — Assignment 02 Frontend:**
```bash
cd week-3/02-multi-conversation-chat-ui
cp .env.example .env   # only if .env does not exist yet
npm run dev
```
*(Open the printed Vite URL, normally `http://localhost:5173`.)*

In your browser, open **DevTools** (`Cmd + Option + I`) → **Network** tab → filter by **Fetch/XHR**.

---

## Required Screenshots

### 1. Initial State & UUID Creation
1. **`01-initial-empty-chat.png`**
   - Load `http://localhost:5173` fresh.
   - Show the sidebar with **1 conversation** (`New Chat`), the empty-state prompt area, and the **UUID** visible in the header (`ID: ...`).

### 2. Chat A — Follow-Up & Stable UUID (Test A)
2. **`02-test-a-chat-a-followup.png`**
   - Click **New Chat** (or use the initial chat), send:
     - `I am learning JavaScript. Explain closures.`
     - `Can you simplify the previous example?`
   - Keep DevTools **Network** tab visible showing both `POST /api/tutor/chat` requests (`200`).
3. **`03-test-a-network-same-uuid.png`**
   - Click the **first** and **second** `chat` requests (or capture the second request's **Payload** tab) proving both use the **exact same `conversationId` UUID** as the chat header, and the title stayed derived from the first message.

### 3. Chat B — New Chat & Distinct UUID (Test B)
4. **`04-test-b-new-chat-blank.png`**
   - Click **New Chat**.
   - Show that the transcript is **blank**, the sidebar lists **2 conversations**, and the header shows a **brand-new UUID** different from Chat A.
5. **`05-test-b-chat-b-network-new-uuid.png`**
   - In Chat B, send:
     - `I am learning React. Explain components.`
     - `Explain the previous topic in simpler terms.`
   - Show DevTools **Network → Payload** confirming Chat B uses its **new UUID** (different from Chat A) across both messages.

### 4. Conversation Isolation (Test C)
6. **`06-test-c-isolation-ui.png`**
   - In **Chat B**, send:
     - `What was the JavaScript example we discussed in the other conversation?`
   - Capture the reply confirming the assistant does **not** have Chat A's JavaScript context.
7. **`07-test-c-backend-trace-isolation.png`**
   - Capture **Terminal 1** showing the `[tutor-trace]` JSON logs from `DEBUG_TRACE=true`:
     - Chat A turns show growing `historicalMessageCount` (`0`, then `2`, `4`, ...).
     - Chat B's first turn shows `historicalMessageCount: 0` and `roleSequence: ["system","user"]` — proving Chat A's history was never sent to Gemini for Chat B.

### 5. Switching & Transcript Restoration (Test D)
8. **`08-test-d-switch-restore-chat-a.png`**
   - Clear the DevTools Network log first, then click **Chat A** in the sidebar.
   - Show Chat A's full JavaScript transcript restored, its original UUID back in the header, and **0 new network requests** triggered by switching.

### 6. Async Response Routing While Switching (Test E)
9. **`09-test-e-loading-switch-chat-b.png`**
   - In DevTools **Network**, switch throttling from *No throttling* to **Slow 3G** (or pause/delay the request).
   - Send a follow-up in **Chat A**, immediately switch to **Chat B** while Chat A shows the yellow pending dot.
   - Capture **Chat B** showing no loading spinner/blocking and Chat A showing the pending dot in the sidebar.
10. **`10-test-e-delayed-reply-in-chat-a.png`**
    - Reset throttling back to *No throttling* and wait for the request to finish.
    - First verify it did **not** appear in Chat B, then switch back to **Chat A** and capture the completed reply inside **Chat A only**.

### 7. Backend Failure Handling (Test F)
11. **`11-test-f-backend-failure-error.png`**
    - Either stop Terminal 1 (simulates a network failure) or temporarily set an invalid `GEMINI_API_KEY` and restart Terminal 1 (triggers **HTTP 502**).
    - Send a prompt in a chat.
    - Capture the red **Request failed** error banner, the preserved user message, **no fake assistant reply**, and the cleared loading state (input re-enabled).
    - *(Restore your valid `GEMINI_API_KEY` afterward if you tested 502.)*

### 8. Browser Refresh Resets Local State (Test G)
12. **`12-test-g-after-refresh-reset.png`**
    - With at least 2 conversations open in the sidebar, press **`Cmd + R`** to refresh the page.
    - Capture the fresh single empty `New Chat` with a **new UUID** (proving React state is in-memory only with no browser/MongoDB persistence).

### 9. Bonus (Optional)
13. **`13-bonus-delete-or-clear-server.png`**
    - Capture either clicking the sidebar trash icon (local-only delete) or clicking **Clear server memory** in the header showing the green confirmation notice (`DELETE /api/tutor/conversations/:id` → `204`).

### 10. Automated Tests & Build
14. **`14-automated-tests.png`**
    - Terminal showing `cd week-3/02-multi-conversation-chat-ui && npm test` with **23/23 passing** tests (and optionally `npm run build`).

---

## How to Capture Clean Screenshots (macOS)

- **Whole window (recommended):** `Cmd + Shift + 4`, then press `Space`, then click the browser or terminal window.
- **Custom region:** `Cmd + Shift + 4`, drag to select the area.
- **Screenshot toolbar:** `Cmd + Shift + 5` (lets you pick save location directly).
- Rename each file to match the numbered list above and move it into this `screenshots/` folder.
- Before committing, run `git status` to verify `.env` and `node_modules/` are ignored and no secrets are visible in any screenshot.
