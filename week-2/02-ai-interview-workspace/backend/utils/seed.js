import "dotenv/config";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import InterviewProfile from "../models/InterviewProfile.js";
import { connectDB } from "../config/db.js";

export const DEFAULT_SEED_PROFILES = [
  {
    role: "Frontend Developer",
    experienceLevel: "Beginner",
    topics: ["HTML", "CSS", "JavaScript"],
  },
  {
    role: "Backend Developer",
    experienceLevel: "Advanced",
    topics: ["Node.js", "Express", "MongoDB", "System Design"],
  },
];

/**
 * Insert starter profiles idempotently so server restarts never create duplicates.
 */
export async function seedDefaultProfiles() {
  const created = [];

  for (const profile of DEFAULT_SEED_PROFILES) {
    const existing = await InterviewProfile.findOne({
      role: profile.role,
      experienceLevel: profile.experienceLevel,
    });

    if (!existing) {
      const doc = await InterviewProfile.create(profile);
      created.push(doc);
    }
  }

  return created;
}

const isDirectExecution =
  process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectExecution) {
  try {
    await connectDB();
    const created = await seedDefaultProfiles();
    console.log(
      `Seed check complete. Created ${created.length} new starter profile(s).`
    );
  } catch (error) {
    console.error("Failed to seed starter profiles:", error?.message || error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}
