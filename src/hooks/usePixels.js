import { useEffect, useState } from 'react';

/** The pixel size of a picture, once it has loaded. */
export default function usePixels(src) {
  const [px, setPx] = useState(null);
  useEffect(() => {
    setPx(null);
    if (!src) return;
    const im = new Image();
    im.onload = () => setPx({ src, w: im.naturalWidth, h: im.naturalHeight });
    im.src = src;
  }, [src]);
  return px && px.src === src ? px : null;
}
