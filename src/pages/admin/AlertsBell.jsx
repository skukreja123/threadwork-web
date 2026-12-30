import { useEffect, useRef, useState } from 'react';

/*
  The bell in the admin portal: how many notices are unread, and the list. Opening it marks them read (from now on
  only newer ones count); each notice opens the tab it's about.
*/
const ICON = {
  pro: 'Pro',
  message: 'Msg',
  design: 'Design',
  order: 'Order',
  user: 'New',
  ai: 'AI',
  founding: '100',
};
const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso)) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60);
  if (h < 24) return h + ' h ago';
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : d + ' days ago';
};

export default function AlertsBell({ alerts, unread, seen, markRead, onOpen }) {
  const [open, setOpen] = useState(false),
    [desktop, setDesktop] = useState(() =>
      'Notification' in window ? Notification.permission : 'unsupported'
    ),
    wrap = useRef(null),
    seenWhenOpened = useRef(seen);
  // close on Escape or a click outside
  useEffect(() => {
    if (!open) return;
    const key = (e) => e.key === 'Escape' && close();
    const out = (e) => wrap.current && !wrap.current.contains(e.target) && close();
    window.addEventListener('keydown', key);
    document.addEventListener('mousedown', out);
    return () => {
      window.removeEventListener('keydown', key);
      document.removeEventListener('mousedown', out);
    };
  });
  const toggle = () => {
    if (open) return close();
    seenWhenOpened.current = seen; // highlight what was unread when the list opened
    setOpen(true);
    markRead();
  };
  const close = () => setOpen(false);
  const shown = alerts.slice(0, 25);
  return (
    <div className="abell" ref={wrap}>
      <button
        type="button"
        className="abell-btn"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={unread.length ? `Notifications, ${unread.length} unread` : 'Notifications'}
        onClick={toggle}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15L6 17Z" />
          <path d="M10 21a2 2 0 0 0 4 0" />
        </svg>
        {unread.length > 0 && <b>{unread.length > 99 ? '99+' : unread.length}</b>}
      </button>
      {open && (
        <div className="abell-panel" role="dialog" aria-label="Notifications">
          <header>
            <h3>Notifications</h3>
            {desktop === 'default' && (
              <button
                type="button"
                className="textbtn"
                onClick={async () => setDesktop(await Notification.requestPermission())}
              >
                Turn on desktop alerts
              </button>
            )}
            {desktop === 'granted' && <span className="mu small">Desktop alerts on</span>}
          </header>
          {shown.length ? (
            <ul>
              {shown.map((a) => (
                <li key={a.id} className={new Date(a.at) > seenWhenOpened.current ? 'new' : ''}>
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      onOpen(a.tab);
                    }}
                  >
                    <span className={'abell-kind k-' + a.kind}>{ICON[a.kind]}</span>
                    <span className="abell-text">
                      <b>{a.title}</b>
                      <span>{a.sub}</span>
                    </span>
                    <time dateTime={a.at}>{ago(a.at)}</time>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="abell-empty">
              Nothing new. Pro payments, messages, designs to approve and new orders show here.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
