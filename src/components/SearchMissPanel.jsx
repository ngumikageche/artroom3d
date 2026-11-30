/**
 * "Searched, not on the shelf": what a search that found nothing says, and
 * the ways on (prescription page, call, WhatsApp), each only where the
 * pharmacy publishes it. Once drawn in the browser it tells the shop, once
 * per term per session, what was looked for. Receives { term, branch }.
 */
import { useEffect, useState } from "react";
import { sendToShop } from "../pages/sendToShop.js";
import { buildProductsLink } from "../shared/routes.mjs";
import { missPanel, reportMiss } from "../shared/searchMiss.mjs";
import Icon from "./Icon.jsx";

export default function SearchMissPanel({ term, branch = null }) {
  const panel = missPanel({ term, branch });
  const [saved, setSaved] = useState(false);

  // Only in the browser, after the page is drawn: never for the server's render alone.
  useEffect(() => {
    let current = true;
    setSaved(false);
    reportMiss(term, { send: sendToShop }).then((ok) => {
      if (current && ok) setSaved(true);
    });
    return () => {
      current = false;
    };
  }, [term]);

  return (
    <div className="empty-state miss-panel">
      <span className="es-mark" aria-hidden="true">
        <Icon name="search" />
      </span>
      <h2>{panel.heading}</h2>
      <p>{panel.line}</p>
      {panel.hours ? <p className="miss-hours">{panel.hours}</p> : null}
      <div className="es-acts miss-acts">
        {panel.prescriptionHref ? (
          <a className="btn btn-pine" href={panel.prescriptionHref}>
            <Icon name="upload" />
            Upload a prescription
          </a>
        ) : null}
        {panel.telHref ? (
          <a className="btn btn-line" href={panel.telHref}>
            <Icon name="phone" />
            <span>
              Call the studio{panel.phone ? <span className="miss-num">{panel.phone}</span> : null}
            </span>
          </a>
        ) : null}
        {panel.whatsappHref ? (
          <a className="btn btn-wa" href={panel.whatsappHref}>
            <Icon name="whatsapp" />
            Ask the studio on WhatsApp
          </a>
        ) : null}
      </div>
      {saved ? (
        <p className="miss-saved" role="status">
          We&rsquo;ve let the studio know you were looking for it.
        </p>
      ) : null}
      <a className="miss-all" href={buildProductsLink()}>
        See everything in the shop
      </a>
    </div>
  );
}
