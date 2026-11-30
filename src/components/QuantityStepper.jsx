/**
 * How many: round minus and plus buttons either side of the number, as v2
 * draws its add buttons. Receives { value, onChange(number), min?, max?,
 * label } where `label` names what is counted for a screen reader.
 */
import Icon from "./Icon.jsx";

export default function QuantityStepper({ value, onChange, min = 1, max = 99, label = "" }) {
  const what = label ? ` ${label}` : "";
  return (
    <div className="quantity-stepper" role="group" aria-label={label ? `How many: ${label}` : "How many"}>
      <button
        type="button"
        aria-label={`One fewer${what}`}
        disabled={value <= min}
        onClick={() => onChange?.(Math.max(min, value - 1))}
      >
        <Icon name="minus" />
      </button>
      <output aria-live="polite">{value}</output>
      <button
        type="button"
        aria-label={`One more${what}`}
        disabled={value >= max}
        onClick={() => onChange?.(Math.min(max, value + 1))}
      >
        <Icon name="plus" />
      </button>
    </div>
  );
}
