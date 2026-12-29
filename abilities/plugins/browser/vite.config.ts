import tailwindcss from "@tailwindcss/vite";
import { piSquarePluginFederation } from "@pi-square-lab/plugin-vite";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [
		tailwindcss(),
		piSquarePluginFederation({
			name: "browser",
			entry: "./src/index.tsx",
			hostUi: true,
			// 工作区页复用宿主的 SettingSection，与「更多选项」里其他插件页同一套外观。
			hostThemeUi: true,
		}),
	],
	oxc: { jsx: { runtime: "automatic", importSource: "react" } },
});
