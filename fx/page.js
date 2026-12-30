// Starts everything that moves. Each part is separate, so one failing never takes the page or the others down.
import { animate, inView, stagger, hover, press } from '../vendor/motion.js';
import { clamp, motion } from './core.js';

const EASE = [0.22, 1, 0.36, 1];
const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];

// Wraps each word (or letter) for animation. The text itself stays once in the page, for search engines.
function split(el, by) {
    const text = el.textContent;
    const show = document.createDocumentFragment();
    const bits = [];
    text.split(/(\s+)/).forEach((word) => {
        if (!word.trim()) {
            show.append(' ');
            return;
        }
        const box = document.createElement('span');
        box.className = 'word';
        (by === 'letter' ? [...word] : [word]).forEach((bit) => {
            const inner = document.createElement('span');
            inner.className = 'bit';
            inner.textContent = bit;
            box.append(inner);
            bits.push(inner);
        });
        show.append(box);
    });
    el.replaceChildren(show);
    return bits;
}

// ---------- hero name: letters rise in, then grow heavier near the pointer ----------
function heroName() {
    const name = $('.hero-name');
    name.setAttribute('aria-label', name.textContent.trim().replace(/\s+/g, ' ')); // not letter by letter
    const letters = $$('.name-line', name).flatMap((line) => split(line, 'letter'));
    $$('.name-line', name).forEach((line) => line.setAttribute('aria-hidden', 'true'));
    animate(letters, { y: ['60%', '0%'], opacity: [0, 1] }, { duration: 0.9, ease: EASE, delay: stagger(0.028) });
    if (!FINE || !/Geist/.test(getComputedStyle(name).fontFamily.split(',')[0])) return;

    const weights = letters.map(() => 600);
    let raf = 0;
    let pointer = null;
    const step = () => {
        raf = 0;
        let moving = false;
        const boxes = letters.map((l) => l.getBoundingClientRect());
        letters.forEach((letter, i) => {
            const b = boxes[i];
            const near = pointer ? 1 - clamp(Math.hypot(pointer.x - b.left - b.width / 2, (pointer.y - b.top - b.height / 2) * 0.8) / 210) : 0;
            const want = pointer ? 380 + near * near * 420 : 600;
            weights[i] += (want - weights[i]) * 0.16;
            if (Math.abs(want - weights[i]) > 1) moving = true;
            letter.style.fontVariationSettings = `'wght' ${weights[i].toFixed(0)}`;
        });
        if (moving) raf = requestAnimationFrame(step);
    };
    const wake = () => { raf ||= requestAnimationFrame(step); };
    // Fixed boxes per letter keep the line from reflowing while the weight changes
    name.addEventListener('pointermove', (e) => { pointer = { x: e.clientX, y: e.clientY }; wake(); });
    name.addEventListener('pointerleave', () => { pointer = null; wake(); });
}

// ---------- hero roles (admin: Rotating titles in the hero) ----------
function heroRoles() {
    const el = $('#heroRole');
    const roles = (window.SITE_DATA.profile?.roles || []).filter(Boolean);
    if (!el || roles.length < 2) return;
    const read = document.createElement('span');
    read.className = 'sr-only';
    read.textContent = el.textContent;
    const show = document.createElement('span');
    show.setAttribute('aria-hidden', 'true');
    show.className = 'role-window'; // drawn with CSS from data-role, so the page text holds one role
    show.dataset.role = el.textContent;
    el.replaceChildren(read, show);
    // Room for the longest title, so nothing below moves when a title wraps on a phone
    const reserve = () => {
        const now = show.dataset.role;
        el.style.minHeight = '';
        el.style.minHeight = `${Math.max(...roles.map((role) => {
            show.dataset.role = role;
            return el.offsetHeight;
        }))}px`;
        show.dataset.role = now;
    };
    reserve();
    document.fonts?.ready.then(reserve);
    addEventListener('resize', reserve);
    let at = 0;
    setInterval(async () => {
        if (motion.paused || document.hidden || window.scrollY > window.innerHeight) return;
        at = (at + 1) % roles.length;
        await animate(show, { y: [0, -14], opacity: [1, 0] }, { duration: 0.26, ease: 'easeIn' });
        show.dataset.role = roles[at];
        animate(show, { y: [16, 0], opacity: [0, 1] }, { duration: 0.5, ease: EASE });
    }, 3200);
}

