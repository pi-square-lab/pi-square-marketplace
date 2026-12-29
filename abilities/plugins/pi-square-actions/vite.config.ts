import { piSquarePluginFederation } from "@pi-square-lab/plugin-vite";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [
		piSquarePluginFederation({
			name: "pi_square_actions",
			entry: "./src/index.ts",
		}),
	],
});
