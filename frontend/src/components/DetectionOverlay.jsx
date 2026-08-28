import React, { useEffect, useRef, useCallback } from 'react';

/**
 * DetectionOverlay — draws real bounding boxes on a canvas overlaid on the video.
 */

const COLORS = {
  object:   '#f5c518',
  face:     '#3b82f6',
  unknown:  '#9ca3af',
  currency: '#22c55e',
};

function drawBox(ctx, bbox, label, color, scaleX, scaleY) {
  const x1 = bbox.x1 * scaleX;
  const y1 = bbox.y1 * scaleY;
  const x2 = bbox.x2 * scaleX;
  const y2 = bbox.y2 * scaleY;
  const w  = x2 - x1;
  const h  = y2 - y1;

  if (w <= 0 || h <= 0) return;

  // Box border with corner accents
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x1, y1, w, h);

  // Label tag
  const fontSize = 12;
  ctx.font = `bold ${fontSize}px 'JetBrains Mono', monospace`;
  const textW = ctx.measureText(label).width;
  const labelH = fontSize + 8;
  const labelY = y1 > labelH + 2 ? y1 - labelH : y1;

  ctx.fillStyle = color;
  ctx.fillRect(x1 - 1, labelY, textW + 12, labelH);

  // Text inside label
  ctx.fillStyle = color === COLORS.face || color === COLORS.unknown ? '#ffffff' : '#0a0b0e';
  ctx.fillText(label, x1 + 6, labelY + fontSize - 1);
}

export default function DetectionOverlay({ result, videoRef }) {
  const canvasRef = useRef(null);
  const animRef = useRef(null);

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    const video = videoRef?.current;
    if (!canvas || !video) return;

    const displayW = video.clientWidth;
    const displayH = video.clientHeight;
    if (displayW === 0 || displayH === 0) return;

    if (canvas.width !== displayW || canvas.height !== displayH) {
      canvas.width = displayW;
      canvas.height = displayH;
    }

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, displayW, displayH);

    if (!result) return;

    const frameW = result.frame_width || video.videoWidth || 640;
    const frameH = result.frame_height || video.videoHeight || 480;

    const scaleX = displayW / frameW;
    const scaleY = displayH / frameH;

    // Draw detected objects
    (result.objects || []).forEach((obj) => {
      if (!obj.bbox) return;
      const label = `${obj.label.toUpperCase()} ${Math.round(obj.confidence * 100)}%`;
      drawBox(ctx, obj.bbox, label, COLORS.object, scaleX, scaleY);
    });

    // Draw detected faces
    (result.faces || []).forEach((face) => {
      if (!face.bbox) return;
      const color = face.is_known ? COLORS.face : COLORS.unknown;
      const label = `${face.name.toUpperCase()} ${Math.round(face.confidence * 100)}%`;
      drawBox(ctx, face.bbox, label, color, scaleX, scaleY);
    });

    // Draw detected currency (INR or USD)
    (result.currency || []).forEach((curr) => {
      if (!curr.bbox) return;
      const label = curr.raw_label || `${curr.currency_symbol}${curr.denomination} ${curr.currency_code}`;
      drawBox(ctx, curr.bbox, label, COLORS.currency, scaleX, scaleY);
    });
  }, [result, videoRef]);

  useEffect(() => {
    animRef.current = requestAnimationFrame(render);
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [render]);

  return (
    <canvas
      ref={canvasRef}
      className="camera-canvas"
      aria-hidden="true"
    />
  );
}
