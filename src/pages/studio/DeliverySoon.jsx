import '@fontsource/noto-nastaliq-urdu/700';

/**
 * What "Continue to delivery" opens while shirt orders are closed (VITE_DELIVERY_OPEN not "true"):
 * a rider with a Naqsh parcel on a stitched road, and the way back to the design.
 */
export default function DeliverySoon({ onBack }) {
  return (
    <section className="dsoon" aria-labelledby="dsoon-h">
      <div className="dsoon-scene" aria-hidden="true">
        <span className="dsoon-sun" />
        <span className="dsoon-cloud c1" />
        <span className="dsoon-cloud c2" />
        <svg className="dsoon-rider" viewBox="-60 0 320 170">
          <g className="dsoon-bob">
            {/* the parcel, taped, with the Naqsh stamp */}
            <rect
              x="18"
              y="38"
              width="78"
              height="62"
              rx="6"
              fill="#d9a85b"
              stroke="#141943"
              strokeWidth="4"
            />
            <rect x="52" y="38" width="10" height="62" fill="#f3d64b" />
            <circle cx="40" cy="70" r="15" fill="#f3d64b" stroke="#141943" strokeWidth="3" />
            <text x="40" y="79" textAnchor="middle" className="dsoon-stamp">
              نقش
            </text>
            {/* scooter body and rider */}
            <path
              d="M14 104h150l26-38h22l-8 14h-8l-22 40H30z"
              fill="#f7f3ea"
              stroke="#141943"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path d="M190 66l14-30" stroke="#141943" strokeWidth="5" strokeLinecap="round" />
            <path d="M198 36h18" stroke="#141943" strokeWidth="5" strokeLinecap="round" />
            <path
              d="M112 104l10-40c2-8 10-12 18-10l16 4-8 26h22"
              fill="none"
              stroke="#141943"
              strokeWidth="12"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M138 58l30 6 20-16"
              fill="none"
              stroke="#141943"
              strokeWidth="10"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="140" cy="30" r="17" fill="#f3d64b" stroke="#141943" strokeWidth="4" />
            <path d="M126 30h30" stroke="#141943" strokeWidth="4" />
          </g>
          <g className="dsoon-wheel" style={{ transformOrigin: '46px 136px' }}>
            <circle cx="46" cy="136" r="22" fill="#141943" />
            <circle cx="46" cy="136" r="9" fill="#f7f3ea" />
            <path d="M46 116v40M26 136h40" stroke="#f7f3ea" strokeWidth="3" />
          </g>
          <g className="dsoon-wheel" style={{ transformOrigin: '196px 136px' }}>
            <circle cx="196" cy="136" r="22" fill="#141943" />
            <circle cx="196" cy="136" r="9" fill="#f7f3ea" />
            <path d="M196 116v40M176 136h40" stroke="#f7f3ea" strokeWidth="3" />
          </g>
          <path
            className="dsoon-speed"
            d="M-30 70h34M-46 88h40M-24 52h22"
            stroke="#f3d64b"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </svg>
        <span className="dsoon-road" />
      </div>
      <div className="dsoon-text">
        <h1 id="dsoon-h">Delivery opens soon</h1>
        <p>
          We’re getting the workshop ready. Your design stays here in the studio: save it now and
          order it the day we open.
        </p>
        <button className="btn chalk lg" onClick={onBack}>
          Back to my design
        </button>
      </div>
    </section>
  );
}
