/**
 * One product (/product/<slug>), in design v2's language: its pictures, the
 * brand, name, pack and price, where it is in stock at each pharmacy, how
 * many and Add to cart, where it is collected and paid, what it is, and more
 * from the same shelf. A medicine that needs a prescription shows no price
 * and no Add: the prescription upload and the pharmacist, instead.
 *
 * The page's data is `{ product, related }` (loaders.mjs): the product's full
 * view with its card and its stock per pharmacy, and cards from its shelf. On
 * a phone, a buy bar appears while the page's own Add button is out of view.
 */
import { useEffect, useRef, useState } from "react";
import { useShop } from "../app/shop.jsx";
import Icon from "../components/Icon.jsx";
import MpesaChip from "../components/MpesaChip.jsx";
import { Breadcrumbs } from "../components/PageHead.jsx";
import { offerPercent } from "../components/ProductCard.jsx";
import ProductGrid from "../components/ProductGrid.jsx";
import QuantityStepper from "../components/QuantityStepper.jsx";
import SectionHead from "../components/SectionHead.jsx";
import StockRows from "../components/StockRows.jsx";
import UnitChoice from "../components/UnitChoice.jsx";
import { useToast } from "../components/Toast.jsx";
import { priceText } from "../shared/cards.mjs";
import { maxFor, plural, stockForUnit } from "../shared/pieces.mjs";
import {
  buildCategoryLink,
  buildContactLink,
  buildProductsLink,
} from "../shared/routes.mjs";

