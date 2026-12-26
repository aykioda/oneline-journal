import { Component } from "obsidian";
import { KEY } from "./dailyNotes";
import { Completion, completionFor, datesToRecord, habitRadarApi, readHabitRadar } from "./habits";
import type OneLinePlugin from "./main";
import { moment } from "./moment";

export class HabitRecorder extends Component {
	private running = false;
	private failed = false;

	constructor(private plugin: OneLinePlugin) {
		super();
	}

	onload() {
		this.registerInterval(window.setInterval(() => this.record(), 60_000));
		this.register(this.plugin.store.onReady(() => this.record()));
	}

	retry() {
		this.failed = false;
		return this.record();
	}

	private async record() {
		const { settings, store } = this.plugin;
		if (!settings.recordHabits || !store.ready || this.running || this.failed) return;
		const dates = datesToRecord(moment().format(KEY), settings.habitsRecordedThrough);

		this.running = true;
		try {
			const completions = await this.completions(dates);
			if (!completions) return;
			// Yesterday is always rechecked, because check-ins can still sync in from another device.
			for (const date of dates) {
				const result = completions[date];
				if (!result) continue;
				const { scheduled, completed, percent } = result;
				const day = store.get(date);
				if (scheduled && (day || completed) && percent > (day?.habits ?? -1)) {
					this.failed = !(await this.plugin.attempt(() => store.setHabits(date, percent)));
					if (this.failed) break;
				}
				if (date > settings.habitsRecordedThrough) {
					settings.habitsRecordedThrough = date;
					await this.plugin.saveData(settings);
				}
			}
		} finally {
			this.running = false;
		}
	}

	private async completions(dates: string[]): Promise<Record<string, Completion> | null> {
		const api = habitRadarApi(this.plugin.app);
		if (api) {
			try {
				return await api.getDailyCompletion(dates);
			} catch (e) {
				console.error("One Line a Day: Habit Radar completion failed", e);
				return null;
			}
		}
		const radar = readHabitRadar(this.plugin.app);
		if (!radar) return null;
		return Object.fromEntries(dates.map((date) => [date, completionFor(radar.habits, date, radar.breaks)]));
	}
}
