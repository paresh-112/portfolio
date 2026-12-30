// Isometric line figures for the featured projects, one per platform. They follow the ideas of Hairline
// (hairline.lucasmarkes.com): solids drawn as an outline and one quiet crease, one bright mark, and motion that
// spreads out from the pointer. Hit areas are tested on the resting drawing, so nothing flickers.
import { Spring, clamp, loop, motion } from './core.js';

const NS = 'http://www.w3.org/2000/svg';
const COS = Math.cos(Math.PI / 6);
const el = (name, cls, parent) => {
    const node = document.createElementNS(NS, name);
    if (cls) node.setAttribute('class', cls);
    parent?.append(node);
    return node;
};
const camera = (cx, cy, s) => (x, y, z = 0) => [cx + (x - y) * COS * s, cy + (x + y) * 0.5 * s - z * s];
const path = (pts, close = true) => `M${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}${close ? 'Z' : ''}`;

function hull(points) {
    const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = (list) => {
        const out = [];
        list.forEach((q) => {
            while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
            out.push(q);
        });
        out.pop();
        return out;
    };
    return half(p).concat(half(p.reverse()));
}

function roundRect(x0, y0, x1, y1, r, steps = 6) {
    const corners = [[x1 - r, y1 - r, 0], [x0 + r, y1 - r, 1], [x0 + r, y0 + r, 2], [x1 - r, y0 + r, 3]];
    return corners.flatMap(([cx, cy, q]) => Array.from({ length: steps + 1 }, (_, i) => {
        const a = (q + i / steps) * Math.PI / 2;
        return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
    }));
}

const VIEW = '0 0 400 230';
const solid = (parent) => {
    const g = el('g', '', parent);
    return { g, sil: el('path', 'sil', g), crease: el('path', 'crease', g) };
};

// ---------- CaterNest: a drawer of menu cards; the one under the pointer comes up ----------
function menuCards(svg) {
    const s = 1.04;
    const P = camera(207, 91, s);
    const count = 10;
    const gap = 12;
    const w = 104;
    const tall = 58;
    const floor = 2;
    // The drawer: its two far walls are drawn before the cards, its two near walls after them
    const [x0, x1, y0, y1, wall] = [-8, w + 8, -9, (count - 1) * gap + 12, 21];
    const sideX = (x) => path([P(x, y0), P(x, y1), P(x, y1, wall), P(x, y0, wall)]);
    const sideY = (y) => path([P(x0, y), P(x1, y), P(x1, y, wall), P(x0, y, wall)]);
    [sideX(x0), sideY(y0)].forEach((d) => el('path', 'sil', svg).setAttribute('d', d));
    const cards = Array.from({ length: count }, (_, i) => {
        const part = solid(svg);
        const lines = [0.58, 0.8, 0.44].map(() => el('path', 'mark', part.g));
        return { ...part, lines, y: i * gap, lift: new Spring(0, 110) };
    });
    [sideX(x1), sideY(y1)].forEach((d) => el('path', 'sil', svg).setAttribute('d', d));
    el('path', 'crease', svg).setAttribute('d', path(roundRect(w / 2 - 20, 6, w / 2 + 20, 15, 2).map(([x, z]) => P(x, y1, z))));
    const rest = 5;
    const outline = roundRect(0, 0, w, tall, 7);
    const inner = roundRect(5, 5, w - 5, tall - 5, 4);
    const base = P(w / 2, 0, tall);
    const step = [-COS * s * gap, 0.5 * s * gap];
    return {
        aim(point) {
            let pick = rest;
            if (point) {
                const t = ((point[0] - base[0]) * step[0] + (point[1] - base[1]) * step[1]) / (step[0] ** 2 + step[1] ** 2);
                pick = Math.round(clamp(t, 0, count - 1));
            }
            cards.forEach((card, i) => {
                const far = Math.abs(i - pick);
                card.lift.to = far === 0 ? 27 : far < 3 ? 13 - far * 4 : (i % 3) * 1.5;
                card.sil.classList.toggle('hi', i === pick);
                card.lines.forEach((line) => line.classList.toggle('hi', i === pick));
            });
        },
        step(dt) {
            cards.forEach((card) => {
                const z = floor + card.lift.step(dt);
                const at = (y) => ([x, h]) => P(x, y, h + z);
                card.sil.setAttribute('d', path(hull([...outline.map(at(card.y)), ...outline.map(at(card.y + 2.4))])));
                card.crease.setAttribute('d', path(inner.map(at(card.y + 2.4))));
                [[0.6, 45], [0.82, 36], [0.5, 27]].forEach(([len, h], i) => {
                    card.lines[i].setAttribute('d', path([[14, h], [14 + (w - 28) * len, h]].map(at(card.y + 2.4)), false));
                });
            });
            return cards.every((card) => card.lift.still);
        },
        tour: [[262, 62], [140, 140], [200, 100]]
    };
}

