import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame } from '../src/game.js';
import { parseParams } from '../src/params.js';
import { drawFlyingCoins, drawItemEffects } from '../src/render/objects.js';

function fakeCanvas()
{
    let images;
    let lines;
    let ctx;

    images = [];
    lines = [];
    ctx = {
        drawImage(image, ...args)
        {
            images.push({ image, args, alpha: this.globalAlpha });
        },
        save() {},
        restore() {},
        translate() {},
        scale() {},
        beginPath() {},
        stroke() {},
        arc()
        {
            assert.fail('The lodestone drew a circle path');
        },
        moveTo() {},
        lineTo(x, y)
        {
            lines.push({ x, y });
        },
    };
    return ({ ctx, images, lines });
}

test('lodestone draws a pulsing glow and trails only during its active ticks', () =>
{
    let game;
    let ctx;
    let images;
    let lines;
    let glow;
    let atlas;
    let before;

    game = createGame('magnet-render', parseParams());
    game.state = 'running';
    game.tick = 120;
    game.effects.magnetUntil = 180;
    game.flyingCoins = [{ x: 330, y: 500, size: game.params.rules.coinSize }];
    ({ ctx, images, lines } = fakeCanvas());
    glow = {};
    atlas = {};
    drawItemEffects(ctx, game, 270, 515, 0, 0, glow);
    assert.equal(images.length, 1);
    assert.equal(images[0].image, glow);
    before = images[0].alpha;
    drawItemEffects(ctx, game, 270, 515, 0, 0.5, glow);
    assert.notEqual(images[1].alpha, before);
    drawFlyingCoins(ctx, atlas, game, 270, 515, 0, 1);
    assert.equal(lines.length, 2);
    assert.ok(lines[1].x > 330 && lines[1].x <= 353);

    images.length = 0;
    lines.length = 0;
    game.tick = game.effects.magnetUntil;
    drawItemEffects(ctx, game, 270, 515, 0, 0, glow);
    assert.equal(images.length, 0);
    drawFlyingCoins(ctx, atlas, game, 270, 515, 0, 1);
    assert.equal(lines.length, 0);
    assert.equal(images[0].image, atlas);
});

test('a pulled scale trails away from the dragon across the wrap seam', () =>
{
    let game;
    let ctx;
    let lines;
    let width;

    game = createGame('magnet-wrap', parseParams('?duvar=0'));
    game.state = 'running';
    game.effects.magnetUntil = 60;
    width = game.params.rules.width;
    game.flyingCoins = [{ x: width - 12, y: 500, size: game.params.rules.coinSize }];
    ({ ctx, lines } = fakeCanvas());
    drawFlyingCoins(ctx, {}, game, 10, 515, 0, 1);
    assert.equal(lines.length, 4);
    assert.ok(lines[1].x < -12);
    assert.ok(lines[3].x < width - 12);
    assert.equal(lines[3].x - lines[1].x, width);
});
