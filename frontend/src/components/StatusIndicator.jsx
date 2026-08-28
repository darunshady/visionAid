import React, { useEffect, useRef } from 'react';

/**
 * StatusIndicator — top-right camera panel status pill.
 * States: idle | active | listening | processing | detecting | speaking | paused
 */

const STATUS_CONFIG = {
  idle:       { label: 'IDLE',             dotClass: '',          cls: 'idle' },
  active:     { label: 'AUTO-SCAN ACTIVE', dotClass: 'animated',  cls: 'active' },
  listening:  { label: 'LISTENING',        dotClass: 'animated',  cls: 'listening' },
  processing: { label: 'PROCESSING',       dotClass: 'animated',  cls: 'processing' },
  detecting:  { label: 'DETECTING',        dotClass: 'animated',  cls: 'active' },
  speaking:   { label: 'SPEAKING',         dotClass: 'animated',  cls: 'speaking' },
  paused:     { label: 'PAUSED',           dotClass: '',          cls: 'idle' },
};

const ScanIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width="14" height="14">
    <path d="M3 9V5a2 2 0 012-2h4" /><path d="M3 15v4a2 2 0 002 2h4" />
    <path d="M21 9V5a2 2 0 00-2-2h-4" /><path d="M21 15v4a2 2 0 01-2 2h-4" />
    <rect x="7" y="7" width="10" height="10" rx="1" />
  </svg>
);

export default function StatusIndicator({ status = 'idle' }) {
  const config = STATUS_CONFIG[status] || STATUS_CONFIG.idle;

  return (
    <div
      className={`status-indicator ${config.cls}`}
      role="status"
      aria-live="polite"
      aria-label={`Status: ${config.label}`}
    >
      <ScanIcon />
      <span className={`status-dot ${config.dotClass}`} />
      <span>{config.label}</span>
    </div>
  );
}
