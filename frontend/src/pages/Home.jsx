import React, { useState, useRef, useCallback, useEffect } from 'react';
import { useCamera } from '../hooks/useCamera';
import { useVoice } from '../hooks/useVoice';
import DetectionOverlay from '../components/DetectionOverlay';
import ResultPanel from '../components/ResultPanel';
import StatusIndicator from '../components/StatusIndicator';
import { sendQuery, enrollFace, getKnownFaces, deleteKnownFace, getSettings } from '../services/api';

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

const SUGGESTIONS = [
  'What is Darun holding in his hand?',
  'What do you see in front of me?',
  'Who is in the room?',
  'What currency note is this?',
  'What objects are on the desk?',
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

  // App Settings cache
  const [appSettings, setAppSettings] = useState({ language: 'en-US', voice_output: true, speech_speed: 1.0 });

  const inputRef = useRef(null);
  const boxTimerRef = useRef(null);

  const fetchKnownPeople = useCallback(async () => {
    try {
      const res = await getKnownFaces();
      setKnownPeople(res.data || []);
    } catch {}
  }, []);

  const loadAppSettings = useCallback(async () => {
    try {
      const res = await getSettings();
      if (res.data) setAppSettings(res.data);
    } catch {}
  }, []);

  useEffect(() => {
    fetchKnownPeople();
    loadAppSettings();
  }, [fetchKnownPeople, loadAppSettings]);

  const handleSpeechTranscript = useCallback((text) => {
    setQueryText(text);
    handleExecuteQuery(text);
  }, []);

  const { speak, isSpeaking, startListening, stopListening, isListening, isSupported } = useVoice({
    language: appSettings.language || 'en-US',
    speechRate: appSettings.speech_speed || 1.0,
    onTranscript: handleSpeechTranscript,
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

  useEffect(() => {
    return () => {
      if (boxTimerRef.current) clearTimeout(boxTimerRef.current);
    };
  }, []);

  // Execute Question with Instant Frame Capture
  const handleExecuteQuery = useCallback(async (textToQuery) => {
    const q = (textToQuery || queryText).trim();
    if (!q) return;

    if (!isActive) {
      await startCamera();
    }

    // Immediately clear previous bounding boxes before new evaluation
    if (boxTimerRef.current) clearTimeout(boxTimerRef.current);
    setResult(null);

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
      const res = await sendQuery(frame, q, 'all', 0.22);
      const data = res.data;

      // 3. Update detection results and natural language answer
      setResult(data.detections);
      setResponseText(data.response_text);
      setUsedLLM(Boolean(data.used_llm));
      setStatus('speaking');

      // Auto-clear bounding boxes after 8 seconds
      boxTimerRef.current = setTimeout(() => {
        setResult(null);
      }, 8000);

      // 4. Speak response aloud automatically if voice output is enabled
      if (appSettings.voice_output !== false) {
        speak(data.response_text);
      }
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
  }, [queryText, isActive, captureFrame, startCamera, speak, appSettings.voice_output]);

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
    setEnrollStatus('Capturing 5 high-precision face frames...');

    const images = [];
    for (let i = 0; i < 5; i++) {
      const frame = captureFrame(0.85);
      if (frame) images.push(frame);
      await new Promise((r) => setTimeout(r, 200));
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

  // Delete Individual Person
  const handleDeletePerson = async (name) => {
    if (!window.confirm(`Are you sure you want to delete ${name}'s face profile?`)) {
      return;
    }
    try {
      await deleteKnownFace(name);
      setEnrollStatus(`✓ Deleted face profile for ${name}`);
      await fetchKnownPeople();
    } catch (err) {
      setEnrollStatus(`✗ Failed to delete ${name}`);
    }
  };

  // Delete All Enrolled Faces
  const handleResetAllFaces = async () => {
    if (!window.confirm('Delete ALL enrolled face profiles and start fresh?')) {
      return;
    }
    try {
      for (const p of knownPeople) {
        await deleteKnownFace(p.name);
      }
      setEnrollStatus('✓ All face profiles have been deleted.');
      await fetchKnownPeople();
    } catch (err) {
      setEnrollStatus('✗ Failed to reset face profiles.');
    }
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
          <div className="settings-section" style={{ animation: 'slide-up 0.2s ease-out', border: '1.5px solid var(--accent)' }}>
            <div className="settings-section-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Face Enrollment & Identity Management</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)' }}>
                <span style={{ color: 'var(--accent)', fontSize: '0.8rem', fontWeight: 600 }}>{knownPeople.length} Enrolled</span>
                {knownPeople.length > 0 && (
                  <button
                    className="btn btn-outline btn-sm"
                    onClick={handleResetAllFaces}
                    style={{ color: 'var(--danger)', borderColor: 'var(--danger)', padding: '2px 8px', fontSize: '0.75rem' }}
                  >
                    Delete All
                  </button>
                )}
              </div>
            </div>
            <div style={{ padding: 'var(--sp-4) var(--sp-6)', display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
              <div style={{ display: 'flex', gap: 'var(--sp-3)', alignItems: 'center' }}>
                <input
                  className="input"
                  placeholder="Enter person's name (e.g. Darun, Akaash)..."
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
                      <span>Capturing Face Frames...</span>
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
                <p style={{ fontSize: '0.85rem', color: enrollStatus.startsWith('✓') ? 'var(--success)' : 'var(--danger)', margin: 0, fontWeight: 500 }}>
                  {enrollStatus}
                </p>
              )}

              {/* Enrolled People List with Explicit Red Delete Buttons */}
              {knownPeople.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 'var(--sp-3)', marginTop: 'var(--sp-2)' }}>
                  {knownPeople.map((p) => (
                    <div
                      className="enrolled-person"
                      key={p.name}
                      style={{
                        padding: '10px 14px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: 'var(--bg-elevated)',
                        borderRadius: 'var(--r-md)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)' }}>
                        <div className="enrolled-avatar" style={{ width: 34, height: 34, fontSize: '0.9rem' }}>
                          {p.name[0].toUpperCase()}
                        </div>
                        <div className="enrolled-info">
                          <div className="enrolled-name" style={{ fontWeight: 600 }}>{p.name}</div>
                          <div className="enrolled-meta" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            {p.embedding_count} samples
                          </div>
                        </div>
                      </div>

                      {/* Prominent Red Delete Button */}
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => handleDeletePerson(p.name)}
                        style={{
                          background: 'rgba(239, 68, 68, 0.15)',
                          color: '#ef4444',
                          border: '1px solid rgba(239, 68, 68, 0.3)',
                          padding: '4px 10px',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                        title={`Delete ${p.name}`}
                        id={`delete-person-${p.name.toLowerCase()}`}
                      >
                        🗑 Delete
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

            {result && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setResult(null)}
                style={{
                  position: 'absolute',
                  top: 12,
                  right: 12,
                  zIndex: 20,
                  background: 'rgba(10, 11, 14, 0.75)',
                  backdropFilter: 'blur(4px)',
                  color: 'var(--text-muted)',
                  fontSize: '0.75rem',
                  padding: '3px 8px',
                }}
              >
                Clear Boxes ✕
              </button>
            )}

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

        {/* Clean, Universal Question Input Bar */}
        <div className="query-input-container">
          <div className="query-input-bar">
            <input
              ref={inputRef}
              className="query-input-field"
              placeholder="Ask any question in any language (e.g. 'What do you see?', 'என் கையில் என்ன இருக்கிறது?')..."
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isProcessing}
              id="home-query-input"
              autoFocus
            />

            {/* Voice Mic button */}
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
              {usedLLM ? '✨ Powered by Gemini Multimodal AI' : '⚡ Local Computer Vision Engine'}
            </div>
          </div>
        )}

        {/* Visual Results Breakdown (Objects, Currency, Faces) */}
        <ResultPanel result={result} mode="all" />
      </div>
    </div>
  );
}
