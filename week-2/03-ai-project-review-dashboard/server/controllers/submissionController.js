import Rubric from "../models/Rubric.js";
import Submission from "../models/Submission.js";
import Review from "../models/Review.js";
import { AppError, validateSubmissionPayload } from "../utils/validation.js";

/**
 * POST /api/submissions
 * Create a new synthetic project submission linked to an existing rubric.
 */
export async function createSubmission(req, res, next) {
  try {
    const payload = validateSubmissionPayload(req.body);

    const rubric = await Rubric.findById(payload.rubricId).lean();
    if (!rubric) {
      throw new AppError("Referenced rubric not found.", 404);
    }

    const submission = await Submission.create({
      rubricId: payload.rubricId,
      projectName: payload.projectName,
      summary: payload.summary,
      codeExcerpt: payload.codeExcerpt,
      status: "pending",
    });

    return res.status(201).json(submission);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/submissions
 * List all submissions with populated rubric info and review status summary.
 */
export async function listSubmissions(req, res, next) {
  try {
    const submissions = await Submission.find()
      .populate("rubricId", "title criteria assignmentInstructions")
      .sort({ createdAt: -1 })
      .lean();

    if (submissions.length === 0) {
      return res.status(200).json([]);
    }

    const submissionIds = submissions.map((s) => s._id);
    const reviews = await Review.find({ submissionId: { $in: submissionIds } })
      .select("submissionId status createdAt")
      .sort({ createdAt: -1 })
      .lean();

    const reviewMap = new Map();
    for (const rev of reviews) {
      const key = String(rev.submissionId);
      if (!reviewMap.has(key)) {
        reviewMap.set(key, {
          reviewCount: 0,
          draftCount: 0,
          approvedCount: 0,
          latestReviewStatus: rev.status,
        });
      }
      const entry = reviewMap.get(key);
      entry.reviewCount += 1;
      if (rev.status === "approved") {
        entry.approvedCount += 1;
      } else {
        entry.draftCount += 1;
      }
    }

    const enriched = submissions.map((sub) => {
      const stats = reviewMap.get(String(sub._id)) || {
        reviewCount: 0,
        draftCount: 0,
        approvedCount: 0,
        latestReviewStatus: null,
      };
      return {
        ...sub,
        reviewStatus: stats.latestReviewStatus || "none",
        reviewCount: stats.reviewCount,
        draftCount: stats.draftCount,
        approvedCount: stats.approvedCount,
      };
    });

    return res.status(200).json(enriched);
  } catch (err) {
    return next(err);
  }
}
