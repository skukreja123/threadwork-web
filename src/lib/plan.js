/*
  The free plan and Naqsh Pro.
  The price and the numbers to pay to are set by the admin in Admin → Naqsh Pro and come from the server
  (/api/plans, read by AuthContext as `plans`); the limits are the server's settings (FREE_AI_PER_MONTH and so on).
  The numbers below are only used until the server answers, or if it can't be reached.

  Pro is sold by hand for now: the customer sends the money by JazzCash or Easypaisa, sends the reference through the
  upgrade form, and an admin switches Pro on in Admin → Customers and staff.
  VITE_PAY_JAZZCASH, VITE_PAY_EASYPAISA and VITE_PAY_NAME in Vercel still work, for numbers not set in the admin.
*/
export const FREE = { ai: 10, designs: 10, clean: 4 };
export const PRO = { price: 599, ai: 100, designs: 100 };

export const PAY = {
  jazzcash: import.meta.env.VITE_PAY_JAZZCASH || '',
  easypaisa: import.meta.env.VITE_PAY_EASYPAISA || '',
  name: import.meta.env.VITE_PAY_NAME || '',
};

/** The server's /api/plans answer, shaped for the pages: { price, free: {ai, designs}, pro: {ai, designs}, pay }. */
export function plansFrom(info) {
  const i = info || {};
  return {
    price: i.pro_price ?? PRO.price,
    free: {
      ai: i.free_ai ?? FREE.ai,
      designs: i.free_designs ?? FREE.designs,
      clean: i.free_clean_images ?? FREE.clean,
    },
    pro: { ai: i.pro_ai ?? PRO.ai, designs: i.pro_designs ?? PRO.designs },
    pay: {
      jazzcash: i.jazzcash || PAY.jazzcash,
      easypaisa: i.easypaisa || PAY.easypaisa,
      name: i.pay_name || PAY.name,
    },
  };
}

/** "Rs. 1,797" */
export const rs = (n) => 'Rs. ' + Number(n).toLocaleString('en-PK');

/**
 * Shirt orders and delivery: closed until VITE_DELIVERY_OPEN is "true". The studio stays free to use, and while
 * closed "Continue to delivery" opens a "Delivery opens soon" page. (Renamed from VITE_ORDERS_OPEN, so a site that
 * still has the old setting stays closed until delivery is switched on on purpose.)
 */
export const ORDERS_OPEN = import.meta.env.VITE_DELIVERY_OPEN === 'true';

/** "3 of 10 left", or null when there is no limit. */
export const left = (u) => (u && u.limit != null ? Math.max(0, u.limit - u.used) : null);

/** e.g. "26 January 2027" */
export const longDate = (iso) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
