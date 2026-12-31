import { useState } from 'react';
import Flat from '@/components/garment/Flat';
import { imgSrc } from '@/api/client';

/** A garment card that leans toward the pointer, like picking a shirt off the rail. */
export default function ProductCard({ p, open }) {
  // the drawn garment shows until the photo arrives (the server can take a minute to wake)
  const [shown, setShown] = useState(false);
  const tilt = (e) => {
    const r = e.currentTarget.getBoundingClientRect(),
      x = (e.clientX - r.left) / r.width - 0.5,
      y = (e.clientY - r.top) / r.height - 0.5;
    e.currentTarget.style.setProperty('--ry', x * 10 + 'deg');
    e.currentTarget.style.setProperty('--rx', -y * 8 + 'deg');
  };
  const reset = (e) => {
    e.currentTarget.style.setProperty('--ry', '0deg');
    e.currentTarget.style.setProperty('--rx', '0deg');
  };
  return (
    <button className="pcard" onClick={open} onPointerMove={tilt} onPointerLeave={reset}>
      <span className="pic">
        {!shown && <Flat pid={p.base} color={p.color} />}
        {p.imageUrl && (
          <img
            src={imgSrc(p.imageUrl)}
            alt=""
            className={shown ? 'in' : 'wait'}
            onLoad={() => setShown(true)}
          />
        )}
      </span>
      <span className="meta">
        <span className="pname">{p.name}</span>
        <span className="mu">{p.section}</span>
      </span>
      <span className="swing" aria-label={'Rs. ' + Number(p.price).toLocaleString()}>
        <i aria-hidden="true" />
        Rs. {Number(p.price).toLocaleString()}
      </span>
    </button>
  );
}
