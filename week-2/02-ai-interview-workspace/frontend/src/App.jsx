import React, { useState, useEffect, useCallback } from "react";
import { interviewApi } from "./services/api.js";
import Navbar from "./components/Navbar.jsx";
import StatusBanner from "./components/StatusBanner.jsx";
import ProfilesPage from "./pages/ProfilesPage.jsx";
import PracticePage from "./pages/PracticePage.jsx";
import ReviewHistoryPage from "./pages/ReviewHistoryPage.jsx";

const VALID_PAGES = new Set(["profiles", "practice", "history"]);

function readUrlState() {
  const params = new URLSearchParams(window.location.search);
  const pageParam = params.get("page");
  const profileParam = params.get("profileId") || "";
  return {
    page: VALID_PAGES.has(pageParam) ? pageParam : "profiles",
    profileId: profileParam,
  };
}

function writeUrlState(page, profileId) {
  const params = new URLSearchParams();
  params.set("page", page);
  if (profileId) {
    params.set("profileId", profileId);
  }
  const nextUrl = `${window.location.pathname}?${params.toString()}`;
  window.history.replaceState(null, "", nextUrl);
}

export default function App() {
  const initialState = readUrlState();
  const [activePage, setActivePage] = useState(initialState.page);
  const [profiles, setProfiles] = useState([]);
  const [selectedProfileId, setSelectedProfileId] = useState(
    initialState.profileId
  );
  const [loadingProfiles, setLoadingProfiles] = useState(true);
  const [loadError, setLoadError] = useState("");

  const loadProfiles = useCallback(async (preferredProfileId = "") => {
    setLoadingProfiles(true);
    setLoadError("");
    try {
      const list = await interviewApi.getProfiles();
      setProfiles(list);

      setSelectedProfileId((current) => {
        const candidate = preferredProfileId || current;
        if (candidate && list.some((item) => item._id === candidate)) {
          return candidate;
        }
        return list[0]?._id || "";
      });
    } catch (err) {
      setLoadError(err.message || "Failed to load profiles from backend.");
    } finally {
      setLoadingProfiles(false);
    }
  }, []);

  useEffect(() => {
    loadProfiles();
  }, [loadProfiles]);

  useEffect(() => {
    writeUrlState(activePage, selectedProfileId);
  }, [activePage, selectedProfileId]);

  function openPracticeForProfile(profileId) {
    setSelectedProfileId(profileId);
    setActivePage("practice");
  }

  function openHistoryForProfile(profileId) {
    setSelectedProfileId(profileId);
    setActivePage("history");
  }

  return (
    <div className="workspace-layout">
      <Navbar
        activePage={activePage}
        onNavigate={setActivePage}
        profileCount={profiles.length}
      />

      <main className="workspace-main">
        <StatusBanner
          type="error"
          message={loadError}
          onDismiss={() => setLoadError("")}
        />

        {activePage === "profiles" && (
          <ProfilesPage
            profiles={profiles}
            selectedProfileId={selectedProfileId}
            loadingProfiles={loadingProfiles}
            onProfilesUpdated={loadProfiles}
            onOpenPractice={openPracticeForProfile}
            onOpenHistory={openHistoryForProfile}
          />
        )}

        {activePage === "practice" && (
          <PracticePage
            profiles={profiles}
            selectedProfileId={selectedProfileId}
            onSelectProfile={setSelectedProfileId}
            onViewHistory={openHistoryForProfile}
          />
        )}

        {activePage === "history" && (
          <ReviewHistoryPage
            profiles={profiles}
            selectedProfileId={selectedProfileId}
            onSelectProfile={setSelectedProfileId}
          />
        )}
      </main>
    </div>
  );
}
