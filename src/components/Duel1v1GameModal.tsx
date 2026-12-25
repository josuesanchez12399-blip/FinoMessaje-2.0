import React, { useEffect, useRef, useState } from 'react';
import type { WorkshopGameItem } from '../types';
import { useLandscapeLock } from '../utils/useLandscapeLock';

interface Duel1v1GameModalProps {
  game: WorkshopGameItem | null;
  canShareToChat: boolean;
  onClose: () => void;
  onShareTextToChat: (text: string) => void;
}

type WeaponId = 'pistol' | 'shotgun' | 'sniper';

const WEAPONS: Record<
  WeaponId,
  { name: string; dmg: number; speed: number; cooldown: number; spread: number; bullets: number; color: string; mag: number }
> = {
  pistol: { name: 'Pistola Láser', dmg: 18, speed: 460, cooldown: 280, spread: 0.04, bullets: 1, color: '#38bdf8', mag: 8 },
  shotgun: { name: 'Escopeta Plasma', dmg: 11, speed: 380, cooldown: 620, spread: 0.24, bullets: 3, color: '#f97316', mag: 4 },
  sniper: { name: 'Francotirador', dmg: 44, speed: 740, cooldown: 900, spread: 0.005, bullets: 1, color: '#a78bfa', mag: 3 },
};

function playTone(freq: number, dur = 0.07, type: OscillatorType = 'triangle', vol = 0.06) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur);
    window.setTimeout(() => ctx.close().catch(() => {}), dur * 1000 + 80);
  } catch {
    // ignore audio block
  }
}

