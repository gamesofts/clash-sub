import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    {
      name: "yaml-as-text",
      enforce: "pre",
      load(id) {
        if (id.endsWith(".yaml")) {
          return `export default ${JSON.stringify(readFileSync(id, "utf8"))};`;
        }
        return null;
      },
    },
  ],
  test: {
    environment: "node",
  },
});
