/**
 * About (/about): what Kizazi is and how buying works, with the studio's own
 * details from its RegEx branch. Nothing is written here that the shop has
 * not given.
 */
import { useShop } from "../app/shop.jsx";
import Icon from "../components/Icon.jsx";
import Mpesa from "../components/Mpesa.jsx";
import PageHead from "../components/PageHead.jsx";
import { buildBlogLink, buildContactLink } from "../shared/routes.mjs";

export default function About() {
  const shop = useShop();
  const studio = shop.branches[0] || null;

  return (
    <div className="about-page">
      <PageHead eyebrow="About" title="A studio you can walk into" titleId="about-title" crumbLabel="About">
        {shop.facts.tagline || shop.brand.tagline}
      </PageHead>

      <section className="page-body" aria-labelledby="about-title">
        <div className="wrap about-in">
          <div className="panel prose">
            <h2>How it works</h2>
            <p>
              Walk around the studio on the home page and open any painting on the walls: it shows its collection,
              its size and its price. Every work is an original.
            </p>
            <p>
              Add a work to your cart, pay by <Mpesa />, and collect it from the studio or have it delivered. Sign in to
              see your orders and follow each one.
            </p>
            <p>
              The <a href={buildBlogLink()}>Colour Journal</a> holds short reads on mixing and choosing colour.
            </p>
            <p className="about-acts">
              <a className="btn btn-pine" href="/">
                Walk into the studio
              </a>
              <a className="btn btn-line" href={buildContactLink()}>
                <Icon name="phone" />
                Contact us
              </a>
            </p>
          </div>

          {studio ? (
            <div className="panel">
              <h2 className="ap-name">{studio.town ? `${studio.name}, ${studio.town}` : studio.name}</h2>
              {studio.address ? (
                <p className="vrow">
                  <Icon name="pin" />
                  <span>{studio.address}</span>
                </p>
              ) : null}
              {studio.hoursText ? (
                <p className="vrow">
                  <Icon name="clock" />
                  <span>{studio.hoursText}</span>
                </p>
              ) : null}
              {studio.telHref ? (
                <p className="vrow">
                  <Icon name="phone" />
                  <a className="nowrap" href={studio.telHref}>
                    {studio.phone}
                  </a>
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
