import React, { useEffect, useImperativeHandle, forwardRef } from 'react';
import { useCamera } from '../hooks/useCamera';
import DetectionOverlay from './DetectionOverlay';
import StatusIndicator from './StatusIndicator';

const CameraOffIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" width="56" height="56">
    <path d="M23 7l-7 5 7 5V7z" /><rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
);

const CameraView = forwardRef(({
  result,
  status,
  onStart,
  onStop,
  isScanning,
}, ref) => {
  const {
    videoRef,
    canvasRef,
    isActive,
    error,
    startCamera,
    stopCamera,
    captureFrame,
  } = useCamera();

  useImperativeHandle(ref, () => ({
    captureFrame,
  }));

  const handleStart = async () => {
    await startCamera();
    if (onStart) onStart();
  };

  const handleStop = () => {
    stopCamera();
    if (onStop) onStop();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0', flex: 1, minHeight: 0 }}>
      {/* Header */}
      <div className="page-header">
        <h1 className="page-title" id="page-title">
          {status === 'idle' ? 'VisionAid' :
           status === 'listening' ? 'Listening...' :
           status === 'processing' ? 'Processing...' :
           'Live Feed'}
        </h1>
        <StatusIndicator status={isScanning ? 'active' : status} />
      </div>

      {/* Camera viewport */}
      <div style={{ flex: 1, padding: 'var(--sp-5) var(--sp-6) 0', minHeight: 0, display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
        <div className="camera-container">
          {/* Corner brackets */}
          <div className="camera-bracket tl" aria-hidden="true" />
          <div className="camera-bracket tr" aria-hidden="true" />
          <div className="camera-bracket bl" aria-hidden="true" />
          <div className="camera-bracket br" aria-hidden="true" />

          {/* Video element */}
          <video
            ref={videoRef}
            className="camera-video"
            autoPlay
            muted
            playsInline
            aria-label="Live camera feed"
          />

          {/* Canvas overlay for bounding boxes */}
          <DetectionOverlay result={result} videoRef={videoRef} canvasRef={canvasRef} />

          {/* Overlay when camera not active */}
          {!isActive && !error && (
            <div className="camera-overlay-msg">
              <CameraOffIcon />
              <p>Camera is not active. Click <strong style={{ color: 'var(--accent)' }}>Start Camera</strong> to begin.</p>
            </div>
          )}

          {/* Error overlay */}
          {error && (
            <div className="camera-overlay-msg">
              <CameraOffIcon />
              <p style={{ color: 'var(--danger)' }}>{error}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export default CameraView;
