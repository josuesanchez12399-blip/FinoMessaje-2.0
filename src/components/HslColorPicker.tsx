import React, { useCallback, useEffect, useRef, useState } from 'react';

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [56, 189, 248];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toH = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  const s = max === 0 ? 0 : d / max;
  const v = max;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return [h * 360, s * 100, v * 100];
}

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  h = ((h % 360) + 360) % 360;
  s = clamp(s, 0, 100) / 100;
  v = clamp(v, 0, 100) / 100;
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

function isValidHex(val: string) {
  return /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(val.trim());
}

interface HslColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
}

export const HslColorPicker: React.FC<HslColorPickerProps> = ({ value, onChange }) => {
  const safeHex = isValidHex(value)
    ? value.startsWith('#')
      ? value
      : `#${value}`
    : '#38bdf8';

  const [hsv, setHsv] = useState<[number, number, number]>(() => {
    const [r, g, b] = hexToRgb(safeHex);
    return rgbToHsv(r, g, b);
  });
  const [hexDraft, setHexDraft] = useState(safeHex.toUpperCase());
  const svRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    if (!isValidHex(value)) return;
    const normalized = (value.startsWith('#') ? value : `#${value}`).toUpperCase();
    setHexDraft(normalized);
    if (!draggingRef.current) {
      const [r, g, b] = hexToRgb(normalized);
      const nextHsv = rgbToHsv(r, g, b);
      setHsv((prev) => [nextHsv[1] < 1 ? prev[0] : nextHsv[0], nextHsv[1], nextHsv[2]]);
    }
  }, [value]);

  const emitHsv = useCallback(
    (h: number, s: number, v: number) => {
      setHsv([h, s, v]);
      const [r, g, b] = hsvToRgb(h, s, v);
      const hex = rgbToHex(r, g, b);
      setHexDraft(hex.toUpperCase());
      onChange(hex);
    },
    [onChange]
  );

  const pickSvAt = useCallback(
    (clientX: number, clientY: number) => {
      const el = svRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const s = clamp(((clientX - rect.left) / rect.width) * 100, 0, 100);
      const v = clamp(100 - ((clientY - rect.top) / rect.height) * 100, 0, 100);
      emitHsv(hsv[0], s, v);
    },
    [emitHsv, hsv]
  );

  return (
    <div className="hsl-picker-panel">
      <div
        ref={svRef}
        className="hsl-sv-box"
        style={{ backgroundColor: `hsl(${Math.round(hsv[0])}, 100%, 50%)` }}
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          pickSvAt(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          pickSvAt(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          draggingRef.current = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
      >
        <div className="hsl-sv-white" />
        <div className="hsl-sv-black" />
        <span
          className="hsl-sv-thumb"
          style={{
            left: `${hsv[1]}%`,
            top: `${100 - hsv[2]}%`,
            backgroundColor: safeHex,
          }}
        />
      </div>

      <div className="hsl-hue-row">
        <span className="hsl-preview-dot" style={{ backgroundColor: safeHex }} />
        <input
          type="range"
          min={0}
          max={360}
          step={1}
          value={Math.round(hsv[0])}
          aria-label="Tono"
          className="hsl-hue-slider"
          onChange={(e) => emitHsv(Number(e.target.value), hsv[1], hsv[2])}
        />
        <input
          type="text"
          maxLength={7}
          value={hexDraft}
          aria-label="Código hexadecimal"
          className="hsl-hex-input"
          onChange={(e) => {
            const raw = e.target.value.toUpperCase();
            setHexDraft(raw);
            if (isValidHex(raw)) {
              const normalized = raw.startsWith('#') ? raw : `#${raw}`;
              const [r, g, b] = hexToRgb(normalized);
              setHsv(rgbToHsv(r, g, b));
              onChange(normalized.toLowerCase());
            }
          }}
        />
      </div>
    </div>
  );
};

interface ColorFieldChipProps {
  label: string;
  value: string;
  active: boolean;
  onToggle: () => void;
}

export const ColorFieldChip: React.FC<ColorFieldChipProps> = ({
  label,
  value,
  active,
  onToggle,
}) => (
  <button
    type="button"
    className={`color-chip-btn${active ? ' active' : ''}`}
    onClick={onToggle}
  >
    <span className="color-chip-swatch" style={{ backgroundColor: value }} />
    <span className="color-chip-text">
      <strong>{label}</strong>
      <small>{value.toUpperCase()}</small>
    </span>
  </button>
);
