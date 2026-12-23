// Faint Japanese character rain, layered behind the transparent aquarium.
// Reuse the lagoon daylight artwork as a sky matte at all hours.
(function () {
  const canvas = document.getElementById('site-matrix-canvas');
  const ctx = canvas?.getContext('2d', { alpha: true });
  if (!ctx) return;

  const characters = Array.from('アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンあいうえお星月水海光魚空');
  const pick = () => characters[Math.floor(Math.random() * characters.length)];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let width = 1;
  let height = 1;
  let fontSize = 20;
  let lineHeight = 27;
  let streams = [];
  let frame = 0;
  let previous = 0;

  let skyMask;
  let requested=false;
  function isLagoon() {
    return document.documentElement.dataset.aquarium === 'starlight';
  }

  function loadSky(){
    if(requested || !isLagoon()) return;
    requested=true;
    const day=new Image();
    day.onload=()=>{
      // The three exposures share the same silhouettes. Clear sky is
      // saturated blue in daylight, even where it becomes navy at night.
      const mask=document.createElement('canvas');
      const w=mask.width=day.naturalWidth;
      const h=day.naturalHeight;
      mask.height=Math.ceil(h*.33);
      const m=mask.getContext('2d');
      m.drawImage(day,0,0);
      let pixels;
      try { pixels=m.getImageData(0,0,w,mask.height); }
      catch { return; } // Local file previews may disallow pixel reads.
      const data=pixels.data;
      for(let i=0;i<data.length;i+=4){
        const blue=data[i+2]-data[i];
        const clear=Math.max(0,Math.min(1,(blue-66)/75));
        data[i+3]=Math.round(255*clear*clear*(3-2*clear));
      }
      m.putImageData(pixels,0,0);
      // Knock out even the blue shadows on the sail, rigging and hull.
      // Coordinates are in the original 2:1 reference, above the waterline.
      m.scale(w/810,h/405);
      m.globalCompositeOperation='destination-out';
      for(const path of [
        'M304 99 L307 99 L320 128 L323 129 L319 135 L292 135 L292 127 L296 126 L299 111 Z',
        'M534 85 L539 85 L560 132 L555 132 Z',
        'M587 88 L592 88 L597 132 L591 132 Z',
        'M622 77 L628 77 L615 132 L610 132 Z'
      ]) m.fill(new Path2D(path));
      // Leave room for the fronds to bend, including the gaps at their tips.
      for(const [x,y,rx,ry] of [[537,86,25,21],[591,90,24,20],[625,78,25,21],[494,39,14,14]]){
        m.beginPath();
        m.ellipse(x,y,rx,ry,0,0,Math.PI*2);
        m.fill();
      }
      skyMask=mask;
      draw();
    };
    day.src='assets/aquarium/lagoon.webp';
  }

  function behindSky(){
    if(!skyMask) return;
    // Match the photograph's 70% crop across portrait and landscape screens.
    const span=Math.max(width,1.74*height);
    const left=.7*(width-span);
    ctx.save();
    ctx.globalCompositeOperation='destination-in';
    // The upper clouds travel a few pixels. Shift only the upper sky,
    // tapering to zero before the boat and the palm crowns.
    const moving=canvas.parentElement.classList.contains('ocean-ready');
    const t=performance.now()*.000074;
    const offset=moving ? .008*span*Math.sin(t+.14) : 0;
    if(offset){
      // destination-in clears outside its source. Clip each band to keep
      // the rest of the mask intact, including the fixed sailboat below.
      for(let j=0;j<5;j++){
        const y0=Math.round(height*[0,.05,.072,.095,.115][j]);
        const y1=Math.round(height*[.05,.072,.095,.115,.33][j]);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0,y0,width,y1-y0);
        ctx.clip();
        ctx.drawImage(skyMask,left+offset*(1-j/4),0,span,height*.33);
        ctx.restore();
      }
    } else ctx.drawImage(skyMask,left,0,span,height*.33);
    ctx.restore();
  }

  function newStream(x, anywhere = false) {
    const length = 7 + Math.floor(Math.random() * 12);
    return {
      x,
      head: anywhere ? Math.random() * (height + length * lineHeight) : -length * lineHeight,
      speed: 24 + Math.random() * 36,
      glyphs: Array.from({ length }, pick),
    };
  }

  function resize() {
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    fontSize = Math.max(16, Math.min(24, Math.round(width / 50)));
    lineHeight = Math.round(fontSize * 1.4);
    const spacing = Math.round(fontSize * 1.75);
    streams = [];
    for (let x = spacing / 2; x < width; x += spacing) {
      // Gaps keep the starfield visible and the background from becoming busy.
      if (Math.random() < .16) continue;
      streams.push(newStream(x + (Math.random() - .5) * 6, true));
    }
    draw();
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    const lagoon=isLagoon();
    if(lagoon && !skyMask) return;
    ctx.font = `${fontSize}px "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", Meiryo, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (const stream of streams) {
      const length = stream.glyphs.length;
      for (let i = length - 1; i >= 0; i--) {
        const y = stream.head - i * lineHeight;
        if (y < -fontSize || y > (lagoon ? height*.33 : height) + fontSize) continue;
        const fade = Math.pow(1 - i / length, 1.5);
        if (i === 0) {
          ctx.fillStyle = 'rgba(210, 255, 216, .48)';
        } else {
          ctx.fillStyle = `rgba(85, 239, 131, ${(.06 + .26 * fade).toFixed(3)})`;
        }
        ctx.fillText(stream.glyphs[i], stream.x, y);
      }
    }
    if(lagoon) behindSky();
  }

  function tick(now) {
    frame = 0;
    if (document.hidden || reducedMotion.matches) return;
    if (now - previous < 40) {
      frame = requestAnimationFrame(tick);
      return;
    }
    const dt = Math.min(.08, Math.max(0, (now - previous) / 1000));
    previous = now;
    for (let i = 0; i < streams.length; i++) {
      const stream = streams[i];
      stream.head += stream.speed * dt;
      if (Math.random() < .025) {
        stream.glyphs[Math.floor(Math.random() * stream.glyphs.length)] = pick();
      }
      if (stream.head - stream.glyphs.length * lineHeight > height) {
        streams[i] = newStream(stream.x);
      }
    }
    draw();
    frame = requestAnimationFrame(tick);
  }

  function start() {
    cancelAnimationFrame(frame);
    if (!document.hidden && !reducedMotion.matches) {
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    } else {
      draw();
    }
  }

  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', start);
  if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', start);
  document.addEventListener('aquarium:scene',()=>{loadSky();draw();});
  loadSky();
  resize();
  start();
})();
