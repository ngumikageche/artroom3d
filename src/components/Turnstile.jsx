/**
 * Cloudflare Turnstile, the "not a robot" check, drawn where RegEx asks for
 * one (as the Wellness storefront does): Cloudflare's script is loaded only
 * when a site key is given, and the widget hands back a one-time token through
 * `onToken` ("" again when it expires or fails). A token is spent by the
 * request that carries it, so a form draws a fresh widget after every try
 * (give it a new `key`).
 *
 * Receives { siteKey, action (RegEx's name for what it guards, such as
 * "public_customer_register"), onToken(token) }; draws nothing without a key.
 */
import { useEffect, useRef } from "react";

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export default function Turnstile({ siteKey = "", action = "", onToken }) {
  const holder = useRef(null);
  const widget = useRef(null);
  const latest = useRef(onToken);
  latest.current = onToken;

  useEffect(() => {
    if (!siteKey) return undefined;
    const say = (token) => latest.current?.(token || "");

    const draw = () => {
      if (!holder.current || widget.current != null || !window.turnstile) return;
      // Cloudflare's widget is 300px wide at least; a narrower column (a small
      // phone) gets its compact square instead of running off the screen.
      const room = holder.current.getBoundingClientRect().width || 300;
      widget.current = window.turnstile.render(holder.current, {
        size: room < 300 ? "compact" : "flexible",
        sitekey: siteKey,
        action: action || undefined,
        callback: say,
        "expired-callback": () => say(""),
        "error-callback": () => say(""),
        theme: "light",
      });
    };

    let script = document.querySelector("script[data-turnstile-script]");
    if (!script) {
      script = document.createElement("script");
      script.src = SCRIPT;
      script.async = true;
      script.defer = true;
      script.dataset.turnstileScript = "true";
      document.head.appendChild(script);
    }
    script.addEventListener("load", draw);
    draw();

    return () => {
      script?.removeEventListener("load", draw);
      if (widget.current != null && window.turnstile) {
        window.turnstile.remove(widget.current);
        widget.current = null;
      }
      say("");
    };
  }, [siteKey, action]);

  if (!siteKey) return null;
  return <div ref={holder} className="turnstile-box" />;
}
