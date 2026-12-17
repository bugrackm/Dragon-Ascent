import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { BOSS_BAR, DASH_FRAMES } from '../src/boss-hud-frames.js';
import { createFight, DASH_COOLDOWN, stepFight } from '../src/boss/fight.js';
import { WARDENS } from '../src/boss/wardens.js';
import { DEFAULTS, parseParams } from '../src/params.js';
import { createDashPainter, dashState } from '../src/render/boss/dash.js';
import { createGauge } from '../src/render/boss/health.js';

function hit(game)
{
    game.shots.push({ x: game.boss.x, y: game.boss.y });
    return (stepFight(game));
}

test('the notch matches the phase transition for every Warden, including fractional damage', () =>
{
    let warden;
    let game;
    let gauge;
    let before;
    let after;

    for (warden of WARDENS)
    {
        game = createFight('bar', parseParams('?evre=3'), 1170, warden.id);
        gauge = createGauge();
        assert.deepEqual(gauge(game, true), { fill: 1, chip: 1, flash: 0, notch: 0.5, rage: false });
        game.boss.hp = warden.hp / 2 + 1.5;
        game.tick = 60;
        before = gauge(game, true);
        assert.equal(before.fill, game.boss.hp / warden.hp);
        assert.ok(before.fill > before.notch);
        game = hit(game);
        after = gauge(game, true);
        assert.equal(after.fill, before.notch);
        assert.equal(after.notch, before.notch);
        assert.equal(after.rage, true);
        assert.equal(after.chip, before.fill);
        assert.ok(after.flash > 0);
    }
});

test('chip holds after a hit, drains, and starts from the remaining chip on another hit', () =>
{
    let game;
    let gauge;
    let state;
    let next;

    game = createFight('chip', DEFAULTS);
    gauge = createGauge();
    gauge(game, true);
    game = hit(game);
    gauge(game, true);
    game.tick += 12;
    state = gauge(game, true);
    assert.equal(state.flash, 0);
    assert.equal(state.chip, 1);
    game.tick += 14;
    state = gauge(game, true);
    assert.ok(state.chip < 1 && state.chip > state.fill);
    game = hit(game);
    next = gauge(game, true);
    assert.equal(next.chip, state.chip);
    assert.ok(next.fill < state.fill);
    game.tick += 46;
    next = gauge(game, true);
    assert.equal(next.chip, next.fill);
});

test('the final chip drains on a frozen victory tick and a retry resets the gauge', () =>
{
    let game;
    let gauge;
    let state;

    game = createFight('victory', DEFAULTS);
    gauge = createGauge();
    game.boss.hp = 1;
    gauge(game, true);
    game = hit(game);
    assert.equal(game.state, 'victory');
    state = gauge(game, true);
    assert.equal(state.fill, 0);
    assert.ok(state.chip > 0);
    state = gauge(game, true, 0.4);
    assert.equal(state.flash, 0);
    assert.equal(state.chip, 0);
    game = createFight('retry', DEFAULTS);
    assert.equal(gauge(game, true).chip, 1);
    state = gauge(hit(game), false);
    assert.equal(state.flash, 0);
    assert.equal(state.chip, state.fill);
});

test('the emblem squashes on use, sweeps until the exact ready tick and pops only after recharge', () =>
{
    let game;
    let state;

    game = createFight('dash', DEFAULTS);
    state = dashState(game, true);
    assert.ok(state.ready && state.glow > 0);
    assert.equal(state.scale, 1);
    game = stepFight(game, { dash: true });
    state = dashState(game, true);
    assert.ok(!state.ready && state.scale < 1);
    assert.equal(state.progress, 0);
    assert.equal(state.glow, 0);
    assert.equal(dashState(game, false).scale, 1);
    game.tick += DASH_COOLDOWN / 2;
    assert.equal(dashState(game, true).progress, 0.5);
    game.tick = game.player.dashReady - 1;
    assert.equal(dashState(game, true).ready, false);
    game = stepFight(game);
    state = dashState(game, true);
    assert.equal(state.ready, true);
    assert.equal(state.progress, 1);
    game.tick += 10;
    assert.ok(dashState(game, true).scale > 1);
    assert.notEqual(dashState(game, true).glow, state.glow);
    assert.equal(dashState(game, false).scale, 1);
    game.tick += 20;
    assert.equal(dashState(game, true).scale, 1);
});

test('the cooldown frame stays beneath a clockwise reveal at the original dash centre', () =>
{
    let game;
    let draw;
    let calls;
    let ctx;

    calls = [];
    ctx = {
        createRadialGradient()
        {
            return ({ addColorStop() {} });
        },
        save() {}, scale() {}, restore() {}, fillRect() {}, beginPath() {}, moveTo() {}, closePath() {},
        translate(x, y)
        {
            calls.push([x, y]);
        },
        arc(x, y, radius, start, end)
        {
            calls.push([start, end]);
        },
        clip()
        {
            calls.push('clip');
        },
        drawImage(image, x, y, w, h)
        {
            calls.push({ x, y, w, h });
        },
    };
    game = stepFight(createFight('sweep', DEFAULTS, 1170), { dash: true });
    draw = createDashPainter(ctx, 'dash');
    draw(game, false);
    assert.deepEqual(calls, [[491, 1117], DASH_FRAMES.cooldown]);
    calls.length = 0;
    game.tick += DASH_COOLDOWN / 4;
    draw(game, false);
    assert.deepEqual(calls, [[491, 1117], DASH_FRAMES.cooldown, [-Math.PI / 2, 0], 'clip', DASH_FRAMES.ready]);
    calls.length = 0;
    game.tick = game.player.dashReady;
    draw(game, false);
    assert.deepEqual(calls, [[491, 1117], DASH_FRAMES.ready]);
});

test('the painted bar, its channel and both dash frames fit their images', async () =>
{
    let file;
    let frames;
    let png;
    let frame;
    let channel;

    for ([file, frames] of [['boss-bar', [BOSS_BAR.bar]], ['dash', [DASH_FRAMES.ready, DASH_FRAMES.cooldown]]])
    {
        png = await readFile(new URL('../assets/hud/' + file + '.png', import.meta.url));
        assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
        for (frame of frames)
        {
            assert.ok(frame.x >= 0 && frame.y >= 0 && frame.w > 0 && frame.h > 0);
            assert.ok(frame.x + frame.w <= png.readUInt32BE(16));
            assert.ok(frame.y + frame.h <= png.readUInt32BE(20));
        }
    }
    channel = BOSS_BAR.channel;
    assert.ok(channel.x > 0 && channel.y > 0 && channel.w > 0 && channel.h > 0);
    assert.ok(channel.x + channel.w < BOSS_BAR.bar.w);
    assert.ok(channel.y + channel.h < BOSS_BAR.bar.h);
    assert.ok(DASH_FRAMES.ready.x + DASH_FRAMES.ready.w <= DASH_FRAMES.cooldown.x);
});
