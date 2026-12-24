function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

const REQUIRED_STRING_FIELDS = ['targetRole', 'experienceLevel', 'location'];

export function validateCareerRequest(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return {
      isValid: false,
      errors: ['Request body must be a JSON object.'],
    };
  }

  const errors = [];

  for (const field of REQUIRED_STRING_FIELDS) {
    if (!isNonEmptyString(body[field])) {
      errors.push(`${field} must be a non-empty string.`);
    }
  }

  if (!Array.isArray(body.currentSkills)) {
    errors.push('currentSkills must be an array of non-empty strings.');
  } else {
    const hasInvalidSkill = body.currentSkills.some((skill) => !isNonEmptyString(skill));
    if (hasInvalidSkill) {
      errors.push('Every entry in currentSkills must be a non-empty string.');
    }
  }

  if (
    body.weeksAvailable !== undefined &&
    (!Number.isInteger(body.weeksAvailable) || body.weeksAvailable <= 0)
  ) {
    errors.push('weeksAvailable must be a positive integer when provided.');
  }

  if (errors.length > 0) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    errors: [],
    data: {
      targetRole: body.targetRole.trim(),
      currentSkills: body.currentSkills.map((skill) => skill.trim()),
      experienceLevel: body.experienceLevel.trim(),
      location: body.location.trim(),
      weeksAvailable: body.weeksAvailable ?? 4,
    },
  };
}
