import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

const AssistantIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="20" height="20">
    <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" />
  </svg>
);

const SettingsIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="18" height="18">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
  </svg>
);

const HelpIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="18" height="18">
    <circle cx="12" cy="12" r="10" />
    <path d="M9.09 9a3 3 0 015.83 1c0 2-3 3-3 3" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
  </svg>
);

const MicIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="18" height="18">
    <rect x="9" y="2" width="6" height="11" rx="3" />
    <path d="M5 10a7 7 0 0014 0" /><line x1="12" y1="21" x2="12" y2="17" /><line x1="8" y1="21" x2="16" y2="21" />
  </svg>
);

export default function Sidebar({ onVoiceHelp, isListening, voiceActive }) {
  const navigate = useNavigate();
  const location = useLocation();

  const isHome = location.pathname === '/';
  const isSettings = location.pathname === '/settings';
  const isHelp = location.pathname === '/help';

  return (
    <nav className="sidebar" aria-label="VisionAid navigation">
      {/* Brand */}
      <div className="sidebar-brand">
        <div className="sidebar-logo">
          <span className="logo-vision">Vision</span>
          <span className="logo-aid">Aid</span>
        </div>
        <div className="sidebar-badge">
          <span className={`sidebar-badge-dot ${voiceActive ? '' : 'inactive'}`} />
          <span>Vocal Mode {voiceActive ? 'Active' : 'Inactive'}</span>
        </div>
      </div>

      {/* Navigation */}
      <div className="sidebar-nav" role="list">
        <button
          className={`nav-item ${isHome ? 'active' : ''}`}
          onClick={() => navigate('/')}
          aria-current={isHome ? 'page' : undefined}
          aria-label="Vision Assistant"
          role="listitem"
        >
          <span className="nav-icon"><AssistantIcon /></span>
          <span>Assistant</span>
        </button>

        <button
          className={`nav-item ${isSettings ? 'active' : ''}`}
          onClick={() => navigate('/settings')}
          aria-current={isSettings ? 'page' : undefined}
          aria-label="Settings"
          role="listitem"
        >
          <span className="nav-icon"><SettingsIcon /></span>
          <span>Settings</span>
        </button>

        <button
          className={`nav-item ${isHelp ? 'active' : ''}`}
          onClick={() => navigate('/help')}
          aria-current={isHelp ? 'page' : undefined}
          aria-label="Help"
          role="listitem"
        >
          <span className="nav-icon"><HelpIcon /></span>
          <span>Help</span>
        </button>
      </div>

      {/* Bottom controls */}
      <div className="sidebar-bottom">
        <button
          className={`btn-voice-help ${isListening ? 'listening' : ''}`}
          onClick={onVoiceHelp}
          aria-label="Voice Help"
          aria-pressed={isListening}
          id="sidebar-voice-help-btn"
        >
          <MicIcon />
          <span>Voice Help</span>
        </button>
      </div>
    </nav>
  );
}
