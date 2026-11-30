/**
 * What surrounds every page, as design v2 draws it: the top line, the header
 * with the search and the "Collect from" picker, the category bar, the
 * footer, the phone's bottom bar, the WhatsApp button, the cart panel and the
 * full list of categories, all from the shared state.
 */
import { useState } from "react";
import BottomNav from "../components/BottomNav.jsx";
import { brandWordsFor } from "../components/brandWords.js";
import CartPanel from "../components/CartPanel.jsx";
import CategoryNav from "../components/CategoryNav.jsx";
import CookieBanner from "../components/CookieBanner.jsx";
import MenuDrawer from "../components/MenuDrawer.jsx";
import SiteFooter from "../components/SiteFooter.jsx";
import SiteHeader from "../components/SiteHeader.jsx";
import { ToastProvider } from "../components/Toast.jsx";
import UtilityBar from "../components/UtilityBar.jsx";
import WhatsAppFloat from "../components/WhatsAppFloat.jsx";
import { sendToShop } from "../pages/sendToShop.js";
import {
  buildAboutLink,
  buildCategoryLink,
  buildContactLink,
  buildCookiePolicyLink,
  buildOffersLink,
  buildSearchLink,
  buildTrackOrderLink,
  POLICY_PAGES,
} from "../shared/routes.mjs";
import { publishedPolicies } from "../shared/shop.mjs";
import { firstName, useAccount } from "./account.jsx";
import { useRouter } from "./router.jsx";
import { useShop } from "./shop.jsx";

// How many shelves the category bar and the footer name before "All categories".
const TOP_SHELVES = 6;

/** The newsletter sign-up: the shop's own sentence back, whichever way it went. */
async function subscribe(email) {
  const answer = await sendToShop("/public/newsletter/subscribe", { email });
  const said = String(answer.data?.message || "").trim();
  return { ok: answer.ok, message: answer.ok ? said || "Thank you. You are on the list." : answer.error };
}

export default function Layout({ route, children }) {
  const shop = useShop();
  const router = useRouter();
  const account = useAccount();
  const [menuOpen, setMenuOpen] = useState(false);
  const words = brandWordsFor(shop.brand.key);
  const offers = shop.hasOffers;
  const shelves = shop.categories.filter((category) => category.productCount > 0);
  const top = shelves.slice(0, TOP_SHELVES);

  const columns = [
    {
      title: "Shop",
      links: [
        ...top.slice(0, 5).map((category) => ({ label: category.name, href: buildCategoryLink(category) })),
        ...(offers ? [{ label: "Offers", href: buildOffersLink() }] : []),
      ],
    },
    {
      title: "Help",
      links: [
        { label: "Contact us", href: buildContactLink() },
        { label: "Track an order", href: buildTrackOrderLink() },
        { label: "About us", href: buildAboutLink() },
        ...publishedPolicies(shop.facts).map((key) => ({
          label: POLICY_PAGES[key].label,
          href: POLICY_PAGES[key].path,
        })),
        { label: "Cookies", href: buildCookiePolicyLink() },
      ],
    },
  ];
  const cart = { count: shop.basket.count, totalText: shop.basket.totalText };
  const currentSlug = route?.route === "category" ? route.slug : "";

  return (
    <ToastProvider>
      <a className="skip-link" href="#main">
        Skip to the page
      </a>
      <UtilityBar branch={shop.collect} />
      <SiteHeader
        brand={shop.brand}
        cart={cart}
        onOpenCart={shop.openBasket}
        onOpenMenu={() => setMenuOpen(true)}
        onSearch={(query) => router.go(buildSearchLink(query))}
        accountName={account.status === "in" ? firstName(account.customer) || "there" : ""}
      />
      <CategoryNav
        categories={top}
        offers={offers}
        currentSlug={currentSlug}
        onOpenAll={() => setMenuOpen(true)}
      />
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter
        brand={shop.brand}
        branches={shop.branches}
        columns={columns}
        year={new Date().getFullYear()}
        words={words}
        onSubscribe={subscribe}
      />
      <WhatsAppFloat branch={shop.collect} />
      <CookieBanner hasPrivacyPolicy={publishedPolicies(shop.facts).includes("privacy")} />
      <BottomNav
        current={route?.route}
        branch={shop.collect}
        cartCount={shop.basket.count}
        onOpenMenu={() => setMenuOpen(true)}
        onOpenCart={shop.openBasket}
      />
      <MenuDrawer
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        categories={shelves}
        offers={offers}
        branch={shop.collect}
      />
      <CartPanel
        open={shop.basketOpen}
        onClose={shop.closeBasket}
        lines={shop.basket.lines}
        branch={shop.collect}
        totalText={shop.basket.totalText}
        onQuantity={shop.setQuantity}
        onRemove={shop.removeLine}
        checkoutHref="/checkout"
      />
    </ToastProvider>
  );
}
