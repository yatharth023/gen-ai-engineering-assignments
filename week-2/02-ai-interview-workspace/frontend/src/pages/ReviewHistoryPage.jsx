import React, { useState, useEffect, useMemo } from "react";
import { interviewApi } from "../services/api.js";
import StatusBanner from "../components/StatusBanner.jsx";

export default function ReviewHistoryPage({
  profiles,
  selectedProfileId,
  onSelectProfile,
}) {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const selectedProfile = useMemo(
    () => profiles.find((p) => p._id === selectedProfileId) || null,
    [profiles, selectedProfileId]
  );

  async function fetchReviews(profileId) {
    if (!profileId) {
      setReviews([]);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const data = await interviewApi.getProfileReviews(profileId);
      setReviews(data);
    } catch (err) {
      setError(err.message || "Failed to fetch saved feedback history.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchReviews(selectedProfileId);
  }, [selectedProfileId]);

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">SAVED FEEDBACK HISTORY</p>
          <h1>Answer Review Archive</h1>
          <p className="subtitle">
            Revisit saved AI evaluations retrieved directly from MongoDB,
            ordered newest first.
          </p>
        </div>
      </header>

      <div className="card profile-selector-bar">
        <div className="field inline-field">
          <label htmlFor="history-profile-select">Select Profile</label>
          <select
            id="history-profile-select"
            value={selectedProfileId}
            onChange={(e) => onSelectProfile(e.target.value)}
            disabled={profiles.length === 0 || loading}
          >
            {profiles.length === 0 ? (
              <option value="">No profiles available</option>
            ) : (
              profiles.map((profile) => (
                <option key={profile._id} value={profile._id}>
                  {profile.role} — {profile.experienceLevel} (
                  {profile.topics.join(", ")})
                </option>
              ))
            )}
          </select>
        </div>

        <button
          type="button"
          className="btn-secondary"
          onClick={() => fetchReviews(selectedProfileId)}
          disabled={loading || !selectedProfileId}
        >
          {loading ? "Loading…" : "Refresh History"}
        </button>
      </div>

      <StatusBanner
        type="error"
        message={error}
        onDismiss={() => setError("")}
      />

      {selectedProfile && (
        <div className="history-summary">
          Showing <strong>{reviews.length}</strong> saved review(s) for{" "}
          <strong>{selectedProfile.role}</strong> (
          {selectedProfile.experienceLevel})
        </div>
      )}

      {loading ? (
        <div className="card empty-state">Loading saved feedback history…</div>
      ) : reviews.length === 0 ? (
        <div className="card empty-state">
          No saved answer reviews exist for this profile yet. Go to Practice
          Studio to answer a question and save AI feedback.
        </div>
      ) : (
        <div className="cards-stack">
          {reviews.map((review) => (
            <article key={review._id} className="card review-card">
              <div className="review-meta">
                <span className="rubric-badge">
                  {review.rubric === "coding"
                    ? "Coding Interview Rubric"
                    : "Conceptual Interview Rubric"}
                </span>
                <span className="date-label">
                  {new Date(review.createdAt).toLocaleString()}
                </span>
              </div>

              <div className="review-block">
                <h3>Question</h3>
                <p>{review.question}</p>
              </div>

              <div className="review-block">
                <h3>Candidate Answer</h3>
                <pre className="answer-block">{review.answer}</pre>
              </div>

              <div className="review-block">
                <h3>AI Feedback</h3>
                <pre className="plain-text-block">{review.feedback}</pre>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
