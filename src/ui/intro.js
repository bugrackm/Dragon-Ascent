import { translate } from '../i18n.js';
import { SCENES, advanceIntro, coverRect, introStateAt } from '../intro.js';
import { loadAtlas } from '../render/sprites.js';

function drawSpark(ctx, spark, glow)
{
    let light;

    light = ctx.createRadialGradient(spark.x, spark.y, 0, spark.x, spark.y, 92);
    light.addColorStop(0, '#fffacc');
    light.addColorStop(0.2, '#ffbb4599');
    light.addColorStop(1, '#ff8c1900');
    ctx.globalAlpha *= glow;
    ctx.fillStyle = light;
    ctx.fillRect(spark.x - 92, spark.y - 92, 184, 184);
}

function drawLayer(ctx, images, layer, opacity)
{
    let width;
    let height;
    let rect;
    let scene;
    let particle;
    let radius;

    ({ width, height } = ctx.canvas);
    rect = coverRect(layer.camera, width / height);
    scene = SCENES[layer.index];
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.drawImage(images[layer.index], rect.x, rect.y, rect.w, rect.h, 0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';
    if (layer.glow)
    {
        ctx.save();
        ctx.scale(width / rect.w, height / rect.h);
        ctx.translate(-rect.x, -rect.y);
        drawSpark(ctx, scene.spark, layer.glow);
        ctx.restore();
    }
    ctx.fillStyle = '#ffe5a5';
    if (scene.particles === 'embers')
        ctx.fillStyle = '#ff883a';
    if (scene.particles === 'stars')
        ctx.fillStyle = '#cfe5ff';
    for (particle of layer.particles)
    {
        radius = particle.radius * height / 1152;
        ctx.beginPath();
        ctx.arc(particle.x * width, particle.y * height, radius, 0, Math.PI * 2);
        ctx.globalAlpha = opacity * particle.alpha;
        ctx.fill();
    }
    ctx.restore();
}

function drawFrame(ctx, world, images, state)
{
    let canvas;

    canvas = ctx.canvas;
    if (canvas.width !== world.width || canvas.height !== world.height)
    {
        canvas.width = world.width;
        canvas.height = world.height;
    }
    if (state.previous)
        drawLayer(ctx, images, state.previous, 1);
    else if (state.fade < 1)
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawLayer(ctx, images, state, state.fade);
}

function createCaption(root, announcement)
{
    let caption;
    let portrait;
    let spoken;
    let remaining;
    let previous;
    let count;

    caption = root.querySelector('#caption');
    portrait = caption.querySelector('img');
    spoken = caption.querySelector('.spoken');
    remaining = caption.querySelector('.remaining');

    return (function render(line, lang)
    {
        let text;
        let visible;

        if (previous !== line?.key)
        {
            previous = line?.key;
            count = -1;
            caption.hidden = !line;
            if (!line)
            {
                announcement.textContent = '';
                return;
            }
            text = line.text;
            caption.className = line.speaker;
            portrait.hidden = line.speaker !== 'zeryn';
            if (!portrait.hidden)
            {
                portrait.src = './assets/zeryn/portrait-0.webp';
                text = translate(lang, 'zeryn.name') + '. ' + text;
            }
            announcement.textContent = text;
        }
        if (!line)
            return;
        caption.style.opacity = line.alpha;
        visible = line.visible ?? line.text.length;
        if (count !== visible)
        {
            count = visible;
            spoken.textContent = line.text.slice(0, count);
            remaining.textContent = line.text.slice(count);
        }
    });
}

function playCues(audio, previous, state)
{
    let sound;
    let elapsed;
    let blips;
    let i;

    audio.intro(state.danger);
    elapsed = -1;
    if (previous?.index === state.index)
        elapsed = previous.elapsed;
    sound = SCENES[state.index].sound;
    if (sound && elapsed < sound.at && state.elapsed >= sound.at)
        audio.play(sound.name);
    blips = state.subtitle?.blips;
    if (blips)
    {
        for (i = previous?.subtitle?.blips.length ?? 0; i < blips.length; i++)
            audio.blip(blips[i].pitch);
    }
}

function loadScenes()
{
    let scenes;
    let scene;

    scenes = [];
    for (scene of SCENES)
        scenes.push(loadAtlas('assets/intro/' + scene.image));
    return (Promise.all(scenes).catch(() => null));
}

export function createIntro(root, world, audio, dispatch, preload = false)
{
    let overlay;
    let title;
    let skip;
    let caption;
    let announcement;
    let session;
    let pending;

    overlay = root.querySelector('#cutscene');
    title = overlay.querySelector('h2');
    skip = root.querySelector('#skip-intro');
    announcement = root.querySelector('#speech-text');
    caption = createCaption(root, announcement);
    if (preload)
        pending = loadScenes();

    async function start(lang)
    {
        let current;
        let images;

        current = {
            lang, ctx: overlay.querySelector('canvas').getContext('2d'), speech: announcement.textContent,
            reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        };
        session = current;
        announcement.textContent = '';
        overlay.hidden = false;
        overlay.focus({ preventScroll: true });
        title.style.opacity = 0;
        audio.intro(false);
        pending ??= loadScenes();
        images = await pending;
        if (session !== current)
            return;
        if (!images)
        {
            pending = null;
            dispatch('skip');
            return;
        }
        current.images = images;
    }

    function show(time, revealed)
    {
        let state;

        state = introStateAt(time, session.lang, revealed, session.reduced);
        if (state.done)
        {
            dispatch('introEnd');
            return;
        }
        playCues(audio, session.state, state);
        session.state = state;
        session.revealed = revealed;
        drawFrame(session.ctx, world, session.images, state);
        caption(state.subtitle, session.lang);
        title.style.opacity = state.title;
    }

    function advance()
    {
        let next;

        if (!session?.state)
            return;
        next = advanceIntro(session.state);
        show(next.time, next.revealed);
    }

    skip.addEventListener('click', (event) =>
    {
        event.stopPropagation();
        dispatch('skip');
    });
    overlay.addEventListener('click', advance);
    window.addEventListener('keydown', (event) =>
    {
        if (!session || event.target === skip || event.code !== 'Space' && event.code !== 'Enter')
            return;
        event.preventDefault();
        if (!event.repeat)
            advance();
    });

    return (function update(flow, dt)
    {
        let state;
        let time;

        if (flow.screen !== 'intro')
        {
            if (session)
            {
                overlay.hidden = true;
                session.ctx.canvas.width = 0;
                caption(null);
                announcement.textContent = session.speech;
                session = null;
            }
            return (false);
        }
        if (!session)
            start(flow.lang);
        if (!session.images)
            return (true);
        state = session.state;
        if (!state)
            show(0, false);
        else
        {
            time = state.time + Math.min(dt, 0.1);
            show(time, session.revealed && time < state.next);
        }
        return (true);
    });
}
