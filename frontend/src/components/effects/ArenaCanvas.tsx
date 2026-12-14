import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
}

interface LightNode {
  xRatio: number;
  yRatio: number;
  radius: number;
  color: string;
  phase: number;
}

/**
 * Lightweight HTML5 Canvas backdrop rendering a perspective cyber-grid,
 * floating digital data particles, and subtle Neon Cyan / Neon Orange light nodes.
 */
export function ArenaCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const particles: Particle[] = Array.from({ length: 42 }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -0.15 - Math.random() * 0.35,
      size: 1.2 + Math.random() * 1.8,
      color: idx % 3 === 0 ? '#FF5E00' : '#00F0FF',
      alpha: 0.2 + Math.random() * 0.45,
    }));

    const nodes: LightNode[] = [
      { xRatio: 0.18, yRatio: 0.22, radius: 220, color: 'rgba(0, 240, 255, 0.08)', phase: 0 },
      { xRatio: 0.82, yRatio: 0.72, radius: 260, color: 'rgba(255, 94, 0, 0.07)', phase: 2.1 },
      { xRatio: 0.52, yRatio: 0.48, radius: 200, color: 'rgba(0, 240, 255, 0.05)', phase: 4.2 },
    ];

    let tick = 0;

    const render = () => {
      tick += 0.012;
      ctx.clearRect(0, 0, width, height);

      // Ambient light nodes
      for (const node of nodes) {
        const pulse = 1 + Math.sin(tick + node.phase) * 0.08;
        const cx = width * node.xRatio;
        const cy = height * node.yRatio;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, node.radius * pulse);
        grad.addColorStop(0, node.color);
        grad.addColorStop(1, 'rgba(7, 9, 14, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      // Perspective cyber-grid along lower horizon
      const horizonY = height * 0.56;
      const centerX = width * 0.5;
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.075)';
      ctx.lineWidth = 1;

      const verticalLines = 16;
      for (let i = -verticalLines; i <= verticalLines; i++) {
        const topX = centerX + i * 32;
        const bottomX = centerX + i * 155;
        ctx.beginPath();
        ctx.moveTo(topX, horizonY);
        ctx.lineTo(bottomX, height);
        ctx.stroke();
      }

      const horizontalRows = 10;
      const scrollOffset = (tick * 0.35) % 1;
      for (let r = 0; r < horizontalRows; r++) {
        const progress = (r + scrollOffset) / horizontalRows;
        const y = horizonY + Math.pow(progress, 1.85) * (height - horizonY);
        ctx.strokeStyle = `rgba(0, 240, 255, ${0.03 + progress * 0.08})`;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();

      // Floating digital data particles
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -10) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;

        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);
      }
      ctx.globalAlpha = 1;

      animationId = requestAnimationFrame(render);
    };

    animationId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 opacity-90"
    />
  );
}
