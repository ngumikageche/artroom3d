/**
 * "M-Pesa", kept on one line as the house rules ask: its hyphen is otherwise a
 * place where a line may break. Takes no props.
 *
 * withMpesa(text) does the same for every "M-Pesa" inside a sentence that
 * arrives as plain text, returning the pieces to render.
 */
export default function Mpesa() {
  return <span className="nowrap">M-Pesa</span>;
}

export function withMpesa(text) {
  return String(text ?? "")
    .split("M-Pesa")
    .flatMap((part, index) => (index === 0 ? [part] : [<Mpesa key={index} />, part]));
}
