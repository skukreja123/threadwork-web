import { Link } from 'react-router-dom';

/*
  How it works: from an idea to the order at the door, in seven steps, each with a real screenshot of the studio.
  The steps are a true sequence, so they are numbered; a stitched seam runs down the page between them.
*/
const STEPS = [
  {
    id: 'choose',
    title: 'Choose a piece',
    text: 'Pick a T-shirt, polo, oversized tee or hoodie, a women’s top or the ribbed crop tank. Every piece shows its price before you start.',
    tips: [
      'White or black fabric',
      'Short or full sleeves where the piece has them (full sleeves Rs. 300 more)',
    ],
    pics: [['choose', 'The collection: men’s and women’s pieces with their prices']],
  },
  {
    id: 'add',
    title: 'Add your design',
    text: 'There are four ways to bring your idea in, and you can mix them.',
    tips: [
      'Upload: your own picture or logo. One tap removes its background.',
      'From a photo: take a design, logo or subject from any photo, then touch it up with a brush.',
      'Text: names, numbers or a short line, in the lettering and colour you like.',
      'Draw with AI: describe it in words. Every account gets 2 AI pictures free.',
    ],
    note: (
      <>
        Short of ideas? Start from one of the <Link to="/designs">ready designs</Link> and change
        it.
      </>
    ),
    pics: [['add', 'The four ways to add a design: Upload, From a photo, Text, Draw with AI']],
  },
  {
    id: 'place',
    title: 'Place it where you want',
    text: 'Choose a spot or drag the picture on the garment, then set its size in centimetres.',
    tips: [
      'Spots: chest, shoulders, sleeves, the back, and the collar tips on polos',
      'Up to 6 pictures on each side, front and back',
      'A warning shows if a picture will print blurry at its size, with the size that fixes it',
    ],
    pics: [
      [
        'place-photo',
        'A picture placed on the left chest of a white polo, shown on the real product photo',
      ],
      ['place-spots', 'The spots to choose from, and the size slider in centimetres'],
    ],
  },
  {
    id: 'finish',
    title: 'Print or embroidery',
    text: 'Choose the finish for each picture. Print is smooth ink and works with any picture. Embroidery is raised thread, Rs. 400 more per picture, best for logos, names and bold shapes.',
    tips: [
      'The studio checks if a design will embroider well: no photos, not too many colours, lines and letters big enough',
      'If something is too small, one tap makes it the right size',
    ],
    pics: [
      ['finish', 'Print and Embroidery side by side, with “Good for embroidery at this size.”'],
    ],
  },
  {
    id: 'preview',
    title: 'See it before you pay',
    text: 'Turn your piece around in 3D, or see it on the real product photo in the colour you chose.',
    tips: [
      'Save image or Share: ask friends what they think',
      'Save design: keep it in My designs and finish it later, on any device',
    ],
    pics: [['preview-3d', 'The polo in 3D with an embroidered picture on the chest']],
  },
  {
    id: 'delivery',
    title: 'Sizes and delivery',
    text: 'Choose how many of each size, from S to XXL; mixing sizes for a team or a family is fine. Then add who it goes to and where.',
    tips: [
      'Chest and length in cm next to every size',
      'The price is worked out line by line before you order',
      'A note for the workshop: a deadline, or a landmark for the courier',
    ],
    note: 'You log in to order, so you can follow it and find it again.',
    pics: [['delivery', 'The delivery page: sizes, address, and the order with its price']],
  },
  {
    id: 'follow',
    title: 'We make it and send it',
    text: 'We confirm your order, then cut, print or stitch it, and send it to your door. Follow it in My designs under Past orders.',
    stages: ['Received', 'Being made', 'On its way', 'Delivered'],
    tips: ['Order again in one tap, or edit a copy for the next one'],
    pics: [['follow', 'Past orders, each with where it stands and Order again']],
  },
];

export default function HowItWorks() {
  return (
    <div className="how">
      <header className="how-hero wrap">
        <h1>From your idea to your door</h1>
        <p className="sub">
          Seven steps, all in the studio. Here is what each one looks like, so you know what to
          expect.
        </p>
        <nav className="how-route" aria-label="The steps">
          {STEPS.map((s, i) => (
            <a key={s.id} href={'#' + s.id}>
              <span>{i + 1}</span>
              {s.title}
            </a>
          ))}
        </nav>
      </header>

      <ol className="how-steps wrap">
        {STEPS.map((s, i) => (
          <li key={s.id} id={s.id} className={'how-step' + (s.pics.length > 1 ? ' two' : '')}>
            <div className="how-text">
              <span className="how-num" aria-hidden="true">
                {i + 1}
              </span>
              <h2>{s.title}</h2>
              <p>{s.text}</p>
              {s.stages && (
                <ol className="how-stages" aria-label="Where your order stands">
                  {s.stages.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ol>
              )}
              <ul className="how-tips">
                {s.tips.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
              {s.note && <p className="how-note">{s.note}</p>}
            </div>
            <div className="how-pics">
              {s.pics.map(([src, alt]) => (
                <figure key={src} className="how-shot">
                  <img src={`/how/${src}.webp`} alt={alt} loading="lazy" />
                </figure>
              ))}
            </div>
          </li>
        ))}
      </ol>

      <section className="how-end wrap" aria-labelledby="how-end-h">
        <div>
          <h2 id="how-end-h">What it costs</h2>
          <dl className="how-costs">
            <div>
              <dt>The piece</dt>
              <dd>its price, shown on every product</dd>
            </div>
            <div>
              <dt>Full sleeves</dt>
              <dd>Rs. 300 more</dd>
            </div>
            <div>
              <dt>Embroidery</dt>
              <dd>Rs. 400 more per picture</dd>
            </div>
            <div>
              <dt>Print</dt>
              <dd>included</dd>
            </div>
          </dl>
          <p className="mu">
            Multiplied by the number of pieces. You see the total before you order.
          </p>
        </div>
        <div className="how-go">
          <h2>Ready when you are</h2>
          <Link className="btn chalk lg" to="/#collection">
            Start designing
          </Link>
          <Link className="btn ghost lg" to="/designs">
            Browse ready designs
          </Link>
        </div>
      </section>
    </div>
  );
}
