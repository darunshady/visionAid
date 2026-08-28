import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useCamera } from '../hooks/useCamera';
import { useVoice } from '../hooks/useVoice';
import DetectionOverlay from '../components/DetectionOverlay';
import ResultPanel from '../components/ResultPanel';
import StatusIndicator from '../components/StatusIndicator';
import { sendQuery, enrollFace, getKnownFaces, deleteKnownFace } from '../services/api';

const SendIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="18" height="18">
    <line x1="22" y1="2" x2="11" y2="13" />
    <polygon points="22 2 15 22 11 13 2 9 22 2" />
  </svg>
);

const MicIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="18" height="18">
    <rect x="9" y="2" width="6" height="11" rx="3" />
    <path d="M5 10a7 7 0 0014 0" />
    <line x1="12" y1="21" x2="12" y2="17" />
    <line x1="8" y1="21" x2="16" y2="21" />
  </svg>
);

const SpeakerIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="16" height="16">
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    <path d="M19.07 4.93a10 10 0 010 14.14M15.54 8.46a5 5 0 010 7.07" />
  </svg>
);

const UserPlusIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="16" height="16">
    <path d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
    <circle cx="8.5" cy="7" r="4" />
    <line x1="20" y1="8" x2="20" y2="14" />
    <line x1="23" y1="11" x2="17" y2="11" />
  </svg>
);

const TrashIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="14" height="14">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a1 1 0 011-1h4a1 1 0 011 1v2" />
  </svg>
);

const SUGGESTIONS = [
  'What do you see?',
  'What currency is this?',
  'Who is in front of me?',
  'How many people are there?',
  'What objects are around me?',
];

