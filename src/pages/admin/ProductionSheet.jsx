import { useEffect, useState } from 'react';
import Flat from '@/components/garment/Flat';
import { imgSrc } from '@/api/client';
import { COLOR_NAMES, SLEEVE_NAMES } from '@/lib/garment/shapes';
import { PRINT_DPI, download, loadImg, placement, printFile } from '@/lib/design/printSheet';
import { embroideryCheck } from '@/lib/design/embroideryCheck';

/** Orders from before the layers change stored positions from 0 to 1. */
const asUnits = (d) => {
  const n = Math.max(Math.abs(d.x), Math.abs(d.y), Math.abs(d.size)) <= 1;
  return {
    id: d.id,
    src: imgSrc(d.image_url),
    mode: d.method,
    zone: d.zone,
    x: n ? d.x * 400 : d.x,
    y: n ? d.y * 440 : d.y,
    size: n ? d.size * 400 : d.size,
  };
};

/**
 * Everything the workshop needs for one order, on one printable page: the order details, a drawing of each side,
 * each picture's size and position in cm, and download buttons for the print files and the original pictures.
 */
export default function ProductionSheet({ order: x, onClose }) {
  const pid = x.product_base || 'tee',
    sleeve = x.sleeve,
    sides = ['front', 'back']
      .map((side) => ({ side, layers: x.designs.filter((d) => d.side === side).map(asUnits) }))
      .filter((s) => s.layers.length);
  const [imgs, setImgs] = useState({});
  useEffect(() => {
    let live = true;
    Promise.all(
      x.designs.map(async (d) => [imgSrc(d.image_url), await loadImg(imgSrc(d.image_url))])
    ).then((list) => live && setImgs(Object.fromEntries(list)));
    return () => (live = false);
  }, [x]);
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    document.body.classList.add('printing-sheet');
    return () => {
      window.removeEventListener('keydown', k);
      document.body.classList.remove('printing-sheet');
    };
  }, [onClose]);
  const ready = x.designs.every((d) => imgs[imgSrc(d.image_url)] !== undefined);
  // the same embroidery check customers see, so the workshop knows what to look at before digitising
  const [checks, setChecks] = useState({});
  useEffect(() => {
    let live = true;
    (async () => {
      const out = {};
      for (const d of x.designs)
        if (d.method === 'embroidery')
          out[d.id] = (await embroideryCheck(imgSrc(d.image_url), d.size)).issues;
      if (live) setChecks(out);
    })();
    return () => (live = false);
  }, [x]);
  const SHORT = {
    photo: 'looks like a photo',
    colours: 'many colours',
    thin: 'lines under 1 mm',
    small: 'very small for its detail',
    text: 'small letters',
  };

  return (
    <div className="sheet-back">
      <article className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <header className="sheet-head">
          <div>
            <h2 id="sheet-title">Production sheet {x.code}</h2>
            <p>
              {x.product_name}, {COLOR_NAMES[x.color] || x.color},{' '}
              {(SLEEVE_NAMES[sleeve] || sleeve + ' sleeves').toLowerCase()}
              <br />
              Sizes: <b>{x.size}</b>, {x.qty} piece{x.qty > 1 ? 's' : ''}
              {x.customer.note && (
                <>
                  <br />
                  Customer note: {x.customer.note}
                </>
              )}
            </p>
          </div>
          <div className="sheet-actions">
            <button className="btn" onClick={() => window.print()}>
              Print this sheet
            </button>
            <button className="textbtn" onClick={onClose}>
              Close
            </button>
          </div>
        </header>
        {sides.map(({ side, layers }) => {
          const items = layers.map((l) => ({ l, img: imgs[l.src] })),
            file = ready && printFile(items, 'print'),
            stitch = ready && printFile(items, 'embroidery');
          return (
            <section key={side} className="sheet-side">
              <div className="sheet-draw">
                <Flat pid={pid} color={x.color} sleeve={sleeve} side={side} design={layers} />
                <span className="cap">{side === 'front' ? 'Front' : 'Back'}</span>
              </div>
              <div>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">Picture</th>
                      <th scope="col">Finish</th>
                      <th scope="col">Size (cm)</th>
                      <th scope="col">Top edge below collar</th>
                      <th scope="col">Centre</th>
                      <th scope="col">
                        <span className="sr">Download</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map(({ l, img }, i) => {
                      const m = img && placement(l, img, pid, sleeve, side);
                      return (
                        <tr key={l.id}>
                          <td>{i + 1}</td>
                          <td>
                            <a href={l.src} download target="_blank" rel="noreferrer">
                              <img src={l.src} alt={'Picture ' + (i + 1)} />
                            </a>
                          </td>
                          <td>
                            {l.mode === 'embroidery' ? 'Embroidery' : 'Print'}
                            {checks[l.id]?.length > 0 && (
                              <p className="sheet-check">
                                Check before digitising:{' '}
                                {checks[l.id].map((c) => SHORT[c.k]).join(', ')}
                              </p>
                            )}
                          </td>
                          <td>{m ? `${m.w} × ${m.h}` : '…'}</td>
                          <td>{m ? `${m.down} cm` : '…'}</td>
                          <td>
                            {m
                              ? m.wearer === 'centred'
                                ? 'On the centre line'
                                : `${m.across} cm to the wearer’s ${m.wearer}`
                              : '…'}
                          </td>
                          <td>
                            {img && (
                              <button
                                className="textbtn"
                                onClick={() =>
                                  download(
                                    printFile(
                                      [{ l, img }],
                                      l.mode === 'embroidery' ? 'embroidery' : 'print'
                                    ),
                                    `${x.code}-${side}-${i + 1}-${l.mode === 'embroidery' ? 'embroidery' : 'print'}-${m.w}x${m.h}cm.png`
                                  )
                                }
                              >
                                Download
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <p className="hint small">
                  Sizes for a size M garment. The collar is the centre of the {side} neckline.
                  Download gives that picture at its real size; click a picture for the file the
                  customer uploaded.
                </p>
                <div className="sheet-files">
                  {file && (
                    <p>
                      <button
                        className="btn ghost"
                        onClick={() =>
                          download(file, `${x.code}-${side}-print-${PRINT_DPI}dpi.png`)
                        }
                      >
                        Download {side} print file
                      </button>{' '}
                      <span className="hint small">
                        All printed pictures at real size and spacing, {PRINT_DPI} dpi, transparent.
                      </span>
                    </p>
                  )}
                  {stitch && (
                    <p>
                      <button
                        className="btn ghost"
                        onClick={() =>
                          download(
                            stitch,
                            `${x.code}-${side}-embroidery-artwork-${PRINT_DPI}dpi.png`
                          )
                        }
                      >
                        Download {side} embroidery artwork
                      </button>{' '}
                      <span className="hint small">
                        For the digitiser: the embroidered pictures at real size and spacing,{' '}
                        {PRINT_DPI} dpi. The machine needs it turned into a stitch file (.DST or
                        .PES) first.
                      </span>
                    </p>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </article>
    </div>
  );
}
