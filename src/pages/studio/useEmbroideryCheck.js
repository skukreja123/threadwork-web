import { useEffect, useState } from 'react';
import { embroideryCheck } from '@/lib/design/embroideryCheck';

/** The embroidery check for the selected picture, a moment after its picture, size or text stops changing. */
export default function useEmbroideryCheck(layer) {
  const [res, setRes] = useState(null),
    on = layer && layer.mode === 'embroidery',
    key = on ? [layer.src, layer.size, layer.text?.value || ''].join('|') : '';
  useEffect(() => {
    setRes(null);
    if (!on) return;
    let live = true;
    const t = setTimeout(
      () =>
        embroideryCheck(
          layer.src,
          layer.size,
          layer.kind === 'text' ? layer.text?.value : null
        ).then((r) => live && setRes({ key, ...r })),
      250
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return res && res.key === key ? res : null;
}
