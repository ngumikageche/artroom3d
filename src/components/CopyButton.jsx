/**
 * B's small "Copy" button beside a till or account number: it copies the
 * number and reads "Copied" for a moment. Receives { value, label? }, where
 * `label` says what is copied for a screen reader ("Copy the till number").
 */
import { useEffect, useRef, useState } from "react";

export default function CopyButton({ value, label }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard?.writeText(String(value));
    } catch {
      // Copying can be refused (an insecure page, a denied permission); the number stays on screen.
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
  }

  return (
    <>
      <button
        type="button"
        className={copied ? "copy done" : "copy"}
        onClick={copy}
        aria-label={copied ? undefined : label}
      >
        {copied ? "Copied" : "Copy"}
      </button>
      <span className="sr-only" aria-live="polite">
        {copied ? `Copied ${value}` : ""}
      </span>
    </>
  );
}
