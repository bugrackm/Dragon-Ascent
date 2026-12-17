import { drawFrame } from './sprites.js';

function stoneEgg(ctx, colors)
{
    let shade;
    let x;

    shade = ctx.createRadialGradient(-24, -39, 6, 0, 0, 88);
    shade.addColorStop(0, '#d6e4ee');
    shade.addColorStop(0.4, colors[1]);
    shade.addColorStop(1, colors[0]);
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(0, -82);
    ctx.bezierCurveTo(59, -82, 105, 82, 0, 82);
    ctx.bezierCurveTo(-105, 82, -59, -82, 0, -82);
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = colors[0];
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.46;
    ctx.beginPath();
    for (x = -72; x < 72; x += 24)
    {
        ctx.moveTo(x, 19);
        ctx.lineTo(x, 1);
        ctx.lineTo(x + 17, 1);
        ctx.lineTo(x + 17, 13);
        ctx.lineTo(x + 7, 13);
        ctx.lineTo(x + 7, 7);
        ctx.moveTo(x + 7, 19);
        ctx.lineTo(x + 24, 19);
    }
    ctx.stroke();
    ctx.save();
    ctx.translate(0, 2);
    ctx.strokeStyle = colors[2];
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
}

function cracks(ctx, time, color)
{
    let i;
    let j;
    let length;

    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.shadowBlur = 10;
    ctx.shadowColor = color;
    for (i = 0; i < 5; i++)
    {
        length = (time - 0.65 - i * 0.13) * 9;
        ctx.rotate(1.257);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (j = 1; j <= Math.min(8, length); j++)
            ctx.lineTo(j * 11, Math.sin(j * 2 + i) * 7);
        ctx.stroke();
    }
}

function burst(ctx, age, colors)
{
    let light;
    let angle;
    let r;
    let i;

    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - Math.abs(age) * 2);
    light = ctx.createRadialGradient(0, 0, 10, 0, 0, 143);
    light.addColorStop(0, '#fffde2');
    light.addColorStop(0.5, colors[2] + 'be');
    light.addColorStop(1, colors[2] + '00');
    ctx.fillStyle = light;
    ctx.fillRect(-144, -144, 288, 288);
    for (i = 0; i < 18; i++)
    {
        angle = i * 2.4;
        r = 37 + (age + 0.4) * (70 + i % 4 * 20);
        ctx.save();
        ctx.translate(Math.cos(angle) * r, Math.sin(angle) * r + age * age * 180);
        ctx.rotate(angle + age * 5);
        ctx.fillStyle = colors[i % 2];
        ctx.fillRect(-3, -4, 6, 9);
        ctx.restore();
    }
    ctx.restore();
}

export function drawHatch(ctx, species, atlas, time, paint_egg = stoneEgg)
{
    let frame;
    let w;

    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.save();
    ctx.scale(2, 2);
    ctx.translate(144, 120);
    if (time < 2)
    {
        ctx.save();
        ctx.translate(0, 82);
        ctx.rotate(Math.sin(time * 17) * (0.03 + time * 0.06));
        ctx.translate(0, -82);
        paint_egg(ctx, species.egg);
        cracks(ctx, time, '#ffdf8c');
        ctx.restore();
    }
    else
    {
        frame = species.stages[0].frames.stand;
        w = Math.min(208, 164 * frame.w / frame.h);
        drawFrame(ctx, atlas, frame, -w / 2, -w * frame.h / frame.w / 2, w, w * frame.h / frame.w);
    }
    if (time > 1.6 && time < 2.5)
        burst(ctx, time - 2, species.egg);
    ctx.restore();
}
