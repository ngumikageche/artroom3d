/**
 * The head of a home page section as design v2 sets it: small capitals, the
 * title, a line under it, and a link on the right ("View all →"). Receives
 * { id (the title's id, for the section's aria-labelledby), eyebrow?, title,
 * lead?, more?: { href, label }, children? (more controls on the right, such
 * as the product tabs) }.
 */
import Icon from "./Icon.jsx";

export default function SectionHead({ id, eyebrow, title, lead, more, children }) {
  const link = more ? (
    <a className="more" href={more.href}>
      {more.label}
      <Icon name="arrow-right" />
    </a>
  ) : null;

  return (
    <div className="sec-head">
      <div>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h2 className="sec-title" id={id}>
          {title}
        </h2>
        {lead ? <p className="lead">{lead}</p> : null}
      </div>
      {children ? (
        <div className="right">
          {children}
          {link}
        </div>
      ) : (
        link
      )}
    </div>
  );
}
