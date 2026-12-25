import React, { useEffect, useRef, useState } from 'react';
import type { TransportMode } from '../types';

export const POU_DARK_JOKES = [
  'Mido 1.80, leo literatura feminista y tomo matcha ozi ozi 🍵.',
  'Se fue la luz otra vez... tranquilo, al menos tus mensajes aquí siguen vivos, no como mi batería al 1%.',
  'El doctor me dijo que me quedan 3 meses de vida. Le pregunté si podía pagarle en cuotas y me dio 6 meses más.',
  '¿Cuál es la diferencia entre tu Wi-Fi y un fantasma? El fantasma al menos aparece de vez en cuando.',
  'Mi abuelo tenía el corazón de un león... y una prohibición permanente de volver al zoológico.',
  'La vida es como una caja de chocolates: dura mucho menos si eres diabético y la comes a escondidas.',
  'Dicen que el dinero no da la felicidad, pero prefiero llorar en un aire acondicionado cuando hay apagón.',
  '¿Por qué los cementerios tienen rejas? Porque la gente se muere por entrar.',
  'Hoy me levanté con ganas de trabajar... así que me volví a acostar hasta que se me pasara el susto.',
  'Mi ex me dijo que nunca encontraría a nadie como ella. Ojalá tenga razón, no quiero repetir la experiencia.',
  'Me dijeron "persigue tus sueños", así que apagué el despertador y seguí durmiendo.',
  'En mi casa siempre jugamos a las escondidas cuando se va la luz: el que pise un mueble pierde un dedo del pie.',
  'Doctor, ¿voy a vivir hasta los 90? — Depende, ¿fuma o toma? — No. — Entonces ¿para qué quiere vivir tanto?',
  'La paciencia es una virtud, excepto cuando esperas que vuelva la luz teniendo 2% de pila.',
  'No es que sea pesimista, es que soy optimista con demasiada experiencia en lunes.',
];

interface PouAssistantProps {
  hidden?: boolean;
  noAnim: boolean;
  inChatOffline: boolean;
  selectedTransport: TransportMode;
  bubbleSpeech: { text: string; showGuideBtn: boolean; seq: number } | null;
  onOpenSettings: () => void;
  onOpenOfflineModal: () => void;
  onHidePou?: () => void;
}

