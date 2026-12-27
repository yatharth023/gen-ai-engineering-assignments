import mongoose from "mongoose";
import Rubric from "../models/Rubric.js";
import Submission from "../models/Submission.js";
import Review from "../models/Review.js";
import { generateDraftReview } from "../services/reviewService.js";
import {
  AppError,
  assertValidObjectId,
  validateApprovalPayload,
} from "../utils/validation.js";

function isTransactionUnsupportedError(error) {
  const msg = String(error?.message || "");
  return (
    error?.code === 20 ||
    error?.codeName === "IllegalOperation" ||
    msg.includes("Transaction numbers are only allowed") ||
    msg.includes("replica set")
  );
}

/**
 * POST /api/submissions/:id/reviews
 * Generate an unapproved AI draft review for a submission.
 * Never saves a Review if AI generation fails or returns empty output.
 */
export async function createDraftReview(req, res, next) {
  try {
    const { id } = req.params;
    assertValidObjectId(id, "submission ID");

    const submission = await Submission.findById(id).lean();
    if (!submission) {
      throw new AppError("Submission not found.", 404);
    }

    const rubric = await Rubric.findById(submission.rubricId).lean();
    if (!rubric) {
      throw new AppError("Associated rubric not found.", 404);
    }

    const draftFeedback = await generateDraftReview({
      rubric,
      submission,
      llmClient: req.app.locals.llmClient,
    });

    const review = await Review.create({
      submissionId: submission._id,
      draftFeedback,
      finalFeedback: "",
      status: "draft",
    });

    return res.status(201).json(review);
  } catch (err) {
    return next(err);
  }
}

/**
 * PATCH /api/reviews/:id/approve
 * Approve a draft review with instructor-supplied finalFeedback and mark the
 * associated submission as 'reviewed'.
 */
export async function approveReview(req, res, next) {
  try {
    const { id } = req.params;
    assertValidObjectId(id, "review ID");

    const { finalFeedback } = validateApprovalPayload(req.body);

    const existingReview = await Review.findById(id);
    if (!existingReview) {
      throw new AppError("Review not found.", 404);
    }

    if (existingReview.status === "approved") {
      throw new AppError("Review has already been approved.", 409);
    }

    let updatedReview = null;
    const session = await mongoose.startSession();

    try {
      await session.withTransaction(async () => {
        const freshReview = await Review.findById(id).session(session);
        if (!freshReview) {
          throw new AppError("Review not found.", 404);
        }
        if (freshReview.status === "approved") {
          throw new AppError("Review has already been approved.", 409);
        }

        freshReview.finalFeedback = finalFeedback;
        freshReview.status = "approved";
        await freshReview.save({ session });

        await Submission.findByIdAndUpdate(
          freshReview.submissionId,
          { status: "reviewed" },
          { session, runValidators: true }
        );

        updatedReview = freshReview;
      });
    } catch (txError) {
      if (!isTransactionUnsupportedError(txError)) {
        throw txError;
      }

      // Fallback for standalone MongoDB instances without replica set support.
      const previousFinalFeedback = existingReview.finalFeedback;
      const previousStatus = existingReview.status;

      existingReview.finalFeedback = finalFeedback;
      existingReview.status = "approved";
      await existingReview.save();

      try {
        await Submission.findByIdAndUpdate(
          existingReview.submissionId,
          { status: "reviewed" },
          { runValidators: true }
        );
      } catch (submissionErr) {
        // Roll back review approval if submission status update fails.
        existingReview.finalFeedback = previousFinalFeedback;
        existingReview.status = previousStatus;
        await existingReview.save();
        throw submissionErr;
      }

      updatedReview = existingReview;
    } finally {
      await session.endSession();
    }

    return res.status(200).json(updatedReview);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/submissions/:id/reviews
 * Retrieve all draft and approved reviews for a submission.
 */
export async function getSubmissionReviews(req, res, next) {
  try {
    const { id } = req.params;
    assertValidObjectId(id, "submission ID");

    const submissionExists = await Submission.exists({ _id: id });
    if (!submissionExists) {
      throw new AppError("Submission not found.", 404);
    }

    const reviews = await Review.find({ submissionId: id })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json(reviews);
  } catch (err) {
    return next(err);
  }
}
