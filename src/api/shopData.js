import { useEffect } from 'react';
import { api } from './client';
import { useShared } from './shared';
import { recall, remember } from '@/utils/cache';

/*
  The shop's data, shared by every page: fetched once, then kept while moving around the site (see shared.js).
  Products and the gallery also keep a copy in this browser, so a return visit shows them before the server answers.
*/
const MIN = 60_000;

/** The products in the shop: [list or null, error, reload]. */
export function useProducts() {
  const r = useShared('products', api.products, { fresh: 5 * MIN, initial: recall('products') });
  useEffect(() => {
    if (r[0]) remember('products', r[0]);
  }, [r[0]]); // eslint-disable-line react-hooks/exhaustive-deps
  return r;
}

/** Published designs, optionally for one category or product. The server marks the visitor's own, so it is kept per person. */
export function useGallery(userId, category = '', productId = '') {
  return useShared(
    ['gallery', userId || 'guest', category, productId].join(':'),
    () => api.designs.gallery(category, productId),
    { fresh: 2 * MIN }
  );
}

/** Popular picks for the studio. */
export function usePicks() {
  return useShared('picks', api.picks, { fresh: 10 * MIN });
}
