/**
 * A stand-in for RegEx's public API, for previewing the storefront on a
 * laptop before the shop's real data exists.
 *
 *   node scripts/stub-api.mjs [port]          (default 5310)
 *   PUBLIC_API_BASE_URL=http://127.0.0.1:5310 npm run dev
 *
 * It answers the handful of /public routes the pages read, in RegEx's shapes,
 * with sample works, artists, prices and stock, and the Colour Journal's six
 * posts. Every work and price here is a sample, not the studio's own. Nothing is written anywhere: an order is printed and answered
 * with a made-up number, and delivery is priced from three sample places. One
 * sample account signs in (sample@example.com, "preview-password").
 */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { POSTS, regexPost } from "./colour-journal-posts.mjs";

const port = Number(process.argv[2] || 5310);
const photo = (id, w = 600, h = 600) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&h=${h}&q=75`;
const HOURS = Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((day) => [day, [["08:00", "21:00"]]]));

const STORES = [
  {
    id: 1,
    code: "kizazi",
    name: "Kizazi Studio",
    town: "Nairobi",
    place: "Studio (sample)",
    address: "Sample address, Nairobi",
    phone: "0700 000 000",
    whatsapp: "0700 000 000",
    email: null,
    opening_hours: HOURS,
    hours: "8am to 9pm (sample)",
    takes_orders: true,
    licence_number: null,
    sort_order: 1,
    latitude: -1.2864,
    longitude: 36.8172,
    is_active: true,
    payment: { till_number: "9006125", paybill_number: null, paybill_account: null, prompt: true },
  },
];

// The sample works' pictures, served by this stub with Access-Control-Allow-Origin, as Cloudinary
// serves the shop's own, so the studio can hang them (scripts/stub-art, drawn for the preview).
const art = (n) => `http://127.0.0.1:${port}/img/work-${n}.jpg`;

const CATEGORIES = [
  { id: 1, name: "Paintings", slug: "paintings", image_url: art(1) },
  { id: 2, name: "Works on paper", slug: "works-on-paper", image_url: art(8) },
  { id: 3, name: "Colour studies", slug: "colour-studies", image_url: art(5) },
  { id: 4, name: "Portraits", slug: "portraits", image_url: art(3) },
];

const CAROUSEL = [];

// The Colour Journal, as RegEx would hold it once scripts/seed-colour-journal.mjs has run.
const BLOGS = POSTS.map((post, index) => ({
  id: index + 1,
  slug: post.slug,
  excerpt: post.summary,
  image_url: art(index + 1),
  created_at: `2026-11-${String(20 + index).padStart(2, "0")}T09:00:00Z`,
  ...regexPost(post),
}));

// [title, price, collection, in stock, picture, artist, medium, size]
const ROWS = [
  ["Afternoon on the Ridge", 48000, 1, 1, 1, "Wanjiru K.", "Acrylic on canvas", "100 x 80 cm"],
  ["Red Sun Over Ngong", 36000, 1, 1, 2, "Otieno M.", "Oil on canvas", "90 x 70 cm"],
  ["The Reader", 42000, 4, 1, 3, "Wanjiru K.", "Acrylic on canvas", "70 x 90 cm"],
  ["Market Morning", 52000, 1, 1, 4, "Achieng A.", "Oil on canvas", "100 x 80 cm"],
  ["Blue Vessel", 18000, 3, 1, 5, "Otieno M.", "Gouache on paper", "50 x 50 cm"],
  ["Orange Head", 39000, 4, 1, 6, "Achieng A.", "Oil on board", "60 x 85 cm"],
  ["Storm Front", 24000, 3, 1, 7, "Wanjiru K.", "Acrylic on paper", "65 x 47 cm"],
  ["Tide", 9500, 2, 1, 8, "Otieno M.", "Ink and watercolour", "40 x 50 cm"],
  ["Mandala", 12000, 2, 0, 9, "Achieng A.", "Ink on paper", "50 x 35 cm"],
  ["Moss", 8500, 3, 1, 10, "Wanjiru K.", "Gouache on paper", "30 x 30 cm"],
  ["Peach Knot", 11000, 2, 1, 11, "Otieno M.", "Pastel on paper", "40 x 52 cm"],
  ["Bloom", 27000, 1, 1, 12, "Achieng A.", "Acrylic on canvas", "80 x 60 cm"],
];

