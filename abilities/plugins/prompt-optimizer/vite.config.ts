import tailwindcss from "@tailwindcss/vite";
import { piSquarePluginFederation } from "@pi-square-lab/plugin-vite";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [
		tailwindcss(),
		piSquarePluginFederation({
			name: "prompt_optimizer",
			entry: "./src/index.tsx",
			hostUi: true,
			// 设置页与舞台浮层复用宿主的 SettingSection / SegmentedControl / StageDialogContent。
			hostThemeUi: true,
		}),
	],
	oxc: { jsx: { runtime: "automatic", importSource: "react" } },
});
