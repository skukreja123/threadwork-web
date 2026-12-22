import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Flat from './Flat';
import { api, imgSrc } from './api';
import { COLORS } from './shapes';

const VALUES = [
  [
    'preview',
    'See it in 3D before you order',
    'Turn your garment and check the placement before placing an order.',
  ],
  [
    'finish',
    'Print or embroidery on every design',
    'Choose the finish that suits each design on your piece.',
  ],
  [
    'sides',
    'Front and back designs',
    'Create a separate design for the front and back of your garment.',
  ],
];

const STEPS = [
  ['Choose a piece', 'Pick a garment from the collection and choose its colour.'],
  ['Place your art', 'Add a picture and position it on the front, back, or both.'],
  ['We make it', 'Choose print or embroidery, add your delivery details, and place your order.'],
];

function ValueIcon({ kind }) {
  if (kind === 'preview') {
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <path d="M7 24s6-11 17-11 17 11 17 11-6 11-17 11S7 24 7 24Z" />
        <circle cx="24" cy="24" r="5" />
      </svg>
    );
  }
  if (kind === 'finish') {
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <path d="m8 16 8-7 8 4 8-4 8 7-5 7-4-3v18H17V20l-4 3-5-7Z" />
        <path d="M21 21h6m-6 5h6m-6 5h6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path d="m8 16 8-7 8 4 8-4 8 7-5 7-4-3v18H17V20l-4 3-5-7Z" />
      <path d="M24 13v25" />
    </svg>
  );
}

export default function About() {
  const navigate = useNavigate();
  const [product, setProduct] = useState(undefined);
  const [productError, setProductError] = useState('');
  const [side, setSide] = useState('front');

  useEffect(() => {
    const previousTitle = document.title;
    document.title = 'About | Threadwork';
    return () => {
      document.title = previousTitle;
    };
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => entry.isIntersecting && entry.target.classList.add('in')),
      { threshold: 0.12 }
    );
    document.querySelectorAll('.about .rv').forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    api
      .products()
      .then((products) =>
        setProduct(
          products.find((item) => item.imageUrl || item.backImageUrl) || products[0] || null
        )
      )
      .catch((error) => {
        setProduct(null);
        setProductError(error.message);
      });
  }, []);

  return (
    <main className="about">
      <section className="wrap about-hero rv">
        <p className="eyebrow">About Threadwork</p>
        <h1 className="about-title">
          {'Made to wear your point of view.'.split(' ').map((word, index) => (
            <span className="w" key={word + index}>
              <span style={{ animationDelay: index * 110 + 'ms' }}>{word}&nbsp;</span>
            </span>
          ))}
        </h1>
        <p className="about-lead">
          Pick a piece, place your own art, and preview your design before ordering.
        </p>
        <svg className="about-stitch" viewBox="0 0 360 24" role="presentation" aria-hidden="true">
          <path d="M2 12c28-14 48 14 76 0s48 14 76 0 48 14 76 0 48 14 76 0 38 8 52 0" />
        </svg>
      </section>

      <section className="wrap sec about-story rv">
        <div>
          <p className="eyebrow">Our story</p>
          <h2>An idea you can wear.</h2>
          <p>
            Threadwork is a custom apparel studio where you can choose a garment, place your art,
            and select print or embroidery.
          </p>
          <p className="about-placeholder">
            We bring thoughtful design tools and considered finishes together, so every piece starts
            with your idea and ends with something made to feel like yours.
          </p>
        </div>
        <div className="about-product box">
          <div className="row c" role="group" aria-label="Product photo side">
            <button
              className={'chip' + (side === 'front' ? ' on' : '')}
              aria-pressed={side === 'front'}
              onClick={() => setSide('front')}
            >
              Front
            </button>
            <button
              className={'chip' + (side === 'back' ? ' on' : '')}
              aria-pressed={side === 'back'}
              onClick={() => setSide('back')}
            >
              Back
            </button>
          </div>
          <div className="about-product-stage">
            {product === undefined ? (
              <p className="hint">Loading a product preview…</p>
            ) : product?.[side === 'front' ? 'imageUrl' : 'backImageUrl'] ? (
              <img
                src={imgSrc(product[side === 'front' ? 'imageUrl' : 'backImageUrl'])}
                alt={product.name + ' ' + side + ' view'}
              />
            ) : (
              <Flat pid={product?.base || 'tee'} color={product?.color || COLORS[1]} side={side} />
            )}
          </div>
          {side === 'back' && !product?.backImageUrl && (
            <p className="hint" role="status">
              No back photo has been added for this product yet; showing the flat back view.
            </p>
          )}
          {productError && (
            <p className="hint" role="status">
              The product photo could not be loaded. Showing a flat garment preview instead.
            </p>
          )}
          <p className="cap">{product?.name || 'A piece from the collection'}</p>
        </div>
      </section>

      <section className="wrap sec about-values rv">
        <p className="eyebrow">What we stand for</p>
        <h2>Make it yours, your way.</h2>
        <div className="cols">
          {VALUES.map(([icon, title, copy]) => (
            <article className="box about-value" key={title}>
              <ValueIcon kind={icon} />
              <h3>{title}</h3>
              <p className="mu">{copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="wrap sec about-steps rv">
        <p className="eyebrow">How we work</p>
        <h2>From idea to order.</h2>
        <div className="cols">
          {STEPS.map(([title, copy], index) => (
            <article className="box" key={title}>
              <span className="num">{index + 1}</span>
              <h3>{title}</h3>
              <p className="mu">{copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="wrap sec about-cta rv">
        <div>
          <p className="eyebrow">Your idea, your piece</p>
          <h2>Ready to make yours?</h2>
        </div>
        <div className="row">
          <button className="btn" onClick={() => navigate('/')}>
            Start designing
          </button>
          <button className="btn ghost" onClick={() => navigate('/#contact')}>
            Contact us
          </button>
        </div>
      </section>
    </main>
  );
}
