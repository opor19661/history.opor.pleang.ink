import { useEffect, useRef } from 'react';

export type BurstType = 'hit' | 'wrong' | 'breach' | 'detonate';

export interface BurstEvent {
  id: number;
  type: BurstType;
  originX?: number; // normalized 0..1
  originY?: number; // normalized 0..1
}

interface ExplosionCanvasProps {
  burst: BurstEvent | null;
  className?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  gravity: number;
  drag: number;
  color: string;
  kind: 'ember' | 'smoke' | 'spark' | 'leopard' | 'ring';
  angle: number;
  spin: number;
  maxSize?: number;
}

export function ExplosionCanvas({ burst, className = '' }: ExplosionCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const lastBurstIdRef = useRef<number>(-1);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Seed gentle ambient floating battlefield embers
    const ambient: { x: number; y: number; vx: number; vy: number; r: number; a: number; ph: number }[] =
      Array.from({ length: 28 }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.35) * 0.45,
        vy: -(0.28 + Math.random() * 0.65),
        r: 1 + Math.random() * 2.1,
        a: 0.25 + Math.random() * 0.45,
        ph: Math.random() * Math.PI * 2,
      }));

    let tick = 0;

    const render = () => {
      tick += 0.04;
      ctx.clearRect(0, 0, width, height);

      // Draw ambient embers drifting up from the battlefield fires
      for (const e of ambient) {
        e.x += e.vx + Math.sin(tick + e.ph) * 0.22;
        e.y += e.vy;
        if (e.y < -8) {
          e.y = height + 8;
          e.x = Math.random() * width;
        }
        if (e.x < -8) e.x = width + 8;
        if (e.x > width + 8) e.x = -8;
        const flicker = 0.65 + 0.35 * Math.sin(tick * 2.5 + e.ph);
        ctx.fillStyle = `rgba(255, 168, 66, ${(e.a * flicker).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Update & draw active explosion/hit particles
      const alive: Particle[] = [];
      for (const p of particlesRef.current) {
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.angle += p.spin;
        p.alpha -= p.decay;

        if (p.alpha <= 0.01) continue;

        if (p.kind === 'ring') {
          p.size += (p.maxSize || 380) * 0.045;
          ctx.save();
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.lineWidth = Math.max(1, 18 * p.alpha);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (p.kind === 'smoke') {
          p.size *= 1.016;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.alpha * 0.65);
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
          grad.addColorStop(0, p.color);
          grad.addColorStop(1, 'rgba(18, 18, 22, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (p.kind === 'leopard') {
          // Hilarious torn leopard-print cloth shred flying outward from the boss!
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.fillStyle = '#d9b168';
          ctx.fillRect(-p.size, -p.size * 0.62, p.size * 2, p.size * 1.24);
          ctx.fillStyle = '#1b1612';
          ctx.beginPath();
          ctx.arc(-p.size * 0.35, -p.size * 0.1, p.size * 0.28, 0, Math.PI * 2);
          ctx.arc(p.size * 0.32, p.size * 0.16, p.size * 0.24, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (p.kind === 'spark') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.atan2(p.vy, p.vx));
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size * 2.2, -p.size * 0.45, p.size * 4.4, p.size * 0.9);
          ctx.restore();
        } else {
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.alpha);
          const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
          grad.addColorStop(0, '#fff7d6');
          grad.addColorStop(0.4, p.color);
          grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        alive.push(p);
      }
      particlesRef.current = alive;
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // Spawn bursts when burst prop changes
  useEffect(() => {
    if (!burst || burst.id === lastBurstIdRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    lastBurstIdRef.current = burst.id;

    const rect = canvas.getBoundingClientRect();
    const w = rect.width || 800;
    const h = rect.height || 400;
    const ox = w * (burst.originX ?? 0.5);
    const oy = h * (burst.originY ?? 0.52);

    const out: Particle[] = [];

    if (burst.type === 'hit') {
      out.push({
        x: ox,
        y: oy,
        vx: 0,
        vy: 0,
        size: 16,
        maxSize: Math.min(w, h) * 0.42,
        alpha: 0.9,
        decay: 0.045,
        gravity: 0,
        drag: 1,
        color: '#f5b041',
        kind: 'ring',
        angle: 0,
        spin: 0,
      });
      for (let i = 0; i < 36; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 2.5 + Math.random() * 8;
        out.push({
          x: ox,
          y: oy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 1.5,
          size: 3 + Math.random() * 5,
          alpha: 1,
          decay: 0.025 + Math.random() * 0.02,
          gravity: 0.14,
          drag: 0.96,
          color: i % 2 === 0 ? '#f59e0b' : '#fde047',
          kind: i % 3 === 0 ? 'spark' : 'ember',
          angle: a,
          spin: 0,
        });
      }
    } else if (burst.type === 'wrong') {
      for (let i = 0; i < 28; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 3 + Math.random() * 9;
        out.push({
          x: ox,
          y: h * 0.85,
          vx: Math.cos(a) * sp * 1.15,
          vy: -Math.abs(Math.sin(a) * sp) - 2,
          size: 3 + Math.random() * 4.5,
          alpha: 0.95,
          decay: 0.026 + Math.random() * 0.018,
          gravity: 0.18,
          drag: 0.96,
          color: i % 2 === 0 ? '#ef4444' : '#f97316',
          kind: 'spark',
          angle: a,
          spin: 0,
        });
      }
    } else if (burst.type === 'breach') {
      [0, 1].forEach((idx) => {
        out.push({
          x: ox,
          y: oy,
          vx: 0,
          vy: 0,
          size: 18 + idx * 14,
          maxSize: Math.min(w, h) * (0.72 + idx * 0.25),
          alpha: 0.95,
          decay: 0.028 - idx * 0.006,
          gravity: 0,
          drag: 1,
          color: idx === 0 ? '#fef08a' : '#ef4444',
          kind: 'ring',
          angle: 0,
          spin: 0,
        });
      });
      for (let i = 0; i < 60; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 4 + Math.random() * 12;
        out.push({
          x: ox,
          y: oy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 2,
          size: 4 + Math.random() * 7,
          alpha: 1,
          decay: 0.018 + Math.random() * 0.016,
          gravity: 0.12,
          drag: 0.96,
          color: i % 3 === 0 ? '#ef4444' : '#fbbf24',
          kind: i % 4 === 0 ? 'leopard' : i % 2 === 0 ? 'ember' : 'spark',
          angle: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 0.35,
        });
      }
    } else if (burst.type === 'detonate') {
      // Full-scale dramatic teacher detonation!
      ['#ffffff', '#fbbf24', '#ef4444'].forEach((color, idx) => {
        out.push({
          x: ox,
          y: oy,
          vx: 0,
          vy: 0,
          size: 20 + idx * 18,
          maxSize: Math.max(w, h) * (0.85 + idx * 0.2),
          alpha: 1,
          decay: 0.022 - idx * 0.004,
          gravity: 0,
          drag: 1,
          color,
          kind: 'ring',
          angle: 0,
          spin: 0,
        });
      });

      // Massive fireball core
      for (let i = 0; i < 75; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 1.5 + Math.random() * 14;
        out.push({
          x: ox + (Math.random() - 0.5) * 32,
          y: oy + (Math.random() - 0.5) * 32,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 2.4,
          size: 16 + Math.random() * 34,
          alpha: 1,
          decay: 0.011 + Math.random() * 0.012,
          gravity: -0.025,
          drag: 0.945,
          color: i % 3 === 0 ? '#f97316' : i % 2 === 0 ? '#facc15' : '#dc2626',
          kind: 'ember',
          angle: 0,
          spin: 0,
        });
      }

      // Billowing dark smoke plumes
      for (let i = 0; i < 48; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 1 + Math.random() * 9.5;
        out.push({
          x: ox + (Math.random() - 0.5) * 48,
          y: oy + (Math.random() - 0.5) * 48,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 1.8,
          size: 26 + Math.random() * 44,
          alpha: 0.92,
          decay: 0.0065 + Math.random() * 0.006,
          gravity: -0.035,
          drag: 0.96,
          color: i % 2 === 0 ? '#262321' : '#3a2d24',
          kind: 'smoke',
          angle: 0,
          spin: 0,
        });
      }

      // High-velocity sparks
      for (let i = 0; i < 65; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 6 + Math.random() * 18;
        out.push({
          x: ox,
          y: oy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 3,
          size: 3 + Math.random() * 5,
          alpha: 1,
          decay: 0.014 + Math.random() * 0.016,
          gravity: 0.22,
          drag: 0.975,
          color: i % 2 === 0 ? '#fef08a' : '#fb923c',
          kind: 'spark',
          angle: a,
          spin: 0,
        });
      }

      // Iconic flying leopard-print shreds from the exploded boss outfit!
      for (let i = 0; i < 42; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 4.5 + Math.random() * 13;
        out.push({
          x: ox + (Math.random() - 0.5) * 28,
          y: oy + (Math.random() - 0.5) * 28,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 5.5,
          size: 7 + Math.random() * 8,
          alpha: 1,
          decay: 0.0085 + Math.random() * 0.006,
          gravity: 0.19,
          drag: 0.978,
          color: '#d9b168',
          kind: 'leopard',
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.38,
        });
      }
    }

    particlesRef.current.push(...out);
  }, [burst]);

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none select-none ${className}`}
      aria-hidden="true"
    />
  );
}
