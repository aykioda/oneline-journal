import { Component } from "obsidian";
import { KEY } from "./dailyNotes";
import { completionFor, datesToRecord, readHabitRadar } from "./habits";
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
		const { settings, store, app } = this.plugin;
		if (!settings.recordHabits || !store.ready || this.running || this.failed) return;
		const radar = readHabitRadar(app);
		if (!radar) return;

		this.running = true;
		// Yesterday is always rechecked, because check-ins can still sync in from another device.
		for (const date of datesToRecord(moment().format(KEY), settings.habitsRecordedThrough)) {
			const { scheduled, completed, percent } = completionFor(radar.habits, date, radar.breaks);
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
		this.running = false;
	}
}
