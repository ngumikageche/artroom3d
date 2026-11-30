/**
 * The storefront, as one tree the server renders and the browser takes over.
 *
 * `initial` is what the server read for this request (server/pages.mjs):
 *
 *   brandKey  which brand this address wears ("kizazi")
 *   sites     every address by brand, for links to the sister pharmacy
 *   url       the path and query of the page
 *   route     parseLocation(url)
 *   common    the answers every page is made of (loaders.loadCommon)
 *   page      this page's own data (loaders.loadPage), status its HTTP status
 *   now       the server's clock, so the first paint says "open" or "closed"
 *             exactly as the server did, before the browser's clock takes over
 *   features  the deployment's switches: { googleSignIn }
 */
import { useCallback, useMemo, useState } from "react";
import { AccountProvider } from "./app/account.jsx";
import { LinkCatcher, RouterProvider } from "./app/router.jsx";
import { ShopProvider } from "./app/shop.jsx";
import Layout from "./app/Layout.jsx";
import { browserRead } from "./app/read.js";
import { PAGES, NotFound } from "./pages/index.js";
import { loadPage, shopFrom } from "./shared/loaders.mjs";
import { parseLocation } from "./shared/routes.mjs";

export default function App({ initial }) {
  const shop = useMemo(
    () => shopFrom(initial.common, { brandKey: initial.brandKey, now: initial.now }),
    [initial.common, initial.brandKey, initial.now],
  );
  const [view, setView] = useState({ route: initial.route, page: initial.page, status: initial.status });

  const onNavigate = useCallback(
    async (url) => {
      const [pathname, search = ""] = url.split(/(?=\?)/);
      const route = parseLocation(pathname, search);
      const result = await loadPage(route, browserRead, shop);
      setView({ route, page: result.page, status: result.status });
    },
    [shop],
  );

  const Page = view.status === 404 ? NotFound : PAGES[view.route.route] || NotFound;

  return (
    <ShopProvider brandKey={initial.brandKey} shop={shop} sites={initial.sites}>
      <AccountProvider googleSignIn={Boolean(initial.features?.googleSignIn)}>
        <RouterProvider initialUrl={initial.url} onNavigate={onNavigate}>
          <LinkCatcher>
            <Layout route={view.route}>
              <Page route={view.route} page={view.page} />
            </Layout>
          </LinkCatcher>
        </RouterProvider>
      </AccountProvider>
    </ShopProvider>
  );
}
