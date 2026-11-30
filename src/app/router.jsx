/**
 * Moving between pages without reloading.
 *
 * The server writes every page whole, so a link always works as a plain link.
 * In the browser, a click on a link to this site is taken over: the address
 * changes (History API), the next page's data is read through /api with the
 * same loaders the server used, and the page is drawn when it arrives. Back
 * and forward do the same. Anything the router does not understand (another
 * site, a new tab, a download, a modified click) is left to the browser.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

const RouterContext = createContext(null);

export function RouterProvider({ initialUrl, onNavigate, children }) {
  const [url, setUrl] = useState(initialUrl);
  const [pending, setPending] = useState(false);
  const latest = useRef(0);

  const go = useCallback(
    async (href, { replace = false, scroll = true } = {}) => {
      const target = new URL(href, window.location.href);
      if (target.origin !== window.location.origin) {
        window.location.assign(target.href);
        return;
      }
      const next = `${target.pathname}${target.search}`;
      const ticket = ++latest.current;
      setPending(true);
      try {
        await onNavigate(next);
      } catch {
        // The page could not be read: let the browser load it whole instead,
        // which shows the server's own answer (an error page, or the page).
        window.location.assign(target.href);
        return;
      } finally {
        if (ticket === latest.current) setPending(false);
      }
      if (ticket !== latest.current) return;
      if (replace) window.history.replaceState({}, "", `${next}${target.hash}`);
      else window.history.pushState({}, "", `${next}${target.hash}`);
      setUrl(next);
      if (target.hash) {
        document.getElementById(decodeURIComponent(target.hash.slice(1)))?.scrollIntoView();
      } else if (scroll) {
        window.scrollTo(0, 0);
      }
    },
    [onNavigate],
  );

  useEffect(() => {
    const onPop = () => {
      const next = `${window.location.pathname}${window.location.search}`;
      onNavigate(next)
        .then(() => setUrl(next))
        .catch(() => window.location.reload());
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [onNavigate]);

  return <RouterContext.Provider value={{ url, pending, go }}>{children}</RouterContext.Provider>;
}

export function useRouter() {
  return useContext(RouterContext);
}

/** Whether a click should be left to the browser rather than routed here. */
function leaveToBrowser(event, anchor) {
  return (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    (anchor.target && anchor.target !== "_self") ||
    anchor.hasAttribute("download") ||
    anchor.origin !== window.location.origin ||
    /^\/(api|events|webhooks)(\/|$)/.test(anchor.pathname) ||
    /\.[a-z0-9]{2,5}$/i.test(anchor.pathname)
  );
}

/**
 * Takes over clicks on any link to this site inside it, so the components
 * can use plain <a href>. A link with data-reload is always loaded whole.
 */
export function LinkCatcher({ children }) {
  const router = useRouter();
  const onClick = (event) => {
    const anchor = event.target.closest?.("a[href]");
    if (!anchor || anchor.hasAttribute("data-reload") || leaveToBrowser(event, anchor)) return;
    const href = anchor.getAttribute("href");
    if (!href || href.startsWith("#") || /^(tel|mailto|sms):/i.test(href)) return;
    event.preventDefault();
    router.go(anchor.href);
  };
  return (
    <div className="app-links" onClick={onClick}>
      {children}
    </div>
  );
}
