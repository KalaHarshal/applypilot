import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    {
      name: "portfolio-entry",
      transformIndexHtml: {
        order: "pre",
        handler(html) {
          return mode === "portfolio"
            ? html.replace("/src/main.tsx", "/src/portfolio.tsx")
            : html;
        },
      },
    },
  ],
  server: {
    host: "127.0.0.1",
    port: 3000,
    strictPort: true,
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
}));
