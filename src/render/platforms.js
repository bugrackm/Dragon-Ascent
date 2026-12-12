import { ATLAS, PLAYFIELD_EDGE } from '../theme.js';
import { platformPose, slabSlices, springPlacement } from '../world-sprites.js';
import { platformRange } from '../world/platforms.js';
import { drawCoin, drawPickup } from './objects.js';
import { drawFrame } from './sprites.js';

const slab_images = new WeakMap();
const MILESTONE_FONT = '700 17px ' + ATLAS.mono;

function drawRail(ctx, platform, y, ink)
{
  let range;

  range = platformRange(platform);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(range.left, y + 6);
  ctx.lineTo(range.right, y + 6);
  ctx.stroke();
  ctx.fillStyle = '#c59348';
  ctx.fillRect(range.left, y + 3, 3, 6);
  ctx.fillRect(range.right - 3, y + 3, 3, 6);
}

function slabImage(atlas, platform, pose)
{
  let image;
  let ctx;
  let density;
  let slices;
  let slice;
  let start;
  let end;

  image = slab_images.get(platform);
  if (image)
    return (image);
  // Join on integer atlas pixels once, before the whole slab is scaled, faded or tilted.
  image = document.createElement('canvas');
  image.height = pose.slab.block.h;
  image.width = Math.round(platform.width * image.height / pose.height);
  ctx = image.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  density = image.width / platform.width;
  slices = slabSlices(pose.slab, 0, platform.width, pose.height);
  for (slice of slices)
  {
    start = Math.round(slice.start * density);
    end = Math.round(slice.end * density);
    drawFrame(ctx, atlas, slice.frame, start, 0, end - start, image.height);
  }
  slab_images.set(platform, image);
  return (image);
}

function drawSprings(ctx, atlas, pose, width, y)
{
  let coils;

  coils = springPlacement(pose, width);
  drawFrame(ctx, atlas, pose.spring, coils.left, y + coils.top, coils.w, coils.h);
  drawFrame(ctx, atlas, pose.spring, coils.right, y + coils.top, coils.w, coils.h);
}

function drawNumber(ctx, platform, x, y)
{
  let label;

  label = String(platform.index);
  ctx.font = MILESTONE_FONT;
  ctx.lineWidth = 3;
  ctx.strokeStyle = PLAYFIELD_EDGE.dark;
  ctx.fillStyle = PLAYFIELD_EDGE.light;
  ctx.strokeText(label, x + 10, y + 20);
  ctx.fillText(label, x + 10, y + 20);
}

export function drawPlatform(ctx, atlas, platform, camera_y, time, ink, p)
{
  let pose;
  let x;
  let y;
  let pivot;
  let coin;

  pose = platformPose(platform, time);
  if (!pose)
    return;
  x = pose.landing_x;
  y = platform.y - camera_y;
  ctx.save();
  if (platform.type === 'moving')
    drawRail(ctx, platform, y, pose.slab.ink);
  ctx.globalAlpha = pose.alpha;
  if (pose.tilt)
  {
    pivot = x + platform.width / 2;
    ctx.translate(pivot, y + pose.dip);
    ctx.rotate(pose.tilt);
    ctx.translate(-pivot, -y - pose.dip);
  }
  if (pose.spring)
    drawSprings(ctx, atlas, pose, platform.width, y + pose.dip);
  ctx.drawImage(slabImage(atlas, platform, pose), pose.x, y + pose.dip + pose.top, platform.width, pose.height);
  if (platform.milestone)
    drawNumber(ctx, platform, x, y);
  ctx.restore();
  if (pose.state === 'gone')
    return;
  if (p.debug && pose.state !== 'falling')
  {
    ctx.fillStyle = PLAYFIELD_EDGE.light;
    ctx.fillRect(x, y - 0.5, platform.width, 1);
  }
  coin = platform.coin;
  if (pose.state !== 'falling' && coin)
    drawCoin(ctx, atlas, coin, x + coin.offset, camera_y, time, platform.x + coin.offset, p);
  if (platform.pickup)
    drawPickup(ctx, platform.pickup, pose.x, camera_y, ink);
}
