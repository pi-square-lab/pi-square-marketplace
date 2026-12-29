import type { PluginContext, PluginUiApi } from "@pi-square-lab/plugin-sdk";

let pluginCtx: PluginContext | null = null;

export function setPluginCtx(ctx: PluginContext): void {
	pluginCtx = ctx;
}

export function getPluginCtx(): PluginContext {
	if (!pluginCtx) throw new Error("pi-square-ui-design plugin context not ready");
	return pluginCtx;
}

export function notify(options: Parameters<PluginUiApi["notify"]>[0]): void {
	pluginCtx?.ui.notify(options);
}
