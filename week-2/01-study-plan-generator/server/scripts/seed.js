import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import StudyGoal from "../models/StudyGoal.js";
import { addUtcDays, calculateStudySchedule } from "../utils/studySchedule.js";

export const STARTER_GOAL_DATA = {
  subject: "React Fundamentals",
  topics: ["Hooks", "Routing", "Redux"],
  hoursPerDay: 1.5,
  proficiency: "Beginner",
  status: "active",
};

export async function seedStarterGoal(referenceDate = new Date()) {
  // 4 UTC calendar days after today => 5 inclusive study days (today through deadline)
  const deadline = addUtcDays(referenceDate, 4);

  const existing = await StudyGoal.findOne({
    subject: STARTER_GOAL_DATA.subject,
    topics: STARTER_GOAL_DATA.topics,
  });

  let goal;
  if (existing) {
    existing.deadline = deadline;
    existing.hoursPerDay = STARTER_GOAL_DATA.hoursPerDay;
    existing.proficiency = STARTER_GOAL_DATA.proficiency;
    existing.status = STARTER_GOAL_DATA.status;
    goal = await existing.save();
  } else {
    goal = await StudyGoal.create({
      ...STARTER_GOAL_DATA,
      deadline,
    });
  }

  const schedule = calculateStudySchedule(goal, referenceDate);
  return { goal, schedule };
}

const isMain =
  process.argv[1] &&
  import.meta.url === `file://${process.argv[1]}`;

if (isMain) {
  try {
    await connectDB();
    const { goal, schedule } = await seedStarterGoal();
    console.log("Seeded starter StudyGoal:", {
      goalId: goal._id.toString(),
      subject: goal.subject,
      topics: goal.topics,
      proficiency: goal.proficiency,
      deadline: schedule.deadline,
      days: schedule.days,
      hoursPerDay: schedule.hoursPerDay,
      availableHours: schedule.availableHours,
      goalVersion: goal.updatedAt.toISOString(),
    });
  } catch (error) {
    console.error("Seed failed:", error.name, error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
