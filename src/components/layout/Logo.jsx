import { Link } from 'react-router-dom';
import { NAQSH_PATH, NAQSH_VIEWBOX } from '@/assets/naqshMark';

/** The Naqsh wordmark: نقش on a stitched woven label, like the tag sewn into a collar, then "Naqsh" over a running stitch. */
export default function Logo({ light = false, className = '' }) {
  return (
    <Link
      to="/"
      className={'logo' + (light ? ' light' : '') + (className ? ' ' + className : '')}
      aria-label="Naqsh home"
    >
      <span className="logo-tag" aria-hidden="true">
        <svg viewBox={NAQSH_VIEWBOX} focusable="false">
          <path d={NAQSH_PATH} />
        </svg>
      </span>
      <span className="logo-word" aria-hidden="true">
        Naqsh
      </span>
    </Link>
  );
}