// ---------- section headings: words come up from behind their own line ----------
function headings() {
    $$('.section-title, .contact-title, .product-title').forEach((title) => {
        const words = split(title, 'word');
        animate(words, { y: '105%' }, { duration: 0 });
        inView(title, () => {
            animate(words, { y: ['105%', '0%'] }, { duration: 0.8, ease: EASE, delay: stagger(0.055) });
        }, { amount: 0.4 });
    });
}

// ---------- tools strip: moves with the visitor's scrolling, never by itself ----------
function techStrip() {
    const strip = $('#techStrip');
    const track = $('.strip-track', strip);
    if (!track || strip.hidden) return;
    // Enough copies to cover the window at any point of the loop
    const fill = () => {
        const run = track.firstElementChild;
        while (run.offsetWidth && track.scrollWidth < run.offsetWidth + innerWidth && track.children.length < 20) {
            const copy = run.cloneNode(true);
            copy.setAttribute('aria-hidden', 'true');
            track.append(copy);
        }
    };
    fill();
    document.fonts?.ready.then(fill);
    addEventListener('resize', fill);
    let x = 0;
    let want = 0;
    let last = window.scrollY;
    let raf = 0;
    const step = () => {
        raf = 0;
        x += (want - x) * 0.09;
        const run = track.firstElementChild.offsetWidth;
        track.style.transform = `translate3d(${-(((x % run) + run) % run).toFixed(1)}px, 0, 0) skewX(${clamp((want - x) * 0.035, -7, 7).toFixed(2)}deg)`;
        if (Math.abs(want - x) > 0.2) raf = requestAnimationFrame(step);
    };
    addEventListener('scroll', () => {
        const d = window.scrollY - last;
        last = window.scrollY;
        if (motion.paused || Math.abs(d) > 1200) return;
        want += d * 0.75;
        raf ||= requestAnimationFrame(step);
    }, { passive: true });
}

// ---------- featured projects: cards stack, each one settling back under the next ----------
function projectStack() {
    const list = $('.featured-list');
    if (!list) return;
    const cards = $$('.featured-card', list);
    if (cards.length < 2) return;
    const nav = $('.navbar');
    const step = 10;
    let tallest = 0;
    let on = false;

    const place = () => {
        if (!on) return;
        const stick = nav.getBoundingClientRect().bottom + 16;
        const top = list.getBoundingClientRect().top;
        const pitch = tallest + parseFloat(getComputedStyle(list).rowGap);
        let depth = 0;
        for (let i = cards.length - 1; i >= 0; i--) {
            const card = cards[i];
            card.style.scale = (1 - 0.04 * depth).toFixed(4);
            card.style.setProperty('--under', (Math.min(depth, 1) * 0.55).toFixed(3));
            card.dataset.naturalTop = Math.ceil(window.scrollY + top + i * pitch - stick - i * step);
            // The card before this one fades only while this one is sliding over it
            depth += clamp((stick + (i - 1) * step + tallest - top - i * pitch) / (tallest - step));
        }
    };
    const measure = () => {
        list.classList.remove('is-stacked');
        // The longest view of a card must fit under the header, or the next card would cover text nobody has read
        tallest = Math.max(...cards.map((card) => {
            const panes = $$('.view-pane', card);
            const open = panes.find((p) => p.classList.contains('active'));
            const heights = panes.map((pane) => {
                panes.forEach((p) => p.classList.toggle('active', p === pane));
                return card.offsetHeight;
            });
            panes.forEach((p) => p.classList.toggle('active', p === open));
            return Math.max(...heights);
        }));
        const stick = nav.getBoundingClientRect().bottom + 16;
        on = innerWidth > 960 && tallest + stick + cards.length * step + 12 < innerHeight;
        list.classList.toggle('is-stacked', on);
        list.style.setProperty('--tallest', `${tallest}px`);
        cards.forEach((card, i) => {
            card.style.setProperty('--i', i);
            if (on) return;
            card.style.scale = '';
            delete card.dataset.naturalTop;
        });
        place();
    };
    measure();
    let timer = 0;
    addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(measure, 160); });
    document.fonts?.ready.then(measure);
    new ResizeObserver(place).observe(document.body); // sections above can change height
    addEventListener('scroll', () => requestAnimationFrame(place), { passive: true });
    // Tabbing back into a covered card brings it out from under the others
    list.addEventListener('focusin', (e) => {
        const to = Number(e.target.closest('.featured-card').dataset.naturalTop);
        if (on && e.target.matches(':focus-visible') && window.scrollY > to + step) window.scrollTo({ top: to });
    });
}

