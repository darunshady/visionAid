import axios from 'axios';

const BASE_URL = 'http://localhost:8000';

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 45000,
});

// ── Detection ──────────────────────────────────────────────

export const detectObjects = (image, confidenceThreshold = 0.4) =>
  api.post('/api/detect/objects', { image, mode: 'objects', confidence_threshold: confidenceThreshold });

export const detectFaces = (image, confidenceThreshold = 0.4) =>
  api.post('/api/detect/faces', { image, mode: 'faces', confidence_threshold: confidenceThreshold });

export const detectCurrency = (image, confidenceThreshold = 0.4) =>
  api.post('/api/detect/currency', { image, mode: 'currency', confidence_threshold: confidenceThreshold });

export const detectAll = (image, confidenceThreshold = 0.4) =>
  api.post('/api/detect/all', { image, mode: 'all', confidence_threshold: confidenceThreshold });

// ── Face Enrollment ────────────────────────────────────────

export const enrollFace = (name, images) =>
  api.post('/api/face/enroll', { name, images });

export const getKnownFaces = () =>
  api.get('/api/face/known');

export const deleteKnownFace = (name) =>
  api.delete(`/api/face/known/${encodeURIComponent(name)}`);

// ── NL Query ──────────────────────────────────────────────

export const sendQuery = (image, query, mode = 'auto', confidenceThreshold = 0.4) =>
  api.post('/api/query', {
    image,
    query,
    mode,
    confidence_threshold: confidenceThreshold,
  });

// ── Settings ──────────────────────────────────────────────

export const getSettings = () =>
  api.get('/api/settings');

export const updateSettings = (settings) =>
  api.post('/api/settings', settings);

// ── Health ────────────────────────────────────────────────

export const healthCheck = () =>
  api.get('/api/health');

// ── WebSocket helper ──────────────────────────────────────

export const createDetectionSocket = () => {
  const wsUrl = 'ws://localhost:8000/ws/detection';
  return new WebSocket(wsUrl);
};

export default api;
