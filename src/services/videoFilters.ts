export type VideoFilterId =
  | 'none'
  | 'green_screen'
  | 'bw'
  | 'noir'
  | 'warm'
  | 'cool'
  | 'cinema'
  | 'vintage'
  | 'soft';

export type GreenScreenBgId = 'oled' | 'studio' | 'night' | 'grid' | 'blur' | 'image';

export interface VideoFilterPreset {
  id: VideoFilterId;
  label: string;
  cssFilter: string;
}

export const VIDEO_FILTER_PRESETS: VideoFilterPreset[] = [
  { id: 'none', label: 'Normal', cssFilter: 'none' },
  { id: 'green_screen', label: 'Pantalla verde', cssFilter: 'none' },
  { id: 'bw', label: 'B&N', cssFilter: 'grayscale(1) contrast(1.08)' },
  { id: 'noir', label: 'Noir', cssFilter: 'grayscale(1) contrast(1.42) brightness(0.9)' },
  { id: 'warm', label: 'Cálido', cssFilter: 'sepia(0.28) saturate(1.22) brightness(1.04)' },
  { id: 'cool', label: 'Frío', cssFilter: 'hue-rotate(16deg) saturate(1.1) brightness(1.02)' },
  { id: 'cinema', label: 'Cine', cssFilter: 'contrast(1.18) saturate(0.84) brightness(0.96)' },
  { id: 'vintage', label: 'Retro', cssFilter: 'sepia(0.45) contrast(0.94) brightness(1.03)' },
  { id: 'soft', label: 'Suave', cssFilter: 'brightness(1.08) contrast(0.92) saturate(1.05)' },
];

export const GREEN_SCREEN_BGS: { id: GreenScreenBgId; label: string }[] = [
  { id: 'oled', label: 'Negro' },
  { id: 'studio', label: 'Estudio' },
  { id: 'night', label: 'Noche' },
  { id: 'grid', label: 'Rejilla' },
  { id: 'blur', label: 'Blur' },
  { id: 'image', label: 'Foto' },
];

export interface VideoFilterOptions {
  filter: VideoFilterId;
  greenBg: GreenScreenBgId;
  greenSensitivity: number; // 0.1 to 1.0 (default ~0.55)
  greenBgImageUrl?: string;
  lowEnd?: boolean;
}

export class VideoFilterProcessor {
  private video: HTMLVideoElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private bgCanvas: HTMLCanvasElement;
  private bgCtx: CanvasRenderingContext2D | null;
  private bgImage: HTMLImageElement | null = null;
  private bgImageSrc = '';
  private outputStream: MediaStream | null = null;
  private rafId: number | null = null;
  private options: VideoFilterOptions;
  private running = false;
  private lastFrameTime = 0;