// ---------- PolicyGuard: a policy on the desk and a scanner; lines it flags stand up ----------
function policyScan(svg) {
    const s = 1.03;
    const [cx, cy] = [222, 59];
    const P = camera(cx, cy, s);
    const w = 118;
    const long = 168;
    [0, 7, 14].forEach((z) => {
        const part = solid(svg);
        const ring = roundRect(0, 0, w, long, 8);
        part.sil.setAttribute('d', path(hull([...ring.map(([x, y]) => P(x, y, z)), ...ring.map(([x, y]) => P(x, y, z + 3))])));
        part.crease.setAttribute('d', path(roundRect(4, 4, w - 4, long - 4, 5).map(([x, y]) => P(x, y, z + 3))));
    });
    const top = 17;
    const flagged = new Set([3, 7, 10]);
    const rows = Array.from({ length: 13 }, (_, i) => ({
        y: 18 + i * 11,
        x1: 16 + (w - 32) * [1, 0.86, 0.94, 0.7, 1, 0.9, 0.5, 0.96, 0.82, 1, 0.66, 0.92, 0.4][i],
        line: el('path', 'mark', svg),
        tab: flagged.has(i) ? el('path', 'sil hi', svg) : null,
        rise: new Spring(0, 130)
    }));
    const gate = el('path', 'gate', svg);
    const beam = el('path', 'mark hi', svg);
    const scan = new Spring(20, 60);
    return {
        aim(point) {
            // The pointer on the sheet: undo the projection at the height of the paper
            scan.to = point ? clamp(((point[1] - cy + top * s) / (0.5 * s) - (point[0] - cx) / (COS * s)) / 2, 11, long - 8) : 112;
        },
        step(dt) {
            const y = scan.step(dt);
            let still = scan.still;
            rows.forEach((row) => {
                row.rise.to = row.tab && row.y < y ? 1 : 0;
                const r = row.rise.step(dt);
                still = still && row.rise.still;
                row.line.setAttribute('d', path([P(16, row.y, top), P(row.x1, row.y, top)], false));
                row.line.classList.toggle('seen', row.y < y);
                // A flagged line stands up as a strip, hiding the lines behind it
                row.tab?.setAttribute('d', path([P(16, row.y, top), P(row.x1, row.y, top), P(row.x1, row.y, top + r * 13), P(16, row.y, top + r * 13)]));
                if (row.tab) row.tab.style.opacity = clamp(r * 3);
            });
            gate.setAttribute('d', path(roundRect(-9, top, w + 9, top + 38, 6).map(([x, z]) => P(x, y, z))));
            beam.setAttribute('d', path([P(2, y, top), P(w - 2, y, top)], false));
            return still;
        },
        tour: [[270, 60], [130, 160], [190, 120]]
    };
}

