import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/api/client';
import { CATEGORIES, DESIGN_STATUS } from '@/lib/design/savedDesigns';

/*
  Saves the studio's design to the customer's account (My designs), then offers two ways to share it:
  - a link to send friends (/s/<id>): WhatsApp, Instagram and the like show the design's picture with it;
  - the gallery of ready designs: a customer's design waits for an admin's approval, staff publish straight away.
*/
const linkTo = (id) => window.location.origin + '/s/' + id;
export default function SaveDesign({
  user,
  origin,
  defaultName,
  build,
  allowance,
  onLimit,
  onSaved,
  onClose,
}) {
  const shop = ['admin', 'staff'].includes(user.role),
    canUpdate = !!origin?.mine,
    [name, setName] = useState(canUpdate ? origin.name : origin?.name || defaultName),
    [asNew, setAsNew] = useState(!canUpdate),
    [busy, setBusy] = useState(''),
    [err, setErr] = useState(''),
    [saved, setSaved] = useState(null),
    [category, setCategory] = useState(origin?.category || 'Other'),
    [link, setLink] = useState(''),
    [copied, setCopied] = useState(false);

  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const save = async (e) => {
    e.preventDefault();
    if (!name.trim()) return setErr('Give the design a name.');
    setBusy('Saving…');
    setErr('');
    try {
      const body = { ...(await build()), name: name.trim() },
        d = asNew ? await api.designs.create(body) : await api.designs.update(origin.id, body);
      setSaved(d);
      onSaved(d);
    } catch (x) {
      setBusy('');
      // the free plan's designs are used up: offer Pro instead of a dead end
      if (x.status === 402 && onLimit) return onLimit();
      setErr(x.message);
    }
    setBusy('');
  };
  const share = async () => {
    setBusy('Sending…');
    setErr('');
    try {
      const d = await api.designs.publish(saved.id, category);
      setSaved(d);
      onSaved(d);
    } catch (x) {
      setErr(x.message);
    }
    setBusy('');
  };

  /** Lets anyone with the link open this design, then shares the link (the phone's share sheet, or copies it). */
  const sendLink = async () => {
    setErr('');
    try {
      if (!link) {
        await api.designs.shareLink(saved.id);
        setLink(linkTo(saved.id));
      }
      const url = linkTo(saved.id),
        text = 'Look what I made on Naqsh: ' + saved.name;
      if (navigator.share) {
        await navigator.share({ title: saved.name, text, url }).catch(() => {});
      } else {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
        } catch {
          // copying blocked: the link shows below to copy by hand
        }
      }
    } catch (x) {
      setErr(x.message);
    }
  };

  return (
    <div className="picker-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="picker savedlg" role="dialog" aria-modal="true" aria-labelledby="save-h">
        {!saved ? (
          <form onSubmit={save}>
            <h2 id="save-h">Save this design</h2>
            <p className="mu">It goes to My designs, so you can come back to it on any device.</p>
            <label htmlFor="sd-name">Name</label>
            <input
              id="sd-name"
              autoFocus
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            {canUpdate && (
              <div className="sd-choice" role="radiogroup" aria-label="How to save">
                <label className="check">
                  <input type="radio" checked={!asNew} onChange={() => setAsNew(false)} /> Update “
                  {origin.name}”
                </label>
                <label className="check">
                  <input type="radio" checked={asNew} onChange={() => setAsNew(true)} /> Save as a
                  new design
                </label>
              </div>
            )}
            {asNew && allowance?.limit != null && (
              <p className={'allow' + (allowance.used >= allowance.limit - 1 ? ' low' : '')}>
                {allowance.used} of {allowance.limit} designs saved
              </p>
            )}
            {err && (
              <p className="err" role="alert">
                {err}
              </p>
            )}
            <div className="row">
              <button className="btn" disabled={!!busy}>
                {busy || 'Save design'}
              </button>
              <button type="button" className="textbtn" onClick={onClose}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div>
            <h2 id="save-h">Saved</h2>
            <p>
              <b>{saved.name}</b> is in <Link to="/designs?tab=mine">My designs</Link>.
            </p>
            <section className="sd-link" aria-labelledby="link-h">
              <h3 id="link-h">Send it to friends</h3>
              <p className="mu">
                A link that opens your design. On WhatsApp and Instagram it shows with its picture.
              </p>
              <div className="row">
                <button className="btn" onClick={sendLink}>
                  Share a link
                </button>
                {link && (
                  <a
                    className="btn ghost"
                    href={
                      'https://wa.me/?text=' +
                      encodeURIComponent('Look what I made on Naqsh: ' + saved.name + ' ' + link)
                    }
                    target="_blank"
                    rel="noreferrer"
                  >
                    Send on WhatsApp
                  </a>
                )}
              </div>
              {link && (
                <p className="sd-url">
                  <input
                    readOnly
                    value={link}
                    aria-label="Link to your design"
                    onFocus={(e) => e.target.select()}
                  />
                  {copied && <span role="status">Copied</span>}
                </p>
              )}
            </section>
            {saved.status === 'published' || saved.status === 'pending' ? (
              <p className="sd-status">
                {DESIGN_STATUS[saved.status]}
                {saved.status === 'pending' &&
                  '. We’ll look at it soon; you’ll see it change in My designs.'}
              </p>
            ) : (
              <section className="sd-share" aria-labelledby="share-h">
                <h3 id="share-h">
                  {shop ? 'Publish it as a ready design' : 'Share it in the gallery'}
                </h3>
                <p className="mu">
                  {shop
                    ? 'It shows in Ready designs straight away, marked as a Naqsh design.'
                    : 'Other customers can start from it. We look at every design before it shows.'}{' '}
                  Only share designs you made or have permission to use.
                </p>
                <label htmlFor="sd-cat">Category</label>
                <select id="sd-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                  {CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                {err && (
                  <p className="err" role="alert">
                    {err}
                  </p>
                )}
                <div className="row">
                  <button className="btn chalk" onClick={share} disabled={!!busy}>
                    {busy || (shop ? 'Publish to the gallery' : 'Send for approval')}
                  </button>
                </div>
              </section>
            )}
            <div className="row">
              <button className="btn ghost" onClick={onClose}>
                Back to designing
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