// ---------- business / technical switch: the pill slides ----------
function tabPills() {
    $$('.view-toggle').forEach((group) => {
        const pill = document.createElement('span');
        pill.className = 'view-pill';
        pill.setAttribute('aria-hidden', 'true');
        group.prepend(pill);
        group.classList.add('has-pill');
        const move = (still) => {
            const btn = $('.view-btn.active', group);
            pill.style.width = `${btn.offsetWidth}px`;
            pill.style.height = `${btn.offsetHeight}px`;
            const to = { x: btn.offsetLeft, y: btn.offsetTop };
            animate(pill, to, still ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 36 });
        };
        new ResizeObserver(() => move(true)).observe(group);
        // Left and right arrows, as people using a keyboard expect of tabs
        group.addEventListener('keydown', (e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            const other = $('.view-btn:not(.active)', group);
            other.click();
            other.focus();
        });
        group.addEventListener('click', () => {
            move(false);
            const pane = $('.view-pane.active', group.parentElement);
            animate($$('li', pane), { opacity: [0, 1], y: [10, 0] }, { duration: 0.45, ease: EASE, delay: stagger(0.045) });
        });
    });
}

// ---------- buttons lean towards the pointer and give when pressed ----------
function magneticButtons() {
    if (FINE) {
        $$('.hero-actions .btn, .nav-cta, .product-actions .btn').forEach((btn) => {
            hover(btn, () => {
                const move = (e) => {
                    const b = btn.getBoundingClientRect();
                    animate(btn, { x: (e.clientX - b.left - b.width / 2) * 0.16, y: (e.clientY - b.top - b.height / 2) * 0.28 }, { type: 'spring', stiffness: 260, damping: 20 });
                };
                btn.addEventListener('pointermove', move);
                return () => {
                    btn.removeEventListener('pointermove', move);
                    animate(btn, { x: 0, y: 0 }, { type: 'spring', stiffness: 240, damping: 14 });
                };
            });
        });
    }
    press('.btn, .nav-cta, .ask-chip', (btn) => {
        animate(btn, { scale: 0.96 }, { duration: 0.12 });
        return () => animate(btn, { scale: 1 }, { type: 'spring', stiffness: 420, damping: 18 });
    });
}

// ---------- header: one underline that travels between links ----------
function navUnderline() {
    const menu = $('.nav-menu');
    const line = document.createElement('span');
    line.className = 'nav-line';
    line.setAttribute('aria-hidden', 'true');
    menu.after(line);
    let hovered = null;
    const move = () => {
        const link = hovered || $('.nav-link.active', menu);
        if (!link || innerWidth <= 960) {
            line.style.opacity = 0;
            return;
        }
        const a = link.getBoundingClientRect();
        const b = $('.nav-shell').getBoundingClientRect();
        line.style.opacity = 1;
        line.style.transform = `translateX(${(a.left - b.left + 12).toFixed(1)}px) scaleX(${((a.width - 24) / 100).toFixed(3)})`;
    };
    menu.addEventListener('pointerover', (e) => { hovered = e.target.closest('.nav-link'); move(); });
    menu.addEventListener('pointerleave', () => { hovered = null; move(); });
    new MutationObserver(move).observe(menu, { subtree: true, attributeFilter: ['class'] });
    addEventListener('resize', move);
    move();
}

