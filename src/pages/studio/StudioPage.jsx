import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Safe3D, { canWebGL } from '@/components/garment/Safe3D';
import Flat from '@/components/garment/Flat';
import PhotoStage, {
  colourPhotoFitted,
  fitPhoto,
  manualFit,
  photoPercent,
} from '@/components/garment/PhotoStage';
import {
  CM_PER_UNIT,
  COLORS,
  COLOR_NAMES,
  cutBackground,
  fileToDataUrl,
  pieces,
  printQuality,
  sizeLabel,
  zonesFor,
  SLEEVE_NAMES,
  SLEEVE_STYLES,
} from '@/lib/garment/shapes';
import DesignPicker from './DesignPicker';
import Checkout from './Checkout';
import SaveDesign from './SaveDesign';
import { dataFromLayers, layersFromData, layersFromOrder } from '@/lib/design/savedDesigns';
import TextPanel from './TextPanel';
import AiPanel from './AiPanel';
import PopularPicks from './PopularPicks';
import { takeHandOver } from '@/lib/design/handoff';
import { isDark, pickPng } from '@/lib/design/picks';
import { buildMockup, previewImage, toBlob } from '@/lib/design/mockup';
import { download, loadImg, printFile } from '@/lib/design/printSheet';
import { ORDERS_OPEN } from '@/lib/plan';
import DeliverySoon from './DeliverySoon';
import { api, imgSrc, ownPath } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { clearDraft, loadDraft, saveDraft } from '@/utils/draft';
import { useHistory } from '@/hooks/useHistory';
import usePixels from '@/hooks/usePixels';
import useEmbroideryCheck from './useEmbroideryCheck';
import Icon from './SourceIcon';
import { EMPTY, MAX_LAYERS, MIN_SIZE, asLayers, newId, sizeFor, textSpot } from './layers';
import { anatomy, designBox, neckOf } from '@/lib/garment/drawing';
import FabricLoader from '@/components/FabricLoader';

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
        <FabricLoader />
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

