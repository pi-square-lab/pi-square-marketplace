import { readJsonFile, writeJsonFile } from "@pi-square-lab/plugin-sdk";
import type { PluginImageRef, PluginStorageApi, PluginStoredBlobRef } from "@pi-square-lab/plugin-sdk";
import { isHostSessionId } from "./session-id";

interface ImageRecord {
	id: string;
	rootId: string;
	parent?: string;
	sessionId: string;
	createdAt: string;
	mimeType: string;
	providerId?: string;
}

export interface PersistImageMetadata {
	rootId?: string;
	parent?: string;
	sessionId: string;
	providerId?: string;
}

export interface ImageRepository {
	persist(blob: PluginStoredBlobRef, metadata: PersistImageMetadata): Promise<PluginImageRef>;
	read(id: string, sessionId: string): Promise<PluginImageRef | null>;
	lineage(imageId: string, sessionId: string, signal: AbortSignal): Promise<PluginImageRef[]>;
	sessionLineages(sessionId: string, signal: AbortSignal): Promise<PluginImageRef[][]>;
}

function recordKey(id: string): string {
	return `records/${id}.json`;
}

function isImageId(id: unknown): id is string {
	return typeof id === "string" && /^[a-zA-Z0-9._-]+$/.test(id) && id !== "." && id !== "..";
}

export function createImageRepository(storage: PluginStorageApi): ImageRepository {
	// 插件存储按插件隔离，不按会话隔离。必须在访问 blob、展开谱系之前验证归属；
	// 文件名和记录 ID 也必须一致，防止另一份记录把当前会话指向别人的 blob。
	async function readRecord(key: string, sessionId: string): Promise<ImageRecord | null> {
		const record = await readJsonFile<ImageRecord>(storage, key);
		if (
			record?.sessionId !== sessionId ||
			!isImageId(record.id) ||
			recordKey(record.id) !== key ||
			!isImageId(record.rootId) ||
			typeof record.createdAt !== "string" ||
			typeof record.mimeType !== "string"
		) {
			return null;
		}
		return record;
	}

	async function readRecords(sessionId: string, signal: AbortSignal): Promise<ImageRecord[]> {
		if (!isHostSessionId(sessionId)) return [];
		const keys = (await storage.list("records")).filter((key) => key.endsWith(".json"));
		signal.throwIfAborted();
		const records = await Promise.all(keys.map((key) => readRecord(key, sessionId)));
		return records.filter((record): record is ImageRecord => record !== null);
	}

	async function toRef(record: ImageRecord): Promise<PluginImageRef | null> {
		const blob = await storage.getBlobRef(record.id);
		if (!blob || blob.id !== record.id) return null;
		return {
			id: record.id,
			url: blob.url,
			mimeType: record.mimeType,
			...(record.providerId ? { providerId: record.providerId } : {}),
			rootId: record.rootId,
		};
	}

	async function versions(records: ImageRecord[]): Promise<PluginImageRef[]> {
		records.sort((left, right) => left.createdAt.localeCompare(right.createdAt));
		const refs = await Promise.all(records.map(toRef));
		return refs.filter((ref): ref is PluginImageRef => ref !== null);
	}

	return {
		async persist(blob, metadata) {
			if (!isHostSessionId(metadata.sessionId) || !isImageId(blob.id)) throw new Error("Invalid image ownership");
			const record: ImageRecord = {
				id: blob.id,
				rootId: metadata.rootId ?? blob.id,
				parent: metadata.parent,
				sessionId: metadata.sessionId,
				createdAt: new Date().toISOString(),
				mimeType: blob.mimeType,
				...(metadata.providerId ? { providerId: metadata.providerId } : {}),
			};
			await writeJsonFile(storage, recordKey(record.id), record);
			return {
				id: record.id,
				url: blob.url,
				mimeType: record.mimeType,
				...(record.providerId ? { providerId: record.providerId } : {}),
				rootId: record.rootId,
			};
		},
		async read(id, sessionId) {
			if (!isHostSessionId(sessionId) || !isImageId(id)) return null;
			const source = await readRecord(recordKey(id), sessionId);
			return source ? toRef(source) : null;
		},
		async lineage(imageId, sessionId, signal) {
			const records = await readRecords(sessionId, signal);
			signal.throwIfAborted();
			const source = records.find((record) => record.id === imageId);
			return source ? versions(records.filter((record) => record.rootId === source.rootId)) : [];
		},
		async sessionLineages(sessionId, signal) {
			const records = await readRecords(sessionId, signal);
			signal.throwIfAborted();
			const groups = new Map<string, ImageRecord[]>();
			// 逆序插入，按每组最新一张的时间排序；组内仍按最早到最新展示。
			for (const record of records.sort((left, right) => right.createdAt.localeCompare(left.createdAt))) {
				const group = groups.get(record.rootId);
				if (group) group.push(record);
				else groups.set(record.rootId, [record]);
			}
			const lineages = await Promise.all(Array.from(groups.values(), versions));
			return lineages.filter((lineage) => lineage.length > 0);
		},
	};
}
