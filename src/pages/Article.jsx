/**
 * One article (/blog/<slug>): its title, date and pharmacy, its picture, and
 * its sections as RegEx sends them (headings, paragraphs, lists, quotes,
 * pictures; a post written as one text in paragraphs), then the way back to
 * the list and to a pharmacist, and "Shop this topic": products from the
 * shelf the post is filed under. The page's data is `{ article, products }`
 * (loaders.mjs), read through blogView; an article that does not exist never
 * reaches here.
 */
import { useShop } from "../app/shop.jsx";
import Icon from "../components/Icon.jsx";
import PageHead from "../components/PageHead.jsx";
import ProductGrid from "../components/ProductGrid.jsx";
import SectionHead from "../components/SectionHead.jsx";
import { useToast } from "../components/Toast.jsx";
import { blogView, swatchesOf } from "../shared/catalog.mjs";
import { buildBlogLink, buildCategoryLink } from "../shared/routes.mjs";
import { postedOn } from "./postedOn.js";

/** One section of a post, drawn in the site's own markup: RegEx sends plain text only. */
function Block({ block }) {
  if (block.type === "heading") return block.level === 3 ? <h3>{block.text}</h3> : <h2>{block.text}</h2>;
  if (block.type === "list") {
    const swatches = swatchesOf(block.items);
    if (swatches) {
      return (
        <div className="swatches">
          {swatches.map((swatch, index) => (
            <figure key={index}>
              <span style={{ background: swatch.hex }} />
              <figcaption>{swatch.label || swatch.hex}</figcaption>
            </figure>
          ))}
        </div>
      );
    }
    const items = block.items.map((item) => <li key={item}>{item}</li>);
    return block.style === "numbered" ? <ol>{items}</ol> : <ul>{items}</ul>;
  }
  if (block.type === "quote") {
    return (
      <blockquote>
        <p>{block.text}</p>
        {block.cite ? <cite>{block.cite}</cite> : null}
      </blockquote>
    );
  }
  if (block.type === "image") {
    return (
      <figure>
        <img src={block.url} alt={block.caption || ""} loading="lazy" />
        {block.caption ? <figcaption>{block.caption}</figcaption> : null}
      </figure>
    );
  }
  if (block.type === "divider") return <hr />;
  return <p>{block.text}</p>;
}

export default function Article({ page }) {
  const shop = useShop();
  const say = useToast();
  const article = blogView(page?.article || {});
  const products = page?.products || [];
  const shelf = shop.categories.find((item) => item.id === article.categoryId) || null;
  // The pharmacy, not article.author: RegEx sends the dashboard account that saved the post ("admin").
  const byline = [postedOn(article.postedAt), shop.brand.name].filter(Boolean).join(" · ");
  const branch = shop.collect || shop.home;

  return (
    <div className="article-page">
      <PageHead
        crumbs={[{ label: "Colour Journal", href: buildBlogLink() }]}
        eyebrow={article.category || "Colour Journal"}
        title={article.title || "Article"}
        titleId="article-title"
      >
        {byline || null}
      </PageHead>
      <section className="page-body" aria-labelledby="article-title">
        <div className="wrap">
          <div className="panel prose prose-page">
            {article.image ? (
              <img className="article-image" src={article.image} width="1200" height="675" alt="" />
            ) : null}
            {article.blocks.length
              ? article.blocks.map((block, index) => <Block key={index} block={block} />)
              : article.text.split(/\n{2,}/).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            <p className="article-more">
              <a className="btn btn-line" href={buildBlogLink()}>
                <Icon name="chevron-left" />
                All articles
              </a>
              {branch?.telHref ? (
                <a className="btn btn-pine" href={branch.telHref}>
                  <Icon name="phone" />
                  Ask the studio
                </a>
              ) : null}
            </p>
          </div>
        </div>
      </section>

      {products.length ? (
        <section className="sec" aria-labelledby="article-shop-title">
          <div className="wrap">
            <SectionHead
              id="article-shop-title"
              eyebrow="Shop this topic"
              title={shelf ? shelf.name : article.category || "From our shelves"}
              more={shelf ? { href: buildCategoryLink(shelf), label: "View all" } : null}
            />
            <ProductGrid
              products={products}
              branches={shop.branches}
              onAdd={(item) => {
                shop.addToBasket(item);
                say(`${item.name} added to your cart`);
              }}
              rail
            />
          </div>
        </section>
      ) : null}
    </div>
  );
}
