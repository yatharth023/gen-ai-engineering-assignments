import React, { useState } from "react";
import { api } from "../services/api.js";

const MAX_PLAN_LENGTH = 50000;

function formatAiError(err, action) {
  const status = err?.status;
  const message = err?.message || "Unexpected error";

  if (status === 409) {
    if (err?.data?.code === "DUPLICATE_CONFIRMATION") {
      return "This preview was already confirmed and saved. Generate a fresh preview if you want to save another copy.";
    }
    return "This study goal changed after the preview was generated. Nothing was saved — please generate a fresh preview before confirming.";
  }
  if (status === 404) {
    return `Study goal not found (HTTP 404): ${message}`;
  }
  if (status === 400) {
    return `Invalid request (HTTP 400): ${message}`;
  }
  if (status === 502) {
    return `AI service error (HTTP 502): ${message}. No study plan was saved. Please try again.`;
  }
  if (status === 500) {
    return `Server error (HTTP 500): Could not ${action}. Please check the backend/database and retry.`;
  }
  return message;
}

export default function Plans({ goals, plans, run, refreshData }) {
  // AI Preview & Confirm state
  const [aiGoalId, setAiGoalId] = useState("");
  const [preview, setPreview] = useState(null);
  const [draftPlan, setDraftPlan] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSaving, setAiSaving] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiSuccess, setAiSuccess] = useState("");
  const [isStale, setIsStale] = useState(false);

  // Existing manual plan state
  const [goalId, setGoal] = useState(""),
    [title, setTitle] = useState(""),
    [notes, setNotes] = useState(""),
    [tasks, setTasks] = useState(""),
    [editing, setEditing] = useState(null);

  const selectedAiGoal = goals.find((g) => g._id === aiGoalId) || null;
  const aiBusy = aiLoading || aiSaving;
  const draftLength = draftPlan.length;
  const draftInvalid = !draftPlan.trim() || draftLength > MAX_PLAN_LENGTH;

  function clearPreviewState() {
    setPreview(null);
    setDraftPlan("");
    setIsStale(false);
  }

  function handleSelectAiGoal(nextGoalId) {
    if (aiBusy) return;
    setAiGoalId(nextGoalId);
    clearPreviewState();
    setAiError("");
    setAiSuccess("");
  }

  async function requestPreview() {
    if (!aiGoalId || aiBusy) return;

    // Always reset the existing preview when generating or regenerating.
    clearPreviewState();
    setAiError("");
    setAiSuccess("");
    setAiLoading(true);

    try {
      const data = await api("/plans/preview", "POST", { goalId: aiGoalId });
      setPreview(data);
      setDraftPlan(data.generatedPlan);
    } catch (err) {
      setAiError(formatAiError(err, "generate preview"));
    } finally {
      setAiLoading(false);
    }
  }

  async function confirmAndSave() {
    if (!preview || draftInvalid || aiBusy) return;

    setAiError("");
    setAiSuccess("");
    setAiSaving(true);

    try {
      const saved = await api("/plans/confirm", "POST", {
        goalId: preview.goalId,
        previewId: preview.previewId,
        goalVersion: preview.goalVersion,
        generatedPlan: draftPlan,
      });

      clearPreviewState();
      setAiSuccess(
        `Saved "${saved.title}" (source: ${saved.source}) to your study plans.`
      );
      if (refreshData) {
        await refreshData();
      }
    } catch (err) {
      if (err?.status === 409) {
        setIsStale(true);
      }
      setAiError(formatAiError(err, "save study plan"));
    } finally {
      setAiSaving(false);
    }
  }

  function resetManual() {
    setEditing(null);
    setTitle("");
    setNotes("");
    setTasks("");
  }

  async function submitManual(e) {
    e.preventDefault();
    const lines = tasks
      .split("\n")
      .map((t) => t.trim())
      .filter(Boolean);
    const prior = plans.find((p) => p._id === editing);
    const body = {
      title,
      generatedPlan: notes,
      tasks: lines.map((lineTitle) => {
        const old = prior?.tasks.find((t) => t.title === lineTitle);
        return old || { title: lineTitle };
      }),
    };
    if (!editing) body.goalId = goalId;
    if (
      await run(
        editing ? "/plans/" + editing : "/plans",
        editing ? "PATCH" : "POST",
        body
      )
    )
      resetManual();
  }

  return (
    <>
      <h1>Study plans</h1>

      <section className="panel" aria-labelledby="ai-planner-heading">
        <h2 id="ai-planner-heading">Personalized AI Study Plan Generator</h2>
        <p>
          Previewing and regenerating never save to the database. Review or edit
          the generated schedule, then explicitly confirm to save it.
        </p>

        <label>
          Select study goal
          <select
            value={aiGoalId}
            disabled={aiBusy}
            onChange={(e) => handleSelectAiGoal(e.target.value)}
          >
            <option value="">Select a saved goal</option>
            {goals.map((g) => (
              <option key={g._id} value={g._id}>
                {g.subject} — {g.proficiency} · {g.hoursPerDay} h/day · Due{" "}
                {g.deadline?.slice(0, 10)}
              </option>
            ))}
          </select>
        </label>

        {selectedAiGoal && (
          <div className="goal-summary">
            <span>
              <strong>Topics:</strong> {selectedAiGoal.topics.join(", ")}
            </span>
            <span>
              <strong>Deadline (UTC):</strong>{" "}
              {selectedAiGoal.deadline?.slice(0, 10)}
            </span>
            <span>
              <strong>Daily Hours:</strong> {selectedAiGoal.hoursPerDay} h/day
            </span>
            <span>
              <strong>Level:</strong> {selectedAiGoal.proficiency}
            </span>
          </div>
        )}

        <div className="actions">
          <button
            type="button"
            disabled={!aiGoalId || aiBusy}
            onClick={requestPreview}
          >
            {aiLoading
              ? "Generating preview…"
              : preview
                ? "Regenerate Plan"
                : "Preview Plan"}
          </button>
        </div>

        {aiLoading && (
          <p role="status" className="status-banner">
            Generating a personalized day-wise study plan with Gemini… Nothing
            is being saved yet.
          </p>
        )}

        {aiError && (
          <div role="alert" className={isStale ? "warning" : "error"}>
            <p>{aiError}</p>
            {isStale && (
              <button
                type="button"
                className="secondary"
                disabled={!aiGoalId || aiBusy}
                onClick={requestPreview}
              >
                Generate Fresh Preview
              </button>
            )}
          </div>
        )}

        {aiSuccess && (
          <div role="status" className="success">
            {aiSuccess}
          </div>
        )}

        {preview && !aiLoading && (
          <div className="preview-box">
            <div className="preview-meta">
              <span className="tag">Preview Only (Not Saved)</span>
              <span className="tag">{preview.days} inclusive UTC days</span>
              <span className="tag">
                {preview.availableHours} total available hrs
              </span>
              <small className="version-meta">
                Goal version: {preview.goalVersion}
              </small>
            </div>

            <div className="preview-rendered">
              <h3>Generated Day-Wise Plan</h3>
              <pre className="notes">{preview.generatedPlan}</pre>
            </div>

            <label>
              Review or edit plan before saving
              <textarea
                className="plan-editor"
                value={draftPlan}
                disabled={aiBusy}
                onChange={(e) => {
                  setDraftPlan(e.target.value);
                  setAiError("");
                }}
              />
            </label>
            <div className="char-meta">
              <small
                className={draftInvalid ? "char-error" : "char-count"}
              >
                {draftLength.toLocaleString()} /{" "}
                {MAX_PLAN_LENGTH.toLocaleString()} characters
                {!draftPlan.trim() && " — Plan text cannot be blank."}
                {draftLength > MAX_PLAN_LENGTH &&
                  " — Exceeds maximum 50,000-character limit."}
              </small>
            </div>

            <div className="actions">
              <button
                type="button"
                disabled={aiBusy || draftInvalid || isStale}
                onClick={confirmAndSave}
              >
                {aiSaving ? "Saving…" : "Confirm and Save Plan"}
              </button>
              <button
                type="button"
                className="secondary"
                disabled={aiBusy}
                onClick={requestPreview}
              >
                Regenerate Plan
              </button>
              <button
                type="button"
                className="secondary"
                disabled={aiBusy}
                onClick={() => {
                  clearPreviewState();
                  setAiError("");
                }}
              >
                Discard Preview
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="panel">
        <h2>{editing ? "Edit plan" : "Create a manual plan"}</h2>
        <form onSubmit={submitManual}>
          <label>
            Study goal
            <select
              required
              disabled={!!editing}
              value={goalId}
              onChange={(e) => setGoal(e.target.value)}
            >
              <option value="">Select a goal</option>
              {goals.map((g) => (
                <option key={g._id} value={g._id}>
                  {g.subject}
                </option>
              ))}
            </select>
          </label>
          <label>
            Plan title
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label>
            Study notes
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          <label>
            Tasks (one per line)
            <textarea
              value={tasks}
              onChange={(e) => setTasks(e.target.value)}
            />
          </label>
          <div className="actions">
            <button>{editing ? "Save changes" : "Save plan"}</button>
            {editing && (
              <button
                type="button"
                className="secondary"
                onClick={resetManual}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <h2>Saved plans</h2>
      <div className="cards">
        {plans.map((p) => {
          const total = p.tasks.length,
            done = p.tasks.filter((t) => t.completed).length;
          return (
            <article key={p._id}>
              <div className="badge-row">
                <span className="tag">{p.goalId?.subject || "Study plan"}</span>
                <span className={p.source === "ai" ? "tag badge-ai" : "tag badge-manual"}>
                  {p.source === "ai" ? "AI" : "Manual"}
                </span>
              </div>
              <h2>{p.title}</h2>
              <p className="notes">{p.generatedPlan}</p>
              <progress max={total || 1} value={done} />
              <small>
                {done} / {total} tasks completed
              </small>
              {p.tasks.map((t) => (
                <label className="task" key={t._id}>
                  <input
                    type="checkbox"
                    checked={t.completed}
                    onChange={() =>
                      run("/plans/" + p._id, "PATCH", {
                        tasks: p.tasks.map((x) =>
                          x._id === t._id
                            ? { ...x, completed: !x.completed }
                            : x
                        ),
                      })
                    }
                  />
                  <span>{t.title}</span>
                </label>
              ))}
              <div className="actions">
                <button
                  className="secondary"
                  onClick={() => {
                    setEditing(p._id);
                    setGoal(p.goalId?._id || "");
                    setTitle(p.title);
                    setNotes(p.generatedPlan);
                    setTasks(p.tasks.map((t) => t.title).join("\n"));
                  }}
                >
                  Edit
                </button>
                <button
                  className="danger"
                  onClick={() => {
                    if (confirm("Delete this plan?"))
                      run("/plans/" + p._id, "DELETE");
                  }}
                >
                  Delete
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {!plans.length && <p>No saved plans yet.</p>}
    </>
  );
}
