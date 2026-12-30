// Skills as a small vector space: every skill is a point, related skills sit together, and the pointer is the
// query. Lines run to the five nearest points, the way retrieval works in the projects above.
// The cards beside it hold the same skills as text, so the drawing is decoration for assistive technology.
import { Spring, clamp, loop, motion, onTheme, pixelRatio, token } from './core.js';

const NEAREST = 5;

function sphere(i, n) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(1 - y * y);
    const a = i * Math.PI * (3 - Math.sqrt(5));
    return [Math.cos(a) * r, y, Math.sin(a) * r];
}

export function startSkills() {
    const layout = document.getElementById('skillsLayout');
    if (!layout || !motion.ok) return;
    const tiles = [...layout.querySelectorAll('.skill-tile')];
    if (!tiles.length) return;

    const stage = document.createElement('div');
    stage.className = 'skills-space';
    stage.setAttribute('aria-hidden', 'true');
    stage.innerHTML = '<canvas></canvas><div class="space-labels"></div><div class="space-read"><p>Nearest to your pointer</p><ol></ol></div>';
    layout.append(stage);
    // Narrow windows keep the plain cards; turning a tablet switches between the two
    const wide = matchMedia('(min-width: 961px)');
    const fit = () => {
        layout.classList.toggle('has-space', wide.matches);
        stage.hidden = !wide.matches;
    };
    wide.addEventListener('change', fit);
    fit();
    const canvas = stage.querySelector('canvas');
    const pen = canvas.getContext('2d');
    const labels = stage.querySelector('.space-labels');
    const readBox = stage.querySelector('.space-read');
    const read = readBox.querySelector('ol');
    read.innerHTML = '<li><span></span><b></b></li>'.repeat(NEAREST);
    const readRows = [...read.children];

    const points = tiles.flatMap((tile, group) => {
        const centre = sphere(group, tiles.length);
        const items = [...tile.querySelectorAll('.chips li')];
        return items.map((item, i) => {
            const o = sphere(i, items.length);
            const label = document.createElement('span');
            label.textContent = item.textContent;
            labels.append(label);
            return { group, label, tone: tile.dataset.tone, at: centre.map((c, k) => c * 0.86 + o[k] * 0.44), sx: 0, sy: 0, depth: 0, wide: 0, shown: 0, side: 0, dy: 0 };
        });
    });

    let w = 1;
    let h = 1;
    let colours = {};
    let focus = -1;
    let dragging = null;
    let readTop = false;
    const pointer = { x: 0, y: 0, on: new Spring(0, 90) };
    const turn = { yaw: 0.5, pitch: 0.18, spin: 0.09 };
    const aim = { yaw: null, pitch: null };

    function project(p) {
        const cy = Math.cos(turn.yaw);
        const sy = Math.sin(turn.yaw);
        const cp = Math.cos(turn.pitch);
        const sp = Math.sin(turn.pitch);
        const x = p.at[0] * cy + p.at[2] * sy;
        const z = -p.at[0] * sy + p.at[2] * cy;
        const y = p.at[1] * cp - z * sp;
        const z2 = p.at[1] * sp + z * cp;
        const k = 3.4 / (3.4 - z2);
        p.sx = w / 2 + x * k * w * 0.33;
        p.sy = h / 2 + y * k * h * 0.35;
        p.depth = clamp((z2 + 1.3) / 2.6);
    }

    // Labels never overlap: the nearest and the lit ones choose first, and one with no room waits, hidden
    function placeLabels(dt, asking) {
        const ease = 1 - Math.exp(-dt * 9);
        const taken = [];
        const free = (b) => !taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
        if (asking) {
            // The read-out keeps out of the corner the visitor is looking at
            const tall = readBox.offsetHeight;
            const area = (top) => [0, top ? 0 : h - tall - 36, readBox.offsetWidth + 40, top ? tall + 36 : h];
            const busy = (b) => (pointer.x < b[2] && pointer.y > b[1] && pointer.y < b[3] ? 9 : 0)
                + points.filter((p) => p.lit && p.sx < b[2] && p.sy > b[1] && p.sy < b[3]).length;
            if (busy(area(readTop)) > busy(area(!readTop)) + 1) readTop = !readTop;
            stage.classList.toggle('read-top', readTop);
            taken.push(area(readTop));
        }
        const rank = (p) => (p.lit ? 2 : 0) + p.depth + (p.shown > 0.5 ? 0.12 : 0);
        [...points].sort((a, b) => rank(b) - rank(a)).forEach((p) => {
            const scale = 0.8 + p.depth * 0.28;
            const wide = p.wide * scale;
            const box = ([left, dy]) => {
                const x = left ? p.sx - wide - 9 : p.sx + 9;
                return [x - 5, p.sy + dy - 10, x + wide + 5, p.sy + dy + 10];
            };
            // Right of its point, or left of it near the edge; a lit label may also move to find room
            const edge = p.sx + wide + (p.side > 0.5 ? 60 : 18) > w ? 1 : 0;
            const other = !edge && p.lit && p.sx > wide + 18 ? 1 : edge;
            const sides = p.side > 0.5 ? [other, edge] : [edge, other];
            const spots = (p.lit ? [0, 20, -20, 40, -40] : [0]).flatMap((dy) => sides.map((left) => [left, dy]));
            const spot = spots.find((s) => free(box(s)));
            const [left, dy] = spot || [edge, 0];
            const show = p.lit || (focus < 0 && spot && p.depth > 0.45);
            if (show) taken.push(box([left, dy]));
            p.shown += ((show ? 1 : 0) - p.shown) * ease;
            p.side += (left - p.side) * ease;
            p.dy += (dy - p.dy) * ease;
            const strength = p.lit ? 1 : (0.35 + p.depth * 0.6) * (asking ? 0.6 : 1);
            p.label.style.opacity = (p.shown * strength).toFixed(2);
            p.label.style.transform = `translate(${(p.sx + 9 - p.side * (wide + 18)).toFixed(1)}px, ${(p.sy + p.dy - 10).toFixed(1)}px) scale(${scale.toFixed(3)})`;
            p.label.classList.toggle('lit', p.lit);
        });
    }

    const poke = loop(stage, (time, dt) => {
        if (dragging) {
            turn.spin = 0;
        } else if (aim.yaw !== null) {
            const ease = 1 - Math.exp(-dt * 4);
            turn.yaw += Math.atan2(Math.sin(aim.yaw - turn.yaw), Math.cos(aim.yaw - turn.yaw)) * ease;
            turn.pitch += (aim.pitch - turn.pitch) * ease;
        } else if (!motion.paused) {
            // It slows right down while someone is reading it
            turn.spin += ((pointer.on.to ? 0.015 : 0.09) - turn.spin) * Math.min(dt * 3, 1);
            turn.yaw += turn.spin * dt;
            turn.pitch += (0.18 - turn.pitch) * dt * 0.6;
        }
        const on = pointer.on.step(dt);
        points.forEach(project);
        points.forEach((p) => { p.far = Math.hypot(p.sx - pointer.x, p.sy - pointer.y) + (1 - p.depth) * 90; });
        const near = on > 0.02 ? [...points].sort((a, b) => a.far - b.far).slice(0, NEAREST) : [];
        const chosen = new Set(near);
        points.forEach((p) => { p.lit = focus < 0 ? chosen.has(p) : focus === p.group; });

        pen.clearRect(0, 0, w, h);
        // Hairlines inside each group, so the clusters read as clusters
        pen.lineWidth = 1;
        points.forEach((p, i) => {
            const q = points[i + 1];
            if (!q || q.group !== p.group) return;
            pen.globalAlpha = (focus === p.group ? 0.55 : 0.16) * (0.4 + p.depth * 0.6);
            pen.strokeStyle = colours[p.tone];
            pen.beginPath();
            pen.moveTo(p.sx, p.sy);
            pen.lineTo(q.sx, q.sy);
            pen.stroke();
        });
        pen.strokeStyle = colours.line;
        near.forEach((p, i) => {
            pen.globalAlpha = on * (1 - i * 0.13);
            pen.lineWidth = 1.6;
            pen.beginPath();
            pen.moveTo(pointer.x, pointer.y);
            pen.lineTo(pointer.x + (p.sx - pointer.x) * on, pointer.y + (p.sy - pointer.y) * on);
            pen.stroke();
        });
        points.forEach((p) => {
            pen.globalAlpha = p.lit ? 1 : (0.3 + p.depth * 0.6) * (focus < 0 ? 1 : 0.5);
            pen.fillStyle = chosen.has(p) ? colours.line : colours[p.tone];
            pen.beginPath();
            pen.arc(p.sx, p.sy, (p.lit ? 4.4 : 2.4) * (0.7 + p.depth * 0.6), 0, 7);
            pen.fill();
        });
        placeLabels(dt, on > 0.3);
        if (on > 0.02) {
            pen.globalAlpha = on;
            pen.fillStyle = colours.line;
            pen.beginPath();
            pen.arc(pointer.x, pointer.y, 5, 0, 7);
            pen.fill();
        }
        pen.globalAlpha = 1;
        stage.classList.toggle('is-asking', on > 0.3);
        near.forEach((p, i) => {
            const [name, score] = readRows[i].children;
            if (name.textContent !== p.label.textContent) name.textContent = p.label.textContent;
            score.textContent = Math.exp(-p.far / 420).toFixed(2);
        });
    });

    new ResizeObserver(() => {
        const ratio = pixelRatio();
        w = stage.clientWidth;
        h = stage.clientHeight;
        canvas.width = w * ratio;
        canvas.height = h * ratio;
        pen.setTransform(ratio, 0, 0, ratio, 0, 0);
        poke();
    }).observe(stage);
    document.fonts.ready.then(() => {
        points.forEach((p) => { p.wide = p.label.offsetWidth; });
        poke();
    });

    onTheme(() => {
        colours = { indigo: token('--indigo'), teal: token('--teal'), amber: token('--amber'), line: token('--marigold-ink') };
        poke();
    });

    stage.addEventListener('pointermove', (e) => {
        const box = stage.getBoundingClientRect();
        pointer.x = e.clientX - box.left;
        pointer.y = e.clientY - box.top;
        pointer.on.to = 1;
        if (dragging) {
            turn.yaw = dragging.yaw + (e.clientX - dragging.x) * 0.007;
            turn.pitch = clamp(dragging.pitch + (e.clientY - dragging.y) * 0.005, -0.9, 0.9);
        }
        poke();
    });
    stage.addEventListener('pointerleave', () => {
        pointer.on.to = 0;
        poke();
    });
    stage.addEventListener('pointerdown', (e) => {
        dragging = { x: e.clientX, y: e.clientY, yaw: turn.yaw, pitch: turn.pitch };
        aim.yaw = null;
        stage.setPointerCapture(e.pointerId);
        stage.classList.add('is-dragging');
    });
    ['pointerup', 'pointercancel'].forEach((type) => stage.addEventListener(type, () => {
        dragging = null;
        stage.classList.remove('is-dragging');
    }));

    // Pointing at a card turns its cluster to the front
    tiles.forEach((tile, group) => {
        tile.addEventListener('pointerenter', () => {
            const c = sphere(group, tiles.length);
            focus = group;
            aim.yaw = Math.atan2(-c[0], c[2]);
            aim.pitch = clamp(Math.atan2(c[1], Math.hypot(c[0], c[2])), -0.9, 0.9);
            poke(1500);
        });
        tile.addEventListener('pointerleave', () => {
            focus = -1;
            aim.yaw = null;
            poke(1500);
        });
    });
}
