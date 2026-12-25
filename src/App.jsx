import { Suspense, lazy } from 'react';
import { Link, Route, Routes, useLocation } from 'react-router-dom';
import Home from './Home';
import Logo from './Logo';
import AuthPage from './AuthPage';
import About from './About';
import Designs from './Designs.jsx';
import HowItWorks from './HowItWorks';
import Footer from './Footer';
import { useAuth } from './auth';
// the studio and the admin portal carry three.js and the photo tools: they load only when someone opens them
const Studio = lazy(() => import('./Studio'));
const Admin = lazy(() => import('./Admin'));
const Loading = () => (
  <main className="page-loading" aria-busy="true">
    <p>Loading…</p>
  </main>
);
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
export default function App() {
  return (
    <>
      <Header />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route
          path="/design/:id"
          element={
            <Suspense fallback={<Loading />}>
              <Studio />
            </Suspense>
          }
        />
        <Route
          path="/admin"
          element={
            <Suspense fallback={<Loading />}>
              <Admin />
            </Suspense>
          }
        />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/signup" element={<AuthPage mode="signup" />} />
        <Route path="/about" element={<About />} />
        <Route path="/designs" element={<Designs />} />
        <Route path="/how-it-works" element={<HowItWorks />} />
      </Routes>
      <Footer />
    </>
  );
}
