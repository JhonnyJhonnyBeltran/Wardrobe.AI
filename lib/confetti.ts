'use client';

/**
 * Klozet Top-Layer Canvas Confetti Engine
 * Renders on a dedicated fixed Retina <canvas> mounted directly on document.body
 * with z-index: 2147483647 so confetti ALWAYS floats in front of all modals & portals.
 */

type ConfettiParticleKind = 'ribbon' | 'circle' | 'emoji' | 'kloe';

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  rotationSpeed: number;
  tilt: number;
  tiltSpeed: number;
  color: string;
  kind: ConfettiParticleKind;
  emoji?: string;
  alpha: number;
  life: number;
  maxLife: number;
  wobblePhase: number;
  wobbleSpeed: number;
}

const KLOZET_CONFETTI_COLORS = [
  '#FF66C4', // Klozet Pink
  '#ED4C9E', // Klozet Pink Dark
  '#FFB3DE', // Klozet Pink Light
  '#FFFFFF', // Pure White
  '#18181B', // Ink
  '#F472B6', // Soft Rose
];

let cachedKloeImg: HTMLImageElement | null = null;
let kloeImgLoading = false;

function getKloeImage(): HTMLImageElement | null {
  if (typeof window === 'undefined') return null;
  if (cachedKloeImg && cachedKloeImg.complete && cachedKloeImg.naturalWidth > 0) {
    return cachedKloeImg;
  }
  if (!kloeImgLoading) {
    kloeImgLoading = true;
    const img = new Image();
    img.src = '/kloe-blink-open.png';
    img.onload = () => {
      cachedKloeImg = img;
    };
    img.onerror = () => {
      kloeImgLoading = false;
    };
  }
  return cachedKloeImg;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return true;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

let activeCanvas: HTMLCanvasElement | null = null;
let activeCtx: CanvasRenderingContext2D | null = null;
let activeParticles: ConfettiParticle[] = [];
let activeRafId: number | null = null;
let lastFrameTime = 0;

function ensureTopLayerCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null;

  if (!activeCanvas || !document.body.contains(activeCanvas)) {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('data-klozet-confetti', 'true');
    canvas.style.position = 'fixed';
    canvas.style.inset = '0';
    canvas.style.width = '100vw';
    canvas.style.height = '100vh';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '2147483647';
    canvas.style.transform = 'translateZ(0)';
    document.body.appendChild(canvas);
    activeCanvas = canvas;
    activeCtx = canvas.getContext('2d');
  } else {
    // Re-append to end of body so it stays strictly above any newly-mounted modal portal
    document.body.appendChild(activeCanvas);
  }

  if (!activeCanvas || !activeCtx) return null;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (activeCanvas.width !== Math.floor(w * dpr) || activeCanvas.height !== Math.floor(h * dpr)) {
    activeCanvas.width = Math.floor(w * dpr);
    activeCanvas.height = Math.floor(h * dpr);
  }
  activeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

  return { canvas: activeCanvas, ctx: activeCtx };
}

function cleanupCanvas() {
  if (activeRafId !== null) {
    cancelAnimationFrame(activeRafId);
    activeRafId = null;
  }
  if (activeCanvas && activeCanvas.parentNode) {
    activeCanvas.parentNode.removeChild(activeCanvas);
  }
  activeCanvas = null;
  activeCtx = null;
  activeParticles = [];
}

