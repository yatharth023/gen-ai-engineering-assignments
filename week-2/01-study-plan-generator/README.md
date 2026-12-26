# Week 2 — Assignment 01: Personalized AI Study Plan Generator (StudyPilot AI)

Built by extending the existing **StudyPilot AI** MERN application (`level3/study-pilot-ai`) with a deterministic, safe **preview → edit → confirm** AI study plan workflow powered by LangChain + Gemini and MongoDB.

All existing StudyPilot features (Dashboard, Study Goals CRUD, Manual Study Plans CRUD with task tracking, `409` delete protection for goals linked to plans, AI Study Assistant chat with persistent memory, and legacy `POST /api/plans/generate`) remain intact.

---

## Responsibility Split: JavaScript/MongoDB vs. AI

### JavaScript and MongoDB Responsibilities (Deterministic & Authoritative)
- Validating request bodies, strict 24-hex MongoDB ObjectIds, deadlines, and daily study hours (`HTTP 400` before calling Gemini).
- Normalizing dates to UTC calendar-day boundaries (`00:00:00.000Z`) to prevent timezone and time-of-day off-by-one bugs.
- Calculating inclusive calendar days (`days = diffDays + 1`) and total available study hours (`availableHours = days * hoursPerDay`).
- Fetching authoritative goal records from MongoDB by `goalId` (ignoring client-supplied deadline, proficiency, or hours).
- Detecting stale previews via optimistic concurrency control (`goalVersion` compared to `goal.updatedAt.toISOString()`, returning `HTTP 409`).
- Validating confirmation payloads (non-blank text, `<= 50,000` characters, valid `previewId`).
- Protecting against duplicate confirmations using a unique partial index on `StudyPlan.previewId` (`HTTP 409`).
- Persisting approved plans with `source: "ai"` without re-invoking Gemini.

### AI Responsibilities (Gemini via LangChain)
- Creating a personalized, realistic day-wise plain-text learning schedule strictly within the backend-supplied day and hour budgets.
- Organizing the specified topics logically across Day 1 through Day N.
- Matching depth and pacing to the student's proficiency level.
- Suggesting practical hands-on exercises and revision/self-assessment activities.

---

## Project Structure

```text
01-study-plan-generator/
├── client/
│   ├── .env.example
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── styles.css
│       ├── services/api.js          # Attaches HTTP status + body to errors
│       └── pages/
│           ├── Dashboard.jsx
│           ├── Goals.jsx
│           ├── Plans.jsx            # Extended with AI Preview → Edit → Confirm workflow
│           └── Chat.jsx
└── server/
    ├── .env.example
    ├── package.json
    ├── app.js                       # Express app factory (testable)
    ├── index.js                     # DB connect + HTTP server entrypoint
    ├── config/db.js
    ├── models/
    │   ├── StudyGoal.js             # Existing model reused as-is
    │   ├── StudyPlan.js             # Existing model + optional unique previewId index
    │   ├── Conversation.js
    │   └── Message.js
    ├── utils/
    │   └── studySchedule.js         # Deterministic UTC date/day/hour validation + math
    ├── prompts/
    │   ├── PlanGenerationPrompt.js  # Separated system & user prompt templates
    │   └── ChatSystemPrompt.js
    ├── services/
    │   ├── llm.service.js           # Reusable LangChain Gemini model config (lazy init)
    │   ├── planner.service.js       # Reusable planner service (502 on failure/empty)
    │   └── memory.service.js
    ├── controllers/
    │   ├── ai.js                    # previewPlan, confirmPlan, legacy generatePlan, chat
    │   ├── goals.js
    │   └── plans.js
    ├── routes/
    │   ├── ai.js
    │   ├── goals.js
    │   └── plans.js                 # Adds POST /preview and POST /confirm
    ├── scripts/
    │   └── seed.js                  # Idempotent starter React goal seed
    └── tests/
        ├── studySchedule.test.js    # Unit tests (date math, prompts, planner service)
        └── plans.api.test.js        # API + MongoDB integration tests (scenarios 1–20)
```

---

## Setup & Run Instructions

### Prerequisites
- Node.js 20+
- MongoDB (local MongoDB Community Server or MongoDB Atlas)
- A Google Gemini API key

### 1. Configure & Run Backend

```bash
cd week-2/01-study-plan-generator/server
npm install
cp .env.example .env
# Edit .env and set MONGO_URI and GEMINI_API_KEY
```

Environment variables (`server/.env.example`):

