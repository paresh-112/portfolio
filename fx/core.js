// Shared by the moving parts of the page: one clock, one pause switch, one way to read the theme.
export const motion = window.siteMotion;
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function rgb(name) {
    const probe = document.createElement('i');
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const parts = getComputedStyle(probe).color.match(/[\d.]+/g).map(Number);
    probe.remove();
    return parts.slice(0, 3).map((v) => v / 255);
}

export function onTheme(fn) {
    document.addEventListener('themechange', fn);
    fn();
}

// Critically damped spring: follows a moving target without overshooting it.
export class Spring {
    constructor(value = 0, stiffness = 120) {
        this.x = value;
        this.v = 0;
        this.to = value;
        this.k = stiffness;
    }

    step(dt) {
        const w = Math.sqrt(this.k);
        const d = this.x - this.to;
        const t = (this.v + w * d) * dt;
        const e = Math.exp(-w * dt);
        this.v = (this.v - w * t) * e;
        this.x = this.to + (d + t) * e;
        return this.x;
    }

    get still() {
        return Math.abs(this.x - this.to) < 0.001 && Math.abs(this.v) < 0.001;
    }
}

// Calls frame(time, dt) while `host` is on screen. Paused motion freezes `time`; poke() still draws for a
// moment, so whatever the visitor does with the pointer is answered.
export function loop(host, frame) {
    let visible = false;
    let raf = 0;
    let last = 0;
    let time = 0;
    let awakeUntil = 0;
    const canRun = (now) => visible && !document.hidden && (!motion.paused || now < awakeUntil);
    const tick = (now) => {
        raf = 0;
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        if (!motion.paused) time += dt;
        frame(time, dt);
        if (canRun(now)) raf = requestAnimationFrame(tick);
    };
    const wake = () => {
        const now = performance.now();
        if (raf || !canRun(now)) return;
        last = now;
        raf = requestAnimationFrame(tick);
    };
    new IntersectionObserver((entries) => {
        visible = entries.at(-1).isIntersecting;
        awakeUntil = performance.now() + 900; // even paused, draw once on arrival instead of staying blank
        wake();
    }, { rootMargin: '80px' }).observe(host);
    document.addEventListener('visibilitychange', wake);
    motion.listeners.add(wake);
    return function poke(ms = 900) {
        awakeUntil = performance.now() + ms;
        wake();
    };
}

export const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 2);
