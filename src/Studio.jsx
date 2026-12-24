import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Safe3D, { canWebGL } from './Safe3D';
import Flat from './Flat';
import PhotoStage, { colourPhoto, fitPhoto, photoPercent } from './PhotoStage';
import { COLORS, COLOR_NAMES, cutBackground, fileToDataUrl, printQuality, zonesFor } from './shapes';
import DesignPicker from './DesignPicker';
import { api, imgSrc } from './api';
import { useAuth } from './auth';
import { clearDraft, loadDraft, saveDraft } from './draft';
import { useHistory } from './history';

const CM_PER_UNIT = 0.27; // a size M body is about 190 garment units, or 52 cm, across

export default function Studio() {
  const { id } = useParams(),
    { user, openLogin } = useAuth(),
    [p, setP] = useState(null),
    [err, setErr] = useState('');
  useEffect(() => {
    api
      .products()
      .then((l) => setP(l.find((x) => x.id === id) || false))
      .catch((e) =>
        setErr(
          e.message === 'Failed to fetch'
            ? 'The shop server isn’t answering. Start the backend and reload this page.'
            : e.message
        )
      );
  }, [id]);
  if (err)
    return (
      <div className="wrap pad">
        <p className="err">{err}</p>
        <Link to="/">Back to the shop</Link>
      </div>
    );
  if (p === null)
    return (
      <div className="wrap pad">
        <p className="mu">Laying out the fabric…</p>
      </div>
    );
  if (!p)
    return (
      <div className="wrap pad">
        <p>This piece isn’t in the shop any more.</p>
        <Link to="/">See the collection</Link>
      </div>
    );
  return <Inner key={p.id} p={p} user={user} openLogin={openLogin} />;
}

