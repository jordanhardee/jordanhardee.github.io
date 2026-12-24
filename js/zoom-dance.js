// Keep the original conference photograph intact. The GPU warps just the
// nine cats' head/shoulder regions, not the application or camera tiles.
(function () {
  const panel = document.querySelector('[data-window="zoom-exe"]');
  const video = document.getElementById('happy-video');
  const image = document.getElementById('zoom-call-image');
  const canvas = document.getElementById('zoom-dance');
  if (!panel || !video || !image || !canvas) return;

  // Beat grids measured from the two existing clips' audio onsets.
  // One alternate lean per beat; use media time rather than a free-running
  // animation clock so seeking, looping and playback-rate changes stay synced.
  const happyBeat = [0.3663, 0.094]; // ~164 BPM
  const trioBeat = [0.429, 0.283]; // ~140 BPM
  const dancers = [
    // Camera bounds (left, top, right, bottom), head/shoulders (cx, cy, rx, ry),
    // sideways travel, tilt, nod, slight personal timing offset, facing direction.
    [[16, 26, 356, 313], [195, 291, 83, 66], 12, .12, 4, .02, 1],
    [[365, 26, 680, 317], [503, 218, 103, 123], 15, .10, 6, .04, -1],
    [[691, 26, 1006, 317], [902, 278, 158, 115], 13, .075, 5, .07, 1],
    [[19, 337, 343, 647], [239, 552, 130, 145], 17, .095, 7, .03, -1],
    [[354, 337, 677, 647], [493, 506, 150, 178], 14, .12, 6, .09, 1],
    [[690, 338, 1007, 648], [938, 539, 119, 154], 16, .095, 6, .06, -1],
    [[19, 661, 344, 925], [183, 828, 147, 143], 13, .09, 5, .08, 1],
    [[354, 661, 677, 925], [510, 801, 162, 157], 11, .07, 6, .025, -1],
    [[690, 661, 1006, 925], [843, 815, 132, 139], 17, .10, 6, .055, 1],
  ];
  let gl, program, motionUniform, ready = false, frame = 0;
  let playing = false;
  const motion = new Float32Array(dancers.length * 3);
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');

  function visible() {
    return !document.hidden && !panel.classList.contains('module-closed')
      && !panel.classList.contains('module-minimized');
  }

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const error = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error(error);
    }
    return shader;
  }

  function init() {
    if (ready || !image.complete || !image.naturalWidth) return ready;
    try {
      gl = canvas.getContext('webgl', { alpha: false, antialias: false });
      if (!gl) return false;
      const vert = compile(gl.VERTEX_SHADER, `
        attribute vec2 position;
        varying vec2 uv;
        void main() {
          uv = vec2(position.x + 1.0, 1.0 - position.y) * 0.5;
          gl_Position = vec4(position, 0.0, 1.0);
        }`);
      const vec4 = values => 'vec4(' + values.map(v => v.toFixed(1)).join(',') + ')';
      const branches = dancers.map(([bounds, head], i) => {
        const [left, top, right, bottom] = bounds;
        return `if (p.x >= ${left}.0 && p.x <= ${right}.0 &&
                    p.y >= ${top}.0 && p.y <= ${bottom}.0)
                  samplePoint = warp(p, ${vec4(bounds)}, ${vec4(head)}, motion[${i}]);`;
      }).join('\n else ');
      const frag = compile(gl.FRAGMENT_SHADER, `
        precision mediump float;
        varying vec2 uv;
        uniform sampler2D photo;
        uniform vec3 motion[9];

        vec2 warp(vec2 p, vec4 bounds, vec4 head, vec3 move) {
          vec2 relative = p - head.xy;
          // Rigid-ish head movement, gently blended into the nearby fur/body.
          // The distant room, gutters, and conference buttons remain still.
          float weight = 1.0 - smoothstep(0.58, 1.23, length(relative / head.zw));
          vec2 delta = vec2(move.x + relative.y * move.y,
                            move.z - relative.x * move.y) * weight;
          float xEdge = smoothstep(0.0, 22.0, min(p.x-bounds.x, bounds.z-p.x));
          float yEdge = smoothstep(0.0, 20.0, min(p.y-bounds.y, bounds.w-p.y));
          // A cat cropped at the bottom can slide along that edge, but
          // cannot pull pixels in from the next camera.
          delta *= vec2(xEdge * smoothstep(0.0, 17.0, p.y-bounds.y), yEdge);
          return clamp(p - delta, bounds.xy, bounds.zw);
        }

        void main() {
          vec2 p = uv * 1024.0;
          vec2 samplePoint = p;
          ${branches}
          gl_FragColor = texture2D(photo, samplePoint / 1024.0);
        }`);

      program = gl.createProgram();
      gl.attachShader(program, vert);
      gl.attachShader(program, frag);
      gl.linkProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, 'position');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      motionUniform = gl.getUniformLocation(program, 'motion[0]');
      gl.uniform1i(gl.getUniformLocation(program, 'photo'), 0);
      gl.viewport(0, 0, canvas.width, canvas.height);
      ready = true;
      return true;
    } catch (error) {
      // Leave the original photo visible if hardware acceleration is blocked.
      console.warn('Zoom dance unavailable:', error);
      canvas.hidden = true;
      return false;
    }
  }

  function render(time, neutral = false) {
    if (!ready) return;
    const strength = reducedMotion?.matches ? 0.25 : 1;
    const [beatSeconds, firstBeat] = video.getAttribute('src')?.endsWith('/dance-trio.mp4') ? trioBeat : happyBeat;
    const beat = (time - firstBeat) / beatSeconds;
    dancers.forEach(([, , travel, tilt, nod, lag, direction], i) => {
      const phase = beat - lag;
      const lean = Math.cos(Math.PI * phase) * direction;
      // Weight shifts twice per sway, with a small recoil through the shoulders.
      const bounce = (1 - Math.cos(2 * Math.PI * (phase - .08))) * .5;
      // A slightly slower body accent makes the cats feel less robotic.
      const accent = .88 + .12 * Math.cos(Math.PI * phase / 4 + i);
      motion[i*3] = neutral ? 0 : lean * travel * accent * strength;
      motion[i*3+1] = neutral ? 0 : lean * tilt * strength;
      motion[i*3+2] = neutral ? 0 : -bounce * nod * strength;
    });
    gl.uniform3fv(motionUniform, motion);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    canvas.hidden = false;
  }

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  function tick() {
    frame = 0;
    if (!visible() || !playing || video.paused || video.ended || video.seeking) return;
    render(video.currentTime);
    frame = requestAnimationFrame(tick);
  }

  function refresh() {
    stop();
    if (!visible() || !init()) return;
    const hasVideo = !!video.getAttribute('src') && video.readyState > 0;
    render(hasVideo ? video.currentTime : 0, !hasVideo);
    if (playing && !video.paused && !video.ended && !video.seeking) {
      frame = requestAnimationFrame(tick);
    }
  }

  video.addEventListener('playing', () => { playing = true; refresh(); });
  ['pause', 'waiting', 'ended', 'emptied', 'error'].forEach(event => {
    video.addEventListener(event, () => {
      playing = false;
      refresh();
    });
  });
  video.addEventListener('seeking', stop);
  video.addEventListener('seeked', refresh);
  image.addEventListener('load', refresh);
  for (const event of ['xp:window-opened', 'xp:restored', 'xp:minimized', 'xp:closed']) {
    document.addEventListener(event, e => {
      if (e.detail?.window === 'zoom-exe') refresh();
    });
  }
  document.addEventListener('visibilitychange', refresh);
  reducedMotion?.addEventListener?.('change', refresh);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    stop();
    ready = false;
    canvas.hidden = true;
  });
  canvas.addEventListener('webglcontextrestored', refresh);
  playing = !video.paused && video.readyState >= 3;
  refresh();
})();

