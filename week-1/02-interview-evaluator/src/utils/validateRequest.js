function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

const REQUIRED_FIELDS = ['topic', 'difficulty', 'question', 'candidateAnswer'];

export function validateEvaluateRequest(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return {
      isValid: false,
      errors: ['Request body must be a JSON object.'],
    };
  }

  const errors = [];

  for (const field of REQUIRED_FIELDS) {
    if (!isNonEmptyString(body[field])) {
      errors.push(`${field} must be a non-empty string.`);
    }
  }

  if (body.referenceAnswer !== undefined && !isNonEmptyString(body.referenceAnswer)) {
    errors.push('referenceAnswer must be a non-empty string when provided.');
  }

  if (errors.length > 0) {
    return { isValid: false, errors };
  }

  const data = {
    topic: body.topic.trim(),
    difficulty: body.difficulty.trim(),
    question: body.question.trim(),
    candidateAnswer: body.candidateAnswer.trim(),
  };

  if (body.referenceAnswer !== undefined) {
    data.referenceAnswer = body.referenceAnswer.trim();
  }

  return {
    isValid: true,
    errors: [],
    data,
  };
}
