// Contour lines behind the contact panel. The pointer is a hill, and the lines bend around it.
import { WebGLRenderer, Scene, OrthographicCamera, PlaneGeometry, ShaderMaterial, Mesh, Vector2 } from '../vendor/three.js';
import { Spring, loop, onTheme, pixelRatio, rgb } from './core.js';

const fragmentShader = `
    uniform vec2 uView, uPointer;
    uniform float uTime, uHill, uRatio;
    uniform vec3 uLine;
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * f * (f * (f * 6. - 15.) + 10.);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    void main() {
        vec2 p = gl_FragCoord.xy / uRatio;
        vec2 q = p / 270.;
        float h = noise(q + vec2(uTime * .02, uTime * .013)) * .68 + noise(q * 2.1 - uTime * .017) * .32;
        vec2 toHill = (p - uPointer) / 150.;
        h += uHill * .5 * exp(-dot(toHill, toHill));
        float level = h * 13.;
        float w = fwidth(level);
        float line = 1. - smoothstep(w * .5, w * 1.5, abs(fract(level + .5) - .5));
        float major = 1. - step(.5, mod(floor(level + .5), 4.));
        gl_FragColor = vec4(uLine, line * mix(.13, .28, major));
    }`;

export function startContours() {
    const panel = document.querySelector('.contact-panel');
    if (!panel) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'contact-contours';
    canvas.setAttribute('aria-hidden', 'true');
    panel.prepend(canvas);

    const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
    const uniforms = {
        uView: { value: new Vector2() }, uPointer: { value: new Vector2() }, uTime: { value: 0 }, uHill: { value: 0 },
        uRatio: { value: 1 }, uLine: { value: [0, 0, 0] }
    };
    const scene = new Scene();
    scene.add(new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader, uniforms, transparent: true, depthTest: false
    })));
    const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const x = new Spring(0, 60);
    const y = new Spring(0, 60);
    const hill = new Spring(0, 40);
    const poke = loop(panel, (time, dt) => {
        uniforms.uTime.value = time;
        uniforms.uPointer.value.set(x.step(dt), y.step(dt));
        uniforms.uHill.value = hill.step(dt);
        renderer.render(scene, camera);
    });
    new ResizeObserver(() => {
        const ratio = pixelRatio();
        renderer.setPixelRatio(ratio);
        renderer.setSize(panel.clientWidth, panel.clientHeight, false);
        uniforms.uRatio.value = ratio;
        poke();
    }).observe(panel);
    onTheme(() => {
        uniforms.uLine.value = rgb('--on-marigold');
        poke();
    });
    panel.addEventListener('pointermove', (e) => {
        const box = panel.getBoundingClientRect();
        x.to = e.clientX - box.left;
        y.to = box.bottom - e.clientY;
        if (hill.to === 0 && hill.x < 0.05) {
            x.x = x.to;
            y.x = y.to;
        }
        hill.to = 1;
        poke();
    });
    panel.addEventListener('pointerleave', () => {
        hill.to = 0;
        poke();
    });
}
