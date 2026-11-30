/**
 * Design v2's footer: the address's logo on its white plate with the line
 * about the shop, the newsletter box, the link columns, both pharmacies and
 * their M-Pesa tills, and the legal line. Receives { brand, branches,
 * columns: [{ title, links: [{ label, href }] }], year, words: { tagline,
 * legal }, onSubscribe(email) → Promise<{ ok, message }> }.
 */
import { useId, useState } from "react";
import { buildHomeLink } from "../shared/routes.mjs";
import EmailText from "./EmailText.jsx";
import Logo from "./Logo.jsx";
import Mpesa from "./Mpesa.jsx";
import MpesaChip from "./MpesaChip.jsx";

export default function SiteFooter({ brand, branches = [], columns = [], year, words = {}, onSubscribe }) {
  const emailId = useId();
  const [news, setNews] = useState({ state: "idle", message: "" });

  async function subscribe(event) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") || "").trim();
    if (!email || !onSubscribe) return;
    setNews({ state: "sending", message: "" });
    const answer = await onSubscribe(email);
    setNews({ state: answer.ok ? "done" : "failed", message: answer.message });
  }

  return (
    <footer className="ftr">
      <div className="wrap">
        <div className="ftr-top">
          <div>
            <a className="logo-plate" href={buildHomeLink()}>
              <Logo brand={brand} />
            </a>
            {words.tagline ? <p className="tagline">{words.tagline}</p> : null}
            {brand.areas?.length ? (
              // Where customers come from, in words people search by ("art studio near ...").
              <p className="tagline serving">
                Serving {brand.town} and nearby: {brand.areas.join(", ")}.
              </p>
            ) : null}
          </div>
          <div className="news">
            <h2 className="news-h" id={`${emailId}-title`}>
              New works and colour notes, once a month
            </h2>
            <p>No spam. Unsubscribe whenever you like.</p>
            {news.state === "done" ? (
              <p className="news-said" role="status">
                {news.message || "Thank you. You are on the list."}
              </p>
            ) : (
              <form onSubmit={subscribe} aria-labelledby={`${emailId}-title`}>
                <label className="sr-only" htmlFor={emailId}>
                  Your email address
                </label>
                <input
                  id={emailId}
                  type="email"
                  name="email"
                  placeholder="Your email address"
                  autoComplete="email"
                  required
                />
                <button type="submit" disabled={news.state === "sending"}>
                  {news.state === "sending" ? "Sending…" : "Subscribe"}
                </button>
              </form>
            )}
            {news.state === "failed" ? (
              <p className="news-said is-error" role="alert">
                {news.message}
              </p>
            ) : null}
          </div>
        </div>

        <div className="cols">
          {columns.map((column) => (
            <nav key={column.title} aria-label={column.title}>
              <h2 className="cols-h">{column.title}</h2>
              {column.links.map((link) => (
                <a key={link.href + link.label} href={link.href}>
                  {link.label}
                </a>
              ))}
            </nav>
          ))}
          <div>
            <h2 className="cols-h">The studio</h2>
            {branches.map((branch) => (
              <p key={branch.code} className="br">
                <b>{branch.name}</b>
                {branch.address ? <span>{branch.address}</span> : null}
                {branch.phone && branch.telHref ? (
                  <a className="nowrap" href={branch.telHref}>
                    {branch.phone}
                  </a>
                ) : null}
                {branch.email ? <a href={`mailto:${branch.email}`}>
                    <EmailText address={branch.email} />
                  </a> : null}
              </p>
            ))}
          </div>
          <div className="tills">
            <h2 className="cols-h">
              Pay with <Mpesa />
            </h2>
            {branches.map((branch) =>
              branch.mpesa?.buyGoods || branch.mpesa?.paybill ? (
                <p key={branch.code}>
                  <b>
                    {branch.shortName}, {branch.town}
                  </b>
                  {branch.mpesa.buyGoods ? <span>Buy Goods {branch.mpesa.buyGoods}</span> : null}
                  {branch.mpesa.paybill ? (
                    <span>
                      Paybill {branch.mpesa.paybill.number}
                      {branch.mpesa.paybill.account ? `, account ${branch.mpesa.paybill.account}` : ""}
                    </span>
                  ) : null}
                </p>
              ) : null,
            )}
          </div>
        </div>

        <div className="legal">
          <span>
            © {year} {words.legal || brand.name}
          </span>
          <span className="pay">
            We accept <MpesaChip />
          </span>
        </div>
      </div>
    </footer>
  );
}
