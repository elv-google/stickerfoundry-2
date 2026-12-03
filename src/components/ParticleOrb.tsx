import React, { useEffect, useRef } from 'react';

export type OrbVariant = 'processing' | 'refining' | 'retrying' | 'staging';

const ORB_PALETTES: Record<
  OrbVariant,
  { primary: [number, number, number]; accent: [number, number, number]; glow: string }
> = {
  processing: {
    primary: [96, 165, 250],
    accent: [56, 189, 248],
    glow: 'rgba(59, 130, 246, 0.18)',
  },
  refining: {
    primary: [192, 132, 252],
    accent: [244, 114, 182],
    glow: 'rgba(168, 85, 247, 0.18)',
  },
  retrying: {
    primary: [251, 191, 36],
    accent: [254, 240, 138],
    glow: 'rgba(251, 191, 36, 0.18)',
  },
  staging: {
    primary: [161, 161, 170],
    accent: [228, 228, 231],
    glow: 'rgba(255, 255, 255, 0.10)',
  },
};

interface ParticleOrbProps {
  variant?: OrbVariant;
  size?: number;
  containerRef?: React.RefObject<HTMLElement | null>;
  trackWindow?: boolean;
  className?: string;
}

export function ParticleOrb({
  variant = 'processing',
  size = 80,
  containerRef,
  trackWindow = false,
  className = '',
}: ParticleOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    const palette = ORB_PALETTES[variant] || ORB_PALETTES.processing;
    const count = size <= 24 ? 36 : variant === 'staging' ? 72 : 112;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    const points = Array.from({ length: count }, (_, idx) => {
      const y = 1 - (idx / Math.max(1, count - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * idx;
      return {
        i: idx,
        frac: idx / count,
        bx: Math.cos(theta) * r,
        by: y,
        bz: Math.sin(theta) * r,
        band: idx % 6,
        strand: idx % 3,
        ox: 0,
        oy: 0,
        vx: 0,
        vy: 0,
      };
    });

    const pointer = {
      x: size / 2,
      y: size / 2,
      nx: 0,
      ny: 0,
      inside: false,
    };

    let hoverMix = 0;
    let tiltX = 0;
    let tiltY = 0;
    let phase = Math.random() * 10;
    let burst = 0;
    let lastTime = performance.now();
    let rafId = 0;
    let running = false;
    let visible = true;
    let rect = canvas.getBoundingClientRect();

    const updateRect = () => {
      if (canvas) rect = canvas.getBoundingClientRect();
    };

    window.addEventListener('resize', updateRect);
    window.addEventListener('scroll', updateRect, { passive: true });

    const targetEl = containerRef?.current || canvas;

    const triggerBurst = () => {
      burst = 1;
      for (const pt of points) {
        const angle = Math.atan2(pt.by, pt.bx) + (Math.random() - 0.5) * 0.5;
        const speed = (10 + Math.random() * 8) * (size / 84);
        pt.vx += Math.cos(angle) * speed * 12;
        pt.vy += Math.sin(angle) * speed * 12;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
      if (trackWindow) {
        pointer.inside =
          Math.hypot(pointer.x - size / 2, pointer.y - size / 2) < size * 0.85;
        const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
        const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
        pointer.nx = Math.max(-1, Math.min(1, nx));
        pointer.ny = Math.max(-1, Math.min(1, ny));
      } else {
        const tRect =
          targetEl === canvas ? rect : targetEl.getBoundingClientRect();
        pointer.nx = Math.max(
          -1,
          Math.min(
            1,
            ((e.clientX - tRect.left) / Math.max(1, tRect.width) - 0.5) * 2
          )
        );
        pointer.ny = Math.max(
          -1,
          Math.min(
            1,
            ((e.clientY - tRect.top) / Math.max(1, tRect.height) - 0.5) * 2
          )
        );
        pointer.inside = true;
      }
    };

    const onPointerLeave = () => {
      pointer.inside = false;
    };

    const onPointerDown = () => {
      if (trackWindow) {
        if (pointer.inside) triggerBurst();
      } else {
        triggerBurst();
      }
    };

    if (trackWindow) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerdown', onPointerDown, { passive: true });
    } else {
      targetEl.addEventListener('pointermove', onPointerMove as EventListener);
      targetEl.addEventListener(
        'pointerleave',
        onPointerLeave as EventListener
      );
      targetEl.addEventListener('pointerdown', onPointerDown as EventListener);
    }

    const renderFrame = (now: number) => {
      if (!visible || document.visibilityState === 'hidden') {
        running = false;
        return;
      }

      const dt = Math.min(0.04, (now - lastTime) / 1000);
      lastTime = now;

      hoverMix += ((pointer.inside ? 1 : 0) - hoverMix) * 0.12;
      burst = Math.max(0, burst - dt * 2.2);
      phase += dt * (1 + hoverMix * 0.85);

      const targetYaw = pointer.inside ? pointer.nx * 0.65 : 0;
      const targetPitch = pointer.inside ? -pointer.ny * 0.65 : 0;
      tiltX += (targetPitch - tiltX) * 0.12;
      tiltY += (targetYaw - tiltY) * 0.12;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const radius = size * 0.35;
      const yaw = phase * 0.9 + tiltY;
      const pitch = 0.32 + Math.sin(phase * 0.5) * 0.12 + tiltX;

      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);

      const projected: Array<{
        sx: number;
        sy: number;
        z: number;
        flare: number;
      }> = [];

      for (const pt of points) {
        let px = pt.bx;
        let py = pt.by;
        let pz = pt.bz;
        let flare = 0;

        if (variant === 'processing') {
          if (pt.i % 6 === 0) {
            const a = phase * 2.1 + pt.i;
            const inc = ((pt.i % 3) - 1) * 0.65;
            const ox = Math.cos(a) * 1.22;
            const oz = Math.sin(a) * 1.22;
            px = ox;
            py = oz * Math.sin(inc);
            pz = oz * Math.cos(inc);
            flare = 0.85;
          } else {
            const sweep = (phase * 1.8) % (Math.PI * 2);
            const ang = Math.atan2(pz, px) + Math.PI;
            const diff = Math.abs(
              ((ang - sweep + Math.PI * 3) % (Math.PI * 2)) - Math.PI
            );
            flare = Math.max(0, 1 - diff / 0.55);
            const boost = 1 + flare * 0.12;
            px *= boost;
            py *= boost;
            pz *= boost;
          }
        } else if (variant === 'refining') {
          const s = pt.strand;
          const a = pt.frac * Math.PI * 2 + phase * 1.35 + (s * Math.PI * 2) / 3;
          const wave = Math.sin(a * 3 - phase * 2.2) * 0.28;
          const ringR = 0.88 + Math.cos(a * 3 + s * 2.1) * 0.2;
          const plane = (s - 1) * 0.55 + Math.sin(phase * 0.7 + s) * 0.2;
          const rx = Math.cos(a) * ringR;
          const rz = Math.sin(a) * ringR;
          px = rx;
          py = wave * Math.cos(plane) - rz * Math.sin(plane);
          pz = wave * Math.sin(plane) + rz * Math.cos(plane);
          flare = (Math.sin(a * 2 + phase * 3) + 1) * 0.45;
        } else if (variant === 'retrying') {
          const cycle = (phase * 0.85) % 1;
          const pulse = cycle < 0.55 ? Math.sin((cycle / 0.55) * Math.PI) : 0;
          const smooth = pulse * pulse * (3 - 2 * pulse);
          const dir = pt.band % 2 === 0 ? 1 : -1;
          const twist = smooth * dir * (0.9 + (pt.band % 3) * 0.35);
          const ct = Math.cos(twist);
          const st = Math.sin(twist);
          const nx = px * ct - pz * st;
          const nz = pz * ct + px * st;
          px = nx;
          pz = nz;
          py += Math.sin(smooth * Math.PI * 2 + pt.band) * 0.06 * smooth;
          flare =
            cycle >= 0.55 && cycle < 0.72
              ? 1 - (cycle - 0.55) / 0.17
              : smooth * 0.5;
        } else {
          const a = pt.frac * Math.PI * 2;
          const rr =
            1 +
            0.12 * Math.sin(a * 3 - phase * 1.6) +
            0.08 * Math.cos(a * 5 + phase * 1.1);
          const layer = ((pt.i % 3) - 1) * 0.12;
          px = Math.cos(a + phase * 0.35) * rr;
          py = Math.sin(a + phase * 0.35) * rr;
          pz = Math.sin(a * 2 + phase * 1.4) * 0.28 + layer;
          flare = (Math.sin(a * 3 - phase * 2) + 1) * 0.35;
        }

        const x1 = px * cosY - pz * sinY;
        const z1 = pz * cosY + px * sinY;
        const y2 = py * cosP - z1 * sinP;
        const z2 = z1 * cosP + py * sinP;

        const persp = 2.6 / (2.6 - z2 * 0.65);
        const baseSx = cx + x1 * radius * persp;
        const baseSy = cy + y2 * radius * persp;
        const curSx = baseSx + pt.ox;
        const curSy = baseSy + pt.oy;

        const repelRadius = size * 0.48;
        if (hoverMix > 0.01) {
          const dx = curSx - pointer.x;
          const dy = curSy - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < repelRadius && dist > 0.001) {
            const falloff = 1 - dist / repelRadius;
            const push = falloff * falloff * 420 * hoverMix;
            const swirl = falloff * 140 * hoverMix;
            const ux = dx / dist;
            const uy = dy / dist;
            pt.vx += (ux * push - uy * swirl) * dt;
            pt.vy += (uy * push + ux * swirl) * dt;
            flare = Math.min(1, flare + falloff * 0.85);
          }
        }

        pt.vx += (-175 * pt.ox - 13 * pt.vx) * dt;
        pt.vy += (-175 * pt.oy - 13 * pt.vy) * dt;
        pt.ox += pt.vx * dt;
        pt.oy += pt.vy * dt;

        projected.push({
          sx: baseSx + pt.ox,
          sy: baseSy + pt.oy,
          z: z2,
          flare: Math.min(1, flare + burst * 0.7),
        });
      }

      projected.sort((a, b) => a.z - b.z);

      if (
        size > 24 &&
        (variant === 'processing' || variant === 'refining' || hoverMix > 0.2)
      ) {
        ctx.lineWidth = 0.75;
        const maxLinkDist = size * 0.21;
        for (let i = 0; i < projected.length; i++) {
          const p1 = projected[i];
          if (p1.z < 0.05) continue;
          let links = 0;
          for (let j = i + 1; j < projected.length && links < 2; j++) {
            const p2 = projected[j];
            if (p2.z < 0.05) continue;
            const d = Math.hypot(p1.sx - p2.sx, p1.sy - p2.sy);
            if (d < maxLinkDist) {
              const alpha =
                (1 - d / maxLinkDist) *
                (0.14 + Math.max(p1.flare, p2.flare) * 0.25 + hoverMix * 0.15);
              const [ar, ag, ab] = palette.accent;
              ctx.strokeStyle = `rgba(${ar},${ag},${ab},${alpha.toFixed(3)})`;
              ctx.beginPath();
              ctx.moveTo(p1.sx, p1.sy);
              ctx.lineTo(p2.sx, p2.sy);
              ctx.stroke();
              links++;
            }
          }
        }
      }

      if (burst > 0.01 && size > 24) {
        const [ar, ag, ab] = palette.accent;
        ctx.strokeStyle = `rgba(${ar},${ag},${ab},${(burst * 0.55).toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, radius * (1.5 - burst * 0.9), 0, Math.PI * 2);
        ctx.stroke();
      }

      const scaleUnit = size / 64;
      for (const p of projected) {
        const depth = Math.max(0, Math.min(1, (p.z + 1.15) / 2.3));
        const fl = p.flare;
        const r = Math.round(
          palette.primary[0] + (palette.accent[0] - palette.primary[0]) * fl
        );
        const g = Math.round(
          palette.primary[1] + (palette.accent[1] - palette.primary[1]) * fl
        );
        const b = Math.round(
          palette.primary[2] + (palette.accent[2] - palette.primary[2]) * fl
        );
        const alpha = (0.16 + depth * 0.72) * (0.82 + fl * 0.18);
        const dotR = (0.75 + depth * 1.25 + fl * 0.65) * scaleUnit;

        if (fl > 0.45 && depth > 0.5 && size > 24) {
          ctx.fillStyle = `rgba(${r},${g},${b},${(alpha * 0.24).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, dotR * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, dotR, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    const start = () => {
      if (!running && visible && document.visibilityState !== 'hidden') {
        running = true;
        lastTime = performance.now();
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const stop = () => {
      if (running) {
        running = false;
        cancelAnimationFrame(rafId);
      }
    };

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            if (visible) {
              updateRect();
              start();
            } else {
              stop();
            }
          })
        : null;

    observer?.observe(canvas);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        updateRect();
        start();
      } else {
        stop();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    start();

    return () => {
      stop();
      observer?.disconnect();
      window.removeEventListener('resize', updateRect);
      window.removeEventListener('scroll', updateRect);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (trackWindow) {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerdown', onPointerDown);
      } else {
        targetEl.removeEventListener(
          'pointermove',
          onPointerMove as EventListener
        );
        targetEl.removeEventListener(
          'pointerleave',
          onPointerLeave as EventListener
        );
        targetEl.removeEventListener(
          'pointerdown',
          onPointerDown as EventListener
        );
      }
    };
  }, [variant, size, containerRef, trackWindow]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={`${variant} indicator`}
      style={{ width: size, height: size, display: 'block' }}
      className={className}
    />
  );
}
