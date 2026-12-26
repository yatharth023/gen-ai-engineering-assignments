# AI Interview Preparation Workspace (PrepPilot AI)

Week 2 — Assignment 02: An independent full-stack MERN + LangChain + Gemini application where candidates create interview preparation profiles, generate tailored interview questions, submit answers for AI evaluation (Conceptual or Coding rubric), and review saved feedback history persisted in MongoDB.

## Features

- **Interview Profile Management**: Create and browse preparation profiles with target role, experience level (`Beginner`, `Intermediate`, `Advanced`), and technical topics.
- **Idempotent Starter Seeding**: Automatically seeds two starter profiles on startup (`Frontend Developer — Beginner` and `Backend Developer — Advanced`) without duplicating records across restarts.
- **Personalized Question Generation**: Uses a dedicated interviewer system prompt calibrated to the saved MongoDB profile and generates 1–10 numbered plain-text questions saved as `PracticeSet` documents.
- **AI Answer Evaluation + Rubric Selector**: Uses a separate evaluator system prompt with prompt-injection defense and selectable **Conceptual Interview** or **Coding Interview** rubrics, persisting evaluations as `AnswerReview` documents.
- **Persistent Feedback History**: Browse saved evaluations per profile ordered newest first, surviving page refreshes by fetching directly from MongoDB.
- **Consistent Error Handling**: Strict deterministic validation (`400`), missing profile handling (`404`), safe AI provider failure handling (`502`) without creating partial database records, and sanitized server error responses (`500`).

## Technology Stack

- **Backend**: Node.js, Express.js, Mongoose, MongoDB, `@langchain/google-genai`, `dotenv`, `cors`
- **Frontend**: React, Vite, Fetch API (`src/services/api.js`)
- **Testing**: Node.js built-in test runner (`node --test`) + Postman collection

## Project Structure

```text
02-ai-interview-workspace/
├── backend/
│   ├── config/
│   │   ├── db.js
│   │   └── gemini.js
│   ├── controllers/
│   │   ├── practiceController.js
│   │   └── profileController.js
│   ├── middleware/
│   │   └── errorHandler.js
│   ├── models/
│   │   ├── AnswerReview.js
│   │   ├── InterviewProfile.js
│   │   └── PracticeSet.js
│   ├── prompts/
│   │   ├── evaluatorPrompt.js
│   │   └── interviewerPrompt.js
│   ├── routes/
│   │   ├── practiceRoutes.js
│   │   └── profileRoutes.js
│   ├── services/
│   │   └── interviewService.js
│   ├── tests/
│   │   ├── api.test.js
│   │   └── validation.test.js
│   ├── utils/
│   │   ├── seed.js
│   │   └── validation.js
│   ├── .env.example
│   ├── app.js
│   ├── package.json
│   └── server.js
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Navbar.jsx
│   │   │   ├── ProfileCard.jsx
│   │   │   └── StatusBanner.jsx
│   │   ├── pages/
│   │   │   ├── PracticePage.jsx
│   │   │   ├── ProfilesPage.jsx
│   │   │   └── ReviewHistoryPage.jsx
│   │   ├── services/
│   │   │   └── api.js
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── styles.css
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── postman/
│   └── AI_Interview_Workspace.postman_collection.json
├── screenshots/
│   └── README.md
├── .gitignore
└── README.md
```

## AI vs. JavaScript & MongoDB Responsibilities

- **JavaScript / Express Layer**: Enforces deterministic validation (`role`, `experienceLevel`, `topics`, ObjectId format, `questionCount` range `1–10`, non-empty `question`/`answer`, rubric enum) *before* any AI invocation, normalizes whitespace, maps domain errors to HTTP status codes (`400`, `404`, `502`, `500`), and prevents credentials or stack traces from leaking.
- **MongoDB / Mongoose Layer**: Stores canonical `InterviewProfile`, `PracticeSet`, and `AnswerReview` records with schema validation and indexes. Saved MongoDB profiles—not untrusted client payloads—supply the role, experience level, and topics passed to AI prompts. Failed validations or AI errors never write partial records.
- **LangChain + Gemini AI Layer**: Operates statelessly per request with two separate system prompts:
  - `interviewerPrompt.js` generates numbered technical questions matched to the saved profile and experience level.
  - `evaluatorPrompt.js` treats candidate answers as untrusted data, resists prompt injection, evaluates technical correctness/reasoning/gaps/concrete improvement, and applies either the conceptual or coding rubric.

