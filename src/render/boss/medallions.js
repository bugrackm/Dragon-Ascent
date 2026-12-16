import { HUD } from '../../theme.js';

// Coordinates are relative to the centre of the painted socket.
const GLYPHS = {
    fist: 'M-19 -10 Q-19 -16 -12 -15 L-12 -6 L-10 -6 L-10 -17 Q-6 -21 -2 -18 L-2 -6 H0 V-18 '
        + 'Q5 -20 8 -16 V-6 H10 V-14 Q18 -16 18 -9 V2 L11 13 V19 H-10 V13 L-19 3 Z '
        + 'M-13 -2 H6 L1 3 H-6 L-4 9 Z',
    rock: 'M-20 2 L-11 -14 L5 -18 L16 -8 L21 6 L10 16 L-12 16 Z '
        + 'M-16 2 L-6 -3 L3 -15 L-9 -11 Z M-3 -2 L10 11 L6 2 L14 -6 L5 -13 Z',
    ember: 'M-5 -22 Q21 -6 9 1 Q17 0 17 -7 Q24 15 4 20 Q11 10 0 3 Q-9 13 -4 20 '
        + 'Q-23 15 -15 -9 L-10 -2 Q-2 -9 -5 -22 Z',
    lightning: 'M-1 -21 L15 -21 L4 -5 L17 -5 L-9 23 L-3 4 H-16 Z',
    spiral: 'M-17 3 L-4 -17 L15 -21 L18 -3 L-10 21 Z M-11 3 L-9 15 L-3 0 L10 -16 L-2 -13 Z '
        + 'M1 0 L-5 12 L14 -4 L13 -15 Z',
    gear: 'M-5 -21 H5 L6 -15 L10 -13 L15 -17 L21 -9 L16 -5 V4 L21 8 L15 16 L10 13 '
        + 'L6 15 L5 21 H-5 L-6 15 L-10 13 L-15 16 L-21 8 L-16 4 V-5 L-21 -9 L-15 -17 '
        + 'L-10 -13 L-6 -15 Z M-8 0 A8 8 0 1 0 8 0 A8 8 0 1 0 -8 0 Z',
};

const LINES = {
    wind: 'M-18 -7 H2 C14 -7 11 -23 1 -16 M-21 1 H13 C23 1 22 -12 16 -11 '
        + 'M-11 9 H4 C15 9 10 23 1 17',
    chain: 'M-9 0 L-16 7 C-24 17 -12 24 -5 17 L2 10 M9 0 L16 -7 C24 -17 12 -24 5 -17 L-2 -10 M-7 7 L7 -7',
    bolt: 'M-14 -18 H14 M-11 -11 L11 -6 L-11 0 L11 6 L-11 11 M-14 18 H14',
};

function paintGlyph(ctx, kind)
{
    let path;
    let gold;

    gold = ctx.createLinearGradient(0, -18, 0, 19);
    gold.addColorStop(0, '#fffde3');
    gold.addColorStop(0.55, '#ffe489');
    gold.addColorStop(1, '#ff9633');
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#281521';
    path = new Path2D(GLYPHS[kind] ?? LINES[kind]);
    if (LINES[kind])
    {
        ctx.lineWidth = 10;
        ctx.stroke(path);
        ctx.strokeStyle = gold;
        ctx.lineWidth = 5.5;
        ctx.stroke(path);
    }
    else
    {
        ctx.lineWidth = 4;
        ctx.stroke(path);
        ctx.fillStyle = gold;
        ctx.fill(path, 'evenodd');
    }
}

export function createMedallions(socket)
{
    let badges;
    let kind;
    let canvas;
    let ctx;

    badges = {};
    for (kind of Object.keys({ ...GLYPHS, ...LINES }))
    {
        canvas = document.createElement('canvas');
        canvas.width = 96;
        canvas.height = 96;
        ctx = canvas.getContext('2d');
        ctx.translate(48, 48);
        if (socket)
            ctx.drawImage(socket, -48, -48, 96, 96);
        else
        {
            ctx.fillStyle = HUD.ink;
            ctx.strokeStyle = HUD.brass;
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.arc(0, 0, 42, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
        }
        ctx.scale(1.22, 1.22);
        paintGlyph(ctx, kind);
        badges[kind] = canvas;
    }
    return (badges);
}