const slugify = (text) => text.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const PRODUCTS = ROWS.map(([name, price, categoryId, stock, picture, artist, medium, size], index) => {
  const category = CATEGORIES.find((item) => item.id === categoryId);
  return {
    id: index + 1,
    name,
    slug: slugify(name),
    price,
    old_price: index === 6 ? 28000 : null,
    brand: artist,
    currency: "KES",
    category_id: categoryId,
    category_name: category.name,
    sizes: [size],
    primary_image_url: art(picture),
    image_urls: [art(picture)],
    requires_prescription: false,
    description: `${name}, ${medium.toLowerCase()}, ${size}. An original, signed by the artist. A sample description for the preview; the studio's own words replace it.`,
    in_stock: stock > 0,
    stock_status: stock > 0 ? "in_stock" : "out_of_stock",
    stock_quantity: stock,
    stock_by_store: [{ store_id: 1, code: "kizazi", in_stock: stock > 0, quantity: stock }],
    is_featured: index < 10,
  };
});

for (const category of CATEGORIES) category.product_count = PRODUCTS.filter((product) => product.category_id === category.id).length;

const COMPANY = {
  company_euid: "stub-kizazi",
  company_name: "Kizazi (preview)",
  country: "Kenya",
  city: "Nairobi",
  phone: "0700 000 000",
};

const CONTENT = { content: {}, contact: {}, terms: {}, payment: {}, customised: [], configured: false };
const CHECKOUT = {
  checkout_methods: [{ key: "stk", label: "M-Pesa", prompt: true }, { key: "paybill", label: "Pay by till" }],
  shipping_methods: [{ key: "pickup", label: "Collect" }],
  payment_prompt: { enabled: true, providers: ["mpesa"] },
  stock_policy: { public_visibility: "quantity", allow_overselling: false, out_of_stock_action: "block" },
  branches: STORES.map((store) => ({ store_id: store.id, code: store.code, checkout_methods: ["stk", "paybill"], payment_prompt: { enabled: true } })),
};

