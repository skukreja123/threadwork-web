import { Component, Suspense, lazy } from 'react';

/*
  The 3D garment, with a way out. Some phones, old laptops and locked-down work computers can't run WebGL, and a
  graphics driver can also give up mid-session. In each case the caller's fallback (the flat drawing) is shown
  instead of an empty box, and onFail tells the page so it can lean on the real photo.
*/
const Shirt3D = lazy(() => import('./Shirt3D'));

let ok = null;
export function canWebGL() {
  if (ok === null) {
    try {
      const c = document.createElement('canvas');
      ok = !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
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
