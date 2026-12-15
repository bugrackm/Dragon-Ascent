import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAura, createEmber, fireIntensity, stepAura, stepEmber } from '../src/fire-motion.js';
import { parseParams } from '../src/params.js';
import { createFireAura } from '../src/render/fire-aura.js';
import { createRisingFire, createSparkGlow } from '../src/render/fire.js';
import { createFireWarning } from '../src/render/objects.js';

function near(actual, expected)
{
    assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' differs from ' + expected);
}

function visible(pool)
{
    let count;
    let particle;

    count = 0;
    for (particle of pool)
    {
        if (particle.alpha > 0)
            count++;
    }
    return (count);
}

test('ten outward flame tips follow the burn extents at every evolution stage', () =>
{
    let stage;
    let rules;
    let aura;
    let flame;
    let dx;
    let dy;
    let length;
    let frames;

    aura = createAura();
    assert.equal(aura.flames.length, 10);
    for (stage = 0; stage < 4; stage++)
    {
        rules = parseParams('?evre=' + stage).rules;
        stepAura(aura, rules, 0.71, 1, 42);
        frames = new Set();
        for (flame of aura.flames)
        {
            dx = flame.x / (rules.playerWidth / 2 + rules.fireAura);
            dy = flame.y / (rules.playerHeight / 2 + rules.fireAura);
            near(Math.hypot(dx, dy), 1);
            length = Math.hypot(flame.x, flame.y);
            near(Math.sin(flame.rotation), flame.x / length);
            near(-Math.cos(flame.rotation), flame.y / length);
            frames.add(flame.frame);
        }
        assert.equal(frames.size, 6);
    }
});

test('aura flashes for 250 ms, cycles at 12 fps and fades to four rising puffs over 300 ms', () =>
{
    let rules;
    let aura;
    let angle;
    let size;
    let y;
    let i;

    rules = parseParams().rules;
    aura = createAura();
    stepAura(aura, rules, 0, 4, 5);
    assert.equal(aura.scale, 0);
    assert.equal(aura.flash, 1);
    stepAura(aura, rules, 0.125, 3.875, 5);
    near(aura.scale, 0.5);
    near(aura.flash, 0.5);
    stepAura(aura, rules, 0.25, 3.75, 5);
    assert.equal(aura.scale, 1);
    assert.equal(aura.flash, 0);
    angle = aura.flames[0].rotation;
    size = aura.flames[0].scale;
    for (i = 0; i < 7; i++)
    {
        stepAura(aura, rules, (6.5 + i) / 12, 2, 5);
        assert.equal(aura.flames[0].frame, i % 6);
    }
    assert.notEqual(aura.flames[0].rotation, angle);
    assert.notEqual(aura.flames[0].scale, size);
    assert.equal(visible(aura.smoke), 0);
    stepAura(aura, rules, 4, 0, 5);
    y = aura.smoke[0].y;
    assert.equal(aura.alpha, 1);
    stepAura(aura, rules, 4.15, -0.15, 5);
    near(aura.alpha, 0.5);
    near(aura.scale, 0.5);
    assert.equal(visible(aura.smoke), 4);
    assert.ok(aura.smoke[0].y < y);
    stepAura(aura, rules, 4.3, -0.3, 5);
    assert.equal(aura.scale, 0);
    assert.equal(aura.alpha, 0);
    assert.equal(visible(aura.smoke), 0);
});

test('aura samples reuse the pool and depend only on time, rules and seed', () =>
{
    let rules;
    let a;
    let b;
    let spark;

    rules = parseParams().rules;
    a = createAura();
    b = createAura();
    spark = a.sparks[0];
    stepAura(a, rules, 0.1, 3.9, 8);
    stepAura(a, rules, 2, 2, 8);
    stepAura(b, rules, 2, 2, 8);
    assert.equal(a.sparks[0], spark);
    assert.deepEqual(a, b);
    stepAura(b, rules, 2, 2, 9);
    assert.notDeepEqual(a.sparks, b.sparks);
});

test('seeded tongues rise and fall in 600 ms above two full rows', () =>
{
    let a;
    let b;
    let tongue;
    let x;

    a = createEmber(540);
    b = createEmber(540);
    assert.equal(a.front.length, 25);
    assert.equal(a.back.length, 26);
    tongue = a.tongues[0];
    stepEmber(a, 0, 0, false, 15);
    x = tongue.x;
    assert.equal(tongue.alpha, 0);
    stepEmber(a, 0.3, 0, false, 15);
    near(tongue.height, 44 * 1.8);
    assert.equal(tongue.x, x);
    stepEmber(a, 0.6, 0, false, 15);
    assert.equal(tongue.alpha, 0);
    assert.notEqual(tongue.x, x);
    stepEmber(a, 1.73, 0, false, 15);
    stepEmber(b, 1.73, 0, false, 15);
    assert.equal(tongue, a.tongues[0]);
    assert.deepEqual(a.tongues, b.tongues);
    assert.equal(visible(a.tongues), 2);
    assert.equal(visible(a.sparks), 12);
    stepEmber(b, 1.73, 0, false, 16);
    assert.notEqual(a.tongues[0].x, b.tongues[0].x);
});

