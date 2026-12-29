/** 宿主身份是不可改写的键；不能用 trim、路径或工具参数补出另一个会话。 */
export function isHostSessionId(id: unknown): id is string {
	return typeof id === "string" && id.length > 0 && id === id.trim() && !/[\r\n\0]/.test(id);
}
