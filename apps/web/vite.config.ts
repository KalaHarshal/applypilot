import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig(({ mode }) => ({
  publicDir: mode === "workspace" ? false : "public",
  plugins: [
    react(),
    {
      name: "workspace-entry",
      transformIndexHtml: {
        order: "pre",
        handler(html) {
          return mode === "workspace"
            ? html
                .replace("/src/main.tsx", "/src/public/main.tsx")
                .replace(/<script>[\s\S]*?<\/script>/, "")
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