/** The product's text as paragraphs: its description keeps blank lines between them. */
function paragraphs(text = "") {
  return String(text)
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export default function Product({ page }) {
  const shop = useShop();
  const say = useToast();
  const product = page?.product || null;
  const card = product?.card || null;
  const [quantity, setQuantity] = useState(1);
  const [unit, setUnit] = useState("pack");
  const [picture, setPicture] = useState(0);
  const [barShown, setBarShown] = useState(false);
  const [shownId, setShownId] = useState(product?.id);
  const buyRef = useRef(null);

  // A different product starts again: the first picture, and one of it.
  if (shownId !== product?.id) {
    setShownId(product?.id);
    setQuantity(1);
    setUnit("pack");
    setPicture(0);
  }

  // The phone's buy bar shows while the page's own Add button is out of view.
  useEffect(() => {
    const target = buyRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(([entry]) => setBarShown(!entry.isIntersecting));
    observer.observe(target);
    return () => observer.disconnect();
  }, [product?.id]);

  // While the add bar shows it takes the place of the phone's bottom bar (the styles read data-addbar on the body).
  const buyableNow = Boolean(product && card && !card.requiresPrescription && card.priceText && shop.canAdd(card, card.sellsPieces && unit === "piece" ? "piece" : "pack"));
  const barOn = buyableNow && barShown;
  useEffect(() => {
    if (!barOn) return undefined;
    document.body.setAttribute("data-addbar", "");
    return () => document.body.removeAttribute("data-addbar");
  }, [barOn]);

  if (!product || !card) return null;

  const prescription = Boolean(card.requiresPrescription);
  const chosen = shop.collect || shop.branches[0] || null;
  const category = shop.categories.find((item) => item.id === product.categoryId) || null;
  const pictures = product.images?.length ? product.images : [card.image?.src].filter(Boolean);
  const mainPicture = pictures[Math.min(picture, pictures.length - 1)];
  const pictogram = card.image?.photo === false && !product.images?.length;
  const facts = product.keyFeatures || [];
  const specifications = product.specifications || [];
  const off = prescription ? 0 : offerPercent(card);
  const priced = !prescription && Boolean(card.priceText);
  const pieces = priced && unit === "piece" && card.sellsPieces;
  const chosenUnit = pieces ? "piece" : "pack";
  // Out of stock here and the shop refuses such orders: the price and the stock show, the Add button does not.
  const buyable = priced && shop.canAdd(card, chosenUnit);
  const shownPrice = pieces ? card.piecePrice : card.price;
  const shownPriceText = pieces ? card.piecePriceText : card.priceText;
  const totalText = shownPrice ? priceText(shownPrice * quantity) : "";
  const quantityLabel = pieces ? `${plural(card.pieceLabel, 2)} of ${product.name}` : product.name;

  function chooseUnit(next) {
    setUnit(next);
    setQuantity(1);
  }

  function add(count = quantity) {
    shop.addToBasket(card, count, chosenUnit);
    const what = pieces ? `${count} ${plural(card.pieceLabel, count)} of ${product.name}` : count === 1 ? product.name : `${count} × ${product.name}`;
    say(`${what} added to your cart`);
  }

  return (
    <div className="product-page">
      <div className="wrap">
        <Breadcrumbs
          crumbs={[
            { label: "Shop", href: buildProductsLink() },
            ...(category ? [{ label: category.name, href: buildCategoryLink(category) }] : []),
          ]}
          current={product.name}
        />

        <article className="pp" aria-labelledby="product-title">
          <div className="pp-gallery">
            <div className={pictogram ? "pp-main is-pictogram" : "pp-main"}>
              {mainPicture ? <img src={mainPicture} width="720" height="720" alt={product.name} /> : null}
              {prescription ? (
                <span className="badge b-rx">
                  <Icon name="rx-sign" />
                  Prescription
                </span>
              ) : off ? (
                <span className="badge b-off">−{off}%</span>
              ) : null}
            </div>
            {pictures.length > 1 ? (
              <div className="pp-thumbs" role="group" aria-label="Pictures">
                {pictures.map((src, index) => (
                  <button
                    key={src}
                    type="button"
                    aria-pressed={index === picture}
                    aria-label={`Picture ${index + 1} of ${pictures.length}`}
                    onClick={() => setPicture(index)}
                  >
                    <img src={src} width="88" height="88" alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="pp-info">
            {product.brand || category ? <p className="pc-brand">{product.brand || category?.name}</p> : null}
            <h1 className="pp-name" id="product-title">
              {product.name}
            </h1>
            {card.packLabel ? <p className="pp-pack">{card.packLabel}</p> : null}

            {priced ? (
              <p className="pp-price">
                <b className={off && !pieces ? "sale" : undefined}>{shownPriceText}</b>
                {pieces ? <span className="pp-each">each</span> : null}
                {card.wasText && !pieces ? (
                  <s>
                    <span className="sr-only">Was </span>
                    {card.wasText}
                  </s>
                ) : null}
              </p>
            ) : null}

            {priced && card.sellsPieces ? <UnitChoice product={card} unit={chosenUnit} onChange={chooseUnit} /> : null}

            <StockRows
              stock={stockForUnit(product.stock, chosenUnit)}
              overall={chosenUnit === "piece" ? card.overallPieces : card.overall}
              branches={shop.branches}
              collectAt={shop.collectAt}
            />

            {prescription ? (
              <div className="pp-rx">
                <p className="pp-rx-h">Ask us about this work</p>
                <p>This work is not sold online. Ask the studio about it and we will call you back.</p>
                <div className="pp-acts">
                  <a className="btn btn-pine" href={buildContactLink()}>
                    Contact the studio
                  </a>
                  {chosen?.telHref ? (
                    <a className="btn btn-line" href={chosen.telHref}>
                      <Icon name="phone" />
                      Call the studio
                    </a>
                  ) : null}
                </div>
              </div>
            ) : buyable ? (
              <div className="pp-buy" ref={buyRef}>
                <QuantityStepper value={quantity} onChange={setQuantity} max={maxFor(chosenUnit)} label={quantityLabel} />
                <button type="button" className="btn btn-pine pp-add" onClick={() => add()}>
                  <Icon name="bag" />
                  Add to cart
                  {quantity > 1 && totalText ? <span className="pp-add-total">{totalText}</span> : null}
                </button>
              </div>
            ) : null}

            {chosen ? (
              <div className="pp-collect">
                <Icon name="store" />
                <p>
                  Collect from <b>{chosen.name}</b>, {chosen.town}, and pay its own till by <MpesaChip />.{" "}
                </p>
              </div>
            ) : null}

            {chosen?.telHref || chosen?.whatsappHref ? (
              <p className="pp-ask">
                Questions about this work? Ask the studio:{" "}
                {chosen.telHref ? <a href={chosen.telHref}>call {chosen.shortName}</a> : null}
                {chosen.telHref && chosen.whatsappHref ? " or " : null}
                {chosen.whatsappHref ? <a href={chosen.whatsappHref}>WhatsApp</a> : null}.
              </p>
            ) : null}
          </div>
        </article>

        {product.description || facts.length || specifications.length ? (
          <section className="pp-about" aria-labelledby="about-title">
            <h2 className="sec-title" id="about-title">
              About this product
            </h2>
            <div className={facts.length || specifications.length ? "pp-about-in has-facts" : "pp-about-in"}>
              {product.description ? (
                <div className="prose">
                  {paragraphs(product.description).map((text) => (
                    <p key={text}>{text}</p>
                  ))}
                </div>
              ) : null}
              {facts.length || specifications.length ? (
                <div className="pp-facts">
                  {facts.length ? (
                    <>
                      <h3>Key facts</h3>
                      <ul>
                        {facts.map((line) => (
                          <li key={line}>
                            <Icon name="check" />
                            {line}
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : null}
                  {specifications.length ? (
                    <dl>
                      {specifications.map((pair) => (
                        <div key={pair.label}>
                          <dt>{pair.label}</dt>
                          <dd>{pair.value}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {page.related?.length ? (
          <section className="sec" aria-labelledby="related-title">
            <SectionHead
              id="related-title"
              eyebrow="From the same shelf"
              title={category ? `More from ${category.name}` : "More from this shelf"}
              more={category ? { href: buildCategoryLink(category), label: "View all" } : null}
            />
            <ProductGrid
              products={page.related.slice(0, 6)}
              branches={shop.branches}
              onAdd={(item) => {
                shop.addToBasket(item);
                say(`${item.name} added to your cart`);
              }}
              rail
            />
          </section>
        ) : null}
      </div>

      {buyable && barShown ? (
        <div className="buy-bar" role="region" aria-label="Add to cart">
          {mainPicture ? <img src={mainPicture} width="48" height="48" alt="" /> : null}
          <span className="bb-words">
            <b>{product.name}</b>
            <span>{shownPriceText}{pieces ? " each" : ""}</span>
          </span>
          <button type="button" className="btn btn-pine" onClick={() => add(1)}>
            <Icon name="plus" />
            Add
          </button>
        </div>
      ) : null}
    </div>
  );
}
