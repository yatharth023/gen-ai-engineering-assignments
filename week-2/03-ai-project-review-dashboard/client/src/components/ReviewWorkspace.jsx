import { useEffect, useState } from "react";
import { approveReview, generateDraftReview } from "../services/api.js";

function ReviewCard({ review, onApproved }) {
  const [editedFeedback, setEditedFeedback] = useState(
    review.draftFeedback || ""
  );
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setEditedFeedback(review.draftFeedback || "");
  }, [review._id, review.draftFeedback]);

  const isApproved = review.status === "approved";

  async function handleApprove() {
    setError("");
    if (!editedFeedback.trim()) {
      setError("Final feedback cannot be blank before approval.");
      return;
    }

    setApproving(true);
    try {
      await approveReview(review._id, editedFeedback.trim());
      if (onApproved) {
        await onApproved();
      }
    } catch (err) {
      setError(err.message || "Failed to approve review.");
    } finally {
      setApproving(false);
    }
  }

  return (
    <div className="review-card">
      <div className="review-card-header">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span
            className={`badge ${
              isApproved ? "badge-approved" : "badge-draft"
            }`}
          >
            {isApproved ? "Approved" : "AI Draft — Not Approved"}
          </span>
          <span className="muted-text">
            Created: {new Date(review.createdAt).toLocaleString()}
          </span>
        </div>
        {isApproved && review.updatedAt && (
          <span className="muted-text">
            Approved: {new Date(review.updatedAt).toLocaleString()}
          </span>
        )}
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div>
        <div className="form-label" style={{ marginBottom: 6 }}>
          {isApproved
            ? "Original AI Draft (Preserved)"
            : "AI Draft — Not Approved"}
        </div>
        <pre className="feedback-pre">{review.draftFeedback}</pre>
      </div>

      {isApproved ? (
        <div>
          <div className="form-label" style={{ marginBottom: 6 }}>
            Instructor-Approved Final Feedback
          </div>
          <pre
            className="feedback-pre"
            style={{
              backgroundColor: "#f0fdf4",
              borderColor: "#86efac",
            }}
          >
            {review.finalFeedback}
          </pre>
          <div style={{ marginTop: 10 }}>
            <button type="button" className="btn btn-success" disabled>
              Approved (Immutable)
            </button>
          </div>
        </div>
      ) : (
        <div className="form-stack">
          <div className="form-group">
            <label
              className="form-label"
              htmlFor={`final-feedback-${review._id}`}
            >
              Edit Final Feedback Before Approval
            </label>
            <textarea
              id={`final-feedback-${review._id}`}
              className="textarea"
              style={{ minHeight: 180 }}
              value={editedFeedback}
              onChange={(e) => setEditedFeedback(e.target.value)}
              disabled={approving}
              maxLength={30000}
            />
          </div>
          <div>
            <button
              type="button"
              className="btn btn-success"
              onClick={handleApprove}
              disabled={approving}
            >
              {approving ? "Approving..." : "Approve Final Feedback"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ReviewWorkspace({
  submission,
  reviews,
  loadingReviews,
  onRefreshAll,
}) {
  const [generating, setGenerating] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");

  useEffect(() => {
    setActionError("");
    setActionSuccess("");
  }, [submission?._id]);

  if (!submission) {
    return (
      <div className="card">
        <h2 className="card-title">Review Workspace</h2>
        <p className="muted-text">
          Select a submission from the left panel to inspect its rubric,
          generate an AI draft review, edit feedback, and approve it.
        </p>
      </div>
    );
  }

  const rubric = submission.rubricId;

  async function handleGenerateDraft() {
    setActionError("");
    setActionSuccess("");
    setGenerating(true);
    try {
      await generateDraftReview(submission._id);
      setActionSuccess(
        "AI draft review generated and saved with status 'draft'. Review and edit it below before approving."
      );
      if (onRefreshAll) {
        await onRefreshAll();
      }
    } catch (err) {
      setActionError(err.message || "Failed to generate AI draft.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="card">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <h2 className="card-title" style={{ marginBottom: 4 }}>
            {submission.projectName}
          </h2>
          <div className="muted-text">
            Rubric: <strong>{rubric?.title || "Unknown Rubric"}</strong> ·
            Submitted: {new Date(submission.createdAt).toLocaleString()}
          </div>
        </div>
        <span
          className={`badge ${
            submission.status === "reviewed"
              ? "badge-reviewed"
              : "badge-pending"
          }`}
        >
          Submission: {submission.status}
        </span>
      </div>

      <hr className="section-divider" />

      {rubric && (
        <div style={{ marginBottom: 16 }}>
          <h3 style={{ margin: "0 0 6px", fontSize: "0.98rem" }}>
            Authoritative Rubric & Instructions
          </h3>
          <p className="muted-text" style={{ margin: "0 0 8px" }}>
            {rubric.assignmentInstructions}
          </p>
          {Array.isArray(rubric.criteria) && rubric.criteria.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: "0.86rem" }}>
              {rubric.criteria.map((c, idx) => (
                <li key={idx} style={{ marginBottom: 4 }}>
                  <strong>{c.name}:</strong> {c.description}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div style={{ marginBottom: 16 }}>
        <h3 style={{ margin: "0 0 6px", fontSize: "0.98rem" }}>
          Submission Summary
        </h3>
        <pre className="feedback-pre">{submission.summary}</pre>
      </div>

      <div style={{ marginBottom: 16 }}>
        <h3 style={{ margin: "0 0 6px", fontSize: "0.98rem" }}>Code Excerpt</h3>
        {submission.codeExcerpt && submission.codeExcerpt.trim() ? (
          <pre className="code-block">{submission.codeExcerpt}</pre>
        ) : (
          <div className="alert alert-warning">
            No code excerpt was provided with this submission.
          </div>
        )}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 16,
        }}
      >
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleGenerateDraft}
          disabled={generating}
        >
          {generating ? "Generating AI Draft..." : "Generate AI Draft"}
        </button>
        {reviews.length > 0 && (
          <span className="muted-text">
            Generating a new draft adds a separate review record without
            overwriting existing drafts or approved reviews.
          </span>
        )}
      </div>

      {actionError && (
        <div className="alert alert-error" style={{ marginBottom: 14 }}>
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="alert alert-success" style={{ marginBottom: 14 }}>
          {actionSuccess}
        </div>
      )}

      <hr className="section-divider" />

      <h3 style={{ margin: "0 0 12px", fontSize: "1.02rem" }}>
        Review History ({reviews.length})
      </h3>

      {loadingReviews ? (
        <p className="muted-text">Loading review history...</p>
      ) : reviews.length === 0 ? (
        <p className="muted-text">
          No reviews generated yet. Click "Generate AI Draft" to create an
          unapproved draft for instructor review.
        </p>
      ) : (
        <div className="form-stack">
          {reviews.map((rev) => (
            <ReviewCard
              key={rev._id}
              review={rev}
              onApproved={onRefreshAll}
            />
          ))}
        </div>
      )}
    </div>
  );
}
