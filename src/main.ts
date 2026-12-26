import { Notice, Plugin } from "obsidian";
import { KEY } from "./dailyNotes";
import type { Slot } from "./lines";
import { HabitRecorder } from "./habitRecorder";
import { LineModal, MusicModal } from "./modal";
import { moment } from "./moment";
import { parseMusicLink } from "./music";
import { MusicTitles } from "./musicTitles";
import { DEFAULT_SETTINGS, OneLineSettingTab, Settings } from "./settings";
import { LineStore } from "./store";
import { TimelineView, VIEW_TYPE } from "./view";

export default class OneLinePlugin extends Plugin {
	settings!: Settings;
	store!: LineStore;
	private habits!: HabitRecorder;

	async onload() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
		this.store = this.addChild(new LineStore(this.app, () => this.settings));
		this.habits = this.addChild(new HabitRecorder(this));
		this.addChild(new MusicTitles(this));
		this.registerView(VIEW_TYPE, (leaf) => new TimelineView(leaf, this));
		this.addSettingTab(new OneLineSettingTab(this.app, this));
		this.addRibbonIcon("sun-moon", "One line a day", () => this.openTimeline());

		this.addCommand({ id: "open-timeline", name: "Open timeline", callback: () => this.openTimeline() });
		this.addCommand({
			id: "write-line",
			name: "Write line for now",
			callback: () => this.write(this.now().hour() >= this.settings.eveningStart ? "evening" : "morning"),
		});
		this.addCommand({ id: "write-morning", name: "Write morning line", callback: () => this.write("morning") });
		this.addCommand({ id: "write-evening", name: "Write evening line", callback: () => this.write("evening") });
		this.addCommand({ id: "add-song", name: "Add song of the day", callback: () => new MusicModal(this).open() });
	}

	today(): string {
		return this.now().format(KEY);
	}

	async saveSettings() {
		await this.saveData(this.settings);
		this.store.rebuild();
		await this.habits.retry();
	}

	async onExternalSettingsChange() {
		Object.assign(this.settings, await this.loadData());
		this.store.rebuild();
	}

	saveLine(date: string, slot: Slot, text: string): Promise<boolean> {
		return this.attempt(() => this.store.setLine(date, slot, text));
	}

	saveMusic(date: string, text: string): Promise<boolean> {
		return this.attempt(async () => {
			const link = parseMusicLink(text);
			if (!link) throw new Error("That is not a YouTube Music, Spotify or Apple Music link.");
			await this.store.setMusic(date, link.url);
		});
	}

	async attempt(action: () => Promise<void>): Promise<boolean> {
		try {
			await action();
			return true;
		} catch (e) {
			console.error(e);
			new Notice(`One Line a Day: ${e instanceof Error ? e.message : String(e)}`);
			return false;
		}
	}

	// Shifted so that hours before dayStart fall on the previous day's evening.
	private now() {
		const now = moment();
		return now.hour() < this.settings.dayStart ? now.subtract(1, "day").endOf("day") : now;
	}

	private write(slot: Slot) {
		new LineModal(this, slot).open();
	}

	private async openTimeline() {
		const { workspace } = this.app;
		let leaf = workspace.getLeavesOfType(VIEW_TYPE)[0];
		if (!leaf) {
			leaf = workspace.getLeaf("tab");
			await leaf.setViewState({ type: VIEW_TYPE, active: true });
		}
		await workspace.revealLeaf(leaf);
	}
}
