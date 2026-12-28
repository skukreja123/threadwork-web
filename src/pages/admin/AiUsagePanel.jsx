import { useEffect, useState } from 'react';
import { api } from '@/api/client';

/*
  How much of Cloudflare's free AI allowance is used today: AI pictures drawn since 00:00 UTC (5 AM in Pakistan),
  against what the free 10,000 neurons a day cover. Drawn as a tape measure, one tick for every 10 pictures, and
  the last 7 days underneath. Checked every minute. Hidden when the server doesn't have the count yet.
*/
const PK = { timeZone: 'Asia/Karachi' };
const EVERY = 60_000;

/** "5:00 AM" in Pakistan time, and "in 6 h 14 min". */
function resetText(iso) {
  const at = new Date(iso),
    left = Math.max(0, at - Date.now()),
    h = Math.floor(left / 3600_000),
    m = Math.round((left % 3600_000) / 60_000);
  const time = at.toLocaleTimeString('en-US', { ...PK, hour: 'numeric', minute: '2-digit' });
  return { time, wait: h ? `${h} h ${m} min` : `${m} min` };
}

/** Normal, close to the limit (80%) or at it. Each level has words too, so it never depends on colour alone. */
export function level(u) {
  if (!u || !u.limit) return 'ok';
  const k = u.today / u.limit;
  return k >= 1 ? 'full' : k >= 0.8 ? 'near' : 'ok';
}

export default function AiUsagePanel() {
  const [u, setU] = useState(null),
    [gone, setGone] = useState(false);
  useEffect(() => {
    let live = true;
    const load = () =>
      api.admin
        .aiUsage()
        .then((x) => live && setU(x))
        .catch(() => live && setGone(true)); // an older server without the count: show nothing
    load();
    const t = setInterval(load, EVERY);
    return () => {
      live = false;
      clearInterval(t);
    };
  }, []);
  if (gone || !u) return null;

  const lv = level(u),
    pct = u.limit ? Math.min(100, Math.round((u.today / u.limit) * 100)) : 0,
    left = Math.max(0, u.limit - u.today),
    { time, wait } = resetText(u.resets_at),
    max = Math.max(1, u.limit, ...u.days.map((d) => d.pictures)),
    ticks = Math.floor(u.limit / 10);
  const status =
    lv === 'full'
      ? 'The free allowance is used up. Draw with AI stops working until it resets.'
      : lv === 'near'
        ? `Almost used up: about ${left} pictures left today.`
        : `About ${left} pictures left today.`;

  return (
    <section className={'apanel aiuse ' + lv} aria-labelledby="aiuse-h">
      <div className="ahead">
        <div>
          <h3 id="aiuse-h">AI pictures today</h3>
          <p className="cap mu">
            Free from Cloudflare: {u.neurons_limit.toLocaleString('en-US')} neurons a day, about{' '}
            {u.neurons_per_picture} for each picture.
          </p>
        </div>
        <p className="aiuse-count">
          <b>{u.today}</b> of {u.limit}
        </p>
      </div>

      <div
        className="tape"
        role="meter"
        aria-label="AI pictures used today"
        aria-valuemin={0}
        aria-valuemax={u.limit}
        aria-valuenow={Math.min(u.today, u.limit)}
        aria-valuetext={`${u.today} of ${u.limit} free pictures, ${pct}%`}
      >
        <div className="tape-fill" style={{ width: pct + '%' }} />
        {Array.from({ length: ticks }, (_, i) => (
          <span
            key={i}
            className={'tick' + ((i + 1) % 5 === 0 ? ' big' : '')}
            style={{ left: (((i + 1) * 10) / u.limit) * 100 + '%' }}
          />
        ))}
      </div>
      <p className="aiuse-status">
        <b>{pct}% used.</b> {status}
      </p>
      <p className="mu aiuse-reset">
        Resets at {time} Pakistan time, in {wait}. Exact figures are in Cloudflare under{' '}
        <a
          href="https://dash.cloudflare.com/?to=/:account/ai/workers-ai"
          target="_blank"
          rel="noreferrer"
        >
          AI, Workers AI
        </a>
        .
      </p>

      <h4 className="aiuse-sub">Last 7 days</h4>
      <ol className="aiuse-days">
        {u.days.map((d) => {
          const day = new Date(d.day + 'T12:00:00Z'),
            name = day.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }),
            full = day.toLocaleDateString('en-GB', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              timeZone: 'UTC',
            });
          return (
            <li key={d.day} title={`${full}: ${d.pictures} pictures`}>
              <span className="aiuse-bar">
                <i
                  style={{ height: (d.pictures / max) * 100 + '%' }}
                  className={d.pictures >= u.limit ? 'over' : ''}
                />
              </span>
              <b>{d.pictures}</b>
              <span className="mu">{name}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
