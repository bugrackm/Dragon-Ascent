import { revealText } from './dialogue.js';
import { translate } from './i18n.js';
import { clamp } from './params.js';
import { hashString, nextRandom } from './rng.js';

const FADE = 0.6;
const NARRATION_FADE = 0.45;

export const SCENES = [
    {
        image: 'scene-1.webp', duration: 6, particles: 'dust',
        from: { x: 56, y: 0, w: 712, h: 1152 }, to: { x: 176, y: 0, w: 592, h: 968 },
        cue: { key: 'intro.1', start: 0.6, end: 5.9, speaker: 'narrator' },
    },
    {
        image: 'scene-2.webp', duration: 6, particles: 'embers', danger: true,
        from: { x: 120, y: 6, w: 640, h: 984 }, to: { x: 64, y: 162, w: 640, h: 984 },
        shake: { start: 0, duration: 1.6, strength: 4 },
        sound: { name: 'crumble', at: 0 },
        cue: { key: 'intro.2', start: 0.6, end: 5.9, speaker: 'narrator' },
    },
    {
        image: 'scene-3.webp', duration: 6, particles: 'embers', danger: true,
        from: { x: 32, y: 0, w: 736, h: 1152 }, to: { x: 154, y: 176, w: 544, h: 852 },
        spark: { x: 446, y: 606 },
        cue: { key: 'intro.3', start: 0.6, end: 5.9, speaker: 'narrator' },
    },
    {
        image: 'scene-4.webp', duration: 5, particles: 'embers',
        from: { x: 42, y: 8, w: 704, h: 1136 }, to: { x: 66, y: 28, w: 680, h: 1056 },
        move: 0.85, shake: { start: 0.3, duration: 0.48, strength: 9 },
        sound: { name: 'jump_big', at: 0.3 },
        cue: { key: 'intro.4', start: 1, end: 4.9, speaker: 'zeryn' },
    },
    {
        image: 'scene-5.webp', duration: 7, particles: 'stars',
        from: { x: 0, y: 330, w: 400, h: 822 }, to: { x: 340, y: 0, w: 428, h: 670 },
        title: 3.5,
        cue: { key: 'intro.5', start: 0.6, end: 6.8, speaker: 'narrator' },
    },
];

function totalDuration()
{
    let scene;
    let sum;

    sum = 0;
    for (scene of SCENES)
        sum += scene.duration;
    return (sum);
}

export const INTRO_DURATION = totalDuration();

function ease(value)
{
    value = clamp(value, 0, 1);
    return (value * value * (3 - 2 * value));
}

function cameraAt(scene, elapsed, reduced)
{
    let amount;
    let rect;
    let field;
    let shake;
    let offset;
    let power;

    amount = ease(elapsed / (scene.move ?? scene.duration));
    if (reduced)
        amount = 0.5;
    rect = {};
    for (field of ['x', 'y', 'w', 'h'])
        rect[field] = scene.from[field] + (scene.to[field] - scene.from[field]) * amount;
    shake = scene.shake;
    if (shake && !reduced)
    {
        offset = elapsed - shake.start;
        if (offset >= 0 && offset < shake.duration)
        {
            power = shake.strength * (1 - ease(offset / shake.duration));
            rect.x += power * Math.sin(offset * 66);
            rect.y += power * Math.sin(offset * 91);
        }
    }
    return (rect);
}

export function coverRect(rect, aspect)
{
    let w;
    let h;

    w = Math.min(rect.w, rect.h * aspect);
    h = Math.min(rect.h, rect.w / aspect);
    return ({ x: rect.x + (rect.w - w) / 2, y: rect.y + (rect.h - h) / 2, w, h });
}

export function particlesAt(preset, elapsed)
{
    let particles;
    let seed;
    let speed;
    let phase;
    let x;
    let y;
    let alpha;
    let i;

    function sample()
    {
        let next;

        next = nextRandom(seed);
        seed = next.state;
        return (next.value);
    }

    particles = [];
    if (!preset || preset === 'none')
        return (particles);
    seed = hashString(preset);
    speed = 0.014;
    if (preset === 'embers')
        speed = 0.09;
    if (preset === 'stars')
        speed = 0;
    for (i = 0; i < 40; i++)
    {
        phase = sample() * Math.PI * 2 + elapsed * (1 + sample() * 2);
        x = sample() + speed * Math.sin(phase * 0.55) * 0.35;
        y = 1 - (sample() + elapsed * speed * (0.5 + sample())) % 1;
        alpha = (0.52 + 0.36 * Math.sin(phase)) * Math.min(1, y * 12, (1 - y) * 6);
        if (preset === 'stars')
            y *= 0.52;
        particles.push({ x, y, alpha, radius: 0.7 + sample() * 1.6 });
    }
    return (particles);
}

function layerAt(index, elapsed, reduced)
{
    let scene;
    let particles;
    let glow;

    scene = SCENES[index];
    particles = [];
    glow = 0;
    if (!reduced)
    {
        particles = particlesAt(scene.particles, elapsed);
        if (scene.spark)
            glow = 0.42 + 0.3 * Math.sin(elapsed * 3.4);
    }
    return ({ index, camera: cameraAt(scene, elapsed, reduced), particles, glow });
}

function subtitleAt(cue, elapsed, lang, revealed)
{
    let text;
    let alpha;
    let visible;
    let blips;
    let complete;

    if (elapsed >= cue.end || (!revealed && elapsed < cue.start))
        return (null);
    text = translate(lang, cue.key);
    alpha = ease((cue.end - elapsed) / 0.35);
    blips = [];
    complete = revealed || elapsed >= cue.start + NARRATION_FADE;
    if (cue.speaker === 'zeryn')
    {
        visible = text.length;
        if (!revealed)
            visible = revealText(text, elapsed - cue.start, blips).visible;
        complete = visible === text.length;
    }
    else if (!revealed)
        alpha *= ease((elapsed - cue.start) / NARRATION_FADE);
    return ({ ...cue, text, visible, alpha, blips, complete });
}

export function introStateAt(time, lang = 'en', revealed = false, reduced = false)
{
    let index;
    let start;
    let elapsed;
    let scene;
    let fade;
    let previous;
    let subtitle;
    let title;

    time = clamp(time, 0, INTRO_DURATION);
    start = 0;
    index = 0;
    while (index < SCENES.length - 1 && time >= start + SCENES[index].duration)
    {
        start += SCENES[index].duration;
        index++;
    }
    elapsed = Math.round((time - start) * 1e9) / 1e9;
    scene = SCENES[index];
    fade = ease(elapsed / FADE);
    previous = null;
    if (index && fade < 1)
        previous = layerAt(index - 1, SCENES[index - 1].duration + elapsed, reduced);
    subtitle = subtitleAt(scene.cue, elapsed, lang, revealed);
    title = 0;
    if (scene.title)
        title = ease((elapsed - scene.title) / 1.6);
    return ({
        ...layerAt(index, elapsed, reduced), time, elapsed, fade, previous, subtitle, title,
        danger: !!scene.danger, next: start + scene.duration, done: time >= INTRO_DURATION,
    });
}

export function advanceIntro(state, skip = false)
{
    let scene;
    let line;

    if (skip || state.done)
        return ({ time: INTRO_DURATION, revealed: false });
    scene = SCENES[state.index];
    line = state.subtitle;
    if (state.elapsed < scene.cue.end && !line?.complete)
        return ({ time: state.time, revealed: true });
    return ({ time: state.next, revealed: false });
}
