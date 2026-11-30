/**
 * The app as the server renders it. server/pages.mjs reads the shop's data for
 * a request and calls `render(initial)`; the HTML it returns goes inside
 * #root, and `initial` itself is written into the page for the browser to
 * take over from (entry-client.jsx).
 */
import { renderToString } from "react-dom/server";
import App from "./App.jsx";

export function render(initial) {
  return renderToString(<App initial={initial} />);
}
