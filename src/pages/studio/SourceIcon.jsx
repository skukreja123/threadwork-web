/** Small line icons for the ways of adding a picture. */
export default function Icon({ k }) {
  const d = {
    upload: 'M12 16V4m0 0L7 9m5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3',
    photo: 'M4 7h3l2-3h6l2 3h3v12H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    text: 'M5 6V4h14v2M12 4v16m-3 0h6',
    // a flower picked out of a pattern: one bloom, with a tap mark beside it
    shape:
      'M7.00 5.60a2.5 2.5 0 1 0 5.0 0a2.5 2.5 0 1 0 -5.0 0M10.71 8.29a2.5 2.5 0 1 0 5.0 0a2.5 2.5 0 1 0 -5.0 0M9.29 12.66a2.5 2.5 0 1 0 5.0 0a2.5 2.5 0 1 0 -5.0 0M4.71 12.66a2.5 2.5 0 1 0 5.0 0a2.5 2.5 0 1 0 -5.0 0M3.29 8.29a2.5 2.5 0 1 0 5.0 0a2.5 2.5 0 1 0 -5.0 0M8.10 9.50a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M15 15l6 2.2-2.6 1-1 2.6z',
    ai: 'M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM18 15l.8 2.2L21 18l-2.2.8L18 21l-.8-2.2L15 18l2.2-.8z',
  }[k];
  return (
    <svg className="source-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
