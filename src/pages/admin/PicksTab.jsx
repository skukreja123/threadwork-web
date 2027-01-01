import { useState } from 'react';
import { api, imgSrc } from '@/api/client';
import { shopChanged, useAdmin } from '@/api/adminData';
import { setShared } from '@/api/shared';
import { cutBackground } from '@/lib/garment/shapes';
import { TOPICS } from '@/lib/design/picks';

/*
  Admin: the Picks tab. The ready-made pictures in the studio's Popular picks: add, edit, hide, reorder, delete.
  Each pick has a picture and, if its dark parts would disappear on black fabric, a second picture for dark fabric.
*/
const EMPTY = {
  name: '',
  topic: 'Smileys',
  kind: 'embroidery',
  image_url: '',
  dark_image_url: '',
  active: true,
};

/** Uploads a picture, first removing a plain background around it (white from ChatGPT, say) if asked. */
async function uploadPicture(file, cut) {
  if (!cut) return (await api.admin.upload(file)).url;
  const local = URL.createObjectURL(file);
  try {
    const png = await cutBackground(local),
      blob = await (await fetch(png)).blob();
    return (await api.admin.upload(new File([blob], 'pick.png', { type: 'image/png' }))).url;
  } finally {
    URL.revokeObjectURL(local);
  }
}

/** One picture of a pick: upload it, and see it on white and on black fabric. */
function PictureField({ label, help, value, onChange, onError, optional }) {
  const [cut, setCut] = useState(true),
    [busy, setBusy] = useState(false);
  return (
    <div className="pk-field">
      <p className="lbl">{label}</p>
      <p className="mu small">{help}</p>
      <div className="pk-up">
        <label className="btn ghost sm pk-file">
          {busy ? 'Uploading…' : value ? 'Change picture' : 'Upload picture'}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy}
            onChange={async (e) => {
              const f = e.target.files[0];
              e.target.value = '';
              if (!f) return;
              setBusy(true);
              try {
                onChange(await uploadPicture(f, cut));
                onError('');
              } catch (x) {
                onError(x.message);
              }
              setBusy(false);
            }}
          />
        </label>
        <label className="pk-cut">
          <input type="checkbox" checked={cut} onChange={(e) => setCut(e.target.checked)} />
          Remove the plain background
        </label>
        {optional && value && (
          <button type="button" className="textbtn danger" onClick={() => onChange('')}>
            Remove
          </button>
        )}
      </div>
      {value && (
        <div className="pk-previews">
          <span className="pk-prev light" title="On white fabric">
            <img src={imgSrc(value)} alt={label + ' on white fabric'} />
          </span>
          <span className="pk-prev dark" title="On black fabric">
            <img src={imgSrc(value)} alt={label + ' on black fabric'} />
          </span>
        </div>
      )}
    </div>
  );
}