| Variable | Example | Purpose |
|---|---|---|
| `PORT` | `8006` | Backend port (matches Vite proxy) |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Allowed CORS origin |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/studypilot_ai` | MongoDB connection URI |
| `GEMINI_API_KEY` | `your_gemini_api_key_here` | Gemini API key (never commit) |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Optional Gemini model override |

Seed the synthetic starter React goal (`Hooks`, `Routing`, `Redux` | deadline `+4` UTC days → **5 inclusive days** | `1.5` hrs/day → **7.5 total hours** | `Beginner`):

```bash
npm run seed
```

Start the API server:

```bash
npm run dev
```

### 2. Configure & Run Frontend

In a second terminal:

```bash
cd week-2/01-study-plan-generator/client
npm install
npm run dev
```

Open `http://localhost:5173` and navigate to **Plans**. (Optional: copy `client/.env.example` to `client/.env` if overriding `VITE_API_URL`.)

---

## API Contracts

### `POST /api/plans/preview`

Generates a day-wise AI study plan preview using verified MongoDB goal data. **Never creates or modifies any `StudyPlan` document.** Client-supplied fields such as `deadline`, `hoursPerDay`, `proficiency`, or `days` are ignored.

**Request:**
```json
{
  "goalId": "6b2fb5f01ed011b06ec3e06e"
}
```

**Response (`200 OK`):**
```json
{
  "goalId": "6b2fb5f01ed011b06ec3e06e",
  "previewId": "c3c9f3f2-0f7d-4e92-9f4e-2a7b0f6b9f11",
  "days": 5,
  "availableHours": 7.5,
  "goalVersion": "2026-12-26T12:41:20.030Z",
  "generatedPlan": "Day 1: Introduction to React Fundamentals and State Hook\n..."
}
```

### `POST /api/plans/confirm`

Validates and saves the student-approved (and optionally edited) plan with `source: "ai"`. **Does not call Gemini again.**

**Request:**
```json
{
  "goalId": "6b2fb5f01ed011b06ec3e06e",
  "previewId": "c3c9f3f2-0f7d-4e92-9f4e-2a7b0f6b9f11",
  "goalVersion": "2026-12-26T12:41:20.030Z",
  "generatedPlan": "Day 1: ...\n\nStudent Note: Focus extra on useEffect cleanup."
}
```

**Response (`201 Created`):**
Returns the saved `StudyPlan` document containing `goalId`, `title`, `generatedPlan` (exact submitted text), `source: "ai"`, `previewId`, `tasks`, `createdAt`, and `updatedAt`.

### HTTP Status Code Matrix

| Scenario | Status |
|---|---:|
| Successful preview / regeneration | `200` |
| Successful confirmation | `201` |
| Invalid `goalId`, malformed JSON, past deadline, `> 30` inclusive days, invalid hours, blank or `> 50,000` char plan, invalid `goalVersion` / `previewId` | `400` |
| Goal not found | `404` |
| Stale preview (goal changed after preview) or duplicate `previewId` confirmation | `409` |
| Gemini API failure or empty model response | `502` |
| MongoDB / server failure | `500` |

---

## Testing Instructions

### 1. Deterministic Unit Tests (no DB or API key required)
```bash
cd week-2/01-study-plan-generator/server
node --test tests/studySchedule.test.js
```

### 2. Full API + MongoDB Integration Tests
Requires a reachable MongoDB instance (defaults to `mongodb://127.0.0.1:27017/studypilot_ai_week2_test`; override via `TEST_MONGO_URI`):
```bash
cd week-2/01-study-plan-generator/server
TEST_MONGO_URI=mongodb://127.0.0.1:27017/studypilot_ai_week2_test node --test tests/plans.api.test.js
```

### 3. Production Frontend Build Check
```bash
cd week-2/01-study-plan-generator/client
npm run build
```

---

## Executed Test & Verification Evidence

### Automated Test Suites (Executed)
- **Unit tests (`tests/studySchedule.test.js`)**: `11 / 11` passed (`241ms`)
  - Deadline +4 UTC days → `5` days, `7.5` hrs
  - Deadline today across UTC boundaries → `1` day
  - Deadline +29 UTC days → `30` inclusive days (max allowed)
  - Past deadline, `> 30` days, invalid deadline, invalid/non-positive hours → `400`
  - Strict 24-hex ObjectId check (rejects 12-char ASCII strings)
  - Prompt contents check and planner service `502` error/empty handling (no secret leaks)
