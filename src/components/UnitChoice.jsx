/**
 * The choice on a product page between a whole pack and single pieces: two
 * large options in one segmented control (a radio group, 48px and taller),
 * each with its price. Shown only for a product that sells pieces.
 * Receives { product (a card), unit, onChange(unit) }.
 */
import { packChoiceText, plural } from "../shared/pieces.mjs";

export default function UnitChoice({ product, unit = "pack", onChange }) {
  const options = [
    { value: "pack", name: packChoiceText(product), price: product.priceText },
    {
      value: "piece",
      name: `Single ${plural(product.pieceLabel, 2)}`,
      price: product.piecePriceText ? `${product.piecePriceText} each` : "",
    },
  ];
  return (
    <div className="unit-choice" role="radiogroup" aria-label="How you buy it">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={unit === option.value}
          className={unit === option.value ? "uc-opt on" : "uc-opt"}
          onClick={() => onChange?.(option.value)}
        >
          <span className="uc-name">{option.name}</span>
          <span className="uc-price">{option.price}</span>
        </button>
      ))}
    </div>
  );
}
