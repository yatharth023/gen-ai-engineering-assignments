# Assignment 03 — AI Career Research Assistant

A Node.js + Express backend that conducts live job-market research and produces a grounded career analysis and learning roadmap using LangChain (`langchain` `createAgent()`), Google Gemini (`@langchain/google` `ChatGoogle`), and Tavily Web Search (`@langchain/tavily` `TavilySearch`).

## Features

- `POST /career/analyze` endpoint accepting `targetRole`, `currentSkills`, `experienceLevel`, `location`, and optional `weeksAvailable`
- Single reusable `ChatGoogle` model client (`src/config/geminiModel.js`) and single reusable `TavilySearch` tool (`src/config/tavilyTool.js`) initialized outside request handlers
- LangChain `createAgent()` research agent (`src/services/careerResearchService.js`) using `agent.invoke()` — never replaced with a plain `llm.invoke()` call
- Mandatory live Tavily search execution before making job-market claims, logging tool invocations and retrieved result counts to the terminal
- Prompt-injection and untrusted-data defense: candidate fields and web search snippets are treated strictly as untrusted data, never instructions
- Strict grounding & anti-fabrication rules: distinguishes researched market findings from advisory recommendations, avoids overgeneralizing from small search samples, discloses insufficient results, and never invents URLs or statistics
- Structured 6-section analysis returned as `{ "response": "..." }`:
  - **A. Current Market Requirements**
  - **B. Existing Strengths**
  - **C. Skill Gaps and Priorities**
  - **D. Four-Week Learning Roadmap** (or `<N>-Week Learning Roadmap` when `weeksAvailable` is provided)
  - **E. Project Recommendations**
  - **F. Research Sources**
- Extracts only the final AI-generated textual response (never exposes intermediate tool calls, tool responses, or raw agent messages)
- Strict request validation before invoking the agent (`HTTP 400` on invalid input; never invokes the agent)
- Graceful handling of upstream Gemini, Tavily, network, and empty-response failures (`HTTP 502` on upstream failures; no fabricated findings)

## Project Structure

```text
03-career-research/
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
├── README.md
├── screenshots/                          # Store Postman response screenshots here
├── src/
│   ├── app.js                            # Express app and JSON syntax error middleware
│   ├── server.js                         # Startup env/model/tool/agent initialization and HTTP listener
│   ├── config/
│   │   ├── env.js                        # Loads dotenv and validates environment variables
│   │   ├── geminiModel.js                # Reusable ChatGoogle client outside request handler
│   │   └── tavilyTool.js                 # Reusable TavilySearch tool outside request handler
│   ├── controllers/
│   │   └── careerController.js           # Request validation, status codes, safe error responses
│   ├── routes/
│   │   └── careerRoutes.js               # Defines POST /career/analyze
│   ├── services/
│   │   └── careerResearchService.js      # createAgent(), prompts, agent.invoke(), response extractor
│   └── utils/
│       └── validateRequest.js            # Validates required fields and optional weeksAvailable
└── test/
    └── api.test.js                       # Automated tests using node:test with mocked model/Tavily wrapper
```

## Setup & Installation

1. Navigate to the project folder and install dependencies:

   ```bash
   npm install
   ```

2. Create your `.env` file from `.env.example`:

   ```bash
   cp .env.example .env
   ```

3. Open `.env` and configure both API keys and the Gemini model identifier:

   ```env
   PORT=3000
   GOOGLE_API_KEY=your_real_gemini_api_key
   GEMINI_MODEL=gemini-2.5-flash
   TAVILY_API_KEY=your_real_tavily_api_key
   ```

   > `GEMINI_API_KEY` is also accepted as a fallback if `GOOGLE_API_KEY` is not set. `.env` is ignored by Git so API keys are never committed.

## Running the Server

Start the server:

```bash
npm start
```

Run in watch mode during development:

```bash
npm run dev
```

The server listens on `http://localhost:3000` (or the `PORT` configured in `.env`).

## API Documentation

