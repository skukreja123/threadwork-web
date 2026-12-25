import { useEffect, useRef, useState } from 'react';
import { api } from '@/api/client';

/*
  Sign in with Google: Google's own button (Google Identity Services). Google hands back a signed credential, the
  server checks it and logs the customer in, making an account the first time. Shown only when
  VITE_GOOGLE_CLIENT_ID is set (the same client ID as the backend's GOOGLE_CLIENT_ID).
*/
export const GOOGLE_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
let gsi = null;
const loadGsi = () =>
  (gsi ||= new Promise((ok, fail) => {
    if (window.google?.accounts?.id) return ok(window.google);
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => ok(window.google);
    s.onerror = () => {
      gsi = null;
      fail(new Error('Google sign-in could not load'));
    };
    document.head.appendChild(s);
  }));

export default function GoogleButton({ signup, onDone, onError }) {
  const box = useRef(null),
    done = useRef(onDone),
    fail = useRef(onError),
    [ready, setReady] = useState(false);
  done.current = onDone;
  fail.current = onError;
  useEffect(() => {
    let live = true;
    loadGsi()
      .then((g) => {
        if (!live || !box.current) return;
        g.accounts.id.initialize({
          client_id: GOOGLE_ID,
          callback: async ({ credential }) => {
            try {
              const r = await api.google(credential);
              done.current(r.user);
            } catch (x) {
              fail.current(
                x.message === 'Failed to fetch'
                  ? 'Cannot reach the server. Is the backend running?'
                  : x.message
              );
            }
          },
        });
        g.accounts.id.renderButton(box.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: signup ? 'signup_with' : 'continue_with',
          width: Math.min(400, box.current.offsetWidth || 320),
        });
        setReady(true);
      })
      .catch(() => live && fail.current('Google sign-in could not load. Use your email instead.'));
    return () => (live = false);
  }, [signup]);
  return (
    <div className="gsign">
      <div ref={box} className="gbtn" aria-busy={!ready} />
      <p className="or">
        <span>or with your email</span>
      </p>
    </div>
  );
}
