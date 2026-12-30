// The hero portrait as ~15,000 dots, with a round lens at the pointer that shows the real photo.
// The dots were placed offline (weighted Voronoi stippling) and come as pairs of 16-bit coordinates.
// The <img> underneath stays the real picture: without WebGL or with reduced motion it is what people see.
import { WebGLRenderer, Scene, OrthographicCamera, BufferGeometry, BufferAttribute, PlaneGeometry, ShaderMaterial, Points, Mesh, Texture, Vector2, Vector4, LinearFilter } from '../vendor/three.js';
import { Spring, clamp, loop, onTheme, pixelRatio, rgb } from './core.js';

const LENS = 0.185; // lens radius as a share of the portrait's width
const DOTS = { dark: 'assets/portrait-dots-dark.bin', light: 'assets/portrait-dots-light.bin' };

const dotsVertex = `
    attribute vec3 seed;
    uniform vec4 uBox;
    uniform vec2 uLens, uView;
    uniform float uRadius, uTime, uLeave, uSize, uRatio, uRing;
    uniform vec3 uTap;
    varying float vAlpha, vHot;

    void main() {
        vec2 p = uBox.xy + position.xy * uBox.zw;
        // A breath of movement, so the picture never looks printed
        p += vec2(sin(uTime * .7 + seed.x * 6.28), cos(uTime * .6 + seed.y * 6.28)) * .5;

        // A tap sends one ring through the dots
        vec2 fromTap = p - uTap.xy;
        float d = length(fromTap);
        float ring = exp(-pow((d - uTap.z * 620.) / 46., 2.)) * (1. - smoothstep(.0, 1.1, uTap.z));
        p += fromTap / max(d, 1.) * ring * 26.;

        // The lens pushes its dots out to the rim instead of hiding them
        vHot = 0.;
        vec2 v = p - uLens;
        float r = length(v);
        float edge = uRadius * uRing;
        if (uRadius > .5 && r < edge) {
            // Keeps the dots evenly spread over the rim: equal areas in, equal areas out
            float share = r / edge;
            float moved = sqrt(uRadius * uRadius + share * share * (edge * edge - uRadius * uRadius));
            p = uLens + v / max(r, .001) * moved;
            vHot = 1. - smoothstep(uRadius, mix(uRadius, edge, .7), moved);
        }

        // Scrolling away lets them go, a few at a time
        float o = clamp(uLeave * 1.7 - seed.z * .7, 0., 1.);
        o = o * o * (3. - 2. * o);
        p += vec2((seed.x - .62) * uView.x * .8, -(.1 + seed.y * .55) * uView.y) * o;

        vAlpha = 1. - o * .8;
        gl_Position = projectionMatrix * vec4(p, 0., 1.);
        gl_PointSize = uSize * uRatio * (.86 + seed.z * .28) * (1. + vHot * .25);
    }`;

const dotsFragment = `
    uniform vec3 uInk, uAccent;
    uniform float uShow;
    varying float vAlpha, vHot;
    void main() {
        float d = length(gl_PointCoord - .5);
        float a = 1. - smoothstep(.34, .5, d);
        if (a < .02) discard;
        gl_FragColor = vec4(mix(uInk, uAccent, vHot * .9), a * vAlpha * uShow);
    }`;

const photoVertex = `
    varying vec2 vUv, vPx;
    uniform vec4 uBox;
    void main() {
        vUv = vec2(uv.x, uv.y);
        vPx = uBox.xy + vec2(uv.x, 1. - uv.y) * uBox.zw;
        gl_Position = projectionMatrix * vec4(vPx, 0., 1.);
    }`;

const photoFragment = `
    uniform sampler2D uPhoto;
    uniform vec2 uLens;
    uniform float uRadius, uFade;
    varying vec2 vUv, vPx;
    void main() {
        vec4 c = texture2D(uPhoto, vUv);
        float a = c.a * (1. - smoothstep(uRadius - 1.5, uRadius + .5, distance(vPx, uLens))) * uFade;
        if (a < .01) discard;
        gl_FragColor = vec4(c.rgb, a);
    }`;

// Loose dots behind everything: the data the portrait is made from.
const looseVertex = `
    attribute vec3 seed;
    uniform vec2 uView, uDrift;
    uniform float uTime, uRatio;
    varying float vAlpha;
    void main() {
        float depth = .35 + seed.z * .65;
        vec2 p = position.xy * uView;
        p += vec2(sin(uTime * .11 + seed.x * 6.28), cos(uTime * .09 + seed.y * 6.28)) * 26. * depth + uDrift * depth;
        vAlpha = .16 + .42 * seed.z * (.6 + .4 * sin(uTime * .5 + seed.x * 40.));
        gl_Position = projectionMatrix * vec4(p, 0., 1.);
        gl_PointSize = (1.1 + depth * 1.5) * uRatio;
    }`;

