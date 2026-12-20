import { loadCycle } from './club-penguin-frames.mjs';
import { STAGE_WIDTH, STAGE_HEIGHT, clampToFloor, facingForVector, followWithGap, walkToward } from './club-penguin-motion.mjs?v=20261104-follow';

// Recreates the original click-to-waddle interaction without accounts or a server.
// The avatar frames are composed exclusively from archived original Flash sprites.
const viewport = document.querySelector('.cp-game-viewport');
const avatar = document.getElementById('cp-avatar');
const sprite = document.getElementById('cp-avatar-sprite');
const puffle = document.getElementById('cp-puffle');
const puffleSprite = document.getElementById('cp-puffle-sprite');

if (viewport && avatar && sprite && puffle && puffleSprite) {
  const keys = new Set();
  const movementKeys = new Set(['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd']);
  const keyVector = {
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  };
  const imageBase = '/assets/clubpenguin/avatar/';
  const puffleRest = '/assets/club-penguin/blue-puffle-rest.webp';
  const puffleWalk = '/assets/club-penguin/blue-puffle-walk.webp';
  const speed = 155; // Original-stage pixels per second; independent of window size.
  let position = { x: 310, y: 393 };
  let pufflePosition = { x: 425, y: 417 };
  let destination = null;
  let direction = 1;
  let flip = false;
  let spriteKey = '';
  let started = 0;
  const cycles = new Map();
  let current = sprite;
  let puffleMoving = false;
  let previousTime = 0;
  let pace = 0; // 0..1, eases toward 1 while walking so starts and stops aren't abrupt

  // Load the five genuine idle poses and walking cycles for instant direction changes.
  for (let index = 1; index <= 5; index++) {
    for (const action of ['idle', 'walk']) {
      const key = `${action}-${index}`;
      loadCycle(`${imageBase}${key}.webp`, index)
        .then(cycle => cycles.set(key, cycle))
        .catch(() => {}); // Keep native WebP playback when decoding is unavailable.
    }
  }
  const puffleWalkPreload = new Image();
  puffleWalkPreload.src = puffleWalk;

  // Move on the compositor (transform) instead of left/top, so the waddle glides
  // at the display's frame rate rather than stepping through layout.
  let stageW = viewport.clientWidth || STAGE_WIDTH;
  let stageH = viewport.clientHeight || STAGE_HEIGHT;
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => { stageW = viewport.clientWidth || stageW; stageH = viewport.clientHeight || stageH; }).observe(viewport);
  }
  function place(node, x, y, scaleVar, scale) {
    node.style.left = '0';
    node.style.top = '0';
    node.style.setProperty(scaleVar, scale.toFixed(4));
    node.style.transform = `translate3d(${(x / STAGE_WIDTH * stageW).toFixed(2)}px, ${(y / STAGE_HEIGHT * stageH).toFixed(2)}px, 0) translate(-50%, -100%) scale(var(${scaleVar}))`;
  }

  function draw(walking) {
    place(avatar, position.x, position.y, '--penguin-scale', 0.72 + (position.y - 260) / 185 * 0.34);
    avatar.style.zIndex = position.y < pufflePosition.y ? '3' : '5';
    avatar.classList.toggle('is-facing-right', flip);
    const key = `${walking ? 'walk' : 'idle'}-${direction}`;
    const now = performance.now();
    if (walking && !spriteKey.startsWith('walk')) started = now;
    const cycle = cycles.get(key);
    if (!cycle && key !== spriteKey) sprite.src = `${imageBase}${key}.webp`;
    const frame = cycle ? cycle(now - started) : sprite;
    if (current !== frame) {
      current.replaceWith(frame);
      current = frame;
    }
    spriteKey = key;
  }

  function drawPuffle(dt) {
    // Puffles trail their owner instead of looping a frantic walk animation
    // while standing in exactly the same spot. Keep a little space between them.
    const followDistance = 78;
    const next = followWithGap(pufflePosition, position, 175 * dt, followDistance);
    const moving = next.moved;
    pufflePosition = { x: next.x, y: next.y };
    place(puffle, pufflePosition.x, pufflePosition.y, '--puffle-scale', 0.88 + (pufflePosition.y - 260) / 185 * 0.18);
    puffle.style.zIndex = position.y < pufflePosition.y ? '5' : '3';
    if (moving !== puffleMoving) {
      puffleMoving = moving;
      puffle.classList.toggle('is-walking', moving);
      puffleSprite.src = moving ? puffleWalk : puffleRest;
    }
  }

  viewport.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const rect = viewport.getBoundingClientRect();
    destination = clampToFloor(
      (event.clientX - rect.left) / rect.width * STAGE_WIDTH,
      (event.clientY - rect.top) / rect.height * STAGE_HEIGHT
    );
    event.preventDefault();
    // The isolated room SWF has no backend for doors or other room navigation.
    event.stopPropagation();
  }, true);

  // Ruffle's menu otherwise appears after a long press on mobile browsers.
  viewport.addEventListener('contextmenu', event => {
    event.preventDefault();
    event.stopPropagation();
  }, true);

  window.addEventListener('keydown', event => {
    const key = event.key.toLowerCase();
    if (event.metaKey || event.ctrlKey || event.altKey || !movementKeys.has(key)) return;
    event.preventDefault();
    // A quick tap still waddles a visible step; holding the key continues
    // smoothly in requestAnimationFrame rather than relying on OS key repeat.
    if (!keys.has(key)) {
      const [stepX, stepY] = keyVector[key];
      position = clampToFloor(position.x + stepX * 12, position.y + stepY * 12);
      ({ direction, flip } = facingForVector(stepX, stepY));
      draw(true);
    }
    keys.add(key);
    destination = null;
  }, true);
  window.addEventListener('keyup', event => {
    const key = event.key.toLowerCase();
    if (!movementKeys.has(key)) return;
    event.preventDefault();
    keys.delete(key);
  }, true);
  window.addEventListener('blur', () => keys.clear());

  function animate(now) {
    const dt = previousTime ? Math.min((now - previousTime) / 1000, 0.05) : 0;
    previousTime = now;
    const dx = Number(keys.has('arrowright') || keys.has('d')) - Number(keys.has('arrowleft') || keys.has('a'));
    const dy = Number(keys.has('arrowdown') || keys.has('s')) - Number(keys.has('arrowup') || keys.has('w'));
    let walking = false;

    const wantsToMove = Boolean(dx || dy || destination);
    pace += ((wantsToMove ? 1 : 0) - pace) * Math.min(1, dt * 9);
    const stride = speed * dt * (0.35 + 0.65 * pace);
    if (dx || dy) {
      const norm = Math.hypot(dx, dy);
      const next = clampToFloor(position.x + dx / norm * stride,
        position.y + dy / norm * stride);
      walking = Math.hypot(next.x - position.x, next.y - position.y) > 0.01;
      position = next;
      ({ direction, flip } = facingForVector(dx, dy));
    } else if (destination) {
      const vector = { x: destination.x - position.x, y: destination.y - position.y };
      ({ direction, flip } = facingForVector(vector.x, vector.y));
      const remaining = Math.hypot(vector.x, vector.y);
      // Slow down over the last few steps rather than stopping dead.
      const arriving = Math.min(1, 0.45 + remaining / 60);
      const next = walkToward(position, destination, stride * arriving);
      walking = !next.arrived;
      position = { x: next.x, y: next.y };
      if (next.arrived) destination = null;
    }
    draw(walking);
    drawPuffle(dt);
    requestAnimationFrame(animate);
  }

  draw(false);
  drawPuffle(0);
  requestAnimationFrame(animate);
}
