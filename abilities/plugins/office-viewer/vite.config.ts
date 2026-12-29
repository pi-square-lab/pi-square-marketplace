import tailwindcss from "@tailwindcss/vite";
import { piSquarePluginFederation } from "@pi-square-lab/plugin-vite";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [
		tailwindcss(),
		piSquarePluginFederation({
			name: "office_viewer",
			entry: "./src/index.tsx",
			hostUi: true,
		}),
	],
	oxc: { jsx: { runtime: "automatic", importSource: "react" } },
});
