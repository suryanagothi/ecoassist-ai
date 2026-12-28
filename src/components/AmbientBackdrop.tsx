import { useEffect, useRef } from 'react';

export type AmbientMode = 'eco-video' | 'leaves' | 'canopy' | 'custom-video' | 'off';

interface AmbientBackdropProps {
  mode: AmbientMode;
  reducedMotion: boolean;
  customVideoUrl?: string | null;
}

interface LeafParticle {
  x: number;
  y: number;
  size: number;
  speedY: number;
  driftX: number;
  swayAmp: number;
  swayFreq: number;
  angle: number;
  spin: number;
  opacity: number;
  color: string;
  phase: number;
}

const LEAF_COLORS = [
  '#2D6A4F',
  '#40916C',
  '#52B788',
  '#74C69D',
  '#8C9A5B',
  '#C89F5D',
];

/**
 * Calm, readable sustainability backdrop for the Dashboard.
 * - "leaves": smooth drifting & rotating botanical leaves via HTML5 Canvas
 * - "canopy": animated sunlit forest canopy & floating pollen video-like loop
 * - "custom-video": plays the user's own MP4 generated in Video Studio
 * Always respects reduced motion and keeps foreground cards high-contrast.
 */
export function AmbientBackdrop({
  mode,
  reducedMotion,
  customVideoUrl,
}: AmbientBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (mode !== 'leaves' && mode !== 'canopy') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = canvas.parentElement?.clientWidth || 800;
    let height = canvas.parentElement?.clientHeight || 500;

    const resize = () => {
      width = canvas.parentElement?.clientWidth || 800;
      height = canvas.parentElement?.clientHeight || 500;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const leafCount = 26;
    const leaves: LeafParticle[] = Array.from({ length: leafCount }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      size: 7 + Math.random() * 11,
      speedY: 16 + Math.random() * 24,
      driftX: -8 + Math.random() * 16,
      swayAmp: 14 + Math.random() * 22,
      swayFreq: 0.7 + Math.random() * 0.9,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 1.1,
      opacity: 0.22 + Math.random() * 0.34,
      color: LEAF_COLORS[i % LEAF_COLORS.length],
      phase: Math.random() * Math.PI * 2,
    }));

    const motes = Array.from({ length: 34 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.5 + Math.random() * 3.5,
      speedY: -6 - Math.random() * 10,
      alpha: 0.14 + Math.random() * 0.26,
      phase: Math.random() * Math.PI * 2,
    }));

    const drawLeaf = (leaf: LeafParticle) => {
      ctx.save();
      ctx.translate(leaf.x, leaf.y);
      ctx.rotate(leaf.angle);
      ctx.globalAlpha = leaf.opacity;
      ctx.fillStyle = leaf.color;

      // Botanical tapered leaf silhouette
      ctx.beginPath();
      ctx.moveTo(0, -leaf.size);
      ctx.bezierCurveTo(
        leaf.size * 0.78,
        -leaf.size * 0.45,
        leaf.size * 0.72,
        leaf.size * 0.55,
        0,
        leaf.size
      );
      ctx.bezierCurveTo(
        -leaf.size * 0.72,
        leaf.size * 0.55,
        -leaf.size * 0.78,
        -leaf.size * 0.45,
        0,
        -leaf.size
      );
      ctx.fill();

      // Subtle central vein
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(0, -leaf.size * 0.72);
      ctx.lineTo(0, leaf.size * 0.78);
      ctx.stroke();

      ctx.restore();
    };

    const renderFrame = (timeSec: number, dt: number) => {
      ctx.clearRect(0, 0, width, height);

      if (mode === 'canopy') {
        // Soft sunlit canopy atmosphere gradient
        const grad = ctx.createLinearGradient(0, 0, width, height);
        grad.addColorStop(0, '#E3F0E7');
        grad.addColorStop(0.5, '#EFF6F0');
        grad.addColorStop(1, '#E2EFEF');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);

        // Moving golden sunbeams
        for (let i = 0; i < 4; i++) {
          const beamX = width * (0.18 + i * 0.24) + Math.sin(timeSec * 0.28 + i) * 38;
          const beamGrad = ctx.createLinearGradient(beamX, 0, beamX + 120, height);
          beamGrad.addColorStop(0, 'rgba(244, 211, 130, 0.24)');
          beamGrad.addColorStop(0.7, 'rgba(244, 211, 130, 0.06)');
          beamGrad.addColorStop(1, 'rgba(244, 211, 130, 0)');
          ctx.fillStyle = beamGrad;
          ctx.beginPath();
          ctx.moveTo(beamX - 45, 0);
          ctx.lineTo(beamX + 65, 0);
          ctx.lineTo(beamX + 220, height);
          ctx.lineTo(beamX + 70, height);
          ctx.closePath();
          ctx.fill();
        }

        // Gentle rolling mist ribbons
        for (let r = 0; r < 2; r++) {
          ctx.fillStyle = r === 0 ? 'rgba(82, 183, 136, 0.08)' : 'rgba(29, 111, 138, 0.06)';
          ctx.beginPath();
          ctx.moveTo(0, height);
          for (let x = 0; x <= width; x += 24) {
            const wave =
              Math.sin(x * 0.008 + timeSec * (0.4 + r * 0.15) + r * 2) * 18 +
              height * (0.76 + r * 0.1);
            ctx.lineTo(x, wave);
          }
          ctx.lineTo(width, height);
          ctx.closePath();
          ctx.fill();
        }

        // Floating sunlit pollen motes
        for (const m of motes) {
          if (!reducedMotion) {
            m.y += m.speedY * dt;
            m.x += Math.sin(timeSec * 0.7 + m.phase) * 8 * dt;
            if (m.y < -10) {
              m.y = height + 10;
              m.x = Math.random() * width;
            }
          }
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(217, 155, 43, ${m.alpha})`;
          ctx.fill();
        }
      } else {
        // Falling leaves base tint
        const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
        bgGrad.addColorStop(0, '#EFF5EE');
        bgGrad.addColorStop(1, '#F9FBF7');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, width, height);
      }

      // Draw drifting botanical leaves (fewer/softer in canopy mode)
      const count = mode === 'leaves' ? leaves.length : 10;
      for (let i = 0; i < count; i++) {
        const leaf = leaves[i];
        if (!reducedMotion) {
          leaf.y += leaf.speedY * dt;
          leaf.x += (leaf.driftX + Math.sin(timeSec * leaf.swayFreq + leaf.phase) * leaf.swayAmp) * dt;
          leaf.angle += leaf.spin * dt;
          if (leaf.y > height + leaf.size * 2) {
            leaf.y = -leaf.size * 2;
            leaf.x = Math.random() * width;
          }
          if (leaf.x < -30) leaf.x = width + 24;
          if (leaf.x > width + 30) leaf.x = -24;
        }
        drawLeaf(leaf);
      }
    };

    if (reducedMotion) {
      renderFrame(0, 0);
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      renderFrame(now / 1000, dt);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    const observer = new ResizeObserver(() => resize());
    if (canvas.parentElement) observer.observe(canvas.parentElement);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [mode, reducedMotion]);

  if (mode === 'off') return null;

  if (mode === 'eco-video') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
      >
        {!reducedMotion ? (
          <video
            src="/assets/eco-bg.mp4"
            autoPlay
            loop
            muted
            playsInline
            className="h-full w-full object-cover opacity-38"
          />
        ) : (
          <div className="h-full w-full bg-gradient-to-br from-[#DFEEE4] via-[#EFF6F0] to-[#DCEBE8]" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#F5FAF5]/68 via-[#FFFFFF]/58 to-[#F0F6EF]/72" />
      </div>
    );
  }

  if (mode === 'custom-video' && customVideoUrl) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
      >
        <video
          src={customVideoUrl}
          autoPlay
          loop
          muted
          playsInline
          className="h-full w-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#F6FAF5]/75 via-[#FFFFFF]/70 to-[#F2F7F1]/80" />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
