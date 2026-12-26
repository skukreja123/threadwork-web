import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Logo from './Logo';
import { useAuth } from '@/auth/AuthContext';
import { go } from '@/utils/scroll';

/**
 * The bar along the top of every page: the logo, the menu, and logging in or out.
 * On phones the menu folds behind a Menu button and opens as a list under the bar.
 */
export default function Header() {
  const { user, logout } = useAuth(),
    { pathname } = useLocation(),
    home = pathname === '/',
    authPage = pathname === '/login' || pathname === '/signup';
  const staff = user && ['admin', 'staff'].includes(user.role);
  const [open, setOpen] = useState(false),
    bar = useRef(null);
  // close the phone menu on a new page, on Escape, and on a tap outside it
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const key = (e) => e.key === 'Escape' && setOpen(false),
      tap = (e) => bar.current && !bar.current.contains(e.target) && setOpen(false);
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', tap);
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('pointerdown', tap);
    };
  }, [open]);
  return (
    <header className="nav" ref={bar}>
      <div className="wrap navin">
        {!authPage && <Logo />}
        {!user && (
          <Link to="/signup" state={{ from: pathname }} className="btn sm nav-quick">
            Sign up
          </Link>
        )}
        <button
          className="menu-btn"
          aria-expanded={open}
          aria-controls="site-menu"
          onClick={() => setOpen((o) => !o)}
        >
          <span className="menu-icon" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          {open ? 'Close' : 'Menu'}
        </button>
        <nav id="site-menu" className={open ? 'open' : undefined}>
          {home &&
            ['collection', 'plans', 'contact'].map((s) => (
              <button
                key={s}
                className="lnk"
                onClick={() => {
                  setOpen(false);
                  go(s);
                }}
              >
                {s[0].toUpperCase() + s.slice(1)}
              </button>
            ))}
          <Link to="/how-it-works" className="lnk">
            How it works
          </Link>
          <Link to="/designs" className="lnk">
            Designs
          </Link>
          <Link to="/pro" className="lnk">
            Pro
          </Link>
          <Link to="/about" className="lnk">
            About
          </Link>
          {staff && (
            <Link to="/admin" className="lnk">
              Admin portal
            </Link>
          )}
          {user && <span className="who">{user.name}</span>}
          {user ? (
            <button className="btn ghost sm" onClick={logout}>
              Log out
            </button>
          ) : (
            <>
              <Link to="/login" state={{ from: pathname }} className="btn ghost sm">
                Log in
              </Link>
              <Link to="/signup" state={{ from: pathname }} className="btn sm">
                Sign up
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
