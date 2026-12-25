import Logo from '@/components/layout/Logo';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { AuthForm } from '@/auth/AuthForm';
import { PATHS } from '@/lib/garment/shapes';
const POINTS = [
  ['3D preview', 'Turn your piece around before you order.'],
  ['Print or embroidery', 'Choose the finish for every design.'],
  ['Front and back', 'Place a picture on the chest, shoulder, sleeve or back.'],
];
export default function AuthPage({ mode }) {
  const { user, setUser } = useAuth(),
    nav = useNavigate(),
    loc = useLocation();
  if (user) return <Navigate to="/" replace />;
  const done = (u) => {
    setUser(u);
    nav((loc.state && loc.state.from) || (['admin', 'staff'].includes(u.role) ? '/admin' : '/'), {
      replace: true,
    });
  };
  return (
    <div className="authpage">
      <aside className="authside">
        <Logo light />
        <div>
          <h1>Your picture, placed where you want it.</h1>
          <ul>
            {POINTS.map((p) => (
              <li key={p[0]}>
                <b>{p[0]}</b>
                <span>{p[1]}</span>
              </li>
            ))}
          </ul>
        </div>
        <svg viewBox="-10 20 420 420" className="sideshirt" aria-hidden="true">
          <path d={PATHS.s} className="piece" />
          <path
            d="M200 120V370M200 120l-7 14M200 120l7 14M200 370l-7-14M200 370l7-14"
            className="grain"
          />
          <path d="M100 250h10M290 250h10M190 400v-10M210 400v-10" className="notch" />
          <text x="214" y="250" className="pattern-note">
            Front
          </text>
          <text x="214" y="274" className="pattern-note small">
            cut 1 on fold
          </text>
        </svg>
      </aside>
      <main className="authmain">
        <div className="authwrap">
          <Logo className="mobonly" />
          <AuthForm
            mode={mode}
            onModeChange={(m) => nav('/' + m, { replace: true, state: loc.state })}
            onDone={done}
          />
          <Link to="/" className="backlink">
            ← Back to the shop
          </Link>
        </div>
      </main>
    </div>
  );
}
