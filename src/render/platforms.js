import { PLAYFIELD_EDGE, zoneIdAtFloor } from '../theme.js';
import { platformPose, slabSlices, springPlacement } from '../world-sprites.js';
import { platformRange } from '../world/platforms.js';
import { drawPickup } from './items.js';
import { drawCoin } from './objects.js';
import { drawHudText } from './lettering.js';
import { drawFrame } from './sprites.js';

const platform_art = new WeakMap();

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

function slabImage(atlas, region_atlas, platform, pose, art)
{
  let image;
  let ctx;
  let density;
  let slices;
  let slice;
  let start;
  let end;

  if (art.slab === pose.slab)
    return (art.image);
  if (pose.slab.block.region)
    atlas = region_atlas;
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
  art.slab = pose.slab;
  art.image = image;
  return (image);
}

function drawSprings(ctx, atlas, pose, width, y)
{
  let coils;

  coils = springPlacement(pose, width);
  drawFrame(ctx, atlas, pose.spring, coils.left, y + coils.top, coils.w, coils.h);
  drawFrame(ctx, atlas, pose.spring, coils.right, y + coils.top, coils.w, coils.h);
}

export function drawPlatform(ctx, atlas, region_atlas, item_atlas, platform, camera_y, time, p, dip = 0)
{
  let art;
  let pose;
  let x;
  let y;
  let pivot;
  let coin;
  let pickup;

  art = platform_art.get(platform);
  if (!art || art.params !== p)
  {
    art = { params: p, zone: zoneIdAtFloor(platform.index, p), slab: null, image: null };
    platform_art.set(platform, art);
  }
  pose = platformPose(platform, time, art.zone);
  if (!pose)
    return;
  x = pose.landing_x;
  y = platform.y - camera_y;
  ctx.save();
  if (platform.type === 'moving')
    drawRail(ctx, platform, y, pose.slab.ink);
  y += dip;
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
  ctx.drawImage(slabImage(atlas, region_atlas, platform, pose, art), pose.x, y + pose.dip + pose.top,
    platform.width, pose.height);
  if (platform.milestone)
    drawHudText(ctx, String(platform.index), x + 10, y + 20, 17);
  ctx.restore();
  if (pose.state === 'gone')
    return;
  if (p.debug && pose.state !== 'falling')
  {
    ctx.fillStyle = PLAYFIELD_EDGE.light;
    ctx.fillRect(x, platform.y - camera_y - 0.5, platform.width, 1);
  }
  coin = platform.coin;
  if (pose.state !== 'falling' && coin)
    drawCoin(ctx, atlas, coin, x + coin.offset, camera_y - dip, time, platform.x + coin.offset, p);
  pickup = platform.pickup;
  if (pickup)
  {
    drawPickup(ctx, item_atlas, pickup, pose.x + pickup.offset, camera_y - dip, time, platform.x + pickup.offset);
    if (p.debug && pose.state !== 'falling')
    {
      ctx.lineWidth = 1;
      ctx.strokeStyle = PLAYFIELD_EDGE.light;
      ctx.strokeRect(x + pickup.offset - pickup.size / 2, pickup.y - camera_y - pickup.size / 2,
        pickup.size, pickup.size);
    }
  }
}
