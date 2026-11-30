/**
 * The customer's account, for every page: who is signed in, and the calls
 * that sign in, out, up and save details.
 *
 * The sign-in itself is never in the page: the server keeps it in cookies the
 * page cannot read (server/customerSession.mjs). What the page can read is a
 * cookie that only says someone is signed in here, so a visitor who never
 * signed in costs RegEx no call; anyone else is asked for once, after the
 * first paint, so the server's page and the first paint stay the same for
 * everyone.
 *
 *   status  "unknown" (not asked yet) | "out" | "in" | "error" (RegEx did not answer)
 *   customer  RegEx's record when "in": { full_name, email, phone, ... }
 *   googleSignIn  whether this deployment offers "Continue with Google" (GOOGLE_SIGN_IN)
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { askShop, sendToShop } from "../pages/sendToShop.js";

const AccountContext = createContext(null);
const BASE = "/public/customers";

function markedSignedIn() {
  try {
    return /(?:^|;\s*)vx_in=1(?:;|$)/.test(document.cookie);
  } catch {
    return false;
  }
}

export function AccountProvider({ googleSignIn = false, children }) {
  const [state, setState] = useState({ status: "unknown", customer: null, error: "" });

  const reload = useCallback(async () => {
    if (!markedSignedIn()) {
      setState({ status: "out", customer: null, error: "" });
      return null;
    }
    const answer = await askShop(`${BASE}/me`);
    if (answer.ok && answer.data?.email) {
      setState({ status: "in", customer: answer.data, error: "" });
      return answer.data;
    }
    if (answer.status === 401 || answer.status === 403) {
      setState({ status: "out", customer: null, error: "" });
      return null;
    }
    setState({ status: "error", customer: null, error: answer.error });
    return null;
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  /** An answer that signed someone in: its customer, or RegEx's own record when it sent none. */
  const settle = useCallback(
    async (answer) => {
      if (!answer.ok || !answer.data?.signed_in) return answer;
      if (answer.data.customer?.email) setState({ status: "in", customer: answer.data.customer, error: "" });
      else await reload();
      return answer;
    },
    [reload],
  );

  const signIn = useCallback(
    async (email, password) => settle(await sendToShop(`${BASE}/login`, { email: email.trim(), password })),
    [settle],
  );

  const signInWithGoogle = useCallback(
    async (credential) => settle(await sendToShop(`${BASE}/google`, { credential })),
    [settle],
  );

  const signOut = useCallback(async () => {
    const answer = await sendToShop(`${BASE}/logout`, {});
    // Signed out here whatever RegEx said: the server has cleared the cookies.
    setState({ status: "out", customer: null, error: "" });
    return answer;
  }, []);

  const register = useCallback(
    (details) => sendToShop(`${BASE}/register`, details),
    [],
  );

  const saveDetails = useCallback(async (details) => {
    const answer = await sendToShop(`${BASE}/me`, details, "PATCH");
    if (answer.ok && answer.data?.customer) setState({ status: "in", customer: answer.data.customer, error: "" });
    else if (answer.status === 401) setState({ status: "out", customer: null, error: "" });
    return answer;
  }, []);

  const value = useMemo(
    () => ({ ...state, googleSignIn, reload, signIn, signInWithGoogle, signOut, register, saveDetails }),
    [state, googleSignIn, reload, signIn, signInWithGoogle, signOut, register, saveDetails],
  );
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount() {
  return useContext(AccountContext) || { status: "unknown", customer: null, error: "" };
}

/** "Wanjiku" from "Wanjiku Mwangi", for a greeting; "" when there is no name. */
export function firstName(customer) {
  return String(customer?.full_name || "").trim().split(/\s+/)[0] || "";
}

/** A stored phone ("+254712345678", "0712 345 678") as the box beside "+254" shows it. */
export function localPhone(phone) {
  return String(phone || "")
    .replace(/\s+/g, "")
    .replace(/^\+?254/, "")
    .replace(/^0/, "");
}
