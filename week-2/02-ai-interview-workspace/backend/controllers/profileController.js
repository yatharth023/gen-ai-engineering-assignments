import InterviewProfile from "../models/InterviewProfile.js";
import { validateProfileInput } from "../utils/validation.js";

/**
 * POST /api/profiles
 * Validate and create a new InterviewProfile in MongoDB.
 */
export async function createProfile(req, res) {
  const payload = validateProfileInput(req.body);
  const profile = await InterviewProfile.create(payload);
  return res.status(201).json(profile);
}

/**
 * GET /api/profiles
 * Retrieve all saved interview profiles ordered newest first.
 */
export async function getProfiles(req, res) {
  const profiles = await InterviewProfile.find().sort({ createdAt: -1 });
  return res.status(200).json(profiles);
}
