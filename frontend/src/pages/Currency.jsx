import React, { useState, useRef, useCallback } from 'react';
import { useCamera } from '../hooks/useCamera';
import DetectionOverlay from '../components/DetectionOverlay';
import ResultPanel from '../components/ResultPanel';
import VoiceControl from '../components/VoiceControl';
import StatusIndicator from '../components/StatusIndicator';
import { sendQuery } from '../services/api';

const RefreshIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="16" height="16">
    <path d="M23 4v6h-6"/><path d="M1 20v-6h6"/>
    <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/>
  </svg>
);

export default function Currency() {
  const { videoRef, canvasRef, isActive, error, startCamera, captureFrame } = useCamera();
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState('idle');
  const [isScanning, setIsScanning] = useState(false);
  const [responseText, setResponseText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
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
          ws.send(JSON.stringify({ image: frame, mode: 'currency', confidence: 0.3 }));
      }, 1200);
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

  const handleRecapture = () => {
    setResult(null);
    setResponseText('');
    if (isScanning) { stopScan(); setTimeout(startScan, 200); }
  };

  const handleVoiceQuery = useCallback(async (query) => {
    if (!isActive) return;
    setStatus('processing');
    setIsProcessing(true);
    try {
      const frame = captureFrame();
      if (!frame) return;
      const res = await sendQuery(frame, query, 'currency', 0.3);
      setResult(res.data.detections);
      setResponseText(res.data.response_text);
    } catch { setResponseText('Could not connect to backend.'); }
    finally { setStatus('idle'); setIsProcessing(false); }
  }, [isActive, captureFrame]);

  // Show large result for currency
  const currency = result?.currency || [];
  const hasCurrency = currency.length > 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div className="page-header">
        <h1 className="page-title">Currency Mode</h1>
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
                <rect x="2" y="6" width="20" height="12" rx="2"/>
                <circle cx="12" cy="12" r="3"/>
              </svg>
              <p>Point your camera at a currency note to detect the denomination.</p>
              <button className="btn btn-primary" onClick={startCamera} id="currency-start-camera-btn">Start Camera</button>
            </div>
          )}

          {isProcessing && (
            <div className="processing-overlay">
              <div className="spinner" />
              <span className="processing-label">Analyzing currency...</span>
            </div>
          )}
        </div>

        {/* Big result area — matching reference screenshot */}
        <div className="result-panel">
          <div className="result-section">
            <div className="result-label">DETECTED VALUE</div>
            {hasCurrency ? (
              <div className="result-value-large">
                {currency[0].currency_symbol}{currency[0].denomination} {currency[0].currency_code}
              </div>
            ) : (
              <p className="result-empty">
                {isScanning ? 'Scanning for currency...' : 'No currency detected'}
              </p>
            )}
          </div>
          {hasCurrency && (
            <>
              <div className="result-divider" />
              <div className="result-section">
                <div className="result-label">CONFIDENCE</div>
                <div style={{ fontSize: '2.4rem', fontWeight: 800, color: 'var(--accent)' }}>
                  {Math.round(currency[0].confidence * 100)}%
                </div>
              </div>
            </>
          )}
        </div>

        {responseText && (
          <div className="response-box">
            <div className="response-text">{responseText}</div>
          </div>
        )}

        {/* Action bar */}
        {isActive && (
          <div className="action-bar">
            <button className="btn btn-primary btn-lg" onClick={handleRecapture} id="currency-recapture-btn">
              <RefreshIcon /> Recapture
            </button>
            <button className="btn btn-outline btn-lg" onClick={isScanning ? stopScan : startScan} id="currency-scan-btn">
              {isScanning ? 'Pause Scan' : 'Switch Mode'}
            </button>
          </div>
        )}
      </div>

      <VoiceControl onTranscript={handleVoiceQuery} responseText={responseText} status={status} onStatusChange={setStatus} voiceOutputEnabled />
    </div>
  );
}
