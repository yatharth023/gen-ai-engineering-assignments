import test, { before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import mongoose from "mongoose";
import { createApp } from "../app.js";
import StudyGoal from "../models/StudyGoal.js";
import StudyPlan from "../models/StudyPlan.js";
import { llm } from "../services/llm.service.js";
import { addUtcDays } from "../utils/studySchedule.js";
import { seedStarterGoal } from "../scripts/seed.js";

const TEST_MONGO_URI =
  process.env.TEST_MONGO_URI ||
  "mongodb://127.0.0.1:27017/studypilot_ai_week2_test";

let server;
let baseUrl;
let originalInvoke;
let llmCallCount = 0;

async function postJson(path, body) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = res.status === 204 ? null : await res.json();
  return { status: res.status, data };
}

before(async () => {
  await mongoose.connect(TEST_MONGO_URI);
  await StudyPlan.syncIndexes();

  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
  originalInvoke = llm.invoke;
});

beforeEach(async () => {
  llmCallCount = 0;
  llm.invoke = async () => {
    llmCallCount += 1;
    return {
      text: `Day 1: React Hooks basics (1.5 hrs)\nDay 2: Effects & custom hooks (1.5 hrs)\nDay 3: React Router (1.5 hrs)\nDay 4: Redux fundamentals (1.5 hrs)\nDay 5: Mini-project & revision (1.5 hrs)\n[gen-${llmCallCount}]`,
    };
  };
  await StudyPlan.deleteMany({});
  await StudyGoal.deleteMany({});
});

afterEach(() => {
  llm.invoke = originalInvoke;
});

