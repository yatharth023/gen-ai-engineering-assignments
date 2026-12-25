/**
 * Validates the incoming POST /expenses/chat request body before invoking the agent.
 *
 * @param {unknown} body
 * @returns {{ isValid: boolean, error?: string, data?: { prompt: string, authorizeAddExpense: boolean } }}
 */
export function validateExpenseRequest(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return {
      isValid: false,
      error: 'Request body must be a JSON object with a non-empty string "prompt".',
    };
  }

  if (!Object.hasOwn(body, 'prompt') || body.prompt === null) {
    return {
      isValid: false,
      error: 'The "prompt" field is required and must be a non-empty string.',
    };
  }

  if (typeof body.prompt !== 'string') {
    return {
      isValid: false,
      error: 'The "prompt" field must be a string.',
    };
  }

  const trimmedPrompt = body.prompt.trim();
  if (trimmedPrompt.length === 0) {
    return {
      isValid: false,
      error: 'The "prompt" field must not be empty or whitespace-only.',
    };
  }

  let authorizeAddExpense = false;
  if (Object.hasOwn(body, 'authorizeAddExpense') && body.authorizeAddExpense !== undefined) {
    if (typeof body.authorizeAddExpense !== 'boolean') {
      return {
        isValid: false,
        error: 'The optional "authorizeAddExpense" field must be a boolean.',
      };
    }
    authorizeAddExpense = body.authorizeAddExpense;
  }

  return {
    isValid: true,
    data: {
      prompt: trimmedPrompt,
      authorizeAddExpense,
    },
  };
}
