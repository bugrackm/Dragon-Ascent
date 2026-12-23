import { registerHooks } from 'node:module';

async function boot(t, search, storage, setup)
{
    let entry;
    let view;
    let events;
    let root;
    let elements;
    let hooks;
    let skip;
    let mute;

    entry = new URL('../src/main.js', import.meta.url);
    entry.search = search;
    view = {};
    events = new EventTarget();
    elements = new Map();
    root = Object.assign(new EventTarget(), {
        hasFocus: () => true,
        documentElement: { style: { setProperty() {} } },
        querySelectorAll: () => [],
    });
    skip = new EventTarget();
    mute = Object.assign(new EventTarget(), { setAttribute(name, value) { this[name] = value; } });
    root.querySelector = (selector) =>
    {
        if (selector === '#skip-tutorial')
            return (skip);
        if (selector === '#mute-sound')
            return (mute);
        if (!elements.has(selector))
        {
            elements.set(selector, Object.assign(new EventTarget(), {
                dataset: {},
                style: {
                    setProperty(name, value)
                    {
                        this[name] = value;
                    },
                },
                append() {}, replaceChildren(...parts) { this.textContent = parts.map((part) => part.textContent ?? part).join(''); }, focus() { root.activeElement = this; }, setAttribute(name, value) { this[name] = value; },
                querySelector: (child) => root.querySelector(selector + ' ' + child), querySelectorAll: () => [],
            }));
        }
        return (elements.get(selector));
    };
    root.createElement ??= () => ({ textContent: '' });
    globalThis.document = root;
    globalThis.window = Object.assign(events, { location: new URL('https://example.test/index.html' + search), localStorage: storage });
    globalThis.requestAnimationFrame = (callback) =>
    {
        view.frame = callback;
    };
    globalThis.testRender = (game, alpha, dt, is_paused) =>
    {
        view.paused = is_paused;
        view.game = game;
    };
    setup?.({ root, skip, mute, events, view });
    hooks = registerHooks({
        resolve(specifier, context, next_resolve)
        {
            if (context.parentURL === entry.href && specifier === './render/index.js')
                return ({ url: 'data:text/javascript,export const createRenderer = () => globalThis.testRender', shortCircuit: true });
            if (events.testAudio)
            {
                if (context.parentURL === entry.href && specifier === './ui/stage.js')
                    return (next_resolve(specifier + '?audio-test', context));
                if (context.parentURL?.endsWith('/stage.js?audio-test') && specifier === '../audio-bridge.js')
                    return (next_resolve(specifier + '?audio-test', context));
                if (context.parentURL?.endsWith('/audio-bridge.js?audio-test') && specifier === './audio/engine.js')
                    return ({ url: 'data:text/javascript,export const createAudioEngine = () => window.testAudio.engine', shortCircuit: true });
                if (context.parentURL?.endsWith('/audio-bridge.js?audio-test') && specifier === './audio/music/player.js')
                    return ({ url: 'data:text/javascript,export const createMusicPlayer = () => window.testAudio.player', shortCircuit: true });
            }
            return (next_resolve(specifier, context));
        },
    });
    t.after(() =>
    {
        hooks.deregister();
        delete globalThis.document;
        delete globalThis.window;
        delete globalThis.requestAnimationFrame;
        delete globalThis.testRender;
    });
    await import(entry.href);
    return ({ root, skip, mute, events, view });
}

function menuClick(root, action, value)
{
    let menus;
    let event;

    menus = root.querySelector('#menus');
    menus.closest = () =>
    {
        if (!action)
            return (null);
        return ({ dataset: { action, value } });
    };
    event = new Event('click');
    menus.dispatchEvent(event);
}

function mockIntro(t, ui)
{
    let canvas;
    let loaded;
    let drawn;

    loaded = [];
    drawn = [];
    globalThis.Image = class
    {
        async decode()
        {
            loaded.push(this.src);
        }
    };
    t.after(() =>
    {
        delete globalThis.Image;
    });
    ui.events.matchMedia = () => ({ matches: false });
    canvas = ui.root.querySelector('#cutscene canvas');
    canvas.getContext = () => ({
        canvas, save() {}, restore() {}, clearRect() {}, beginPath() {}, arc() {}, fill() {},
        scale() {}, translate() {}, fillRect() {},
        createRadialGradient: () => ({ addColorStop() {} }),
        drawImage(image)
        {
            drawn.push(image.src);
        },
    });
    Object.assign(ui.root.querySelector('#world'), { width: 390, height: 844 });
    return ({ loaded, drawn });
}

export { boot, menuClick, mockIntro };
