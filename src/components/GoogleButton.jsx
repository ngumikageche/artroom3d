/**
 * "Continue with Google", as Google draws it, on the pages that sign in.
 *
 * RegEx says whether the shop signs in with Google and under which client
 * (GET /public/customers/security-config); only then is Google's script
 * loaded, on these pages alone. Google hands back a signed credential, which
 * goes to RegEx (POST /public/customers/google) through `onCredential`; Google
 * is never told anything by this site beyond showing its button.
 *
 * Draws nothing when this deployment has not switched it on (GOOGLE_SIGN_IN,
 * once both addresses are allowed origins of the Google client), when the
 * shop does not use Google, or when Google's script cannot be loaded
 * (blocked, offline): the email form beside it still works.
 * Receives { text: "continue_with" | "signup_with" | "signin_with", onCredential }.
 */
import { useEffect, useRef, useState } from "react";
import { useAccount } from "../app/account.jsx";
import { loadSecurityConfig } from "../app/security.js";

const SCRIPT = "https://accounts.google.com/gsi/client";
let loading = null;

function loadScript() {
  if (window.google?.accounts?.id) return Promise.resolve(true);
  loading ||= new Promise((resolve) => {
    const tag = document.createElement("script");
    tag.src = SCRIPT;
    tag.async = true;
    tag.defer = true;
    tag.onload = () => resolve(Boolean(window.google?.accounts?.id));
    tag.onerror = () => {
      loading = null;
      resolve(false);
    };
    document.head.appendChild(tag);
  });
  return loading;
}

export default function GoogleButton({ text = "continue_with", onCredential }) {
  const { googleSignIn } = useAccount();
  const holder = useRef(null);
  const latest = useRef(onCredential);
  const [shown, setShown] = useState(false);
  latest.current = onCredential;

  useEffect(() => {
    let cancelled = false;
    if (!googleSignIn) return undefined;
    (async () => {
      const id = (await loadSecurityConfig()).googleClientId;
      if (!id || cancelled || !(await loadScript()) || cancelled || !holder.current) return;
      window.google.accounts.id.initialize({
        client_id: id,
        callback: (reply) => {
          if (reply?.credential) latest.current?.(reply.credential);
        },
        ux_mode: "popup",
        auto_select: false,
        cancel_on_tap_outside: true,
        context: text === "signup_with" ? "signup" : "signin",
      });
      const width = Math.max(220, Math.min(400, Math.floor(holder.current.getBoundingClientRect().width || 320)));
      window.google.accounts.id.renderButton(holder.current, {
        type: "standard",
        theme: "outline",
        size: "large",
        shape: "pill",
        text,
        logo_alignment: "left",
        width,
      });
      setShown(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [text, googleSignIn]);

  if (!googleSignIn) return null;
  return (
    <div className={shown ? "google-signin" : "google-signin is-waiting"}>
      {shown ? (
        <p className="or-line" aria-hidden="true">
          <span>or</span>
        </p>
      ) : null}
      <div ref={holder} className="google-button" />
    </div>
  );
}
