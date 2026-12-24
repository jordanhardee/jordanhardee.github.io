import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const script = readFileSync(new URL('../js/zoom-dance.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

function setup() {
  const target = () => ({
    listeners: {},
    addEventListener(name, fn) { this.listeners[name] = fn; },
    fire(name, detail) { this.listeners[name]?.({ detail }); }
  });
  const frames = new Map();
  let nextFrame = 0;
  const classes = new Set(['module-closed']);
  const panel = { classList: { contains: name => classes.has(name) } };
  const video = Object.assign(target(), {
    paused: true, readyState: 0, currentTime: 0, seeking: false, ended: false,
    src: null, getAttribute() { return this.src; }
  });
  const image = Object.assign(target(), { complete: true, naturalWidth: 1024 });
  const poses = [];
  let shaderSource = '';
  const gl = new Proxy({
    shaderSource(_, src) { shaderSource += src; },
    getShaderParameter: () => true,
    getProgramParameter: () => true,
    uniform3fv(_, values) { poses.push(Array.from(values)); }
  }, { get: (obj, key) => obj[key] ?? (() => ({})) });
  const canvas = Object.assign(target(), { hidden: true, width: 1024, height: 1024, getContext: () => gl });
  const document = Object.assign(target(), {
    hidden: false, querySelector: () => panel,
    getElementById: id => ({ 'happy-video':video, 'zoom-call-image':image, 'zoom-dance':canvas })[id]
  });
  vm.runInNewContext(script, {
    document, window: {}, console,
    requestAnimationFrame(fn) { frames.set(++nextFrame, fn); return nextFrame; },
    cancelAnimationFrame(id) { frames.delete(id); }
  });
  const tick = time => {
    video.currentTime = time;
    for (const [id, fn] of [...frames]) { frames.delete(id); fn(); }
    return poses.at(-1);
  };
  const open = () => { classes.delete('module-closed'); document.fire('xp:window-opened', { window: 'zoom-exe' }); };
  const play = () => { video.src = 'happy.mp4'; video.readyState = 4; video.paused = false; video.fire('playing'); };
  return { video, canvas, classes, document, poses, frames, tick, open, play, shader: () => shaderSource };
}

test('Zoom keeps the original photo and loads the dancer renderer', () => {
  assert.match(html, /id="zoom-call-image"[^>]* src="assets\/cats\/zoom-call.jpg"/);
  assert.match(html, /<canvas id="zoom-dance"[^>]+hidden/);
  assert.match(html, /src="js\/zoom-dance.js\?v=/);
});

test('nine dancers independently reverse lean each measured beat; seeking and looping use media time', () => {
  const p = setup();
  assert.equal(p.frames.size, 0);
  assert.equal(p.poses.length, 0, 'no GPU rendering until Zoom opens');
  p.open();
  assert.equal(p.canvas.hidden, false);
  assert.ok(p.poses.at(-1).every(v => v === 0));
  p.play();
  const a = p.tick(.094);
  const b = p.tick(.094 + .3663);
  assert.equal(a.length, 27);
  for (let i = 0; i < 27; i += 3) assert.ok(a[i] * b[i] < 0);
  assert.ok(a[0] * a[3] < 0, 'cats face different directions');
  assert.deepEqual(p.tick(.094), a, 'loop or seek reproduces exactly the same dance pose');
  assert.equal((p.shader().match(/samplePoint = warp\(/g) || []).length, 9);
});

test('pause, buffering, minimized and closed Zoom stop animation; restore resyncs', () => {
  const p = setup();
  p.open(); p.play(); p.tick(3);
  p.video.paused = true; p.video.fire('pause');
  assert.equal(p.frames.size, 0);
  p.play(); p.video.fire('waiting');
  assert.equal(p.frames.size, 0);
  p.play();
  p.classes.add('module-minimized');
  p.document.fire('xp:minimized', { window: 'zoom-exe' });
  assert.equal(p.frames.size, 0);
  p.classes.delete('module-minimized');
  p.document.fire('xp:restored', { window: 'zoom-exe' });
  assert.equal(p.frames.size, 1);
  p.video.seeking = true; p.video.fire('seeking');
  assert.equal(p.frames.size, 0);
  p.video.currentTime = 12; p.video.seeking = false; p.video.fire('seeked');
  assert.equal(p.frames.size, 1);
  p.classes.add('module-closed');
  p.document.fire('xp:closed', { window: 'zoom-exe' });
  assert.equal(p.frames.size, 0);
  p.video.src = null; p.video.readyState = 0; p.video.paused = true; p.video.fire('emptied');
  p.open();
  assert.ok(p.poses.at(-1).every(v => v === 0));
});

test('dancing trio uses its own measured beat rather than Happy tempo', () => {
  const p = setup();
  p.open(); p.play();
  p.video.src = 'assets/cats/dance-trio.mp4';
  p.video.fire('playing');
  const a = p.tick(.283);
  const b = p.tick(.283 + .429);
  for (let i = 0; i < 27; i += 3) assert.ok(a[i] * b[i] < 0);
  assert.deepEqual(p.tick(.283), a);
});