test('pressure ramps both ways, freezes on pause and resets on retry', () =>
{
    let ember;
    let clock;

    assert.equal(fireIntensity(0, false), 0);
    near(fireIntensity(0.675, false), 0.5);
    assert.equal(fireIntensity(0.95, false), 1);
    assert.equal(fireIntensity(0, true), 1);
    ember = createEmber(540);
    stepEmber(ember, 0.15, 0, true, 1);
    near(ember.intensity, 0.5);
    stepEmber(ember, 0.41, 0, true, 1);
    assert.equal(ember.intensity, 1);
    assert.equal(visible(ember.tongues), 4);
    assert.equal(visible(ember.sparks), 24);
    clock = ember.clock;
    assert.ok(clock > 0.41);
    stepEmber(ember, 0.41, 0, false, 1);
    assert.equal(ember.clock, clock);
    assert.equal(ember.intensity, 1);
    stepEmber(ember, 0.635, 0, false, 1);
    near(ember.intensity, 0.5);
    stepEmber(ember, 0.96, 0.98, false, 1);
    assert.equal(ember.intensity, 1);
    stepEmber(ember, 0.01, 0, false, 1);
    assert.equal(ember.intensity, 0);
    near(ember.clock, 0.01);
});

function counter()
{
    let ctx;

    ctx = {
        calls: 0, gradients: 0, images: 0,
        save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
        beginPath() {}, moveTo() {}, bezierCurveTo() {},
        createLinearGradient()
        {
            this.gradients++;
            return ({ addColorStop() {} });
        },
        createRadialGradient()
        {
            return (this.createLinearGradient());
        },
        drawImage()
        {
            this.calls++;
            this.images++;
        },
        fillRect()
        {
            this.calls++;
        },
        stroke()
        {
            this.calls++;
        },
    };
    return (ctx);
}

test('the painters bound draw calls and reuse gradients through hurry, refresh and expiry', () =>
{
    let ctx;
    let glow;
    let draw_fire;
    let draw_aura;
    let warning;
    let game;
    let gradients;

    ctx = counter();
    glow = createSparkGlow(ctx);
    draw_fire = createRisingFire(ctx, {}, 540, glow);
    draw_aura = createFireAura(ctx, {}, glow);
    warning = createFireWarning(ctx, 540);
    gradients = ctx.gradients;
    draw_fire(960, 960, 0.37, 0, false, 7);
    assert.equal(ctx.images, 53);
    assert.equal(ctx.calls, 71);
    ctx.calls = 0;
    ctx.images = 0;
    draw_fire(960, 960, 0.82, 0, true, 7);
    assert.equal(ctx.images, 55);
    assert.equal(ctx.calls, 85);
    warning(1, 960, 0.82);
    assert.equal(ctx.calls, 86);

    game = { state: 'running', params: parseParams('?ates=1'), tick: 63, fireUntil: 121 };
    ctx.calls = 0;
    draw_aura(game, 270, 350, 0, 0, 7);
    assert.equal(ctx.calls, 17);
    ctx.calls = 0;
    game.fireUntil = 183;
    draw_aura(game, 270, 350, 0, 0, 7);
    assert.equal(ctx.calls, 17);
    ctx.calls = 0;
    game.tick = 201;
    draw_aura(game, 270, 350, 0, 0, 7);
    assert.equal(ctx.calls, 21);
    ctx.calls = 0;
    game.tick = 219;
    draw_aura(game, 270, 350, 0, 0, 7);
    assert.equal(ctx.calls, 0);
    assert.equal(ctx.gradients, gradients);
});

test('only the visible wrap copy is painted and smoke stays at the expiry position', () =>
{
    let ctx;
    let draw_aura;
    let game;

    ctx = counter();
    draw_aura = createFireAura(ctx, {}, createSparkGlow(ctx));
    game = { state: 'running', params: parseParams('?ates=1&duvar=0'), tick: 63, fireUntil: 121 };
    draw_aura(game, 270, 350, 0, 0, 8);
    assert.equal(ctx.calls, 17);
    ctx.calls = 0;
    draw_aura(game, 2, 350, 0, 0, 8);
    assert.equal(ctx.calls, 34);
    ctx.calls = 0;
    game.tick = 123;
    draw_aura(game, 2, 350, 0, 0, 8);
    assert.equal(ctx.calls, 42);
    ctx.calls = 0;
    game.tick = 140;
    draw_aura(game, 270, 350, 0, 0, 8);
    assert.equal(ctx.calls, 25);
});
