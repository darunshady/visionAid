import { useState, useRef, useCallback, useEffect } from 'react';

/**
 * useCamera — manages webcam stream and reliable frame capture.
 */
export function useCamera() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const captureCanvasRef = useRef(null);

  const [isActive, setIsActive] = useState(false);
  const [error, setError] = useState(null);
  const [devices, setDevices] = useState([]);
  const [currentDeviceId, setCurrentDeviceId] = useState(null);

  // Enumerate available cameras
  const refreshDevices = useCallback(async () => {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const cams = all.filter((d) => d.kind === 'videoinput');
      setDevices(cams);
    } catch {
      // ignore
    }
  }, []);

  const startCamera = useCallback(async (deviceId = null) => {
    try {
      setError(null);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }

      const constraints = {
        video: deviceId
          ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          videoRef.current?.play().catch(() => {});
        };
        try {
          await videoRef.current.play();
        } catch {}
      }

      const track = stream.getVideoTracks()[0];
      const settings = track ? track.getSettings() : {};
      setCurrentDeviceId(settings.deviceId || deviceId);
      setIsActive(true);
      await refreshDevices();
    } catch (err) {
      console.error('startCamera error:', err);
      const msg =
        err.name === 'NotAllowedError'
          ? 'Camera permission denied. Please allow camera access.'
          : err.name === 'NotFoundError'
          ? 'No camera found. Please connect a webcam.'
          : `Camera error: ${err.message}`;
      setError(msg);
      setIsActive(false);
    }
  }, [refreshDevices]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsActive(false);
  }, []);

  // Frame capture using a private dedicated offscreen canvas
  const captureFrame = useCallback((quality = 0.85) => {
    const video = videoRef.current;
    if (!video) return null;

    const w = video.videoWidth > 0 ? video.videoWidth : 640;
    const h = video.videoHeight > 0 ? video.videoHeight : 480;

    if (!captureCanvasRef.current) {
      captureCanvasRef.current = document.createElement('canvas');
    }

    const canvas = captureCanvasRef.current;
    canvas.width = w;
    canvas.height = h;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    try {
      ctx.drawImage(video, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (!dataUrl || !dataUrl.includes(',')) return null;
      return dataUrl.split(',')[1];
    } catch (err) {
      console.warn('captureFrame error:', err);
      return null;
    }
  }, []);

  const switchCamera = useCallback(async (deviceId) => {
    await startCamera(deviceId);
  }, [startCamera]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  return {
    videoRef,
    isActive,
    error,
    devices,
    currentDeviceId,
    startCamera,
    stopCamera,
    captureFrame,
    switchCamera,
    refreshDevices,
  };
}
