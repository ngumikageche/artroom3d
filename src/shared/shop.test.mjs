// Kizazi is one brand; the owner's terms-and-conditions document test was removed (no terms page until the owner writes one) and the Branches / prescription help links are gone.
import assert from "node:assert/strict";
import { test } from "node:test";
import { acceptedPayments, checkoutShippingMethods, helpLinks, isCustomised, marketName, offerNavigation, ownContent, promoMessages, publishedPolicies, serviceTiles, shippingMethodLabels, shopFacts } from "./shop.mjs";

const content = {
  customised: [],
  contact: { email: "info@shop.example", phone: "" },
  payment: {},
  terms: { privacy: "", returns: "", delivery: "", cookies: "" },
  content: {
    footer: { payment_methods: ["Visa", "Mastercard", "M-Pesa", "Airtel Money", "Cash on Delivery"] },
    home: {
      service_tiles: [
        { icon: "credit_card", title: "Flexible payments" },
        { icon: "rewards", title: "Points for every order", subtitle: "Earn rewards when you join the program" },
        { icon: "delivery", title: "Free collection" },
      ],
    },
    rewards: { enabled: false },
    checkout: { shipping_methods: [{ key: "standard", label: "Standard Delivery" }, { key: "pickup", label: "Store Pickup" }] },
  },
};

test("a shop with no phone number has no phone number", () => {
  const facts = shopFacts({ company: { company_name: "Pharma and Allied", support_email: "info@pallied.co.ke" }, storefrontContent: content, stores: [{ name: "Kikuyu branch", address: "kikuyu, Moi ave", is_active: true }], currency: "KES" });
  assert.equal(facts.name, "Pharma and Allied");
  assert.equal(facts.phone, "");
  assert.equal(facts.whatsapp, "");
  assert.equal(facts.email, "info@pallied.co.ke");
  assert.equal(facts.address, "kikuyu, Moi ave");
  assert.equal(facts.market, "Kenya");
  assert.equal(facts.branches.length, 1);
  assert.deepEqual(facts.socials, {});
});

test("the country is the record's, or what the currency says, or nothing", () => {
  assert.equal(marketName({ country: "Uganda" }, "KES"), "Uganda");
  assert.equal(marketName({ country: "KE" }, ""), "Kenya");
  assert.equal(marketName({}, "KES"), "Kenya");
  assert.equal(marketName({}, "USD"), "");
});

test("a policy page exists only when the shop wrote the policy; there are no terms until the owner writes them", () => {
  const none = shopFacts({ company: {}, storefrontContent: content });
  assert.deepEqual(publishedPolicies(none), []);
  const some = shopFacts({ company: { master_returns_terms: "Returns within 7 days.\n\nUnopened only." }, storefrontContent: { ...content, terms: { privacy: "We keep your order details." } } });
  assert.deepEqual(publishedPolicies(some), ["privacy", "returns"]);
  assert.equal(some.policies.returns, "Returns within 7 days.\n\nUnopened only.");
});

test("payment logos are the shop's own list, or what checkout offers, or none", () => {
  // The platform default list, untouched, with no payment method set up.
  assert.deepEqual(acceptedPayments({ storefrontContent: content, checkoutConfig: { checkout_methods: [] } }), []);
  // Checkout really offers an M-Pesa prompt.
  assert.deepEqual(acceptedPayments({ storefrontContent: content, checkoutConfig: { checkout_methods: [{ key: "stk" }, { key: "whatsapp" }] } }), ["M-Pesa"]);
  // The shop edited the list: its word.
  const edited = { ...content, customised: ["footer.payment_methods"], content: { ...content.content, footer: { payment_methods: ["M-Pesa", "Cash"] } } };
  assert.deepEqual(acceptedPayments({ storefrontContent: edited, checkoutConfig: null }), ["M-Pesa", "Cash"]);
});

test("service tiles are the shop's own, and a rewards tile needs the programme switched on", () => {
  // RegEx's four, untouched: "Easy returns" and "Free collection" are not this shop's promises.
  assert.deepEqual(serviceTiles(content), []);
  const written = { ...content, customised: ["home.service_tiles"] };
  assert.deepEqual(serviceTiles(written).map((tile) => tile.title), ["Flexible payments", "Free collection"]);
  const on = { ...written, content: { ...written.content, rewards: { enabled: true } } };
  assert.equal(serviceTiles(on).length, 3);
});

