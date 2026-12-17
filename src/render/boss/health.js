import { BOSS_BAR } from '../../boss-hud-frames.js';
import { translate } from '../../i18n.js';
import { clamp } from '../../params.js';
import { HUD } from '../../theme.js';
import { drawFrame } from '../sprites.js';

const CHIP_HOLD = 0.1;
const CHIP_DRAIN = 0.28;

export function createGauge()
{
    let last_tick;
    let end_time;
    let anchor;
    let chip;
    let previous;

    last_tick = -1;
    end_time = 0;

    return (function sample(game, motion, dt = 0)
    {
        let boss;
        let fill;
        let age;
        let drain;
        let flash;

        boss = game.boss;
        fill = clamp(boss.hp / boss.maxHp, 0, 1);
        if (game.state === 'running' || last_tick !== game.tick)
            end_time = 0;
        if (game.state !== 'running')
            end_time += dt;
        age = (game.tick - boss.hitTick) * game.params.rules.step + end_time;
        if (last_tick < 0 || game.tick < last_tick || fill > previous || !motion)
            anchor = fill;
        else if (fill < previous)
            anchor = chip;
        previous = fill;
        last_tick = game.tick;
        drain = clamp((age - CHIP_HOLD) / CHIP_DRAIN, 0, 1);
        chip = fill + (anchor - fill) * (1 - drain);
        flash = 0;
        if (motion)
            flash = 0.42 * clamp(1 - age / 0.09, 0, 1);
        return ({ fill, chip, flash, notch: 0.5, rage: boss.phase === 2 });
    });
}

function drawNotch(ctx, x, height, rage)
{
    ctx.beginPath();
    ctx.moveTo(x - 12, 0);
    ctx.lineTo(x + 12, 0);
    ctx.lineTo(x, 19);
    ctx.closePath();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#351420';
    ctx.stroke();
    ctx.fillStyle = rage ? '#ff6633' : '#ffe399';
    ctx.fill();
    ctx.fillRect(x - 2, 18, 4, height - 18);
}

function drawBar(ctx, frame, gradient, state)
{
    let bar;
    let channel;

    bar = BOSS_BAR.bar;
    channel = BOSS_BAR.channel;
    ctx.clearRect(0, 0, bar.w, bar.h);
    ctx.save();
    ctx.translate(channel.x, channel.y);
    if (!frame)
    {
        ctx.fillStyle = HUD.brass;
        ctx.fillRect(-5, -5, channel.w + 10, channel.h + 10);
    }
    // The painted bevel covers the bleed around the curved ends of the channel.
    ctx.fillStyle = '#200f1b';
    ctx.fillRect(-3, -2, channel.w + 6, channel.h + 4);
    if (state.chip > state.fill)
    {
        ctx.fillStyle = '#ffcc74';
        ctx.fillRect(0, 0, channel.w * state.chip, channel.h);
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, channel.w * state.fill, channel.h);
    if (state.flash)
    {
        ctx.globalAlpha = state.flash;
        ctx.fillStyle = '#fff4d3';
        ctx.fillRect(0, 0, channel.w * state.chip, channel.h);
        ctx.globalAlpha = 1;
    }
    drawNotch(ctx, channel.w * state.notch, channel.h, state.rage);
    ctx.restore();
    if (frame)
        drawFrame(ctx, frame, bar, 0, 0, bar.w, bar.h);
}

export function createHealthPainter(frame)
{
    let canvas;
    let ctx;
    let gradient;
    let label;
    let hp;
    let sample;
    let last;

    canvas = document.querySelector('#boss-gauge');
    canvas.width = BOSS_BAR.bar.w;
    canvas.height = BOSS_BAR.bar.h;
    ctx = canvas.getContext('2d');
    gradient = ctx.createLinearGradient(0, 0, 0, BOSS_BAR.channel.h);
    gradient.addColorStop(0, '#ffcc9b');
    gradient.addColorStop(0.12, '#ff6750');
    gradient.addColorStop(0.4, '#e7192d');
    gradient.addColorStop(0.92, '#840921');
    gradient.addColorStop(1, '#b92136');
    label = document.querySelector('#boss-health label');
    hp = document.querySelector('#boss-hp');
    sample = createGauge();

    return (function paint(game, lang, motion, dt)
    {
        let name;
        let state;

        name = translate(lang, 'boss.' + game.id);
        if (label.textContent !== name)
            label.textContent = name;
        if (hp.max !== game.boss.maxHp)
            hp.max = game.boss.maxHp;
        if (hp.value !== game.boss.hp)
            hp.value = game.boss.hp;
        state = sample(game, motion, dt);
        if (last && last.fill === state.fill && last.chip === state.chip
            && last.flash === state.flash && last.rage === state.rage)
            return;
        drawBar(ctx, frame, gradient, state);
        last = state;
    });
}
