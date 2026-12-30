import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/api/client';

/*
  The admin's notifications: Pro payment requests, messages, designs waiting for approval, new orders and new
  sign-ups, newest first. Checked every minute while the portal is open. "Unread" is anything newer than the last
  time the list was opened in this browser. Staff see new orders only.
  With desktop alerts switched on, the browser also pops up a notice for anything new while the tab is hidden.
*/
const SEEN = 'naqsh-admin-alerts-seen';
const EVERY = 60_000;
const WEEK = 7 * 86400_000;
const seenAt = () => Number(localStorage.getItem(SEEN)) || 0;
const AI_FIRST = 'naqsh-admin-ai-alert'; // when each AI usage alert was first seen, so it stays read once read

/** The moment an alert with this id was first raised in this browser (kept for today's alerts only). */
function firstSeen(id) {
  let all = {};
  try {
    all = JSON.parse(localStorage.getItem(AI_FIRST)) || {};
  } catch {
    /* start again */
  }
  if (!all[id]) {
    all = Object.fromEntries(
      Object.entries(all).filter(([k]) => k.slice(3, 13) === id.slice(3, 13))
    );
    all[id] = new Date().toISOString();
    localStorage.setItem(AI_FIRST, JSON.stringify(all));
  }
  return all[id];
}

/** Turns the shop's lists into one list of notices. */
export function toAlerts({
  orders = [],
  messages = [],
  designs = [],
  users = [],
  ai = null,
  waitlist = [],
}) {
  const now = Date.now(),
    list = [];
  // today's free AI allowance: once at 80%, once when it is used up
  if (ai && ai.limit) {
    const k = ai.today / ai.limit,
      step = k >= 1 ? 100 : k >= 0.8 ? 80 : 0;
    if (step) {
      const id = `ai-${ai.days?.at(-1)?.day || ''}-${step}`,
        at = new Date(ai.resets_at).toLocaleTimeString('en-US', {
          timeZone: 'Asia/Karachi',
          hour: 'numeric',
          minute: '2-digit',
        });
      list.push({
        id,
        kind: 'ai',
        title:
          step === 100
            ? "Today's free AI pictures are used up"
            : "80% of today's free AI pictures used",
        sub: `${ai.today} of ${ai.limit} · resets at ${at}`,
        at: firstSeen(id),
        tab: 'overview',
      });
    }
  }
  for (const m of messages) {
    const pro = /^Naqsh Pro/.test(m.body || ''),
      paid = /^Naqsh Pro payment/.test(m.body || ''), // otherwise they asked for the number to pay
      line = (k) => (m.body.match(new RegExp('^' + k + ': (.*)$', 'm')) || [])[1];
    list.push(
      pro
        ? {
            id: 'm' + m.id,
            kind: 'pro',
            title: paid ? 'Pro payment to check' : 'Pro request: send payment details',
            sub: `${m.email} · ${line('Months') || ''} · ${line('Transaction ID') || 'not paid yet'}`,
            at: m.created_at,
            tab: 'messages',
          }
        : {
            id: 'm' + m.id,
            kind: 'message',
            title: 'Message from ' + m.name,
            sub: (m.body || '').slice(0, 80),
            at: m.created_at,
            tab: 'messages',
          }
    );
  }
  for (const d of designs)
    list.push({
      id: 'd' + d.id,
      kind: 'design',
      title: 'Design waiting for approval',
      sub: d.name,
      at: d.updated_at,
      tab: 'designs',
    });
  for (const o of orders)
    if (o.status === 'new')
      list.push({
        id: 'o' + o.id,
        kind: 'order',
        title: 'New order ' + o.code,
        sub: `${o.customer?.name || ''} · ${o.product_name} · Rs. ${Number(o.total).toLocaleString('en-PK')}`,
        at: o.created_at,
        tab: 'orders',
      });
  for (const u of users)
    if (u.role === 'customer' && u.created_at && now - new Date(u.created_at) < WEEK)
      list.push({
        id: 'u' + u.id,
        kind: 'user',
        title: 'New sign-up',
        sub: `${u.name} · ${u.email}`,
        at: u.created_at,
        tab: 'users',
      });
  // Founding 100 sign-ups from the last week
  for (const w of waitlist)
    if (w.created_at && now - new Date(w.created_at) < WEEK)
      list.push({
        id: 'w' + w.id,
        kind: 'founding',
        title: w.founding ? `Founding member #${w.place}` : `On the list: #${w.place}`,
        sub: `${w.name} · ${w.contact}`,
        at: w.created_at,
        tab: 'founding',
      });
  return list.filter((x) => x.at).sort((a, b) => new Date(b.at) - new Date(a.at));
}

export default function useAdminAlerts(user) {
  const admin = user.role === 'admin',
    [alerts, setAlerts] = useState([]),
    [seen, setSeen] = useState(seenAt),
    known = useRef(null); // ids already shown, so a desktop notice pops up once per new thing
  const check = useCallback(async () => {
    const opt = (p) => p.catch(() => []);
    const [orders, messages, designs, users, ai, waitlist] = await Promise.all([
      opt(api.admin.orders()),
      admin ? opt(api.admin.messages()) : [],
      admin ? opt(api.admin.designs('pending')) : [],
      admin ? opt(api.admin.users()) : [],
      admin ? api.admin.aiUsage().catch(() => null) : null,
      admin ? opt(api.admin.waitlist()) : [],
    ]);
    const list = toAlerts({ orders, messages, designs, users, ai, waitlist });
    // a desktop notice for what arrived since the last check, while the admin is in another tab
    if (
      known.current &&
      document.hidden &&
      'Notification' in window &&
      Notification.permission === 'granted'
    )
      for (const a of list.filter((x) => !known.current.has(x.id)).slice(0, 3))
        new Notification('Naqsh: ' + a.title, { body: a.sub, tag: a.id });
    known.current = new Set(list.map((x) => x.id));
    setAlerts(list);
  }, [admin]);
  useEffect(() => {
    check();
    const t = setInterval(check, EVERY);
    const back = () => !document.hidden && check(); // fresh as soon as the admin comes back to the tab
    document.addEventListener('visibilitychange', back);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', back);
    };
  }, [check]);
  const unread = alerts.filter((a) => new Date(a.at) > seen);
  const markRead = () => {
    const t = Date.now();
    localStorage.setItem(SEEN, String(t));
    setSeen(t);
  };
  // the tab's title shows how many are unread, like a mail inbox
  useEffect(() => {
    const base = 'Workshop · Naqsh';
    document.title = unread.length ? `(${unread.length}) ${base}` : base;
    return () => {
      document.title = 'Naqsh';
    };
  }, [unread.length]);
  return { alerts, unread, seen, markRead, refresh: check };
}
