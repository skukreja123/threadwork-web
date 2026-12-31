import { Link } from 'react-router-dom';
import '@fontsource/noto-nastaliq-urdu/700';

/**
 * /payment while online payment isn't open yet: a coin with the Naqsh mark drops
 * into a stitched pouch, again and again, and the way back to designing.
 * It says nothing about payment methods or terms: those aren't decided yet.
 */
export default function PaymentSoonPage() {
  return (
    <main className="psoon" aria-labelledby="psoon-h">
      <div className="psoon-scene" aria-hidden="true">
        <svg className="psoon-art" viewBox="0 0 320 280">
          {/* the coin, falling and turning */}
          <g className="psoon-coin">
            <g className="psoon-flip">
              <circle r="30" fill="#f3d64b" stroke="#141943" strokeWidth="4" />
              <circle r="21" fill="none" stroke="#141943" strokeWidth="2" strokeDasharray="4 4" />
              <text y="9" textAnchor="middle" className="psoon-mark">
                نقش
              </text>
            </g>
          </g>
          {/* the pouch: cloth with a stitched seam and a drawstring */}
          <path
            d="M86 150c-20 24-30 58-22 84 8 26 40 36 96 36s88-10 96-36c8-26-2-60-22-84z"
            fill="#f7f3ea"
            stroke="#141943"
            strokeWidth="5"
            strokeLinejoin="round"
          />
          <path
            d="M96 168c-14 20-20 44-14 64 6 18 30 26 78 26s72-8 78-26c6-20 0-44-14-64"
            fill="none"
            stroke="#d9a85b"
            strokeWidth="3"
            strokeDasharray="8 7"
            strokeLinecap="round"
            className="psoon-seam"
          />
          <path d="M80 150h160" stroke="#141943" strokeWidth="10" strokeLinecap="round" />
          <path
            d="M232 150c16 6 22 22 14 34M88 150c-16 6-22 22-14 34"
            fill="none"
            stroke="#f3d64b"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle className="psoon-glint" cx="160" cy="210" r="16" fill="#f3d64b" opacity="0" />
        </svg>
        <span className="psoon-thread" />
      </div>
      <div className="psoon-text">
        <h1 id="psoon-h">Payments open soon</h1>
        <p>
          We’re setting up a safe way to pay right here on Naqsh. Until then, design your piece in
          the studio and save it, so it’s ready the day we open.
        </p>
        <div className="psoon-actions">
          <Link to="/#collection" className="btn chalk lg">
            Start designing
          </Link>
          <Link to="/how-it-works" className="lnk light">
            How Naqsh works
          </Link>
        </div>
      </div>
    </main>
  );
}
