import { Link, Route, Routes, useLocation } from 'react-router-dom';
import Home from './Home';
import Studio from './Studio';
import Admin from './Admin';
import AuthPage from './AuthPage';
import About from './About';
import Footer from './Footer';
import { useAuth } from './auth';
export const go = (id) => {
  const e = document.getElementById(id);
  if (e) e.scrollIntoView({ behavior: 'smooth' });
};
function Header() {
  const { user, logout } = useAuth(),
    { pathname } = useLocation(),
    home = pathname === '/',
    authPage = pathname === '/login' || pathname === '/signup';
  const staff = user && ['admin', 'staff'].includes(user.role);
  return (
    <header className="nav">
      <div className="wrap navin">
        {!authPage && (
          <Link to="/" className="logo">
            <span className="logo-mark" aria-hidden="true">
              TW
            </span>
            thread<i>work</i>
          </Link>
        )}
        <nav>
          {home &&
            ['collection', 'plans', 'contact'].map((s) => (
              <button key={s} className="lnk" onClick={() => go(s)}>
                {s[0].toUpperCase() + s.slice(1)}
              </button>
            ))}
          <Link to="/about" className="lnk">
            About
          </Link>
          {staff && (
            <Link to="/admin" className="lnk">
              Orders & admin
            </Link>
          )}
          {user ? (
            <button className="btn ghost sm" onClick={logout}>
              Log out ({user.name})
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
export default function App() {
  return (
    <>
      <Header />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/design/:id" element={<Studio />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/signup" element={<AuthPage mode="signup" />} />
        <Route path="/about" element={<About />} />
      </Routes>
      <Footer />
    </>
  );
}
