import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

function rehypeWrapTables() {
  return (tree) => {
    const visit = (node) => {
      if (!node || !Array.isArray(node.children)) return;
      for (let i = 0; i < node.children.length; i++) {
        const child = node.children[i];
        if (child?.type === "element" && child.tagName === "table") {
          node.children[i] = {
            type: "element",
            tagName: "div",
            properties: {
              className: ["prose-table-wrap"],
              tabIndex: 0,
              role: "region",
              ariaLabel: "Scrollable data table",
            },
            children: [child],
          };
        } else {
          visit(child);
        }
      }
    };
    visit(tree);
  };
}

export default defineConfig({
  site: "https://apadgett.com",
  output: "static",
  trailingSlash: "never",
  build: {
    inlineStylesheets: "never",
  },
  markdown: {
    rehypePlugins: [rehypeWrapTables],
  },
  vite: {
    plugins: [tailwindcss()],
    build: {
      assetsInlineLimit: 0,
    },
  },
});
