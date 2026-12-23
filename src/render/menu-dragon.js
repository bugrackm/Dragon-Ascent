import { FLAP_FRAMES, FLAP_FRAME_TIME } from '../dragon.js';
import { texture } from './sky-textures.js';

const TAU = 2 * Math.PI;
const LAP = 17;
// Sprite length on the near side, as a part of the painting's width.
const SIZE = 0.085;
const DETAIL = 144;

// Everything is measured on the painting itself, so the flight stays glued to its tower.
const SCENES = {
    light: {
        x: 0.555, y: 0.345, radius: 0.2, depth: 0.04, tilt: 0.03, near: '#ffcf9f', far: '#f0a58c',
        tower: [0.40, 0.52, 0.415, 0.37, 0.50, 0.33, 0.505, 0.285, 0.545, 0.235, 0.61, 0.245, 0.625, 0.295,
            0.665, 0.31, 0.70, 0.35, 0.75, 0.40, 0.78, 0.52],
    },
    dark: {
        x: 0.70, y: 0.335, radius: 0.165, depth: 0.04, tilt: 0.03, near: '#6f7fe0', far: '#4552b0',
        tower: [0.40, 0.52, 0.52, 0.40, 0.58, 0.36, 0.66, 0.345, 0.675, 0.28, 0.68, 0.215, 0.74, 0.205,
            0.755, 0.245, 0.83, 0.255, 0.845, 0.33, 0.87, 0.40, 0.90, 0.52],
    },
};

export function menuFlight(theme, time)
{
    let scene;
    let turn;
    let near;
    let side;

    scene = SCENES[theme];
    turn = time * TAU / LAP;
    side = Math.sin(turn);
    // 1 right in front of the tower, -1 behind it.
    near = Math.cos(turn);
    return ({
        x: scene.x + scene.radius * side,
        y: scene.y + scene.depth * near + scene.tilt * side + 0.006 * Math.sin(time * 1.9),
        near, facing: near >= 0 ? 1 : -1,
        // Turning away at both ends of the lap narrows the body instead of flipping it at once.
        turn: Math.max(0.3, Math.min(1, Math.abs(near) * 2.6)),
        scale: SIZE * (0.8 + 0.2 * near), bank: 0.16 * side * (near >= 0 ? 1 : -1),
    });
}

// Wings beat while it climbs and rest while it sinks towards the near left.
export function menuWing(time)
{
    let beat;

    beat = time % 5.2;
    if (beat > 3.1)
        return ('glide');
    return (FLAP_FRAMES[Math.floor(beat / (FLAP_FRAME_TIME * 1.25)) % FLAP_FRAMES.length]);
}

function tinted(atlas, frame, colour, amount, scale)
{
    let ctx;

    ctx = texture(Math.ceil(frame.w * scale), Math.ceil(frame.h * scale));
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(atlas, frame.x, frame.y, frame.w, frame.h, 0, 0, ctx.canvas.width, ctx.canvas.height);
    // Distance: the air of the painting settles on the sprite.
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = amount;
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    return (ctx.canvas);
}

export function createMenuDragon(ctx, theme, skin, atlas)
{
    let scene;
    let near;
    let far;
    let reference;
    let scale;
    let name;

    scene = SCENES[theme];
    near = {};
    far = {};
    reference = skin.frames[FLAP_FRAMES[1]];
    scale = DETAIL / reference.w;
    for (name of [...FLAP_FRAMES, 'glide'])
    {
        near[name] = tinted(atlas, skin.frames[name], scene.near, 0.2, scale);
        far[name] = tinted(atlas, skin.frames[name], scene.far, 0.46, scale);
    }

    function hideBehindTower(view)
    {
        let i;

        ctx.beginPath();
        ctx.rect(view.left, view.top, view.w, view.h);
        for (i = 0; i < scene.tower.length; i += 2)
        {
            if (i)
                ctx.lineTo(view.left + scene.tower[i] * view.w, view.top + scene.tower[i + 1] * view.h);
            else
                ctx.moveTo(view.left + scene.tower[0] * view.w, view.top + scene.tower[1] * view.h);
        }
        ctx.closePath();
        ctx.clip('evenodd');
    }

    return (function drawMenuDragon(view, time)
    {
        let flight;
        let wing;
        let image;
        let frame;
        let unit;

        flight = menuFlight(theme, time);
        wing = menuWing(time);
        image = flight.near >= 0 ? near[wing] : far[wing];
        frame = skin.frames[wing];
        unit = flight.scale * view.w / DETAIL;
        ctx.save();
        if (flight.near < 0)
            hideBehindTower(view);
        ctx.translate(view.left + flight.x * view.w, view.top + flight.y * view.h);
        ctx.scale(flight.facing * flight.turn, 1);
        ctx.rotate(flight.bank);
        // The body, not the changing wing outline, is what stays on the path.
        ctx.drawImage(image, -frame.anchor_x * scale * unit, -frame.foot_y * scale * unit * 0.72,
            image.width * unit, image.height * unit);
        ctx.restore();
    });
}
