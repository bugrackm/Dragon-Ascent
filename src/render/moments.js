import { translate } from '../i18n.js';
import { KOR_FRAMES } from '../kor-frames.js';
import { ARRIVAL_TIME, ESCAPE_TIME } from '../moments.js';
import { clamp } from '../params.js';
import { hashString, nextRandom } from '../rng.js';
import { HUD, zoneId, zoneName, zonePalette } from '../theme.js';
import { drawHudText, hudFont } from './lettering.js';
import { drawFrame } from './sprites.js';

const TITLE = { size: 46, in: 0.32, out: 0.5, rise: 16, y: 0.27 };
const RULE = { time: 0.5, reach: 158, gap: 13, stud: 6 };
const WASH = { time: 0.7, alpha: 0.3 };
const EMBERS = { count: 9, time: 0.62, size: 34, spread: 210, lift: 260, fall: 1150 };
const EMBER = '#ffc04d';
const SHADE = { width: 250, height: 74, y: 12, alpha: 0.46 };

function easeOut(t)
{
    return (1 - (1 - t) ** 3);
}

function since(game, tick, alpha)
{
    return ((game.tick - tick + alpha) * game.params.rules.step);
}

function drawRule(ctx, reach)
{
    let side;
    let gold;

    ctx.lineCap = 'round';
    for (side of [-1, 1])
    {
        gold = ctx.createLinearGradient(side * RULE.gap, 0, side * (RULE.gap + RULE.reach), 0);
        gold.addColorStop(0, '#ffdb88');
        gold.addColorStop(1, '#d6a54a00');
        ctx.beginPath();
        ctx.moveTo(side * RULE.gap, 0);
        ctx.lineTo(side * (RULE.gap + reach), 0);
        ctx.strokeStyle = HUD.ink;
        ctx.lineWidth = 5;
        ctx.globalAlpha *= 0.55;
        ctx.stroke();
        ctx.globalAlpha /= 0.55;
        ctx.strokeStyle = gold;
        ctx.lineWidth = 2;
        ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, -RULE.stud);
    ctx.lineTo(RULE.stud, 0);
    ctx.lineTo(0, RULE.stud);
    ctx.lineTo(-RULE.stud, 0);
    ctx.closePath();
    ctx.lineWidth = 4;
    ctx.strokeStyle = HUD.ink;
    ctx.stroke();
    ctx.fillStyle = '#ffdb88';
    ctx.fill();
}

// Keeps the words readable when a bright step passes behind them.
function drawShade(ctx)
{
    let shade;

    shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    shade.addColorStop(0, HUD.ink);
    shade.addColorStop(0.45, HUD.ink + '98');
    shade.addColorStop(1, HUD.ink + '00');
    ctx.save();
    ctx.globalAlpha *= SHADE.alpha;
    ctx.translate(0, SHADE.y);
    ctx.scale(SHADE.width, SHADE.height);
    ctx.fillStyle = shade;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
}

// The new sky floods in from above for a moment, then the people's name settles over it.
export function drawArrival(ctx, game, alpha, lang, reduced)
{
    let arrival;
    let age;
    let enter;
    let opacity;
    let wash;
    let gold;
    let width;

    arrival = game.moments?.arrival;
    if (!arrival || game.state !== 'running')
        return;
    age = since(game, arrival.tick, alpha);
    if (age >= ARRIVAL_TIME)
        return;
    ({ width } = game.params.rules);
    ctx.save();
    if (!reduced && age < WASH.time)
    {
        wash = ctx.createLinearGradient(0, 0, 0, game.viewHeight * 0.8);
        wash.addColorStop(0, zonePalette(arrival.zone).glow);
        wash.addColorStop(1, zonePalette(arrival.zone).glow + '00');
        ctx.globalAlpha = WASH.alpha * Math.sin(Math.PI * Math.sqrt(age / WASH.time));
        ctx.fillStyle = wash;
        ctx.fillRect(0, 0, width, game.viewHeight * 0.8);
    }
    enter = easeOut(clamp(age / TITLE.in, 0, 1));
    opacity = Math.min(enter, clamp((ARRIVAL_TIME - age) / TITLE.out, 0, 1));
    ctx.globalAlpha = opacity;
    ctx.translate(width / 2, game.viewHeight * TITLE.y);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    if (!reduced)
        ctx.translate(0, TITLE.rise * (1 - enter));
    drawShade(ctx);
    gold = ctx.createLinearGradient(0, -TITLE.size * 0.8, 0, 4);
    gold.addColorStop(0, '#fff8dc');
    gold.addColorStop(1, '#f0b84a');
    ctx.font = hudFont(TITLE.size);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 6;
    ctx.strokeStyle = HUD.ink;
    ctx.strokeText(zoneName(arrival.zone, lang), 0, 0);
    ctx.fillStyle = gold;
    ctx.fillText(zoneName(arrival.zone, lang), 0, 0);
    drawHudText(ctx, translate(lang, 'moment.' + zoneId(arrival.zone)), 0, 50, 19);
    ctx.translate(0, 22);
    drawRule(ctx, RULE.reach * (reduced ? 1 : easeOut(clamp(age / RULE.time, 0, 1))));
    ctx.restore();
}

function drawEmbers(ctx, atlas, game, escape, age, camera_y)
{
    let roll;
    let i;
    let vx;
    let vy;
    let size;
    let frame;
    let fall;

    roll = nextRandom(hashString(game.seed) ^ escape.tick);
    for (i = 0; i < EMBERS.count; i++)
    {
        vx = (roll.value - 0.5) * 2 * EMBERS.spread;
        roll = nextRandom(roll.state);
        vy = -EMBERS.lift * roll.value;
        roll = nextRandom(roll.state);
        frame = KOR_FRAMES['tongue_' + i % 6];
        // Outlined pieces shrink away; they never turn see-through.
        size = EMBERS.size * (0.55 + 0.45 * roll.value) * (1 - (age / EMBERS.time) ** 2) / frame.w;
        roll = nextRandom(roll.state);
        fall = vy + EMBERS.fall * age;
        ctx.save();
        ctx.translate(escape.x + vx * age, escape.y - camera_y + vy * age + EMBERS.fall * age * age / 2);
        // The tip points back along the fall.
        ctx.rotate(Math.atan2(fall, vx) - Math.PI / 2);
        drawFrame(ctx, atlas, frame, -frame.w * size / 2, -frame.h * size / 2, frame.w * size, frame.h * size);
        ctx.restore();
    }
}

export function drawEscape(ctx, atlas, game, x, feet, camera_y, alpha, lang, reduced)
{
    let escape;
    let age;
    let scale;
    let edge;

    escape = game.moments?.escape;
    if (!escape || game.state !== 'running')
        return;
    age = since(game, escape.tick, alpha);
    if (age >= ESCAPE_TIME)
        return;
    if (!reduced && age < EMBERS.time)
        drawEmbers(ctx, atlas, game, escape, age, camera_y);
    scale = 1;
    if (!reduced)
        scale += 0.35 * (1 - easeOut(clamp(age / 0.18, 0, 1)));
    edge = 74;
    ctx.save();
    ctx.globalAlpha = clamp((ESCAPE_TIME - age) / 0.3, 0, 1);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.translate(clamp(x, edge, game.params.rules.width - edge), feet - game.params.rules.playerHeight - 44);
    ctx.scale(scale, scale);
    drawHudText(ctx, translate(lang, 'moment.escape'), 0, 0, 27, EMBER);
    ctx.restore();
}
