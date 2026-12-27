const API_BASE =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, "") || "/api";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message =
      data?.error || `Request failed with status ${response.status}.`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return data;
}

export function fetchRubrics() {
  return request("/rubrics");
}

export function createRubric(payload) {
  return request("/rubrics", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchSubmissions() {
  return request("/submissions");
}

export function createSubmission(payload) {
  return request("/submissions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchSubmissionReviews(submissionId) {
  return request(`/submissions/${submissionId}/reviews`);
}

export function generateDraftReview(submissionId) {
  return request(`/submissions/${submissionId}/reviews`, {
    method: "POST",
  });
}

export function approveReview(reviewId, finalFeedback) {
  return request(`/reviews/${reviewId}/approve`, {
    method: "PATCH",
    body: JSON.stringify({ finalFeedback }),
  });
}
