/**
 * The browser takes over the page the server wrote: the same tree, from the
 * same data (window.__STOREFRONT__), so nothing on the screen changes when it
 * does.
 */
import { hydrateRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles/index.css";
import "./app/app.css";

const initial = window.__STOREFRONT__;
if (initial) {
  hydrateRoot(document.getElementById("root"), <App initial={initial} />);
}