const looseFragment = `
    uniform vec3 uInk;
    varying float vAlpha;
    void main() {
        float a = 1. - smoothstep(.3, .5, length(gl_PointCoord - .5));
        gl_FragColor = vec4(uInk, a * vAlpha);
    }`;

function seeds(count) {
    const out = new Float32Array(count * 3);
    for (let i = 0; i < out.length; i++) out[i] = Math.random();
    return new BufferAttribute(out, 3);
}

async function readDots(theme) {
    const res = await fetch(DOTS[theme]);
    if (!res.ok) throw new Error(`${DOTS[theme]}: ${res.status}`);
    const raw = new Uint16Array(await res.arrayBuffer());
    const count = raw.length / 2;
    const out = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
        out[i * 3] = raw[i * 2] / 65535;
        out[i * 3 + 1] = raw[i * 2 + 1] / 65535;
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(out, 3));
    geometry.setAttribute('seed', seeds(count));
    return geometry;
}

export async function startPortrait() {
    const hero = document.getElementById('home');
    const holder = document.getElementById('heroPortrait');
    const img = document.getElementById('portrait');
    const canvas = document.getElementById('heroField');
    const hint = document.getElementById('portraitHint');
    if (!hero || !img || !canvas) return;

    const themeName = () => {
        const set = document.documentElement.dataset.theme;
        return set || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    };

    const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
    const geometries = { [themeName()]: await readDots(themeName()) };
    // A fresh Image: the one on the page reports its size after srcset, which is not the size of the file
    const source = new Image();
    source.src = img.currentSrc || img.src;
    await source.decode();

    const photo = new Texture(source);
    photo.minFilter = LinearFilter;
    photo.generateMipmaps = false;
    photo.needsUpdate = true;

    const u = {
        uBox: { value: new Vector4() },
        uView: { value: new Vector2() },
        uLens: { value: new Vector2() },
        uRadius: { value: 0 },
        uRing: { value: 1.34 },
        uTime: { value: 0 },
        uLeave: { value: 0 },
        uFade: { value: 1 },
        uShow: { value: 0 },
        uSize: { value: 1.6 },
        uRatio: { value: 1 },
        uTap: { value: new Float32Array([0, 0, 2]) }, // x, y and seconds since the tap
        uDrift: { value: new Vector2() },
        uPhoto: { value: photo },
        uInk: { value: [1, 1, 1] },
        uLoose: { value: [1, 1, 1] },
        uAccent: { value: [1, 1, 1] }
    };

    const make = (vertexShader, fragmentShader, extra = {}) => new ShaderMaterial({
        vertexShader, fragmentShader, uniforms: { ...u, ...extra }, transparent: true, depthTest: false, depthWrite: false, side: 2
    });

    const scene = new Scene();
    const camera = new OrthographicCamera(0, 1, 0, 1, -1, 1);
    const looseGeometry = new BufferGeometry();
    const loose = new Float32Array(420 * 3).map(() => Math.random());
    looseGeometry.setAttribute('position', new BufferAttribute(loose, 3));
    looseGeometry.setAttribute('seed', seeds(420));
    const parts = [
        new Points(looseGeometry, make(looseVertex, looseFragment, { uInk: u.uLoose })),
        new Mesh(new PlaneGeometry(1, 1), make(photoVertex, photoFragment)),
        new Points(geometries[themeName()], make(dotsVertex, dotsFragment))
    ];
    parts.forEach((part, i) => {
        part.frustumCulled = false;
        part.renderOrder = i;
        scene.add(part);
    });
    const dots = parts[2];

    let box = { x: 0, y: 0, w: 1, h: 1 };
    function measure() {
        const area = hero.getBoundingClientRect();
        const rect = img.getBoundingClientRect();
        const ratio = pixelRatio();
        box = { x: rect.left - area.left, y: rect.top - area.top, w: rect.width, h: rect.height };
        renderer.setPixelRatio(ratio);
        renderer.setSize(area.width, area.height, false);
        camera.right = area.width;
        camera.bottom = area.height;
        camera.updateProjectionMatrix();
        u.uView.value.set(area.width, area.height);
        u.uBox.value.set(box.x, box.y, box.w, box.h);
        // Dark dots on paper look thinner than light dots on black, so they are drawn a little larger
        u.uSize.value = clamp(box.w / 360, 1.05, 1.75) * (themeName() === 'light' ? 1.3 : 1);
        u.uRatio.value = ratio;
    }

    // ---------- lens ----------
    const radius = new Spring(0, 70);
    const at = { x: new Spring(0, 190), y: new Spring(0, 190) };
    const drift = { x: new Spring(0, 24), y: new Spring(0, 24) };
    let opening = null; // the first closing of the lens, from the whole photo down to nothing
    let used = false;
    let broken = false; // no dots for this theme
    let resting = null; // where a mouse was last seen over the portrait

    const overPhoto = (x, y) => x > box.x - 10 && x < box.x + box.w + 10 && y > box.y - 10 && y < box.y + box.h;
    const local = (e) => {
        const area = hero.getBoundingClientRect();
        return [e.clientX - area.left, e.clientY - area.top];
    };

    function aim(x, y, jump) {
        at.x.to = x;
        at.y.to = y;
        if (jump) {
            at.x.x = x;
            at.y.x = y;
            at.x.v = at.y.v = 0;
        }
    }

    function open(x, y) {
        if (opening) return;
        aim(x, y, radius.x < 4);
        radius.to = box.w * LENS;
        if (!used) {
            used = true;
            hint.classList.add('done');
        }
    }

    hero.addEventListener('pointermove', (e) => {
        const [x, y] = local(e);
        drift.x.to = (0.5 - x / u.uView.value.x) * 34;
        drift.y.to = (0.5 - y / u.uView.value.y) * 24;
        if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
            resting = overPhoto(x, y) && !e.target.closest('a, button') ? [x, y] : null;
            if (resting) open(x, y);
            else radius.to = 0;
        }
        poke();
    });
    hero.addEventListener('pointerleave', () => {
        resting = null;
        radius.to = 0;
        poke();
    });
    let closing = 0;
    holder.addEventListener('click', (e) => {
        const [x, y] = local(e);
        u.uTap.value[0] = x;
        u.uTap.value[1] = y;
        u.uTap.value[2] = 0;
        open(x, y);
        clearTimeout(closing);
        if (!matchMedia('(hover: hover)').matches) closing = setTimeout(() => { radius.to = 0; poke(); }, 2600);
        poke(1600);
    });

    const poke = loop(hero, (time, dt) => {
        if (opening !== null) {
            opening = Math.min(opening + dt / 2.1, 1);
            const t = 1 - Math.pow(1 - opening, 2.4);
            const start = Math.hypot(box.w, box.h) * 0.6;
            radius.x = radius.to = start * (1 - t);
            radius.v = 0;
            aim(box.x + box.w * 0.45, box.y + box.h * (0.5 - 0.22 * t), true);
            u.uRing.value = 1.34 + (1 - t) * 0.12;
            u.uShow.value = clamp(opening * 5);
            if (opening === 1) {
                opening = null;
                // The pointer may already be waiting on the portrait, perhaps since before this file loaded
                if (resting) open(...resting);
                else if (matchMedia('(hover: hover)').matches && holder.matches(':hover')) open(box.x + box.w * 0.45, box.y + box.h * 0.27);
                hint.hidden = used;
            }
        }
        u.uTime.value = time;
        u.uRadius.value = Math.max(radius.step(dt), 0);
        u.uLens.value.set(at.x.step(dt), at.y.step(dt));
        u.uDrift.value.set(drift.x.step(dt), drift.y.step(dt));
        u.uTap.value[2] = Math.min(u.uTap.value[2] + dt, 2);
        // On phones the portrait sits low in the hero, so it waits until it has been seen whole
        const from = Math.max(u.uView.value.y * 0.18, box.y - 76);
        const leave = clamp((window.scrollY - from) / (u.uView.value.y * 0.95 - from));
        u.uLeave.value = leave;
        u.uFade.value = 1 - clamp(leave * 3);
        renderer.render(scene, camera);
        // Whenever the canvas can't show him, the photo underneath does
        holder.classList.toggle('is-live', !broken && !renderer.getContext().isContextLost());
    });

    onTheme(async () => {
        const name = themeName();
        try {
            geometries[name] ??= await readDots(name);
        } catch (err) {
            console.warn('portrait dots:', err);
        }
        if (name !== themeName()) return; // switched again meanwhile
        // Dots and ink change together: light-theme dots in dark-theme ink would look like a negative
        broken = !geometries[name];
        if (!broken) dots.geometry = geometries[name];
        dots.visible = !broken;
        u.uInk.value = rgb('--dot-ink');
        u.uLoose.value = rgb('--muted');
        u.uAccent.value = rgb('--marigold');
        measure();
        poke();
    });

    measure();
    new ResizeObserver(() => {
        measure();
        poke();
    }).observe(hero);
    window.addEventListener('scroll', () => poke(200), { passive: true });

    opening = 0;
    hint.textContent = matchMedia('(hover: hover)').matches ? 'Point at the portrait' : 'Tap the portrait';
    canvas.addEventListener('webglcontextlost', () => holder.classList.remove('is-live'));
}
