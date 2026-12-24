import { Component, Suspense, lazy } from 'react';

/*
  The 3D garment, with a way out. Some phones, old laptops and locked-down work computers can't run WebGL, and a
  graphics driver can also give up mid-session. In each case the caller's fallback (the flat drawing) is shown
  instead of an empty box, and onFail tells the page so it can lean on the real photo.
*/
const Shirt3D = lazy(() => import('./Shirt3D'));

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
  if (!canWebGL()) return fallback;
  return (
    <Boundary fallback={fallback} onFail={onFail}>
      <Suspense fallback={fallback}>
        <Shirt3D {...props} onLost={onFail} />
      </Suspense>
    </Boundary>
  );
}