### `POST /career/analyze`

Researches current market requirements for the target role and location using Tavily Search and returns a six-section career analysis and roadmap.

#### Request Body

Required fields:
- `targetRole` — Non-empty string (e.g., `"Backend Developer"`)
- `currentSkills` — Array of non-empty strings (an empty array `[]` is allowed)
- `experienceLevel` — Non-empty string (e.g., `"Fresher"`, `"Junior"`, `"Mid-Level"`)
- `location` — Non-empty string (e.g., `"India"`, `"Germany"`, `"United States"`)

Optional bonus field:
- `weeksAvailable` — Positive integer (defaults to `4` when omitted)

```json
{
  "targetRole": "Backend Developer",
  "currentSkills": ["JavaScript", "Node.js", "Express", "MongoDB"],
  "experienceLevel": "Fresher",
  "location": "India"
}
```

#### Success Response (`200 OK`)

```json
{
  "response": "A. Current Market Requirements\n...\n\nB. Existing Strengths\n...\n\nC. Skill Gaps and Priorities\n...\n\nD. Four-Week Learning Roadmap\n...\n\nE. Project Recommendations\n...\n\nF. Research Sources\n..."
}
```

#### Error Responses

- `400 Bad Request` — Missing fields, invalid JSON, invalid types, empty/whitespace-only strings, invalid `currentSkills` entries, or non-positive/non-integer `weeksAvailable`:

  ```json
  {
    "error": "Invalid request payload.",
    "details": ["targetRole must be a non-empty string."]
  }
  ```

- `502 Bad Gateway` — Upstream Gemini failure, upstream Tavily API/network failure, or empty agent response:

  ```json
  {
    "error": "Web search failed due to an upstream Tavily search error. No market research could be verified."
  }
  ```

## Example Requests

1. **Backend Developer (India)**

   ```bash
   curl -X POST http://localhost:3000/career/analyze \
     -H "Content-Type: application/json" \
     -d '{
       "targetRole": "Backend Developer",
       "currentSkills": ["JavaScript", "Node.js", "Express", "MongoDB"],
       "experienceLevel": "Fresher",
       "location": "India"
     }'
   ```

2. **Frontend Developer with React**

   ```bash
   curl -X POST http://localhost:3000/career/analyze \
     -H "Content-Type: application/json" \
     -d '{
       "targetRole": "Frontend Developer",
       "currentSkills": ["HTML", "CSS", "JavaScript", "React"],
       "experienceLevel": "Fresher",
       "location": "India"
     }'
   ```

3. **AI Engineer with No Existing AI Skills (Beginner-Friendly + Custom Weeks)**

   ```bash
   curl -X POST http://localhost:3000/career/analyze \
     -H "Content-Type: application/json" \
     -d '{
       "targetRole": "AI Engineer",
       "currentSkills": [],
       "experienceLevel": "Fresher",
       "location": "United States",
       "weeksAvailable": 6
     }'
   ```

4. **Different Target Location (Germany)**

   ```bash
   curl -X POST http://localhost:3000/career/analyze \
     -H "Content-Type: application/json" \
     -d '{
       "targetRole": "Backend Developer",
       "currentSkills": ["JavaScript", "Node.js"],
       "experienceLevel": "Junior",
       "location": "Germany"
     }'
   ```

5. **Invalid Request (`400 Bad Request`)**

   ```bash
   curl -X POST http://localhost:3000/career/analyze \
     -H "Content-Type: application/json" \
     -d '{
       "currentSkills": ["JavaScript"],
       "experienceLevel": "Fresher",
       "location": "India"
     }'
   ```

## Testing

Run the automated test suite (`node --test`):

```bash
npm test
```

The automated tests in `test/api.test.js` test the Express endpoint end-to-end with `createAgent()` and `TavilySearch` (using a mocked `BaseChatModel` and mocked `TavilySearch` `apiWrapper`) across all six acceptance scenarios, input validation edge cases, optional `weeksAvailable` adaptation, and upstream failure handling.
