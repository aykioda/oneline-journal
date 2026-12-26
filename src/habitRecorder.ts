import { Component, debounce } from "obsidian";
import { KEY } from "./dailyNotes";
import {
	datesToRecord,
	formatPartial,
	habitsFor,
	HabitRadar,
	isHabitNote,
	percentDone,
	readHabitRadar,
	updatePartials,
} from "./habits";
import type OneLinePlugin from "./main";
import { moment } from "./moment";

// Habit Radar's own history is at most 158 days long.
const HISTORY_DAYS = 158;

export class HabitRecorder extends Component {
	private running = false;
	private failed = false;

	constructor(private plugin: OneLinePlugin) {
		super();
	}

	onload() {
		const keepSoon = debounce(() => {
			const radar = this.plugin.settings.recordHabits && readHabitRadar(this.plugin.app);
			if (radar) this.keepPartials(radar);
		}, 300);
		this.registerEvent(
			this.plugin.app.metadataCache.on("changed", (file) => {
				if (isHabitNote(this.plugin.app, file.path)) keepSoon();
			})
		);
		this.registerInterval(window.setInterval(() => this.record(), 60_000));
		this.register(this.plugin.store.onReady(() => this.record()));
	}

	retry() {
		this.failed = false;
		return this.record();
	}

	private async keepPartials(radar: HabitRadar) {
		const { settings } = this.plugin;
		const oldest = moment().subtract(31, "days").format(KEY);
		const next = updatePartials(settings.partials, radar.habits, radar.breaks, oldest);
		if (JSON.stringify(next) === JSON.stringify(settings.partials)) return;
		settings.partials = next;
		await this.plugin.saveData(settings);
	}

	private async record() {
		const { settings, store, app } = this.plugin;
		if (!settings.recordHabits || !store.ready || this.running || this.failed) return;
		const radar = readHabitRadar(app);
		if (!radar) return;

		this.running = true;
		await this.keepPartials(radar);
		// Yesterday is always rechecked, because check-ins can still sync in from another device.
		const recent = datesToRecord(moment().format(KEY), settings.habitsRecordedThrough);
		const oldest = moment().subtract(HISTORY_DAYS, "days").format(KEY);
		const unlisted = store
			.all()
			.filter((day) => day.habits && !day.completedHabits && day.date > oldest && day.date < recent[0])
			.map((day) => day.date);

		for (const date of [...unlisted, ...recent]) {
			const habits = habitsFor(radar.habits, date, radar.breaks, settings.partials);
			const completed = habits.filter((habit) => habit.done).map((habit) => habit.name);
			const partial = habits.filter((habit) => habit.parts).map(formatPartial);
			const percent = percentDone(habits);
			const day = store.get(date);
			const raised = recent.includes(date) && percent > (day?.habits ?? -1);
			const unlistedMatch = percent === day?.habits && !day.completedHabits && completed.length > 0;
			if (habits.length && (day || percent) && (raised || unlistedMatch)) {
				this.failed = !(await this.plugin.attempt(() => store.setHabits(date, percent, completed, partial)));
				if (this.failed) break;
			}
			if (date > settings.habitsRecordedThrough && recent.includes(date)) {
				settings.habitsRecordedThrough = date;
				await this.plugin.saveData(settings);
			}
		}
		this.running = false;
	}
}