function json(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

function list(url) {
  const q = (url.searchParams.get("q") || "").toLowerCase();
  const category = Number(url.searchParams.get("category_id") || 0);
  const page = Math.max(1, Number(url.searchParams.get("page") || 1));
  const per = Math.max(1, Math.min(100, Number(url.searchParams.get("per_page") || 24)));
  let found = PRODUCTS.filter((product) => !category || product.category_id === category);
  if (q) found = found.filter((product) => `${product.name} ${product.category_name}`.toLowerCase().includes(q));
  if (url.searchParams.get("featured") === "true") found = found.filter((product) => !product.requires_prescription).slice(0, 8);
  const pages = Math.max(1, Math.ceil(found.length / per));
  return { products: found.slice((page - 1) * per, page * per), pagination: { page, per_page: per, total: found.length, pages } };
}

/*
 * A sample customer account, for previewing sign-in: sample@example.com with
 * the password "preview-password". Tokens are made-up strings; nothing is
 * kept beyond this process.
 */
const ACCOUNT = { id: 1, full_name: "Wanjiku Sample", email: "sample@example.com", phone: "+254712345678", email_verified: true, google_linked: false };
const ORDERS = [
  { id: "KZ-1042", tracking_number: "KZ-1042", date: "2026-11-12T09:30:00Z", status: "packed", status_label: "Ready to collect at the studio", store: { code: "kizazi" }, item_count: 1, total_amount: 9500, currency: "KES", payment: { paid: 9500, due: 0 }, items: [{ name: "Tide", quantity: 1, price: 9500 }] },
  { id: "KZ-1101", tracking_number: "KZ-1101", date: "2026-11-20T11:15:00Z", status: "out_for_delivery", status_label: "Out for delivery", store: { code: "kizazi" }, delivery: { method: "delivery", fee: 300, landmark: "Westlands" }, item_count: 1, total_amount: 18300, currency: "KES", payment: { paid: 18300, due: 0 }, items: [{ name: "Blue Vessel", quantity: 1, price: 18000 }] },
]

// STUB_TURNSTILE_SITE_KEY=<a site key> turns Cloudflare Turnstile on in the preview; Cloudflare's
// test key 1x00000000000000000000AA always passes. Sign-up and new passwords then need a token.
const TURNSTILE = process.env.STUB_TURNSTILE_SITE_KEY
  ? { turnstile_enabled: true, turnstile_required: true, turnstile_site_key: String(process.env.STUB_TURNSTILE_SITE_KEY) }
  : { turnstile_enabled: false, turnstile_required: false, turnstile_site_key: "" };

function readJson(request) {
  return new Promise((resolve) => {
    let text = "";
    request.on("data", (chunk) => (text += chunk));
    request.on("end", () => {
      try {
        resolve(JSON.parse(text || "{}"));
      } catch {
        resolve({});
      }
    });
  });
}

function signedIn(request) {
  return /^Bearer preview-access/.test(String(request.headers.authorization || ""));
}

async function customers(request, response, path) {
  const tokens = { access_token: `preview-access-${Date.now()}`, refresh_token: `preview-refresh-${Date.now()}`, expires_in: 3600, refresh_expires_in: 2592000 };
  // STUB_GOOGLE_CLIENT_ID=<a Google client id> draws "Continue with Google" in the preview.
  if (path === "/public/customers/security-config") {
    const google = String(process.env.STUB_GOOGLE_CLIENT_ID || "");
    return json(response, 200, { google_enabled: Boolean(google), google_client_id: google, ...TURNSTILE });
  }
  if (request.method === "POST" && path === "/public/customers/login") {
    const body = await readJson(request);
    if (String(body.email).toLowerCase() !== ACCOUNT.email || body.password !== "preview-password") return json(response, 401, { error: "Wrong email or password" });
    return json(response, 200, { customer: ACCOUNT, ...tokens });
  }
  if (request.method === "POST" && path === "/public/customers/refresh") return json(response, 200, tokens);
  if (request.method === "POST" && path === "/public/customers/logout") return json(response, 200, { message: "Logged out successfully" });
  if (request.method === "POST" && ["/public/customers/register", "/public/customers/resend-verification"].includes(path)) {
    const body = await readJson(request);
    if (TURNSTILE.turnstile_enabled && !body.turnstile_token) return json(response, 400, { error: "Complete the anti-bot verification" });
    return json(response, 202, { message: "If the address can be registered, a verification email will arrive shortly." });
  }
  if (request.method === "POST" && path === "/public/customers/forgot-password") {
    const body = await readJson(request);
    if (TURNSTILE.turnstile_enabled && !body.turnstile_token) return json(response, 400, { error: "Complete the anti-bot verification" });
    return json(response, 202, { message: "If an account uses that address, a link is on its way." });
  }
  if (request.method === "POST" && path === "/public/customers/verify-email") {
    const body = await readJson(request);
    return body.token === "good" ? json(response, 200, { message: "Email verified." }) : json(response, 400, { error: "Invalid or expired verification link" });
  }
  if (request.method === "POST" && path === "/public/customers/reset-password") {
    const body = await readJson(request);
    return body.token === "good" ? json(response, 200, { message: "Your password has been changed." }) : json(response, 400, { error: "This reset link is invalid, expired, or already used" });
  }
  if (!signedIn(request)) return json(response, 401, { error: "Missing Authorization Header" });
  if (path === "/public/customers/me" && request.method === "GET") return json(response, 200, ACCOUNT);
  if (path === "/public/customers/me" && request.method === "PATCH") {
    const body = await readJson(request);
    if (body.full_name) ACCOUNT.full_name = String(body.full_name);
    if ("phone" in body) ACCOUNT.phone = String(body.phone || "");
    return json(response, 200, { message: "Your details have been saved.", customer: ACCOUNT });
  }
  if (path === "/public/customers/orders") return json(response, 200, { orders: ORDERS });
  return json(response, 404, { error: "Not in the preview API" });
}

/*
 * Delivery priced as RegEx's quote_delivery answers: a place the shop lists, a shared location, or "the
 * pharmacy confirms it". STUB_DELIVERY=off answers as a shop with delivery pricing off.
 */
const PLACES = [
  { key: "ruiru-town", name: "Ruiru town", fee: 100 },
  { key: "kamakis", name: "Kamakis", fee: 150 },
  { key: "juja-town", name: "Juja town", fee: 250 },
];
function deliveryQuote(body) {
  const quote = { enabled: process.env.STUB_DELIVERY !== "off", currency: "KES", fee: 0, deliverable: true, needs_confirmation: false, message: "", known_landmarks: PLACES.map(({ key, name }) => ({ key, name })) };
  if (!quote.enabled) return { ...quote, message: "Delivery pricing is not set up for this store." };
  const free = Number(body.order_value) >= 5000;
  if (body.latitude !== undefined) return { ...quote, fee: free ? 0 : 200, distance_km: 4.2, message: "About 4.2 km from Tenara Pharmacy." };
  const place = PLACES.find((item) => item.name.toLowerCase() === String(body.landmark || "").trim().toLowerCase());
  if (place) return { ...quote, fee: free ? 0 : place.fee, message: `Delivery to ${place.name}.` };
  if (/nairobi|thika/i.test(String(body.landmark || ""))) return { ...quote, deliverable: false, message: "That is outside the 15 km delivery range." };
  if (body.landmark) return { ...quote, needs_confirmation: true, message: "The store will confirm your delivery fee before dispatch." };
  return quote;
}

createServer(async (request, response) => {
  const url = new URL(request.url, "http://stub");
  const path = url.pathname;
  const picture = /^\/img\/(work-\d{1,2}\.jpg)$/.exec(path);
  if (picture) {
    try {
      const body = await readFile(new URL(`./stub-art/${picture[1]}`, import.meta.url));
      response.writeHead(200, { "Content-Type": "image/jpeg", "Access-Control-Allow-Origin": "*", "Cache-Control": "max-age=3600" });
      return response.end(body);
    } catch {
      return json(response, 404, { error: "Not found" });
    }
  }
  if (request.method === "POST" && path === "/public/delivery/quote") return json(response, 200, { quote: deliveryQuote(await readJson(request)) });
  // The preview's checkout: prints what the storefront sent, and answers like RegEx with a made-up number.
  if (request.method === "POST" && path === "/public/orders/checkout") {
    const body = await readJson(request);
    console.log("checkout:", JSON.stringify({ store: body.store, delivery: body.delivery, delivery_address: body.delivery_address, items: body.items }));
    const fee = body.delivery?.method === "delivery" ? deliveryQuote({ ...body.delivery, order_value: 0 }).fee : 0;
    const goods = (body.items || []).reduce((sum, item) => sum + (PRODUCTS.find((product) => product.id === item.product_id)?.price || 0) * item.quantity, 0);
    return json(response, 201, { tracking_number: "KZ-PREVIEW", total: goods + fee, store: { code: body.store } });
  }
  if (request.method === "POST" && path === "/public/payment-prompt") {
    request.resume();
    return json(response, 202, { message: "Prompt sent (preview)." });
  }
  if (request.method === "POST" && path === "/public/search-misses") {
    request.resume();
    return json(response, 202, { saved: true });
  }
  if (path.startsWith("/public/customers/")) return customers(request, response, path);
  if (request.method !== "GET") return json(response, 403, { error: "The preview API takes no orders." });
  if (path === "/public/company") return json(response, 200, COMPANY);
  if (path === "/public/stores") return json(response, 200, { company: COMPANY, stores: STORES });
  if (path === "/public/categories") return json(response, 200, { categories: CATEGORIES });
  if (path === "/public/storefront/content") return json(response, 200, CONTENT);
  if (path === "/public/checkout/config") return json(response, 200, { ...CHECKOUT, ...TURNSTILE });
  if (path === "/public/products") return json(response, 200, list(url));
  const bySlug = /^\/public\/products\/by-slug\/([^/]+)$/.exec(path);
  if (bySlug) {
    const product = PRODUCTS.find((item) => item.slug === decodeURIComponent(bySlug[1]));
    return product ? json(response, 200, product) : json(response, 404, { error: "Not found" });
  }
  const categoryBySlug = /^\/public\/categories\/by-slug\/([^/]+)$/.exec(path);
  if (categoryBySlug) {
    const category = CATEGORIES.find((item) => item.slug === decodeURIComponent(categoryBySlug[1]));
    return category ? json(response, 200, category) : json(response, 404, { error: "Not found" });
  }
  if (path === "/public/blogs") return json(response, 200, { blogs: BLOGS });
  if (path === "/public/carousel") return json(response, 200, { company: COMPANY, carousel: CAROUSEL });
  if (path === "/public/products/popular") {
    const limit = Math.max(1, Math.min(24, Number(url.searchParams.get("limit") || 12)));
    return json(response, 200, { days: 30, items: PRODUCTS.filter((product) => !product.requires_prescription).slice(2, 2 + limit) });
  }
  const blogBySlug = /^\/public\/blogs\/by-slug\/([^/]+)$/.exec(path);
  if (blogBySlug) {
    const blog = BLOGS.find((item) => item.slug === decodeURIComponent(blogBySlug[1]));
    return blog ? json(response, 200, blog) : json(response, 404, { error: "Not found" });
  }
  return json(response, 404, { error: "Not in the preview API" });
}).listen(port, "127.0.0.1", () => console.log(`Preview API (samples only) on http://127.0.0.1:${port}`));