test("delivery choices are named only when the shop wrote them", () => {
  // RegEx's default pair, on a shop that has set up neither.
  assert.deepEqual(shippingMethodLabels(null, content), []);
  assert.deepEqual(shippingMethodLabels({ shipping_methods: [{ label: "Rider" }] }, content), []);
  const written = { ...content, customised: ["checkout.shipping_methods"] };
  assert.deepEqual(shippingMethodLabels(null, written), ["Standard Delivery", "Store Pickup"]);
  assert.deepEqual(shippingMethodLabels({ shipping_methods: [{ label: "Rider" }] }, written), ["Rider"]);

  // Checkout still has to offer a way of receiving the order — but not
  // collection from a shop with nowhere to collect from.
  const config = { shipping_methods: [{ key: "standard", label: "Standard Delivery" }, { key: "pickup", label: "Store Pickup" }] };
  assert.deepEqual(checkoutShippingMethods(config, content, { branchCount: 0 }).map((method) => method.key), ["standard"]);
  assert.deepEqual(checkoutShippingMethods(config, content, { branchCount: 2 }).map((method) => method.key), ["standard", "pickup"]);
  assert.deepEqual(checkoutShippingMethods(config, written, { branchCount: 0 }).map((method) => method.key), ["standard", "pickup"]);
  assert.deepEqual(checkoutShippingMethods(null, content), []);
});

test("only what the shop wrote is left in its content", () => {
  const merged = {
    customised: ["hero_topbar.message", "home.product_sections", "layout.home", "navigation.utility_bar.enabled"],
    contact: { email: "a@b.example" },
    terms: { returns: "Seven days." },
    content: {
      hero_topbar: { message: "Open on Sundays", eyebrow: "Top picks", cta: "Get it now" },
      navigation: { logo_tagline: "", utility_bar: { enabled: true, link: "/offers", message: "Half-price inspired deals on selected wellness essentials" } },
      home: {
        product_sections: [{ title: "New in", source: "newest" }],
        service_tiles: [{ title: "Easy returns" }],
        stores_title: "Discover our stores",
        wellness_goals: [{ title: "Anxiety Support", link: "/offers" }],
      },
      footer: { newsletter_title: "Stay in the loop", payment_methods: ["Visa"] },
      layout: { home: [{ type: "hero" }] },
    },
  };
  const own = ownContent(merged);
  assert.deepEqual(own.content, {
    hero_topbar: { message: "Open on Sundays" },
    navigation: { utility_bar: { enabled: true } },
    home: { product_sections: [{ title: "New in", source: "newest" }] },
    footer: {},
    layout: { home: [{ type: "hero" }] },
  });
  // The rest of the answer is untouched, and so is what was passed in.
  assert.equal(own.contact.email, "a@b.example");
  assert.equal(own.terms.returns, "Seven days.");
  assert.equal(merged.content.home.stores_title, "Discover our stores");
  assert.deepEqual(ownContent(own).content, own.content);
  // The bar above the header: the shop's line, and not RegEx's.
  assert.deepEqual(promoMessages(own), [{ text: "Open on Sundays", link: null }]);
  assert.deepEqual(promoMessages(ownContent({ ...merged, customised: [] })), []);
  // An answer that does not say what is the shop's own is left as it came.
  const older = { content: { hero_topbar: { message: "Hello" } } };
  assert.equal(ownContent(older), older);
  assert.equal(ownContent(null), null);
});

