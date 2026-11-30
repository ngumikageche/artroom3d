/**
 * Health advice (/blog): the pharmacists' articles as design v2's advice
 * cards (picture, topic, title, a few lines and the date), newest as RegEx
 * sends them. The page's data is `{ articles }` (loaders.mjs).
 */
import { useShop } from "../app/shop.jsx";
import EmptyState from "../components/EmptyState.jsx";
import PageHead from "../components/PageHead.jsx";
import { blogView } from "../shared/catalog.mjs";
import { buildArticleLink, buildProductsLink } from "../shared/routes.mjs";
import { postedOn } from "./postedOn.js";

export default function Blog({ page }) {
  const shop = useShop();
  const articles = (page?.articles || [])
    .map((article) => blogView(article))
    .filter((article) => article.title);

  return (
    <div className="blog-page">
      <PageHead
        eyebrow="Colour Journal"
        title="Know-how on colour"
        titleId="blog-title"
        crumbLabel="Colour Journal"
      >
        Short reads from the studio on how to mix colour, choose it and see it.
      </PageHead>
      <section className="page-body" aria-labelledby="blog-title">
        <div className="wrap">
          {articles.length ? (
            <ul className="adv-grid blog-grid">
              {articles.map((article) => (
                <li key={article.id || article.slug}>
                  <a className="adv" href={buildArticleLink(article)}>
                    <div className="ph">
                      {article.image ? (
                        <img
                          src={article.image}
                          width="800"
                          height="600"
                          alt=""
                          loading="lazy"
                          decoding="async"
                        />
                      ) : null}
                    </div>
                    {article.category ? <span className="tag">{article.category}</span> : null}
                    <h2 className="adv-h">{article.title}</h2>
                    {article.excerpt ? <p className="adv-excerpt">{article.excerpt}</p> : null}
                    {article.postedAt ? <p className="meta">{postedOn(article.postedAt)}</p> : null}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="No articles yet"
              text="The studio has not written any yet. Ask your question instead."
              branch={shop.collect}
            >
              <a className="btn btn-line" href={buildProductsLink()}>
                Shop everything
              </a>
            </EmptyState>
          )}
        </div>
      </section>
    </div>
  );
}
