import { Link, useNavigate } from 'react-router-dom';

export default function Footer() {
  const navigate = useNavigate();
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="foot-main">
          <div className="foot-brand">
            <Link to="/" className="logo">
              <span className="logo-mark" aria-hidden="true">
                TW
              </span>
              thread<i>work</i>
            </Link>
            <p>Choose a piece, place your art, and preview it before you order.</p>
          </div>
          <div className="foot-explore">
            <p className="foot-label">Explore</p>
            <nav aria-label="Footer navigation">
              <button className="lnk" onClick={() => navigate('/#collection')}>
                Collection
              </button>
              <button className="lnk" onClick={() => navigate('/#plans')}>
                Plans
              </button>
              <button className="lnk" onClick={() => navigate('/#contact')}>
                Contact
              </button>
              <Link to="/about" className="lnk">
                About
              </Link>
            </nav>
          </div>
          <div className="foot-cta">
            <p className="foot-label">Ready to make it yours?</p>
            <Link to="/#collection" className="btn">
              Start designing
            </Link>
          </div>
        </div>
        <div className="foot-bottom">
          <span>© {new Date().getFullYear()} Threadwork</span>
          <span>Custom apparel, designed your way.</span>
        </div>
      </div>
    </footer>
  );
}
