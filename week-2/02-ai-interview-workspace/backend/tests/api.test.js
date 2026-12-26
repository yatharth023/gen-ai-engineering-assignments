import test, { before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import { createApp } from "../app.js";
import InterviewProfile from "../models/InterviewProfile.js";
import PracticeSet from "../models/PracticeSet.js";
import AnswerReview from "../models/AnswerReview.js";
import { geminiClient } from "../config/gemini.js";
import { seedDefaultProfiles } from "../utils/seed.js";

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI ||
  "mongodb://127.0.0.1:27017/ai_interview_workspace_test";

let server;
let baseUrl;
let originalInvoke;
let aiCallCount = 0;
let capturedMessages = [];

async function requestJson(method, path, body) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

before(async () => {
  await mongoose.connect(TEST_MONGO_URI);
  await Promise.all([
    InterviewProfile.syncIndexes(),
    PracticeSet.syncIndexes(),
    AnswerReview.syncIndexes(),
  ]);

  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
  originalInvoke = geminiClient.invoke;
});

beforeEach(async () => {
  aiCallCount = 0;
  capturedMessages = [];
  geminiClient.invoke = async (messages) => {
    aiCallCount += 1;
    capturedMessages.push(messages);
    const systemText = messages[0]?.content || "";

    if (systemText.includes("sole responsibility is to generate")) {
      return {
        text: "1. Explain event delegation in JavaScript.\n2. How does React reconcile virtual DOM updates?\n3. What is the difference between localStorage and sessionStorage?\n4. How do closures enable private state?\n5. Describe how you would debug a layout shift issue.",
      };
    }

    return {
      text: "Overall Verdict: Correct\nTechnical Correctness & Reasoning: Accurate explanation of lexical scope retention.\nConcepts Covered: Lexical scoping, outer variable capture.\nMissing or Misunderstood Concepts: Mentioning garbage collection implications would strengthen it.\nOne Concrete Improvement: Add a brief code example showing a counter factory.",
    };
  };

  await Promise.all([
    AnswerReview.deleteMany({}),
    PracticeSet.deleteMany({}),
    InterviewProfile.deleteMany({}),
  ]);
});

afterEach(() => {
  geminiClient.invoke = originalInvoke;
});

after(async () => {
  await Promise.all([
    AnswerReview.deleteMany({}),
    PracticeSet.deleteMany({}),
    InterviewProfile.deleteMany({}),
  ]);
  if (mongoose.connection.name.includes("test")) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("seedDefaultProfiles seeds two starter profiles idempotently without duplicates", async () => {
  const firstRun = await seedDefaultProfiles();
  assert.equal(firstRun.length, 2);

  const secondRun = await seedDefaultProfiles();
  assert.equal(secondRun.length, 0);

  const total = await InterviewProfile.countDocuments();
  assert.equal(total, 2);
});

test("Profile API creates valid profile (201), rejects invalid input (400), and lists profiles (200)", async () => {
  const created = await requestJson("POST", "/api/profiles", {
    role: "  Frontend Developer  ",
    experienceLevel: "Intermediate",
    topics: [" JavaScript ", "React", "Browser APIs"],
  });

  assert.equal(created.status, 201);
  assert.equal(created.data.role, "Frontend Developer");
  assert.equal(created.data.experienceLevel, "Intermediate");
  assert.deepEqual(created.data.topics, ["JavaScript", "React", "Browser APIs"]);

  const invalidLevel = await requestJson("POST", "/api/profiles", {
    role: "Frontend Developer",
    experienceLevel: "Principal",
    topics: ["React"],
  });
  assert.equal(invalidLevel.status, 400);

  const emptyTopics = await requestJson("POST", "/api/profiles", {
    role: "Frontend Developer",
    experienceLevel: "Beginner",
    topics: [],
  });
  assert.equal(emptyTopics.status, 400);

  assert.equal(await InterviewProfile.countDocuments(), 1);

  const listed = await requestJson("GET", "/api/profiles");
  assert.equal(listed.status, 200);
  assert.equal(listed.data.length, 1);
  assert.equal(listed.data[0]._id, created.data._id);
});

test("POST /api/practice/generate validates input, uses MongoDB profile, and persists PracticeSet", async () => {
  const { data: profile } = await requestJson("POST", "/api/profiles", {
    role: "Frontend Developer",
    experienceLevel: "Intermediate",
    topics: ["JavaScript", "React", "Browser APIs"],
  });

  // Invalid questionCount = 0 and 11 must return 400 without calling AI or saving
  const zeroRes = await requestJson("POST", "/api/practice/generate", {
    profileId: profile._id,
    questionCount: 0,
  });
  assert.equal(zeroRes.status, 400);
  assert.equal(aiCallCount, 0);

  const elevenRes = await requestJson("POST", "/api/practice/generate", {
    profileId: profile._id,
    questionCount: 11,
  });
  assert.equal(elevenRes.status, 400);
  assert.equal(aiCallCount, 0);

  // Unknown profile ID must return 404 without calling AI
  const unknownRes = await requestJson("POST", "/api/practice/generate", {
    profileId: new mongoose.Types.ObjectId().toString(),
    questionCount: 5,
  });
  assert.equal(unknownRes.status, 404);
  assert.equal(aiCallCount, 0);

  // Valid generation saves PracticeSet and passes verified MongoDB profile
  const genRes = await requestJson("POST", "/api/practice/generate", {
    profileId: profile._id,
    questionCount: 5,
    role: "Spoofed Role",
    experienceLevel: "Advanced",
  });
  assert.equal(genRes.status, 201);
  assert.equal(genRes.data.profileId, profile._id);
  assert.ok(genRes.data.questionsText.includes("1."));
  assert.ok(genRes.data.createdAt);
  assert.equal(aiCallCount, 1);

  const userPrompt = capturedMessages[0][1].content;
  assert.match(userPrompt, /Role: Frontend Developer/);
  assert.match(userPrompt, /Experience Level: Intermediate/);
  assert.doesNotMatch(userPrompt, /Spoofed Role/);

  assert.equal(await PracticeSet.countDocuments(), 1);
});

test("POST /api/practice/review validates input, evaluates answer, and persists AnswerReview", async () => {
  const { data: profile } = await requestJson("POST", "/api/profiles", {
    role: "Frontend Developer",
    experienceLevel: "Intermediate",
    topics: ["JavaScript", "React"],
  });

  // Empty answer -> 400, no AI invocation, no AnswerReview
  const emptyAnswer = await requestJson("POST", "/api/practice/review", {
    profileId: profile._id,
    question: "Explain closures in JavaScript.",
    answer: "   ",
  });
  assert.equal(emptyAnswer.status, 400);
  assert.equal(aiCallCount, 0);
  assert.equal(await AnswerReview.countDocuments(), 0);

  // Unknown profile -> 404, no AI invocation
  const unknownProfile = await requestJson("POST", "/api/practice/review", {
    profileId: new mongoose.Types.ObjectId().toString(),
    question: "Explain closures in JavaScript.",
    answer: "A closure captures variables from its outer scope.",
  });
  assert.equal(unknownProfile.status, 404);
  assert.equal(aiCallCount, 0);

  // Valid review -> 201, saved to MongoDB
  const reviewRes = await requestJson("POST", "/api/practice/review", {
    profileId: profile._id,
    question: "Explain closures in JavaScript.",
    answer:
      "A closure is a function that remembers variables from its outer lexical scope even after the outer function returns.",
    rubric: "conceptual",
  });
  assert.equal(reviewRes.status, 201);
  assert.equal(reviewRes.data.profileId, profile._id);
  assert.equal(reviewRes.data.rubric, "conceptual");
  assert.ok(reviewRes.data.feedback.includes("Overall Verdict"));
  assert.equal(aiCallCount, 1);
  assert.equal(await AnswerReview.countDocuments(), 1);
});

test("AI provider failure or empty response returns 502 and creates zero database records", async () => {
  const { data: profile } = await requestJson("POST", "/api/profiles", {
    role: "Backend Developer",
    experienceLevel: "Advanced",
    topics: ["Node.js", "MongoDB"],
  });

  geminiClient.invoke = async () => {
    throw new Error("Simulated Gemini outage with secret_key=SHOULD_NOT_LEAK");
  };

  const genFail = await requestJson("POST", "/api/practice/generate", {
    profileId: profile._id,
    questionCount: 3,
  });
  assert.equal(genFail.status, 502);
  assert.doesNotMatch(genFail.data.error, /SHOULD_NOT_LEAK/);
  assert.equal(await PracticeSet.countDocuments(), 0);

  geminiClient.invoke = async () => ({ text: "   " });

  const reviewEmpty = await requestJson("POST", "/api/practice/review", {
    profileId: profile._id,
    question: "Explain connection pooling.",
    answer: "It reuses database connections.",
  });
  assert.equal(reviewEmpty.status, 502);
  assert.equal(await AnswerReview.countDocuments(), 0);
});

test("GET /api/profiles/:id/reviews returns profile reviews newest first and handles errors", async () => {
  const { data: profileA } = await requestJson("POST", "/api/profiles", {
    role: "Frontend Developer",
    experienceLevel: "Beginner",
    topics: ["HTML", "CSS"],
  });
  const { data: profileB } = await requestJson("POST", "/api/profiles", {
    role: "Backend Developer",
    experienceLevel: "Advanced",
    topics: ["Node.js"],
  });

  // Malformed ID -> 400
  const malformed = await requestJson("GET", "/api/profiles/invalid-id/reviews");
  assert.equal(malformed.status, 400);

  // Unknown profile -> 404
  const notFound = await requestJson(
    "GET",
    `/api/profiles/${new mongoose.Types.ObjectId().toString()}/reviews`
  );
  assert.equal(notFound.status, 404);

  // Empty history -> 200 []
  const emptyHistory = await requestJson(
    "GET",
    `/api/profiles/${profileA._id}/reviews`
  );
  assert.equal(emptyHistory.status, 200);
  assert.deepEqual(emptyHistory.data, []);

  // Create two reviews for profileA and one for profileB
  await requestJson("POST", "/api/practice/review", {
    profileId: profileA._id,
    question: "First question",
    answer: "First answer",
  });
  await new Promise((r) => setTimeout(r, 15));
  await requestJson("POST", "/api/practice/review", {
    profileId: profileA._id,
    question: "Second question",
    answer: "Second answer",
  });
  await requestJson("POST", "/api/practice/review", {
    profileId: profileB._id,
    question: "Other profile question",
    answer: "Other answer",
  });

  const historyA = await requestJson(
    "GET",
    `/api/profiles/${profileA._id}/reviews`
  );
  assert.equal(historyA.status, 200);
  assert.equal(historyA.data.length, 2);
  assert.equal(historyA.data[0].question, "Second question");
  assert.equal(historyA.data[1].question, "First question");
});
