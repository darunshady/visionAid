import React from 'react';

/**
 * ResultPanel — shows detection results: objects, faces, or currency.
 * Updates dynamically from actual CV backend results.
 */

function ObjectResults({ objects }) {
  if (!objects || objects.length === 0) {
    return <p className="result-empty">No objects detected</p>;
  }

  // Count by label
  const counts = {};
  const maxConf = {};
  objects.forEach((o) => {
    const label = o.label.toLowerCase();
    counts[label] = (counts[label] || 0) + 1;
    maxConf[label] = Math.max(maxConf[label] || 0, o.confidence);
  });

  return (
    <>
      {Object.entries(counts).map(([label, count]) => (
        <div className="result-item" key={label}>
          <span className="result-item-label">{label}</span>
          <span style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span className="result-item-count">× {count}</span>
            <span className="result-confidence">{Math.round(maxConf[label] * 100)}%</span>
          </span>
        </div>
      ))}
    </>
  );
}

function FaceResults({ faces }) {
  if (!faces || faces.length === 0) {
    return <p className="result-empty">No faces detected</p>;
  }
  return (
    <>
      {faces.map((face, idx) => (
        <div className="result-item" key={idx}>
          <span className="result-item-label" style={{ color: face.is_known ? 'var(--text-primary)' : 'var(--text-muted)' }}>
            {face.name}
          </span>
          <span
            className={`conf-badge ${face.confidence >= 0.75 ? 'high' : face.confidence >= 0.5 ? 'medium' : 'low'}`}
          >
            {Math.round(face.confidence * 100)}%
          </span>
        </div>
      ))}
    </>
  );
}

function CurrencyResult({ currency }) {
  if (!currency || currency.length === 0) {
    return (
      <div className="result-panel">
        <div className="result-section">
          <div className="result-label">DETECTED VALUE</div>
          <p className="result-empty">No currency detected</p>
        </div>
      </div>
    );
  }

  const c = currency[0];
  return (
    <div className="result-panel">
      <div className="result-section">
        <div className="result-label">DETECTED VALUE</div>
        <div className="result-value-large">
          {c.currency_symbol}{c.denomination} {c.currency_code}
        </div>
      </div>
      <div className="result-divider" />
      <div className="result-section">
        <div className="result-label">CONFIDENCE</div>
        <div style={{ fontSize: '1.8rem', fontWeight: 700, color: 'var(--accent)' }}>
          {Math.round(c.confidence * 100)}%
        </div>
      </div>
    </div>
  );
}

export default function ResultPanel({ result, mode }) {
  if (!result) {
    return (
      <div className="result-panel">
        <div className="result-section">
          <div className="result-label">AWAITING DETECTION</div>
          <p className="result-empty">Start the camera and run a scan to see results.</p>
        </div>
      </div>
    );
  }

  const { objects = [], faces = [], currency = [] } = result;

  // Currency mode
  if (mode === 'currency') {
    return <CurrencyResult currency={currency} />;
  }

  // Face mode
  if (mode === 'faces' || mode === 'face') {
    return (
      <div className="result-panel">
        <div className="result-section">
          <div className="result-label">IDENTIFIED PEOPLE</div>
          <FaceResults faces={faces} />
        </div>
      </div>
    );
  }

  // Objects or all
  return (
    <div className="result-panel" style={{ flexDirection: 'column', gap: 'var(--sp-4)' }}>
      {(faces.length > 0) && (
        <div className="result-section">
          <div className="result-label">IDENTIFIED PEOPLE</div>
          <FaceResults faces={faces} />
        </div>
      )}
      {(currency.length > 0) && (
        <>
          {faces.length > 0 && <div className="result-divider" style={{ width: '100%', height: '1px', background: 'var(--border-subtle)' }} />}
          <div className="result-section">
            <div className="result-label">DETECTED CURRENCY</div>
            <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--accent)' }}>
              {currency[0].currency_symbol}{currency[0].denomination} {currency[0].currency_code}
            </div>
          </div>
        </>
      )}
      <div className="result-section">
        <div className="result-label">DETECTED OBJECTS</div>
        <ObjectResults objects={objects} />
      </div>
    </div>
  );
}