test("the offers link carries a figure only when it is a real discount's", () => {
  // RegEx's default: switched on, no discount chosen, "50" filled in.
  const untouched = { featured_offer_nav: { enabled: true, label: "-{discount}% Best Sellers", resolved_label: "-50% Best Sellers", link: "/offers", discount_rule_id: null, discount_rule: null, discount_active: true } };
  assert.equal(offerNavigation(untouched, { hasDiscounts: false }), null);
  assert.deepEqual(offerNavigation(untouched, { hasDiscounts: true }), { label: "Offers", link: "/offers" });
  // A discount chosen, the label left as RegEx's: the plain word.
  const chosen = { featured_offer_nav: { ...untouched.featured_offer_nav, resolved_label: "-20% Best Sellers", discount_rule_id: 4, discount_rule: { id: 4, discount_value: 20 } } };
  assert.deepEqual(offerNavigation(chosen), { label: "Offers", link: "/offers" });
  // The shop's own label, with the real figure in it.
  const written = { featured_offer_nav: { ...chosen.featured_offer_nav, label: "{discount}% off vitamins", resolved_label: "20% off vitamins", link: "/category/vitamins" } };
  assert.deepEqual(offerNavigation(written), { label: "20% off vitamins", link: "/category/vitamins" });
  // Chosen, but no longer running.
  assert.equal(offerNavigation({ featured_offer_nav: { ...written.featured_offer_nav, discount_active: false } }), null);
  assert.equal(offerNavigation(null), null);
});

test("the help links name only pages there is something on", () => {
  const labels = (input) => helpLinks(input).map((link) => link.label);
  assert.deepEqual(labels({ shop: { branches: [] }, blogCount: 0 }), ["About us", "Contact", "Track an order"]);
  assert.deepEqual(labels({ shop: { branches: [{ name: "Kikuyu" }] }, blogCount: 3 }), ["About us", "Contact", "Track an order", "Colour Journal"]);
});

test("a local number becomes a WhatsApp link only where the country is known", () => {
  const company = { company_name: "Shop", whatsapp_number: "0712 345 678" };
  assert.equal(shopFacts({ company, currency: "KES" }).whatsapp, "254712345678");
  assert.equal(shopFacts({ company: { ...company, country: "Uganda" }, currency: "KES" }).whatsapp, "256712345678");
  assert.equal(shopFacts({ company, currency: "USD" }).whatsapp, "");
  assert.equal(shopFacts({ company: { ...company, whatsapp_number: "+44 20 7946 0000" }, currency: "USD" }).whatsapp, "442079460000");
});

test("customised paths", () => {
  assert.equal(isCustomised({ customised: ["home.service_tiles"] }, "home.service_tiles"), true);
  assert.equal(isCustomised({ customised: ["home.service_tiles"] }, "home"), true);
  assert.equal(isCustomised({ customised: [] }, "home"), false);
});

test("out of stock refuses an order only where the shop chose that", async () => {
  const { refusesOutOfStock, instalmentPlan, rewardsRate } = await import("./shop.mjs");
  assert.equal(refusesOutOfStock({ stock_policy: { out_of_stock_action: "block" } }), true);
  assert.equal(refusesOutOfStock({ stock_policy: { out_of_stock_action: "allow" } }), false);
  assert.equal(refusesOutOfStock(null), false);

  // Instalments and rewards are the shop's promises: off until it switches them on.
  assert.equal(instalmentPlan({ content: { product: { instalments: { enabled: false, count: 3 } } } }), null);
  // Switched on with a provider named: the plan is the shop's. "Interest-free"
  // is RegEx's ticked box until the shop has changed it and ticked it again.
  assert.deepEqual(instalmentPlan({ content: { product: { instalments: { enabled: true, count: 3, interest_free: true, provider: " Lipa Later " } } } }), { count: 3, interestFree: false, provider: "Lipa Later" });
  assert.deepEqual(instalmentPlan({ customised: ["product.instalments.interest_free"], content: { product: { instalments: { enabled: true, count: 4, interest_free: true, provider: "Lipa Later" } } } }), { count: 4, interestFree: true, provider: "Lipa Later" });
  // Nobody named to take the plan up with: not a plan.
  assert.equal(instalmentPlan({ content: { product: { instalments: { enabled: true, count: 3 } } } }), null);
  assert.equal(instalmentPlan({ content: { product: { instalments: { enabled: true, count: 1, provider: "X" } } } }), null);
  assert.equal(rewardsRate({ content: { rewards: { enabled: true, points_per_currency: 0 } } }), null);
  assert.deepEqual(rewardsRate({ content: { rewards: { enabled: true, points_per_currency: 0.5, label: "Stars" } } }), { rate: 0.5, label: "Stars" });
  assert.equal(rewardsRate({ content: { rewards: { enabled: false, points_per_currency: 4 } } }), null);
});
