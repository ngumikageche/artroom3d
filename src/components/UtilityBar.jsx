/**
 * Design v2's top line: the pages about the pharmacies on the left; on the
 * right, how the shop works (collect in this pharmacy's town, pay with M-Pesa) and how
 * to reach the pharmacy the customer collects from. Hidden on phones.
 * Receives { branch (this address's pharmacy) }.
 */
import {
  buildAboutLink,
  buildContactLink,
  buildTrackOrderLink,
} from "../shared/routes.mjs";
import Icon from "./Icon.jsx";
import MpesaChip from "./MpesaChip.jsx";

export default function UtilityBar({ branch = null }) {
  const towns = branch?.town || "";
  return (
    <div className="util">
      <div className="wrap">
        <nav aria-label="About the studio">
          <a href={buildAboutLink()}>About us</a>
          <a href={buildContactLink()}>Contact</a>
        </nav>
        <div className="util-r">
          {towns ? <span className="util-towns">Collect in {towns}</span> : null}
          <span className="util-pay">
            Pay with <MpesaChip />
          </span>
          {branch?.telHref ? (
            <a className="util-call" href={branch.telHref}>
              <Icon name="phone" />
              <span className="nowrap">{branch.phone}</span>
            </a>
          ) : null}
          <a href={buildTrackOrderLink()}>Track an order</a>
        </div>
      </div>
    </div>
  );
}