function Inner({ p, user, openLogin }) {
  const { plan, refreshPlan, openUpgrade } = useAuth(),
    pro = plan?.plan === 'pro';
  const nav = useNavigate(),
    pid = p.base,
    hood = pid === 'hoodie';
  const [color, setColor] = useState(COLORS.includes(p.color) ? p.color : COLORS[0]),
    // start with the sleeves the product photo shows (e.g. the sleeveless women's top), so photo and 3D agree
    [sleeve, setSleeve] = useState(() => manualFit(p.imageUrl)?.sl || 'short'),
    [view, setView] = useState('front'),
    [main, setMain] = useState('3d'),
    [no3d, setNo3d] = useState(() => !canWebGL()); // this device can't show 3D: the photo leads
  const [designs, setDesigns] = useState(EMPTY),
    [sel, setSel] = useState({ front: null, back: null }), // the layer being edited on each side
    [gallery, setGallery] = useState([]),
    [msg, setMsg] = useState('');
  // the delivery page has its own address (?step=delivery), so the browser's Back button returns to the design
  const [params, setParams] = useSearchParams(),
    // while delivery is closed the same address shows "Delivery opens soon"
    step = params.get('step') === 'delivery' ? (ORDERS_OPEN ? 'checkout' : 'soon') : 'design',
    setStep = (s) => setParams(s === 'checkout' || s === 'soon' ? { step: 'delivery' } : {}),
    [f, setF] = useState({ name: '', phone: '', address: '', sizes: { M: 1 }, note: '' }),
    [done, setDone] = useState(null),
    [err, setErr] = useState('');
  const fits = useRef({});
  const hist = useHistory(designs, setDesigns);

  // the work in progress is kept in the browser: a refresh or a closed tab brings it back
  const draftKey = 'studio:' + p.id,
    [restored, setRestored] = useState(null), // null while looking, then true if a draft came back
    // the saved design or ready design this started from: { id, name, mine, status, category }
    [origin, setOrigin] = useState(null),
    [saveOpen, setSaveOpen] = useState(false);
  useEffect(() => {
    let live = true;
    // opened from Designs: a saved or ready design (?design=…) or a past order (?order=…) replaces the draft
    const fromDesign = params.get('design'),
      fromOrder = params.get('order');
    if (fromDesign || fromOrder) {
      (async () => {
        try {
          let ds, look;
          if (fromDesign) {
            const d = await api.designs.get(fromDesign);
            ds = layersFromData(d.data);
            look = d;
            setOrigin({
              id: d.id,
              name: d.name,
              mine: d.mine,
              status: d.status,
              category: d.category,
            });
          } else {
            const o = (await api.myOrders()).find((x) => x.id === fromOrder);
            if (!o) throw new Error('That order could not be found.');
            ds = layersFromOrder(o);
            look = o;
            setOrigin(null);
            // the same sizes as that order: "M" (all in one size) or "S:2, M:3"
            const sizes = o.size.includes(':')
              ? Object.fromEntries(
                  o.size
                    .split(',')
                    .map((t) => t.trim().split(':'))
                    .filter(([, n]) => +n > 0)
                    .map(([k, n]) => [k, +n])
                )
              : { [o.size]: o.qty };
            setF((x) => ({ ...x, sizes }));
          }
          if (!live) return;
          if (COLORS.includes(look.color)) setColor(look.color);
          if (look.sleeve) setSleeve(look.sleeve);
          hist.reset(ds);
          setRestored(true);
          const next = new URLSearchParams(params);
          next.delete('design');
          next.delete('order');
          setParams(next, { replace: true });
        } catch (x) {
          if (live) {
            setMsg(x.message);
            setRestored(false);
          }
        }
      })();
      return () => (live = false);
    }
    loadDraft(draftKey).then((d) => {
      if (!live) return;
      const ds = d && (d.v === 1 || d.v === 2) && asLayers(d.designs);
      if (ds && (ds.front.length || ds.back.length)) {
        if (COLORS.includes(d.color)) setColor(d.color);
        if (d.sleeve) setSleeve(d.sleeve);
        hist.reset(ds);
        setGallery(d.gallery || []);
        setOrigin(d.origin || null);
        setF((x) => ({
          ...x,
          sizes: d.sizes || (d.size ? { [d.size]: d.qty || 1 } : x.sizes), // older drafts kept one size
        }));
        setRestored(true);
      } else setRestored(false);
    });
    return () => (live = false);
  }, [draftKey]);
  useEffect(() => {
    if (restored === null || done) return; // don't overwrite a draft before it has been read, or after the order
    const t = setTimeout(() => {
      if (designs.front.length || designs.back.length)
        saveDraft(draftKey, { v: 2, color, sleeve, designs, gallery, sizes: f.sizes, origin });
      else clearDraft(draftKey);
    }, 500);
    return () => clearTimeout(t);
  }, [restored, done, draftKey, color, sleeve, designs, gallery, f.sizes, origin]);
  const startOver = () => {
    hist.reset(EMPTY);
    setGallery([]);
    setOrigin(null);
    setRestored(false);
    clearDraft(draftKey);
  };
  // sleeveless is offered on t-shirts and women's tops; full sleeves where the product allows them
  const sleeveChoices = SLEEVE_STYLES(pid).filter((k) => k !== 'full' || hood || p.sleeves),
    sl = hood
      ? 'full'
      : sleeveChoices.includes(sleeve)
        ? sleeve
        : sleeveChoices.includes('short')
          ? 'short'
          : sleeveChoices[0], // the crop tank is only made sleeveless
    zones = zonesFor(pid, sl, view),
    layers = designs[view],
    cur = layers.find((l) => l.id === sel[view]) || layers[layers.length - 1] || null,
    photoOf = (side) => (side === 'back' ? p.backImageUrl : p.imageUrl),
    photo = photoOf(view),
    photoSleeve = photo && manualFit(photo)?.sl; // the sleeves in the product photo being shown
  // the real product photo is the big view whenever a product opens; the 3D view stays one click away
  const photoFirstFor = useRef(null);
  useEffect(() => {
    if (photo && photoFirstFor.current !== p.id) {
      photoFirstFor.current = p.id;
      setMain('photo');
      return;
    }
    if (!photo && main === 'photo') setMain('3d');
    else if (photo && no3d && main !== 'photo') setMain('photo');
  }, [photo, main, no3d, p.id]);

  const [pick, setPick] = useState(null), // a photo of a garment to take a design from
    [pickMode, setPickMode] = useState(null), // how From a photo opens: null (it decides) or 'shape'
    [source, setSource] = useState(null); // the open way of adding: 'text' or 'ai'
  // a photo chosen on the homepage ("Try it with a photo") opens straight in One shape
  useEffect(() => {
    const h = takeHandOver();
    if (h) {
      setPickMode('shape');
      setPick(h);
    }
  }, []);
  const pixels = usePixels(cur?.src),
    embCheck = useEmbroideryCheck(cur);
  /** Changes one layer (the edited one unless named). */
  const edit = (side, id, patch) =>
    setDesigns((d) => ({
      ...d,
      [side]: d[side].map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  const put = (patch) => cur && edit(view, cur.id, patch);
  /** A separate action: its own undo step (see useHistory). */
  const act = (patch) => {
    hist.checkpoint();
    put(patch);
  };
  const full = layers.length >= MAX_LAYERS;
  /** A new picture goes on as a new layer, at the first placement that's still free. */
  const add = (src, extra = null, spot = null) => {
    if (!extra) setGallery((g) => [src, ...g.filter((x) => x !== src)].slice(0, 8)); // text isn't a picture to reuse
    if (full) {
      setMsg(`A side holds up to ${MAX_LAYERS} pictures. Remove one to add another.`);
      return;
    }
    hist.checkpoint();
    const taken = new Set(layers.map((l) => l.zone)),
      z = spot
        ? { k: spot.zone, x: spot.x, y: spot.y }
        : zones.find((x) => (x.k === 'Center chest' || x.k === 'Upper back') && !taken.has(x.k)) ||
          zones.find((x) => !taken.has(x.k)) ||
          zones[0],
      id = newId();
    setDesigns((d) => ({
      ...d,
      [view]: [
        ...d[view],
        {
          id,
          src,
          x: z.x,
          y: z.y,
          size: spot ? spot.size : sizeFor(z.k),
          mode: 'print',
          zone: z.k,
          ...extra,
        },
      ],
    }));
    setSel((s) => ({ ...s, [view]: id }));
  };
  /** New text: under (or above) the side's main picture when there is one, else the next free spot. */
  const addText = async (src, text) => {
    let spot = null;
    if (layers.length && !full) {
      try {
        const A = anatomy(pid, pid === 'hoodie' ? 'full' : sl),
          n = neckOf(A.d),
          top = view === 'front' ? (n.y0 + n.qy) / 2 + 16 : n.y0 + 20,
          [ti, ...ims] = await Promise.all([loadImg(src), ...layers.map((l) => loadImg(l.src))]),
          pics = layers
            .map((l, i) => ims[i] && { x: l.x, y: l.y, ...designBox(ims[i], l.size) })
            .filter(Boolean);
        if (ti) spot = textSpot(pics, ti.width / ti.height, top, A.hem - 12);
      } catch {
        spot = null;
      }
    }
    add(src, { kind: 'text', text }, spot);
  };
  /** A picture from the gallery swaps the edited layer's picture, or goes on as a new layer. */
  /** A recent picture: replaces the selected one, or goes on as a new picture. */
  const reuse = (src) => (cur ? act({ src }) : add(src));
  const remove = (id) =>
    hist.checkpoint() || setDesigns((d) => ({ ...d, [view]: d[view].filter((l) => l.id !== id) }));
  const reorder = (id, by) =>
    hist.checkpoint() ||
    setDesigns((d) => {
      const ls = [...d[view]],
        i = ls.findIndex((l) => l.id === id),
        j = i + by;
      if (i < 0 || j < 0 || j >= ls.length) return d;
      [ls[i], ls[j]] = [ls[j], ls[i]];
      return { ...d, [view]: ls };
    });
  const choose = (side, id) => setSel((s) => ({ ...s, [side]: id }));
  const snap = (z) => act({ x: z.x, y: z.y, zone: z.k, size: sizeFor(z.k) });
  const move = (side, x, y, id) => {
    const l = designs[side].find((q) => q.id === id) || designs[side][designs[side].length - 1];
    if (l) edit(side, l.id, { x, y, zone: 'Custom position' });
  };
  const resize = (side, size, id) => {
    const l = designs[side].find((q) => q.id === id) || designs[side][designs[side].length - 1];
    if (l) edit(side, l.id, { size });
  };
  const all = [...designs.front, ...designs.back],
    emb = all.filter((d) => d.mode === 'embroidery').length;
  const unit = p.price + (sl === 'full' && p.sleeves && !hood ? 300 : 0) + 400 * emb,
    qty = pieces(f.sizes),
    price = unit * qty,
    has = all.length > 0;

  // a picture of the design to keep, or to send to friends before buying
  const [saving, setSaving] = useState(false),
    [saveNote, setSaveNote] = useState(null), // { text, upgrade } after saving an image, shown under the tools
    canShare = typeof navigator !== 'undefined' && !!navigator.canShare;
  /** Pro: each side's pictures at their real size on a transparent background, ready for any printer. */
  const printFiles = async () => {
    if (!pro) return openUpgrade('plans');
    setSaving(true);
    try {
      let n = 0;
      for (const side of ['front', 'back']) {
        const items = [];
        for (const l of designs[side]) items.push({ l, img: await loadImg(l.src) });
        for (const mode of ['print', 'embroidery']) {
          const c = printFile(items, mode);
          if (!c) continue;
          download(c, `${p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${side}-${mode}.png`);
          n++;
        }
      }
      setMsg(n ? `Saved ${n} print file${n > 1 ? 's' : ''}.` : 'Add a picture first.');
    } catch (e) {
      setMsg('The print files weren’t made: ' + e.message);
    }
    setSaving(false);
  };
  /**
   * Whether this image may be saved without the Naqsh mark: always on Pro; a free account's first few (counted by
   * the server); never when not signed in. Returns { clean, note } where note tells the customer what happened.
   */
  const cleanOrNot = async () => {
    if (pro) return { clean: true, note: '' };
    if (!user)
      return { clean: false, note: 'Sign in to save your first images without the Naqsh mark.' };
    try {
      const r = await api.cleanImage();
      refreshPlan();
      if (!r.clean)
        return { clean: false, note: 'Saved with the Naqsh mark. Get Pro for clean images.' };
      return {
        clean: true,
        note:
          r.left > 0
            ? `Saved without the mark. ${r.left} clean image${r.left === 1 ? '' : 's'} left on the free plan.`
            : 'That was your last clean image on the free plan. Next ones carry the Naqsh mark.',
      };
    } catch {
      return { clean: false, note: '' }; // the server can't be reached: keep the mark, still save the picture
    }
  };
  const mockup = async (share) => {
    setSaving(true);
    try {
      const { clean, note } = await cleanOrNot();
      const c = await buildMockup({
        name: p.name,
        pid,
        sleeve: sl,
        color,
        designs,
        photos: { front: p.imageUrl, back: p.backImageUrl },
        // Pro's pictures are larger; free accounts' carry a light Naqsh mark once their clean ones are used
        mark: !clean,
        height: pro ? 1600 : 1100,
      });
      const blob = c && (await toBlob(c));
      if (!blob) throw new Error('Add a picture first.');
      const file = new File(
        [blob],
        p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-design.jpg',
        {
          type: 'image/jpeg',
        }
      );
      if (share && navigator.canShare && navigator.canShare({ files: [file] }))
        await navigator.share({
          files: [file],
          title: p.name,
          text: 'My design for the ' + p.name,
        });
      else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      }
      if (note) {
        setSaveNote({ text: note, upgrade: !clean && !!user });
        setTimeout(() => setSaveNote(null), 8000);
      }
    } catch (e) {
      if (e.name !== 'AbortError') setMsg('The image could not be made. ' + e.message);
    }
    setSaving(false);
  };

  // a popular pick on the garment follows the fabric: its dark-fabric picture on dark colours, its own on light ones
  const darkFabric = isDark(color);
  useEffect(() => {
    let live = true;
    (async () => {
      const swaps = {};
      for (const side of ['front', 'back'])
        for (const l of designs[side])
          if (l.pick?.dark) {
            const want = darkFabric ? l.pick.dark : l.pick.light;
            if (l.pickOn !== want) {
              try {
                swaps[l.id] = { src: await pickPng(want), pickOn: want };
              } catch {
                // keep the picture it has
              }
            }
          }
      if (!live || !Object.keys(swaps).length) return;
      setDesigns((d) => ({
        front: d.front.map((l) => (swaps[l.id] ? { ...l, ...swaps[l.id] } : l)),
        back: d.back.map((l) => (swaps[l.id] ? { ...l, ...swaps[l.id] } : l)),
      }));
    })();
    return () => {
      live = false;
    };
    // only when the fabric turns light or dark: the layers are read as they are then
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [darkFabric]);

  /** Draw with AI: makes the picture, cuts its background away and adds it. Null when the customer must log in. */
  const gen = async (prompt) => {
    if (!user) {
      openLogin();
      return null;
    }
    try {
      const r = await api.ai(prompt);
      if (!r.imageUrl)
        throw new Error('The generator sent back no picture. Try a different description.');
      // the backend answers with /uploads/... on the API server; the model always paints a background, so cut it away
      const src = await cutBackground(imgSrc(r.imageUrl));
      add(src);
      setMsg('');
      refreshPlan();
      return { src, remaining: r.remaining };
    } catch (e) {
      if (e.status === 402) openUpgrade('ai');
      throw new Error(e.message);
    }
  };
  const fitFor = async (side) => {
    const main = photoOf(side);
    if (!main) return null;
    const url = colourPhotoFitted(main, color) || main; // the photo the customer actually saw, with its fit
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
        const ft = designs[s].length ? await fitFor(s) : null;
        for (const d of designs[s]) {
          const pp = ft && photoPercent(ft, d.x, d.y);
          ds.push({
            side: s,
            zone: d.zone,
            method: d.mode,
            x: d.x,
            y: d.y,
            size: d.size,
            imageUrl: ownPath(d.src),
            photoX: pp ? pp.px : null,
            photoY: pp ? pp.py : null,
          });
        }
      }
      const placed = await api.order({
        productId: p.id,
        color,
        sleeve: sl,
        size: sizeLabel(f.sizes),
        qty,
        customer: { name: f.name, phone: f.phone, address: f.address, note: f.note },
        designs: ds,
        // counted as an order from that ready design, so the gallery can show the most ordered first
        designId: origin && origin.status === 'published' ? origin.id : null,
      });
      clearDraft(draftKey);
      setDone(placed);
    } catch (e) {
      setErr(e.message);
    }
  };
  if (done)
    return (
      <div className="co placed">
        <div className="co-top">
          <span />
          <ol className="co-steps" aria-label="Order steps">
            <li className="done">Design</li>
            <li className="done">Delivery</li>
            <li className="now done" aria-current="step">
              Done
            </li>
          </ol>
        </div>
        <div className="co-done">
          <h1>Your order is in</h1>
          <p className="co-code">
            Order number <b>{done.code}</b>
          </p>
          <p>
            Total Rs. {done.total.toLocaleString()} for {qty} piece{qty > 1 ? 's' : ''} of the{' '}
            {p.name}. We’ll start cutting once it’s confirmed, and we’ll use {f.phone} if we need
            you.
          </p>
          <div className="row">
            <button className="btn" onClick={() => nav('/')}>
              Back to the shop
            </button>
          </div>
        </div>
      </div>
    );
  if (step === 'soon')
    return (
      <DeliverySoon
        onBack={() => {
          setStep('design');
          window.scrollTo(0, 0);
        }}
      />
    );
  if (step === 'checkout') {
    // after a refresh the design comes back from the draft first; with nothing to order, go back to the studio
    if (restored === null) return <div className="wrap pad mu">Loading your design…</div>;
    // and while shirt orders are paused, the delivery page isn't open
    if (!has || !ORDERS_OPEN) {
      setTimeout(() => setStep('design'));
      return null;
    }
    return (
      <Checkout
        p={p}
        pid={pid}
        color={color}
        sleeve={sl}
        designs={designs}
        f={f}
        setF={setF}
        unit={unit}
        qty={qty}
        emb={emb}
        fullExtra={sl === 'full' && p.sleeves && !hood ? 300 : 0}
        user={user}
        err={err}
        onSubmit={submit}
        onBack={() => setStep('design')}
        photos={{ front: p.imageUrl, back: p.backImageUrl }}
      />
    );
  }
  // what a saved design keeps, with a small picture of it for the gallery and My designs
  const buildSave = async () => ({
    productId: p.id,
    color,
    sleeve: sl,
    data: dataFromLayers(designs),
    preview: await previewImage({
      pid,
      sleeve: sl,
      color,
      designs,
      photos: { front: p.imageUrl, back: p.backImageUrl },
    }),
  });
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
          {designs[s].length > 0 && <i className="dot" aria-label="has a design" />}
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
            <div className="seg undo" role="group" aria-label="Save or share">
              <button onClick={() => mockup(false)} disabled={!has || saving}>
                {saving ? 'Making image…' : 'Save image'}
              </button>
              {canShare && (
                <button onClick={() => mockup(true)} disabled={!has || saving}>
                  Share
                </button>
              )}
              <button onClick={() => (user ? setSaveOpen(true) : openLogin())} disabled={!has}>
                {origin?.mine ? 'Save' : 'Save design'}
              </button>
              {user && (
                <button
                  onClick={printFiles}
                  disabled={!has || saving}
                  title="Your pictures at their real size, ready for any printer"
                >
                  Print files {!pro && <span className="pro-badge">Pro</span>}
                </button>
              )}
            </div>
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
          {saveNote && (
            <p className="save-note" role="status">
              {saveNote.text}
              {saveNote.upgrade && (
                <button className="textbtn light" onClick={() => openUpgrade('plans')}>
                  Get Pro
                </button>
              )}
            </p>
          )}
        </div>
        <div
          className={'views ' + (main === 'photo' && photo ? 'main-photo' : 'main-3d')}
          // the preview isn't saved by right-click or by dragging it out: Save image makes the proper picture
          onContextMenu={(e) => {
            e.preventDefault();
            setSaveNote({
              text: 'To keep your design, use Save image at the top.',
              upgrade: false,
            });
            setTimeout(() => setSaveNote(null), 5000);
          }}
          onDragStart={(e) => e.target.tagName === 'IMG' && e.preventDefault()}
        >
          <div className="v3d">
            <Safe3D
              fallback={
                <div className="flat-fallback">
                  <Flat pid={pid} color={color} sleeve={sl} side={view} design={layers} />
                  <p>3D isn’t available on this device, so this is a flat preview.</p>
                </div>
              }
              onFail={() => setNo3d(true)}
              pid={pid}
              color={color}
              sleeve={sl}
              view={view}
              designs={designs}
              onDrag={move}
              onResize={resize}
              onPick={choose}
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
                design={layers}
                onMove={(x, y, id) => move(view, x, y, id)}
                onPick={(id) => choose(view, id)}
                onFit={(ft) =>
                  (fits.current[view] = { ...ft, src: colourPhotoFitted(photo, color) || photo })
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
        {photoSleeve && photoSleeve !== sl && !hood && (
          <p className="mat-hint sleeve-note">
            The photo shows the {SLEEVE_NAMES[photoSleeve].toLowerCase()} version. The 3D view shows
            your choice: {SLEEVE_NAMES[sl].toLowerCase()}.
          </p>
        )}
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
        {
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
                {sleeveChoices.length > 1 && (
                  <div className="seg sm" role="group" aria-label="Sleeves">
                    {sleeveChoices.map((k) => (
                      <button
                        key={k}
                        className={sl === k ? 'on' : ''}
                        aria-pressed={sl === k}
                        onClick={() => setSleeve(k)}
                      >
                        {SLEEVE_NAMES[k]}
                        {k === 'full' ? ' +Rs. 300' : ''}
                      </button>
                    ))}
                  </div>
                )}
              </li>
              <li>
                <h2>Add to the {view}</h2>
                <div className="sources" role="group" aria-label={'Ways to add to the ' + view}>
                  <label className={'source' + (full ? ' off' : '')}>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={full}
                      onChange={async (e) => {
                        const fl = e.target.files[0];
                        if (fl)
                          try {
                            setMsg('');
                            setSource(null);
                            add(await fileToDataUrl(fl));
                          } catch (er) {
                            setMsg(er.message);
                          }
                        e.target.value = '';
                      }}
                    />
                    <Icon k="upload" />
                    <b>Upload</b>
                    <span>Your picture or logo</span>
                  </label>
                  <label className={'source' + (full ? ' off' : '')}>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={full}
                      onChange={async (e) => {
                        const fl = e.target.files[0];
                        if (fl)
                          try {
                            setMsg('');
                            setSource(null);
                            setPickMode(null);
                            setPick(await fileToDataUrl(fl));
                          } catch (er) {
                            setMsg(er.message);
                          }
                        e.target.value = '';
                      }}
                    />
                    <Icon k="photo" />
                    <b>From a photo</b>
                    <span>Cut out a logo, a pet or a person</span>
                  </label>
                  <button
                    className={'source' + (source === 'text' ? ' on' : '')}
                    aria-expanded={source === 'text'}
                    onClick={() => setSource((v) => (v === 'text' ? null : 'text'))}
                  >
                    <Icon k="text" />
                    <b>Text</b>
                    <span>Names, numbers, words</span>
                  </button>
                  <button
                    className={'source' + (source === 'ai' ? ' on' : '')}
                    aria-expanded={source === 'ai'}
                    onClick={() => setSource((v) => (v === 'ai' ? null : 'ai'))}
                  >
                    <Icon k="ai" />
                    <b>Draw with AI</b>
                    <span>Describe it in words</span>
                  </button>
                  <label className={'source wide' + (full ? ' off' : '')}>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={full}
                      aria-label="One shape: take one flower or motif from a photo of any print"
                      onChange={async (e) => {
                        const fl = e.target.files[0];
                        if (fl)
                          try {
                            setMsg('');
                            setSource(null);
                            setPickMode('shape');
                            setPick(await fileToDataUrl(fl));
                          } catch (er) {
                            setMsg(er.message);
                          }
                        e.target.value = '';
                      }}
                    />
                    <Icon k="shape" />
                    <b>
                      One shape <span className="new-badge">New</span>
                    </b>
                    <span>
                      Photograph a dupatta, cushion or mug, tap one flower or motif, and it goes on
                      your shirt
                    </span>
                  </label>
                </div>
                {full && (
                  <p className="hint small">
                    The {view} holds {MAX_LAYERS} pictures, the most it can. Remove one to add
                    another.
                  </p>
                )}
                {source === 'text' && (
                  <div className="source-body">
                    <TextPanel
                      layer={cur}
                      fabric={color}
                      user={user}
                      openLogin={openLogin}
                      disabled={full}
                      onAdd={(text, src) => addText(src, text)}
                      onChange={(text, src) => put({ src, text })}
                    />
                  </div>
                )}
                {source === 'ai' && (
                  <div className="source-body">
                    <AiPanel
                      onDraw={gen}
                      disabled={full}
                      side={view}
                      allowance={plan?.ai}
                      pro={pro}
                      onUpgrade={() => openUpgrade('ai')}
                    />
                  </div>
                )}
                <PopularPicks onAdd={add} disabled={full} fabric={color} />
                {saveOpen && user && (
                  <SaveDesign
                    user={user}
                    origin={origin}
                    defaultName={p.name + ' design'}
                    build={buildSave}
                    allowance={plan?.designs}
                    onLimit={() => {
                      setSaveOpen(false);
                      openUpgrade('designs');
                    }}
                    onSaved={(d) => {
                      refreshPlan();
                      setOrigin({
                        id: d.id,
                        name: d.name,
                        mine: true,
                        status: d.status,
                        category: d.category,
                      });
                    }}
                    onClose={() => setSaveOpen(false)}
                  />
                )}
                {pick && (
                  <DesignPicker
                    src={pick}
                    startMode={pickMode}
                    onClose={() => setPick(null)}
                    onUse={(png) => {
                      add(png);
                      setPick(null);
                    }}
                  />
                )}
                {msg && <p className="hint">{msg}</p>}
                {gallery.length > 0 && (
                  <>
                    <p className="lbl recent-lbl">Your recent pictures</p>
                    <div className="thumbs" role="group" aria-label="Your recent pictures">
                      {gallery.map((u) => (
                        <button
                          key={u}
                          aria-pressed={u === cur?.src}
                          className={u === cur?.src ? 'on' : ''}
                          onClick={() => reuse(u)}
                          title={cur ? 'Use instead of the selected picture' : 'Add to the ' + view}
                        >
                          <img src={u} alt="One of your pictures" />
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </li>
              <li className={cur ? '' : 'off'}>
                <h2>Edit the selected picture</h2>
                {!cur ? (
                  <p className="mu">
                    Pictures you add to the {view} show here. You can put up to {MAX_LAYERS} on each
                    side.
                  </p>
                ) : (
                  <div className="editor">
                    <div className="layer-row" role="group" aria-label={'Pictures on the ' + view}>
                      {layers.map((l, i) => (
                        <button
                          key={l.id}
                          className={'layer' + (l.id === cur.id ? ' on' : '')}
                          aria-pressed={l.id === cur.id}
                          aria-label={'Select picture ' + (i + 1) + ', ' + l.zone}
                          onClick={() => {
                            choose(view, l.id);
                            if (l.kind === 'text') setSource('text');
                          }}
                        >
                          <img src={l.src} alt="" />
                          <span>{i + 1}</span>
                        </button>
                      ))}
                    </div>
                    {layers.length > 1 && (
                      <p className="hint small">
                        Higher numbers sit on top. You can also tap a picture on the garment.
                      </p>
                    )}

                    <h3>Where</h3>
                    <div className="chips">
                      {zones.map((z) => (
                        <button
                          key={z.k}
                          className={'chip' + (cur.zone === z.k ? ' on' : '')}
                          aria-pressed={cur.zone === z.k}
                          onClick={() => snap(z)}
                        >
                          {z.k}
                        </button>
                      ))}
                    </div>
                    <p className="hint small">Or drag it on the garment.</p>

                    <h3>
                      <label htmlFor="sz">Size</label>{' '}
                      <span className="mu">
                        about {Math.round(cur.size * CM_PER_UNIT)} cm on the longest side
                      </span>
                    </h3>
                    <input
                      id="sz"
                      type="range"
                      min={MIN_SIZE}
                      max="200"
                      value={cur.size}
                      onChange={(e) => put({ size: +e.target.value })}
                      aria-describedby="quality"
                    />
                    {pixels &&
                      cur.mode === 'print' &&
                      (() => {
                        const q = printQuality(
                          Math.max(pixels.w, pixels.h),
                          cur.size * CM_PER_UNIT
                        );
                        if (q.level === 'good')
                          return (
                            <p id="quality" className="quality good">
                              Sharp at this size.
                            </p>
                          );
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
                                onClick={() =>
                                  put({
                                    size: Math.max(MIN_SIZE, Math.floor(q.sharpCm / CM_PER_UNIT)),
                                  })
                                }
                              >
                                Make it {q.sharpCm} cm
                              </button>
                            )}
                          </p>
                        );
                      })()}

                    <h3>Finish</h3>
                    <div className="finish">
                      <button
                        className={'fin print' + (cur.mode === 'print' ? ' on' : '')}
                        aria-pressed={cur.mode === 'print'}
                        onClick={() => act({ mode: 'print' })}
                      >
                        <b>Print</b>
                        <span>Smooth ink, any picture</span>
                      </button>
                      <button
                        className={'fin emb' + (cur.mode === 'embroidery' ? ' on' : '')}
                        aria-pressed={cur.mode === 'embroidery'}
                        onClick={() => act({ mode: 'embroidery' })}
                      >
                        <b>Embroidery</b>
                        <span>Raised thread, +Rs. 400</span>
                      </button>
                    </div>
                    {cur.mode === 'embroidery' && embCheck && (
                      <div
                        className={'quality embcheck ' + (embCheck.issues.length ? 'soft' : 'good')}
                        role="status"
                      >
                        {!embCheck.issues.length ? (
                          <p>Good for embroidery at this size.</p>
                        ) : (
                          <>
                            <ul>
                              {embCheck.issues.map((i) => (
                                <li key={i.k}>{i.msg}</li>
                              ))}
                            </ul>
                            <div className="embfix">
                              {(() => {
                                const cm = Math.max(0, ...embCheck.issues.map((i) => i.cm || 0));
                                return (
                                  cm > Math.round(cur.size * CM_PER_UNIT) && (
                                    <button
                                      className="textbtn"
                                      onClick={() =>
                                        act({ size: Math.min(200, Math.ceil(cm / CM_PER_UNIT)) })
                                      }
                                    >
                                      Make it {cm} cm
                                    </button>
                                  )
                                );
                              })()}
                              <button className="textbtn" onClick={() => act({ mode: 'print' })}>
                                Use print instead
                              </button>
                            </div>
                            <p className="hint small">
                              You can still order it embroidered; the workshop checks it before
                              stitching.
                            </p>
                          </>
                        )}
                      </div>
                    )}

                    <div className="editor-actions">
                      {cur.kind !== 'text' && (
                        <button
                          className="chip"
                          onClick={async () => {
                            const out = await cutBackground(cur.src);
                            setGallery((g) => [out, ...g.filter((x) => x !== out)].slice(0, 8));
                            act({ src: out });
                          }}
                        >
                          Remove background
                        </button>
                      )}
                      {layers.length > 1 && (
                        <>
                          <button
                            className="chip"
                            disabled={layers[layers.length - 1].id === cur.id}
                            onClick={() => reorder(cur.id, 1)}
                          >
                            Bring forward
                          </button>
                          <button
                            className="chip"
                            disabled={layers[0].id === cur.id}
                            onClick={() => reorder(cur.id, -1)}
                          >
                            Send back
                          </button>
                        </>
                      )}
                      <button className="chip danger" onClick={() => remove(cur.id)}>
                        Remove picture
                      </button>
                    </div>
                  </div>
                )}
              </li>
            </ol>
            <div className="bill">
              <div>
                <span className="mu">Total</span>
                <b>Rs. {price.toLocaleString()}</b>
              </div>
              <button
                className="btn"
                disabled={!has}
                onClick={() => setStep(ORDERS_OPEN ? 'checkout' : 'soon')}
              >
                Continue to delivery
              </button>
            </div>
          </>
        }
      </aside>
    </div>
  );
}
