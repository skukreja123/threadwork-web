/** Scrolls smoothly to the element with this id (a section of the page). */
export const go = (id) => {
  const e = document.getElementById(id);
  if (e) e.scrollIntoView({ behavior: 'smooth' });
};
