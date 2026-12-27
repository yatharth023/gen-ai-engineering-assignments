import Rubric from "../models/Rubric.js";
import { validateRubricPayload } from "../utils/validation.js";

/**
 * GET /api/rubrics
 * List all saved rubrics (newest first) for rubric selection in the UI.
 */
export async function listRubrics(req, res, next) {
  try {
    const rubrics = await Rubric.find().sort({ createdAt: -1 }).lean();
    return res.status(200).json(rubrics);
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/rubrics
 * Validate and create a new grading rubric.
 */
export async function createRubric(req, res, next) {
  try {
    const payload = validateRubricPayload(req.body);
    const rubric = await Rubric.create(payload);
    return res.status(201).json(rubric);
  } catch (err) {
    return next(err);
  }
}
