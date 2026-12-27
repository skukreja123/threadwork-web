import { useEffect, useRef, useState } from 'react';
import { FONTS, MAX_TEXT, TEXT_COLORS, outlineFor, renderText } from '@/lib/design/textArt';

const blank = (fabric) => ({
  value: '',
  font: 'team',
  color: fabric === '#ffffff' ? '#1b1b1f' : '#ffffff',
  outline: false,
});

/**
 * Text on the garment: names, numbers, short lines. With a text picture selected, changes show on it as you type;
 * otherwise "Add text" puts the text on as a new picture.
 */
export default function TextPanel({ layer, fabric, onAdd, onChange, disabled }) {
  const editing = layer && layer.kind === 'text' ? layer : null,
    [spec, setSpec] = useState(() => (editing ? editing.text : blank(fabric))),
    [busy, setBusy] = useState(false),
    last = useRef(editing && editing.id);

  // selecting another text picture loads its text; leaving text pictures starts fresh
  useEffect(() => {
    const id = editing && editing.id;
    if (id === last.current) return;
    last.current = id;
    setSpec(editing ? editing.text : blank(fabric));
  }, [editing, fabric]);

  // live edits redraw the selected text picture, a moment after typing stops
  useEffect(() => {
    if (!editing || spec === editing.text) return;
    const t = setTimeout(async () => {
      if (!spec.value.trim()) return;
      const src = await renderText({ ...spec, outline: spec.outline && outlineFor(spec.color) });
      if (src) onChange(spec, src);
    }, 250);
    return () => clearTimeout(t);
  }, [spec]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k, v) => setSpec((s) => ({ ...s, [k]: v }));
  const add = async () => {
    setBusy(true);
    const src = await renderText({ ...spec, outline: spec.outline && outlineFor(spec.color) });
    setBusy(false);
    if (src) onAdd(spec, src);
  };

  return (
    <div className="textpanel">
      <label htmlFor="tx" className="lbl">
        {editing ? 'Edit the selected text' : 'Your text'}
      </label>
      <textarea
        id="tx"
        rows="2"
        maxLength={MAX_TEXT}
        placeholder={spec.font === 'urdu' ? 'اپنا نام لکھیں' : 'A name, a number or a short line'}
        dir="auto"
        value={spec.value}
        onChange={(e) => set('value', e.target.value.split('\n').slice(0, 2).join('\n'))}
      />
      <p className="hint small">
        Up to {MAX_TEXT} characters on two lines. {spec.value.length}/{MAX_TEXT}
      </p>
      {spec.font === 'urdu' && (
        <p className="hint small">
          Type in Urdu letters for calligraphy. On a phone, add the Urdu keyboard; on a computer,
          switch your keyboard to Urdu.
        </p>
      )}
      <div className="fonts" role="group" aria-label="Lettering">
        {FONTS.map((f) => (
          <button
            key={f.k}
            className={'font-chip' + (spec.font === f.k ? ' on' : '')}
            aria-pressed={spec.font === f.k}
            aria-label={f.label}
            lang={f.rtl ? 'ur' : undefined}
            style={{
              fontFamily: `"${f.family}"`,
              fontWeight: f.weight,
              fontStyle: f.style || 'normal',
            }}
            onClick={() => set('font', f.k)}
          >
            {f.upper ? f.name.toUpperCase() : f.name}
          </button>
        ))}
      </div>
      <div className="text-colors" role="group" aria-label="Text colour">
        {TEXT_COLORS.map((c) => (
          <button
            key={c}
            className={'tc' + (spec.color === c ? ' on' : '')}
            aria-pressed={spec.color === c}
            aria-label={'Colour ' + c}
            style={{ background: c }}
            onClick={() => set('color', c)}
          />
        ))}
        <label className="check">
          <input
            type="checkbox"
            checked={spec.outline}
            onChange={(e) => set('outline', e.target.checked)}
          />
          Outline
        </label>
      </div>
      <button className="btn ghost" disabled={!spec.value.trim() || busy || disabled} onClick={add}>
        {editing ? 'Add as new text' : busy ? 'Adding…' : 'Add text'}
      </button>
    </div>
  );
}
