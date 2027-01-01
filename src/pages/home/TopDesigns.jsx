import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, imgSrc } from '@/api/client';
import { useGallery } from '@/api/shopData';
import { useAuth } from '@/auth/AuthContext';
import { recall, remember } from '@/utils/cache';

/**
 * Top designs: the gallery's most-ordered ready designs, in a row that scrolls sideways (swipe, arrows, or the
 * tape-measure bar under it). Hidden until there are designs to show.
 * The admin also gets Remove from website on each card; removed designs wait in Admin → Designs, where they
 * can be approved again or deleted.
 */
export default function TopDesigns({ onReady }) {
  const { user } = useAuth(),
    admin = user?.role === 'admin',
    [sure, setSure] = useState(''), // the card whose Remove is waiting for a second click
    [note, setNote] = useState('');
  // last visit's top designs show at once; while there are none yet, a row of grey cards keeps the space
  const [list, setList] = useState(() => recall('top-designs')),
    row = useRef(null),
    tape = useRef(null),
    // where the row is scrolled to: the visible share and its start, as fractions of the whole row
    [view, setView] = useState({ size: 1, at: 0 }),
    edge = { start: view.at < 0.01, end: view.at + view.size > 0.99 };
  const [all, galleryErr] = useGallery(user?.id);
  useEffect(() => {
    if (all) {
      const top = all.slice(0, 12);
      setList(top);
      remember('top-designs', top);
    } else if (galleryErr) setList((l) => l || []);
  }, [all, galleryErr]);
  useEffect(() => {
    if (list) onReady?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!list]);
  const look = () => {
    const r = row.current;
    if (r) setView({ size: r.clientWidth / r.scrollWidth, at: r.scrollLeft / r.scrollWidth });
  };
  useEffect(() => {
    look();
    window.addEventListener('resize', look);
    return () => window.removeEventListener('resize', look);
  }, [list]);
  // the tape measure: drag its yellow part, or press anywhere on it, to scroll the row there
  const fromTape = (e, grab) => {
    const t = tape.current.getBoundingClientRect(),
      r = row.current,
      f = (e.clientX - t.left) / t.width - grab;
    r.scrollLeft = Math.max(0, Math.min(1 - view.size, f)) * r.scrollWidth;
  };
  const tapeDown = (e) => {
    const t = tape.current.getBoundingClientRect(),
      f = (e.clientX - t.left) / t.width,
      on = f >= view.at && f <= view.at + view.size,
      grab = on ? f - view.at : view.size / 2; // keep the point under the finger where it was grabbed
    const r = row.current;
    r.style.scrollSnapType = 'none'; // follow the finger exactly; snap again on release
    r.style.scrollBehavior = 'auto';
    fromTape(e, grab);
    const move = (ev) => fromTape(ev, grab),
      up = () => {
        r.style.scrollSnapType = '';
        r.style.scrollBehavior = '';
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const tapeKey = (e) => {
    const k = { ArrowLeft: -1, ArrowRight: 1, PageUp: -1, PageDown: 1 }[e.key];
    if (k) {
      e.preventDefault();
      step(k);
    }
  };
  const step = (dir) => {
    const r = row.current;
    if (!r) return;
    const card = r.querySelector('.tcard'),
      by = card ? card.offsetWidth + 18 : r.clientWidth * 0.8;
    r.scrollBy({
      left: dir * by * Math.max(1, Math.floor(r.clientWidth / by) - 1),
      behavior: 'smooth',
    });
  };
  const remove = async (d) => {
    setSure('');
    try {
      await api.admin.review(d.id, { status: 'rejected' });
      setList((l) => l.filter((x) => x.id !== d.id));
      setNote(`“${d.name}” is off the website. To show it again, approve it in Admin → Designs.`);
    } catch (e) {
      setNote(e.message);
    }
  };
  if (!list)
    return (
      <section className="wrap sec tops" aria-label="Top designs, loading" aria-busy="true">
        <div className="tops-head">
          <div>
            <h2>Top designs</h2>
            <p className="sub">The designs people order most. Start from one and make it yours.</p>
          </div>
        </div>
        <div className="tops-row tops-skel" aria-hidden="true">
          {[0, 1, 2, 3].map((k) => (
            <div key={k} className="tcard">
              <div className="skel" />
              <div className="tskel-body" />
            </div>
          ))}
        </div>
      </section>
    );
  if (!list.length && !note) return null;
  return (
    <section id="top-designs" className="wrap sec tops" aria-labelledby="tops-h">
      <div className="tops-head">
        <div>
          <h2 id="tops-h">Top designs</h2>
          <p className="sub">The designs people order most. Start from one and make it yours.</p>
        </div>
        <div className="tops-nav">
          <button
            type="button"
            aria-label="Earlier designs"
            disabled={edge.start}
            onClick={() => step(-1)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <button
            type="button"
            aria-label="More designs"
            disabled={edge.end}
            onClick={() => step(1)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
          <Link to="/designs" className="textbtn">
            See all designs
          </Link>
        </div>
      </div>
      {note && (
        <p className="tops-note" role="status">
          {note}{' '}
          <Link to="/admin" className="textbtn">
            Admin → Designs
          </Link>
        </p>
      )}
      <ol
        className="tops-row"
        id="top-designs-row"
        ref={row}
        onScroll={look}
        tabIndex={0}
        aria-label="Top designs, scroll sideways"
      >
        {list.map((d, i) => (
          <li key={d.id} className="tcard">
            <Link to={`/design/${d.product_id}?design=${d.id}`} className="tlink">
              <div className="tprev">
                {d.preview_url ? (
                  <img
                    src={imgSrc(d.preview_url)}
                    alt={`${d.name} on the ${d.product_name}`}
                    loading="lazy"
                  />
                ) : null}
                <span className="trank" aria-label={'Number ' + (i + 1)}>
                  {i + 1}
                </span>
              </div>
              <div className="tbody">
                <h3>{d.name}</h3>
                <p className="mu">
                  {d.product_name}
                  {d.uses > 0 ? `, ordered ${d.uses} time${d.uses > 1 ? 's' : ''}` : ''}
                </p>
                <span className="tuse">Use this design</span>
              </div>
            </Link>
            {admin &&
              (sure === d.id ? (
                <div className="tadmin" role="group" aria-label={'Remove ' + d.name + '?'}>
                  <span>Remove from website?</span>
                  <button type="button" className="danger" onClick={() => remove(d)}>
                    Remove
                  </button>
                  <button type="button" onClick={() => setSure('')}>
                    Keep
                  </button>
                </div>
              ) : (
                <div className="tadmin">
                  <button type="button" className="danger" onClick={() => setSure(d.id)}>
                    Remove from website
                  </button>
                </div>
              ))}
          </li>
        ))}
      </ol>
      {view.size < 0.999 && (
        <div
          className="tops-tape"
          ref={tape}
          role="scrollbar"
          aria-label="Scroll the top designs"
          aria-controls="top-designs-row"
          aria-orientation="horizontal"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round((view.at / Math.max(0.001, 1 - view.size)) * 100)}
          tabIndex={0}
          onPointerDown={tapeDown}
          onKeyDown={tapeKey}
        >
          <span
            className="tops-thumb"
            style={{ left: view.at * 100 + '%', width: view.size * 100 + '%' }}
          />
        </div>
      )}
    </section>
  );
}
