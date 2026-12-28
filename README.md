# AI Engineering Assignments

A collection of independent Node.js + Express backend applications for the AI Engineering coursework. Each assignment lives in its own self-contained folder with its own `package.json`, `.env.example`, `README.md`, source code, and response screenshots.

## Week 1 Assignments

| # | Assignment | Folder | Difficulty | Primary Concept | Status |
| - | ---------- | ------ | ---------- | --------------- | ------ |
| 01 | AI Customer Support Assistant | [`week-1/01-customer-support`](./week-1/01-customer-support) | Easy | Gemini SDK | Completed |
| 02 | AI Interview Feedback System | [`week-1/02-interview-evaluator`](./week-1/02-interview-evaluator) | Easy–Medium | LangChain | Completed |
| 03 | AI Career Research Assistant | [`week-1/03-career-research`](./week-1/03-career-research) | Medium | Tavily | Completed |
| 04 | AI University Helpdesk Agent | [`week-1/04-university-helpdesk`](./week-1/04-university-helpdesk) | Medium | Custom tool | Completed |
| 05 | AI Smart Expense Assistant | [`week-1/05-expense-assistant`](./week-1/05-expense-assistant) | Medium–Hard | Multiple custom tools | Completed |
| 06 | AI Shopping Advisor and Market Comparison Agent | [`week-1/06-shopping-advisor`](./week-1/06-shopping-advisor) | Hard | Internal + external tools | Completed |

## Week 2 Assignments

| # | Assignment | Folder | Primary Concept | Status |
| - | ---------- | ------ | --------------- | ------ |
| 01 | Personalized AI Study Plan Generator (StudyPilot AI) | [`week-2/01-study-plan-generator`](./week-2/01-study-plan-generator) | Preview → Edit → Confirm, UTC date math, optimistic locking (`409`), LangChain + Gemini | Completed |
| 02 | AI Interview Preparation Workspace (PrepPilot AI) | [`week-2/02-ai-interview-workspace`](./week-2/02-ai-interview-workspace) | Question generation, answer evaluation rubrics (Conceptual/Coding), MongoDB history, LangChain + Gemini | Completed |
| 03 | AI Project Submission Review Dashboard | [`week-2/03-ai-project-review-dashboard`](./week-2/03-ai-project-review-dashboard) | Instructor-in-the-loop Draft → Edit → Approve workflow (`409` duplicate lock), prompt-injection defense, MongoDB persistence, LangChain + Gemini | Completed |

## Week 3 Assignments

| # | Assignment | Folder | Primary Concept | Status |
| - | ---------- | ------ | --------------- | ------ |
| 01 | Memory-Enabled Coding Tutor | [`week-3/01-memory-enabled-tutor`](./week-3/01-memory-enabled-tutor) | Stateless vs. global array vs. native `Map` conversation memory, isolation by `conversationId`, clear endpoint (`204`), failure-safe turn storage, LangChain + Gemini | Completed |
| 02 | Multi-Conversation AI Chat UI | [`week-3/02-multi-conversation-chat-ui`](./week-3/02-multi-conversation-chat-ui) | Continuation of Assignment 01: React + Vite multi-chat UI, native `crypto.randomUUID()`, in-memory state only, safe async response routing, per-chat loading/error isolation, Vitest + RTL tests | Completed |
| 03 | Persistent AI Conversation History | [`week-3/03-persistent-conversation-history`](./week-3/03-persistent-conversation-history) | Continuation of Assignments 01 & 02: replaces Map memory with MongoDB + Mongoose (`conversations`, `messages`, compound index), `$setOnInsert` title preservation, `GET /api/conversations` & `GET /api/conversations/:id/messages`, 500 vs 502 error separation, restart persistence, bonus React UI wired to MongoDB | Completed |

## Common Guidelines

- Each assignment is an independent JavaScript + Express backend.
- API keys are kept strictly in local `.env` files (ignored by Git). Only `.env.example` placeholders are committed.
- Request bodies are validated before invoking any LLM or agent (`HTTP 400` on invalid input, `HTTP 502` on upstream failures or empty answers).
- Successful responses return `HTTP 200` with a JSON object containing a non-empty `response` string.
- Each assignment includes tested request screenshots (and terminal tool-execution logs for agent assignments) with no secrets or personal data.

## Running an Assignment

Navigate into the specific assignment folder and follow its `README.md`:

```bash
cd week-1/01-customer-support
npm install
cp .env.example .env
# Add your API key(s) in .env
npm start
```
