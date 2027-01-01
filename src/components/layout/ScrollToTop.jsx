import { useEffect } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

/**
 * A new page opens at its top, not at the scroll position of the page the link was on (a footer link used to
 * open the next page at its bottom). Links to a spot on a page (/#collection) still go to that spot, and Back and
 * Forward keep the browser's own memory of where you were.
 */
export default function ScrollToTop() {
  const { pathname, hash } = useLocation(),
    type = useNavigationType();
  useEffect(() => {
    if (hash || type === 'POP') return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname, hash, type]);
  return null;
}
