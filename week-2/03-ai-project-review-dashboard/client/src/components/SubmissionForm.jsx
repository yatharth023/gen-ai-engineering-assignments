import { useEffect, useState } from "react";
import { createSubmission } from "../services/api.js";

export default function SubmissionForm({ rubrics, onCreated }) {
  const [rubricId, setRubricId] = useState("");
  const [projectName, setProjectName] = useState("");
  const [summary, setSummary] = useState("");
  const [codeExcerpt, setCodeExcerpt] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (!rubricId && rubrics.length > 0) {
      setRubricId(rubrics[0]._id);
    }
  }, [rubrics, rubricId]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!rubricId) {
      setError("Please select a rubric.");
      return;
    }
    if (!projectName.trim()) {
      setError("Project name is required.");
      return;
    }
    if (!summary.trim()) {
      setError("Project summary is required.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createSubmission({
        rubricId,
        projectName: projectName.trim(),
        summary: summary.trim(),
        codeExcerpt,
      });
      setProjectName("");
      setSummary("");
      setCodeExcerpt("");
      setSuccess(`Submission "${created.projectName}" created successfully.`);
      if (onCreated) onCreated(created);
    } catch (err) {
      setError(err.message || "Failed to create submission.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="card">
      <h2 className="card-title">Create Synthetic Project Submission</h2>
      <form className="form-stack" onSubmit={handleSubmit}>
        {error && <div className="alert alert-error">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        <div className="form-group">
          <label className="form-label" htmlFor="submission-rubric">
            Rubric *
          </label>
          <select
            id="submission-rubric"
            className="select"
            value={rubricId}
            onChange={(e) => setRubricId(e.target.value)}
            disabled={rubrics.length === 0}
          >
            {rubrics.length === 0 ? (
              <option value="">No rubrics available — create one first</option>
            ) : (
              rubrics.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.title}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="submission-project-name">
            Project Name *
          </label>
          <input
            id="submission-project-name"
            className="input"
            type="text"
            placeholder="e.g., TaskFlow Manager"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            maxLength={200}
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="submission-summary">
            Project Summary *
          </label>
          <textarea
            id="submission-summary"
            className="textarea"
            placeholder="Describe implemented features, API routes, database models, and validation..."
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            maxLength={10000}
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="submission-code">
            Code Excerpt (Optional)
          </label>
          <textarea
            id="submission-code"
            className="textarea"
            style={{ fontFamily: "ui-monospace, monospace", minHeight: 120 }}
            placeholder="Paste relevant backend/frontend code snippets (optional)..."
            value={codeExcerpt}
            onChange={(e) => setCodeExcerpt(e.target.value)}
            maxLength={20000}
          />
        </div>

        <div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting || rubrics.length === 0}
          >
            {submitting ? "Creating Submission..." : "Create Submission"}
          </button>
        </div>
      </form>
    </div>
  );
}
