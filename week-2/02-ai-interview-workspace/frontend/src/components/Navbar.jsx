import React from "react";

const NAV_ITEMS = [
  { id: "profiles", label: "Interview Profiles", subtitle: "Create & manage" },
  { id: "practice", label: "Practice Studio", subtitle: "Questions & review" },
  { id: "history", label: "Feedback History", subtitle: "Saved evaluations" },
];

export default function Navbar({ activePage, onNavigate, profileCount }) {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <div className="brand-title">
          PrepPilot <span>AI</span>
        </div>
        <div className="brand-subtitle">INTERVIEW WORKSPACE</div>
      </div>

      <nav className="sidebar-nav" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-btn ${activePage === item.id ? "active" : ""}`}
            onClick={() => onNavigate(item.id)}
          >
            <span className="nav-label">{item.label}</span>
            <span className="nav-sub">{item.subtitle}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="stat-pill">
          <span>Saved Profiles</span>
          <strong>{profileCount}</strong>
        </div>
        <p className="footer-note">
          Week 2 · Assignment 02 · LangChain + Gemini + MongoDB
        </p>
      </div>
    </aside>
  );
}
