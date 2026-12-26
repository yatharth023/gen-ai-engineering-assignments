import React from "react";

export default function ProfileCard({
  profile,
  isSelected,
  onPractice,
  onViewHistory,
}) {
  const levelClass = `level-badge level-${profile.experienceLevel.toLowerCase()}`;

  return (
    <article className={`card profile-card ${isSelected ? "selected" : ""}`}>
      <div className="profile-card-header">
        <div>
          <h3>{profile.role}</h3>
          <span className={levelClass}>{profile.experienceLevel}</span>
        </div>
        <span className="date-label">
          Created {new Date(profile.createdAt).toLocaleDateString()}
        </span>
      </div>

      <div className="topic-chips" aria-label="Profile topics">
        {profile.topics.map((topic) => (
          <span key={topic} className="chip">
            {topic}
          </span>
        ))}
      </div>

      <div className="card-actions">
        <button
          type="button"
          className="btn-primary"
          onClick={() => onPractice(profile._id)}
        >
          Practice Questions
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => onViewHistory(profile._id)}
        >
          Feedback History
        </button>
      </div>
    </article>
  );
}
