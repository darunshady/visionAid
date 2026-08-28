import React from 'react';

const HELP_ITEMS = [
  {
    icon: '◉',
    title: 'Face Detection & Recognition',
    desc: 'Navigate to Face mode. Start the camera, then enroll people by name. The system will detect and recognize enrolled faces using real AI embeddings.',
    examples: ['"Who is this?"\n"How many people are here?"'],
  },
  {
    icon: '▣',
    title: 'Currency Detection',
    desc: 'Navigate to Currency mode and hold a banknote in front of the camera. The system uses contour detection and OCR to identify the denomination.',
    examples: ['"What currency is this?"\n"How much money is here?"'],
  },
  {
    icon: '△',
    title: 'Object Detection',
    desc: 'Navigate to Objects mode. YOLOv8 runs real-time detection, drawing bounding boxes and confidence scores over detected objects.',
    examples: ['"What objects are around me?"\n"What do you see?"'],
  },
  {
    icon: '⌗',
    title: 'Auto Mode',
    desc: 'The Home screen automatically selects the right detection mode based on your query. Ask anything and VisionAid routes it intelligently.',
    examples: ['"What is in front of me?"\n"Who is standing there?"'],
  },
  {
    icon: '🎙',
    title: 'Voice Commands',
    desc: 'Click the microphone button or the Voice Help button in the sidebar. Speak your query — the system transcribes it and responds with text and audio.',
    examples: ['"What am I looking at?"\n"How many people are there?"'],
  },
  {
    icon: '⚙',
    title: 'Settings & API Key',
    desc: 'Go to Settings to configure your Gemini API key for natural-language responses, adjust confidence threshold, speech speed, and more.',
    examples: ['Get a free Gemini key at makersuite.google.com'],
  },
];

export default function Help() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <div className="page-header">
        <h1 className="page-title">Help & Guide</h1>
      </div>

      <div className="page-container" style={{ overflowY: 'auto' }}>
        <div style={{ marginBottom: 'var(--sp-4)' }}>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.7, maxWidth: 600 }}>
            VisionAid is a multimodal AI assistant that uses your camera to understand your surroundings. 
            Point your camera at anything and ask — by voice or text — what you see.
          </p>
        </div>

        <div className="help-grid">
          {HELP_ITEMS.map((item) => (
            <div className="help-card" key={item.title}>
              <div className="help-card-icon" style={{ fontSize: '1.2rem' }}>{item.icon}</div>
              <h3>{item.title}</h3>
              <p>{item.desc}</p>
              {item.examples && (
                <div style={{ marginTop: 'var(--sp-3)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {item.examples.map((ex, i) => (
                    <pre key={i} style={{
                      fontSize: '0.78rem', fontFamily: 'var(--font-mono)',
                      color: 'var(--accent-text)', background: 'var(--accent-glow)',
                      padding: '4px 8px', borderRadius: 4, whiteSpace: 'pre-wrap',
                    }}>{ex}</pre>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Quick reference */}
        <div className="settings-section" style={{ maxWidth: 600 }}>
          <div className="settings-section-header">Quick Voice Command Reference</div>
          <div style={{ padding: 'var(--sp-4) var(--sp-6)', display: 'flex', flexDirection: 'column', gap: 'var(--sp-2)' }}>
            {[
              ['What do you see?', 'Auto — objects + faces + currency'],
              ['Who is this?', 'Face recognition mode'],
              ['What currency is this?', 'Currency detection mode'],
              ['How many people are there?', 'Person count from face + object detection'],
              ['What objects are around me?', 'YOLO object detection'],
            ].map(([cmd, result]) => (
              <div key={cmd} style={{ display: 'flex', gap: 'var(--sp-4)', alignItems: 'baseline', fontSize: '0.875rem' }}>
                <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent)', minWidth: 200, flexShrink: 0 }}>"{cmd}"</span>
                <span style={{ color: 'var(--text-muted)' }}>→ {result}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
