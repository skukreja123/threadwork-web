import { Component, Suspense, lazy, useEffect, useState } from 'react';

/*
  The 3D garment, with a way out. Some phones, old laptops and locked-down work computers can't run WebGL, and a
  graphics driver can also give up mid-session. In each case the caller's fallback (the flat drawing) is shown
  instead of an empty box, and onFail tells the page so it can lean on the real photo.
*/
const Shirt3D = lazy(() => import('./Shirt3D'));
const Model3D = lazy(() => import('./Model3D'));

/*
  Real garment models: public/models/models.json names a .glb file for each product that has one, for example
  { "tee": "tee.glb", "tee-long": "tee-long.glb", "hoodie": "hoodie.glb" }. "-long" is the full-sleeve version.
  Products without a model use the generated shirt.
*/
let list = null;
const modelList = () =>
  (list =
    list ||
    fetch('/models/models.json')
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({})));
export function useModelUrl(pid, sleeve) {
  const [url, setUrl] = useState(undefined); // undefined while the list loads, null without a model
  useEffect(() => {
    let live = true;
    modelList().then((l) => {
      if (!live) return;
      const long = pid === 'hoodie' || sleeve === 'full',
        file = long ? l[pid + '-long'] || (pid === 'hoodie' ? l.hoodie : null) : l[pid];
      setUrl(file ? '/models/' + file : null);
    });
    return () => (live = false);
  }, [pid, sleeve]);
  return url;
}

let ok = null;
/**
 * Whether this device can show the 3D garment smoothly. Without a graphics card (or with its driver blocked),
 * browsers draw 3D in software, at about one frame a second: the studio would feel frozen, so those devices get
 * the photo and flat preview too. For testing, localStorage 'tw-3d' = 'force' turns 3D on anyway.
 */
export function canWebGL() {
  if (ok === null) {
    try {
      const c = document.createElement('canvas'),
        g = window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl'));
      ok = !!g;
      if (g && localStorage.getItem('tw-3d') !== 'force') {
        const info = g.getExtension('WEBGL_debug_renderer_info'),
          name = info ? String(g.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
        if (/swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)) ok = false;
      }
      g && g.getExtension('WEBGL_lose_context')?.loseContext(); // free the test context straight away
    } catch {
      ok = false;
    }
  }
  return ok;
}

class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e) {
    console.warn('The 3D view stopped:', e);
    this.props.onFail?.();
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export default function Safe3D({ fallback, onFail, ...props }) {
  const url = useModelUrl(props.pid, props.sleeve),
    [broken, setBroken] = useState(null); // a model file that failed: use the generated shirt
  if (!canWebGL()) return fallback;
  if (url === undefined) return fallback;
  const model = url && url !== broken;
  return (
    <Boundary key={model ? url : 'shirt'} fallback={fallback} onFail={onFail}>
      <Suspense fallback={fallback}>
        {model ? (
          <Model3D {...props} url={url} onLost={onFail} onFail={() => setBroken(url)} />
        ) : (
          <Shirt3D {...props} onLost={onFail} />
        )}
      </Suspense>
    </Boundary>
  );
}
