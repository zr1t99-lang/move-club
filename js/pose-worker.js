// Reads the body from camera pictures on its own thread, so the game keeps drawing at full speed.
// Classic worker: MediaPipe loads its wasm with importScripts, which module workers do not have.
// Everything of ours sits inside one function: the library's own top-level names share this global scope.
/* global importScripts */
var exports = {}, module = { exports }; // the .cjs bundle fills these
(() => {
  const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  let V = null, lm = null, fs = null, model = 'full', n = 1, cost = { c: 0, ms: 0 }, busy = false, gpu = true;
  // jsDelivr serves the .cjs file as application/node, which importScripts refuses: load it through a blob
  const lib = async () => { if (V) return V; const t = await (await fetch(`${CDN}/vision_bundle.cjs`)).text(), u = URL.createObjectURL(new Blob([t], { type: 'text/javascript' })); importScripts(u); URL.revokeObjectURL(u); V = module.exports.PoseLandmarker ? module.exports : exports; return V; };
  const make = async (m) => {
    await lib(); fs = fs || await V.FilesetResolver.forVisionTasks(`${CDN}/wasm`);
    const o = (d) => ({ baseOptions: { modelAssetPath: `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_${m}/float16/1/pose_landmarker_${m}.task`, delegate: d }, runningMode: 'VIDEO', numPoses: n, minPoseDetectionConfidence: 0.6, minPosePresenceConfidence: 0.6, minTrackingConfidence: 0.6 });
    if (gpu) try { return await V.PoseLandmarker.createFromOptions(fs, o('GPU')); } catch { gpu = false; }
    return V.PoseLandmarker.createFromOptions(fs, o('CPU'));
  };
  const copy = (L) => L.map((p) => p.map((q) => ({ x: q.x, y: q.y, z: q.z, visibility: q.visibility })));

  self.onmessage = async (e) => {
    const m = e.data;
    if (m.k === 'init') { model = m.model; n = m.n; gpu = m.gpu !== false; try { lm = await make(model); postMessage({ k: 'ready', model, gpu }); } catch (err) { postMessage({ k: 'err', e: String(err) }); } return; }
    if (m.k === 'n') { n = m.n; try { await lm?.setOptions({ numPoses: n }); } catch { /* keeps the old number */ } cost = { c: -12, ms: 0 }; return; }
    if (m.k !== 'f') return;
    const bmp = m.bmp;
    if (!lm || busy) { bmp.close(); postMessage({ k: 'skip' }); return; }
    busy = true; const t0 = performance.now(); let r = null;
    try { r = lm.detectForVideo(bmp, m.ts); } catch { /* a bad picture: skip it */ }
    bmp.close(); const ms = performance.now() - t0;
    if (++cost.c > 8) cost.ms += (ms - cost.ms) * (cost.c < 20 ? 0.3 : 0.05);
    postMessage({ k: 'r', lm: r ? copy(r.landmarks || []) : [], wl: r ? copy(r.worldLandmarks || []) : [], dt: m.dt, a: m.a, ms, model });
    busy = false;
    if (cost.c === 90 && cost.ms > 40 && model === 'full') { // a slow computer: the light model
      model = 'lite'; try { const l = await make('lite'); const o = lm; lm = l; o?.close?.(); } catch { /* keep the full one */ }
    }
  };
})();
