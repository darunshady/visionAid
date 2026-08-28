import React, { useState, useCallback } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import Home from './pages/Home';
import Settings from './pages/Settings';
import Help from './pages/Help';
import './index.css';

export default function App() {
  const [isListening, setIsListening] = useState(false);
  const [voiceActive, setVoiceActive] = useState(true);

  const handleVoiceHelp = useCallback(() => {
    setIsListening((prev) => !prev);
  }, []);

  return (
    <BrowserRouter>
      <div className="app-layout">
        <Sidebar
          onVoiceHelp={handleVoiceHelp}
          isListening={isListening}
          voiceActive={voiceActive}
        />
        <main className="main-content">
          <Routes>
            <Route path="/" element={<Home isVoiceListeningGlobal={isListening} onVoiceListeningChange={setIsListening} />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/help" element={<Help />} />
            {/* Redirect legacy individual mode routes to the unified Assistant home */}
            <Route path="/face" element={<Navigate to="/" replace />} />
            <Route path="/currency" element={<Navigate to="/" replace />} />
            <Route path="/objects" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}