  constructor(options: VideoFilterOptions) {
    this.options = { ...options };
    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.autoplay = true;

    this.canvas = document.createElement('canvas');
    this.canvas.width = options.lowEnd ? 320 : 420;
    this.canvas.height = options.lowEnd ? 240 : 315;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });

    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.width = this.canvas.width;
    this.bgCanvas.height = this.canvas.height;
    this.bgCtx = this.bgCanvas.getContext('2d');

    if (options.greenBgImageUrl) {
      this.setBgImage(options.greenBgImageUrl);
    }
    this.rebuildBackground();
  }

  public updateOptions(next: Partial<VideoFilterOptions>) {
    const prevBg = this.options.greenBg;
    const prevImg = this.options.greenBgImageUrl;
    const prevLow = this.options.lowEnd;
    this.options = { ...this.options, ...next };

    if (prevLow !== this.options.lowEnd) {
      this.canvas.width = this.options.lowEnd ? 320 : 420;
      this.canvas.height = this.options.lowEnd ? 240 : 315;
      this.bgCanvas.width = this.canvas.width;
      this.bgCanvas.height = this.canvas.height;
      this.rebuildBackground();
    }
    if (this.options.greenBgImageUrl && this.options.greenBgImageUrl !== prevImg) {
      this.setBgImage(this.options.greenBgImageUrl);
    } else if (prevBg !== this.options.greenBg) {
      this.rebuildBackground();
    }
  }

  private setBgImage(url: string) {
    if (!url || url === this.bgImageSrc) return;
    this.bgImageSrc = url;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      this.bgImage = img;
      this.rebuildBackground();
    };
    img.src = url;
  }

  private rebuildBackground() {
    const ctx = this.bgCtx;
    if (!ctx) return;
    const w = this.bgCanvas.width;
    const h = this.bgCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const bg = this.options.greenBg;
    if (bg === 'oled') {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, w, h);
      return;
    }

    if (bg === 'studio') {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.36, 12, w * 0.5, h * 0.5, w * 0.72);
      grad.addColorStop(0, '#2a2a30');
      grad.addColorStop(0.55, '#121216');
      grad.addColorStop(1, '#040406');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      return;
    }

    if (bg === 'night') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#05060b');
      grad.addColorStop(0.58, '#131622');
      grad.addColorStop(1, '#07080d');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      // Minimal monochrome bokeh lights
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      for (let i = 0; i < 14; i++) {
        const bx = ((i * 83) % w);
        const by = h * 0.45 + ((i * 37) % Math.round(h * 0.45));
        const br = 6 + (i % 5) * 4;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (bg === 'grid') {
      ctx.fillStyle = '#060608';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 1;
      const step = 28;
      for (let x = 0; x <= w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y <= h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      return;
    }

    if (bg === 'image' && this.bgImage) {
      const img = this.bgImage;
      const scale = Math.max(w / img.width, h / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
      return;
    }

    // Fallback dark obsidian backdrop
    ctx.fillStyle = '#0b0b0e';
    ctx.fillRect(0, 0, w, h);
  }

  public start(sourceVideoStream: MediaStream): MediaStream {
    this.video.srcObject = sourceVideoStream;
    this.video.play().catch(() => {});

    const fps = this.options.lowEnd ? 18 : 24;
    if (!this.outputStream) {
      this.outputStream = this.canvas.captureStream(fps);
    }

    if (!this.running) {
      this.running = true;
      this.loop(0);
    }
    return this.outputStream;
  }

  private loop = (ts: number) => {
    if (!this.running) return;
    const minInterval = this.options.lowEnd ? 50 : 38;
    if (ts - this.lastFrameTime >= minInterval) {
      this.lastFrameTime = ts;
      this.renderFrame();
    }
    this.rafId = window.requestAnimationFrame(this.loop);
  };

  private renderFrame() {
    const ctx = this.ctx;
    if (!ctx || this.video.readyState < 2) return;

    const w = this.canvas.width;
    const h = this.canvas.height;
    const vw = this.video.videoWidth || w;
    const vh = this.video.videoHeight || h;

    // Cover-crop camera feed cleanly into canvas
    const scale = Math.max(w / vw, h / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    const dx = (w - dw) / 2;
    const dy = (h - dh) / 2;

    const preset = VIDEO_FILTER_PRESETS.find((p) => p.id === this.options.filter);

    if (this.options.filter === 'green_screen') {
      // Draw raw video frame first
      ctx.filter = 'none';
      ctx.drawImage(this.video, dx, dy, dw, dh);
      const frame = ctx.getImageData(0, 0, w, h);
      const data = frame.data;

      // Ensure background buffer is ready
      if (this.options.greenBg === 'blur') {
        const bctx = this.bgCtx;
        if (bctx) {
          bctx.filter = 'blur(12px) brightness(0.75)';
          bctx.drawImage(this.video, dx, dy, dw, dh);
          bctx.filter = 'none';
        }
      }
      const bgData = this.bgCtx ? this.bgCtx.getImageData(0, 0, w, h).data : null;

      // Tunable chroma-key ratio & green floor based on sensitivity slider (0.1..1.0)
      const s = Math.max(0.1, Math.min(1, this.options.greenSensitivity));
      const ratio = 1.48 - s * 0.42; // lower ratio => removes more greens (higher sensitivity)
      const minGreen = 98 - s * 46;
      const diffFloor = 46 - s * 28;

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const maxRB = r > b ? r : b;

        if (g > minGreen && g > maxRB * ratio && g - maxRB > diffFloor) {
          // Strong green pixel -> replace fully with selected background
          if (bgData) {
            data[i] = bgData[i];
            data[i + 1] = bgData[i + 1];
            data[i + 2] = bgData[i + 2];
          } else {
            data[i] = 0;
            data[i + 1] = 0;
            data[i + 2] = 0;
          }
          data[i + 3] = 255;
        } else if (g > minGreen * 0.85 && g > maxRB * (ratio * 0.92) && g - maxRB > diffFloor * 0.55) {
          // Soft edge spill reduction + gentle blend
          const t = Math.min(1, Math.max(0, (g - maxRB - diffFloor * 0.55) / (diffFloor * 0.55 + 1)));
          const despillG = Math.min(g, maxRB + 10);
          if (bgData) {
            data[i] = Math.round(r * (1 - t) + bgData[i] * t);
            data[i + 1] = Math.round(despillG * (1 - t) + bgData[i + 1] * t);
            data[i + 2] = Math.round(b * (1 - t) + bgData[i + 2] * t);
          } else {
            data[i + 1] = despillG;
          }
        }
      }

      ctx.putImageData(frame, 0, 0);
      return;
    }

    ctx.filter = preset?.cssFilter || 'none';
    ctx.drawImage(this.video, dx, dy, dw, dh);
    ctx.filter = 'none';
  }

  public getVideoTrack(): MediaStreamTrack | null {
    return this.outputStream?.getVideoTracks()[0] || null;
  }

  public stop() {
    this.running = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.outputStream) {
      this.outputStream.getTracks().forEach((t) => t.stop());
      this.outputStream = null;
    }
    this.video.srcObject = null;
  }
}
