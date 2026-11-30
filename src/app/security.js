/**
 * The shop's account security settings, from RegEx (GET
 * /public/customers/security-config), read once per page load and shared by
 * everything that needs them: whether it signs in with Google and under which
 * client, and whether Cloudflare Turnstile guards sign-up and new passwords,
 * with the site key its widget is drawn with (Settings → Integrations →
 * Turnstile in RegEx).
 *
 * `useSecurityConfig()` answers { loading, error, googleEnabled,
 * googleClientId, turnstileEnabled, turnstileSiteKey }. A failed read is not
 * kept: the next page that asks tries again.
 */
import { useEffect, useState } from "react";
import { askShop } from "../pages/sendToShop.js";

const EMPTY = { googleEnabled: false, googleClientId: "", turnstileEnabled: false, turnstileSiteKey: "" };
let pending = null;

export function loadSecurityConfig() {
  pending ||= askShop("/public/customers/security-config").then((answer) => {
    if (!answer.ok) {
      pending = null;
      return { ...EMPTY, error: answer.error || "The studio's sign-in settings could not be read." };
    }
    const data = answer.data || {};
    const turnstileSiteKey = data.turnstile_enabled ? String(data.turnstile_site_key || "") : "";
    return {
      error: "",
      googleEnabled: Boolean(data.google_enabled && data.google_client_id),
      googleClientId: data.google_enabled ? String(data.google_client_id || "") : "",
      turnstileEnabled: Boolean(turnstileSiteKey),
      turnstileSiteKey,
    };
  });
  return pending;
}

export function useSecurityConfig() {
  const [state, setState] = useState({ ...EMPTY, loading: true, error: "" });
  useEffect(() => {
    let cancelled = false;
    loadSecurityConfig().then((config) => {
      if (!cancelled) setState({ ...config, loading: false });
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}
