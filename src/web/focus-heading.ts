import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

/**
 * A button that opens another screen disappears together with the old one, and the keyboard focus
 * with it. This moves the focus to the new heading, so the next Tab continues from there.
 */
export function useFocusOnNewScreen(): void {
  const { pathname } = useLocation();
  const shown = useRef(pathname);

  useEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    if (document.activeElement !== document.body) return;
    for (const heading of document.querySelectorAll<HTMLElement>('.detail h1, .detail h2, h1')) {
      heading.tabIndex = -1;
      // A small screen hides some headings, and a hidden one cannot take the focus.
      heading.focus();
      if (document.activeElement === heading) return;
    }
  }, [pathname]);
}
