import { api } from './client';
import { dropShared, fetchShared, useShared } from './shared';

/*
  The admin's lists, shared by the overview, the tabs, the alerts bell and the AI usage bar: each is asked for once
  and kept, so opening the workshop or going back to a tab doesn't ask the server again. The alerts check (every
  minute) refreshes them all, and every page showing one updates with it.
*/
const FETCH = {
  orders: () => api.admin.orders(),
  users: () => api.admin.users(),
  messages: () => api.admin.messages(),
  products: () => api.admin.products(),
  picks: () => api.admin.picks(),
  aiUsage: () => api.admin.aiUsage(),
};
const fetcher = (name) =>
  name.startsWith('designs:') ? () => api.admin.designs(name.slice(8)) : FETCH[name];

/** [data or null, error, reload] for one admin list: 'orders', 'users', 'designs:pending', … */
export function useAdmin(name) {
  return useShared('admin:' + name, fetcher(name), { fresh: 60_000 });
}

/** Asks the server again for one admin list and shares the answer. */
export const refreshAdmin = (name) => fetchShared('admin:' + name, fetcher(name), true);

/** After the admin changes the shop (products, picks, designs): the shop pages ask the server next time. */
export function shopChanged() {
  dropShared('products');
  dropShared('picks');
  dropShared('gallery');
}
