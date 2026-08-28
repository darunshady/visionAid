import React, { useState, useEffect } from 'react';
import { getSettings, updateSettings, healthCheck } from '../services/api';

export default function Settings() {
  const [settings, setSettings] = useState({
    voice_output: true,
    auto_scan: false,
    confidence_threshold: 0.4,
    speech_speed: 1.0,
    theme: 'visionaid-dark',
    camera_id: 0,
    language: 'en-US',
    gemini_api_key: '',
  });
  const [health, setHealth] = useState(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [apiKeyVisible, setApiKeyVisible] = useState(false);

  useEffect(() => {
    getSettings().then(r => setSettings(r.data)).catch(() => {});
    healthCheck().then(r => setHealth(r.data)).catch(() => {});
  }, []);

  const update = (key, value) => setSettings(prev => ({ ...prev, [key]: value }));

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateSettings(settings);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch {}
    finally { setSaving(false); }
  };

  const Toggle = ({ value, onChange, id }) => (
    <label className="toggle" htmlFor={id}>
      <input type="checkbox" id={id} checked={value} onChange={e => onChange(e.target.checked)} />
      <span className="toggle-track" />
    </label>
  );

  const ModelStatus = ({ loaded, label }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', padding: '4px 0' }}>
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: loaded ? 'var(--success)' : 'var(--danger)', display: 'inline-block' }} />
      <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>{label}</span>
      <span style={{ fontSize: '0.75rem', color: loaded ? 'var(--success)' : 'var(--danger)', marginLeft: 'auto', fontFamily: 'var(--font-mono)' }}>
        {loaded ? 'LOADED' : 'UNAVAILABLE'}
      </span>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div className="page-header">
        <h1 className="page-title">Settings</h1>
      </div>

      <div className="page-container" style={{ overflowY: 'auto' }}>
        <div className="settings-grid">

          {/* Voice & Audio */}
          <div className="settings-section">
            <div className="settings-section-header">Voice & Audio</div>
            <div className="settings-row">
              <div className="settings-row-info">
                <label htmlFor="voice-output-toggle">Voice Output</label>
                <p>Speak detection results aloud</p>
              </div>
              <Toggle id="voice-output-toggle" value={settings.voice_output} onChange={v => update('voice_output', v)} />
            </div>
            <div className="settings-row">
              <div className="settings-row-info">
                <label htmlFor="speech-speed-slider">Speech Speed</label>
                <p>Rate of text-to-speech playback</p>
              </div>
              <div className="slider-wrapper">
                <input
                  id="speech-speed-slider"
                  type="range" className="slider" min="0.5" max="2" step="0.1"
                  value={settings.speech_speed}
                  onChange={e => update('speech_speed', parseFloat(e.target.value))}
                />
                <span className="slider-value">{settings.speech_speed.toFixed(1)}×</span>
              </div>
            </div>
            <div className="settings-row">
              <div className="settings-row-info">
                <label htmlFor="language-select">Language</label>
                <p>Voice recognition language</p>
              </div>
              <select id="language-select" className="select" value={settings.language} onChange={e => update('language', e.target.value)}>
                <option value="en-US">English (US)</option>
                <option value="en-GB">English (UK)</option>
                <option value="hi-IN">Hindi</option>
                <option value="es-ES">Spanish</option>
                <option value="fr-FR">French</option>
                <option value="de-DE">German</option>
                <option value="zh-CN">Chinese</option>
              </select>
            </div>
          </div>

          {/* Detection */}
          <div className="settings-section">
            <div className="settings-section-header">Detection</div>
            <div className="settings-row">
              <div className="settings-row-info">
                <label htmlFor="auto-scan-toggle">Auto-Scan</label>
                <p>Automatically run detection on camera start</p>
              </div>
              <Toggle id="auto-scan-toggle" value={settings.auto_scan} onChange={v => update('auto_scan', v)} />
            </div>
            <div className="settings-row">
              <div className="settings-row-info">
                <label htmlFor="confidence-slider">Confidence Threshold</label>
                <p>Minimum confidence for detections</p>
              </div>
              <div className="slider-wrapper">
                <input
                  id="confidence-slider"
                  type="range" className="slider" min="0.1" max="0.9" step="0.05"
                  value={settings.confidence_threshold}
                  onChange={e => update('confidence_threshold', parseFloat(e.target.value))}
                />
                <span className="slider-value">{Math.round(settings.confidence_threshold * 100)}%</span>
              </div>
            </div>
          </div>

          {/* Gemini API */}
          <div className="settings-section">
            <div className="settings-section-header">Gemini API (Natural Language)</div>
            <div className="settings-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 'var(--sp-3)' }}>
              <div className="settings-row-info">
                <label htmlFor="gemini-key-input">Gemini API Key</label>
                <p>Required for natural-language responses. Get a free key at <a href="https://makersuite.google.com" target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }}>Google AI Studio</a>.</p>
              </div>
              <div style={{ display: 'flex', gap: 'var(--sp-2)', width: '100%' }}>
                <input
                  id="gemini-key-input"
                  className="input"
                  type={apiKeyVisible ? 'text' : 'password'}
                  placeholder="AIza..."
                  value={settings.gemini_api_key}
                  onChange={e => update('gemini_api_key', e.target.value)}
                />
                <button className="btn btn-ghost btn-sm" onClick={() => setApiKeyVisible(!apiKeyVisible)}>
                  {apiKeyVisible ? '🙈' : '👁'}
                </button>
              </div>
            </div>
          </div>

          {/* Theme */}
          <div className="settings-section">
            <div className="settings-section-header">Appearance</div>
            <div className="settings-row">
              <div className="settings-row-info">
                <label>Theme</label>
                <p>Interface color scheme</p>
              </div>
              <select className="select" value={settings.theme} onChange={e => update('theme', e.target.value)}>
                <option value="visionaid-dark">VisionAid Dark</option>
              </select>
            </div>
          </div>

          {/* Model Status */}
          {health && (
            <div className="settings-section">
              <div className="settings-section-header">Backend Model Status</div>
              <div style={{ padding: 'var(--sp-4) var(--sp-6)' }}>
                <ModelStatus loaded={health.models_loaded?.object_detector} label="Object Detector (YOLOv8)" />
                <ModelStatus loaded={health.models_loaded?.face_recognizer} label="Face Recognizer (dlib)" />
                <ModelStatus loaded={health.models_loaded?.currency_detector} label="Currency Detector" />
                <ModelStatus loaded={health.models_loaded?.llm} label="LLM (Gemini)" />
              </div>
            </div>
          )}

          {/* Save */}
          <button className="btn btn-primary btn-lg" onClick={handleSave} disabled={saving} id="settings-save-btn" style={{ width: '100%' }}>
            {saving ? <><div className="spinner" style={{width:18,height:18}} /> Saving...</> : saved ? '✓ Saved!' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  );
}
