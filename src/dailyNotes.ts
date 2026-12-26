import { App, normalizePath, TFile } from "obsidian";
import { moment } from "./moment";

export interface DailyConfig {
	folder: string;
	format: string;
	template: string;
}

const DEFAULT_FORMAT = "YYYY-MM-DD";
export const KEY = "YYYY-MM-DD";

export function getDailyConfig(app: App): DailyConfig {
	const { plugins, internalPlugins } = app as any;
	const periodic = plugins?.getPlugin?.("periodic-notes")?.settings?.daily;
	const options = periodic?.enabled
		? periodic
		: internalPlugins?.getPluginById?.("daily-notes")?.instance?.options;
	const folder = options?.folder?.trim();
	return {
		folder: folder && folder !== "/" ? normalizePath(folder) : "",
		format: options?.format?.trim() || DEFAULT_FORMAT,
		template: options?.template?.trim() || "",
	};
}

export function pathForDate(date: string, { folder, format }: DailyConfig): string {
	const name = moment(date, KEY, true).format(format);
	return (folder ? `${folder}/` : "") + `${name}.md`;
}

export function dateFromPath(path: string, { folder, format }: DailyConfig): string | null {
	const prefix = folder ? `${folder}/` : "";
	if (!path.startsWith(prefix) || !path.endsWith(".md")) return null;
	const parsed = moment(path.slice(prefix.length, -3), format, true);
	return parsed.isValid() ? parsed.format(KEY) : null;
}

export function fillTemplate(template: string, date: string, title: string): string {
	const now = moment();
	const day = moment(date, KEY, true).set({
		hour: now.hour(),
		minute: now.minute(),
		second: now.second(),
	});
	return template
		.replace(/{{\s*title\s*}}/gi, () => title)
		.replace(/{{\s*(date|time)\s*(?::([^}]+))?}}/gi, (_, kind: string, format?: string) =>
			day.format(format?.trim() || (kind.toLowerCase() === "time" ? "HH:mm" : KEY))
		);
}

export async function getOrCreateDailyNote(app: App, date: string): Promise<TFile> {
	const config = getDailyConfig(app);
	const path = normalizePath(pathForDate(date, config));
	const existing = app.vault.getAbstractFileByPath(path);
	if (existing instanceof TFile) return existing;

	let content = "";
	if (config.template) {
		const template = app.metadataCache.getFirstLinkpathDest(normalizePath(config.template), "");
		if (!template) throw new Error(`Daily note template not found: ${config.template}`);
		const title = path.slice(path.lastIndexOf("/") + 1, -3);
		content = fillTemplate(await app.vault.read(template), date, title);
	}

	const parent = path.slice(0, Math.max(0, path.lastIndexOf("/")));
	if (parent && !app.vault.getAbstractFileByPath(parent)) await app.vault.createFolder(parent);
	return app.vault.create(path, content);
}
