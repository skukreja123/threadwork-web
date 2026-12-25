/*
  Cuts the main subject out of a photo (an animal, a person, a product, a logo on a sign) with a small AI model
  that runs in the customer's own browser: U²-Net small (u2netp, 4.5 MB, Apache-2.0), in public/models.
  The model and its runtime load the first time someone uses this, never before, and the browser keeps them.
*/
const SIZE = 320; // the model looks at the picture at 320 × 320
let session = null;

async function getSession() {
  if (session) return session;
  session = (async () => {
    const ort = await import('onnxruntime-web/wasm');
    ort.env.wasm.numThreads = 1; // threads need special server headers; one is quick enough for 320 × 320
    return ort.InferenceSession.create('/models/u2netp.onnx', { executionProviders: ['wasm'] });
  })();
  try {
    return await session;
  } catch (e) {
    session = null;
    throw e;
  }
}
/** Starts loading the model early, while the customer is still adjusting the box. */
export const warmUp = () => getSession().catch(() => {});

/**
 * How much each pixel of `canvas` belongs to the subject, 0 to 1, at the canvas's own size.
 * Returns a Float32Array of width × height.
 */
export async function subjectMask(canvas) {
  const sess = await getSession(),
    { Tensor } = await import('onnxruntime-web/wasm');
  // the picture squeezed to 320 × 320, scaled the way the model was trained
  const s = document.createElement('canvas');
  s.width = s.height = SIZE;
  const sg = s.getContext('2d', { willReadFrequently: true });
  sg.imageSmoothingQuality = 'high';
  sg.drawImage(canvas, 0, 0, SIZE, SIZE);
  const px = sg.getImageData(0, 0, SIZE, SIZE).data,
    n = SIZE * SIZE,
    input = new Float32Array(3 * n),
    mean = [0.485, 0.456, 0.406],
    std = [0.229, 0.224, 0.225];
  let max = 1;
  for (let i = 0; i < n * 4; i++) if (i % 4 !== 3 && px[i] > max) max = px[i];
  for (let i = 0; i < n; i++)
    for (let c = 0; c < 3; c++) input[c * n + i] = (px[i * 4 + c] / max - mean[c]) / std[c];
  const out = await sess.run({
      [sess.inputNames[0]]: new Tensor('float32', input, [1, 3, SIZE, SIZE]),
    }),
    pred = out[sess.outputNames[0]].data;
  let lo = Infinity,
    hi = -Infinity;
  for (const v of pred) ((lo = Math.min(lo, v)), (hi = Math.max(hi, v)));
  const span = hi - lo || 1;
  // back to the canvas's size, smoothly
  const m = document.createElement('canvas');
  m.width = m.height = SIZE;
  const mg = m.getContext('2d'),
    md = mg.createImageData(SIZE, SIZE);
  for (let i = 0; i < n; i++) {
    const v = Math.round(((pred[i] - lo) / span) * 255);
    md.data[i * 4] = md.data[i * 4 + 1] = md.data[i * 4 + 2] = v;
    md.data[i * 4 + 3] = 255;
  }
  mg.putImageData(md, 0, 0);
  const W = canvas.width,
    H = canvas.height,
    big = document.createElement('canvas');
  big.width = W;
  big.height = H;
  const bg = big.getContext('2d', { willReadFrequently: true });
  bg.imageSmoothingQuality = 'high';
  bg.drawImage(m, 0, 0, W, H);
  const bd = bg.getImageData(0, 0, W, H).data,
    a = new Float32Array(W * H);
  // a firmer edge than the raw output: clear background, solid subject, a soft band between
  for (let i = 0; i < W * H; i++) {
    const v = bd[i * 4] / 255;
    a[i] = Math.min(1, Math.max(0, (v - 0.15) / 0.55));
  }
  return a;
}
