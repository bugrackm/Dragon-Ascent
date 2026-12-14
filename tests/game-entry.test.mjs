import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

test('a start press resumes the paused game after clicking Skip', async (t) =>
{
    let entry;
    let next_frame;
    let paused;
    let events;
    let root;
    let button;
    let hooks;
    let skip;

    entry = new URL('../src/main.js', import.meta.url);
    events = new EventTarget();
    button = Object.assign(new EventTarget(), { querySelector: () => ({}) });
    root = Object.assign(new EventTarget(), {
        documentElement: { style: { setProperty() {} } },
        querySelector: () => button,
        querySelectorAll: () => [],
    });
    skip = new EventTarget();
    root.querySelector = (selector) =>
    {
        if (selector === '#skip-tutorial')
            return (skip);
        return (button);
    };
    globalThis.document = root;
    globalThis.window = Object.assign(events, { location: { search: '?egitim=1&seed=pause' } });
    globalThis.requestAnimationFrame = (callback) =>
    {
        next_frame = callback;
    };
    globalThis.testPauseRender = (game, alpha, dt, is_paused) =>
    {
        paused = is_paused;
    };
    hooks = registerHooks({
        resolve(specifier, context, next_resolve)
        {
            if (context.parentURL === entry.href && specifier === './render/index.js')
                return ({ url: 'data:text/javascript,export const createRenderer = () => globalThis.testPauseRender', shortCircuit: true });
            return (next_resolve(specifier, context));
        },
    });
    t.after(() =>
    {
        hooks.deregister();
        delete globalThis.document;
        delete globalThis.window;
        delete globalThis.requestAnimationFrame;
        delete globalThis.testPauseRender;
    });
    button.setAttribute = () => {};
    await import(entry.href);
    root.dispatchEvent(new Event('visibilitychange'));
    skip.dispatchEvent(new Event('click'));
    next_frame(10);
    assert.equal(paused, true);
    events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Enter' }));
    next_frame(30);
    assert.equal(paused, false);
    next_frame(50);
    assert.equal(skip.hidden, true);
});
