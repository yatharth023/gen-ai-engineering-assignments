import React, { useState, useEffect, useMemo } from "react";
import { interviewApi } from "../services/api.js";
import StatusBanner from "../components/StatusBanner.jsx";

function parseNumberedQuestions(questionsText) {
  if (!questionsText) return [];
  const lines = questionsText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const grouped = [];
  for (const line of lines) {
    if (/^\d+[.)]\s+/.test(line)) {
      grouped.push(line.replace(/^\d+[.)]\s+/, "").trim());
    } else if (grouped.length > 0) {
      grouped[grouped.length - 1] = `${grouped[grouped.length - 1]} ${line}`;
    }
  }

  return grouped;
}

export default function PracticePage({
  profiles,
  selectedProfileId,
  onSelectProfile,
  onViewHistory,
}) {
  const [questionCount, setQuestionCount] = useState(5);
  const [practiceSets, setPracticeSets] = useState([]);
  const [savedReviews, setSavedReviews] = useState([]);
  const [loadingSaved, setLoadingSaved] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState("");
  const [generateSuccess, setGenerateSuccess] = useState("");

  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [rubric, setRubric] = useState("conceptual");
  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState("");
  const [latestReview, setLatestReview] = useState(null);

  const selectedProfile = useMemo(
    () => profiles.find((p) => p._id === selectedProfileId) || null,
    [profiles, selectedProfileId]
  );

  const activePracticeSet = practiceSets[0] || null;
  const parsedQuestions = useMemo(
    () => parseNumberedQuestions(activePracticeSet?.questionsText || ""),
    [activePracticeSet]
  );

  async function loadProfileWorkspaceData(profileId) {
    if (!profileId) {
      setPracticeSets([]);
      setSavedReviews([]);
      return;
    }

    setLoadingSaved(true);
    try {
      const [sets, reviews] = await Promise.all([
        interviewApi.getProfilePracticeSets(profileId),
        interviewApi.getProfileReviews(profileId),
      ]);
      setPracticeSets(sets);
      setSavedReviews(reviews);
    } catch (err) {
      setGenerateError(err.message || "Failed to load saved practice data.");
    } finally {
      setLoadingSaved(false);
    }
  }

  useEffect(() => {
    setGenerateError("");
    setGenerateSuccess("");
    setEvalError("");
    setLatestReview(null);
    loadProfileWorkspaceData(selectedProfileId);
  }, [selectedProfileId]);

  async function handleGenerateSubmit(event) {
    event.preventDefault();
    if (generating) return;

    setGenerateError("");
    setGenerateSuccess("");

    if (!selectedProfileId) {
      setGenerateError("Please select an interview profile first.");
      return;
    }

    const numericCount = Number(questionCount);
    if (
      !Number.isInteger(numericCount) ||
      numericCount < 1 ||
      numericCount > 10
    ) {
      setGenerateError("Question count must be an integer between 1 and 10.");
      return;
    }

    setGenerating(true);
    try {
      const createdSet = await interviewApi.generatePracticeQuestions({
        profileId: selectedProfileId,
        questionCount: numericCount,
      });

      await loadProfileWorkspaceData(selectedProfileId);
      const firstQuestions = parseNumberedQuestions(createdSet.questionsText);
      if (firstQuestions.length > 0 && !question.trim()) {
        setQuestion(firstQuestions[0]);
      }
      setGenerateSuccess(
        `Generated and saved ${numericCount} interview question(s) to MongoDB.`
      );
    } catch (err) {
      setGenerateError(
        err.message || "Failed to generate interview questions."
      );
    } finally {
      setGenerating(false);
    }
  }

  async function handleEvaluateSubmit(event) {
    event.preventDefault();
    if (evaluating) return;

    setEvalError("");

    if (!selectedProfileId) {
      setEvalError("Please select an interview profile first.");
      return;
    }

    const trimmedQuestion = question.trim();
    const trimmedAnswer = answer.trim();

    if (!trimmedQuestion) {
      setEvalError("Please select or enter an interview question.");
      return;
    }

    if (!trimmedAnswer) {
      setEvalError("Please enter your answer before submitting for review.");
      return;
    }

    setEvaluating(true);
    try {
      const savedReview = await interviewApi.evaluateAnswer({
        profileId: selectedProfileId,
        question: trimmedQuestion,
        answer: trimmedAnswer,
        rubric,
      });

      setLatestReview(savedReview);
      setAnswer("");
      await loadProfileWorkspaceData(selectedProfileId);
    } catch (err) {
      setEvalError(err.message || "Failed to evaluate your answer.");
    } finally {
      setEvaluating(false);
    }
  }

  return (
    <section className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">PRACTICE STUDIO</p>
          <h1>Generate Questions &amp; Evaluate Answers</h1>
          <p className="subtitle">
            Generate personalized interview questions from your saved MongoDB
            profile, answer any question, and receive AI feedback persisted to
            your review history.
          </p>
        </div>
      </header>

      <div className="card profile-selector-bar">
        <div className="field inline-field">
          <label htmlFor="practice-profile-select">Active Profile</label>
          <select
            id="practice-profile-select"
            value={selectedProfileId}
            onChange={(e) => onSelectProfile(e.target.value)}
            disabled={profiles.length === 0 || generating || evaluating}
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

        {selectedProfile && (
          <div className="active-profile-meta">
            <span
              className={`level-badge level-${selectedProfile.experienceLevel.toLowerCase()}`}
            >
              {selectedProfile.experienceLevel}
            </span>
            <span className="meta-topics">
              Topics: {selectedProfile.topics.join(", ")}
            </span>
          </div>
        )}
      </div>

      <div className="two-col-grid">
        <div className="card">
          <h2>1. Generate Practice Questions</h2>
          <StatusBanner
            type="error"
            message={generateError}
            onDismiss={() => setGenerateError("")}
          />
          <StatusBanner
            type="success"
            message={generateSuccess}
            onDismiss={() => setGenerateSuccess("")}
          />

          <form onSubmit={handleGenerateSubmit} className="inline-form">
            <div className="field">
              <label htmlFor="question-count">Question Count (1–10)</label>
              <input
                id="question-count"
                type="number"
                min={1}
                max={10}
                value={questionCount}
                onChange={(e) => setQuestionCount(e.target.value)}
                disabled={generating || !selectedProfileId}
              />
            </div>
            <button
              type="submit"
              className="btn-primary"
              disabled={generating || !selectedProfileId}
            >
              {generating ? "Generating…" : "Generate Questions"}
            </button>
          </form>

          {loadingSaved ? (
            <p className="muted-note">Loading saved practice sets…</p>
          ) : activePracticeSet ? (
            <div className="practice-output">
              <div className="section-heading">
                <h3>Latest Question Set</h3>
                <span className="date-label">
                  Saved{" "}
                  {new Date(activePracticeSet.createdAt).toLocaleString()}
                </span>
              </div>

              {parsedQuestions.length > 0 ? (
                <ol className="question-list">
                  {parsedQuestions.map((qText, idx) => (
                    <li key={`${idx}-${qText.slice(0, 20)}`}>
                      <div className="question-item-row">
                        <span>{qText}</span>
                        <button
                          type="button"
                          className="btn-secondary btn-small"
                          onClick={() => {
                            setQuestion(qText);
                            setEvalError("");
                          }}
                        >
                          Answer this
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <pre className="plain-text-block">
                  {activePracticeSet.questionsText}
                </pre>
              )}

              {practiceSets.length > 1 && (
                <details className="previous-sets">
                  <summary>
                    Previous Question Sets ({practiceSets.length - 1})
                  </summary>
                  <div className="previous-sets-list">
                    {practiceSets.slice(1).map((setItem) => (
                      <div key={setItem._id} className="previous-set-item">
                        <span className="date-label">
                          {new Date(setItem.createdAt).toLocaleString()}
                        </span>
                        <pre className="plain-text-block">
                          {setItem.questionsText}
                        </pre>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>
          ) : (
            <div className="empty-state">
              No practice questions generated for this profile yet. Choose a
              question count and click Generate Questions.
            </div>
          )}
        </div>

        <div className="card">
          <h2>2. Submit Answer for AI Evaluation</h2>
          <StatusBanner
            type="error"
            message={evalError}
            onDismiss={() => setEvalError("")}
          />

          <form onSubmit={handleEvaluateSubmit} noValidate>
            <div className="field">
              <label htmlFor="review-rubric">Evaluation Rubric</label>
              <select
                id="review-rubric"
                value={rubric}
                onChange={(e) => setRubric(e.target.value)}
                disabled={evaluating}
              >
                <option value="conceptual">
                  Conceptual Interview (Understanding, Accuracy, Clarity,
                  Reasoning)
                </option>
                <option value="coding">
                  Coding Interview (Correctness, Edge Cases, Complexity, Code
                  Quality)
                </option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="practice-question">Interview Question</label>
              <textarea
                id="practice-question"
                rows={3}
                placeholder="Click 'Answer this' on a generated question or type your own interview question…"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                disabled={evaluating || !selectedProfileId}
              />
            </div>

            <div className="field">
              <label htmlFor="practice-answer">Your Answer</label>
              <textarea
                id="practice-answer"
                rows={6}
                placeholder="Write a clear technical explanation or solution…"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                disabled={evaluating || !selectedProfileId}
              />
            </div>

            <button
              type="submit"
              className="btn-primary"
              disabled={evaluating || !selectedProfileId}
            >
              {evaluating ? "Evaluating Answer…" : "Submit for AI Review"}
            </button>
          </form>

          {latestReview && (
            <div className="feedback-box" aria-live="polite">
              <div className="section-heading">
                <h3>AI Evaluation Feedback</h3>
                <span className="rubric-badge">
                  {latestReview.rubric === "coding"
                    ? "Coding Rubric"
                    : "Conceptual Rubric"}
                </span>
              </div>
              <pre className="plain-text-block">{latestReview.feedback}</pre>
            </div>
          )}
        </div>
      </div>

      <div className="card recent-reviews-card">
        <div className="section-heading">
          <h2>Recent Saved Reviews for This Profile ({savedReviews.length})</h2>
          {selectedProfileId && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onViewHistory(selectedProfileId)}
            >
              Open Full Feedback History
            </button>
          )}
        </div>

        {savedReviews.length === 0 ? (
          <p className="muted-note">
            No answers reviewed for this profile yet.
          </p>
        ) : (
          <div className="reviews-preview-list">
            {savedReviews.slice(0, 3).map((review) => (
              <article key={review._id} className="review-item">
                <div className="review-meta">
                  <span className="rubric-badge">
                    {review.rubric === "coding"
                      ? "Coding Rubric"
                      : "Conceptual Rubric"}
                  </span>
                  <span className="date-label">
                    {new Date(review.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="review-question">
                  <strong>Question:</strong> {review.question}
                </p>
                <p className="review-answer">
                  <strong>Your Answer:</strong> {review.answer}
                </p>
                <pre className="plain-text-block">{review.feedback}</pre>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
