import tailwindcss from "@tailwindcss/vite";
import { piSquarePluginFederation } from "@pi-square-lab/plugin-vite";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [
		tailwindcss(),
		piSquarePluginFederation({
			name: "open_in_app",
			entry: "./src/index.tsx",
		}),
	],
	oxc: { jsx: { runtime: "automatic", importSource: "react" } },
});
