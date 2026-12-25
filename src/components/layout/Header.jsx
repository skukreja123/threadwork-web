import { Link, useLocation } from 'react-router-dom';
import Logo from './Logo';
import { useAuth } from '@/auth/AuthContext';
import { go } from '@/utils/scroll';

/** The bar along the top of every page: the logo, the menu, and logging in or out. */
export default function Header() {
  const { user, logout } = useAuth(),
    { pathname } = useLocation(),
    home = pathname === '/',
    authPage = pathname === '/login' || pathname === '/signup';
  const staff = user && ['admin', 'staff'].includes(user.role);
  return (
    <header className="nav">
      <div className="wrap navin">
        {!authPage && <Logo />}
        <nav>
          {home &&
            ['collection', 'plans', 'contact'].map((s) => (
              <button key={s} className="lnk" onClick={() => go(s)}>
                {s[0].toUpperCase() + s.slice(1)}
              </button>
            ))}
          <Link to="/how-it-works" className="lnk">
            How it works
          </Link>
          <Link to="/designs" className="lnk">
            Designs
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
