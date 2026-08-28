import React from 'react';
import { useVoice } from '../hooks/useVoice';

const MicIcon = ({ size = 22 }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width={size} height={size}>
    <rect x="9" y="2" width="6" height="11" rx="3" />
    <path d="M5 10a7 7 0 0014 0" />
    <line x1="12" y1="21" x2="12" y2="17" />
    <line x1="8" y1="21" x2="16" y2="21" />
  </svg>
);

const Waveform = () => (
  <div className="voice-waveform" aria-hidden="true">
    {[...Array(7)].map((_, i) => (
      <div key={i} className="waveform-bar" style={{ animationDelay: `${i * 0.08}s` }} />
    ))}
  </div>
);

export default function VoiceControl({
  onTranscript,
  responseText,
  status,
  onStatusChange,
  voiceOutputEnabled = true,
  speechRate = 1.0,
}) {
  const { isListening, isSpeaking, transcript, isSupported, startListening, stopListening, speak } =
    useVoice({
      onTranscript: (text) => {
        if (onTranscript) onTranscript(text);
      },
      speechRate,
    });

  // Speak the response text when it changes
  React.useEffect(() => {
    if (responseText && voiceOutputEnabled) {
      speak(responseText);
      if (onStatusChange) onStatusChange('speaking');
    }
  }, [responseText]);

  React.useEffect(() => {
    if (isSpeaking && onStatusChange) onStatusChange('speaking');
    else if (!isSpeaking && status === 'speaking' && onStatusChange) onStatusChange('idle');
  }, [isSpeaking]);

  const handleMicClick = () => {
    if (isListening) {
      stopListening();
      if (onStatusChange) onStatusChange('processing');
    } else {
      startListening();
      if (onStatusChange) onStatusChange('listening');
    }
  };

  return (
    <div className="voice-control" role="region" aria-label="Voice control">
      <button
        className={`voice-mic-btn ${isListening ? 'listening' : ''}`}
        onClick={handleMicClick}
        disabled={!isSupported}
        aria-label={isListening ? 'Stop listening' : 'Start voice input'}
        aria-pressed={isListening}
        id="voice-mic-btn"
        title={!isSupported ? 'Speech recognition not supported in this browser' : ''}
      >
        <MicIcon />
      </button>

      <div className="voice-text-area">
        <div className="voice-status-label">
          {isListening ? 'LISTENING' : isSpeaking ? 'SPEAKING' : status === 'processing' ? 'PROCESSING' : 'VOICE ASSISTANT'}
        </div>

        {isListening ? (
          <Waveform />
        ) : transcript ? (
          <div className="voice-transcript" title={transcript}>
            You asked: &quot;{transcript}&quot;
          </div>
        ) : (
          <div className="voice-transcript" style={{ opacity: 0.5 }}>
            {!isSupported
              ? 'Voice input not supported in this browser'
              : 'Press mic to ask a question...'}
          </div>
        )}
      </div>

      {responseText && (
        <button
          className="btn btn-outline btn-sm"
          onClick={() => speak(responseText)}
          aria-label="Replay response"
          title="Speak response again"
        >
          ▶ Replay
        </button>
      )}
    </div>
  );
}