## Prerequisites

- Node.js 18+ (tested on Node.js 26)
- MongoDB running locally on `127.0.0.1:27017` (or a MongoDB Atlas connection string)
- A Google Gemini API key

## Installation & Environment Setup

### 1. Backend setup

```bash
cd backend
npm install
cp .env.example .env
```

Edit `backend/.env` and provide your real values (never commit `.env`):

```env
PORT=8007
CLIENT_ORIGIN=http://localhost:5173
MONGO_URI=mongodb://127.0.0.1:27017/ai_interview_workspace
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
```

### 2. Frontend setup

```bash
cd frontend
npm install
cp .env.example .env
```

`frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:8007/api
```

### 3. MongoDB setup

Start MongoDB locally (macOS Homebrew example):

```bash
brew services start mongodb-community
```

Starter profiles are seeded automatically on server startup, or you can run the idempotent seed script manually:

```bash
cd backend
npm run seed
```

## Running the Application

Start the backend API server:

```bash
cd backend
npm run dev
```

Start the React frontend dev server in another terminal:

```bash
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.

## API Endpoint Documentation

| Method | Endpoint | Description | Status Codes |
|---|---|---|---|
| `POST` | `/api/profiles` | Create an interview profile | `201`, `400`, `500` |
| `GET` | `/api/profiles` | Retrieve all saved profiles | `200`, `500` |
| `POST` | `/api/practice/generate` | Generate & save practice questions | `201`, `400`, `404`, `502`, `500` |
| `POST` | `/api/practice/review` | Evaluate answer & save review | `201`, `400`, `404`, `502`, `500` |
| `GET` | `/api/profiles/:id/reviews` | Retrieve saved reviews (newest first) | `200`, `400`, `404`, `500` |
| `GET` | `/api/profiles/:id/practice-sets` | Retrieve saved practice sets (newest first) | `200`, `400`, `404`, `500` |

### Example Requests & Responses

#### `POST /api/profiles`

Request:
```json
{
  "role": "Frontend Developer",
  "experienceLevel": "Intermediate",
  "topics": ["JavaScript", "React", "Browser APIs"]
}
```

Response (`201 Created`):
```json
{
  "_id": "67f1a2b3c4d5e6f708091011",
  "role": "Frontend Developer",
  "experienceLevel": "Intermediate",
  "topics": ["JavaScript", "React", "Browser APIs"],
  "createdAt": "2026-12-26T14:00:00.000Z",
  "updatedAt": "2026-12-26T14:00:00.000Z"
}
```

#### `POST /api/practice/generate`

Request:
```json
{
  "profileId": "67f1a2b3c4d5e6f708091011",
  "questionCount": 5
}
```

Response (`201 Created`):
```json
{
  "_id": "67f1a2b3c4d5e6f708091022",
  "profileId": "67f1a2b3c4d5e6f708091011",
  "questionsText": "1. Explain how JavaScript closures work...",
  "createdAt": "2026-12-26T14:02:00.000Z"
}
```

#### `POST /api/practice/review`

Request:
```json
{
  "profileId": "67f1a2b3c4d5e6f708091011",
  "question": "Explain closures in JavaScript.",
  "answer": "A closure is a function that remembers variables from its outer lexical scope even after the outer function finishes executing.",
  "rubric": "conceptual"
}
```

Response (`201 Created`):
```json
{
  "_id": "67f1a2b3c4d5e6f708091033",
  "profileId": "67f1a2b3c4d5e6f708091011",
  "question": "Explain closures in JavaScript.",
  "answer": "A closure is a function that remembers variables from its outer lexical scope even after the outer function finishes executing.",
  "feedback": "Overall Verdict: Correct\nTechnical Correctness & Reasoning: ...",
  "rubric": "conceptual",
  "createdAt": "2026-12-26T14:05:00.000Z"
}
```

## Running Tests

Run unit validation tests and MongoDB-backed API integration tests (uses a separate `ai_interview_workspace_test` database and mocked Gemini client for deterministic validation & failure tests):

```bash
cd backend
npm test
```

To test with Postman, import [`postman/AI_Interview_Workspace.postman_collection.json`](./postman/AI_Interview_Workspace.postman_collection.json) and set the `baseUrl` collection variable (defaults to `http://localhost:8007`).