after(async () => {
  await StudyPlan.deleteMany({});
  await StudyGoal.deleteMany({});
  if (mongoose.connection.name.includes("test")) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("starter seed creates React goal with 5 days and 7.5 hours", async () => {
  const { goal, schedule } = await seedStarterGoal();
  assert.equal(goal.subject, "React Fundamentals");
  assert.deepEqual(goal.topics, ["Hooks", "Routing", "Redux"]);
  assert.equal(goal.hoursPerDay, 1.5);
  assert.equal(goal.proficiency, "Beginner");
  assert.equal(schedule.days, 5);
  assert.equal(schedule.availableHours, 7.5);

  const count = await StudyGoal.countDocuments();
  assert.equal(count, 1);
});

test("preview returns 200 with deterministic math, ignores client-supplied fields, and never saves", async () => {
  const { goal } = await seedStarterGoal();

  const res = await postJson("/api/plans/preview", {
    goalId: goal._id.toString(),
    // Spoofed fields that backend must ignore
    deadline: addUtcDays(new Date(), 20).toISOString(),
    hoursPerDay: 10,
    proficiency: "Advanced",
    days: 99,
  });

  assert.equal(res.status, 200);
  assert.equal(res.data.goalId, goal._id.toString());
  assert.equal(res.data.days, 5);
  assert.equal(res.data.availableHours, 7.5);
  assert.equal(res.data.goalVersion, goal.updatedAt.toISOString());
  assert.equal(typeof res.data.previewId, "string");
  assert.match(res.data.generatedPlan, /Day 1:/);
  assert.equal(llmCallCount, 1);
  assert.equal(await StudyPlan.countDocuments(), 0);
});

test("preview today deadline returns 1 inclusive day", async () => {
  const goal = await StudyGoal.create({
    subject: "Quick Revision",
    topics: ["Hooks"],
    deadline: addUtcDays(new Date(), 0),
    hoursPerDay: 2,
    proficiency: "Beginner",
  });

  const res = await postJson("/api/plans/preview", { goalId: goal._id.toString() });
  assert.equal(res.status, 200);
  assert.equal(res.data.days, 1);
  assert.equal(res.data.availableHours, 2);
  assert.equal(await StudyPlan.countDocuments(), 0);
});

test("regenerating and previewing multiple times never saves StudyPlan documents", async () => {
  const { goal } = await seedStarterGoal();

  const first = await postJson("/api/plans/preview", { goalId: goal._id.toString() });
  const second = await postJson("/api/plans/preview", { goalId: goal._id.toString() });
  const third = await postJson("/api/plans/preview", { goalId: goal._id.toString() });

  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(third.status, 200);
  assert.notEqual(first.data.generatedPlan, second.data.generatedPlan);
  assert.notEqual(first.data.previewId, second.data.previewId);
  assert.equal(llmCallCount, 3);
  assert.equal(await StudyPlan.countDocuments(), 0);
});

test("past deadline returns 400 and never invokes Gemini", async () => {
  const goal = await StudyGoal.create({
    subject: "Expired Goal",
    topics: ["Hooks"],
    deadline: addUtcDays(new Date(), -2),
    hoursPerDay: 1.5,
    proficiency: "Beginner",
  });

  const res = await postJson("/api/plans/preview", { goalId: goal._id.toString() });
  assert.equal(res.status, 400);
  assert.equal(llmCallCount, 0);
  assert.equal(await StudyPlan.countDocuments(), 0);
});

test("deadline beyond 30 inclusive days returns 400 and never invokes Gemini", async () => {
  const goal = await StudyGoal.create({
    subject: "Long Goal",
    topics: ["Redux"],
    deadline: addUtcDays(new Date(), 35),
    hoursPerDay: 1.5,
    proficiency: "Beginner",
  });

  const res = await postJson("/api/plans/preview", { goalId: goal._id.toString() });
  assert.equal(res.status, 400);
  assert.equal(llmCallCount, 0);
  assert.equal(await StudyPlan.countDocuments(), 0);
});

test("invalid daily hours in stored goal returns 400 without invoking Gemini", async () => {
  const goal = await StudyGoal.collection.insertOne({
    subject: "Corrupted Hours Goal",
    topics: ["Hooks"],
    deadline: addUtcDays(new Date(), 4),
    hoursPerDay: 0,
    proficiency: "Beginner",
    status: "active",
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  const res = await postJson("/api/plans/preview", {
    goalId: goal.insertedId.toString(),
  });
  assert.equal(res.status, 400);
  assert.equal(llmCallCount, 0);
});

test("invalid goalId returns 400 and unknown goalId returns 404", async () => {
  const bad = await postJson("/api/plans/preview", { goalId: "invalid-id" });
  assert.equal(bad.status, 400);
  assert.equal(llmCallCount, 0);

  const ascii12 = await postJson("/api/plans/preview", { goalId: "123456789012" });
  assert.equal(ascii12.status, 400);
  assert.equal(llmCallCount, 0);

  const missingId = new mongoose.Types.ObjectId().toString();
  const notFound = await postJson("/api/plans/preview", { goalId: missingId });
  assert.equal(notFound.status, 404);
  assert.equal(llmCallCount, 0);
});

test("empty Gemini response returns 502 and saves nothing", async () => {
  const { goal } = await seedStarterGoal();
  llm.invoke = async () => {
    llmCallCount += 1;
    return { text: "   " };
  };

  const res = await postJson("/api/plans/preview", { goalId: goal._id.toString() });
  assert.equal(res.status, 502);
  assert.equal(llmCallCount, 1);
  assert.equal(await StudyPlan.countDocuments(), 0);
});

test("Gemini failure returns 502 without leaking secrets or stack traces", async () => {
  const { goal } = await seedStarterGoal();
  llm.invoke = async () => {
    llmCallCount += 1;
    throw new Error("Fake API key AIzaSecret123 failed");
  };

  const res = await postJson("/api/plans/preview", { goalId: goal._id.toString() });
  assert.equal(res.status, 502);
  assert.equal(JSON.stringify(res.data).includes("AIzaSecret123"), false);
  assert.equal(JSON.stringify(res.data).includes("stack"), false);
  assert.equal(await StudyPlan.countDocuments(), 0);
});

test("confirm saves exactly one StudyPlan with source 'ai' and does not re-invoke Gemini", async () => {
  const { goal } = await seedStarterGoal();
  const preview = await postJson("/api/plans/preview", { goalId: goal._id.toString() });
  assert.equal(preview.status, 200);
  assert.equal(llmCallCount, 1);

  const confirmRes = await postJson("/api/plans/confirm", {
    goalId: preview.data.goalId,
    previewId: preview.data.previewId,
    goalVersion: preview.data.goalVersion,
    generatedPlan: preview.data.generatedPlan,
  });

  assert.equal(confirmRes.status, 201);
  assert.equal(llmCallCount, 1); // Gemini NOT called again!
  assert.equal(confirmRes.data.goalId, goal._id.toString());
  assert.equal(confirmRes.data.source, "ai");
  assert.equal(confirmRes.data.generatedPlan, preview.data.generatedPlan);

  const savedDocs = await StudyPlan.find().lean();
  assert.equal(savedDocs.length, 1);
  assert.equal(savedDocs[0].source, "ai");
  assert.equal(savedDocs[0].generatedPlan, preview.data.generatedPlan);
});

test("confirm saves student's exact edited text", async () => {
  const { goal } = await seedStarterGoal();
  const preview = await postJson("/api/plans/preview", { goalId: goal._id.toString() });
  const editedText = `${preview.data.generatedPlan}\n\nStudent Note: Focus extra on useEffect cleanup.\n`;

  const confirmRes = await postJson("/api/plans/confirm", {
    goalId: preview.data.goalId,
    previewId: preview.data.previewId,
    goalVersion: preview.data.goalVersion,
    generatedPlan: editedText,
  });

  assert.equal(confirmRes.status, 201);
  assert.equal(confirmRes.data.generatedPlan, editedText);

  const stored = await StudyPlan.findById(confirmRes.data._id).lean();
  assert.equal(stored.generatedPlan, editedText);
});

test("editing goal after preview causes confirm to return 409 and saves nothing", async () => {
  const { goal } = await seedStarterGoal();
  const preview = await postJson("/api/plans/preview", { goalId: goal._id.toString() });
  assert.equal(preview.status, 200);

  // Ensure updatedAt advances by at least a few ms
  await new Promise((resolve) => setTimeout(resolve, 15));
  await StudyGoal.findByIdAndUpdate(goal._id, { hoursPerDay: 2 }, { new: true });

  const confirmRes = await postJson("/api/plans/confirm", {
    goalId: preview.data.goalId,
    previewId: preview.data.previewId,
    goalVersion: preview.data.goalVersion,
    generatedPlan: preview.data.generatedPlan,
  });

  assert.equal(confirmRes.status, 409);
  assert.equal(confirmRes.data.code, "STALE_PREVIEW");
  assert.equal(await StudyPlan.countDocuments(), 0);
});

test("confirm rejects blank and oversized (>50,000 chars) generatedPlan with 400", async () => {
  const { goal } = await seedStarterGoal();
  const preview = await postJson("/api/plans/preview", { goalId: goal._id.toString() });

  const blank = await postJson("/api/plans/confirm", {
    goalId: preview.data.goalId,
    previewId: preview.data.previewId,
    goalVersion: preview.data.goalVersion,
    generatedPlan: "   \n\t  ",
  });
  assert.equal(blank.status, 400);

  const oversized = await postJson("/api/plans/confirm", {
    goalId: preview.data.goalId,
    previewId: preview.data.previewId,
    goalVersion: preview.data.goalVersion,
    generatedPlan: "a".repeat(50001),
  });
  assert.equal(oversized.status, 400);
  assert.equal(await StudyPlan.countDocuments(), 0);
});

test("confirm returns 404 when goal no longer exists", async () => {
  const { goal } = await seedStarterGoal();
  const preview = await postJson("/api/plans/preview", { goalId: goal._id.toString() });
  await StudyGoal.findByIdAndDelete(goal._id);

  const confirmRes = await postJson("/api/plans/confirm", {
    goalId: preview.data.goalId,
    previewId: preview.data.previewId,
    goalVersion: preview.data.goalVersion,
    generatedPlan: preview.data.generatedPlan,
  });

  assert.equal(confirmRes.status, 404);
  assert.equal(await StudyPlan.countDocuments(), 0);
});

test("bonus duplicate confirmation protection blocks repeated and concurrent confirms", async () => {
  const { goal } = await seedStarterGoal();
  const preview = await postJson("/api/plans/preview", { goalId: goal._id.toString() });

  const payload = {
    goalId: preview.data.goalId,
    previewId: preview.data.previewId,
    goalVersion: preview.data.goalVersion,
    generatedPlan: preview.data.generatedPlan,
  };

  const [res1, res2] = await Promise.all([
    postJson("/api/plans/confirm", payload),
    postJson("/api/plans/confirm", payload),
  ]);

  const statuses = [res1.status, res2.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [201, 409]);

  const third = await postJson("/api/plans/confirm", payload);
  assert.equal(third.status, 409);
  assert.equal(third.data.code, "DUPLICATE_CONFIRMATION");
  assert.equal(await StudyPlan.countDocuments(), 1);
});

test("database failure during preview and confirm returns 500 safely", async () => {
  const { goal } = await seedStarterGoal();
  const originalFindById = StudyGoal.findById;

  StudyGoal.findById = () => {
    throw new Error("Simulated DB outage mongodb://secret-creds");
  };

  try {
    const previewRes = await postJson("/api/plans/preview", {
      goalId: goal._id.toString(),
    });
    assert.equal(previewRes.status, 500);
    assert.equal(JSON.stringify(previewRes.data).includes("secret-creds"), false);

    const confirmRes = await postJson("/api/plans/confirm", {
      goalId: goal._id.toString(),
      goalVersion: goal.updatedAt.toISOString(),
      generatedPlan: "Day 1: Study",
    });
    assert.equal(confirmRes.status, 500);
    assert.equal(JSON.stringify(confirmRes.data).includes("secret-creds"), false);
  } finally {
    StudyGoal.findById = originalFindById;
  }
});

test("malformed JSON returns HTTP 400", async () => {
  const res = await fetch(`${baseUrl}/api/plans/preview`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{not valid json",
  });
  assert.equal(res.status, 400);
});
