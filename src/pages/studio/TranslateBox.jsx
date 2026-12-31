import { useState } from 'react';
import { api } from '@/api/client';
import { FONTS, loadFont } from '@/lib/design/textArt';
import { LANGUAGES, langOf } from '@/lib/design/languages';

/**
 * Type in English, get it in another language: a name spelled by sound (Ali → علی) or a phrase translated.
 * Up to three options, each with what it reads as in English; choosing one puts it in the text box above, in the
 * lettering its script needs.
 */
export default function TranslateBox({ value, user, openLogin, onPick }) {
  const [open, setOpen] = useState(false),
    [to, setTo] = useState('ur'),
    [mode, setMode] = useState('name'),
    [busy, setBusy] = useState(false),
    [res, setRes] = useState(null), // { options, left, lang }
    [err, setErr] = useState('');
  const lang = langOf(to),
    english = value.trim();

  const go = async () => {
    if (!user) return openLogin();
    setBusy(true);
    setErr('');
    setRes(null);
    try {
      const f = FONTS.find((x) => x.k === lang.font);
      const [r] = await Promise.all([api.translate({ text: english, to, mode }), loadFont(f)]);
      setRes({ ...r, lang });
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!open)
    return (
      <button className="tr-open" onClick={() => setOpen(true)}>
        <span aria-hidden="true">文A</span> Translate into another language
      </button>
    );

  return (
    <section className="tr-box" aria-labelledby="tr-h">
      <h3 id="tr-h">Translate</h3>
      <p className="hint small">
        Type it in English above, choose a language, and pick the version you like.
      </p>
      <div className="tr-row">
        <label htmlFor="tr-lang" className="lbl">
          Into
        </label>
        <select id="tr-lang" value={to} onChange={(e) => (setTo(e.target.value), setRes(null))}>
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name} · {l.native}
            </option>
          ))}
        </select>
      </div>
      <div className="tr-mode" role="radiogroup" aria-label="What did you type?">
        {[
          ['name', 'A name', 'Spelled by its sound'],
          ['phrase', 'Words', 'Translated by meaning'],
        ].map(([k, label, hint]) => (
          <button
            key={k}
            role="radio"
            aria-checked={mode === k}
            className={'chip' + (mode === k ? ' on' : '')}
            onClick={() => (setMode(k), setRes(null))}
          >
            {label}
            <small>{hint}</small>
          </button>
        ))}
      </div>
      <button className="btn" disabled={!english || busy} onClick={go}>
        {busy ? 'Translating…' : user ? `Translate into ${lang.name}` : 'Sign in to translate'}
      </button>
      {!english && <p className="hint small">Type something in the box above first.</p>}
      {err && (
        <p className="err small" role="alert">
          {err}
        </p>
      )}
      {res && (
        <div className="tr-results" role="status">
          <p className="lbl">Pick one</p>
          <ul>
            {res.options.map((o) => {
              const f = FONTS.find((x) => x.k === res.lang.font);
              return (
                <li key={o.text}>
                  <button className="tr-opt" onClick={() => onPick(o.text, res.lang)}>
                    <span
                      className="tr-text"
                      lang={res.lang.code}
                      dir="auto"
                      style={
                        f ? { fontFamily: `"${f.family}", "Noto Sans", sans-serif` } : undefined
                      }
                    >
                      {o.text}
                    </span>
                    {o.back && <span className="tr-back">Reads as: {o.back}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="hint small">
            Translations come from AI and can be wrong. Check it with someone who reads{' '}
            {res.lang.name} before you order. {res.left} translations left today.
          </p>
        </div>
      )}
    </section>
  );
}
