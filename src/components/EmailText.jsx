/**
 * An email address as text, allowed to break only before the "@" (a <wbr />
 * there), so "name@example.com" never splits in the middle of a word on a
 * narrow screen. Receives { address }.
 */
export default function EmailText({ address }) {
  const text = String(address || "");
  const at = text.indexOf("@");
  if (at < 1) return text;
  return (
    <>
      {text.slice(0, at)}
      <wbr />
      {text.slice(at)}
    </>
  );
}
