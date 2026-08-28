import React, { useState, useRef, useCallback } from 'react';
import { useCamera } from '../hooks/useCamera';
import DetectionOverlay from '../components/DetectionOverlay';
import ResultPanel from '../components/ResultPanel';
import VoiceControl from '../components/VoiceControl';
import StatusIndicator from '../components/StatusIndicator';
import { detectFaces, enrollFace, getKnownFaces, deleteKnownFace, sendQuery } from '../services/api';

const UserPlusIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="16" height="16">
    <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/>
    <circle cx="12" cy="7" r="4"/>
    <line x1="19" y1="8" x2="19" y2="14"/><line x1="16" y1="11" x2="22" y2="11"/>
  </svg>
);

const TrashIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="14" height="14">
    <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a1 1 0 011-1h4a1 1 0 011 1v2"/>
  </svg>
);

export default function Face() {
  const { videoRef, canvasRef, isActive, error, startCamera, captureFrame } = useCamera();
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState('idle');
  const [isScanning, setIsScanning] = useState(false);
  const [responseText, setResponseText] = useState('');
  const [knownPeople, setKnownPeople] = useState([]);
  const [showEnroll, setShowEnroll] = useState(false);
  const [enrollName, setEnrollName] = useState('');
  const [enrollStatus, setEnrollStatus] = useState('');
  const [enrolling, setEnrolling] = useState(false);
  const wsRef = useRef(null);
  const intervalRef = useRef(null);

  const fetchKnown = useCallback(async () => {
    try {
      const res = await getKnownFaces();
      setKnownPeople(res.data);
    } catch {}
  }, []);

  React.useEffect(() => { fetchKnown(); }, [fetchKnown]);

  const startScan = useCallback(() => {
    if (!isActive) return;
    setIsScanning(true);
    setStatus('detecting');
    const ws = new WebSocket('ws://localhost:8000/ws/detection');
    wsRef.current = ws;
    ws.onopen = () => {
      intervalRef.current = setInterval(() => {
        const frame = captureFrame();
        if (frame && ws.readyState === WebSocket.OPEN)
          ws.send(JSON.stringify({ image: frame, mode: 'faces', confidence: 0.4 }));
      }, 900);
    };
    ws.onmessage = (e) => {
      try { const d = JSON.parse(e.data); if (!d.error) setResult(d); } catch {}
    };
    ws.onerror = ws.onclose = () => { clearInterval(intervalRef.current); setIsScanning(false); };
  }, [isActive, captureFrame]);

  const stopScan = () => {
    clearInterval(intervalRef.current);
    if (wsRef.current) wsRef.current.close();
    setIsScanning(false);
    setStatus('idle');
  };

  const handleEnroll = async () => {
    if (!enrollName.trim()) { setEnrollStatus('Please enter a name.'); return; }
    if (!isActive) { setEnrollStatus('Start camera first.'); return; }
    setEnrolling(true);
    setEnrollStatus('Capturing face samples...');

    // Capture 5 frames for better coverage
    const images = [];
    for (let i = 0; i < 5; i++) {
      const frame = captureFrame();
      if (frame) images.push(frame);
      await new Promise(r => setTimeout(r, 300));
    }

    try {
      const res = await enrollFace(enrollName.trim(), images);
      if (res.data.success) {
        setEnrollStatus(`✓ ${res.data.message}`);
        setEnrollName('');
        await fetchKnown();
      } else {
        setEnrollStatus(`✗ ${res.data.message}`);
      }
    } catch {
      setEnrollStatus('Enrollment failed. Check backend connection.');
    } finally {
      setEnrolling(false);
    }
  };

  const handleDelete = async (name) => {
    try {
      await deleteKnownFace(name);
      await fetchKnown();
    } catch {}
  };

  const handleVoiceQuery = useCallback(async (query) => {
    if (!isActive) return;
    setStatus('processing');
    try {
      const frame = captureFrame();
      if (!frame) return;
      const res = await sendQuery(frame, query, 'faces', 0.4);
      setResult(res.data.detections);
      setResponseText(res.data.response_text);
    } catch { setResponseText('Could not connect to backend.'); }
    finally { setStatus('idle'); }
  }, [isActive, captureFrame]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div className="page-header">
        <h1 className="page-title">Face</h1>
        <StatusIndicator status={isScanning ? 'active' : status} />
      </div>

      <div className="page-container" style={{ flex: 1, overflowY: 'auto' }}>
        {/* Camera */}
        <div className="camera-container" style={{ minHeight: 260 }}>
          <div className="camera-bracket tl" /><div className="camera-bracket tr" />
          <div className="camera-bracket bl" /><div className="camera-bracket br" />
          <video ref={videoRef} className="camera-video" autoPlay muted playsInline />
          <DetectionOverlay result={result} videoRef={videoRef} canvasRef={canvasRef} />

          {!isActive && (
            <div className="camera-overlay-msg">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="48" height="48"><circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>
              <p>Camera required for face detection and enrollment.</p>
              <button className="btn btn-primary" onClick={startCamera} id="face-start-camera-btn">Start Camera</button>
            </div>
          )}
        </div>

        {/* Response */}
        {responseText && (
          <div className="response-box">
            <div className="response-text">{responseText}</div>
          </div>
        )}

        {/* Results + Enrolled */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--sp-4)' }}>
          <ResultPanel result={result} mode="faces" />

          {/* Enrolled people panel */}
          <div className="result-panel" style={{ flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--sp-3)' }}>
              <div className="result-label">ENROLLED PEOPLE</div>
              <button className="btn btn-outline btn-sm" onClick={() => setShowEnroll(!showEnroll)} id="face-enroll-toggle-btn">
                <UserPlusIcon /> Enroll
              </button>
            </div>

            {showEnroll && (
              <div style={{ marginBottom: 'var(--sp-4)', display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
                <input
                  className="input"
                  placeholder="Enter name..."
                  value={enrollName}
                  onChange={e => setEnrollName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleEnroll()}
                  id="face-enroll-name-input"
                />
                <button className="btn btn-primary" onClick={handleEnroll} disabled={enrolling} id="face-enroll-submit-btn">
                  {enrolling ? <><div className="spinner" style={{width:16,height:16}}/> Capturing...</> : 'Capture & Enroll'}
                </button>
                {enrollStatus && <p style={{ fontSize: '0.8rem', color: enrollStatus.startsWith('✓') ? 'var(--success)' : 'var(--danger)' }}>{enrollStatus}</p>}
              </div>
            )}

            {knownPeople.length === 0 ? (
              <p className="result-empty">No people enrolled yet.</p>
            ) : (
              knownPeople.map(p => (
                <div className="enrolled-person" key={p.name}>
                  <div className="enrolled-avatar">{p.name[0].toUpperCase()}</div>
                  <div className="enrolled-info">
                    <div className="enrolled-name">{p.name}</div>
                    <div className="enrolled-meta">{p.embedding_count} sample{p.embedding_count !== 1 ? 's' : ''}</div>
                  </div>
                  <button className="btn btn-ghost btn-sm btn-icon" onClick={() => handleDelete(p.name)} title="Remove" aria-label={`Remove ${p.name}`}>
                    <TrashIcon />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Action bar */}
        {isActive && (
          <div className="action-bar">
            <button className="btn btn-primary btn-lg" onClick={isScanning ? stopScan : startScan} id="face-scan-btn">
              {isScanning ? 'Pause Scan' : 'Start Face Scan'}
            </button>
            <button className="btn btn-outline btn-lg" onClick={() => { setResult(null); setResponseText(''); }} id="face-clear-btn">
              Clear Results
            </button>
          </div>
        )}
      </div>

      <VoiceControl onTranscript={handleVoiceQuery} responseText={responseText} status={status} onStatusChange={setStatus} voiceOutputEnabled />
    </div>
  );
}
