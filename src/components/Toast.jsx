/**
 * Design v2's toast: a short line at the bottom of the screen ("Vitamin D3
 * added to your cart") that goes away by itself. The Layout wraps every page
 * in <ToastProvider>; anything inside calls `const say = useToast()` and then
 * `say("…")`. The line sits in a polite live region, so a screen reader reads
 * it out too.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Icon from "./Icon.jsx";

const ToastContext = createContext(() => {});
const SHOWN_FOR = 2600;

export function ToastProvider({ children }) {
  const [message, setMessage] = useState({ text: "", shown: false });
  const timer = useRef(0);

  useEffect(() => () => clearTimeout(timer.current), []);

  const say = useCallback((text) => {
    clearTimeout(timer.current);
    setMessage({ text: String(text || ""), shown: true });
    timer.current = setTimeout(() => setMessage((current) => ({ ...current, shown: false })), SHOWN_FOR);
  }, []);

  return (
    <ToastContext.Provider value={say}>
      {children}
      <div className={message.shown ? "toast show" : "toast"} role="status" aria-live="polite">
        {message.text ? <Icon name="check" /> : null}
        <span>{message.text}</span>
      </div>
    </ToastContext.Provider>
  );
}

/** The function that shows a toast: say(text). */
export function useToast() {
  return useContext(ToastContext);
}
