/**
 * Contact (/contact): each pharmacy answers for itself, so each has its own
 * card: its logo, whether it is open, where it is (with directions), its
 * hours and email, and Call and WhatsApp. Then the quicker ways for the usual
 * questions. A value a branch has not published is left out.
 */
import { useShop } from "../app/shop.jsx";
import EmailText from "../components/EmailText.jsx";
import Icon from "../components/Icon.jsx";
import PageHead from "../components/PageHead.jsx";
import { brandFor, isBrandKey } from "../shared/brands.mjs";
import { buildTrackOrderLink } from "../shared/routes.mjs";

export default function Contact() {
  const shop = useShop();
  const ordered = [...shop.branches].sort((a, b) => Number(Boolean(b.isHome)) - Number(Boolean(a.isHome)));
  const branchEmails = new Set(shop.branches.map((branch) => branch.email).filter(Boolean));
  const shopEmail = shop.facts?.email && !branchEmails.has(shop.facts.email) ? shop.facts.email : "";

  return (
    <div className="contact-page">
      <PageHead eyebrow="Contact" title="Talk to the studio" titleId="contact-title" crumbLabel="Contact">
        Call, WhatsApp or come in: about a work, a commission or an order.
      </PageHead>

      <section className="page-body" aria-labelledby="contact-title">
        <div className="wrap contact-in">
          {ordered.map((branch) => {
            const logo = isBrandKey(branch.code) ? brandFor(branch.code).logo.onLight : null;
            return (
              <article
                key={branch.code}
                className="panel contact-card"
                aria-labelledby={`contact-${branch.code}`}
              >
                <div className="cc-top">
                  {logo ? <img src={logo.src} width={logo.width} height={logo.height} alt="" /> : null}
                  {branch.status?.label ? (
                    <span className={branch.status.open ? "vstatus" : "vstatus is-closed"}>
                      {branch.status.label}
                    </span>
                  ) : null}
                </div>
                <h2 className="cc-name" id={`contact-${branch.code}`}>
                  {branch.name}, {branch.town}
                </h2>
                {branch.address ? (
                  <p className="vrow">
                    <Icon name="pin" />
                    <span>
                      {branch.address}
                      {branch.mapHref ? (
                        <>
                          {" · "}
                          <a href={branch.mapHref} target="_blank" rel="noopener noreferrer">
                            Directions<span className="sr-only"> to {branch.name} (opens a map)</span>
                          </a>
                        </>
                      ) : null}
                    </span>
                  </p>
                ) : null}
                {branch.hoursText ? (
                  <p className="vrow">
                    <Icon name="clock" />
                    <span>{branch.hoursText}</span>
                  </p>
                ) : null}
                {branch.email ? (
                  <p className="vrow">
                    <Icon name="mail" />
                    <a href={`mailto:${branch.email}`}>
                      <EmailText address={branch.email} />
                    </a>
                  </p>
                ) : null}
                <div className="cc-acts">
                  {branch.telHref ? (
                    <a className="btn btn-pine" href={branch.telHref}>
                      <Icon name="phone" />
                      <span>
                        Call <span className="nowrap">{branch.phone}</span>
                      </span>
                    </a>
                  ) : null}
                  {branch.whatsappHref ? (
                    <a className="btn btn-wa" href={branch.whatsappHref}>
                      <Icon name="whatsapp" />
                      WhatsApp
                    </a>
                  ) : null}
                </div>
              </article>
            );
          })}

          <div className="panel contact-more">
            <h2 className="panel-h">Quicker ways for the usual questions</h2>
            <ul>
              <li>
                <a href={buildTrackOrderLink()}>
                  <Icon name="bag" />
                  Follow an order you have placed
                </a>
              </li>
              {shopEmail ? (
                <li>
                  <a href={`mailto:${shopEmail}`}>
                    <Icon name="mail" />
                    Write to the shop: <EmailText address={shopEmail} />
                  </a>
                </li>
              ) : null}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
