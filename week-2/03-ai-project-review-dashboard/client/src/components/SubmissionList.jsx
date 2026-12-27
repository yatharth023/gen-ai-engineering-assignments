export default function SubmissionList({
  submissions,
  selectedId,
  onSelect,
  loading,
}) {
  if (loading) {
    return (
      <div className="card">
        <h2 className="card-title">Submissions</h2>
        <p className="muted-text">Loading submissions...</p>
      </div>
    );
  }

  return (
    <div className="card">
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 12,
        }}
      >
        <h2 className="card-title" style={{ margin: 0 }}>
          Submissions ({submissions.length})
        </h2>
      </div>

      {submissions.length === 0 ? (
        <p className="muted-text">
          No submissions yet. Create a submission or run the seed script.
        </p>
      ) : (
        <div className="submission-list">
          {submissions.map((sub) => {
            const isSelected = sub._id === selectedId;
            const rubricTitle = sub.rubricId?.title || "Unknown Rubric";
            const createdDate = sub.createdAt
              ? new Date(sub.createdAt).toLocaleDateString()
              : "";

            return (
              <button
                key={sub._id}
                type="button"
                className={`submission-item ${isSelected ? "selected" : ""}`}
                onClick={() => onSelect(sub._id)}
              >
                <div className="submission-item-header">
                  <span className="submission-name">{sub.projectName}</span>
                  <span
                    className={`badge ${
                      sub.status === "reviewed"
                        ? "badge-reviewed"
                        : "badge-pending"
                    }`}
                  >
                    {sub.status}
                  </span>
                </div>
                <div className="submission-meta">
                  <span>Rubric: {rubricTitle}</span>
                  <span>
                    Submitted: {createdDate} · Reviews: {sub.reviewCount || 0}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
