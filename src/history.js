import { useCallback, useEffect, useRef, useState } from 'react';

/*
  Undo and redo for one piece of state. Changes that arrive close together (every pixel of a drag, every step of
  the size slider) settle into one step after a short pause, so one undo takes back one whole move.
*/
export function useHistory(value, setValue, { pause = 350, limit = 60 } = {}) {
  const past = useRef([]),
    future = useRef([]),
    last = useRef(value), // the value at the last settled step
    skip = useRef(false), // the next change came from undo, redo or a restore: not a new step
    timer = useRef(null),
    [, bump] = useState(0);

  useEffect(() => {
    if (skip.current) {
      skip.current = false;
      last.current = value;
      return;
    }
    if (value === last.current) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      past.current = [...past.current, last.current].slice(-limit);
      future.current = [];
      last.current = value;
      bump((n) => n + 1);
    }, pause);
    bump((n) => n + 1);
    return () => clearTimeout(timer.current);
  }, [value, pause, limit]);

  const go = (v) => {
    skip.current = true;
    setValue(v);
    bump((n) => n + 1);
  };
  const undo = useCallback(() => {
    clearTimeout(timer.current);
    if (value !== last.current) {
      // a change still settling: undo goes back to where it started
      future.current = [value];
      go(last.current);
    } else if (past.current.length) {
      future.current = [...future.current, last.current];
      go(past.current[past.current.length - 1]);
      past.current = past.current.slice(0, -1);
    }
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const redo = useCallback(() => {
    if (!future.current.length) return;
    clearTimeout(timer.current);
    past.current = [...past.current, value].slice(-limit);
    go(future.current[future.current.length - 1]);
    future.current = future.current.slice(0, -1);
  }, [value, limit]); // eslint-disable-line react-hooks/exhaustive-deps
  /**
   * Call before a separate action (adding, removing, reordering): whatever was still settling becomes its own
   * step first, so two quick actions are two undos. Drags and sliders don't call this, so they stay one step.
   */
  const checkpoint = useCallback(() => {
    if (value === last.current) return;
    clearTimeout(timer.current);
    past.current = [...past.current, last.current].slice(-limit);
    future.current = [];
    last.current = value;
  }, [value, limit]);
  /** Sets the value without making an undo step, and forgets the history (used when a saved design comes back). */
  const reset = useCallback((v) => {
    clearTimeout(timer.current);
    past.current = [];
    future.current = [];
    go(v);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Ctrl+Z / Cmd+Z, and Ctrl+Shift+Z, Cmd+Shift+Z or Ctrl+Y; typing in a field keeps the field's own undo
  useEffect(() => {
    const k = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const t = e.target;
      if (t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) undo();
      else if ((key === 'z' && e.shiftKey) || key === 'y') redo();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [undo, redo]);

  return {
    undo,
    redo,
    reset,
    checkpoint,
    canUndo: value !== last.current || past.current.length > 0,
    canRedo: future.current.length > 0,
  };
}
