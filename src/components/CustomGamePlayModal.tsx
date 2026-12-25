import React, { useEffect, useState } from 'react';
import type { WorkshopGameItem } from '../types';
import { playGameLoseSound, playGameWinSound } from '../utils/gameAudio';
import { useLandscapeLock } from '../utils/useLandscapeLock';

interface CustomGamePlayModalProps {
  game: WorkshopGameItem | null;
  canShareToChat: boolean;
  onClose: () => void;
  onShareTextToChat: (text: string) => void;
}

export const CustomGamePlayModal: React.FC<CustomGamePlayModalProps> = ({
  game,
  canShareToChat,
  onClose,
  onShareTextToChat,
}) => {
  const { isPortrait, forceCssLandscape, toggleCssRotation, landscapeClass } = useLandscapeLock(Boolean(game));
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [guess, setGuess] = useState('');
  const [wordFeedback, setWordFeedback] = useState('');
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    setIdx(0);
    setScore(0);
    setPicked(null);
    setGuess('');
    setWordFeedback('');
    setRevealed(false);
  }, [game?.id]);

  if (!game) return null;

  const triviaList = game.triviaQuestions || [];
  const promptList = game.prompts || [];
  const wordList = game.words || [];

  return (
    <div
      className={`overlay-backdrop open game-landscape-backdrop${landscapeClass}`}
      role="dialog"
      aria-modal="true"
      aria-label={game.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-sheet-card game-landscape-card" style={{ maxWidth: '620px' }}>
        <div className="sheet-header">
          <div>
            <h2 className="sheet-title">{game.title}</h2>
            <p className="sheet-subtitle">Por {game.authorName}</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {isPortrait && (
              <button
                className="icon-circle-btn glass-interactive"
                type="button"
                aria-label={forceCssLandscape ? 'Cambiar a vertical' : 'Girar horizontal'}
                title={forceCssLandscape ? 'Horizontal activo' : 'Girar horizontal'}
                onClick={toggleCssRotation}
              >
                <span style={{ fontSize: '0.95rem', fontWeight: 700 }}>↻</span>
              </button>
            )}
            <button
              className="icon-circle-btn glass-interactive"
              type="button"
              aria-label="Cerrar"
              onClick={onClose}
            >
              <svg viewBox="0 0 24 24">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* TRIVIA */}
        {game.template === 'trivia' && triviaList.length > 0 && (() => {
          const done = idx >= triviaList.length;
          if (done) {
            return (
              <div className="ws-play-box">
                <div className="ws-play-big">{score} / {triviaList.length}</div>
                <p>¡Trivia completada!</p>
                <div className="offline-btn-row">
                  <button
                    type="button"
                    className="btn-glass-action glass-interactive"
                    onClick={() => {
                      setIdx(0);
                      setScore(0);
                      setPicked(null);
                    }}
                  >
                    Rejugar
                  </button>
                  {canShareToChat && (
                    <button
                      type="button"
                      className="btn-glass-action primary glass-interactive"
                      onClick={() => {
                        onShareTextToChat(`🏆 Saqué ${score}/${triviaList.length} en "${game.title}"!`);
                        onClose();
                      }}
                    >
                      Enviar al chat
                    </button>
                  )}
                </div>
              </div>
            );
          }
          const cur = triviaList[idx];
          return (
            <div className="ws-play-box">
              <div className="ws-play-meta">
                <span>Pregunta {idx + 1}/{triviaList.length}</span>
                <span>Puntos: {score}</span>
              </div>
              <h3 className="ws-play-question">{cur.q}</h3>
              <div className="ws-play-options">
                {cur.options.map((opt, i) => {
                  let cls = 'ws-play-opt';
                  if (picked !== null) {
                    if (i === cur.correctIdx) cls += ' correct';
                    else if (i === picked) cls += ' wrong';
                  }
                  return (
                    <button
                      key={i}
                      type="button"
                      className={cls}
                      disabled={picked !== null}
                      onClick={() => {
                        setPicked(i);
                        if (i === cur.correctIdx) {
                          setScore((s) => s + 1);
                          playGameWinSound();
                        } else {
                          playGameLoseSound();
                        }
                      }}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              {picked !== null && (
                <button
                  type="button"
                  className="btn-glass-action primary glass-interactive"
                  onClick={() => {
                    setIdx((n) => n + 1);
                    setPicked(null);
                  }}
                >
                  {idx + 1 >= triviaList.length ? 'Ver resultado' : 'Siguiente pregunta'}
                </button>
              )}
            </div>
          );
        })()}

        {/* TRUTH OR DARE */}
        {game.template === 'truth_dare' && promptList.length > 0 && (
          <div className="ws-play-box">
            <div className="ws-play-meta">
              <span>Carta {idx + 1}/{promptList.length}</span>
            </div>
            <div className="ws-prompt-card">{promptList[idx % promptList.length]}</div>
            <div className="offline-btn-row">
              <button
                type="button"
                className="btn-glass-action glass-interactive"
                onClick={() => setIdx((n) => (n + 1) % promptList.length)}
              >
                Siguiente carta
              </button>
              {canShareToChat && (
                <button
                  type="button"
                  className="btn-glass-action primary glass-interactive"
                  onClick={() => {
                    onShareTextToChat(`🎲 ${game.title}: ${promptList[idx % promptList.length]}`);
                    onClose();
                  }}
                >
                  Mandar al chat
                </button>
              )}
            </div>
          </div>
        )}

        {/* WORD GUESS */}
        {game.template === 'word_guess' && wordList.length > 0 && (() => {
          const cur = wordList[idx % wordList.length];
          const masked = revealed
            ? cur.word
            : cur.word.split('').map((ch, i) => (i === 0 ? ch : '•')).join(' ');
          return (
            <div className="ws-play-box">
              <div className="ws-play-meta">
                <span>Palabra {(idx % wordList.length) + 1}/{wordList.length}</span>
                <span>Aciertos: {score}</span>
              </div>
              <div className="ws-play-big" style={{ letterSpacing: '0.18em' }}>{masked}</div>
              <p className="sheet-subtitle">Pista: {cur.hint}</p>
              <input
                className="glass-input"
                placeholder="Escribe tu respuesta…"
                value={guess}
                onChange={(e) => setGuess(e.target.value.toUpperCase())}
              />
              {wordFeedback && <p className="ws-word-feedback">{wordFeedback}</p>}
              <div className="offline-btn-row">
                <button
                  type="button"
                  className="btn-glass-action primary glass-interactive"
                  onClick={() => {
                    if (guess.trim() === cur.word.toUpperCase()) {
                      setScore((s) => s + 1);
                      setRevealed(true);
                      setWordFeedback('¡Correcto! 🎉');
                      playGameWinSound();
                    } else {
                      setWordFeedback('Intenta otra vez');
                      playGameLoseSound();
                    }
                  }}
                >
                  Comprobar
                </button>
                <button
                  type="button"
                  className="btn-glass-action glass-interactive"
                  onClick={() => {
                    setIdx((n) => (n + 1) % wordList.length);
                    setGuess('');
                    setRevealed(false);
                    setWordFeedback('');
                  }}
                >
                  Siguiente
                </button>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