- **API + MongoDB integration tests (`tests/plans.api.test.js` against MongoDB 7.0)**: `18 / 18` passed (`676ms`)
  - Starter seed goal (`5` days, `7.5` hrs)
  - Valid preview (`200`), ignores spoofed client fields, `StudyPlan` count stays `0`
  - Today deadline preview (`1` day)
  - Regenerate / multiple previews (`StudyPlan` count stays `0`)
  - Past deadline, `> 30` days, invalid stored hours → `400`, Gemini invocation count `0`
  - Invalid `goalId` → `400`, unknown `goalId` → `404`
  - Empty Gemini response & thrown Gemini error → `502`, no plan saved, no secret/stack leak
  - Confirm valid preview → `201`, exactly `1` saved document, `source: "ai"`, Gemini NOT re-invoked
  - Confirm edited preview → exact edited text persisted
  - Goal edited after preview → confirm returns `409` (`STALE_PREVIEW`), `0` plans saved
  - Blank and `50,001`-char `generatedPlan` → `400`, `0` plans saved
  - Unknown goal during confirm → `404`, `0` plans saved
  - Bonus duplicate & concurrent confirm with same `previewId` → one `201`, remaining `409` (`DUPLICATE_CONFIRMATION`), exactly `1` document saved
  - Simulated DB outage → `500` without leaking credentials
  - Malformed JSON body → `400`
- **Frontend production build (`vite build`)**: succeeded (`319ms`, `dist/` built cleanly).

### Live Gemini + MongoDB End-to-End Evidence (Sanitized)
- **Seeded Starter Goal**:
  - `subject`: `"React Fundamentals"`, `topics`: `["Hooks", "Routing", "Redux"]`, `proficiency`: `"Beginner"`, `deadline`: `"2026-12-30"`, `startDate`: `"2026-12-26"`, `days`: `5`, `hoursPerDay`: `1.5`, `availableHours`: `7.5`
  - `StudyPlan` count before preview: **`0`**
- **`POST /api/plans/preview`** (real `gemini-3.5-flash-lite` via LangChain):
  - Status: **`200`**
  - Returned `days: 5`, `availableHours: 7.5`, `goalVersion: "2026-12-26T12:41:20.030Z"`, `generatedPlan` length: **`2877`** chars
  - Snippet:
    ```text
    Day 1: Introduction to React Fundamentals and State Hook
    Date (UTC): 2026-12-26
    Daily Study Limit: 1.5 Hours

    Tasks & Time Allocations:
    - Core Concepts & Theory (0.5 hours): Understand React component lifecycle, props vs state, and an introduction to the `useState` hook for beginners.
    - Guided Coding / Hands-on Exercise (0.75 hours): Build a simple interactive counter and a text input toggle component using `useState`.
    - Revision & Self-Assessment (0.25 hours): Review code functionality, write notes on why state updates trigger re-renders, and test edge cases.
    ```
  - `StudyPlan` count after preview: **`0`**
- **`POST /api/plans/confirm`** (with appended student note):
  - Status: **`201`**
  - `source`: `"ai"`, `title`: `"AI Study Plan: React Fundamentals"`, exact edit preserved: **`true`**
  - `StudyPlan` count after confirm: **`1`**
- **Duplicate `POST /api/plans/confirm`** (same `previewId`):
  - Status: **`409`**, `code`: `"DUPLICATE_CONFIRMATION"`
  - `StudyPlan` count after duplicate confirm: **`1`**
- **Existing Goal Delete Guard (`DELETE /api/goals/:id` with linked plan)**:
  - Status: **`409`**

### Screenshots / Remaining Evidence Needed
For final coursework submission, add screenshots from your browser/Postman under `screenshots/` showing:
1. Seeded starter goal on the **Goals** page.
2. **Plans** page preview generated (`5 inclusive UTC days`, `7.5 total available hrs`).
3. Edited preview before confirming + saved plan card with `AI` badge after confirming.
4. Stale-preview `409` warning banner after editing a goal mid-preview.
5. MongoDB document view confirming `source: "ai"` and `0` plans created during preview/regenerate.

### Limitations
- Single-user classroom app without authentication/authorization (do not deploy publicly without adding auth).
- Duplicate confirmation protection relies on the optional `previewId` returned by `POST /api/plans/preview`; callers omitting `previewId` bypass idempotency deduplication for backwards compatibility with minimal confirm payloads.
- AI output quality is guided by prompts, while date/hour math and confirmation rules are strictly enforced in JavaScript and MongoDB.
