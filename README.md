# Kizazi: a virtual art studio on RegEx

Kizazi's website. Visitors walk around a 3D studio, open the works on its walls,
buy them with M-Pesa, sign in to follow their orders, and read the Colour
Journal. Everything the site shows comes from Kizazi's own RegEx workspace
(`kizazi`): the works, collections, prices, stock, the studio's branch (phone,
hours, till), the journal posts, accounts and orders.

Built on the Veronica storefront (Tenara and Anaya pharmacies), kept as one
brand: its server, sign-in, cart, checkout, order tracking, search-engine pages
and tests are Veronica's, with the pharmacy parts (prescriptions, the second
pharmacy) taken out.

## What comes from where in RegEx

| On the site | In RegEx |
| --- | --- |
| A work: title, price, photo, stock | A product. Photos go to Cloudinary, which lets the 3D room draw them. |
| Its artist | The product's **brand** |
| Its medium | Its **subcategory** (or category) |
| Its size ("60 x 50 cm") | Its first **size** |
| Collections | Categories |
| The ten works on the studio walls | Featured products first, then the newest, with a photo |
| The studio's phone, hours, address, M-Pesa till | The branch with the code **kizazi** (Settings -> Stores) |
| The Colour Journal | Blog posts. A bulleted list of colour codes (`#d7263d Red`) is drawn as swatches. |
| Sign-in, accounts, orders, checkout | RegEx's public customer and order routes, through this site's server |

## How it works

- `server.mjs` is the whole server: one Node process. It renders each page with
  the shop's data before sending it (search engines read real pages), passes
  the browser's `/api` calls to RegEx with the shop's key (the key never reaches
  the browser), keeps a customer's sign-in in cookies the page's scripts cannot
  read, and serves `robots.txt`, `sitemap.xml` and the feeds.
- `src/studio/` is the 3D room (Three.js through React Three Fiber). The home page
  loads it in the browser only, after the page is drawn; the server writes a
  poster in its place, which stays where a device cannot show 3D. Below it the
  home page lists the collections, the newest works and the journal.
- `src/shared/` holds the plain modules the server and the browser share:
  routes, loaders, catalogue, search-engine tags.

## On a laptop

```bash
npm install
node scripts/stub-api.mjs 5320 &      # a stand-in for RegEx with sample works and the journal
PUBLIC_API_BASE_URL=http://127.0.0.1:5320 STOREFRONT_NO_ENV_FILES=1 PORT=3320 npm run dev
# http://localhost:3320   (sample account: sample@example.com, preview-password)
```

Against the real RegEx, set `PUBLIC_API_BASE_URL`, `PUBLIC_API_KEY` and
`PUBLIC_TENANT=kizazi` (see `.env.example`).

## Checks

```bash
npm test        # server and shared modules
npm run build   # dist/client for the browser, dist/server for the renderer
```

## Before it goes live

1. In RegEx (workspace `kizazi`): a branch with the code `kizazi`, its phone,
   hours and M-Pesa till; photos on the works; artists as brands, sizes as the
   first size.
2. Load the Colour Journal once: `scripts/seed-colour-journal.mjs` (it lists what
   it would add; `--apply` adds it).
3. A server: `./deploy.sh setup` once (it asks for the address, the RegEx
   API key and tenant, writes `.env`, builds and starts the container on
   127.0.0.1:4100, writes the nginx site and asks Let's Encrypt for the
   certificate), then `./deploy.sh upgrade` after every pull. `./deploy.sh nginx`
   redoes the site and certificate, `version` and `ports` report, `uninstall`
   removes it. It is Veronica's script with one brand list (`BRAND_KEYS`).

The stand-in pictures in `public/art/` and `scripts/stub-art/` are drawn by
scripts in this repository; the shop's own works replace them.
