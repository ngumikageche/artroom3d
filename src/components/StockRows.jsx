/**
 * Where a product is in stock, one row per pharmacy as v2's pharmacy lists
 * draw them (its logo, name and town, and how many it has), this address's
 * pharmacy first and marked. While the shop counts stock for both
 * pharmacies together it is one line from `overall`, naming neither.
 * Receives { stock, overall, branches, collectAt }.
 */
import { brandFor, isBrandKey } from "../shared/brands.mjs";
import Icon from "./Icon.jsx";

const TONE = { in: "in", low: "low", out: "out" };

function entryOf(stock, code) {
  return stock?.[code] || { state: "unknown", label: "" };
}

export default function StockRows({ stock = {}, overall = null, branches = [], collectAt }) {
  const chosen = branches.find((branch) => branch.code === collectAt) || branches[0];
  if (!chosen) return null;
  const known = branches.filter((branch) => entryOf(stock, branch.code).state !== "unknown");

  if (!known.length) {
    if (!overall || !TONE[overall.state]) return null;
    return <p className={`stock-rows is-shop ${TONE[overall.state]}`}>{overall.label}</p>;
  }

  const ordered = [chosen, ...branches.filter((branch) => branch !== chosen)];

  return (
    <ul className="stock-rows" aria-label="Where it is in stock">
      {ordered.map((branch) => {
        const entry = entryOf(stock, branch.code);
        const isChosen = branch === chosen;
        const logo = isBrandKey(branch.code) ? brandFor(branch.code).logo.onLight : null;
        return (
          <li key={branch.code} className={isChosen ? "is-chosen" : undefined}>
            {logo ? <img src={logo.src} width={logo.width} height={logo.height} alt="" /> : null}
            <span className="sr-words">
              <b>
                {branch.shortName}, {branch.town}
              </b>
              {isChosen ? <small>Your order comes from here</small> : null}
            </span>
            <span className={`sr-state ${TONE[entry.state] || ""}`}>
              {entry.state === "in" ? <Icon name="check" /> : null}
              {entry.state === "unknown" ? "Ask us" : entry.label}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
