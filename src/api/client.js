// the API's address, e.g. https://naqsh-api.onrender.com (a slash at the end is ignored)
const ORIGIN = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/+$/, '');
const BASE = ORIGIN + '/api';
// pictures on the API server come as /uploads/...; full addresses and in-browser pictures (data:, blob:) are used as they are
export const imgSrc = (u) => (u ? (/^(https?:|data:|blob:)/.test(u) ? u : ORIGIN + u) : null);
/** The reverse: a picture already on our server goes back as its short /uploads/… path, which the server accepts. */
export const ownPath = (u) =>
  u && u.startsWith(ORIGIN + '/uploads/') ? u.slice(ORIGIN.length) : u;
let token = localStorage.getItem('tw-token');
export const getUser = () => {
  try {
    return JSON.parse(localStorage.getItem('tw-user'));
  } catch {
    return null;
  }
};
async function call(path, method = 'GET', body) {
  const r = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Object.assign(new Error(d.error || 'Something went wrong'), { status: r.status });
  return d;
}
async function upload(file) {
  const fd = new FormData();
  fd.append('file', file);
  const r = await fetch(BASE + '/admin/uploads', {
    method: 'POST',
    headers: token ? { Authorization: 'Bearer ' + token } : {},
    body: fd,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Upload failed');
  return d;
}
const keep = (r) => {
  token = r.token;
  localStorage.setItem('tw-token', token);
  localStorage.setItem('tw-user', JSON.stringify(r.user));
  return r;
};
export const api = {
  login: (email, password) => call('/auth/login', 'POST', { email, password }).then(keep),
  google: (credential) => call('/auth/google', 'POST', { credential }).then(keep),
  signup: (name, email, password) =>
    call('/auth/signup', 'POST', { name, email, password }).then(keep),
  logout() {
    token = null;
    localStorage.removeItem('tw-token');
    localStorage.removeItem('tw-user');
  },
  products: () => call('/products'),
  message: (b) => call('/messages', 'POST', b),
  ai: (prompt) => call('/ai/generate', 'POST', { prompt }),
  /** the studio's translator: { text, to, mode: 'name'|'phrase' } → { options: [{ text, back }], left } */
  translate: (b) => call('/translate', 'POST', b),
  /** the signed-in user's plan: { plan, pro_until, ai: {used, limit}, designs: {used, limit} } (limit null: no limit) */
  plan: () => call('/me/plan'),
  /** public: { pro_price, free_ai, pro_ai, free_designs, pro_designs, jazzcash, easypaisa, pay_name } */
  plans: () => call('/plans'),
  /** before saving or sharing an image: { clean, left }; counts one of the free plan's clean images */
  cleanImage: () => call('/me/clean-image', 'POST'),
  picks: () => call('/picks'),
  order: (b) => call('/orders', 'POST', b),
  myOrders: () => call('/orders/mine'),
  designs: {
    gallery: (category, productId) => {
      const q = new URLSearchParams();
      if (category) q.set('category', category);
      if (productId) q.set('productId', productId);
      return call('/designs/gallery' + (q.toString() ? '?' + q : ''));
    },
    get: (id) => call('/designs/' + id),
    mine: () => call('/designs/mine'),
    create: (b) => call('/designs', 'POST', b),
    update: (id, b) => call('/designs/' + id, 'PUT', b),
    remove: (id) => call('/designs/' + id, 'DELETE'),
    publish: (id, category) => call('/designs/' + id + '/publish', 'POST', { category }),
    unpublish: (id) => call('/designs/' + id + '/unpublish', 'POST'),
    shareLink: (id) => call('/designs/' + id + '/share-link', 'POST'),
  },
  admin: {
    upload,
    orders: () => call('/admin/orders'),
    status: (id, s) => call('/admin/orders/' + id + '/status', 'PATCH', { status: s }),
    designs: (status) => call('/admin/designs' + (status ? '?status=' + status : '')),
    review: (id, b) => call('/admin/designs/' + id, 'PATCH', b),
    deleteDesign: (id) => call('/admin/designs/' + id, 'DELETE'),
    picks: () => call('/admin/picks'),
    addPick: (b) => call('/admin/picks', 'POST', b),
    savePick: (id, b) => call('/admin/picks/' + id, 'PUT', b),
    movePick: (id, by) => call('/admin/picks/' + id + '/move', 'POST', { by: String(by) }),
    delPick: (id) => call('/admin/picks/' + id, 'DELETE'),
    products: () => call('/admin/products'),
    addProduct: (b) => call('/admin/products', 'POST', b),
    saveProduct: (id, b) => call('/admin/products/' + id, 'PUT', b),
    delProduct: (id) => call('/admin/products/' + id, 'DELETE'),
    users: () => call('/admin/users'),
    role: (id, r) => call('/admin/users/' + id + '/role', 'PATCH', { role: r }),
    grantPro: (id, months, note) => call('/admin/users/' + id + '/pro', 'POST', { months, note }),
    revokePro: (id) => call('/admin/users/' + id + '/pro', 'DELETE'),
    planSettings: (b) => call('/admin/plans', 'PUT', b),
    proHistory: (id) => call('/admin/users/' + id + '/pro'),
    messages: () => call('/admin/messages'),
    aiUsage: () => call('/admin/ai-usage'),
    waitlist: () => call('/admin/waitlist'),
  },
  // the Founding 100: public sign-up and counter
  waitlist: {
    count: () => call('/waitlist/count'),
    join: (b) => call('/waitlist', 'POST', b),
  },
};
