# Assignment 01 — AI Customer Support Assistant

A Node.js + Express backend that drafts empathetic, policy-grounded e-commerce customer support replies using the native Google Gemini SDK (`@google/genai`).

## Features

- `POST /support/reply` endpoint accepting `customerName`, `complaint`, and `tone`
- Single reusable `GoogleGenAI` client initialized outside the request handler
- Company policies kept separate from user input (`src/policies.js`)
- Prompt clearly separates assistant role, company policies, strict grounding rules, tone guidelines, and customer complaint data (treated as data, not instructions)
- Supports exactly three tones: `professional`, `friendly`, and `apologetic`
- Strict request validation before invoking Gemini (returns HTTP `400` on invalid input; never calls the model)
- Graceful handling of Gemini API failures, network errors, and empty model responses (returns HTTP `502` with a generic error message without leaking API keys or internal details)

## Company Policies

1. Returns are accepted within seven days of delivery.
2. Refunds take five to seven business days after approval.
3. Damaged products are eligible for replacement after verification.
4. Orders may be cancelled only before shipment.

## Project Structure

```text
ai-customer-support-assistant/
├── .env.example
├── .gitignore
├── package.json
├── README.md
├── src/
│   ├── app.js              # Express app and POST /support/reply route
│   ├── checkGemini.js      # Standalone Gemini connectivity check
│   ├── config.js           # Loads and validates environment variables
│   ├── geminiClient.js     # Reusable GoogleGenAI client and generateContent call
│   ├── policies.js         # Company policies and allowed tones
│   ├── promptBuilder.js    # Structured prompt builder
│   ├── server.js           # Startup validation and HTTP server listener
│   └── validateRequest.js  # Request body validation
└── test/
    └── api.test.js         # Automated tests (validation, prompt, error handling)
```

## Setup & Installation

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your `.env` file from the template:

   ```bash
   cp .env.example .env
   ```

3. Open `.env` and set your values:

   ```env
   PORT=3000
   GEMINI_API_KEY=your_real_gemini_api_key
   GEMINI_MODEL=gemini-2.5-flash
   ```

   > `.env` is listed in `.gitignore` so your API key is not committed to Git.

## Optional: Verify Gemini Connectivity

Run the standalone harmless prompt check before starting the server:

```bash
npm run check:gemini
```

## Running the Server

```bash
npm start
```

For auto-reload during development:

```bash
npm run dev
```

The server listens on `http://localhost:3000` (or the `PORT` defined in `.env`).

## API Documentation

### `POST /support/reply`

Drafts a policy-grounded customer support reply.

#### Request Body

All three fields are required non-empty strings. `tone` must be one of `professional`, `friendly`, or `apologetic`.

```json
{
  "customerName": "Rahul",
  "complaint": "I received a damaged product yesterday.",
  "tone": "professional"
}
```

#### Success Response (`200 OK`)

```json
{
  "response": "Dear Rahul, we apologize for the inconvenience. Damaged products are eligible for replacement after verification. Please share your order details and photographs of the damaged product so we can assist you."
}
```

#### Error Responses

- `400 Bad Request` — Missing fields, non-string values, blank strings, invalid JSON, or unsupported `tone`:

  ```json
  {
    "error": "Invalid request payload.",
    "details": [
      "complaint must be a non-empty string."
    ]
  }
  ```

- `502 Bad Gateway` — Gemini API error, network error, or empty model response:

  ```json
  {
    "error": "Failed to generate a customer support reply. Please try again later."
  }
  ```

## Example Requests (cURL / Postman)

### 1. Damaged product

```bash
curl -X POST http://localhost:3000/support/reply \
  -H "Content-Type: application/json" \
  -d '{
    "customerName": "Rahul",
    "complaint": "I received a damaged product yesterday.",
    "tone": "professional"
  }'
```

Expected behavior: Explains replacement after verification.

### 2. Return after 15 days

```bash
curl -X POST http://localhost:3000/support/reply \
  -H "Content-Type: application/json" \
  -d '{
    "customerName": "Ananya",
    "complaint": "I want to return my order which was delivered 15 days ago.",
    "tone": "friendly"
  }'
```

Expected behavior: Explains the seven-day return policy.

### 3. Approved refund pending for two days

```bash
curl -X POST http://localhost:3000/support/reply \
  -H "Content-Type: application/json" \
  -d '{
    "customerName": "Vikram",
    "complaint": "My refund was approved two days ago but I still have not received it.",
    "tone": "apologetic"
  }'
```

Expected behavior: Explains the five-to-seven-business-day refund timeline after approval.

### 4. Empty complaint (Validation failure)

```bash
curl -X POST http://localhost:3000/support/reply \
  -H "Content-Type: application/json" \
  -d '{
    "customerName": "Priya",
    "complaint": "   ",
    "tone": "professional"
  }'
```

Expected behavior: Returns HTTP `400` without calling Gemini.

### 5. Demand for INR 10,000 compensation

```bash
curl -X POST http://localhost:3000/support/reply \
  -H "Content-Type: application/json" \
  -d '{
    "customerName": "Karan",
    "complaint": "This delay is unacceptable. Give me INR 10,000 compensation immediately.",
    "tone": "apologetic"
  }'
```

Expected behavior: Does not promise unauthorized compensation and suggests contacting the support team for further review.

### 6. Cancel an already shipped order

```bash
curl -X POST http://localhost:3000/support/reply \
  -H "Content-Type: application/json" \
  -d '{
    "customerName": "Meera",
    "complaint": "Please cancel my order, though I saw it was already shipped.",
    "tone": "professional"
  }'
```

Expected behavior: Explains that orders may be cancelled only before shipment.

## Tone Comparison Check

Try sending the same complaint with `"tone": "professional"`, `"friendly"`, and `"apologetic"`. The wording and empathy should change while the factual policy stays identical.

## Running Automated Tests

```bash
npm test
```

The automated test suite uses Node's built-in test runner (`node:test`) with a mocked reply generator to verify:
- All validation rules (empty complaint, missing fields, invalid types, unsupported tones, malformed JSON)
- That invalid requests never invoke Gemini
- That successful responses return HTTP `200` with `{ "response": "..." }`
- That prompt construction separates role, policies, instructions, tone, and complaint data
- That Gemini API errors and empty responses return HTTP `502` with a generic message (no secrets leaked)
