import { useEffect, useState } from 'react';

// a T-shirt's outline, drawn as a path the needle can follow
const SHIRT =
  'M70 24L40 36L22 72L40 82L50 66L50 148L130 148L130 66L140 82L158 72L140 36L110 24Q90 42 70 24Z';

/**
 * While a piece is being fetched: a needle stitches a shirt's outline in gold thread, again and again.
 * The server can sleep on quiet days and take up to a minute to wake, so after a few seconds it says so.
 */
export default function FabricLoader({ label = 'Laying out the fabric…' }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="floader" role="status" aria-live="polite">
      <svg viewBox="0 0 180 170" className="floader-art" aria-hidden="true">
        <path d={SHIRT} className="floader-cloth" />
        <path d={SHIRT} className="floader-stitch" />
        <g className="floader-needle">
          <path d="M0 0L-3 -26L0 -30L3 -26Z" fill="#c9ced8" stroke="#1d2357" strokeWidth="1.5" />
          <ellipse cx="0" cy="-24" rx="1" ry="2.5" fill="#1d2357" />
        </g>
      </svg>
      <p className="floader-label">{label}</p>
      {slow && (
        <p className="floader-slow">
          Waking up the workshop. On a quiet day the first visit can take up to a minute.
        </p>
      )}
    </div>
  );
}
