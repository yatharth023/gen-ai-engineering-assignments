const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8007/api";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!response.ok) {
    const message =
      data?.error || `Request failed with status ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return data;
}

export const interviewApi = {
  getProfiles() {
    return request("/profiles");
  },

  createProfile(payload) {
    return request("/profiles", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  generatePracticeQuestions(payload) {
    return request("/practice/generate", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  evaluateAnswer(payload) {
    return request("/practice/review", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getProfileReviews(profileId) {
    return request(`/profiles/${encodeURIComponent(profileId)}/reviews`);
  },

  getProfilePracticeSets(profileId) {
    return request(`/profiles/${encodeURIComponent(profileId)}/practice-sets`);
  },
};
