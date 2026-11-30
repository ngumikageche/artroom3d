/**
 * Design v2's round WhatsApp button in the corner of a laptop's screen, to
 * the pharmacy the customer collects from. Hidden on phones, where the bottom
 * bar has it. Receives { branch }; nothing is drawn without its WhatsApp.
 */
import Icon from "./Icon.jsx";

export default function WhatsAppFloat({ branch = null }) {
  if (!branch?.whatsappHref) return null;
  return (
    <a className="wa-float" href={branch.whatsappHref} aria-label={`Chat with ${branch.name} on WhatsApp`}>
      <Icon name="whatsapp" />
    </a>
  );
}
