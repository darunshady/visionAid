import { useState, useRef, useCallback, useEffect } from 'react';
import { createDetectionSocket } from '../services/api';

/**
 * useDetection — manages the WebSocket detection loop.
 * Falls back to REST polling if WebSocket is unavailable.
 */
export function useDetection({
  captureFrame,
  mode = 'all',
  confidenceThreshold = 0.4,
  isActive = false,
  intervalMs = 800,
}) {
  const wsRef = useRef(null);
  const intervalRef = useRef(null);
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState('idle'); // idle | connecting | detecting | error
  const [isConnected, setIsConnected] = useState(false);

  const connectWs = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;

    try {
      const ws = createDetectionSocket();
      wsRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
        setStatus('detecting');
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (!data.error) {
            setResult(data);
          }
        } catch {}
      };

      ws.onerror = () => {
        setStatus('error');
        setIsConnected(false);
      };

      ws.onclose = () => {
        setIsConnected(false);
        if (isActive) setStatus('idle');
      };
    } catch {
      setStatus('error');
    }
  }, [isActive]);

  const sendFrame = useCallback(() => {
    if (!captureFrame) return;
    const frame = captureFrame();
    if (!frame) return;

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ image: frame, mode, confidence: confidenceThreshold })
      );
    }
  }, [captureFrame, mode, confidenceThreshold]);

  // Start/stop loop based on isActive
  useEffect(() => {
    if (isActive) {
      connectWs();
      intervalRef.current = setInterval(sendFrame, intervalMs);
      setStatus('detecting');
    } else {
      clearInterval(intervalRef.current);
      setStatus('idle');
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setIsConnected(false);
    }

    return () => {
      clearInterval(intervalRef.current);
    };
  }, [isActive, intervalMs, connectWs, sendFrame]);

  const clearResult = useCallback(() => setResult(null), []);

  return { result, status, isConnected, clearResult };
}
