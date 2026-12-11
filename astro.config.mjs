import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://apadgett.com",
  output: "static",
  trailingSlash: "never",
  build: {
    inlineStylesheets: "never",
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
