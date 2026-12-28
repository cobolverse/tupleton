// An honest frame meter, for cob3d and for the three.js page alike.
//
// The time between frames is what you see, but the browser holds it to the
// screen's refresh, so a fast GPU and a slow one can both read 16.7 ms. The GPU's
// own time, where the browser will say it (EXT_disjoint_timer_query_webgl2), is
// what the frame cost. And the meter says which GPU it is: a software one, such
// as SwiftShader on a machine with no graphics card, is named as one.

/** Which GPU a WebGL context runs on, as the browser names it, and whether it is software. */
export function gpuOf(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = (info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || 'unknown GPU';
  return { name, software: /swiftshader|llvmpipe|softpipe|software|microsoft basic render/i.test(name) };
}

const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };

export function createMeter(gl) {
  const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'), queries = [], gpu = gpuOf(gl);
  const gaps = [], gpuTimes = [];
  let open = null, lastAt = null;
  return {
    gpu, timed: !!timer,
    /** Around the drawing of a frame. */
    begin() {
      if (!timer || open) return;
      open = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, open);
    },
    end(now = performance.now()) {
      if (lastAt !== null) { gaps.push(now - lastAt); if (gaps.length > 120) gaps.shift(); }
      lastAt = now;
      if (timer && open) { gl.endQuery(timer.TIME_ELAPSED_EXT); queries.push(open); open = null; }
      while (queries.length && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) {
        const q = queries.shift();
        if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) { gpuTimes.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); if (gpuTimes.length > 120) gpuTimes.shift(); }
        gl.deleteQuery(q);
      }
    },
    /** The last two seconds or so, as medians. */
    read() {
      const frame = median(gaps), g = median(gpuTimes);
      return { frame, fps: 1000 / frame, gpuMs: timer && gpuTimes.length ? g : null, gpu: gpu.name, software: gpu.software, samples: gaps.length };
    },
  };
}

/** Draw `frames` frames back to back, each one finished before the next (a 1-pixel read makes the GPU finish),
 *  and give the median cost. This is what a frame costs with no refresh rate in the way. */
export async function bench(gl, draw, { frames = 120, warm = 20, seconds = 0 } = {}) {
  const px = new Uint8Array(4), times = [];
  for (let i = 0; i < warm + frames; i++) {
    const t = performance.now();
    draw(seconds + i / 60);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (i >= warm) times.push(performance.now() - t);
    if (i % 10 === 9) await new Promise(r => setTimeout(r, 0));     // let the page breathe
  }
  const s = [...times].sort((a, b) => a - b);
  return { median: s[s.length >> 1], p90: s[Math.floor(s.length * 0.9)], best: s[0], frames, ...gpuOf(gl), width: gl.drawingBufferWidth, height: gl.drawingBufferHeight };
}

/** The meter's line, as text. */
export function describe(r, counts) {
  const parts = [`${r.frame ? r.frame.toFixed(1) : '…'} ms a frame (${r.fps ? Math.round(r.fps) : '…'} fps)`,
    r.gpuMs !== null ? `GPU ${r.gpuMs.toFixed(2)} ms` : 'GPU time: not given by this browser'];
  if (counts) parts.push(`${counts.triangles.toLocaleString('en')} triangles`);
  parts.push(`${r.gpu}${r.software ? ' (a software GPU: no graphics card)' : ''}`);
  return parts;
}
