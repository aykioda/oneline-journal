import { App, Component, TAbstractFile, TFile } from "obsidian";
import { DailyConfig, dateFromPath, getDailyConfig, getOrCreateDailyNote } from "./dailyNotes";
import { Day, isLineValue, readLine, Slot, toSingleLine } from "./lines";
import { parseMusicLink } from "./music";
import type { Settings } from "./settings";

export class LineStore extends Component {
	private days = new Map<string, Day>();
	private configKey = "";
	private config!: DailyConfig;
	private listeners = new Set<() => void>();
	private readyListeners = new Set<() => void>();
	ready = false;
	private queue: Promise<unknown> = Promise.resolve();

	constructor(private app: App, private settings: () => Settings) {
		super();
	}

	onload() {
		const { vault, metadataCache, workspace } = this.app;
		workspace.onLayoutReady(() => {
			this.rebuild();
			if ((metadataCache as any).initialized) this.markReady();
		});
		const first = metadataCache.on("resolved", () => {
			metadataCache.offref(first);
			this.rebuild();
			this.markReady();
		});
		this.registerEvent(first);
		this.registerEvent(metadataCache.on("changed", (file) => this.update(file)));
		this.registerEvent(vault.on("delete", (file) => this.remove(file.path)));
		this.registerEvent(
			vault.on("rename", (file: TAbstractFile, oldPath: string) => {
				this.days.delete(oldPath);
				if (file instanceof TFile) this.update(file);
			})
		);
	}

	subscribe(listener: () => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	onReady(listener: () => void): () => void {
		this.readyListeners.add(listener);
		return () => this.readyListeners.delete(listener);
	}

	private markReady() {
		if (this.ready) return;
		this.ready = true;
		this.readyListeners.forEach((listener) => listener());
	}

	all(): Day[] {
		this.syncConfig();
		return [...this.days.values()].sort((a, b) => b.date.localeCompare(a.date));
	}

	get(date: string): Day | undefined {
		this.syncConfig();
		for (const day of this.days.values()) if (day.date === date) return day;
	}

	rebuild() {
		this.configKey = "";
		this.syncConfig();
		this.notify();
	}

	setLine(date: string, slot: Slot, text: string): Promise<void> {
		const line = toSingleLine(text);
		const key = this.settings()[`${slot}Property`];
		return this.write(date, !!line, (fm) => {
			if (!isLineValue(fm[key])) {
				throw new Error(`"${key}" already holds other data. Choose another property in settings.`);
			}
			if (line) fm[key] = line;
			else delete fm[key];
		});
	}

	setHighlight(date: string, on: boolean): Promise<void> {
		const key = this.settings().highlightProperty;
		return this.write(date, on, (fm) => {
			if (on) fm[key] = true;
			else delete fm[key];
		});
	}

	setMusic(date: string, url: string | null): Promise<void> {
		const { musicProperty, musicTitleProperty } = this.settings();
		return this.write(date, !!url, (fm) => {
			const inUse = fm[musicProperty] != null && !parseMusicLink(fm[musicProperty])
				? musicProperty
				: isLineValue(fm[musicTitleProperty]) ? null : musicTitleProperty;
			if (inUse) throw new Error(`"${inUse}" already holds other data. Choose another property in settings.`);
			delete fm[musicTitleProperty];
			if (url) fm[musicProperty] = url;
			else delete fm[musicProperty];
		});
	}

	setMusicTitle(date: string, url: string, title: string): Promise<void> {
		const { musicProperty, musicTitleProperty } = this.settings();
		return this.write(date, false, (fm) => {
			if (parseMusicLink(fm[musicProperty])?.url === url && fm[musicTitleProperty] == null) {
				fm[musicTitleProperty] = title;
			}
		});
	}

	setHabits(date: string, percent: number, completed: string[], partial: string[]): Promise<void> {
		const { habitsProperty, completedHabitsProperty, partialHabitsProperty } = this.settings();
		return this.write(date, true, (fm) => {
			const current = fm[habitsProperty];
			const inUse = (key: string) =>
				new Error(`"${key}" already holds other data. Choose another habit property in settings.`);
			if (current != null && typeof current !== "number") throw inUse(habitsProperty);
			for (const key of [completedHabitsProperty, partialHabitsProperty]) {
				if (fm[key] != null && !Array.isArray(fm[key])) throw inUse(key);
			}

			const raised = current == null || percent > current;
			if (raised) fm[habitsProperty] = percent;
			if (raised || (percent === current && !fm[completedHabitsProperty]?.length)) {
				if (completed.length) fm[completedHabitsProperty] = completed;
				if (partial.length) fm[partialHabitsProperty] = partial;
				else delete fm[partialHabitsProperty];
			}
		});
	}

	private write(date: string, create: boolean, change: (fm: any) => void): Promise<void> {
		const run = this.queue.then(async () => {
			const path = this.get(date)?.path;
			const known = path ? this.app.vault.getAbstractFileByPath(path) : null;
			if (!(known instanceof TFile) && !create) return;
			const file = known instanceof TFile ? known : await getOrCreateDailyNote(this.app, date);
			await this.app.fileManager.processFrontMatter(file, change);
		});
		this.queue = run.catch(() => {});
		return run;
	}

	private syncConfig() {
		const config = getDailyConfig(this.app);
		const key = JSON.stringify(config);
		if (key === this.configKey) return;
		this.config = config;
		this.configKey = key;
		this.days.clear();
		for (const file of this.app.vault.getMarkdownFiles()) this.index(file);
	}

	private index(file: TFile) {
		const date = dateFromPath(file.path, this.config);
		if (!date) return false;
		const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
		const s = this.settings();
		const habits = fm?.[s.habitsProperty];
		const list = (key: string) => (Array.isArray(fm?.[key]) && fm[key].length ? fm[key].map(String) : null);
		const link = parseMusicLink(fm?.[s.musicProperty]);
		this.days.set(file.path, {
			date,
			path: file.path,
			morning: readLine(fm?.[s.morningProperty]),
			evening: readLine(fm?.[s.eveningProperty]),
			highlight: fm?.[s.highlightProperty] === true,
			habits: typeof habits === "number" ? habits : null,
			completedHabits: list(s.completedHabitsProperty),
			partialHabits: list(s.partialHabitsProperty),
			music: link && { ...link, title: readLine(fm?.[s.musicTitleProperty]) },
		});
		return true;
	}

	private update(file: TFile) {
		this.syncConfig();
		if (this.index(file)) this.notify();
	}

	private remove(path: string) {
		if (this.days.delete(path)) this.notify();
	}

	private notify() {
		this.listeners.forEach((listener) => listener());
	}
}
