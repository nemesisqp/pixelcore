export type ParticleMode = 'all' | 'fireflies' | 'sakura' | 'off';

interface Petal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  swayPhase: number;
  alpha: number;
}

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  speed: number;
}

export function initAmbientParticles(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      setMode(_m: ParticleMode) {},
      getMode(): ParticleMode {
        return 'off';
      },
    };
  }

  let width = 0;
  let height = 0;
  let mode: ParticleMode = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'all';
  let rafId = 0;
  let lastTime = performance.now();

  const petals: Petal[] = [];
  const fireflies: Firefly[] = [];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function seedParticles() {
    petals.length = 0;
    fireflies.length = 0;
    for (let i = 0; i < 18; i++) {
      petals.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: -8 - Math.random() * 10,
        vy: 14 + Math.random() * 14,
        size: 3.5 + Math.random() * 3.5,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.8,
        swayPhase: Math.random() * Math.PI * 2,
        alpha: 0.22 + Math.random() * 0.24,
      });
    }
    for (let i = 0; i < 22; i++) {
      fireflies.push({
        x: Math.random() * width,
        y: height * (0.42 + Math.random() * 0.55),
        vx: (Math.random() - 0.5) * 10,
        vy: (Math.random() - 0.5) * 7,
        radius: 1.6 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
        speed: 1.1 + Math.random() * 1.3,
      });
    }
  }

  function step(now: number) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    ctx!.clearRect(0, 0, width, height);

    if (mode !== 'off' && !document.hidden) {
      if (mode === 'all' || mode === 'sakura') {
        for (const p of petals) {
          p.swayPhase += dt * 1.3;
          p.x += (p.vx + Math.sin(p.swayPhase) * 10) * dt;
          p.y += p.vy * dt;
          p.rot += p.vRot * dt;

          if (p.y > height + 16) {
            p.y = -12;
            p.x = Math.random() * (width + 80);
          }
          if (p.x < -20) p.x = width + 16;

          ctx!.save();
          ctx!.translate(p.x, p.y);
          ctx!.rotate(p.rot);
          ctx!.fillStyle = `rgba(242, 181, 196, ${p.alpha.toFixed(3)})`;
          ctx!.beginPath();
          ctx!.ellipse(0, 0, p.size, p.size * 0.52, 0, 0, Math.PI * 2);
          ctx!.fill();
          ctx!.restore();
        }
      }

      if (mode === 'all' || mode === 'fireflies') {
        for (const f of fireflies) {
          f.phase += dt * f.speed;
          f.x += (f.vx + Math.sin(f.phase * 0.7) * 5) * dt;
          f.y += (f.vy + Math.cos(f.phase * 0.5) * 4) * dt;

          if (f.x < -12) f.x = width + 12;
          if (f.x > width + 12) f.x = -12;
          if (f.y < height * 0.25) f.y = height - 10;
          if (f.y > height + 12) f.y = height * 0.45;

          const glow = 0.28 + 0.45 * (0.5 + 0.5 * Math.sin(f.phase * 2.1));
          const grad = ctx!.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius * 5.2);
          grad.addColorStop(0, `rgba(255, 209, 128, ${glow.toFixed(3)})`);
          grad.addColorStop(0.45, `rgba(244, 184, 96, ${(glow * 0.4).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(244, 184, 96, 0)');

          ctx!.fillStyle = grad;
          ctx!.beginPath();
          ctx!.arc(f.x, f.y, f.radius * 5.2, 0, Math.PI * 2);
          ctx!.fill();
        }
      }
    }

    rafId = requestAnimationFrame(step);
  }

  resize();
  seedParticles();
  window.addEventListener('resize', resize);
  rafId = requestAnimationFrame(step);

  return {
    setMode(next: ParticleMode) {
      mode = next;
      if (mode === 'off') {
        ctx!.clearRect(0, 0, width, height);
      }
    },
    getMode(): ParticleMode {
      return mode;
    },
    dispose() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    },
  };
}
