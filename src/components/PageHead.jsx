/**
 * The top of an inner page, in design v2's language: a card in the hero's
 * colours (Tenara's soft green, Anaya's charcoal) with the trail back to the
 * home page, small capitals, the page's one <h1> and a line or two under it.
 * Receives { crumbs?: [{ label, href }] (the trail before this page),
 * crumbLabel? (this page's name in the trail; its title when not given),
 * eyebrow?, title, titleId?, aside? (something beside the title on a wide
 * screen, such as the search), children (the line under the title) }.
 */
import { buildHomeLink } from "../shared/routes.mjs";
import Icon from "./Icon.jsx";

export function Breadcrumbs({ crumbs = [], current }) {
  return (
    <nav className="crumbs" aria-label="Breadcrumb">
      <ol>
        <li>
          <a href={buildHomeLink()}>Home</a>
        </li>
        {crumbs.map((crumb) => (
          <li key={crumb.href}>
            <Icon name="chevron-right" />
            <a href={crumb.href}>{crumb.label}</a>
          </li>
        ))}
        <li aria-current="page">
          <Icon name="chevron-right" />
          <span>{current}</span>
        </li>
      </ol>
    </nav>
  );
}

export default function PageHead({
  crumbs = [],
  eyebrow,
  title,
  titleId,
  aside = null,
  crumbLabel,
  children,
}) {
  return (
    <header className="page-head">
      <div className="wrap">
        <div className={aside ? "ph-card has-aside" : "ph-card"}>
          <Breadcrumbs crumbs={crumbs} current={crumbLabel || title} />
          <div className="ph-in">
            <div className="ph-words">
              {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
              <h1 className="page-title" id={titleId}>
                {title}
              </h1>
              {children ? <div className="page-lede">{children}</div> : null}
            </div>
            {aside ? <div className="ph-aside">{aside}</div> : null}
          </div>
        </div>
      </div>
    </header>
  );
}