// ---------- IsleWay: three islands; the nearest one rises and the ferry crosses to it ----------
function islands(svg) {
    const P = camera(203, 76, 1.18);
    const list = [
        { x: 11, y: 11, r: 36, steps: 4, k: 1.1 },
        { x: 158, y: 26, r: 29, steps: 3, k: 2.3 },
        { x: 26, y: 158, r: 32, steps: 3, k: 4.2 }
    ];
    const curve = (a, b) => (t) => {
        const bend = Math.sin(t * Math.PI) * 12;
        return P(a.x + (b.x - a.x) * t + bend, a.y + (b.y - a.y) * t + bend);
    };
    [[0, 1], [1, 2], [2, 0]].forEach(([a, b]) => {
        const at = curve(list[a], list[b]);
        el('path', 'route', svg).setAttribute('d', path(Array.from({ length: 25 }, (_, i) => at(i / 24)), false));
    });
    const boat = el('path', 'boat', svg);
    boat.setAttribute('d', 'M-8 -2H8L5.5 2.5H-5.5ZM-4.5 -2V-5.5H3.5V-2Z');
    const shore = (land, scale) => Array.from({ length: 30 }, (_, i) => {
        const a = i / 30 * Math.PI * 2;
        const r = land.r * scale * (1 + 0.1 * Math.sin(a * 2 + land.k) + 0.05 * Math.sin(a * 3 + land.k * 2));
        return [land.x + Math.cos(a) * r, land.y + Math.sin(a) * r];
    });
    list.forEach((land, n) => {
        if (n === 1) svg.append(boat); // in front of the far island, behind the near two
        el('path', 'crease shallows', svg).setAttribute('d', path(shore(land, 1.2).map(([x, y]) => P(x, y))));
        land.rise = new Spring(1, 90);
        land.parts = Array.from({ length: land.steps }, (_, i) => {
            const part = solid(svg);
            part.ring = shore(land, 1 - i * 0.24);
            part.inner = shore(land, (1 - i * 0.24) * 0.9);
            return part;
        });
    });
    let here = 0;
    let from = 2;
    let route = curve(list[2], list[0]);
    const trip = new Spring(1, 14);
    return {
        aim(point) {
            let pick = 0;
            if (point) {
                const far = list.map((land) => {
                    const c = P(land.x, land.y, 8);
                    return Math.hypot(point[0] - c[0], (point[1] - c[1]) * 1.6);
                });
                pick = far.indexOf(Math.min(...far));
            }
            if (pick !== here) {
                from = here;
                here = pick;
                route = curve(list[from], list[here]);
                trip.x = 0;
                trip.v = 0;
                trip.to = 1;
            }
            list.forEach((land, i) => {
                land.rise.to = i === here ? 1.75 : 1;
                land.parts.forEach((part, n) => part.sil.classList.toggle('hi', i === here && n === land.steps - 1));
            });
        },
        step(dt) {
            let still = true;
            list.forEach((land) => {
                const k = land.rise.step(dt);
                still = still && land.rise.still;
                land.parts.forEach((part, i) => {
                    const z0 = i * 9 * k;
                    const z1 = z0 + 6 * k;
                    part.sil.setAttribute('d', path(hull([...part.ring.map(([x, y]) => P(x, y, z0)), ...part.ring.map(([x, y]) => P(x, y, z1))])));
                    part.crease.setAttribute('d', path(part.inner.map(([x, y]) => P(x, y, z1))));
                });
            });
            // The ferry leaves from one shore and stops at the other, not on the hill
            const [a, b] = [list[from], list[here]];
            const dock = (land) => (land.r * 1.15 + (land === list[0] ? 12 : 20)) / Math.hypot(b.x - a.x, b.y - a.y);
            const t = dock(a) + (1 - dock(a) - dock(b)) * clamp(trip.step(dt));
            boat.setAttribute('transform', `translate(${route(t).map((v) => v.toFixed(1)).join(' ')})`);
            return still && trip.still;
        },
        tour: [[325, 160], [80, 160], [203, 80]]
    };
}

const FIGURES = { caternest: menuCards, policyguard: policyScan, isleway: islands };

export function startFigures() {
    document.querySelectorAll('.featured-fig').forEach((host) => {
        const draw = FIGURES[host.dataset.figure];
        if (!draw) return; // projects added in the admin keep their icon
        host.textContent = '';
        const svg = el('svg');
        svg.setAttribute('viewBox', VIEW);
        host.append(svg);
        const figure = draw(svg);
        const card = host.closest('.featured-card') || host;
        figure.aim(null);
        for (let i = 0; i < 240; i++) figure.step(1 / 60); // settle at rest before the first paint
        if (!motion.ok) return;

        let settled = true;
        const poke = loop(host, (time, dt) => {
            if (!settled) settled = figure.step(dt);
        });
        const aim = (point) => {
            figure.aim(point);
            settled = false;
            poke(1600);
        };
        host.addEventListener('pointermove', (e) => {
            const m = svg.getScreenCTM().inverse();
            aim([e.clientX * m.a + m.e, e.clientY * m.d + m.f]);
        });
        host.addEventListener('pointerleave', () => aim(null));

        // One short lap when the card first arrives, so touch screens see it move too
        new IntersectionObserver((entries, seen) => {
            if (!entries[0].isIntersecting) return;
            seen.disconnect();
            if (motion.paused) return;
            [...figure.tour, null].forEach((point, i) => setTimeout(() => {
                if (!host.matches(':hover')) aim(point);
            }, 350 + i * 850));
        }, { threshold: 0.7 }).observe(card === host ? host : svg);
    });
}
