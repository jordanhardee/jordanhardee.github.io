// These Flash exports contain displaced layers. Mask the stray shadow and
// belly outside the body rim once per pose, never on the animation loop.
const width = 360, height = 376;
function mask(ctx, direction, frame) {
  const pixels = ctx.getImageData(0, 0, width, height);
  const a = pixels.data;
  // Only keep white pixels connected to the upper chest. The grey rim
  // separates the chest from spill even where an orange foot crosses it.
  const seam = direction === 1 ? 289 : direction === 2 && !frame ? 266 : 238;
  const chest = new Uint8Array(width * height);
  const queue = [];
  function visit(pixel) {
    const i = pixel * 4;
    if (!chest[pixel] && a[i+3] && a[i] > 165 && a[i+2] > 165) {
      chest[pixel] = 1;
      queue.push(pixel);
    }
  }
  for (let x = 0; x < width; x++) visit(seam * width + x);
  while (queue.length) {
    const pixel = queue.pop();
    visit(pixel - 1);
    visit(pixel + 1);
    visit(pixel + width);
    if (pixel >= (seam + 1) * width) visit(pixel - width);
  }
  for (let x = 0; x < width; x++) {
    let outside = true;
    for (let y = height - 1; y >= 0; y--) {
      const i = (y * width + x) * 4;
      if (!a[i+3]) continue;
      const r = a[i], b = a[i+2];
      // The shadow layer is translucent black wherever it misses the sprite.
      if ((a[i+3] < 195 && b < 20 && r < 20) ||
          (direction === 5 && y < 175 && r > b)) {
        a[i+3] = 0;
        continue;
      }
      if (y > seam && (outside || !chest[i / 4]) && r > 165 && b > 165) {
        a[i+3] = 0;
        continue;
      }
      if (a[i+3] > 200 && r <= b + 30) outside = false;
      // Profile poses have a strip of belly drawn over the near flipper.
      if ((direction === 4 || (direction === 3 && (frame === 0 || frame >= 4 && frame <= 7))) &&
          x > 139 && y > 170 && r > 95 && b >= r) {
        a[i] = 46; a[i+1] = 71; a[i+2] = 168;
      }
    }
  }
  ctx.putImageData(pixels, 0, 0);
}

// Each ANMF in these particular WebPs is a self-contained lossless crop.
// Restore its canvas offset and duration, including on browsers without WebCodecs.
function* crops(buffer) {
  const view = new DataView(buffer);
  const u24 = p => view.getUint32(p, true) & 0xffffff;
  let animated = false;
  for (let p = 12; p + 8 <= buffer.byteLength;) {
    const size = view.getUint32(p+4, true);
    if (view.getUint32(p) === 0x414e4d46) { // ANMF
      animated = true;
      const data = new Uint8Array(buffer, p+24, size-16);
      const header = new Uint8Array([82,73,70,70,0,0,0,0,87,69,66,80]); // RIFF ... WEBP
      new DataView(header.buffer).setUint32(4, data.length+4, true);
      yield { parts:[header,data], x:2*u24(p+8), y:2*u24(p+11), delay:u24(p+20) };
    }
    p += 8 + size + (size & 1);
  }
  if (!animated) yield { parts:[buffer], x:0, y:0, delay:1 };
}

export async function loadCycle(url, direction) {
  const frames = [];
  let duration = 0;
  for (const {parts,x,y,delay} of crops(await (await fetch(url)).arrayBuffer())) {
    const bitmap = await createImageBitmap(new Blob(parts, {type:'image/webp'}));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', {willReadFrequently:true});
    ctx.drawImage(bitmap, x, y);
    bitmap.close();
    mask(ctx, direction, frames.length + Number(url.includes('walk-')));
    duration += delay;
    frames.push({canvas, end:duration});
  }
  return ms => frames.find(f => ms % duration < f.end).canvas;
}