export const Duel1v1GameModal: React.FC<Duel1v1GameModalProps> = ({
  game,
  canShareToChat,
  onClose,
  onShareTextToChat,
}) => {
  const { isPortrait, forceCssLandscape, toggleCssRotation, landscapeClass } = useLandscapeLock(Boolean(game));
  const [vsBot, setVsBot] = useState(true);
  const [weaponP1, setWeaponP1] = useState<WeaponId>('pistol');
  const [weaponP2, setWeaponP2] = useState<WeaponId>('shotgun');
  const [started, setStarted] = useState(false);
  const [winner, setWinner] = useState<string | null>(null);
  const [score, setScore] = useState<[number, number]>([0, 0]);
  const [hudHp, setHudHp] = useState<[number, number]>([100, 100]);

  // Penalties state
  const [penRound, setPenRound] = useState(1);
  const [penTurn, setPenTurn] = useState<'p1' | 'p2'>('p1');
  const [penScore, setPenScore] = useState<[number, number]>([0, 0]);
  const [penMsg, setPenMsg] = useState('Elige esquina para patear');
  const [penChoiceP1, setPenChoiceP1] = useState<number | null>(null);
  const [penDone, setPenDone] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const touchDirRef = useRef<{ dx: number; dy: number; fire: boolean }>({ dx: 0, dy: 0, fire: false });

  useEffect(() => {
    setStarted(false);
    setWinner(null);
    setScore([0, 0]);
    setHudHp([100, 100]);
    setPenRound(1);
    setPenTurn('p1');
    setPenScore([0, 0]);
    setPenMsg('Elige esquina para patear');
    setPenChoiceP1(null);
    setPenDone(false);
  }, [game?.id]);

  // Keyboard listener for 1v1 arena / pong
  useEffect(() => {
    if (!started || !game || (game.template !== 'duel1v1' && game.template !== 'pong1v1')) return;
    const onDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
      }
      keysRef.current.add(e.key.toLowerCase());
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      keysRef.current.clear();
    };
  }, [started, game]);

  // ARMAS 1V1 CANVAS LOOP
  useEffect(() => {
    if (!started || !game || game.template !== 'duel1v1' || winner) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 520;
    const H = 310;
    canvas.width = W;
    canvas.height = H;

    const obstacles = [
      { x: 185, y: 58, w: 22, h: 66 },
      { x: 313, y: 186, w: 22, h: 66 },
      { x: 244, y: 132, w: 32, h: 46 },
    ];

    interface Player {
      x: number;
      y: number;
      vx: number;
      vy: number;
      hp: number;
      angle: number;
      weapon: WeaponId;
      ammo: number;
      lastShot: number;
      reloadUntil: number;
      color: string;
    }
    interface Bullet {
      x: number;
      y: number;
      vx: number;
      vy: number;
      owner: 0 | 1;
      dmg: number;
      color: string;
      life: number;
    }
    interface Spark {
      x: number;
      y: number;
      vx: number;
      vy: number;
      color: string;
      life: number;
    }

    const p1: Player = {
      x: 64,
      y: H / 2,
      vx: 0,
      vy: 0,
      hp: 100,
      angle: 0,
      weapon: weaponP1,
      ammo: WEAPONS[weaponP1].mag,
      lastShot: 0,
      reloadUntil: 0,
      color: '#38bdf8',
    };
    const p2: Player = {
      x: W - 64,
      y: H / 2,
      vx: 0,
      vy: 0,
      hp: 100,
      angle: Math.PI,
      weapon: weaponP2,
      ammo: WEAPONS[weaponP2].mag,
      lastShot: 0,
      reloadUntil: 0,
      color: '#f43f5e',
    };

    const bullets: Bullet[] = [];
    const sparks: Spark[] = [];
    let shake = 0;
    let rafId = 0;
    let lastTs = performance.now();
    let roundScores: [number, number] = [score[0], score[1]];
    let roundLocked = false;

    const hitRect = (x: number, y: number, r: number) =>
      obstacles.some((o) => x + r > o.x && x - r < o.x + o.w && y + r > o.y && y - r < o.y + o.h);

    const spawnSparks = (x: number, y: number, color: string, count = 8) => {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 140;
        sparks.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, color, life: 0.25 + Math.random() * 0.2 });
      }
    };

    const fireWeapon = (pl: Player, owner: 0 | 1, now: number) => {
      const w = WEAPONS[pl.weapon];
      if (now < pl.reloadUntil || now - pl.lastShot < w.cooldown) return;
      if (pl.ammo <= 0) {
        pl.reloadUntil = now + 950;
        pl.ammo = w.mag;
        return;
      }
      pl.lastShot = now;
      pl.ammo--;
      if (pl.ammo === 0) {
        pl.reloadUntil = now + 950;
        pl.ammo = w.mag;
      }
      for (let i = 0; i < w.bullets; i++) {
        const offset = w.bullets === 1 ? (Math.random() - 0.5) * w.spread : (i - 1) * w.spread * 0.7;
        const a = pl.angle + offset;
        bullets.push({
          x: pl.x + Math.cos(a) * 16,
          y: pl.y + Math.sin(a) * 16,
          vx: Math.cos(a) * w.speed,
          vy: Math.sin(a) * w.speed,
          owner,
          dmg: w.dmg,
          color: w.color,
          life: 1.5,
        });
      }
      spawnSparks(pl.x + Math.cos(pl.angle) * 16, pl.y + Math.sin(pl.angle) * 16, w.color, 4);
      playTone(owner === 0 ? 520 : 380, 0.06, 'sawtooth', 0.04);
    };

    const resetRound = () => {
      p1.x = 64; p1.y = H / 2; p1.hp = 100; p1.ammo = WEAPONS[p1.weapon].mag;
      p2.x = W - 64; p2.y = H / 2; p2.hp = 100; p2.ammo = WEAPONS[p2.weapon].mag;
      bullets.length = 0;
      sparks.length = 0;
      setHudHp([100, 100]);
      roundLocked = false;
    };

    const movePlayer = (pl: Player, dx: number, dy: number, dt: number) => {
      const len = Math.hypot(dx, dy);
      const speed = 158;
      if (len > 0) {
        const nx = pl.x + (dx / len) * speed * dt;
        const ny = pl.y + (dy / len) * speed * dt;
        if (nx > 18 && nx < W - 18 && !hitRect(nx, pl.y, 13)) pl.x = nx;
        if (ny > 18 && ny < H - 18 && !hitRect(pl.x, ny, 13)) pl.y = ny;
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const keys = keysRef.current;

      if (!roundLocked) {
        // P1 input (WASD + Touch)
        let dx1 = touchDirRef.current.dx;
        let dy1 = touchDirRef.current.dy;
        if (keys.has('w')) dy1 -= 1;
        if (keys.has('s')) dy1 += 1;
        if (keys.has('a')) dx1 -= 1;
        if (keys.has('d')) dx1 += 1;
        movePlayer(p1, dx1, dy1, dt);
        p1.angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        if (keys.has(' ') || keys.has('f') || touchDirRef.current.fire) {
          fireWeapon(p1, 0, now);
        }

        // P2 input or smart bot
        if (vsBot) {
          const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
          const strafe = Math.sin(now / 650) > 0 ? 1 : -1;
          let bx = 0;
          let by = strafe * 0.7;
          if (dist > 250) bx = p1.x < p2.x ? -0.65 : 0.65;
          else if (dist < 120) bx = p1.x < p2.x ? 0.65 : -0.65;
          movePlayer(p2, bx, by, dt * 0.88);
          p2.angle = Math.atan2(p1.y - p2.y, p1.x - p2.x);
          if (Math.random() < 0.08) fireWeapon(p2, 1, now);
        } else {
          let dx2 = 0;
          let dy2 = 0;
          if (keys.has('arrowup')) dy2 -= 1;
          if (keys.has('arrowdown')) dy2 += 1;
          if (keys.has('arrowleft')) dx2 -= 1;
          if (keys.has('arrowright')) dx2 += 1;
          movePlayer(p2, dx2, dy2, dt);
          p2.angle = Math.atan2(p1.y - p2.y, p1.x - p2.x);
          if (keys.has('enter') || keys.has('l')) {
            fireWeapon(p2, 1, now);
          }
        }

        // Bullets
        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i];
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.life -= dt;
          if (b.life <= 0 || b.x < 0 || b.x > W || b.y < 0 || b.y > H || hitRect(b.x, b.y, 3)) {
            spawnSparks(b.x, b.y, b.color, 5);
            bullets.splice(i, 1);
            continue;
          }
          const target = b.owner === 0 ? p2 : p1;
          if (Math.hypot(b.x - target.x, b.y - target.y) < 15) {
            target.hp = Math.max(0, target.hp - b.dmg);
            shake = 5;
            spawnSparks(b.x, b.y, '#fff', 10);
            playTone(170, 0.09, 'square', 0.06);
            bullets.splice(i, 1);
            setHudHp([p1.hp, p2.hp]);
            if (target.hp <= 0) {
              roundLocked = true;
              const scorer = b.owner;
              roundScores = [
                roundScores[0] + (scorer === 0 ? 1 : 0),
                roundScores[1] + (scorer === 1 ? 1 : 0),
              ];
              setScore([...roundScores]);
              playTone(680, 0.18, 'triangle', 0.09);
              if (roundScores[0] >= 3) {
                setWinner('Jugador 1');
                return;
              }
              if (roundScores[1] >= 3) {
                setWinner(vsBot ? 'Bot Arena' : 'Jugador 2');
                return;
              }
              window.setTimeout(resetRound, 850);
            }
          }
        }
      }

      // Sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt;
        if (s.life <= 0) sparks.splice(i, 1);
      }

      // Render
      ctx.save();
      if (shake > 0) {
        ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        shake *= 0.84;
      }
      ctx.fillStyle = '#070b14';
      ctx.fillRect(0, 0, W, H);

      // Subtle grid
      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      ctx.lineWidth = 1;
      for (let gx = 26; gx < W; gx += 26) {
        ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
      }
      for (let gy = 26; gy < H; gy += 26) {
        ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
      }

      // Center line
      ctx.strokeStyle = 'rgba(56,189,248,0.18)';
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
      ctx.setLineDash([]);

      // Obstacles
      for (const o of obstacles) {
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = 'rgba(148,163,184,0.45)';
        ctx.lineWidth = 1.5;
        ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeRect(o.x, o.y, o.w, o.h);
      }

      // Players
      const drawPlayer = (pl: Player) => {
        ctx.save();
        ctx.translate(pl.x, pl.y);
        ctx.rotate(pl.angle);
        ctx.fillStyle = pl.color;
        ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
        // Gun barrel
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(6, -3, 14, 6);
        ctx.restore();

        // Reload text
        if (now < pl.reloadUntil) {
          ctx.fillStyle = '#fde047';
          ctx.font = 'bold 9px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('RECARGA', pl.x, pl.y - 18);
        }
      };
      drawPlayer(p1);
      drawPlayer(p2);

      // Bullets
      for (const b of bullets) {
        ctx.fillStyle = b.color;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 8;
        ctx.beginPath(); ctx.arc(b.x, b.y, 3.6, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
      }

      // Sparks
      for (const s of sparks) {
        ctx.globalAlpha = Math.max(0, s.life * 2.5);
        ctx.fillStyle = s.color;
        ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [started, game, winner, vsBot, weaponP1, weaponP2]);

  // PONG NEON 1V1 CANVAS LOOP
  useEffect(() => {
    if (!started || !game || game.template !== 'pong1v1' || winner) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 520;
    const H = 300;
    canvas.width = W;
    canvas.height = H;

    let y1 = H / 2 - 34;
    let y2 = H / 2 - 34;
    const pw = 10;
    const ph = 68;
    let bx = W / 2;
    let by = H / 2;
    let bvx = 250;
    let bvy = 140;
    let sc: [number, number] = [0, 0];
    let lastTs = performance.now();
    let rafId = 0;

    const resetBall = (dir: number) => {
      bx = W / 2;
      by = H / 2;
      bvx = dir * 245;
      bvy = (Math.random() - 0.5) * 230;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const keys = keysRef.current;
      const spd = 270;

      if (keys.has('w') || touchDirRef.current.dy < 0) y1 -= spd * dt;
      if (keys.has('s') || touchDirRef.current.dy > 0) y1 += spd * dt;
      y1 = Math.max(8, Math.min(H - ph - 8, y1));

      if (vsBot) {
        const target = by - ph / 2;
        y2 += Math.sign(target - y2) * Math.min(Math.abs(target - y2), 215 * dt);
      } else {
        if (keys.has('arrowup')) y2 -= spd * dt;
        if (keys.has('arrowdown')) y2 += spd * dt;
      }
      y2 = Math.max(8, Math.min(H - ph - 8, y2));

      bx += bvx * dt;
      by += bvy * dt;
      if (by < 8 || by > H - 8) {
        bvy = -bvy;
        playTone(300, 0.04, 'sine', 0.04);
      }

      if (bx < 28 && bx > 14 && by > y1 && by < y1 + ph) {
        bvx = Math.abs(bvx) * 1.07;
        bvy += (by - (y1 + ph / 2)) * 3.2;
        playTone(520, 0.05, 'triangle', 0.05);
      }
      if (bx > W - 28 && bx < W - 14 && by > y2 && by < y2 + ph) {
        bvx = -Math.abs(bvx) * 1.07;
        bvy += (by - (y2 + ph / 2)) * 3.2;
        playTone(460, 0.05, 'triangle', 0.05);
      }

      if (bx < 0) {
        sc = [sc[0], sc[1] + 1];
        setScore([...sc]);
        if (sc[1] >= 5) { setWinner(vsBot ? 'Bot Neon' : 'Jugador 2'); return; }
        resetBall(1);
      } else if (bx > W) {
        sc = [sc[0] + 1, sc[1]];
        setScore([...sc]);
        if (sc[0] >= 5) { setWinner('Jugador 1'); return; }
        resetBall(-1);
      }

      ctx.fillStyle = '#060913';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      ctx.setLineDash([8, 8]);
      ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(16, y1, pw, ph);
      ctx.fillStyle = '#f472b6';
      ctx.fillRect(W - 26, y2, pw, ph);

      ctx.fillStyle = '#fff';
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(bx, by, 7, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [started, game, winner, vsBot]);

  if (!game) return null;

  const handlePenaltyKick = (dir: number) => {
    if (penDone) return;
    if (vsBot) {
      const keeper = Math.floor(Math.random() * 3);
      const scored = dir !== keeper;
      const botShot = Math.floor(Math.random() * 3);
      const botScored = botShot !== dir;
      const nextScore: [number, number] = [
        penScore[0] + (scored ? 1 : 0),
        penScore[1] + (botScored ? 1 : 0),
      ];
      setPenScore(nextScore);
      setPenMsg(
        `${scored ? '⚽ ¡GOL!' : '🧤 Atajado'} · Rival: ${botScored ? 'GOL' : 'Atajado'}`
      );
      if (penRound >= 5 && nextScore[0] !== nextScore[1]) {
        setPenDone(true);
        setWinner(nextScore[0] > nextScore[1] ? 'Jugador 1' : 'Bot Portero');
      } else {
        setPenRound((r) => r + 1);
      }
      return;
    }

    if (penTurn === 'p1') {
      setPenChoiceP1(dir);
      setPenTurn('p2');
      setPenMsg('Jugador 2: elige adónde tirarte para atajar');
    } else {
      const scored = penChoiceP1 !== dir;
      const nextScore: [number, number] = [
        penScore[0] + (penRound % 2 === 1 && scored ? 1 : 0),
        penScore[1] + (penRound % 2 === 0 && scored ? 1 : 0),
      ];
      setPenScore(nextScore);
      setPenMsg(scored ? '⚽ ¡GOL imparable!' : '🧤 ¡Tremenda atajada!');
      setPenChoiceP1(null);
      setPenTurn('p1');
      if (penRound >= 6 && nextScore[0] !== nextScore[1]) {
        setPenDone(true);
        setWinner(nextScore[0] > nextScore[1] ? 'Jugador 1' : 'Jugador 2');
      } else {
        setPenRound((r) => r + 1);
      }
    }
  };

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
      <div className="glass-sheet-card workshop-sheet duel-sheet game-landscape-card">
        <div className="sheet-header">
          <div>
            <h2 className="sheet-title">{game.title}</h2>
            <p className="sheet-subtitle">{game.description}</p>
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

        {/* Setup Screen */}
        {!started && game.template !== 'penalties1v1' && (
          <div className="ws-play-box">
            <div className="chip-row" style={{ justifyContent: 'center' }}>
              <button
                type="button"
                className={`mini-chip${vsBot ? ' active' : ''}`}
                onClick={() => setVsBot(true)}
              >
                🤖 vs Bot
              </button>
              <button
                type="button"
                className={`mini-chip${!vsBot ? ' active' : ''}`}
                onClick={() => setVsBot(false)}
              >
                👥 2 Jugadores local
              </button>
            </div>

            {game.template === 'duel1v1' && (
              <div className="duel-weapon-grid">
                <div>
                  <span className="field-label">Arma J1 (WASD + Espacio)</span>
                  <div className="chip-row" style={{ marginTop: '6px' }}>
                    {(Object.keys(WEAPONS) as WeaponId[]).map((wid) => (
                      <button
                        key={wid}
                        type="button"
                        className={`mini-chip${weaponP1 === wid ? ' active' : ''}`}
                        onClick={() => setWeaponP1(wid)}
                      >
                        {WEAPONS[wid].name}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="field-label">
                    Arma {vsBot ? 'Bot' : 'J2 (Flechas + Enter)'}
                  </span>
                  <div className="chip-row" style={{ marginTop: '6px' }}>
                    {(Object.keys(WEAPONS) as WeaponId[]).map((wid) => (
                      <button
                        key={wid}
                        type="button"
                        className={`mini-chip${weaponP2 === wid ? ' active' : ''}`}
                        onClick={() => setWeaponP2(wid)}
                      >
                        {WEAPONS[wid].name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <button
              type="button"
              className="btn-glass-action primary glass-interactive"
              onClick={() => {
                setScore([0, 0]);
                setHudHp([100, 100]);
                setWinner(null);
                setStarted(true);
              }}
            >
              ¡Empezar duelo 1v1!
            </button>
          </div>
        )}

        {/* Active Canvas Game */}
        {started && (game.template === 'duel1v1' || game.template === 'pong1v1') && (
          <div className="ws-play-box" style={{ gap: '8px' }}>
            <div className="duel-hud-bar">
              <span>J1: {score[0]} {game.template === 'duel1v1' ? `· ${hudHp[0]} HP` : ''}</span>
              <strong>{winner ? `🏆 ${winner}` : game.template === 'duel1v1' ? 'Primero a 3' : 'Primero a 5'}</strong>
              <span>{vsBot ? 'Bot' : 'J2'}: {score[1]} {game.template === 'duel1v1' ? `· ${hudHp[1]} HP` : ''}</span>
            </div>

            <canvas ref={canvasRef} className="duel-canvas" />

            {!winner ? (
              <div className="duel-touch-controls">
                <div className="duel-dpad">
                  <button
                    type="button"
                    className="duel-tbtn"
                    onPointerDown={() => { touchDirRef.current.dy = -1; }}
                    onPointerUp={() => { touchDirRef.current.dy = 0; }}
                    onPointerLeave={() => { touchDirRef.current.dy = 0; }}
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    className="duel-tbtn"
                    onPointerDown={() => { touchDirRef.current.dy = 1; }}
                    onPointerUp={() => { touchDirRef.current.dy = 0; }}
                    onPointerLeave={() => { touchDirRef.current.dy = 0; }}
                  >
                    ▼
                  </button>
                  {game.template === 'duel1v1' && (
                    <>
                      <button
                        type="button"
                        className="duel-tbtn"
                        onPointerDown={() => { touchDirRef.current.dx = -1; }}
                        onPointerUp={() => { touchDirRef.current.dx = 0; }}
                        onPointerLeave={() => { touchDirRef.current.dx = 0; }}
                      >
                        ◀
                      </button>
                      <button
                        type="button"
                        className="duel-tbtn"
                        onPointerDown={() => { touchDirRef.current.dx = 1; }}
                        onPointerUp={() => { touchDirRef.current.dx = 0; }}
                        onPointerLeave={() => { touchDirRef.current.dx = 0; }}
                      >
                        ▶
                      </button>
                    </>
                  )}
                </div>
                {game.template === 'duel1v1' && (
                  <button
                    type="button"
                    className="duel-fire-btn"
                    onPointerDown={() => { touchDirRef.current.fire = true; }}
                    onPointerUp={() => { touchDirRef.current.fire = false; }}
                    onPointerLeave={() => { touchDirRef.current.fire = false; }}
                  >
                    🔥 DISPARAR
                  </button>
                )}
              </div>
            ) : (
              <div className="offline-btn-row">
                <button
                  type="button"
                  className="btn-glass-action primary glass-interactive"
                  onClick={() => {
                    setWinner(null);
                    setScore([0, 0]);
                    setHudHp([100, 100]);
                  }}
                >
                  Revancha
                </button>
                {canShareToChat && (
                  <button
                    type="button"
                    className="btn-glass-action glass-interactive"
                    onClick={() => {
                      onShareTextToChat(`🏆 ${game.title}: ganó ${winner} (${score[0]} - ${score[1]})`);
                      onClose();
                    }}
                  >
                    Compartir
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Penalties 1v1 */}
        {game.template === 'penalties1v1' && (
          <div className="ws-play-box">
            <div className="duel-hud-bar">
              <span>J1: {penScore[0]}</span>
              <strong>Ronda {penRound}</strong>
              <span>{vsBot ? 'Bot' : 'J2'}: {penScore[1]}</span>
            </div>
            <div className="chip-row" style={{ justifyContent: 'center' }}>
              <button type="button" className={`mini-chip${vsBot ? ' active' : ''}`} onClick={() => setVsBot(true)}>
                🤖 vs Bot
              </button>
              <button type="button" className={`mini-chip${!vsBot ? ' active' : ''}`} onClick={() => setVsBot(false)}>
                👥 2 Jugadores
              </button>
            </div>
            <div className="ws-prompt-card">
              <p>{winner ? `🏆 ¡Ganó ${winner}!` : penMsg}</p>
            </div>
            {!penDone ? (
              <div className="duel-penalty-row">
                {['↙ Izquierda', '⬆ Centro', '↘ Derecha'].map((lbl, i) => (
                  <button
                    key={lbl}
                    type="button"
                    className="btn-glass-action primary glass-interactive"
                    onClick={() => handlePenaltyKick(i)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            ) : (
              <div className="offline-btn-row">
                <button
                  type="button"
                  className="btn-glass-action primary glass-interactive"
                  onClick={() => {
                    setPenRound(1);
                    setPenScore([0, 0]);
                    setPenTurn('p1');
                    setPenChoiceP1(null);
                    setPenDone(false);
                    setWinner(null);
                    setPenMsg('Elige esquina para patear');
                  }}
                >
                  Otra tanda
                </button>
                {canShareToChat && (
                  <button
                    type="button"
                    className="btn-glass-action glass-interactive"
                    onClick={() => {
                      onShareTextToChat(`⚽ Penaltis 1v1: ganó ${winner} (${penScore[0]} - ${penScore[1]})`);
                      onClose();
                    }}
                  >
                    Compartir
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
