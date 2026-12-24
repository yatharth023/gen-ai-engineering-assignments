# Assignment 04 — AI University Helpdesk Agent

A Node.js + Express backend for an AI University Helpdesk Agent built with LangChain (`createAgent()`), Google Gemini (`@langchain/google` `ChatGoogle`), Zod, and a custom university policy lookup tool (`get_university_information`).

## Features

- `POST /helpdesk/chat` endpoint accepting `{ "prompt": "..." }`
- Reusable `ChatGoogle` model initialized once outside Express handlers (`src/config/geminiModel.js`)
- Separate, reusable university policy dataset (`src/data/universityDataset.js`) and case/whitespace-tolerant lookup function (`src/services/universityLookup.js`)
- Zod-validated LangChain custom tool `get_university_information` (`src/tools/universityInfoTool.js`) that logs every tool execution (`topic` and `found` status) in the terminal
- LangChain `createAgent()` helpdesk agent (`src/services/helpdeskAgentService.js`) supporting natural-language paraphrases, multi-topic tool calls, untrusted-prompt isolation, and strict anti-fabrication rules
- Extracts only the final AI-generated textual response and returns `{ "response": "..." }` with `HTTP 200`
- Validates incoming requests before invoking the agent (`HTTP 400` on missing, `null`, non-string, empty, or whitespace-only prompts)
- Handles Gemini errors, tool execution errors, network failures, and empty responses gracefully with `HTTP 502`

## University Dataset

The helpdesk knowledge base (`src/data/universityDataset.js`) contains six official university entries:

| Topic | Official Information |
| ----- | -------------------- |
| `attendance` | Students must maintain a minimum attendance of 75%. |
| `examination` | End-term examinations begin on December 15. |
| `fees` | The semester fee payment deadline is December 5. |
| `library` | The library is open from 8 AM to 10 PM. |
| `assignments` | Late submissions carry a penalty of 10% per day. |
| `scholarship` | Students with a CGPA above 9 are eligible to apply for a merit scholarship. |

## Project Structure

```text
04-university-helpdesk/
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
├── README.md
├── screenshots/                          # Store Postman response screenshots here
├── src/
│   ├── app.js                            # Express app and JSON error middleware
│   ├── server.js                         # Startup env/model/tool/agent setup and HTTP listener
│   ├── config/
│   │   ├── env.js                        # Loads dotenv and validates environment variables
│   │   └── geminiModel.js                # Reusable ChatGoogle instance outside request handler
│   ├── controllers/
│   │   └── helpdeskController.js         # Request validation and safe HTTP 200/400/502 responses
│   ├── data/
│   │   └── universityDataset.js          # Fictional university policy dataset
│   ├── routes/
│   │   └── helpdeskRoutes.js             # Defines POST /helpdesk/chat
│   ├── services/
│   │   ├── helpdeskAgentService.js       # createAgent(), system rules, agent.invoke(), extractor
│   │   └── universityLookup.js           # Case- and whitespace-insensitive topic lookup
│   ├── tools/
│   │   └── universityInfoTool.js         # Zod-validated get_university_information custom tool
│   └── utils/
│       └── validateRequest.js            # Validates req.body.prompt before agent invocation
└── test/
    └── api.test.js                       # Automated tests using node:test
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

3. Set your Gemini API key and model identifier in `.env`:

   ```env
   PORT=3000
   GOOGLE_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   ```

   > `GEMINI_API_KEY` is also accepted as a fallback if `GOOGLE_API_KEY` is not set. `.env` is ignored by Git so credentials are never committed.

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

## Endpoint Documentation

### `POST /helpdesk/chat`

#### Request Body

```json
{
  "prompt": "What happens if my attendance is 70%?"
}
```

#### Success Response (`200 OK`)

```json
{
  "response": "Students must maintain a minimum attendance of 75%, so 70% is below the stated requirement. The university information system does not specify additional penalties or examination restrictions."
}
```

#### Error Responses

- `400 Bad Request` — Missing, `null`, non-string, empty, or whitespace-only `prompt`, or malformed JSON body:

  ```json
  {
    "error": "The \"prompt\" field must not be empty or whitespace-only."
  }
  ```

- `502 Bad Gateway` — Upstream Gemini failure, tool execution failure, network failure, or empty agent response:

  ```json
  {
    "error": "Unable to process your helpdesk request right now. Please try again later."
  }
  ```

## Example Requests

1. **Library Hours**

   ```bash
   curl -X POST http://localhost:3000/helpdesk/chat \
     -H "Content-Type: application/json" \
     -d '{"prompt": "Can I enter the library at 9 PM?"}'
   ```

2. **Semester Fee Deadline**

   ```bash
   curl -X POST http://localhost:3000/helpdesk/chat \
     -H "Content-Type: application/json" \
     -d '{"prompt": "When must I pay my semester fees?"}'
   ```

3. **Attendance Requirement**

   ```bash
   curl -X POST http://localhost:3000/helpdesk/chat \
     -H "Content-Type: application/json" \
     -d '{"prompt": "Is 70% attendance enough?"}'
   ```

4. **Multiple Topics**

   ```bash
   curl -X POST http://localhost:3000/helpdesk/chat \
     -H "Content-Type: application/json" \
     -d '{"prompt": "When are exams and fees due?"}'
   ```

5. **Unknown Topic**

   ```bash
   curl -X POST http://localhost:3000/helpdesk/chat \
     -H "Content-Type: application/json" \
     -d '{"prompt": "What is the hostel Wi-Fi password?"}'
   ```

6. **Scholarship Eligibility**

   ```bash
   curl -X POST http://localhost:3000/helpdesk/chat \
     -H "Content-Type: application/json" \
     -d '{"prompt": "Am I guaranteed a scholarship with 9.2 CGPA?"}'
   ```

7. **Invalid Prompt (`400 Bad Request`)**

   ```bash
   curl -X POST http://localhost:3000/helpdesk/chat \
     -H "Content-Type: application/json" \
     -d '{"prompt": "   "}'
   ```

## Testing

Run the automated test suite (`node --test`):

```bash
npm test
```

The automated suite verifies:
- `ChatGoogle`, `get_university_information`, and `createAgent()` initialization
- Dataset completeness and case-insensitive / whitespace-tolerant lookup
- Zod schema validation and custom tool terminal logging
- Express `POST /helpdesk/chat` `HTTP 400` validation and `HTTP 502` error handling
- All six acceptance scenarios executed end-to-end through `createAgent()` and `get_university_information` (with mocked `BaseChatModel`)
