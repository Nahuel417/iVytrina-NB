import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));
const nodeModules = realpathSync(fileURLToPath(new URL("./node_modules", import.meta.url)));

export default defineConfig({
  cacheDir: ".wrangler/vite-cache",
  plugins: [tailwindcss(), cloudflare({ viteEnvironment: { name: "ssr" } }), reactRouter()],
  resolve: { alias: { "~": fileURLToPath(new URL("./app", import.meta.url)) } },
  server: {
    host: "127.0.0.1",
    port: 5180,
    strictPort: true,
    fs: { allow: [projectRoot, nodeModules] },
  },
});
