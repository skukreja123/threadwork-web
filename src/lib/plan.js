/*
  The free plan and Naqsh Pro, in one place, so prices and limits are changed here only.
  The limits themselves are checked by the server (its settings FREE_AI_PER_MONTH and so on); these numbers are for
  the words on the page, and the server's answer from /api/me/plan wins where they differ.

  Pro is sold by hand for now: the customer sends the money by JazzCash or Easypaisa, sends the reference through the
  upgrade form, and an admin switches Pro on in Admin → Customers and staff.
  Set the numbers to send money to in Vercel: VITE_PAY_JAZZCASH, VITE_PAY_EASYPAISA and VITE_PAY_NAME (the account
  holder's name). Without them, the form says the payment details will be sent by email.
*/
export const FREE = { ai: 10, designs: 10 };
export const PRO = { price: 599, ai: 100, designs: 100 };

export const PAY = {
  jazzcash: import.meta.env.VITE_PAY_JAZZCASH || '',
  easypaisa: import.meta.env.VITE_PAY_EASYPAISA || '',
  name: import.meta.env.VITE_PAY_NAME || '',
};

/** Shirt orders and delivery: closed until VITE_ORDERS_OPEN is "true". The studio stays free to use. */
export const ORDERS_OPEN = import.meta.env.VITE_ORDERS_OPEN === 'true';

/** "3 of 10 left", or null when there is no limit. */
export const left = (u) => (u && u.limit != null ? Math.max(0, u.limit - u.used) : null);

/** e.g. "26 January 2027" */
export const longDate = (iso) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
