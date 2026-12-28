import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { createHash } from "node:crypto";
import { patchCssModules } from "vite-css-modules";
import path from "node:path";
import { readdirSync } from "node:fs";

// A normal GitHub push targets the isolated workers.dev site.
const production = process.env.NM_CF_TARGET === "production";
if (production && !/^https:\/\/(www\.)?namemongkol\.com\/?$/.test(process.env.NEXT_PUBLIC_SITE_URL ?? "")) {
  throw new Error("Production builds require the canonical site URL");
}

// The Worker has no public directory on disk. Embed only the filenames
// consumed by the authenticated cover picker, never the image bytes.
const articleImages = readdirSync("public/images/articles", { recursive: true, withFileTypes: true })
  .filter(file => file.isFile() && /\.(png|jpe?g|webp|avif)$/i.test(file.name))
  .map(file => path.relative("public", path.join(file.parentPath, file.name)).replaceAll("\\", "/"))
  .filter(file => !file.split("/").some(part => part.startsWith(".")))
  .map(file => "/" + file)
  .sort((a, b) => a.localeCompare(b));

export default defineConfig({
  define: {
    __CF_ARTICLE_IMAGES__: JSON.stringify(articleImages),
    "process.env.NEXT_PUBLIC_CF_PREVIEW": JSON.stringify("0"),
    "process.env.NEXT_PUBLIC_CF_WORKER": JSON.stringify("1"),
    "process.env.NEXT_PUBLIC_CF_STAGING": JSON.stringify(production ? "0" : "1"),
    "process.env.NEXT_PUBLIC_VERCEL_ENV": JSON.stringify(production ? "production" : "preview"),
  },
  plugins: [
    patchCssModules({ exportMode: "default" }),
    vinext(),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
  css: {
    modules: {
      generateScopedName(name: string, filename: string) {
        const relativePath = path.relative(import.meta.dirname, filename.replace(/\?.*$/, "")).replaceAll("\\", "/");
        return `_${name}_${createHash("sha256").update(relativePath).digest("hex").slice(0, 7)}`;
      },
    },
  },
});
