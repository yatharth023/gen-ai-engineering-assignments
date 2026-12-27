import mongoose from "mongoose";

export const FIELD_LIMITS = {
  RUBRIC_TITLE_MAX: 200,
  ASSIGNMENT_INSTRUCTIONS_MAX: 5000,
  CRITERIA_MAX_COUNT: 20,
  CRITERION_NAME_MAX: 150,
  CRITERION_DESCRIPTION_MAX: 1000,
  PROJECT_NAME_MAX: 200,
  SUBMISSION_SUMMARY_MAX: 10000,
  CODE_EXCERPT_MAX: 20000,
  FEEDBACK_MAX: 30000,
};

export class AppError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
  }
}

export function isValidObjectId(id) {
  return (
    typeof id === "string" &&
    /^[a-fA-F0-9]{24}$/.test(id) &&
    mongoose.Types.ObjectId.isValid(id)
  );
}

export function assertValidObjectId(id, label = "ID") {
  if (!isValidObjectId(id)) {
    throw new AppError(`Invalid ${label} format.`, 400);
  }
}

export function validateNonEmptyString(value, fieldName, maxLength) {
  if (typeof value !== "string") {
    throw new AppError(`${fieldName} must be a string.`, 400);
  }

  const trimmed = value.trim();
  if (!trimmed) {
    throw new AppError(`${fieldName} is required and cannot be empty.`, 400);
  }

  if (maxLength && trimmed.length > maxLength) {
    throw new AppError(
      `${fieldName} cannot exceed ${maxLength} characters.`,
      400
    );
  }

  return trimmed;
}

export function validateOptionalString(value, fieldName, maxLength) {
  if (value === undefined || value === null) {
    return "";
  }

  if (typeof value !== "string") {
    throw new AppError(`${fieldName} must be a string.`, 400);
  }

  if (maxLength && value.length > maxLength) {
    throw new AppError(
      `${fieldName} cannot exceed ${maxLength} characters.`,
      400
    );
  }

  return value;
}

export function validateRubricPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError("Request body must be a JSON object.", 400);
  }

  const title = validateNonEmptyString(
    body.title,
    "title",
    FIELD_LIMITS.RUBRIC_TITLE_MAX
  );

  const assignmentInstructions = validateNonEmptyString(
    body.assignmentInstructions,
    "assignmentInstructions",
    FIELD_LIMITS.ASSIGNMENT_INSTRUCTIONS_MAX
  );

  if (!Array.isArray(body.criteria) || body.criteria.length === 0) {
    throw new AppError("criteria must be a non-empty array.", 400);
  }

  if (body.criteria.length > FIELD_LIMITS.CRITERIA_MAX_COUNT) {
    throw new AppError(
      `criteria cannot contain more than ${FIELD_LIMITS.CRITERIA_MAX_COUNT} items.`,
      400
    );
  }

  const criteria = body.criteria.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new AppError(
        `Criterion at index ${index} must be an object with name and description.`,
        400
      );
    }

    return {
      name: validateNonEmptyString(
        item.name,
        `criteria[${index}].name`,
        FIELD_LIMITS.CRITERION_NAME_MAX
      ),
      description: validateNonEmptyString(
        item.description,
        `criteria[${index}].description`,
        FIELD_LIMITS.CRITERION_DESCRIPTION_MAX
      ),
    };
  });

  return { title, criteria, assignmentInstructions };
}

export function validateSubmissionPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError("Request body must be a JSON object.", 400);
  }

  assertValidObjectId(body.rubricId, "rubricId");

  const projectName = validateNonEmptyString(
    body.projectName,
    "projectName",
    FIELD_LIMITS.PROJECT_NAME_MAX
  );

  const summary = validateNonEmptyString(
    body.summary,
    "summary",
    FIELD_LIMITS.SUBMISSION_SUMMARY_MAX
  );

  const codeExcerpt = validateOptionalString(
    body.codeExcerpt,
    "codeExcerpt",
    FIELD_LIMITS.CODE_EXCERPT_MAX
  );

  return {
    rubricId: body.rubricId,
    projectName,
    summary,
    codeExcerpt,
  };
}

export function validateApprovalPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError("Request body must be a JSON object.", 400);
  }

  const finalFeedback = validateNonEmptyString(
    body.finalFeedback,
    "finalFeedback",
    FIELD_LIMITS.FEEDBACK_MAX
  );

  return { finalFeedback };
}