function startLoop() {
  if (activeRafId !== null) return;
  lastFrameTime = performance.now();

  const tick = (now: number) => {
    const dt = Math.min((now - lastFrameTime) / 1000, 0.04); // cap delta at 40ms
    lastFrameTime = now;

    const surface = ensureTopLayerCanvas();
    if (!surface) {
      cleanupCanvas();
      return;
    }

    const { ctx } = surface;
    const w = window.innerWidth;
    const h = window.innerHeight;
    ctx.clearRect(0, 0, w, h);

    const kloeImg = getKloeImage();
    const gravity = 760;
    const drag = Math.pow(0.985, dt * 60);

    const nextParticles: ConfettiParticle[] = [];

    for (let i = 0; i < activeParticles.length; i++) {
      const p = activeParticles[i];
      p.life += dt;
      if (p.life >= p.maxLife || p.y > h + 80) continue;

      p.vx *= drag;
      p.vy = p.vy * drag + gravity * dt;
      p.wobblePhase += p.wobbleSpeed * dt;
      p.x += (p.vx + Math.sin(p.wobblePhase) * 28) * dt;
      p.y += p.vy * dt;
      p.rotation += p.rotationSpeed * dt;
      p.tilt += p.tiltSpeed * dt;

      const fadeStart = p.maxLife * 0.72;
      p.alpha = p.life > fadeStart ? Math.max(0, 1 - (p.life - fadeStart) / (p.maxLife - fadeStart)) : 1;

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      if (p.kind === 'kloe' && kloeImg && kloeImg.complete && kloeImg.naturalWidth > 0) {
        const s = p.size;
        ctx.drawImage(kloeImg, -s / 2, -s / 2, s, s);
      } else if (p.kind === 'emoji' && p.emoji) {
        ctx.font = `${Math.round(p.size)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.emoji, 0, 0);
      } else if (p.kind === 'circle') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const scaleY = Math.cos(p.tilt);
        ctx.scale(1, Math.max(0.22, Math.abs(scaleY)));
        ctx.fillStyle = p.color;
        const rw = p.size;
        const rh = p.size * 0.52;
        ctx.beginPath();
        ctx.roundRect(-rw / 2, -rh / 2, rw, rh, 2.5);
        ctx.fill();
      }

      ctx.restore();
      nextParticles.push(p);
    }

    activeParticles = nextParticles;

    if (activeParticles.length > 0) {
      activeRafId = requestAnimationFrame(tick);
    } else {
      cleanupCanvas();
    }
  };

  activeRafId = requestAnimationFrame(tick);
}

function spawnBurst(
  originX: number,
  originY: number,
  angleDeg: number,
  spreadDeg: number,
  count: number,
  factory: (idx: number) => Partial<ConfettiParticle>
) {
  for (let i = 0; i < count; i++) {
    const angle = ((angleDeg + (Math.random() - 0.5) * spreadDeg) * Math.PI) / 180;
    const speed = 420 + Math.random() * 440;
    const custom = factory(i);
    activeParticles.push({
      x: originX + (Math.random() - 0.5) * 24,
      y: originY + (Math.random() - 0.5) * 18,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: custom.size ?? 8 + Math.random() * 5,
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 9,
      tilt: Math.random() * Math.PI * 2,
      tiltSpeed: 4 + Math.random() * 6,
      color: custom.color ?? KLOZET_CONFETTI_COLORS[i % KLOZET_CONFETTI_COLORS.length],
      kind: custom.kind ?? (Math.random() < 0.3 ? 'circle' : 'ribbon'),
      emoji: custom.emoji,
      alpha: 1,
      life: 0,
      maxLife: custom.maxLife ?? 1.7 + Math.random() * 0.9,
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleSpeed: 3 + Math.random() * 4,
    });
  }
}

/**
 * Celebratory Klozet confetti when a new garment is added to the wardrobe.
 * Always rendered at z-index: 2147483647 (above every modal).
 */
export function launchGarmentConfetti(): void {
  if (typeof window === 'undefined' || prefersReducedMotion()) return;
  if (!ensureTopLayerCanvas()) return;

  const w = window.innerWidth;
  const h = window.innerHeight;

  // Twin side cannons + crisp center pop
  spawnBurst(w * 0.15, h * 0.78, -62, 42, 34, () => ({}));
  spawnBurst(w * 0.85, h * 0.78, -118, 42, 34, () => ({}));
  spawnBurst(w * 0.5, h * 0.55, -90, 95, 22, () => ({
    maxLife: 1.5 + Math.random() * 0.7,
  }));

  startLoop();
}

/**
 * Streak start / save / evolution confetti with 🔥 fire emojis + pink Kloe icons
 * + Klozet Pink / tier confetti ribbons. Always rendered above the streak modal.
 */
export function launchStreakConfetti(options?: {
  isEvolution?: boolean;
  accentColor?: string;
}): void {
  if (typeof window === 'undefined' || prefersReducedMotion()) return;
  if (!ensureTopLayerCanvas()) return;

  // Warm up Kloe PNG cache immediately
  getKloeImage();

  const w = window.innerWidth;
  const h = window.innerHeight;
  const isEvolution = Boolean(options?.isEvolution);
  const accent = options?.accentColor || '#FF66C4';
  const palette = [accent, '#FF66C4', '#FFB3DE', '#FF85CE', '#FFFFFF'];

  const makeStreakParticle = (idx: number): Partial<ConfettiParticle> => {
    const r = Math.random();
    if (r < 0.34) {
      return {
        kind: 'emoji',
        emoji: '🔥',
        size: 24 + Math.random() * 10,
        maxLife: 2.0 + Math.random() * 0.9,
      };
    }
    if (r < 0.56) {
      return {
        kind: 'kloe',
        size: 24 + Math.random() * 10,
        maxLife: 2.1 + Math.random() * 0.9,
      };
    }
    return {
      kind: Math.random() < 0.35 ? 'circle' : 'ribbon',
      color: palette[idx % palette.length],
      size: 8 + Math.random() * 5,
      maxLife: 1.8 + Math.random() * 0.8,
    };
  };

  const sideCount = isEvolution ? 38 : 26;
  const centerCount = isEvolution ? 34 : 22;

  spawnBurst(w * 0.14, h * 0.76, -60, 44, sideCount, makeStreakParticle);
  spawnBurst(w * 0.86, h * 0.76, -120, 44, sideCount, makeStreakParticle);
  spawnBurst(w * 0.5, h * 0.48, -90, 130, centerCount, makeStreakParticle);

  startLoop();
}
