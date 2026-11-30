/**
 * The home page: the studio, then the shop as plain lists.
 *
 * The 3D studio (src/studio/Studio.jsx) is drawn only in the browser, after the page is: the server
 * writes a poster in its place, and the poster stays where WebGL is missing or the studio fails.
 * Below it, the collections, the newest works and the Colour Journal, from the page's own data
 * (loaders.mjs, case "home"), so search engines and every visitor get the whole shop either way.
 */
import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { useShop } from "../app/shop.jsx";
import ProductGrid from "../components/ProductGrid.jsx";
import SectionHead from "../components/SectionHead.jsx";
import { useToast } from "../components/Toast.jsx";
import { blogView } from "../shared/catalog.mjs";
import { buildArticleLink, buildBlogLink, buildCategoryLink, buildProductsLink } from "../shared/routes.mjs";
import { Fallback } from "../studio/Fallback.jsx";
import { postedOn } from "./postedOn.js";

const Studio = lazy(() => import("../studio/Studio.jsx"));

/** Cards in order with each product once, the first time it appears. */
function unique(...lists) {
  const seen = new Set();
  return lists.flat().filter((card) => card && !seen.has(card.id) && seen.add(card.id));
}

function Poster({ loading }) {
  return (
    <div className="studio-poster">
      <p className="eyebrow">Kizazi</p>
      <h1>Walk into the studio</h1>
      <p>{loading ? "The studio is opening…" : "Every work in the studio is in the lists below."}</p>
      <a className="btn btn-white" href={buildProductsLink()}>
        Browse every work
      </a>
    </div>
  );
}

export default function Home({ page }) {
  const shop = useShop();
  const say = useToast();
  const data = page || {};
  // Client only: the server and the first paint draw the poster, so the two always match.
  const [inBrowser, setInBrowser] = useState(false);
  useEffect(() => setInBrowser(true), []);

  const works = useMemo(() => unique(data.picks || [], data.shelf || []), [data.picks, data.shelf]);
  const hangable = useMemo(() => works.filter((card) => card.image?.photo), [works]);
  const collections = shop.categories.filter((category) => category.productCount > 0);
  const articles = (data.articles || []).map((article) => blogView(article)).filter((article) => article.title);

  const onAdd = (card) => {
    shop.addToBasket(card);
    say(`${card.name} added to your cart`);
  };

  return (
    <>
      <section className="studio-hero" aria-label="The studio">
        {inBrowser && hangable.length ? (
          <Fallback fallback={<Poster />}>
            <Suspense fallback={<Poster loading />}>
              <Studio works={hangable} categories={shop.categories} onAdd={onAdd} />
            </Suspense>
          </Fallback>
        ) : (
          <Poster loading={!inBrowser} />
        )}
      </section>

      {collections.length ? (
        <section className="sec" aria-labelledby="collections-h">
          <div className="wrap">
            <SectionHead id="collections-h" eyebrow="Collections" title="Browse by collection" />
            <ul className="collections">
              {collections.map((category) => (
                <li key={category.id}>
                  <a href={buildCategoryLink(category)}>
                    <span className="ph">
                      {category.image ? <img src={category.image} alt="" width="480" height="360" loading="lazy" decoding="async" /> : null}
                    </span>
                    <span className="collection-name">{category.name}</span>
                    <span className="collection-count">
                      {category.productCount} {category.productCount === 1 ? "work" : "works"}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {works.length ? (
        <section className="sec" aria-labelledby="new-h">
          <div className="wrap">
            <SectionHead
              id="new-h"
              eyebrow="New works"
              title="Recently added"
              more={{ href: buildProductsLink(), label: "Every work" }}
            />
            <ProductGrid products={(data.newIn?.length ? data.newIn : works).slice(0, 10)} branches={shop.branches} onAdd={onAdd} columns={5} />
          </div>
        </section>
      ) : null}

      {articles.length ? (
        <section className="sec" aria-labelledby="journal-h">
          <div className="wrap">
            <SectionHead
              id="journal-h"
              eyebrow="Colour Journal"
              title="Know-how on colour"
              more={{ href: buildBlogLink(), label: "The whole journal" }}
            />
            <ul className="adv-grid blog-grid">
              {articles.map((article) => (
                <li key={article.id || article.slug}>
                  <a className="adv" href={buildArticleLink(article)}>
                    <div className="ph">
                      {article.image ? <img src={article.image} width="800" height="600" alt="" loading="lazy" decoding="async" /> : null}
                    </div>
                    <h3 className="adv-h">{article.title}</h3>
                    {article.excerpt ? <p className="adv-excerpt">{article.excerpt}</p> : null}
                    {article.postedAt ? <p className="meta">{postedOn(article.postedAt)}</p> : null}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}
    </>
  );
}
