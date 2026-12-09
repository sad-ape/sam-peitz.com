const FLIGHT = 5.9;
const TOUCHDOWN = 5.25;
const STARS = 0.0004;
const NOZZLES = [0.08, 0.3, 0.7, 0.92];

export class Liftoff {
  constructor() {
    this.charge = 0;
    this.flight = null;
    this.puffs = [];
    this.last = 0;
    this.canvas = null;
    this.stars = [];
    this.meteors = [];
    this.pose = { y: 0, tilt: 0 };
    this.H = innerHeight;
    this.bar = null;
    this.onTouchdown = null;
  }

  get flying() { return this.flight !== null; }

  launch(now) {
    this.flight = { at: now };
    this.bar = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g).slice(0, 3).map(Number);
    this.stars = sky(innerWidth, this.H);
    this.meteors = shootingStars();
    document.documentElement.classList.add('flying');
    document.body.style.willChange = 'transform';
  }

  step(now, H) {
    const dt = Math.min(Math.max((now - this.last) / 1000, 0), 0.05);
    this.last = now;
    this.H = H;
    let y = 0, tilt = 0, thrust = 0.35 * this.charge;
    if (this.flight) {
      const t = (now - this.flight.at) / 1000;
      ({ y, tilt, thrust } = path(t, H));
      if (!this.flight.down && t >= TOUCHDOWN) {
        this.flight.down = true;
        this.burst();
        this.onTouchdown?.();
      }
      if (t >= FLIGHT) this.land();
    }
    this.pose = { y, tilt };
    if (this.flight) {
      const u = Math.min(Math.max(-y / H, 0), 1), f = u * u * (3 - 2 * u);
      document.body.style.backgroundColor = `rgb(${this.bar.map(v => Math.round(v * (1 - f))).join(' ')})`;
    }
    const hit = this.flight ? (now - this.flight.at) / 1000 - TOUCHDOWN : -1;
    const shake = this.flight ? (hit > 0 ? 2.5 * Math.max(1 - hit / 0.3, 0) : 0) : this.charge;
    const z = now / 1000 * 2 * Math.PI;
    const jx = shake ? 0.6 * shake * (0.7 * Math.sin(9 * z) + 0.3 * Math.sin(13 * z + 1)) : 0;
    const jy = shake ? 0.45 * shake * (0.6 * Math.sin(11 * z + 2) + 0.4 * Math.sin(7 * z)) : 0;
    const body = document.body.style;
    if (y || tilt || jx || jy) {
      body.transform = `translate(${jx.toFixed(2)}px, ${(y + jy).toFixed(2)}px) rotate(${tilt.toFixed(3)}deg)`;
    } else if (body.transform) {
      body.transform = '';
    }
    if (thrust > 0.01 || this.puffs.length || this.flight) {
      this.show();
      this.emit(thrust, y, tilt, dt);
      this.draw(dt, now);
    } else if (this.canvas && this.canvas.style.display !== 'none') {
      this.canvas.style.display = 'none';
    }
    return thrust;
  }

  land() {
    this.flight = null;
    document.documentElement.classList.remove('flying');
    document.body.style.backgroundColor = '';
    document.body.style.transform = '';
    document.body.style.willChange = '';
  }

  show() {
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.setAttribute('aria-hidden', 'true');
      Object.assign(this.canvas.style, {
        position: 'absolute', left: '0', top: '0', width: '100vw',
        pointerEvents: 'none', zIndex: '2147483647',
      });
      document.documentElement.appendChild(this.canvas);
      this.sprite = puffSprite();
      this.fog = document.createElement('canvas');
    }
    const px = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(innerWidth * px), h = Math.round(this.H * px);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.canvas.style.height = `${this.H}px`;
      this.fog.width = innerWidth;
      this.fog.height = Math.round(this.H);
    }
    this.canvas.style.display = 'block';
  }

  emit(thrust, y, tilt, dt) {
    if (thrust <= 0.01) return;
    const W = innerWidth, H = this.H;
    const a = tilt * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const cx = W / 2, cy = H / 2 + y;
    for (const nx of NOZZLES) {
      const lx = nx * W - W / 2, ly = H / 2 - 2;
      const x = cx + lx * c - ly * s, ny = cy + lx * s + ly * c;
      if (ny < -60) continue;
      let n = 300 * thrust * dt;
      while (n >= 1 || Math.random() < n) {
        n -= 1;
        const jx = (Math.random() - 0.5) * 90, jy = 620 + Math.random() * 380;
        this.puffs.push({
          x: x + (Math.random() - 0.5) * 4, y: ny,
          vx: jx * c - jy * s, vy: jx * s + jy * c,
          r: 2 + Math.random() * 3, grow: 55 + Math.random() * 45,
          age: 0, life: 0.55 + Math.random() * 0.5, a: 0.22 + 0.14 * thrust, ground: false,
        });
      }
    }
  }

  burst() {
    const W = innerWidth, H = this.H;
    for (let i = 0; i < 70; i++) {
      const x = Math.random() * W, out = x < W / 2 ? -1 : 1;
      this.puffs.push({
        x, y: H - 2, vx: out * (250 + Math.random() * 450), vy: -(10 + Math.random() * 60),
        r: 6 + Math.random() * 10, grow: 60 + Math.random() * 60,
        age: 0, life: 0.7 + Math.random() * 0.7, a: 0.18 + Math.random() * 0.1, ground: true, burst: true,
      });
    }
  }

  draw(dt, now) {
    const H = this.H, px = this.canvas.width / innerWidth;
    for (const p of this.puffs) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (!p.ground && p.y >= H - 0.3 * p.r) {
        p.ground = true;
        p.y = H - 0.3 * p.r;
        p.vx += (Math.random() < 0.5 ? -1 : 1) * (140 + Math.random() * 280);
        p.vy = -(20 + Math.random() * 70);
        p.grow *= 1.6;
        p.life = p.age + 0.8 + Math.random() * 0.8;
      }
      const drag = p.ground ? 1.8 : 0.6;
      p.vx *= Math.exp(-drag * dt);
      p.vy *= Math.exp(-(p.ground ? 0.8 : 0.4) * dt);
      p.r = Math.min(p.r + p.grow * dt, 90);
    }
    this.puffs = this.puffs.filter(p => p.age < p.life);
    const f = this.fog.getContext('2d');
    f.setTransform(1, 0, 0, 1, 0, 0);
    f.clearRect(0, 0, this.fog.width, this.fog.height);
    for (const p of this.puffs) if (!p.burst) this.puff(f, p, 1);
    f.globalAlpha = 1;
    const g = this.canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.save();
    this.clipOutside(g, px);
    if (this.flight) this.twinkle(g, now);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.drawImage(this.fog, 0, 0, this.canvas.width, this.canvas.height);
    g.restore();
    for (const p of this.puffs) if (p.burst) this.puff(g, p, px);
    g.globalAlpha = 1;
  }

  puff(g, p, px) {
    const fade = 1 - p.age / p.life;
    g.globalAlpha = p.a * fade * fade;
    const long = p.ground ? 0 : Math.hypot(p.vx, p.vy) * 0.04;
    const t = Math.atan2(p.vy, p.vx) - Math.PI / 2, c = Math.cos(t), s = Math.sin(t);
    g.setTransform(px * c, px * s, -px * s, px * c, px * p.x, px * p.y);
    g.drawImage(this.sprite, -p.r, -p.r - long, 2 * p.r, 2 * p.r + long);
  }

  clipOutside(g, px) {
    const W = innerWidth, H = this.H, { y, tilt } = this.pose;
    g.setTransform(px, 0, 0, px, 0, 0);
    g.beginPath();
    g.rect(0, 0, W, H);
    g.translate(W / 2, H / 2 + y);
    g.rotate(tilt * Math.PI / 180);
    g.rect(-W / 2, -H / 2, W, H);
    g.setTransform(px, 0, 0, px, 0, 0);
    g.clip('evenodd');
  }

  twinkle(g, now) {
    const W = innerWidth, H = this.H, t = (now - this.flight.at) / 1000;
    const out = Math.min(Math.max((t - 0.2) / 0.8, 0), 1);
    const { y } = this.pose;
    g.fillStyle = '#fff';
    const sink = -0.04 * y;
    for (const s of this.stars) {
      const sy = (s.y + sink) % H;
      const shine = 0.6 + 0.4 * Math.sin(now / 1000 * s.speed + s.phase);
      g.globalAlpha = out * s.a * shine;
      g.beginPath();
      g.arc(s.x * W, sy, s.r, 0, Math.PI * 2);
      g.fill();
      if (s.glint) {
        const flash = Math.max(Math.sin(now / 1000 * s.speed * 0.45 + s.phase), 0) ** 16;
        if (flash > 0.02) {
          const l = 3 + 4 * flash;
          g.globalAlpha = out * 0.8 * flash;
          g.fillRect(s.x * W - l, sy - 0.25, 2 * l, 0.5);
          g.fillRect(s.x * W - 0.25, sy - l, 0.5, 2 * l);
        }
      }
    }
    g.lineWidth = 1.1;
    g.lineCap = 'round';
    for (const m of this.meteors) {
      const u = (t - m.at) / m.life;
      if (u <= 0 || u >= 1) continue;
      const run = m.speed * m.life * u, len = m.tail * Math.min(3 * u, 1);
      const hx = m.x * W + m.dx * run, hy = m.y * H + m.dy * run;
      const tx = hx - m.dx * len, ty = hy - m.dy * len;
      const streak = g.createLinearGradient(hx, hy, tx, ty);
      streak.addColorStop(0, 'rgba(255, 255, 255, 1)');
      streak.addColorStop(1, 'rgba(255, 255, 255, 0)');
      g.globalAlpha = out * Math.sin(Math.PI * u);
      g.strokeStyle = streak;
      g.beginPath();
      g.moveTo(hx, hy);
      g.lineTo(tx, ty);
      g.stroke();
    }
  }
}