export const PouAssistant: React.FC<PouAssistantProps> = ({
  hidden = false,
  noAnim,
  inChatOffline,
  selectedTransport,
  bubbleSpeech,
  onOpenSettings,
  onOpenOfflineModal,
  onHidePou,
}) => {
  const [bubbleVisible, setBubbleVisible] = useState(false);
  const [bubbleText, setBubbleText] = useState(
    'Mido 1.80, leo literatura feminista y tomo matcha ozi ozi 🍵'
  );
  const [showGuideBtn, setShowGuideBtn] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [moodTitle, setMoodTitle] = useState('Siempre a tu servicio');
  const [answerText, setAnswerText] = useState('');
  const [talkingActive, setTalkingActive] = useState(false);
  const [mouthFrameOpen, setMouthFrameOpen] = useState(false);
  const [rickRollOpen, setRickRollOpen] = useState(false);

  const lastJokeIdxRef = useRef(-1);
  const tapCountRef = useRef(0);
  const mouthIntervalRef = useRef<number | null>(null);
  const mouthStopTimerRef = useRef<number | null>(null);
  const tipTimerRef = useRef<number | null>(null);

  // Draggable GPU translate3d offset
  const dockRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef({
    startX: 0,
    startY: 0,
    baseX: 0,
    baseY: 0,
    offsetX: 0,
    offsetY: 0,
    isDragging: false,
  });

  const getNextDarkJoke = () => {
    if (lastJokeIdxRef.current === -1) {
      lastJokeIdxRef.current = 0;
      return POU_DARK_JOKES[0];
    }
    let idx = Math.floor(Math.random() * POU_DARK_JOKES.length);
    if (idx === lastJokeIdxRef.current) idx = (idx + 1) % POU_DARK_JOKES.length;
    lastJokeIdxRef.current = idx;
    return POU_DARK_JOKES[idx];
  };

  const animateMouth = (durationMs = 1500) => {
    if (noAnim) return;
    if (mouthIntervalRef.current !== null) window.clearInterval(mouthIntervalRef.current);
    if (mouthStopTimerRef.current !== null) window.clearTimeout(mouthStopTimerRef.current);
    let open = true;
    setTalkingActive(true);
    setMouthFrameOpen(true);
    mouthIntervalRef.current = window.setInterval(() => {
      open = !open;
      setMouthFrameOpen(open);
    }, 150);
    mouthStopTimerRef.current = window.setTimeout(() => {
      if (mouthIntervalRef.current !== null) {
        window.clearInterval(mouthIntervalRef.current);
        mouthIntervalRef.current = null;
      }
      setTalkingActive(false);
      setMouthFrameOpen(false);
    }, durationMs);
  };

  const pouSay = (text: string, duration = 3800, guideBtn = false) => {
    setBubbleText(text);
    setShowGuideBtn(guideBtn);
    setBubbleVisible(true);
    animateMouth(Math.min(2200, Math.max(900, text.length * 26)));
    if (tipTimerRef.current !== null) window.clearTimeout(tipTimerRef.current);
    tipTimerRef.current = window.setTimeout(() => setBubbleVisible(false), duration);
  };

  useEffect(() => {
    if (!bubbleSpeech) return;
    pouSay(bubbleSpeech.text, 4400, bubbleSpeech.showGuideBtn);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bubbleSpeech?.seq]);

  useEffect(() => {
    return () => {
      if (mouthIntervalRef.current !== null) window.clearInterval(mouthIntervalRef.current);
      if (mouthStopTimerRef.current !== null) window.clearTimeout(mouthStopTimerRef.current);
      if (tipTimerRef.current !== null) window.clearTimeout(tipTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && rickRollOpen) {
        setRickRollOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rickRollOpen]);

  const registerPouTap = (): boolean => {
    const next = tapCountRef.current + 1;
    if (next >= 20) {
      tapCountRef.current = 0;
      setGuideOpen(false);
      setRickRollOpen(true);
      pouSay('¡Sorpresa x20! Nunca te voy a abandonar 🕺', 5000, false);
      return true;
    }
    tapCountRef.current = next;
    return false;
  };

  const tellDarkJokeInBubble = () => {
    if (registerPouTap()) return;
    const joke = getNextDarkJoke();
    pouSay(joke, 7500, true);
  };

  const openGuide = () => {
    setBubbleVisible(false);
    setAnswerText('');
    setGuideOpen(true);
    animateMouth(1200);
  };

  if (hidden) return null;

  const showOfflineShortcut = inChatOffline && selectedTransport !== 'internet';

  return (
    <>
      {/* FLOATING INTERACTIVE POU ASSISTANT */}
      <div ref={dockRef} className="pou-fab-dock">
        <div className={`pou-speech-bubble${bubbleVisible ? ' visible' : ''}`}>
          <div>{bubbleText}</div>
          {showGuideBtn && (
            <button
              className="pou-bubble-guide-btn"
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openGuide();
              }}
            >
              Abrir guía ›
            </button>
          )}
        </div>

        <button
          className={`pou-orb-btn${talkingActive ? ' talking' : ''}${
            mouthFrameOpen ? ' pou-talking' : ''
          }`}
          type="button"
          aria-label="Asistente interactivo Pou"
          onPointerDown={(e) => {
            const st = dragStateRef.current;
            st.isDragging = false;
            st.startX = e.clientX;
            st.startY = e.clientY;
            st.baseX = st.offsetX;
            st.baseY = st.offsetY;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const st = dragStateRef.current;
            const dx = e.clientX - st.startX;
            const dy = e.clientY - st.startY;
            if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
              st.isDragging = true;
              st.offsetX = Math.max(-(window.innerWidth - 88), Math.min(8, st.baseX + dx));
              st.offsetY = Math.max(-(window.innerHeight - 150), Math.min(56, st.baseY + dy));
              if (dockRef.current) {
                dockRef.current.style.transform = `translate3d(${st.offsetX}px, ${st.offsetY}px, 0)`;
              }
            }
          }}
          onPointerUp={(e) => {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            if (!dragStateRef.current.isDragging) {
              tellDarkJokeInBubble();
            }
          }}
        >
          <img className="pou-char-img idle-frame" src="/pou_idle.png" alt="Pou asistente" />
          <img
            className="pou-char-img talk-frame"
            src="/pou_talk.png"
            alt=""
            aria-hidden="true"
          />
        </button>
      </div>

      {/* POU INTERACTIVE GUIDE MODAL */}
      <div
        className={`overlay-backdrop${guideOpen ? ' open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Guía de Pou"
        onClick={(e) => {
          if (e.target === e.currentTarget) setGuideOpen(false);
        }}
      >
        <div className="glass-sheet-card">
          <div className="sheet-header">
            <h2 className="sheet-title">Pou · Tu Guía</h2>
            <button
              className="icon-circle-btn glass-interactive"
              type="button"
              aria-label="Cerrar"
              onClick={() => setGuideOpen(false)}
            >
              <svg viewBox="0 0 24 24">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div className="pou-hero-stage">
            <div
              className={`pou-hero-avatar${mouthFrameOpen ? ' pou-talking' : ''}`}
              title="Tócame"
              onClick={() => {
                if (registerPouTap()) return;
                setMoodTitle('Humor negro de Pou');
                setAnswerText(getNextDarkJoke());
                animateMouth(1600);
              }}
            >
              <img className="pou-char-img idle-frame" src="/pou_idle.png" alt="Pou" />
              <img className="pou-char-img talk-frame" src="/pou_talk.png" alt="" aria-hidden="true" />
            </div>
            <div className="pou-hero-text">
              <h3>{moodTitle}</h3>
              <p>Tócame para un chiste de humor negro o elige una ayuda abajo.</p>
            </div>
          </div>

          {answerText && <div className="pou-guide-answer">{answerText}</div>}

          <div className="pou-guide-chips">
            <button
              type="button"
              className="pou-guide-btn glass-interactive"
              onClick={() => {
                setMoodTitle('Datos de Pou');
                setAnswerText('Mido 1.80, leo literatura feminista y tomo matcha ozi ozi 🍵.');
                animateMouth(1600);
              }}
            >
              <span>Preséntate, Pou</span>
              <span>›</span>
            </button>

            <button
              type="button"
              className="pou-guide-btn glass-interactive"
              onClick={() => {
                setMoodTitle('Humor negro de Pou');
                setAnswerText(getNextDarkJoke());
                animateMouth(1600);
              }}
            >
              <span>Contar chiste de humor negro</span>
              <span>›</span>
            </button>

            <button
              type="button"
              className="pou-guide-btn glass-interactive"
              onClick={() => {
                setAnswerText(
                  'Elige Online, Bluetooth o Hotspot, pon tu nombre y un código como "sala123".'
                );
                animateMouth(1400);
              }}
            >
              <span>¿Cómo entrar Online o por Hotspot?</span>
              <span>›</span>
            </button>

            <button
              type="button"
              className="pou-guide-btn glass-interactive"
              onClick={() => {
                setAnswerText(
                  'En el chat toca el ícono de carita para abrir Stickers y pulsa "+ Crear Sticker". Tu perfil (banner y foto) funciona sin internet.'
                );
                animateMouth(1400);
              }}
            >
              <span>Crear stickers y personalizar mi perfil</span>
              <span>›</span>
            </button>

            <button
              type="button"
              className="pou-guide-btn glass-interactive"
              onClick={() => {
                setAnswerText(
                  'Abre Configuración (engranaje) y pulsa "Ultra Rápido" en Ajustes Gráficos para eliminar todo el lag.'
                );
                animateMouth(1400);
              }}
            >
              <span>Optimizar para celular gama baja</span>
              <span>›</span>
            </button>

            <button
              type="button"
              className="pou-guide-btn glass-interactive"
              onClick={() => {
                setGuideOpen(false);
                onOpenSettings();
              }}
            >
              <span>Abrir Configuración y Temas</span>
              <span>›</span>
            </button>

            {showOfflineShortcut && (
              <button
                type="button"
                className="pou-guide-btn glass-interactive"
                onClick={() => {
                  setGuideOpen(false);
                  onOpenOfflineModal();
                }}
              >
                <span>Abrir conexión Bluetooth / Hotspot</span>
                <span>›</span>
              </button>
            )}

            {onHidePou && (
              <button
                type="button"
                className="pou-guide-btn glass-interactive"
                onClick={() => {
                  setGuideOpen(false);
                  onHidePou();
                }}
              >
                <span>Ocultar a Pou (puedes mostrarlo en el menú ⋮)</span>
                <span>›</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* POU 20-TAP RICK ROLL EASTER EGG MODAL */}
      <div
        className={`overlay-backdrop${rickRollOpen ? ' open' : ''}`}
        style={{ zIndex: 80 }}
        role="dialog"
        aria-modal="true"
        aria-label="Sorpresa de Pou"
        onClick={(e) => {
          if (e.target === e.currentTarget) setRickRollOpen(false);
        }}
      >
        <div className="glass-sheet-card" style={{ maxWidth: '460px' }}>
          <div className="sheet-header">
            <h2 className="sheet-title">Pou · Sorpresa #20</h2>
            <button
              className="icon-circle-btn glass-interactive"
              type="button"
              aria-label="Cerrar"
              onClick={() => setRickRollOpen(false)}
            >
              <svg viewBox="0 0 24 24">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div className="offline-status-box">
            Tocaste a Pou 20 veces seguidas. Never Gonna Give You Up.
          </div>

          <div
            style={{
              position: 'relative',
              width: '100%',
              paddingTop: '56.25%',
              borderRadius: '18px',
              overflow: 'hidden',
              background: '#050505',
              border: '1px solid var(--glass-border)',
            }}
          >
            {rickRollOpen && (
              <iframe
                src="https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0"
                title="Rick Roll"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  border: 0,
                }}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            )}
          </div>

          <div className="offline-btn-row">
            <button
              type="button"
              className="btn-glass-action glass-interactive"
              onClick={() => setRickRollOpen(false)}
            >
              Cerrar
            </button>
            <a
              href="https://www.youtube.com/watch?v=dQw4w9WgXcQ"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-glass-action primary glass-interactive"
            >
              Abrir video
            </a>
          </div>
        </div>
      </div>
    </>
  );
};
