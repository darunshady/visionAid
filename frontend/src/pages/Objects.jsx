import React, { useState, useRef, useCallback } from 'react';
import { useCamera } from '../hooks/useCamera';
import DetectionOverlay from '../components/DetectionOverlay';
import ResultPanel from '../components/ResultPanel';
import VoiceControl from '../components/VoiceControl';
import StatusIndicator from '../components/StatusIndicator';
import { sendQuery } from '../services/api';

export default function Objects() {
  const { videoRef, canvasRef, isActive, error, startCamera, captureFrame } = useCamera();
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState('idle');
  const [isScanning, setIsScanning] = useState(false);
  const [responseText, setResponseText] = useState('');
  const wsRef = useRef(null);
  const intervalRef = useRef(null);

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
          ws.send(JSON.stringify({ image: frame, mode: 'objects', confidence: 0.4 }));
      }, 700);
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

  const handleVoiceQuery = useCallback(async (query) => {
    if (!isActive) return;
    setStatus('processing');
    try {
      const frame = captureFrame();
      if (!frame) return;
      const res = await sendQuery(frame, query, 'objects', 0.4);
      setResult(res.data.detections);
      setResponseText(res.data.response_text);
    } catch { setResponseText('Could not connect to backend.'); }
    finally { setStatus('idle'); }
  }, [isActive, captureFrame]);

  // Stats
  const objects = result?.objects || [];
  const uniqueLabels = [...new Set(objects.map(o => o.label.toLowerCase()))];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div className="page-header">
        <h1 className="page-title">Objects</h1>
        <StatusIndicator status={isScanning ? 'active' : status} />
      </div>

      <div className="page-container" style={{ flex: 1, overflowY: 'auto' }}>
        {/* Camera */}
        <div className="camera-container" style={{ minHeight: 280 }}>
          <div className="camera-bracket tl" /><div className="camera-bracket tr" />
          <div className="camera-bracket bl" /><div className="camera-bracket br" />
          <video ref={videoRef} className="camera-video" autoPlay muted playsInline />
          <DetectionOverlay result={result} videoRef={videoRef} canvasRef={canvasRef} />

          {!isActive && (
            <div className="camera-overlay-msg">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="48" height="48">
                <rect x="2" y="7" width="9" height="9" rx="1"/><rect x="13" y="7" width="9" height="9" rx="1"/>
                <path d="M6.5 7V4.5a2 2 0 014 0V7"/><path d="M17.5 7V4.5a2 2 0 014 0V7"/>
              </svg>
              <p>Point your camera at any scene to detect and identify objects in real time.</p>
              <button className="btn btn-primary" onClick={startCamera} id="objects-start-camera-btn">Start Camera</button>
            </div>
          )}
        </div>

        {/* Object count summary bar */}
        {objects.length > 0 && (
          <div style={{ display: 'flex', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
            {uniqueLabels.map(label => {
              const count = objects.filter(o => o.label.toLowerCase() === label).length;
              const maxConf = Math.max(...objects.filter(o => o.label.toLowerCase() === label).map(o => o.confidence));
              return (
                <div key={label} style={{
                  background: 'var(--accent-glow)', border: '1px solid var(--accent-border)',
                  borderRadius: 'var(--r-md)', padding: '6px 14px',
                  display: 'flex', alignItems: 'center', gap: 'var(--sp-2)',
                }}>
                  <span style={{ color: 'var(--accent)', fontWeight: 700, textTransform: 'uppercase', fontSize: '0.8rem' }}>{label}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    ×{count} · {Math.round(maxConf * 100)}%
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {responseText && (
          <div className="response-box">
            <div className="response-text">{responseText}</div>
          </div>
        )}

        <ResultPanel result={result} mode="objects" />

        {isActive && (
          <div className="action-bar">
            <button className="btn btn-primary btn-lg" onClick={isScanning ? stopScan : startScan} id="objects-scan-btn">
              {isScanning ? 'Pause Scan' : 'Start Detection'}
            </button>
            <button className="btn btn-outline btn-lg" onClick={() => { setResult(null); setResponseText(''); }} id="objects-clear-btn">
              Clear Results
            </button>
          </div>
        )}
      </div>

      <VoiceControl onTranscript={handleVoiceQuery} responseText={responseText} status={status} onStatusChange={setStatus} voiceOutputEnabled />
    </div>
  );
}
