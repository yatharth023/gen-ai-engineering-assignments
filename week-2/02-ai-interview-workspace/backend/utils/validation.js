import mongoose from "mongoose";
import { EXPERIENCE_LEVELS } from "../models/InterviewProfile.js";
import { EVALUATION_RUBRICS } from "../models/AnswerReview.js";

/**
 * Application error with an explicit HTTP status code for clean API responses.
 */
export class AppError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
  }
}

/**
 * Validate a 24-character hex MongoDB ObjectId string.
 */
export function validateObjectId(id, fieldName = "id") {
  if (typeof id !== "string") {
    throw new AppError(`${fieldName} must be a valid MongoDB ObjectId`, 400);
  }

  const trimmed = id.trim();
  if (!/^[0-9a-fA-F]{24}$/.test(trimmed) || !mongoose.Types.ObjectId.isValid(trimmed)) {
    throw new AppError(`${fieldName} must be a valid MongoDB ObjectId`, 400);
  }

  return trimmed;
}

/**
 * Validate and normalize payload for POST /api/profiles.
 */
export function validateProfileInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError("Request body must be a JSON object", 400);
  }

  const { role, experienceLevel, topics } = body;

  if (typeof role !== "string" || role.trim().length === 0) {
    throw new AppError("role must be a non-empty string", 400);
  }

  const trimmedRole = role.trim();
  if (trimmedRole.length > 120) {
    throw new AppError("role must be at most 120 characters", 400);
  }

  if (
    typeof experienceLevel !== "string" ||
    !EXPERIENCE_LEVELS.includes(experienceLevel.trim())
  ) {
    throw new AppError(
      `experienceLevel must be one of: ${EXPERIENCE_LEVELS.join(", ")}`,
      400
    );
  }

  if (!Array.isArray(topics) || topics.length === 0) {
    throw new AppError(
      "topics must be a non-empty array of non-empty strings",
      400
    );
  }

  const cleanedTopics = [];
  const seen = new Set();

  for (const item of topics) {
    if (typeof item !== "string" || item.trim().length === 0) {
      throw new AppError(
        "topics must be a non-empty array of non-empty strings",
        400
      );
    }
    const trimmedTopic = item.trim();
    const key = trimmedTopic.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      cleanedTopics.push(trimmedTopic);
    }
  }

  return {
    role: trimmedRole,
    experienceLevel: experienceLevel.trim(),
    topics: cleanedTopics,
  };
}

/**
 * Validate payload for POST /api/practice/generate.
 */
export function validateGeneratePracticeInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError("Request body must be a JSON object", 400);
  }

  const profileId = validateObjectId(body.profileId, "profileId");
  const { questionCount } = body;

  if (
    typeof questionCount !== "number" ||
    !Number.isInteger(questionCount) ||
    questionCount < 1 ||
    questionCount > 10
  ) {
    throw new AppError(
      "questionCount must be an integer between 1 and 10 inclusive",
      400
    );
  }

  return {
    profileId,
    questionCount,
  };
}

/**
 * Validate payload for POST /api/practice/review.
 */
export function validateReviewAnswerInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError("Request body must be a JSON object", 400);
  }

  const profileId = validateObjectId(body.profileId, "profileId");
  const { question, answer, rubric } = body;

  if (typeof question !== "string" || question.trim().length === 0) {
    throw new AppError("question must be a non-empty string", 400);
  }

  if (typeof answer !== "string" || answer.trim().length === 0) {
    throw new AppError("answer must be a non-empty string", 400);
  }

  let normalizedRubric = "conceptual";
  if (rubric !== undefined) {
    if (
      typeof rubric !== "string" ||
      !EVALUATION_RUBRICS.includes(rubric.trim().toLowerCase())
    ) {
      throw new AppError(
        `rubric must be one of: ${EVALUATION_RUBRICS.join(", ")}`,
        400
      );
    }
    normalizedRubric = rubric.trim().toLowerCase();
  }

  return {
    profileId,
    question: question.trim(),
    answer: answer.trim(),
    rubric: normalizedRubric,
  };
}
