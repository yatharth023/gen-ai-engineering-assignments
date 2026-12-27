import { Router } from "express";
import {
  createSubmission,
  listSubmissions,
} from "../controllers/submissionController.js";
import {
  createDraftReview,
  getSubmissionReviews,
} from "../controllers/reviewController.js";

const router = Router();

router.get("/", listSubmissions);
router.post("/", createSubmission);
router.post("/:id/reviews", createDraftReview);
router.get("/:id/reviews", getSubmissionReviews);

export default router;
