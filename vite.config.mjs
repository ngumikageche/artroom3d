import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Two builds from one config (see package.json): the app the browser runs,
// and the same app as a module server.mjs renders pages with. For the build,
// React and everything else is bundled into the server module, so the image
// that runs the site needs no node_modules at all. In `npm run dev` Vite
// loads the app's source live and leaves React to Node, which is what React's
// CommonJS files need.
export default defineConfig(({ command, isSsrBuild }) => ({
  plugins: [react()],
  build: {
    sourcemap: false,
    assetsInlineLimit: 0,
    // The server module needs none of public/; the browser build has it.
    copyPublicDir: !isSsrBuild,
  },
  ssr: command === "build" ? { noExternal: true } : {},
}));
