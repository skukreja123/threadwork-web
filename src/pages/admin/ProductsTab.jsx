import { useState } from 'react';
import Flat from '@/components/garment/Flat';
import { PhotoFitter, colourPhoto, withColourPhoto } from '@/components/garment/PhotoStage';
import { api, imgSrc } from '@/api/client';
import { shopChanged, useAdmin } from '@/api/adminData';

/*
  Admin: the Products tab. Add and edit products, their photos (and each colour's photo), and line the outline up with each photo.
*/
const SHAPES = {
  tee: 'T-shirt',
  polo: 'Polo',
  drop: 'Drop shoulder',
  hoodie: 'Hoodie',
  wtop: 'Women’s top',
};
const guessBase = (n) => {
  n = n.toLowerCase();
  return /hood|sweat/.test(n)
    ? 'hoodie'
    : /polo/.test(n)
      ? 'polo'
      : /drop/.test(n)
        ? 'drop'
        : /crop|tank/.test(n)
          ? 'crop'
          : /\btop\b/.test(n)
            ? 'wtop'
            : /t-?shirt|tee/.test(n)
              ? 'tee'
              : '';
};

export function ProductsTab() {
  const blank = {
    name: '',
    price: 1500,
    section: 'Men',
    base: 'tee',
    color: '#1b1b1f',
    sleeves: true,
    active: true,
    imageUrl: '',
    backImageUrl: '',
  };
  const [l, e, reload] = useAdmin('products'),
    run = () => {
      shopChanged(); // the shop shows the change on its next page
      return reload();
    },
    [f, setF] = useState(blank),
    [eid, setEid] = useState(null),
    [er, setEr] = useState(''),
    [touched, setTouched] = useState(false);
  const set = (k) => (ev) => {
    const v = ev.target.type === 'checkbox' ? ev.target.checked : ev.target.value;
    if (k === 'base') setTouched(true);
    setF((x) => ({
      ...x,
      [k]: v,
      ...(k === 'name' && !touched && guessBase(v) ? { base: guessBase(v) } : {}),
    }));
  };
  const save = async () => {
    try {
      const b = {
        ...f,
        price: +f.price,
        sleeves: !['hoodie', 'crop'].includes(f.base) && f.sleeves,
      };
      eid ? await api.admin.saveProduct(eid, b) : await api.admin.addProduct(b);
      setF(blank);
      setEid(null);
      setTouched(false);
      setEr('');
      run();
    } catch (x) {
      setEr(x.message);
    }
  };
  if (e) return <p className="err">{e}</p>;
  if (!l) return <p>Loading…</p>;
  return (
    <div className="stack">
      <div className="box">
        <h4>{eid ? 'Edit product' : 'Add a product'}</h4>
        <div className="row end">
          <div className="fl2">
            <label htmlFor="pn">Name</label>
            <input id="pn" value={f.name} onChange={set('name')} />
          </div>
          <div className="fl">
            <label htmlFor="pp">Price (Rs.)</label>
            <input id="pp" type="number" value={f.price} onChange={set('price')} />
          </div>
          <div className="fl">
            <label htmlFor="ps">Section</label>
            <select id="ps" value={f.section} onChange={set('section')}>
              <option>Men</option>
              <option>Women</option>
            </select>
          </div>
          <div className="fl">
            <label htmlFor="pb">Shape</label>
            <select id="pb" value={f.base} onChange={set('base')}>
              {[
                ['tee', 'T-shirt'],
                ['polo', 'Polo'],
                ['drop', 'Drop shoulder'],
                ['hoodie', 'Hoodie'],
                ['wtop', 'Women’s top'],
                ['crop', 'Crop tank top'],
              ].map((x) => (
                <option key={x[0]} value={x[0]}>
                  {x[1]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="pc">Colour</label>
            <input
              id="pc"
              type="color"
              value={f.color}
              onChange={set('color')}
              style={{ width: 60, height: 42, padding: 2 }}
            />
          </div>
          <div className="fl2">
            <label htmlFor="pi">Front product photo (JPG, PNG or WebP)</label>
            <input
              id="pi"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (ev) => {
                const fl = ev.target.files[0];
                if (!fl) return;
                try {
                  const r = await api.admin.upload(fl);
                  setF((x) => ({ ...x, imageUrl: r.url }));
                  setEr('');
                } catch (x) {
                  setEr(x.message);
                }
              }}
            />
            {f.imageUrl && (
              <div>
                <PhotoFitter
                  photo={imgSrc(f.imageUrl)}
                  pid={f.base || 'tee'}
                  onChange={(u) =>
                    setF((x) => ({
                      ...x,
                      imageUrl:
                        x.imageUrl.split('#')[0] + (u.includes('#') ? '#' + u.split('#')[1] : ''),
                    }))
                  }
                />
                <ColourPhotos
                  url={f.imageUrl}
                  side="front"
                  onChange={(fn) => setF((x) => ({ ...x, imageUrl: fn(x.imageUrl) }))}
                  onError={setEr}
                />
                <button className="chip" onClick={() => setF({ ...f, imageUrl: '' })}>
                  Remove front photo
                </button>
              </div>
            )}
          </div>
          <div className="fl2">
            <label htmlFor="pbi">Back product photo (JPG, PNG or WebP)</label>
            <input
              id="pbi"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (ev) => {
                const fl = ev.target.files[0];
                if (!fl) return;
                try {
                  const r = await api.admin.upload(fl);
                  setF((x) => ({ ...x, backImageUrl: r.url }));
                  setEr('');
                } catch (x) {
                  setEr(x.message);
                }
              }}
            />
            {f.backImageUrl && (
              <div>
                <PhotoFitter
                  photo={imgSrc(f.backImageUrl)}
                  pid={f.base || 'tee'}
                  onChange={(u) =>
                    setF((x) => ({
                      ...x,
                      backImageUrl:
                        x.backImageUrl.split('#')[0] +
                        (u.includes('#') ? '#' + u.split('#')[1] : ''),
                    }))
                  }
                />
                <ColourPhotos
                  url={f.backImageUrl}
                  side="back"
                  onChange={(fn) => setF((x) => ({ ...x, backImageUrl: fn(x.backImageUrl) }))}
                  onError={setEr}
                />
                <button className="chip" onClick={() => setF({ ...f, backImageUrl: '' })}>
                  Remove back photo
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="row">
          {['hoodie', 'crop'].includes(f.base) ? (
            <p className="hint small">
              {f.base === 'crop'
                ? 'The crop tank is made sleeveless only.'
                : 'Hoodies always have full sleeves.'}
            </p>
          ) : (
            <label>
              <input type="checkbox" checked={f.sleeves} onChange={set('sleeves')} /> Full-sleeve
              option (t-shirts and women's tops also offer sleeveless)
            </label>
          )}
          <label>
            <input type="checkbox" checked={f.active} onChange={set('active')} /> Visible in shop
          </label>
        </div>
        {er && <p className="err">{er}</p>}
        <div className="row">
          <button className="btn" onClick={save}>
            {eid ? 'Save changes' : 'Add product'}
          </button>
          {eid && (
            <button
              className="btn ghost"
              onClick={() => {
                setF(blank);
                setEid(null);
                setTouched(false);
              }}
            >
              Cancel
            </button>
          )}
        </div>
      </div>
      <div className="box tbl">
        <table>
          <thead>
            <tr>
              <th></th>
              <th>Name</th>
              <th>Section</th>
              <th>Shape</th>
              <th>Price</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {l.map((p) => (
              <tr key={p.id}>
                <td>
                  {p.imageUrl ? (
                    <img className="tthumb" src={imgSrc(p.imageUrl)} alt={p.name} />
                  ) : (
                    <Flat pid={p.base} color={p.color} />
                  )}
                </td>
                <td>{p.name}</td>
                <td>{p.section}</td>
                <td>{SHAPES[p.base] || p.base}</td>
                <td>Rs. {p.price.toLocaleString()}</td>
                <td>{p.active ? 'Visible' : 'Hidden'}</td>
                <td>
                  <div className="row">
                    <button
                      className="chip"
                      onClick={() => {
                        setF({
                          name: p.name,
                          price: p.price,
                          section: p.section,
                          base: p.base,
                          color: p.color,
                          sleeves: p.sleeves,
                          active: p.active,
                          imageUrl: p.imageUrl || '',
                          backImageUrl: p.backImageUrl || '',
                        });
                        setEid(p.id);
                        setTouched(true);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      className="chip"
                      onClick={async () => {
                        await api.admin.delProduct(p.id);
                        run();
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
/** Optional photos of the same product in each colour, shown in the studio instead of dyeing the main photo. */
function ColourPhotos({ url, side, onChange, onError }) {
  return (
    <div className="colour-photos">
      {[
        ['white', '#ffffff'],
        ['black', '#1b1b1f'],
      ].map(([key, hex]) => {
        const cur = colourPhoto(url, hex);
        return (
          <div key={key}>
            <label htmlFor={side + key}>
              {side === 'front' ? 'Front' : 'Back'} photo in {key} (optional)
            </label>
            <input
              id={side + key}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (ev) => {
                const fl = ev.target.files[0];
                if (!fl) return;
                try {
                  const r = await api.admin.upload(fl);
                  onChange((u) => withColourPhoto(u, key, r.url));
                } catch (x) {
                  onError(x.message);
                }
              }}
            />
            {cur && (
              <div className="row">
                <img className="tthumb" src={imgSrc(cur)} alt={side + ' photo in ' + key} />
                <button
                  className="chip"
                  onClick={() => onChange((u) => withColourPhoto(u, key, null))}
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
