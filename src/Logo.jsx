import { Link } from 'react-router-dom';

/** The SKThread wordmark: "SK" on a stitched woven label, then "Thread" over a running stitch. */
export default function Logo({ light = false, className = '' }) {
  return (
    <Link to="/" className={'logo' + (light ? ' light' : '') + (className ? ' ' + className : '')} aria-label="SKThread home">
      <span className="logo-tag" aria-hidden="true">
        SK
      </span>
      <span className="logo-word" aria-hidden="true">
        Thread
      </span>
    </Link>
  );
}