/** The pixel size of a picture, once it has loaded. */
function usePixels(src) {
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

const sizeFor = (k) =>
  k.includes('sleeve')
    ? 44
    : k.includes('collar')
      ? 40
      : /shoulder|chest/i.test(k) && k !== 'Center chest'
        ? 56
        : 90;

function Inner({ p, user, openLogin }) {
  const nav = useNavigate(),
    pid = p.base,
    hood = pid === 'hoodie';
  const [color, setColor] = useState(COLORS.includes(p.color) ? p.color : COLORS[0]),
    [sleeve, setSleeve] = useState('short'),
    [view, setView] = useState('front'),
    [main, setMain] = useState('3d'),
    [no3d, setNo3d] = useState(() => !canWebGL()); // this device can't show 3D: the photo leads
  const [designs, setDesigns] = useState({ front: null, back: null }),
    [gallery, setGallery] = useState([]),
    [prompt, setPrompt] = useState(''),
    [msg, setMsg] = useState(''),
    [busy, setBusy] = useState(false);
  const [step, setStep] = useState('design'),
    [f, setF] = useState({ name: '', phone: '', address: '', size: 'M', qty: 1, note: '' }),
    [done, setDone] = useState(null),
    [err, setErr] = useState('');
  const fits = useRef({});
  const hist = useHistory(designs, setDesigns);
  const pixels = usePixels(designs[view]?.src);

  // the work in progress is kept in the browser: a refresh or a closed tab brings it back
  const draftKey = 'studio:' + p.id,
    [restored, setRestored] = useState(null); // null while looking, then true if a draft came back
  useEffect(() => {
    let live = true;
    loadDraft(draftKey).then((d) => {
      if (!live) return;
      if (d && d.v === 1 && (d.designs?.front || d.designs?.back)) {
        if (COLORS.includes(d.color)) setColor(d.color);
        if (d.sleeve) setSleeve(d.sleeve);
        hist.reset(d.designs);
        setGallery(d.gallery || []);
        setF((x) => ({ ...x, size: d.size || x.size, qty: d.qty || x.qty }));
        setRestored(true);
      } else setRestored(false);
    });
    return () => (live = false);
  }, [draftKey]);
  useEffect(() => {
    if (restored === null || done) return; // don't overwrite a draft before it has been read, or after the order
    const t = setTimeout(() => {
      if (designs.front || designs.back)
        saveDraft(draftKey, { v: 1, color, sleeve, designs, gallery, size: f.size, qty: f.qty });
      else clearDraft(draftKey);
    }, 500);
    return () => clearTimeout(t);
  }, [restored, done, draftKey, color, sleeve, designs, gallery, f.size, f.qty]);
  const startOver = () => {
    hist.reset({ front: null, back: null });
    setGallery([]);
    setRestored(false);
    clearDraft(draftKey);
  };
  const sl = hood ? 'full' : sleeve,
    zones = zonesFor(pid, sl, view),
    cur = designs[view],
    photoOf = (side) => (side === 'back' ? p.backImageUrl : p.imageUrl),
    photo = photoOf(view);
  useEffect(() => {
    if (!photo && main === 'photo') setMain('3d');
    else if (photo && no3d && main !== 'photo') setMain('photo');
  }, [photo, main, no3d]);

  const [pick, setPick] = useState(null); // a photo of a garment to take a design from
  const put = (patch) => setDesigns((d) => ({ ...d, [view]: { ...d[view], ...patch } }));
  const add = (src) => {
    setGallery((g) => [src, ...g.filter((x) => x !== src)].slice(0, 6));
    const z = zones.find((x) => x.k === 'Center chest' || x.k === 'Upper back') || zones[0];
    setDesigns((d) =>
      d[view]
        ? { ...d, [view]: { ...d[view], src } }
        : { ...d, [view]: { src, x: z.x, y: z.y, size: sizeFor(z.k), mode: 'print', zone: z.k } }
    );
  };
  const snap = (z) => put({ x: z.x, y: z.y, zone: z.k, size: sizeFor(z.k) });
  const move = (side, x, y) =>
    setDesigns((d) =>
      d[side] ? { ...d, [side]: { ...d[side], x, y, zone: 'Custom position' } } : d
    );
  const resize = (side, size) =>
    setDesigns((d) => (d[side] ? { ...d, [side]: { ...d[side], size } } : d));
  const emb = Object.values(designs).filter((d) => d && d.mode === 'embroidery').length;
  const unit = p.price + (sl === 'full' && p.sleeves && !hood ? 300 : 0) + 400 * emb,
    price = unit * f.qty,
    has = designs.front || designs.back;

  const gen = async () => {
    if (!user) return openLogin();
    setBusy(true);
    try {
      const r = await api.ai(prompt);
      if (!r.imageUrl)
        throw new Error('The generator sent back no picture. Try a different description.');
      // the backend answers with /uploads/... on the API server; the model always paints a background, so cut it away
      add(await cutBackground(imgSrc(r.imageUrl)));
      setMsg(r.remaining != null ? r.remaining + ' AI picture(s) left on your plan.' : '');
    } catch (e) {
      setMsg(
        e.status === 402
          ? 'You’ve used your free AI pictures. Upgrade your plan to make more.'
          : e.message
      );
    }
    setBusy(false);
  };
  const fitFor = async (side) => {
    const main = photoOf(side);
    if (!main) return null;
    const url = colourPhoto(main, color) || main; // the photo the customer actually saw
    if (fits.current[side] && fits.current[side].src === url) return fits.current[side];
    const im = await new Promise((res) => {
      const i = new Image();
      i.crossOrigin = 'anonymous';
      i.onload = () => res(i);
      i.onerror = () => res(null);
      i.src = imgSrc(url).split('#')[0];
    });
    return im ? (fits.current[side] = { ...fitPhoto(im, pid, sl, url), src: url }) : null;
  };
  const submit = async () => {
    if (!user) return openLogin();
    setErr('');
    try {
      const ds = [];
      for (const s of ['front', 'back']) {
        const d = designs[s];
        if (!d) continue;
        const ft = await fitFor(s),
          pp = ft && photoPercent(ft, d.x, d.y);
        ds.push({
          side: s,
          zone: d.zone,
          method: d.mode,
          x: d.x,
          y: d.y,
          size: d.size,
          imageUrl: d.src,
          photoX: pp ? pp.px : null,
          photoY: pp ? pp.py : null,
        });
      }
      const placed = await api.order({
          productId: p.id,
          color,
          sleeve: sl,
          size: f.size,
          qty: f.qty,
          customer: { name: f.name, phone: f.phone, address: f.address, note: f.note },
          designs: ds,
        });
      clearDraft(draftKey);
      setDone(placed);
    } catch (e) {
      setErr(e.message);
    }
  };
  if (done)
    return (
      <div className="wrap pad placed">
        <h1>Your order is in</h1>
        <p>
          Order number <b>{done.code}</b>, total Rs. {done.total.toLocaleString()}. We’ll start
          cutting once it’s confirmed.
        </p>
        <button className="btn" onClick={() => nav('/')}>
          Back to the shop
        </button>
      </div>
    );
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const sideBtns = (
    <div className="seg" role="group" aria-label="Side of the garment">
      {['front', 'back'].map((s) => (
        <button
          key={s}
          aria-pressed={view === s}
          className={view === s ? 'on' : ''}
          onClick={() => setView(s)}
        >
          {s === 'front' ? 'Front' : 'Back'}
          {designs[s] && <i className="dot" aria-label="has a design" />}
        </button>
      ))}
    </div>
  );
  return (
    <div className="studio">
      <section className="mat" aria-label="Design preview">
        <div className="mat-head">
          <Link to="/#collection" className="crumb">
            Collection
          </Link>
          <h1>{p.name}</h1>
          <div className="mat-tools">
            <div className="seg undo" role="group" aria-label="History">
              <button onClick={hist.undo} disabled={!hist.canUndo} title="Undo (Ctrl+Z)">
                Undo
              </button>
              <button onClick={hist.redo} disabled={!hist.canRedo} title="Redo (Ctrl+Shift+Z)">
                Redo
              </button>
            </div>
            {sideBtns}
          </div>
        </div>
        <div className={'views ' + (main === 'photo' && photo ? 'main-photo' : 'main-3d')}>
          <div className="v3d">
            <Safe3D
              fallback={
                <div className="flat-fallback">
                  <Flat pid={pid} color={color} sleeve={sl} side={view} design={cur} />
                  <p>3D isn’t available on this device, so this is a flat preview.</p>
                </div>
              }
              onFail={() => setNo3d(true)}
              pid={pid}
              color={color}
              sleeve={sleeve}
              view={view}
              designs={designs}
              onDrag={move}
              onResize={resize}
              onFacing={setView}
            />
            {main === 'photo' && photo && !no3d && (
              <button className="swap" onClick={() => setMain('3d')}>
                Show 3D larger
              </button>
            )}
          </div>
          {photo && (
            <div className="vphoto">
              <PhotoStage
                photo={imgSrc(photo)}
                name={p.name + ', ' + view + ' photo'}
                pid={pid}
                sleeve={sl}
                design={cur}
                onMove={(x, y) => move(view, x, y)}
                onFit={(ft) =>
                  (fits.current[view] = { ...ft, src: colourPhoto(photo, color) || photo })
                }
                color={color}
              />
              {main === '3d' && (
                <button className="swap" onClick={() => setMain('photo')}>
                  Show photo larger
                </button>
              )}
              <span className="tag-note">On the real {view}</span>
            </div>
          )}
        </div>
        <p className="mat-hint">
          {no3d
            ? cur
              ? 'Drag the picture on the photo to place it.'
              : 'Add a picture to start.'
            : cur
              ? 'Drag the picture to place it. Scroll over it to resize. Drag the fabric to turn the ' +
                p.name.toLowerCase() +
                '.'
              : 'Drag to turn the ' + p.name.toLowerCase() + '. Add a picture to start.'}
        </p>
      </section>

      <aside className="panel">
        {step === 'design' ? (
          <>
            {restored && (
              <p className="restored" role="status">
                We brought back your design from last time.{' '}
                <button className="textbtn" onClick={startOver}>
                  Start over
                </button>
              </p>
            )}
            <ol className="steps">
              <li>
                <h2>Fabric colour</h2>
                <div className="swatches">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      aria-label={COLOR_NAMES[c]}
                      aria-pressed={c === color}
                      title={COLOR_NAMES[c]}
                      className={'sw' + (c === color ? ' on' : '')}
                      style={{ '--c': c }}
                      onClick={() => setColor(c)}
                    />
                  ))}
                  <span className="swname">{COLOR_NAMES[color] || color}</span>
                </div>
                {p.sleeves && !hood && (
                  <div className="seg sm" role="group" aria-label="Sleeves">
                    <button
                      className={sleeve === 'short' ? 'on' : ''}
                      aria-pressed={sleeve === 'short'}
                      onClick={() => setSleeve('short')}
                    >
                      Short sleeves
                    </button>
                    <button
                      className={sleeve === 'full' ? 'on' : ''}
                      aria-pressed={sleeve === 'full'}
                      onClick={() => setSleeve('full')}
                    >
                      Full sleeves +Rs. 300
                    </button>
                  </div>
                )}
              </li>
              <li>
                <h2>Picture for the {view}</h2>
                <label className="drop">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const fl = e.target.files[0];
                      if (fl)
                        try {
                          setMsg('');
                          add(await fileToDataUrl(fl));
                        } catch (er) {
                          setMsg(er.message);
                        }
                      e.target.value = '';
                    }}
                  />
                  <span className="drop-main">Upload a picture</span>
                  <span className="drop-sub">PNG with a clear background works best</span>
                </label>
                <label className="drop drop-alt">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const fl = e.target.files[0];
                      if (fl)
                        try {
                          setMsg('');
                          setPick(await fileToDataUrl(fl));
                        } catch (er) {
                          setMsg(er.message);
                        }
                      e.target.value = '';
                    }}
                  />
                  <span className="drop-main">Take a design from a photo</span>
                  <span className="drop-sub">A photo of a shirt or hoodie with a design you like</span>
                </label>
                {pick && (
                  <DesignPicker
                    src={pick}
                    onClose={() => setPick(null)}
                    onUse={(png) => {
                      add(png);
                      setPick(null);
                    }}
                  />
                )}
                <label htmlFor="ai" className="lbl">
                  Or describe one for AI to draw
                </label>
                <div className="inline">
                  <input
                    id="ai"
                    placeholder="A tiger made of neon lines"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                  />
                  <button className="btn" disabled={!prompt.trim() || busy} onClick={gen}>
                    {busy ? 'Drawing…' : 'Generate'}
                  </button>
                </div>
                {msg && <p className="hint">{msg}</p>}
                {gallery.length > 0 && (
                  <div className="thumbs" role="group" aria-label="Your pictures">
                    {gallery.map((u) => (
                      <button
                        key={u}
                        aria-pressed={u === cur?.src}
                        className={u === cur?.src ? 'on' : ''}
                        onClick={() => add(u)}
                      >
                        <img src={u} alt="One of your pictures" />
                      </button>
                    ))}
                  </div>
                )}
                {cur && (
                  <button
                    className="textbtn"
                    onClick={async () => add(await cutBackground(cur.src))}
                  >
                    Remove the background
                  </button>
                )}
              </li>
              <li className={cur ? '' : 'off'}>
                <h2>Placement</h2>
                {cur ? (
                  <>
                    <div className="chips">
                      {zones.map((z) => (
                        <button
                          key={z.k}
                          className={'chip' + (cur.zone === z.k ? ' on' : '')}
                          onClick={() => snap(z)}
                        >
                          {z.k}
                        </button>
                      ))}
                    </div>
                    <label htmlFor="sz" className="lbl">
                      Size{' '}
                      <span className="mu">
                        about {Math.round(cur.size * CM_PER_UNIT)} cm on the longest side
                      </span>
                    </label>
                    <input
                      id="sz"
                      type="range"
                      min="30"
                      max="200"
                      value={cur.size}
                      onChange={(e) => put({ size: +e.target.value })}
                      aria-describedby="quality"
                    />
                    {pixels &&
                      cur.mode === 'print' &&
                      (() => {
                        const q = printQuality(Math.max(pixels.w, pixels.h), cur.size * CM_PER_UNIT);
                        if (q.level === 'good') return <p id="quality" className="quality good">Sharp at this size.</p>;
                        return (
                          <p id="quality" className={'quality ' + q.level} role="status">
                            {q.level === 'blurry'
                              ? 'This picture will look blurry at this size. '
                              : 'This picture may look a little soft at this size. '}
                            {q.sharpCm >= 4
                              ? `It prints sharp up to about ${q.sharpCm} cm, or upload a bigger version.`
                              : 'Upload a bigger version of it.'}
                            {q.sharpCm >= 4 && (
                              <button
                                className="textbtn"
                                onClick={() => put({ size: Math.max(30, Math.floor(q.sharpCm / CM_PER_UNIT)) })}
                              >
                                Make it {q.sharpCm} cm
                              </button>
                            )}
                          </p>
                        );
                      })()}
                  </>
                ) : (
                  <p className="mu">Add a picture first.</p>
                )}
              </li>
              <li className={cur ? '' : 'off'}>
                <h2>Finish</h2>
                {cur ? (
                  <>
                    <div className="finish">
                      <button
                        className={'fin print' + (cur.mode === 'print' ? ' on' : '')}
                        aria-pressed={cur.mode === 'print'}
                        onClick={() => put({ mode: 'print' })}
                      >
                        <b>Print</b>
                        <span>Smooth ink, any picture</span>
                      </button>
                      <button
                        className={'fin emb' + (cur.mode === 'embroidery' ? ' on' : '')}
                        aria-pressed={cur.mode === 'embroidery'}
                        onClick={() => put({ mode: 'embroidery' })}
                      >
                        <b>Embroidery</b>
                        <span>Raised thread, +Rs. 400</span>
                      </button>
                    </div>
                    <button
                      className="textbtn danger"
                      onClick={() => setDesigns((d) => ({ ...d, [view]: null }))}
                    >
                      Remove the {view} design
                    </button>
                  </>
                ) : (
                  <p className="mu">Print or embroidery, chosen for each side.</p>
                )}
              </li>
            </ol>
            <div className="bill">
              <div>
                <span className="mu">Total</span>
                <b>Rs. {price.toLocaleString()}</b>
              </div>
              <button className="btn" disabled={!has} onClick={() => setStep('checkout')}>
                Continue to delivery
              </button>
            </div>
          </>
        ) : (
          <div className="checkout">
            <h2>Delivery details</h2>
            <label htmlFor="n">Full name</label>
            <input id="n" autoComplete="name" value={f.name} onChange={set('name')} />
            <label htmlFor="ph">Phone</label>
            <input id="ph" autoComplete="tel" value={f.phone} onChange={set('phone')} />
            <label htmlFor="ad">Address</label>
            <textarea
              id="ad"
              rows="3"
              autoComplete="street-address"
              value={f.address}
              onChange={set('address')}
            />
            <div className="two">
              <div>
                <label htmlFor="s2">Size</label>
                <select id="s2" value={f.size} onChange={set('size')}>
                  {['S', 'M', 'L', 'XL', 'XXL'].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="q">Quantity</label>
                <input
                  id="q"
                  type="number"
                  min="1"
                  value={f.qty}
                  onChange={(e) => setF({ ...f, qty: Math.max(1, +e.target.value || 1) })}
                />
              </div>
            </div>
            <label htmlFor="nt">Note for the workshop (optional)</label>
            <input id="nt" value={f.note} onChange={set('note')} />
            {err && <p className="err">{err}</p>}
            <div className="bill">
              <div>
                <span className="mu">Total</span>
                <b>Rs. {price.toLocaleString()}</b>
              </div>
              <button className="btn" disabled={!f.name || !f.phone || !f.address} onClick={submit}>
                {user ? 'Place order' : 'Log in to place order'}
              </button>
            </div>
            <button className="textbtn" onClick={() => setStep('design')}>
              Back to the design
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
