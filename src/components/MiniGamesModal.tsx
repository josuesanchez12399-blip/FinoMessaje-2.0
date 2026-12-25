import React, { useEffect, useMemo, useState } from 'react';
import type {
  MemoryCard,
  MiniGameId,
  MiniGameMatch,
  MiniGameRole,
  ProfileData,
  RpsChoice,
} from '../types';
import { CLIENT_ID } from '../utils/media';
import { useLandscapeLock } from '../utils/useLandscapeLock';

const MEMORY_SYMBOLS = ['⚡', '🔥', '💎', '🌙', '🎯', '🚀', '🍀', '⭐'];

export function createMemoryDeck(): MemoryCard[] {
  const pool = [...MEMORY_SYMBOLS, ...MEMORY_SYMBOLS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.map((symbol) => ({ symbol, matchedBy: null }));
}

export const MINI_GAME_CATALOG: {
  id: MiniGameId;
  title: string;
  subtitle: string;
  rules: string;
  badge?: string;
}[] = [
  {
    id: 'kart3d',
    title: 'Turbo Kart 3D',
    subtitle: 'Carreras 3D estilo Mario Kart · 3 vueltas',
    rules: 'Derrapa, usa turbos, recoge cajas con ítems (Turbo, Plátano, EMP) y cruza primero la meta.',
    badge: 'NUEVO 3D',
  },
  {
    id: 'tictactoe',
    title: 'Tres en Raya',
    subtitle: 'Tablero 3 × 3 · Clásico rápido',
    rules: 'Alinea 3 símbolos iguales (X u O) en fila, columna o diagonal.',
  },
  {
    id: 'connect4',
    title: 'Conecta 4',
    subtitle: 'Tablero 7 × 6 · Estrategia vertical',
    rules: 'Deja caer fichas por columnas y conecta 4 seguidas antes que tu compañero.',
  },
  {
    id: 'rps',
    title: 'Piedra, Papel o Tijera',
    subtitle: 'Al mejor de 5 · Elección secreta',
    rules: 'Elijan en secreto al mismo tiempo. El primero en ganar 3 rondas se lleva la partida.',
  },
  {
    id: 'memory',
    title: 'Memoria (Pares)',
    subtitle: 'Tablero 4 × 4 · Encuentra parejas',
    rules: 'Voltea dos cartas por turno. Si coinciden, sumas punto y repites turno.',
    badge: 'NUEVO',
  },
  {
    id: 'reaction',
    title: 'Duelo de Reflejos',
    subtitle: 'Al mejor de 5 · Velocidad pura',
    rules: 'Espera la señal verde ¡YA! y toca antes que tu rival. Tocar antes es falta.',
    badge: 'NUEVO',
  },
];

export function getMiniGameTitle(gameId: MiniGameId): string {
  return MINI_GAME_CATALOG.find((g) => g.id === gameId)?.title || 'Minijuego';
}

export function createInitialMatch(params: {
  room: string;
  gameId: MiniGameId;
  hostId: string;
  hostName: string;
  guestId?: string;
  guestName?: string;
  matchId?: string;
  scores?: { host: number; guest: number; draws: number };
  round?: number;
  starter?: MiniGameRole;
  status?: MiniGameMatch['status'];
  seq?: number;
}): MiniGameMatch {
  const starter = params.starter || 'host';
  return {
    matchId: params.matchId || `gm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    room: params.room,
    gameId: params.gameId,
    hostId: params.hostId,
    hostName: params.hostName || 'Anfitrión',
    guestId: params.guestId || '',
    guestName: params.guestName || 'Compañero',
    status: params.status || 'INVITED',
    seq: params.seq ?? 1,
    round: params.round ?? 1,
    turn: starter,
    starter,
    winner: null,
    winCells: [],
    scores: params.scores || { host: 0, guest: 0, draws: 0 },
    tttBoard: Array<MiniGameRole | null>(9).fill(null),
    c4Board: Array<MiniGameRole | null>(42).fill(null),
    rpsHostPick: null,
    rpsGuestPick: null,
    rpsRoundWinner: null,
    rpsResolvedRound: 0,
    memoryBoard: params.gameId === 'memory' ? createMemoryDeck() : undefined,
    memoryRevealed: [],
    memoryPairs: { host: 0, guest: 0 },
    reactionPhase: 'wait',
    reactionGoAt: 0,
    reactionHostMs: null,
    reactionGuestMs: null,
    reactionHostFoul: false,
    reactionGuestFoul: false,
    kartHostMs: null,
    kartGuestMs: null,
  };
}

export function checkTttWinner(board: (MiniGameRole | null)[]): {
  winner: MiniGameRole | 'draw' | null;
  winCells: number[];
} {
  const lines = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];
  for (const [a, b, c] of lines) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], winCells: [a, b, c] };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'draw', winCells: [] };
  }
  return { winner: null, winCells: [] };
}

export function dropC4Row(board: (MiniGameRole | null)[], col: number): number {
  if (col < 0 || col >= 7) return -1;
  for (let row = 5; row >= 0; row--) {
    if (board[row * 7 + col] === null) return row;
  }
  return -1;
}

export function checkC4Winner(board: (MiniGameRole | null)[]): {
  winner: MiniGameRole | 'draw' | null;
  winCells: number[];
} {
  const rows = 6;
  const cols = 7;
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const player = board[r * cols + c];
      if (!player) continue;
      for (const [dr, dc] of dirs) {
        const cells = [r * cols + c];
        let matched = true;
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || board[nr * cols + nc] !== player) {
            matched = false;
            break;
          }
          cells.push(nr * cols + nc);
        }
        if (matched) {
          return { winner: player, winCells: cells };
        }
      }
    }
  }

  if (board.every((cell) => cell !== null)) {
    return { winner: 'draw', winCells: [] };
  }
  return { winner: null, winCells: [] };
}

export function resolveRpsRound(
  hostPick: RpsChoice,
  guestPick: RpsChoice
): MiniGameRole | 'draw' {
  if (hostPick === guestPick) return 'draw';
  if (
    (hostPick === 'rock' && guestPick === 'scissors') ||
    (hostPick === 'paper' && guestPick === 'rock') ||
    (hostPick === 'scissors' && guestPick === 'paper')
  ) {
    return 'host';
  }
  return 'guest';
}

const RPS_LABELS: Record<RpsChoice, string> = {
  rock: 'Piedra',
  paper: 'Papel',
  scissors: 'Tijera',
};

const RpsIcon: React.FC<{ choice: RpsChoice }> = ({ choice }) => {
  if (choice === 'rock') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8 12V7a2 2 0 1 1 4 0v4" />
        <path d="M12 11V6a2 2 0 1 1 4 0v5" />
        <path d="M16 11V8a2 2 0 1 1 4 0v6a6 6 0 0 1-6 6h-2a6 6 0 0 1-6-6v-3a2 2 0 1 1 4 0" />
      </svg>
    );
  }
  if (choice === 'paper') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M18 11V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v0" />
        <path d="M14 10V4a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v2" />
        <path d="M10 10.5V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v8" />
        <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="18" r="3" />
      <line x1="8.12" y1="15.88" x2="18" y2="4" />
      <line x1="15.88" y1="15.88" x2="6" y2="4" />
    </svg>
  );
};

const GameCatalogIcon: React.FC<{ gameId: MiniGameId }> = ({ gameId }) => {
  if (gameId === 'kart3d') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 14h18l-2-5H7l-4 5z" />
        <circle cx="7" cy="17" r="2.2" />
        <circle cx="17" cy="17" r="2.2" />
        <path d="M13 5l3 4" />
      </svg>
    );
  }
  if (gameId === 'memory') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="4" y="4" width="7" height="7" rx="1.8" />
        <rect x="13" y="4" width="7" height="7" rx="1.8" />
        <rect x="4" y="13" width="7" height="7" rx="1.8" />
        <rect x="13" y="13" width="7" height="7" rx="1.8" />
      </svg>
    );
  }
  if (gameId === 'reaction') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
      </svg>
    );
  }
  if (gameId === 'tictactoe') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <line x1="9" y1="3" x2="9" y2="21" />
        <line x1="15" y1="3" x2="15" y2="21" />
        <line x1="3" y1="9" x2="21" y2="9" />
        <line x1="3" y1="15" x2="21" y2="15" />
      </svg>
    );
  }
  if (gameId === 'connect4') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="4" />
        <circle cx="8" cy="9" r="1.5" />
        <circle cx="12" cy="12" r="1.5" />
        <circle cx="16" cy="15" r="1.5" />
        <circle cx="8" cy="15" r="1.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="7" cy="17" r="2.5" />
      <circle cx="17" cy="17" r="2.5" />
      <path d="M8.8 15.2L17 5" />
      <path d="M15.2 15.2L7 5" />
    </svg>
  );
};

interface IncomingGameBannerProps {
  invite: {
    match: MiniGameMatch;
  } | null;
  onAccept: () => void;
  onDecline: () => void;
}

export const IncomingGameBanner: React.FC<IncomingGameBannerProps> = ({
  invite,
  onAccept,
  onDecline,
}) => {
  return (
    <div
      className={`incoming-banner liquid-glass${invite ? ' open' : ''}`}
      role="alertdialog"
      aria-label="Invitación a minijuego"
    >
      <div className="incoming-info">
        <h4>{invite ? `${invite.match.hostName} te reta` : ''}</h4>
        <p>{invite ? `Minijuego: ${getMiniGameTitle(invite.match.gameId)}` : ''}</p>
      </div>
      <div className="incoming-btns">
        <button className="btn-decline-glass glass-interactive" type="button" onClick={onDecline}>
          Rechazar
        </button>
        <button className="btn-accept-glass glass-interactive" type="button" onClick={onAccept}>
          Jugar
        </button>
      </div>
    </div>
  );
};

interface MiniGamesModalProps {
  open: boolean;
  currentRoom: string;
  myName: string;
  roomPeers: ProfileData[];
  activeMatch: MiniGameMatch | null;
  incomingInvite: MiniGameMatch | null;
  onClose: () => void;
  onCopyRoomCode: () => void;
  onSendInvite: (gameId: MiniGameId, targetPeer: ProfileData | null) => void;
  onPlayKartSolo: () => void;
  onAcceptInvite: () => void;
  onDeclineInvite: () => void;
  onPlayTttCell: (index: number) => void;
  onPlayC4Column: (col: number) => void;
  onPlayRpsChoice: (choice: RpsChoice) => void;
  onNextRpsRound: () => void;
  onFlipMemoryCard: (index: number) => void;
  onReactionTap: () => void;
  onReactionNextRound: () => void;
  onRematch: () => void;
  onLeaveMatch: () => void;
  onSwitchGameView: () => void;
}

export const MiniGamesModal: React.FC<MiniGamesModalProps> = ({
  open,
  currentRoom,
  myName,
  roomPeers,
  activeMatch,
  incomingInvite,
  onClose,
  onCopyRoomCode,
  onSendInvite,
  onPlayKartSolo,
  onAcceptInvite,
  onDeclineInvite,
  onPlayTttCell,
  onPlayC4Column,
  onPlayRpsChoice,
  onNextRpsRound,
  onFlipMemoryCard,
  onReactionTap,
  onReactionNextRound,
  onRematch,
  onLeaveMatch,
  onSwitchGameView,
}) => {
  const [selectedTargetId, setSelectedTargetId] = useState<string>('auto');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const resolvedTarget = useMemo(() => {
    if (!roomPeers.length) return null;
    if (selectedTargetId !== 'auto') {
      return roomPeers.find((p) => (p.clientId || p.id) === selectedTargetId) || roomPeers[0];
    }
    return roomPeers[0];
  }, [roomPeers, selectedTargetId]);

  const myRole: MiniGameRole | null = useMemo(() => {
    if (!activeMatch) return null;
    if (activeMatch.hostId === CLIENT_ID) return 'host';
    if (activeMatch.guestId === CLIENT_ID || activeMatch.status === 'INVITED') return 'guest';
    return null;
  }, [activeMatch]);

  const myScore = activeMatch
    ? myRole === 'guest'
      ? activeMatch.scores.guest
      : activeMatch.scores.host
    : 0;
  const oppScore = activeMatch
    ? myRole === 'guest'
      ? activeMatch.scores.host
      : activeMatch.scores.guest
    : 0;
  const oppName = activeMatch
    ? myRole === 'guest'
      ? activeMatch.hostName
      : activeMatch.guestName || 'Compañero'
    : 'Compañero';

  const isMyTurn = Boolean(activeMatch && myRole && activeMatch.turn === myRole);
  const winCellSet = useMemo(
    () => new Set(activeMatch?.winCells || []),
    [activeMatch?.winCells]
  );

  const showPicker = !activeMatch || activeMatch.status === 'LEFT';
  const { isPortrait, forceCssLandscape, toggleCssRotation, landscapeClass } = useLandscapeLock(
    open && !showPicker
  );

  return (
    <div
      className={`overlay-backdrop${open ? ' open' : ''}${!showPicker ? ` game-landscape-backdrop${landscapeClass}` : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Minijuegos para 2 jugadores"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`glass-sheet-card${!showPicker ? ' game-landscape-card' : ''}`}
        style={{ maxWidth: !showPicker ? '680px' : '460px' }}
      >
        <div className="sheet-header">
          <h2 className="sheet-title">
            {showPicker ? 'Minijuegos de 2' : getMiniGameTitle(activeMatch.gameId)}
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {!showPicker && isPortrait && (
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

        {/* LOBBY: CHOOSE PARTNER & MINIGAME */}
        {showPicker && (
          <>
            {incomingInvite && (
              <div className="minigame-wait-box" style={{ padding: '14px' }}>
                <h3 style={{ fontSize: '1.08rem' }}>
                  {incomingInvite.hostName} te retó a {getMiniGameTitle(incomingInvite.gameId)}
                </h3>
                <div className="offline-btn-row" style={{ width: '100%' }}>
                  <button
                    type="button"
                    className="btn-glass-action glass-interactive"
                    onClick={onDeclineInvite}
                  >
                    Rechazar
                  </button>
                  <button
                    type="button"
                    className="btn-glass-action primary glass-interactive"
                    onClick={onAcceptInvite}
                  >
                    Aceptar reto
                  </button>
                </div>
              </div>
            )}
            <div className="offline-status-box">
              {roomPeers.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <span>
                    Compañeros en <strong>#{currentRoom}</strong>: elige con quién jugar.
                  </span>
                  <div className="chip-row">
                    <button
                      type="button"
                      className={`mini-chip${selectedTargetId === 'auto' ? ' active' : ''}`}
                      onClick={() => setSelectedTargetId('auto')}
                    >
                      Sala abierta ({roomPeers[0]?.name || 'Compañero'})
                    </button>
                    {roomPeers.length > 1 &&
                      roomPeers.map((peer) => {
                        const pid = peer.clientId || peer.id || '';
                        return (
                          <button
                            key={pid}
                            type="button"
                            className={`mini-chip${selectedTargetId === pid ? ' active' : ''}`}
                            onClick={() => setSelectedTargetId(pid)}
                          >
                            {peer.name}
                          </button>
                        );
                      })}
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <span>
                    Aún no hay otro jugador detectado en <strong>#{currentRoom}</strong>. Comparte
                    el código o envía un reto abierto para cuando entre tu compañero.
                  </span>
                  <div>
                    <button type="button" className="mini-chip active" onClick={onCopyRoomCode}>
                      Copiar código #{currentRoom}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="minigame-catalog">
              {MINI_GAME_CATALOG.map((game) => (
                <div key={game.id} className="minigame-card-wrap">
                  <button
                    type="button"
                    className={`minigame-card glass-interactive${game.id === 'kart3d' ? ' featured-kart' : ''}`}
                    onClick={() => onSendInvite(game.id, resolvedTarget)}
                  >
                    <div className="minigame-card-icon">
                      <GameCatalogIcon gameId={game.id} />
                    </div>
                    <div className="minigame-card-body">
                      <span className="minigame-card-title">
                        {game.title}
                        {game.badge && <span className="minigame-new-tag">{game.badge}</span>}
                      </span>
                      <span className="minigame-card-sub">{game.subtitle}</span>
                      <span className="minigame-card-desc">{game.rules}</span>
                    </div>
                    <span className="minigame-card-cta">Retar ›</span>
                  </button>
                  {game.id === 'kart3d' && (
                    <button
                      type="button"
                      className="kart-solo-launch-btn glass-interactive"
                      onClick={onPlayKartSolo}
                    >
                      🏁 Jugar Turbo Kart 3D solo vs IA (inmediato)
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}

        {/* WAITING FOR ACCEPTANCE OR INCOMING INVITE */}
        {activeMatch && activeMatch.status === 'INVITED' && (
          <div className="minigame-wait-box">
            {myRole === 'host' ? (
              <>
                <div className="minigame-wait-icon">
                  <GameCatalogIcon gameId={activeMatch.gameId} />
                </div>
                <h3>Esperando a {oppName}…</h3>
                <p>
                  Se envió el reto de <strong>{getMiniGameTitle(activeMatch.gameId)}</strong> en la
                  sala <strong>#{activeMatch.room}</strong>.
                </p>
                <div className="offline-btn-row" style={{ width: '100%' }}>
                  <button
                    type="button"
                    className="btn-glass-action glass-interactive"
                    onClick={onClose}
                  >
                    Minimizar
                  </button>
                  <button
                    type="button"
                    className="btn-glass-action primary glass-interactive"
                    onClick={onLeaveMatch}
                  >
                    Cancelar reto
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="minigame-wait-icon">
                  <GameCatalogIcon gameId={activeMatch.gameId} />
                </div>
                <h3>{activeMatch.hostName} te retó</h3>
                <p>
                  Partida de 2 jugadores: <strong>{getMiniGameTitle(activeMatch.gameId)}</strong>.
                </p>
                <div className="offline-btn-row" style={{ width: '100%' }}>
                  <button
                    type="button"
                    className="btn-glass-action glass-interactive"
                    onClick={onDeclineInvite}
                  >
                    Rechazar
                  </button>
                  <button
                    type="button"
                    className="btn-glass-action primary glass-interactive"
                    onClick={onAcceptInvite}
                  >
                    Aceptar y jugar
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* ACTIVE GAME OR GAME OVER */}
        {activeMatch &&
          (activeMatch.status === 'PLAYING' || activeMatch.status === 'GAME_OVER') && (
            <>
              {/* Scoreboard HUD */}
              <div className="minigame-hud">
                <div
                  className={`minigame-player-box${
                    activeMatch.status === 'PLAYING' &&
                    (activeMatch.gameId === 'rps' || isMyTurn)
                      ? ' active-turn'
                      : ''
                  }`}
                >
                  <span className="minigame-player-role">
                    {activeMatch.gameId === 'tictactoe'
                      ? myRole === 'host'
                        ? 'Tú · X'
                        : 'Tú · O'
                      : activeMatch.gameId === 'connect4'
                      ? myRole === 'host'
                        ? 'Tú · ●'
                        : 'Tú · ◎'
                      : 'Tú'}
                  </span>
                  <span className="minigame-player-name">{myName || 'Tú'}</span>
                  <span className="minigame-player-score">{myScore}</span>
                </div>

                <div className="minigame-hud-center">
                  <span className="minigame-round-lbl">Ronda {activeMatch.round}</span>
                  <span className="minigame-vs-lbl">VS</span>
                  <span className="minigame-draw-lbl">Empates: {activeMatch.scores.draws}</span>
                </div>

                <div
                  className={`minigame-player-box${
                    activeMatch.status === 'PLAYING' &&
                    activeMatch.gameId !== 'rps' &&
                    !isMyTurn
                      ? ' active-turn'
                      : ''
                  }`}
                >
                  <span className="minigame-player-role">
                    {activeMatch.gameId === 'tictactoe'
                      ? myRole === 'host'
                        ? 'Rival · O'
                        : 'Rival · X'
                      : activeMatch.gameId === 'connect4'
                      ? myRole === 'host'
                        ? 'Rival · ◎'
                        : 'Rival · ●'
                      : 'Rival'}
                  </span>
                  <span className="minigame-player-name">{oppName}</span>
                  <span className="minigame-player-score">{oppScore}</span>
                </div>
              </div>

              {/* Turn / Outcome Banner (Non-hue-only text cue) */}
              <div className="minigame-status-banner">
                {activeMatch.status === 'GAME_OVER' ? (
                  activeMatch.winner === 'draw' ? (
                    <span>Empate en esta partida</span>
                  ) : activeMatch.winner === myRole ? (
                    <span>¡Ganaste la partida!</span>
                  ) : (
                    <span>Ganó {oppName}</span>
                  )
                ) : activeMatch.gameId === 'rps' ? (
                  activeMatch.rpsHostPick && activeMatch.rpsGuestPick ? (
                    activeMatch.rpsRoundWinner === 'draw' ? (
                      <span>Ronda {activeMatch.round}: Empate</span>
                    ) : activeMatch.rpsRoundWinner === myRole ? (
                      <span>Ronda {activeMatch.round}: ¡Ganaste la ronda!</span>
                    ) : (
                      <span>Ronda {activeMatch.round}: Ganó {oppName}</span>
                    )
                  ) : (
                    <span>Elige Piedra, Papel o Tijera en secreto (Meta: 3 pts)</span>
                  )
                ) : isMyTurn ? (
                  <span>Tu turno — toca una casilla</span>
                ) : (
                  <span>Turno de {oppName}…</span>
                )}
              </div>

              {/* 1. TIC-TAC-TOE 3x3 */}
              {activeMatch.gameId === 'tictactoe' && (
                <div className="ttt-grid" role="grid" aria-label="Tablero de Tres en Raya">
                  {activeMatch.tttBoard.map((cell, idx) => {
                    const canPlay =
                      activeMatch.status === 'PLAYING' && isMyTurn && cell === null;
                    const isWin = winCellSet.has(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={!canPlay}
                        className={`ttt-cell${cell ? ` filled-${cell}` : ''}${
                          isWin ? ' win-cell' : ''
                        }${canPlay ? ' glass-interactive' : ''}`}
                        aria-label={`Casilla ${idx + 1}${cell ? `: ${cell === 'host' ? 'X' : 'O'}` : ''}`}
                        onClick={() => onPlayTttCell(idx)}
                      >
                        {cell === 'host' && (
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <line x1="6" y1="6" x2="18" y2="18" />
                            <line x1="18" y1="6" x2="6" y2="18" />
                          </svg>
                        )}
                        {cell === 'guest' && (
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <circle cx="12" cy="12" r="6.5" />
                          </svg>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 2. CONNECT 4 (7x6) */}
              {activeMatch.gameId === 'connect4' && (
                <div className="c4-stage">
                  <div className="c4-col-hints" aria-hidden="true">
                    {[0, 1, 2, 3, 4, 5, 6].map((col) => {
                      const canDrop =
                        activeMatch.status === 'PLAYING' &&
                        isMyTurn &&
                        dropC4Row(activeMatch.c4Board, col) !== -1;
                      return (
                        <button
                          key={col}
                          type="button"
                          disabled={!canDrop}
                          className={`c4-drop-hint${canDrop ? ' ready' : ''}`}
                          onClick={() => onPlayC4Column(col)}
                          aria-label={`Soltar ficha en columna ${col + 1}`}
                        >
                          ▾
                        </button>
                      );
                    })}
                  </div>
                  <div className="c4-board" role="grid" aria-label="Tablero de Conecta 4">
                    {activeMatch.c4Board.map((cell, idx) => {
                      const col = idx % 7;
                      const canDrop =
                        activeMatch.status === 'PLAYING' &&
                        isMyTurn &&
                        dropC4Row(activeMatch.c4Board, col) !== -1;
                      const isWin = winCellSet.has(idx);
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={!canDrop}
                          className={`c4-cell${isWin ? ' win-cell' : ''}`}
                          aria-label={`Columna ${col + 1}`}
                          onClick={() => onPlayC4Column(col)}
                        >
                          <span
                            className={`c4-disc${
                              cell === 'host' ? ' disc-host' : cell === 'guest' ? ' disc-guest' : ''
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 3. ROCK PAPER SCISSORS (BEST OF 5) */}
              {activeMatch.gameId === 'rps' && (
                <div className="rps-stage">
                  {(() => {
                    const myPick =
                      myRole === 'host' ? activeMatch.rpsHostPick : activeMatch.rpsGuestPick;
                    const oppPick =
                      myRole === 'host' ? activeMatch.rpsGuestPick : activeMatch.rpsHostPick;
                    const bothRevealed = Boolean(myPick && oppPick);

                    return (
                      <>
                        <div className="rps-reveal-row">
                          <div className={`rps-card${myPick ? ' locked' : ''}`}>
                            <span className="rps-card-label">Tú</span>
                            <div className="rps-card-icon">
                              {myPick ? <RpsIcon choice={myPick} /> : <span>?</span>}
                            </div>
                            <span className="rps-card-choice">
                              {myPick ? RPS_LABELS[myPick] : 'Sin elegir'}
                            </span>
                          </div>

                          <div className="rps-card-vs">VS</div>

                          <div className={`rps-card${oppPick ? ' locked' : ''}`}>
                            <span className="rps-card-label">{oppName}</span>
                            <div className="rps-card-icon">
                              {bothRevealed && oppPick ? (
                                <RpsIcon choice={oppPick} />
                              ) : oppPick ? (
                                <span>✓</span>
                              ) : (
                                <span>…</span>
                              )}
                            </div>
                            <span className="rps-card-choice">
                              {bothRevealed && oppPick
                                ? RPS_LABELS[oppPick]
                                : oppPick
                                ? 'Listo (oculto)'
                                : 'Pensando…'}
                            </span>
                          </div>
                        </div>

                        {activeMatch.status === 'PLAYING' && !bothRevealed && (
                          <div className="rps-choices-row">
                            {(['rock', 'paper', 'scissors'] as RpsChoice[]).map((choice) => {
                              const pickedThis = myPick === choice;
                              return (
                                <button
                                  key={choice}
                                  type="button"
                                  disabled={Boolean(myPick)}
                                  className={`rps-choice-btn glass-interactive${
                                    pickedThis ? ' selected' : ''
                                  }`}
                                  onClick={() => onPlayRpsChoice(choice)}
                                >
                                  <RpsIcon choice={choice} />
                                  <span>{RPS_LABELS[choice]}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {activeMatch.status === 'PLAYING' && bothRevealed && (
                          <button
                            type="button"
                            className="btn-glass-action primary glass-interactive"
                            style={{ width: '100%' }}
                            onClick={onNextRpsRound}
                          >
                            Siguiente ronda ›
                          </button>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}

              {/* 4. MEMORY PAIRS (4x4) */}
              {activeMatch.gameId === 'memory' && activeMatch.memoryBoard && (
                <div className="memory-grid-wrap">
                  <div className="memory-pairs-bar">
                    <span>Tú: {myRole === 'guest' ? activeMatch.memoryPairs?.guest || 0 : activeMatch.memoryPairs?.host || 0} pares</span>
                    <span>{oppName}: {myRole === 'guest' ? activeMatch.memoryPairs?.host || 0 : activeMatch.memoryPairs?.guest || 0} pares</span>
                  </div>
                  <div className="memory-grid" role="grid" aria-label="Tablero de Memoria 4x4">
                    {activeMatch.memoryBoard.map((card, idx) => {
                      const revealed =
                        Boolean(card.matchedBy) || (activeMatch.memoryRevealed || []).includes(idx);
                      const canFlip =
                        activeMatch.status === 'PLAYING' &&
                        isMyTurn &&
                        !revealed &&
                        (activeMatch.memoryRevealed || []).length < 2;
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={!canFlip}
                          className={`memory-card${revealed ? ' flipped' : ''}${
                            card.matchedBy ? ` matched-${card.matchedBy}` : ''
                          }${canFlip ? ' glass-interactive' : ''}`}
                          onClick={() => onFlipMemoryCard(idx)}
                          aria-label={revealed ? card.symbol : 'Carta oculta'}
                        >
                          {revealed ? card.symbol : '?'}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 5. REACTION DUEL */}
              {activeMatch.gameId === 'reaction' && (
                <div className="reaction-arena">
                  {(() => {
                    const phase = activeMatch.reactionPhase || 'wait';
                    const myMs =
                      myRole === 'host' ? activeMatch.reactionHostMs : activeMatch.reactionGuestMs;
                    const oppMs =
                      myRole === 'host' ? activeMatch.reactionGuestMs : activeMatch.reactionHostMs;
                    const myFoul =
                      myRole === 'host' ? activeMatch.reactionHostFoul : activeMatch.reactionGuestFoul;
                    const oppFoul =
                      myRole === 'host' ? activeMatch.reactionGuestFoul : activeMatch.reactionHostFoul;
                    const roundDone = phase === 'done';

                    return (
                      <>
                        <button
                          type="button"
                          disabled={roundDone || myMs != null || Boolean(myFoul)}
                          className={`reaction-pad phase-${phase}`}
                          onClick={onReactionTap}
                        >
                          {roundDone
                            ? 'Ronda finalizada'
                            : myFoul
                              ? '¡Falta! Tocaste antes'
                              : myMs != null
                                ? `Tu tiempo: ${myMs} ms`
                                : phase === 'go'
                                  ? '¡TOCA AHORA!'
                                  : 'Espera la señal verde…'}
                        </button>
                        <div className="reaction-times-row">
                          <div className="reaction-time-box">
                            <span>Tú</span>
                            <strong>
                              {myFoul ? 'FALTA' : myMs != null ? `${myMs} ms` : '…'}
                            </strong>
                          </div>
                          <div className="reaction-time-box">
                            <span>{oppName}</span>
                            <strong>
                              {oppFoul ? 'FALTA' : oppMs != null ? `${oppMs} ms` : '…'}
                            </strong>
                          </div>
                        </div>
                        {activeMatch.status === 'PLAYING' && roundDone && (
                          <button
                            type="button"
                            className="btn-glass-action primary glass-interactive"
                            style={{ width: '100%' }}
                            onClick={onReactionNextRound}
                          >
                            Siguiente ronda ›
                          </button>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}

              {/* Footer Actions */}
              <div className="minigame-footer-actions">
                {activeMatch.status === 'GAME_OVER' ? (
                  <>
                    <button
                      type="button"
                      className="btn-glass-action primary glass-interactive"
                      onClick={onRematch}
                    >
                      Revancha
                    </button>
                    <button
                      type="button"
                      className="btn-glass-action glass-interactive"
                      onClick={onSwitchGameView}
                    >
                      Cambiar juego
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn-glass-action glass-interactive"
                      onClick={onClose}
                    >
                      Volver al chat
                    </button>
                    <button
                      type="button"
                      className="btn-glass-action glass-interactive"
                      onClick={onSwitchGameView}
                    >
                      Cambiar juego
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="btn-glass-action glass-interactive"
                  onClick={onLeaveMatch}
                >
                  Salir
                </button>
              </div>
            </>
          )}
      </div>
    </div>
  );
};