function shootingStars() {
  return [1.4, 2.2, 2.9].map(at => {
    const right = Math.random() < 0.5, a = (15 + Math.random() * 25) * Math.PI / 180;
    return {
      at: at + Math.random() * 0.5, life: 0.45 + Math.random() * 0.3,
      x: right ? 0.05 + Math.random() * 0.5 : 0.45 + Math.random() * 0.5, y: 0.06 + Math.random() * 0.45,
      dx: (right ? 1 : -1) * Math.cos(a), dy: Math.sin(a),
      speed: 600 + Math.random() * 450, tail: 60 + Math.random() * 70,
    };
  });
}

function sky(W, H) {
  const n = Math.min(Math.round(W * H * STARS), 260);
  return Array.from({ length: n }, () => {
    const bright = Math.random() < 0.08;
    return {
      x: Math.random(), y: Math.random() * H,
      r: bright ? 0.9 + Math.random() * 0.4 : 0.35 + Math.random() ** 2 * 0.45,
      a: bright ? 0.85 : 0.3 + Math.random() * 0.45,
      speed: 0.9 + Math.random() * 2.4, phase: Math.random() * Math.PI * 2,
      glint: bright && Math.random() < 0.5,
    };
  });
}

const HOVER = -70;
function path(t, H) {
  const ease = x => x * x * (3 - 2 * x);
  const gone = -(H + 360);
  if (t < 0.9) {
    const u = t / 0.9;
    return { y: -46 * ease(u), tilt: Math.sin(t * 9) * 0.5 * u, thrust: 1 };
  }
  if (t < 1.9) {
    const u = (t - 0.9) / 1.0;
    return { y: -46 + (gone + 46) * u * u, tilt: Math.sin(t * 9) * 0.5 * (1 - u), thrust: 1 };
  }
  if (t < 3.4) return { y: gone, tilt: 0, thrust: 0 };
  if (t < 5.0) {
    const u = (t - 3.4) / 1.6;
    return { y: gone + (HOVER - gone) * (1 - (1 - u) ** 3), tilt: Math.sin(t * 7) * 0.35 * (1 - u), thrust: 0.4 + 0.6 * u };
  }
  if (t < TOUCHDOWN) {
    const u = (t - 5.0) / (TOUCHDOWN - 5.0);
    return { y: HOVER * (1 - u * u), tilt: 0, thrust: Math.max(1 - 4 * u, 0) };
  }
  const s = t - TOUCHDOWN;
  return { y: -9 * Math.exp(-9 * s) * Math.abs(Math.sin(Math.PI * 9 * s)), tilt: 0, thrust: 0 };
}

function puffSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.45, 'rgba(240, 244, 248, 0.8)');
  grad.addColorStop(1, 'rgba(200, 208, 216, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}
