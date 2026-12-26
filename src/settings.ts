import { App, PluginSettingTab, Setting } from "obsidian";
import type { Partials } from "./habits";
import type OneLinePlugin from "./main";

export interface Settings {
	morningProperty: string;
	eveningProperty: string;
	highlightProperty: string;
	habitsProperty: string;
	completedHabitsProperty: string;
	partialHabitsProperty: string;
	musicProperty: string;
	musicTitleProperty: string;
	recordHabits: boolean;
	habitsRecordedThrough: string;
	partials: Partials;
	eveningStart: number;
	dayStart: number;
}

export const DEFAULT_SETTINGS: Settings = {
	morningProperty: "morning",
	eveningProperty: "evening",
	highlightProperty: "highlight",
	habitsProperty: "habit-completion",
	completedHabitsProperty: "completed-habits",
	partialHabitsProperty: "partial-habits",
	musicProperty: "music",
	musicTitleProperty: "music-title",
	recordHabits: true,
	habitsRecordedThrough: "",
	partials: {},
	eveningStart: 15,
	dayStart: 0,
};

const PROPERTY_KEYS = [
	"morningProperty",
	"eveningProperty",
	"highlightProperty",
	"musicProperty",
	"musicTitleProperty",
	"habitsProperty",
	"completedHabitsProperty",
	"partialHabitsProperty",
] as const;
type PropertyKey = (typeof PROPERTY_KEYS)[number];

export class OneLineSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: OneLinePlugin) {
		super(app, plugin);
	}

	display() {
		const { containerEl } = this;
		containerEl.empty();
		new Setting(containerEl).setDesc(
			"Lines are saved as properties in your daily notes. Folder, date format and template come from the Daily notes core plugin, or from Periodic Notes if its daily notes are on."
		);
		this.property("Morning property", "morningProperty");
		this.property("Evening property", "eveningProperty");
		this.property("Highlight property", "highlightProperty");
		this.property("Song link property", "musicProperty");
		this.property("Song title property", "musicTitleProperty");
		this.hour("Evening starts at", "From this hour, quick entry opens the evening line.", "eveningStart", 12, 23);
		this.hour("Day starts at", "Before this hour, lines count towards the previous day.", "dayStart", 0, 6);
		new Setting(containerEl)
			.setName("Record habit completion")
			.setDesc("After each day ends, saves that day's Habit Radar completion rate and the habits you completed or partly completed.")
			.addToggle((toggle) =>
				toggle.setValue(this.plugin.settings.recordHabits).onChange(async (value) => {
					this.plugin.settings.recordHabits = value;
					await this.plugin.saveSettings();
				})
			);
		this.property("Habit completion property", "habitsProperty");
		this.property("Completed habits property", "completedHabitsProperty");
		this.property("Partial habits property", "partialHabitsProperty");
	}

	private property(name: string, key: PropertyKey) {
		new Setting(this.containerEl)
			.setName(name)
			.setDesc("Renaming does not change lines you have already written.")
			.addText((text) => {
				text.setPlaceholder(DEFAULT_SETTINGS[key]).setValue(this.plugin.settings[key]);
				text.inputEl.addEventListener("change", async () => {
					const value = text.getValue().trim() || DEFAULT_SETTINGS[key];
					const next: Settings = { ...this.plugin.settings, [key]: value };
					const names = PROPERTY_KEYS.map((name) => next[name]);
					if (new Set(names).size === names.length) {
						this.plugin.settings[key] = value;
						await this.plugin.saveSettings();
					}
					text.setValue(this.plugin.settings[key]);
				});
			});
	}

	private hour(name: string, desc: string, key: "eveningStart" | "dayStart", min: number, max: number) {
		new Setting(this.containerEl)
			.setName(name)
			.setDesc(desc)
			.addDropdown((dropdown) => {
				for (let h = min; h <= max; h++) dropdown.addOption(String(h), `${String(h).padStart(2, "0")}:00`);
				dropdown.setValue(String(this.plugin.settings[key])).onChange(async (value) => {
					this.plugin.settings[key] = Number(value);
					await this.plugin.saveSettings();
				});
			});
	}
}
