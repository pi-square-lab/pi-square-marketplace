/** Map an absolute local path to the privileged pi-square-file:// scheme (ADR-0027). */
export function toPiSquareFileUrl(path: string): string {
	const normalized = path.replaceAll("\\", "/");
	const prefix = normalized.startsWith("/") ? "" : "/";
	return `pi-square-file://local${prefix}${encodeURI(normalized)}`;
}