// ---------- timeline: the line fills as the jobs are read ----------
function timeline() {
    const list = $('.timeline');
    if (!list) return;
    const items = $$('.timeline-item', list);
    const place = () => {
        const b = list.getBoundingClientRect();
        const t = clamp((innerHeight * 0.62 - b.top) / b.height);
        list.style.setProperty('--read', t.toFixed(4));
        items.forEach((item) => item.classList.toggle('is-read', item.getBoundingClientRect().top < innerHeight * 0.62));
    };
    list.classList.add('has-line');
    addEventListener('scroll', () => requestAnimationFrame(place), { passive: true });
    place();
}

// ---------- NikharAI: a rough sentence is typed, and its card arrives ----------
function productDemo() {
    const shot = $('#productShot');
    const typed = $('.product-typed span', shot);
    const card = $('img', shot);
    if (!typed) return;
    const text = typed.textContent;
    let run = 0;
    const play = async () => {
        const me = ++run;
        typed.classList.remove('is-selected');
        animate(card, { opacity: 0, y: 26, scale: 0.97 }, { duration: 0.2 });
        for (let i = 0; i <= text.length; i++) {
            if (me !== run) return;
            typed.textContent = text.slice(0, i) || '\u00a0';
            await new Promise((ok) => setTimeout(ok, 24));
        }
        typed.classList.add('is-selected');
        await new Promise((ok) => setTimeout(ok, 480));
        if (me === run) animate(card, { opacity: 1, y: 0, scale: 1 }, { type: 'spring', stiffness: 170, damping: 20 });
    };
    typed.parentElement.style.minHeight = `${typed.parentElement.offsetHeight}px`;
    animate(card, { opacity: 0 }, { duration: 0 });
    const stop = inView(shot, () => {
        stop();
        if (!motion.paused) {
            play();
            return;
        }
        typed.classList.add('is-selected');
        animate(card, { opacity: 1 }, { duration: 0 });
    }, { amount: 0.5 });
}

function run(name, fn) {
    try {
        const out = fn();
        if (out?.catch) out.catch((err) => console.warn(`${name}:`, err));
    } catch (err) {
        console.warn(`${name}:`, err);
    }
}

const { startFigures } = await import('./figures.js');
run('figures', startFigures); // drawn at rest even when motion is off

if (motion.ok) {
    document.documentElement.classList.add('fx');
    [heroName, heroRoles, headings, techStrip, projectStack, tabPills, magneticButtons, navUnderline, timeline, productDemo]
        .forEach((fn) => run(fn.name, fn));
    // Opened at /#contact: the sections above change height as they start, so go there again once they have
    let moved = false;
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((type) => addEventListener(type, () => { moved = true; }, { once: true, passive: true }));
    import('./skills.js')
        .then(({ startSkills }) => run('skills', startSkills))
        .then(() => document.fonts?.ready)
        .then(() => requestAnimationFrame(() => {
            const target = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
            if (!target || moved) return;
            if (target.dataset.naturalTop) window.scrollTo({ top: Number(target.dataset.naturalTop), behavior: 'instant' });
            else target.scrollIntoView({ behavior: 'instant', block: 'start' });
        }));

    // Three.js is the heavy part: fetched once the page is idle, and not at all when the visitor saves data
    if (!navigator.connection?.saveData) {
        const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
        idle(() => {
            import('./portrait.js')
                .then(({ startPortrait }) => run('portrait', startPortrait))
                .then(() => import('./contours.js'))
                .then(({ startContours }) => run('contours', startContours))
                .catch((err) => console.warn('3D parts are off:', err)); // the photo and plain panel stay
        }, { timeout: 1200 });
    }
}
