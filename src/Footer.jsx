import { Link, useNavigate } from 'react-router-dom';

export default function Footer() {
  const navigate = useNavigate();
  return (
    <footer className="foot">
      <div className="wrap footin">
        <Link to="/" className="logo">
          thread<i>work</i>
        </Link>
        <nav>
          {[
            ['collection', 'Collection'],
            ['plans', 'Plans'],
            ['contact', 'Contact'],
          ].map(([id, label]) => (
            <button key={id} className="lnk" onClick={() => navigate('/#' + id)}>
              {label}
            </button>
          ))}
        </nav>
        <span className="mu">© {new Date().getFullYear()} Threadwork</span>
      </div>
    </footer>
  );
}
