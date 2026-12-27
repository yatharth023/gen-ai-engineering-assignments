import { useCallback, useEffect, useState } from "react";
import {
  fetchRubrics,
  fetchSubmissionReviews,
  fetchSubmissions,
} from "../services/api.js";
import SubmissionList from "../components/SubmissionList.jsx";
import ReviewWorkspace from "../components/ReviewWorkspace.jsx";
import RubricForm from "../components/RubricForm.jsx";
import SubmissionForm from "../components/SubmissionForm.jsx";

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [rubrics, setRubrics] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("submissionId") || "";
  });
  const [reviews, setReviews] = useState([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(true);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [loadError, setLoadError] = useState("");

  const loadDashboardData = useCallback(async () => {
    setLoadError("");
    try {
      const [rubricsData, submissionsData] = await Promise.all([
        fetchRubrics(),
        fetchSubmissions(),
      ]);
      setRubrics(rubricsData);
      setSubmissions(submissionsData);

      setSelectedSubmissionId((currentId) => {
        if (
          currentId &&
          submissionsData.some((item) => item._id === currentId)
        ) {
          return currentId;
        }
        return submissionsData[0]?._id || "";
      });
    } catch (err) {
      setLoadError(err.message || "Failed to load dashboard data.");
    } finally {
      setLoadingSubmissions(false);
    }
  }, []);

  const loadReviewsForSelected = useCallback(async (submissionId) => {
    if (!submissionId) {
      setReviews([]);
      return;
    }
    setLoadingReviews(true);
    try {
      const data = await fetchSubmissionReviews(submissionId);
      setReviews(data);
    } catch {
      setReviews([]);
    } finally {
      setLoadingReviews(false);
    }
  }, []);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  useEffect(() => {
    if (selectedSubmissionId) {
      const url = new URL(window.location.href);
      url.searchParams.set("submissionId", selectedSubmissionId);
      window.history.replaceState({}, "", url);
      loadReviewsForSelected(selectedSubmissionId);
    } else {
      setReviews([]);
    }
  }, [selectedSubmissionId, loadReviewsForSelected]);

  async function handleRefreshAll() {
    await loadDashboardData();
    if (selectedSubmissionId) {
      await loadReviewsForSelected(selectedSubmissionId);
    }
  }

  const selectedSubmission =
    submissions.find((s) => s._id === selectedSubmissionId) || null;

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1 className="app-title">AI Project Submission Review Dashboard</h1>
          <p className="app-subtitle">
            Instructor-in-the-loop grading assistant · AI drafts require
            explicit approval
          </p>
        </div>

        <nav className="nav-tabs" aria-label="Dashboard navigation">
          <button
            type="button"
            className={`tab-btn ${activeTab === "dashboard" ? "active" : ""}`}
            onClick={() => setActiveTab("dashboard")}
          >
            Review Dashboard
          </button>
          <button
            type="button"
            className={`tab-btn ${
              activeTab === "create-submission" ? "active" : ""
            }`}
            onClick={() => setActiveTab("create-submission")}
          >
            + New Submission
          </button>
          <button
            type="button"
            className={`tab-btn ${
              activeTab === "create-rubric" ? "active" : ""
            }`}
            onClick={() => setActiveTab("create-rubric")}
          >
            + New Rubric
          </button>
        </nav>
      </header>

      {loadError && (
        <div className="alert alert-error" style={{ marginBottom: 16 }}>
          {loadError}
        </div>
      )}

      {activeTab === "dashboard" && (
        <div className="dashboard-grid">
          <SubmissionList
            submissions={submissions}
            selectedId={selectedSubmissionId}
            onSelect={setSelectedSubmissionId}
            loading={loadingSubmissions}
          />
          <ReviewWorkspace
            submission={selectedSubmission}
            reviews={reviews}
            loadingReviews={loadingReviews}
            onRefreshAll={handleRefreshAll}
          />
        </div>
      )}

      {activeTab === "create-submission" && (
        <SubmissionForm
          rubrics={rubrics}
          onCreated={async (created) => {
            await loadDashboardData();
            setSelectedSubmissionId(created._id);
            setActiveTab("dashboard");
          }}
        />
      )}

      {activeTab === "create-rubric" && (
        <RubricForm
          onCreated={async () => {
            await loadDashboardData();
          }}
        />
      )}
    </div>
  );
}
