import { useState } from "react";
import { createRubric } from "../services/api.js";

const EMPTY_CRITERION = { name: "", description: "" };

export default function RubricForm({ onCreated }) {
  const [title, setTitle] = useState("");
  const [assignmentInstructions, setAssignmentInstructions] = useState("");
  const [criteria, setCriteria] = useState([{ ...EMPTY_CRITERION }]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function handleCriterionChange(index, field, value) {
    setCriteria((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  }

  function addCriterion() {
    setCriteria((prev) => [...prev, { ...EMPTY_CRITERION }]);
  }

  function removeCriterion(index) {
    if (criteria.length <= 1) return;
    setCriteria((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!title.trim()) {
      setError("Rubric title is required.");
      return;
    }
    if (!assignmentInstructions.trim()) {
      setError("Assignment instructions are required.");
      return;
    }

    const cleanedCriteria = criteria.map((c) => ({
      name: c.name.trim(),
      description: c.description.trim(),
    }));

    if (
      cleanedCriteria.length === 0 ||
      cleanedCriteria.some((c) => !c.name || !c.description)
    ) {
      setError("Every criterion must have both a name and a description.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createRubric({
        title: title.trim(),
        assignmentInstructions: assignmentInstructions.trim(),
        criteria: cleanedCriteria,
      });
      setTitle("");
      setAssignmentInstructions("");
      setCriteria([{ ...EMPTY_CRITERION }]);
      setSuccess(`Rubric "${created.title}" created successfully.`);
      if (onCreated) onCreated(created);
    } catch (err) {
      setError(err.message || "Failed to create rubric.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="card">
      <h2 className="card-title">Create Grading Rubric</h2>
      <form className="form-stack" onSubmit={handleSubmit}>
        {error && <div className="alert alert-error">{error}</div>}
        {success && <div className="alert alert-success">{success}</div>}

        <div className="form-group">
          <label className="form-label" htmlFor="rubric-title">
            Rubric Title *
          </label>
          <input
            id="rubric-title"
            className="input"
            type="text"
            placeholder="e.g., MERN Task Manager"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="rubric-instructions">
            Assignment Instructions *
          </label>
          <textarea
            id="rubric-instructions"
            className="textarea"
            placeholder="Describe what the project must implement..."
            value={assignmentInstructions}
            onChange={(e) => setAssignmentInstructions(e.target.value)}
            maxLength={5000}
          />
        </div>

        <div className="form-group">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span className="form-label">Evaluation Criteria *</span>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={addCriterion}
            >
              + Add Criterion
            </button>
          </div>

          <div className="form-stack">
            {criteria.map((criterion, index) => (
              <div key={index} className="criterion-row">
                <input
                  className="input"
                  type="text"
                  placeholder="Criterion name"
                  value={criterion.name}
                  onChange={(e) =>
                    handleCriterionChange(index, "name", e.target.value)
                  }
                  maxLength={150}
                />
                <input
                  className="input"
                  type="text"
                  placeholder="Criterion description"
                  value={criterion.description}
                  onChange={(e) =>
                    handleCriterionChange(index, "description", e.target.value)
                  }
                  maxLength={1000}
                />
                <button
                  type="button"
                  className="btn btn-danger-outline"
                  onClick={() => removeCriterion(index)}
                  disabled={criteria.length <= 1}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>

        <div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting}
          >
            {submitting ? "Creating Rubric..." : "Create Rubric"}
          </button>
        </div>
      </form>
    </div>
  );
}
