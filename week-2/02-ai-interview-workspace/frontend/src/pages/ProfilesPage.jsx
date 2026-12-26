import React, { useState } from "react";
import { interviewApi } from "../services/api.js";
import ProfileCard from "../components/ProfileCard.jsx";
import StatusBanner from "../components/StatusBanner.jsx";

const LEVELS = ["Beginner", "Intermediate", "Advanced"];

export default function ProfilesPage({
  profiles,
  selectedProfileId,
  loadingProfiles,
  onProfilesUpdated,
  onOpenPractice,
  onOpenHistory,
}) {
  const [role, setRole] = useState("");
  const [experienceLevel, setExperienceLevel] = useState("Intermediate");
  const [topicDraft, setTopicDraft] = useState("");
  const [topics, setTopics] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function addTopicsFromText(rawText) {
    const parts = rawText
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    if (parts.length === 0) {
      return topics;
    }

    const next = [...topics];
    const existingLower = new Set(next.map((t) => t.toLowerCase()));
    for (const part of parts) {
      if (!existingLower.has(part.toLowerCase())) {
        existingLower.add(part.toLowerCase());
        next.push(part);
      }
    }
    return next;
  }

  function handleAddTopicClick() {
    const next = addTopicsFromText(topicDraft);
    setTopics(next);
    setTopicDraft("");
    setError("");
  }

  function handleTopicKeyDown(event) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      handleAddTopicClick();
    }
  }

  function handleRemoveTopic(topicToRemove) {
    setTopics((prev) => prev.filter((item) => item !== topicToRemove));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    setError("");
    setSuccess("");

    const trimmedRole = role.trim();
    const combinedTopics = addTopicsFromText(topicDraft);

    if (!trimmedRole) {
      setError("Please enter a target role (for example, Frontend Developer).");
      return;
    }

    if (combinedTopics.length === 0) {
      setError("Please add at least one interview topic.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await interviewApi.createProfile({
        role: trimmedRole,
        experienceLevel,
        topics: combinedTopics,
      });

      setRole("");
      setExperienceLevel("Intermediate");
      setTopicDraft("");
      setTopics([]);
      setSuccess(
        `Created "${created.role}" (${created.experienceLevel}) profile.`
      );
      await onProfilesUpdated(created._id);
    } catch (err) {
      setError(err.message || "Failed to create interview profile.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">PROFILE MANAGEMENT</p>
          <h1>Interview Preparation Profiles</h1>
          <p className="subtitle">
            Create role-specific profiles with experience calibration and core
            topics. Saved profiles are persisted in MongoDB and used as AI
            context.
          </p>
        </div>
      </header>

      <div className="two-col-grid">
        <form className="card form-card" onSubmit={handleSubmit} noValidate>
          <h2>Create New Profile</h2>

          <StatusBanner
            type="error"
            message={error}
            onDismiss={() => setError("")}
          />
          <StatusBanner
            type="success"
            message={success}
            onDismiss={() => setSuccess("")}
          />

          <div className="field">
            <label htmlFor="profile-role">Target Role</label>
            <input
              id="profile-role"
              type="text"
              placeholder="e.g., Frontend Developer, Backend Engineer"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              disabled={submitting}
              maxLength={120}
            />
          </div>

          <div className="field">
            <label htmlFor="profile-level">Experience Level</label>
            <select
              id="profile-level"
              value={experienceLevel}
              onChange={(e) => setExperienceLevel(e.target.value)}
              disabled={submitting}
            >
              {LEVELS.map((level) => (
                <option key={level} value={level}>
                  {level}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="profile-topics">
              Topics{" "}
              <span className="hint">
                (type comma-separated topics or press Enter to add)
              </span>
            </label>
            <div className="topic-input-row">
              <input
                id="profile-topics"
                type="text"
                placeholder="e.g., JavaScript, React, Browser APIs"
                value={topicDraft}
                onChange={(e) => setTopicDraft(e.target.value)}
                onKeyDown={handleTopicKeyDown}
                disabled={submitting}
              />
              <button
                type="button"
                className="btn-secondary"
                onClick={handleAddTopicClick}
                disabled={submitting || !topicDraft.trim()}
              >
                Add
              </button>
            </div>

            {topics.length > 0 && (
              <div className="topic-chips editable-chips">
                {topics.map((topic) => (
                  <span key={topic} className="chip">
                    {topic}
                    <button
                      type="button"
                      className="chip-remove"
                      onClick={() => handleRemoveTopic(topic)}
                      aria-label={`Remove ${topic}`}
                      disabled={submitting}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <button type="submit" className="btn-primary" disabled={submitting}>
            {submitting ? "Saving Profile…" : "Save Interview Profile"}
          </button>
        </form>

        <div className="profiles-list-section">
          <div className="section-heading">
            <h2>Saved Profiles ({profiles.length})</h2>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onProfilesUpdated()}
              disabled={loadingProfiles}
            >
              {loadingProfiles ? "Refreshing…" : "Refresh"}
            </button>
          </div>

          {loadingProfiles && profiles.length === 0 ? (
            <div className="card empty-state">Loading saved profiles…</div>
          ) : profiles.length === 0 ? (
            <div className="card empty-state">
              No interview profiles yet. Create your first profile on the left.
            </div>
          ) : (
            <div className="cards-stack">
              {profiles.map((profile) => (
                <ProfileCard
                  key={profile._id}
                  profile={profile}
                  isSelected={profile._id === selectedProfileId}
                  onPractice={onOpenPractice}
                  onViewHistory={onOpenHistory}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