/** Add a pick, or edit one. */
function PickForm({ start, onSaved, onCancel }) {
  const [f, setF] = useState(start || EMPTY),
    [err, setErr] = useState(''),
    [busy, setBusy] = useState(false);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const save = async (e) => {
    e.preventDefault();
    if (!f.image_url) return setErr('Upload the picture first.');
    setBusy(true);
    setErr('');
    try {
      const body = { ...f, name: f.name.trim(), dark_image_url: f.dark_image_url || null };
      await (start?.id ? api.admin.savePick(start.id, body) : api.admin.addPick(body));
      onSaved();
    } catch (x) {
      setErr(x.message);
    }
    setBusy(false);
  };
  return (
    <form className="apanel pk-form" onSubmit={save}>
      <h3>{start?.id ? 'Edit ' + start.name : 'Add a pick'}</h3>
      <div className="pk-row">
        <label>
          Name
          <input
            required
            maxLength={40}
            value={f.name}
            onChange={(e) => set('name')(e.target.value)}
            placeholder="Butterfly"
          />
        </label>
        <label>
          Topic
          <select value={f.topic} onChange={(e) => set('topic')(e.target.value)}>
            {TOPICS.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="pk-kind">
        <legend className="lbl">Made for</legend>
        {[
          ['embroidery', 'Embroidery', 'Flat colours, thick lines; goes on as embroidery'],
          ['print', 'Print', 'Gradients, fine detail, photos'],
        ].map(([k, l, d]) => (
          <label key={k} className={f.kind === k ? 'on' : ''}>
            <input
              type="radio"
              name="pk-kind"
              value={k}
              checked={f.kind === k}
              onChange={() => set('kind')(k)}
            />
            <b>{l}</b>
            <span>{d}</span>
          </label>
        ))}
      </fieldset>
      <PictureField
        label="Picture"
        help="PNG, JPG or WebP, square, at least 800 px. A plain white background is removed for you."
        value={f.image_url}
        onChange={set('image_url')}
        onError={setErr}
      />
      <PictureField
        label="Picture for dark fabric (optional)"
        help="Only if its dark lines disappear on black: the same picture with white outlines. Shown on black and other dark fabric."
        value={f.dark_image_url}
        onChange={set('dark_image_url')}
        onError={setErr}
        optional
      />
      <label className="pk-check">
        <input
          type="checkbox"
          checked={f.active}
          onChange={(e) => set('active')(e.target.checked)}
        />
        Show it in the studio
      </label>
      {err && (
        <p className="err" role="alert">
          {err}
        </p>
      )}
      <div className="pk-acts">
        <button className="btn" disabled={busy}>
          {busy ? 'Saving…' : start?.id ? 'Save changes' : 'Add pick'}
        </button>
        <button type="button" className="textbtn" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export function PicksTab() {
  const [list, loadErr, reload] = useAdmin('picks'),
    [actErr, setErr] = useState(''),
    err = actErr || (!list && loadErr) || '',
    [edit, setEdit] = useState(null), // null, 'new', or the pick being edited
    [sure, setSure] = useState(''), // the pick whose Delete is waiting for a second click
    [busy, setBusy] = useState('');
  const load = () => {
    shopChanged(); // the studio shows the change
    return reload();
  };
  const run = async (id, job) => {
    setBusy(id);
    setErr('');
    setSure('');
    try {
      const r = await job();
      if (Array.isArray(r)) {
        setShared('admin:picks', r);
        shopChanged();
      } else await load();
    } catch (e) {
      setErr(e.message);
    }
    setBusy('');
  };
  const toggle = (p) => run(p.id, () => api.admin.savePick(p.id, { ...p, active: !p.active }));

  if (edit)
    return (
      <PickForm
        start={edit === 'new' ? null : { ...edit, dark_image_url: edit.dark_image_url || '' }}
        onSaved={() => {
          setEdit(null);
          load();
        }}
        onCancel={() => setEdit(null)}
      />
    );
  return (
    <>
      <div className="pk-top">
        <p className="mu">
          The ready-made pictures in the studio’s Popular picks, in their topics. The first six of
          each topic show before Show all.
        </p>
        <button className="btn" onClick={() => setEdit('new')}>
          Add a pick
        </button>
      </div>
      {err && <p className="err">{err}</p>}
      {!list && !err && <p className="mu">Loading picks…</p>}
      {list && !list.length && (
        <div className="apanel empty">
          <p className="mu">No picks yet. Add one, and it shows in the studio.</p>
        </div>
      )}
      {list &&
        TOPICS.filter((t) => list.some((p) => p.topic === t)).map((t) => {
          const items = list.filter((p) => p.topic === t);
          return (
            <section key={t} className="apanel pk-topic" aria-labelledby={'pk-' + t}>
              <h3 id={'pk-' + t}>
                {t} <span className="mu">{items.length}</span>
              </h3>
              <ol className="pk-list">
                {items.map((p, i) => (
                  <li key={p.id} className={p.active ? '' : 'off'}>
                    <span className="pk-prev light">
                      <img src={imgSrc(p.image_url)} alt="" />
                    </span>
                    <span className="pk-prev dark">
                      <img src={imgSrc(p.dark_image_url || p.image_url)} alt="" />
                    </span>
                    <div className="pk-info">
                      <b>{p.name}</b>
                      <span className="mu small">
                        {p.kind === 'embroidery' ? 'Embroidery' : 'Print'}
                        {p.dark_image_url ? ', with a dark-fabric picture' : ''}
                        {p.active ? '' : ', hidden'}
                      </span>
                    </div>
                    <div className="pk-tools">
                      <button
                        className="chip"
                        aria-label={'Move ' + p.name + ' up'}
                        disabled={i === 0 || busy === p.id}
                        onClick={() => run(p.id, () => api.admin.movePick(p.id, -1))}
                      >
                        ↑
                      </button>
                      <button
                        className="chip"
                        aria-label={'Move ' + p.name + ' down'}
                        disabled={i === items.length - 1 || busy === p.id}
                        onClick={() => run(p.id, () => api.admin.movePick(p.id, 1))}
                      >
                        ↓
                      </button>
                      <button
                        className="textbtn"
                        disabled={busy === p.id}
                        onClick={() => toggle(p)}
                      >
                        {p.active ? 'Hide' : 'Show'}
                      </button>
                      <button className="textbtn" onClick={() => setEdit(p)}>
                        Edit
                      </button>
                      {sure === p.id ? (
                        <span className="dsure">
                          Delete for good?
                          <button
                            className="textbtn danger"
                            onClick={() => run(p.id, () => api.admin.delPick(p.id))}
                          >
                            Yes, delete
                          </button>
                          <button className="textbtn" onClick={() => setSure('')}>
                            Keep it
                          </button>
                        </span>
                      ) : (
                        <button className="textbtn danger" onClick={() => setSure(p.id)}>
                          Delete
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
    </>
  );
}
