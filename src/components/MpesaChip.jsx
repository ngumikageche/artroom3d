/**
 * M-Pesa's mark as design v2 draws it: "M-PESA" in green capitals with a red
 * hyphen, on a small white chip. Announced as "M-Pesa". Takes no props.
 */
export default function MpesaChip() {
  return (
    <span className="mpesa" role="img" aria-label="M-Pesa">
      M<i>-</i>PESA
    </span>
  );
}
