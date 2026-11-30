/**
 * What a page says when it has nothing to show: a short title and line, and
 * a way on: the pharmacist at the pharmacy the customer collects from (call
 * and WhatsApp) and whatever links the page adds. Receives { title, text,
 * branch?, children? (more buttons) }.
 */
import Icon from "./Icon.jsx";

export default function EmptyState({ title, text, branch = null, children }) {
  const canAsk = Boolean(branch?.telHref || branch?.whatsappHref);
  return (
    <div className="empty-state">
      <span className="es-mark" aria-hidden="true">
        <Icon name="search" />
      </span>
      <h2>{title}</h2>
      {text ? <p>{text}</p> : null}
      {canAsk ? <p className="es-ask">Ask the studio:</p> : null}
      <div className="es-acts">
        {branch?.telHref ? (
          <a className="btn btn-pine" href={branch.telHref}>
            <Icon name="phone" />
            <span>
              Call <span className="nowrap">{branch.phone}</span>
            </span>
          </a>
        ) : null}
        {branch?.whatsappHref ? (
          <a className="btn btn-wa" href={branch.whatsappHref}>
            <Icon name="whatsapp" />
            WhatsApp
          </a>
        ) : null}
        {children}
      </div>
    </div>
  );
}
