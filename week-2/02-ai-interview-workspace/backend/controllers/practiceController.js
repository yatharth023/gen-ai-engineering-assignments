import InterviewProfile from "../models/InterviewProfile.js";
import PracticeSet from "../models/PracticeSet.js";
import AnswerReview from "../models/AnswerReview.js";
import {
  generateInterviewQuestions,
  evaluateCandidateAnswer,
} from "../services/interviewService.js";
import {
  AppError,
  validateObjectId,
  validateGeneratePracticeInput,
  validateReviewAnswerInput,
} from "../utils/validation.js";

/**
 * POST /api/practice/generate
 * Validate inputs, load verified profile from MongoDB, invoke interviewer AI,
 * and persist PracticeSet only on non-empty success.
 */
export async function generatePractice(req, res) {
  const { profileId, questionCount } = validateGeneratePracticeInput(req.body);

  const profile = await InterviewProfile.findById(profileId);
  if (!profile) {
    throw new AppError("Interview profile not found", 404);
  }

  const questionsText = await generateInterviewQuestions(profile, questionCount);

  const practiceSet = await PracticeSet.create({
    profileId: profile._id,
    questionsText,
  });

  return res.status(201).json(practiceSet);
}

/**
 * POST /api/practice/review
 * Validate inputs, load verified profile from MongoDB, invoke evaluator AI,
 * and persist AnswerReview only on non-empty success.
 */
export async function reviewAnswer(req, res) {
  const { profileId, question, answer, rubric } = validateReviewAnswerInput(
    req.body
  );

  const profile = await InterviewProfile.findById(profileId);
  if (!profile) {
    throw new AppError("Interview profile not found", 404);
  }

  const feedback = await evaluateCandidateAnswer(profile, {
    question,
    answer,
    rubric,
  });

  const answerReview = await AnswerReview.create({
    profileId: profile._id,
    question,
    answer,
    feedback,
    rubric,
  });

  return res.status(201).json(answerReview);
}

/**
 * GET /api/profiles/:id/reviews
 * Retrieve saved AnswerReview history for a profile, newest first.
 */
export async function getProfileReviews(req, res) {
  const profileId = validateObjectId(req.params.id, "profileId");

  const profileExists = await InterviewProfile.exists({ _id: profileId });
  if (!profileExists) {
    throw new AppError("Interview profile not found", 404);
  }

  const reviews = await AnswerReview.find({ profileId }).sort({
    createdAt: -1,
  });

  return res.status(200).json(reviews);
}

/**
 * GET /api/profiles/:id/practice-sets
 * Retrieve saved PracticeSet history for a profile, newest first.
 */
export async function getProfilePracticeSets(req, res) {
  const profileId = validateObjectId(req.params.id, "profileId");

  const profileExists = await InterviewProfile.exists({ _id: profileId });
  if (!profileExists) {
    throw new AppError("Interview profile not found", 404);
  }

  const practiceSets = await PracticeSet.find({ profileId }).sort({
    createdAt: -1,
  });

  return res.status(200).json(practiceSets);
}
