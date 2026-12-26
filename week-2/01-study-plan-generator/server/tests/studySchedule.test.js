import test from "node:test";
import assert from "node:assert/strict";
import {
  addUtcDays,
  calculateInclusiveUtcDays,
  calculateStudySchedule,
  isValidObjectIdString,
  normalizeToUtcDay,
  ScheduleValidationError,
} from "../utils/studySchedule.js";
import { buildStudyPlannerPrompt } from "../prompts/PlanGenerationPrompt.js";
import { generateStudyPlan, PlannerError } from "../services/planner.service.js";

test("deadline 4 UTC calendar days after today produces 5 inclusive days and 7.5 hours", () => {
  const reference = new Date("2026-12-26T18:45:00.000Z");
  const deadline = addUtcDays(reference, 4); // 2026-12-30T00:00:00.000Z

  const schedule = calculateStudySchedule(
    { deadline, hoursPerDay: 1.5 },
    reference
  );

  assert.equal(schedule.days, 5);
  assert.equal(schedule.hoursPerDay, 1.5);
  assert.equal(schedule.availableHours, 7.5);
  assert.equal(schedule.startDate, "2026-12-26");
  assert.equal(schedule.deadline, "2026-12-30");
});

test("deadline today produces 1 inclusive day regardless of UTC time-of-day", () => {
  const morningRef = new Date("2026-12-26T00:01:00.000Z");
  const lateDeadline = new Date("2026-12-26T23:59:59.999Z");

  assert.equal(calculateInclusiveUtcDays(lateDeadline, morningRef), 1);

  const lateRef = new Date("2026-12-26T23:59:59.999Z");
  const earlyDeadline = new Date("2026-12-26T00:00:00.000Z");

  assert.equal(calculateInclusiveUtcDays(earlyDeadline, lateRef), 1);

  const schedule = calculateStudySchedule(
    { deadline: earlyDeadline, hoursPerDay: 2 },
    lateRef
  );
  assert.equal(schedule.days, 1);
  assert.equal(schedule.availableHours, 2);
});

test("deadline 29 UTC calendar days ahead produces exactly 30 inclusive days (allowed max)", () => {
  const reference = new Date("2026-12-26T12:00:00.000Z");
  const deadline = addUtcDays(reference, 29);

  const schedule = calculateStudySchedule(
    { deadline, hoursPerDay: 1 },
    reference
  );
  assert.equal(schedule.days, 30);
  assert.equal(schedule.availableHours, 30);
});

test("past deadline is rejected with ScheduleValidationError (HTTP 400)", () => {
  const reference = new Date("2026-12-26T00:00:00.000Z");
  const yesterday = addUtcDays(reference, -1);

  assert.throws(
    () => calculateStudySchedule({ deadline: yesterday, hoursPerDay: 1.5 }, reference),
    (err) => err instanceof ScheduleValidationError && err.status === 400
  );
});

test("deadline beyond 30 inclusive days is rejected with HTTP 400", () => {
  const reference = new Date("2026-12-26T00:00:00.000Z");
  const tooFar = addUtcDays(reference, 30); // 31 inclusive days

  assert.throws(
    () => calculateStudySchedule({ deadline: tooFar, hoursPerDay: 1.5 }, reference),
    (err) => err instanceof ScheduleValidationError && err.status === 400
  );
});

test("invalid deadlines are rejected with HTTP 400", () => {
  for (const badDeadline of [undefined, null, "", "not-a-date", new Date("invalid")]) {
    assert.throws(
      () => calculateStudySchedule({ deadline: badDeadline, hoursPerDay: 1.5 }),
      (err) => err instanceof ScheduleValidationError && err.status === 400
    );
  }
});

test("invalid or non-positive daily study hours are rejected with HTTP 400", () => {
  const reference = new Date("2026-12-26T00:00:00.000Z");
  const deadline = addUtcDays(reference, 4);

  for (const badHours of [0, -1, NaN, Infinity, "1.5", null, undefined, 25]) {
    assert.throws(
      () => calculateStudySchedule({ deadline, hoursPerDay: badHours }, reference),
      (err) => err instanceof ScheduleValidationError && err.status === 400
    );
  }
});

test("normalizeToUtcDay zeroes time components in UTC", () => {
  const normalized = normalizeToUtcDay("2026-12-26T22:34:56.789Z");
  assert.equal(normalized.toISOString(), "2026-12-26T00:00:00.000Z");
});

test("isValidObjectIdString strictly accepts 24-hex ObjectIds", () => {
  assert.equal(isValidObjectIdString("507f1f77bcf86cd799439011"), true);
  assert.equal(isValidObjectIdString("not-an-id"), false);
  assert.equal(isValidObjectIdString("123456789012"), false); // 12-char ASCII string must fail
  assert.equal(isValidObjectIdString(""), false);
  assert.equal(isValidObjectIdString(12345), false);
  assert.equal(isValidObjectIdString(null), false);
});

test("buildStudyPlannerPrompt includes all required verified fields", () => {
  const prompt = buildStudyPlannerPrompt(
    {
      subject: "React Fundamentals",
      description: "Build confidence for beginner React projects",
      topics: ["Hooks", "Routing", "Redux"],
      proficiency: "Beginner",
    },
    {
      startDate: "2026-12-26",
      deadline: "2026-12-30",
      days: 5,
      hoursPerDay: 1.5,
      availableHours: 7.5,
    }
  );

  assert.match(prompt, /React Fundamentals/);
  assert.match(prompt, /Build confidence for beginner React projects/);
  assert.match(prompt, /Hooks, Routing, Redux/);
  assert.match(prompt, /Beginner/);
  assert.match(prompt, /2026-12-30/);
  assert.match(prompt, /Inclusive Study Days: 5/);
  assert.match(prompt, /Hours Available Per Day: 1\.5/);
  assert.match(prompt, /Total Available Study Hours: 7\.5/);
});

test("generateStudyPlan returns trimmed plain text and handles empty/error responses with 502", async () => {
  const goal = {
    subject: "React Fundamentals",
    topics: ["Hooks", "Routing", "Redux"],
    proficiency: "Beginner",
  };
  const schedule = {
    days: 5,
    hoursPerDay: 1.5,
    availableHours: 7.5,
    deadline: "2026-12-30",
    startDate: "2026-12-26",
  };

  const ok = await generateStudyPlan(goal, schedule, {
    llmClient: {
      invoke: async () => ({ text: "  Day 1: React Hooks (1.5 hrs)  " }),
    },
  });
  assert.equal(ok, "Day 1: React Hooks (1.5 hrs)");

  const fromArray = await generateStudyPlan(goal, schedule, {
    llmClient: {
      invoke: async () => ({
        content: [{ type: "text", text: "Day 1: " }, { type: "text", text: "Routing" }],
      }),
    },
  });
  assert.equal(fromArray, "Day 1: Routing");

  await assert.rejects(
    () =>
      generateStudyPlan(goal, schedule, {
        llmClient: { invoke: async () => ({ text: "   " }) },
      }),
    (err) => err instanceof PlannerError && err.status === 502
  );

  await assert.rejects(
    () =>
      generateStudyPlan(goal, schedule, {
        llmClient: {
          invoke: async () => {
            throw new Error("SECRET_KEY_LEAK_SHOULD_NOT_PROPAGATE");
          },
        },
      }),
    (err) =>
      err instanceof PlannerError &&
      err.status === 502 &&
      !err.message.includes("SECRET_KEY_LEAK")
  );
});