export default function Home({ isVoiceListeningGlobal, onVoiceListeningChange }) {
  const { videoRef, isActive, error, startCamera, captureFrame } = useCamera();
  const [queryText, setQueryText] = useState('');
  const [lastQuery, setLastQuery] = useState('');
  const [status, setStatus] = useState('idle');
  const [result, setResult] = useState(null);
  const [responseText, setResponseText] = useState('');
  const [usedLLM, setUsedLLM] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isShutterActive, setIsShutterActive] = useState(false);

  // Face enrollment state
  const [showEnrollModal, setShowEnrollModal] = useState(false);
  const [enrollName, setEnrollName] = useState('');
  const [enrollStatus, setEnrollStatus] = useState('');
  const [enrolling, setEnrolling] = useState(false);
  const [knownPeople, setKnownPeople] = useState([]);

  const inputRef = useRef(null);

  const fetchKnownPeople = useCallback(async () => {
    try {
      const res = await getKnownFaces();
      setKnownPeople(res.data || []);
    } catch {}
  }, []);

  useEffect(() => {
    fetchKnownPeople();
  }, [fetchKnownPeople]);

  const { speak, isSpeaking, startListening, stopListening, isListening, isSupported } = useVoice({
    onTranscript: (text) => {
      setQueryText(text);
      handleExecuteQuery(text);
    },
  });

  // Auto-start camera when Home mounts
  useEffect(() => {
    startCamera();
  }, [startCamera]);

  // Sync global sidebar voice button
  useEffect(() => {
    if (isVoiceListeningGlobal && !isListening) {
      startListening();
    } else if (!isVoiceListeningGlobal && isListening) {
      stopListening();
    }
  }, [isVoiceListeningGlobal, isListening, startListening, stopListening]);

  useEffect(() => {
    if (onVoiceListeningChange) {
      onVoiceListeningChange(isListening);
    }
  }, [isListening, onVoiceListeningChange]);

  // Execute Question with Instant Frame Capture
  const handleExecuteQuery = useCallback(async (textToQuery) => {
    const q = (textToQuery || queryText).trim();
    if (!q) return;

    if (!isActive) {
      await startCamera();
    }

    setStatus('processing');
    setIsProcessing(true);
    setLastQuery(q);

    // Shutter flash feedback
    setIsShutterActive(true);
    setTimeout(() => setIsShutterActive(false), 250);

    try {
      // 1. Instant frame capture from active camera
      let frame = captureFrame(0.85);
      if (!frame) {
        // Retry once in case camera was initialising
        await new Promise((r) => setTimeout(r, 200));
        frame = captureFrame(0.85);
      }

      if (!frame) {
        setResponseText('Camera snapshot is not ready. Please ensure your webcam is allowed and active.');
        setStatus('idle');
        setIsProcessing(false);
        return;
      }

      // 2. Send instant frame + question to backend
      const res = await sendQuery(frame, q, 'auto', 0.35);
      const data = res.data;

      // 3. Update detection results and natural language answer
      setResult(data.detections);
      setResponseText(data.response_text);
      setUsedLLM(Boolean(data.used_llm));
      setStatus('speaking');

      // 4. Speak response aloud automatically
      speak(data.response_text);
      setQueryText('');
    } catch (err) {
      console.error('Query execution failed:', err);
      const detail =
        err?.response?.data?.detail ||
        err?.message ||
        'Unable to connect to VisionAid backend. Please check server status.';
      setResponseText(`Error: ${detail}`);
      setStatus('idle');
    } finally {
      setIsProcessing(false);
    }
  }, [queryText, isActive, captureFrame, startCamera, speak]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleExecuteQuery();
    }
  };

  const handleSuggestionClick = (suggestion) => {
    setQueryText(suggestion);
    handleExecuteQuery(suggestion);
  };

  const handleMicToggle = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  // Face Enrollment Handler
  const handleEnrollFace = async () => {
    if (!enrollName.trim()) {
      setEnrollStatus('Please enter a name for enrollment.');
      return;
    }
    if (!isActive) {
      setEnrollStatus('Please start the camera before enrolling.');
      return;
    }

    setEnrolling(true);
    setEnrollStatus('Capturing face samples from camera...');

    const images = [];
    for (let i = 0; i < 5; i++) {
      const frame = captureFrame(0.85);
      if (frame) images.push(frame);
      await new Promise((r) => setTimeout(r, 250));
    }

    try {
      const res = await enrollFace(enrollName.trim(), images);
      if (res.data.success) {
        setEnrollStatus(`✓ ${res.data.message}`);
        setEnrollName('');
        await fetchKnownPeople();
      } else {
        setEnrollStatus(`✗ ${res.data.message}`);
      }
    } catch (err) {
      setEnrollStatus('Enrollment failed. Please check camera and backend.');
    } finally {
      setEnrolling(false);
    }
  };

  const handleDeletePerson = async (name) => {
    try {
      await deleteKnownFace(name);
      await fetchKnownPeople();
    } catch {}
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', width: '100%' }}>
      {/* Page Header */}
      <div className="page-header">
        <h1 className="page-title">VisionAid Assistant</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)' }}>
          {/* Quick Face Enrollment Button */}
          <button
            className={`btn ${showEnrollModal ? 'btn-primary' : 'btn-outline'} btn-sm`}
            onClick={() => setShowEnrollModal((prev) => !prev)}
            id="home-enroll-toggle-btn"
          >
            <UserPlusIcon />
            <span>{showEnrollModal ? 'Close Enrollment' : `Enrolled People (${knownPeople.length})`}</span>
          </button>
          <StatusIndicator status={isProcessing ? 'processing' : isListening ? 'listening' : isSpeaking ? 'speaking' : status} />
        </div>
      </div>

      <div className="page-container">
        {/* Face Enrollment Panel (integrated on Home page) */}
        {showEnrollModal && (
          <div className="settings-section" style={{ animation: 'slide-up 0.2s ease-out' }}>
            <div className="settings-section-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Face Enrollment & Recognition</span>
              <span style={{ color: 'var(--accent)', fontSize: '0.75rem' }}>{knownPeople.length} enrolled</span>
            </div>
            <div style={{ padding: 'var(--sp-4) var(--sp-6)', display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
              <div style={{ display: 'flex', gap: 'var(--sp-3)', alignItems: 'center' }}>
                <input
                  className="input"
                  placeholder="Enter person's name (e.g. John)..."
                  value={enrollName}
                  onChange={(e) => setEnrollName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleEnrollFace()}
                  disabled={enrolling}
                  id="home-enroll-name-input"
                  style={{ maxWidth: 320 }}
                />
                <button
                  className="btn btn-primary"
                  onClick={handleEnrollFace}
                  disabled={enrolling || !enrollName.trim()}
                  id="home-enroll-submit-btn"
                >
                  {enrolling ? (
                    <>
                      <div className="spinner" style={{ width: 14, height: 14 }} />
                      <span>Capturing...</span>
                    </>
                  ) : (
                    <>
                      <UserPlusIcon />
                      <span>Capture & Enroll Face</span>
                    </>
                  )}
                </button>
              </div>

              {enrollStatus && (
                <p style={{ fontSize: '0.85rem', color: enrollStatus.startsWith('✓') ? 'var(--success)' : 'var(--danger)', margin: 0 }}>
                  {enrollStatus}
                </p>
              )}

              {/* Enrolled People List */}
              {knownPeople.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 'var(--sp-2)', marginTop: 'var(--sp-2)' }}>
                  {knownPeople.map((p) => (
                    <div className="enrolled-person" key={p.name} style={{ padding: '8px 12px' }}>
                      <div className="enrolled-avatar">{p.name[0].toUpperCase()}</div>
                      <div className="enrolled-info">
                        <div className="enrolled-name">{p.name}</div>
                        <div className="enrolled-meta">{p.embedding_count} samples</div>
                      </div>
                      <button
                        className="btn btn-ghost btn-sm btn-icon"
                        onClick={() => handleDeletePerson(p.name)}
                        title={`Delete ${p.name}`}
                        aria-label={`Delete ${p.name}`}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Proportional Widescreen Camera Viewport */}
        <div className="camera-wrapper">
          <div className="camera-container" style={{ outline: isShutterActive ? '3px solid var(--accent)' : 'none' }}>
            <div className="camera-bracket tl" /><div className="camera-bracket tr" />
            <div className="camera-bracket bl" /><div className="camera-bracket br" />

            <video
              ref={videoRef}
              className="camera-video"
              autoPlay
              muted
              playsInline
              aria-label="Live camera feed"
            />

            {/* Bounding boxes overlaid on the live video */}
            <DetectionOverlay result={result} videoRef={videoRef} />

            {!isActive && !error && (
              <div className="camera-overlay-msg">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="56" height="56"><path d="M23 7l-7 5 7 5V7z"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>
                <p>Camera is starting...</p>
                <button className="btn btn-primary" onClick={startCamera} id="home-start-camera-btn">Enable Camera</button>
              </div>
            )}

            {error && (
              <div className="camera-overlay-msg">
                <p style={{ color: 'var(--danger)' }}>{error}</p>
                <button className="btn btn-outline" onClick={startCamera}>Retry Camera</button>
              </div>
            )}

            {isProcessing && (
              <div className="processing-overlay">
                <div className="spinner" />
                <span className="processing-label">Analyzing image at this instant...</span>
              </div>
            )}
          </div>
        </div>

        {/* Text-Based Question Input Bar */}
        <div className="query-input-container">
          <div className="query-input-bar">
            <input
              ref={inputRef}
              className="query-input-field"
              placeholder="Ask a question (e.g., 'What do you see?', 'What currency is this?', 'Who is here?')..."
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isProcessing}
              id="home-query-input"
              autoFocus
            />

            {/* Optional Voice Mic button */}
            {isSupported && (
              <button
                type="button"
                className={`btn btn-ghost btn-icon ${isListening ? 'listening' : ''}`}
                onClick={handleMicToggle}
                title={isListening ? 'Listening... click to stop' : 'Click to speak question'}
                aria-label="Voice input"
                style={{ color: isListening ? 'var(--accent)' : 'var(--text-muted)' }}
              >
                <MicIcon />
              </button>
            )}

            {/* Primary Ask Button */}
            <button
              className="btn btn-primary"
              onClick={() => handleExecuteQuery()}
              disabled={isProcessing || !queryText.trim()}
              id="home-ask-btn"
            >
              <SendIcon />
              <span>Ask</span>
            </button>
          </div>

          {/* Quick Suggestion Chips */}
          <div className="query-suggestions" role="list" aria-label="Suggested questions">
            {SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                className="suggestion-chip"
                onClick={() => handleSuggestionClick(suggestion)}
                disabled={isProcessing}
              >
                <span>💬</span>
                <span>{suggestion}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Prominent Answer Box */}
        {responseText && (
          <div className="response-box">
            <div className="response-header">
              <span className="response-badge">
                <span>⚡</span>
                <span>VisionAid Answer {lastQuery ? `· "${lastQuery}"` : ''}</span>
              </span>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => speak(responseText)}
                title="Replay speech"
                style={{ color: 'var(--accent-text)' }}
              >
                <SpeakerIcon />
                <span>Replay</span>
              </button>
            </div>
            <div className="response-text">{responseText}</div>
            <div className="response-source">
              {usedLLM ? '✨ Powered by Gemini AI' : '⚡ Local Computer Vision Engine'}
            </div>
          </div>
        )}

        {/* Visual Results Breakdown (Objects, Currency, Faces) */}
        <ResultPanel result={result} mode="all" />
      </div>
    </div>
  );
}
