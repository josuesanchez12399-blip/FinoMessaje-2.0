import React, { useEffect, useState } from 'react';

interface IntroSplashProps {
  noAnim?: boolean;
  onFinish: () => void;
}

export const IntroSplash: React.FC<IntroSplashProps> = ({ noAnim = false, onFinish }) => {
  const [phase, setPhase] = useState<'enter' | 'exit' | 'done'>(noAnim ? 'done' : 'enter');

  useEffect(() => {
    if (noAnim) {
      onFinish();
      return;
    }
    const exitTimer = window.setTimeout(() => setPhase('exit'), 1150);
    const doneTimer = window.setTimeout(() => {
      setPhase('done');
      onFinish();
    }, 1580);
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [noAnim, onFinish]);

  if (phase === 'done') return null;

  const handleSkip = () => {
    if (phase === 'exit') return;
    setPhase('exit');
    window.setTimeout(() => {
      setPhase('done');
      onFinish();
    }, 280);
  };

  return (
    <div
      className={`intro-splash${phase === 'exit' ? ' intro-exit' : ''}`}
      role="presentation"
      onClick={handleSkip}
    >
      <div className="intro-content">
        <div className="intro-logo-wrap">
          <span className="intro-aura-glow" aria-hidden="true" />
          <span className="intro-pulse-ring" aria-hidden="true" />
          <div className="intro-logo-badge fino-app-icon-box">
            <img
              src="/assets/aistudio/.trashed-1800746653-585162_aa1d13f4.png"
              alt="FinoMessage"
              className="fino-app-icon-img"
            />
          </div>
        </div>

        <h1 className="intro-title">FinoMessage</h1>
        <p className="intro-tagline">Minimalist · Liquid Glass</p>

        <div className="intro-progress-track" aria-hidden="true">
          <div className="intro-progress-bar" />
        </div>
      </div>

      <div className="intro-footer">
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.9">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
        <span>Conexión directa · Online y Offline</span>
      </div>
    </div>
  );
};
