import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  base: "./",
  plugins: [
    react(),
    tailwindcss(),
    {
      name: "local-react-refresh",
      apply: "serve",
      transformIndexHtml(html) {
        return html.replace(
          "default-src 'self';",
          "default-src 'self'; script-src 'self' 'unsafe-inline';",
        );
      },
    },
  ],
  server: { host: "127.0.0.1", strictPort: true },
});
