import { ALLOWED_TONES } from './policies.js';

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

export function validateSupportRequest(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return {
      isValid: false,
      errors: ['Request body must be a JSON object.'],
    };
  }

  const errors = [];
  const { customerName, complaint, tone } = body;

  if (!isNonEmptyString(customerName)) {
    errors.push('customerName must be a non-empty string.');
  }

  if (!isNonEmptyString(complaint)) {
    errors.push('complaint must be a non-empty string.');
  }

  if (!isNonEmptyString(tone)) {
    errors.push(
      `tone must be a non-empty string and one of: ${ALLOWED_TONES.join(', ')}.`
    );
  } else if (!ALLOWED_TONES.includes(tone.trim())) {
    errors.push(
      `Unsupported tone "${tone.trim()}". Allowed tones are: ${ALLOWED_TONES.join(', ')}.`
    );
  }

  if (errors.length > 0) {
    return { isValid: false, errors };
  }

  return {
    isValid: true,
    errors: [],
    data: {
      customerName: customerName.trim(),
      complaint: complaint.trim(),
      tone: tone.trim(),
    },
  };
}
