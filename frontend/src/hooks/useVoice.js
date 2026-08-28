import { useState, useRef, useCallback, useEffect } from 'react';

/**
 * useVoice — Web Speech API wrapper for STT and TTS.
 * Fixes microphone premature stop by keeping a persistent recognition instance.
 * Automatically handles Hindi, Tamil, and English speech synthesis.
 */
export function useVoice({ onTranscript, language = 'en-US', speechRate = 1.0 } = {}) {
  const recognitionRef = useRef(null);
  const synthRef = useRef(window.speechSynthesis);
  const onTranscriptRef = useRef(onTranscript);

  // Keep callback ref updated on every render without tearing down recognition
  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [isSupported, setIsSupported] = useState(false);

  // Initialize SpeechRecognition once
  useEffect(() => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setIsSupported(false);
      return;
    }

    setIsSupported(true);
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    // Allow recognizing English, Hindi, and Tamil input
    recognition.lang = language || 'en-US';

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      let interim = '';
      let final = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const text = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          final += text;
        } else {
          interim += text;
        }
      }
      const current = final || interim;
      setTranscript(current);
      if (final && onTranscriptRef.current) {
        onTranscriptRef.current(final.trim());
      }
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognition.onerror = (event) => {
      console.warn('Speech recognition event:', event.error);
      setIsListening(false);
    };

    recognitionRef.current = recognition;

    return () => {
      try {
        recognition.abort();
      } catch {}
    };
  }, [language]);

  const startListening = useCallback(() => {
    if (!recognitionRef.current) return;
    try {
      setTranscript('');
      recognitionRef.current.start();
      setIsListening(true);
    } catch (err) {
      // If already started or browser throws, reset state
      console.warn('Could not start recognition:', err);
      try {
        recognitionRef.current.abort();
        setTimeout(() => {
          try {
            recognitionRef.current.start();
            setIsListening(true);
          } catch {}
        }, 100);
      } catch {}
    }
  }, []);

  const stopListening = useCallback(() => {
    if (!recognitionRef.current) return;
    try {
      recognitionRef.current.stop();
    } catch {}
    setIsListening(false);
  }, []);

  const speak = useCallback((text, rate = speechRate) => {
    if (!synthRef.current || !text) return;
    synthRef.current.cancel();

    // Check script for natural language TTS routing
    const isTamil = /[\u0B80-\u0BD7]/.test(text);
    const isHindi = /[\u0900-\u097F]/.test(text);
    const targetLang = isTamil ? 'ta-IN' : isHindi ? 'hi-IN' : 'en-US';

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = targetLang;
    utterance.rate = rate;
    utterance.pitch = 1.0;

    try {
      const voices = synthRef.current.getVoices() || [];
      if (isTamil) {
        const tamilVoice = voices.find(
          (v) => v.lang.startsWith('ta') || v.name.toLowerCase().includes('tamil') || v.name.toLowerCase().includes('valluvar')
        );
        if (tamilVoice) utterance.voice = tamilVoice;
      } else if (isHindi) {
        const hindiVoice = voices.find(
          (v) => v.lang.startsWith('hi') || v.name.toLowerCase().includes('hindi') || v.name.toLowerCase().includes('lekha')
        );
        if (hindiVoice) utterance.voice = hindiVoice;
      }
    } catch {}

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    synthRef.current.speak(utterance);
  }, [speechRate]);

  const cancelSpeech = useCallback(() => {
    if (synthRef.current) {
      synthRef.current.cancel();
      setIsSpeaking(false);
    }
  }, []);

  return {
    isListening,
    isSpeaking,
    transcript,
    isSupported,
    startListening,
    stopListening,
    speak,
    cancelSpeech,
  };
}
