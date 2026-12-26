import type { App } from "obsidian";
import { KEY } from "./dailyNotes";
import { moment } from "./moment";

export interface Breaks {
	ranges: [string, string][];
	dates: Set<string>;
}

export interface Completion {
	scheduled: number;
	completed: number;
	partial: number;
	percent: number;
}

export interface HabitStatus {
	name: string;
	icon: string;
	done: boolean;
	parts?: Parts;
}

export type Parts = [done: number, total: number];
export type Partials = Record<string, Record<string, Parts>>;

export interface HabitRadar {
	habits: Frontmatter[];
	breaks: Breaks;
}

type Frontmatter = Record<string, any>;

const DAY_NAMES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

export function parseBreaks(ranges: unknown, dates: unknown): Breaks {
	const found = String(ranges ?? "")
		.split("\n")
		.map((line) => line.match(/^\s*(\d{4}-\d{2}-\d{2})(?:\s*(?:to|–|—|→|-)\s*(\d{4}-\d{2}-\d{2}))?\s*$/))
		.filter((m): m is RegExpMatchArray => !!m)
		.map((m): [string, string] => [m[1], m[2] ?? m[1]]);
	return { ranges: found, dates: new Set(Array.isArray(dates) ? dates : []) };
}

function parseDays(value: unknown): number[] {
	if (Array.isArray(value)) return value.map(Number);
	const text = String(value ?? "").trim().toLowerCase();
	if (text === "weekdays") return [1, 2, 3, 4, 5];
	if (text === "weekends") return [0, 6];
	const days = text.split(/[\s,]+/).map((name) => DAY_NAMES.indexOf(name.slice(0, 3))).filter((d) => d >= 0);
	return days.length ? days : EVERY_DAY;
}

// Habit Radar writes each sub-habit as one line: "Read | 07:30 | weekdays | term | cue: … | #id".
// Older notes use "Read @07:30 [weekdays]" strings or { days, mode } objects.
export function subHabitSchedule(item: unknown): { days: unknown; mode: string } {
	if (typeof item === "string" && /(^|[^\\])\|/.test(item)) {
		let days: unknown;
		let mode = "";
		for (const part of item.split(/\s*(?<!\\)\|\s*/).slice(1)) {
			if (/^(term|break)$/i.test(part)) mode = part.toLowerCase();
			else if (/^#\S+$/.test(part) || /^(cue|2min|tap|after):/i.test(part)) continue;
			else if (/^(any|chain|\d{1,2}:\d{2}(\s*-\s*\d{1,2}:\d{2})?)$/i.test(part)) continue;
			else if (part) days = part;
		}
		return { days, mode };
	}
	if (typeof item === "string") return { days: item.match(/\[(weekdays|weekends)]\s*$/i)?.[1], mode: "" };
	const object = (item ?? {}) as Frontmatter;
	return { days: object.days, mode: String(object.mode ?? "") };
}

function countDue(fm: Frontmatter, date: string, breaks: Breaks): number {
	const weekday = moment(date, KEY).day();
	const target = fm.target == null ? EVERY_DAY : [fm.target].flat().map(Number);
	if (!target.includes(weekday)) return 0;

	const onBreak = breaks.dates.has(date) || breaks.ranges.some(([from, to]) => date >= from && date <= to);
	const inactive = onBreak ? "term" : "break";
	const subHabits: unknown[] = Array.isArray(fm.subHabits) && fm.subHabits.length ? fm.subHabits : [""];
	return subHabits.filter((item) => {
		const { days, mode } = subHabitSchedule(item);
		return parseDays(days).includes(weekday) && mode !== inactive;
	}).length;
}

// Habit Radar stores completed dates as a hex bitmap, one bit per day from bitmapEpoch.
function isCompleted(fm: Frontmatter, date: string): boolean {
	if (!fm.completionBitmap || !fm.bitmapEpoch) return false;
	const index = moment(date, KEY).diff(moment(String(fm.bitmapEpoch), KEY), "days");
	if (!(index >= 0)) return false;
	const byte = parseInt(String(fm.completionBitmap).slice((index >> 3) * 2, (index >> 3) * 2 + 2), 16) || 0;
	return ((byte >> (7 - (index % 8))) & 1) === 1;
}

export function habitsFor(habits: Frontmatter[], date: string, breaks: Breaks, partials: Partials = {}): HabitStatus[] {
	return habits.flatMap((fm) => {
		const total = countDue(fm, date, breaks);
		if (!total) return [];
		const name = String(fm.title);
		// Habit Radar leaves slotsDoneToday out when it is empty, for example after an undo.
		const parts: Parts | undefined =
			fm.timesTodayDate === date ? [fm.slotsDoneToday?.length ?? 0, total] : partials[date]?.[name];
		const done = isCompleted(fm, date) || (!!parts && parts[0] >= parts[1]);
		const status: HabitStatus = { name, icon: String(fm.icon ?? ""), done };
		if (!done && parts?.[0]) status.parts = parts;
		return [status];
	});
}

// Habit Radar clears sub-habit check-ins after midnight, so unfinished progress is kept here until it is recorded.
export function updatePartials(partials: Partials, habits: Frontmatter[], breaks: Breaks, oldest: string): Partials {
	const next: Partials = {};
	for (const [date, day] of Object.entries(partials)) if (date >= oldest) next[date] = { ...day };
	for (const fm of habits) {
		const date = fm.timesTodayDate;
		if (typeof date !== "string" || date < oldest) continue;
		const [status] = habitsFor([fm], date, breaks);
		if (status?.parts) (next[date] ??= {})[status.name] = status.parts;
		else delete next[date]?.[String(fm.title)];
	}
	return next;
}

export const formatPartial = ({ name, parts }: HabitStatus) => `${name} ${parts?.join("/")}`;

function parsePartial(text: string): HabitStatus | null {
	const m = text.match(/^(.+) (\d+)\/(\d+)$/);
	return m && { name: m[1], icon: "", done: false, parts: [Number(m[2]), Number(m[3])] };
}

// The lists saved in the note decide what was done; Habit Radar adds icons and missed habits.
export function mergeSaved(completed: string[] | null, partial: string[] | null, current: HabitStatus[]): HabitStatus[] {
	if (!completed && !partial) return current;
	const icons = new Map(current.map((habit) => [habit.name, habit.icon]));
	const saved: HabitStatus[] = [
		...(completed ?? []).map((name) => ({ name, icon: "", done: true })),
		...(partial ?? []).map(parsePartial).filter((habit): habit is HabitStatus => !!habit),
	];
	const names = new Set(saved.map((habit) => habit.name));
	return [
		...saved.map((habit) => ({ ...habit, icon: icons.get(habit.name) ?? "" })),
		...current.filter((habit) => !names.has(habit.name)).map(({ name, icon }) => ({ name, icon, done: false })),
	];
}

export function percentDone(habits: HabitStatus[]): number {
	const credit = habits.reduce((sum, { done, parts }) => sum + (done ? 1 : parts ? parts[0] / parts[1] : 0), 0);
	return habits.length ? Math.round((credit / habits.length) * 100) : 0;
}

export function completionFor(habits: Frontmatter[], date: string, breaks: Breaks, partials?: Partials): Completion {
	const due = habitsFor(habits, date, breaks, partials);
	return {
		scheduled: due.length,
		completed: due.filter((habit) => habit.done).length,
		partial: due.filter((habit) => habit.parts).length,
		percent: percentDone(due),
	};
}

export function datesToRecord(today: string, recordedThrough: string, limit = 30): string[] {
	const dates: string[] = [];
	const day = moment(today, KEY).subtract(1, "day");
	do {
		dates.unshift(day.format(KEY));
		day.subtract(1, "day");
	} while (recordedThrough && day.format(KEY) > recordedThrough && dates.length < limit);
	return dates;
}

const getRadar = (app: App) => (app as any).plugins?.plugins?.["habit-radar"];

function habitFolder(app: App): string {
	return String(getRadar(app)?.settings?.habitFolder ?? "").trim().replace(/^\/+|\/+$/g, "");
}

export function isHabitNote(app: App, path: string): boolean {
	const folder = habitFolder(app);
	return !!folder && path.startsWith(`${folder}/`);
}

export function readHabitRadar(app: App): HabitRadar | null {
	const radar = getRadar(app);
	const folder = habitFolder(app);
	if (!folder) return null;
	const files = app.vault
		.getMarkdownFiles()
		.filter((file) => file.path.startsWith(`${folder}/`))
		.sort((a, b) => a.basename.localeCompare(b.basename));
	const caches = files.map((file) => app.metadataCache.getFileCache(file));
	if (!caches.length || caches.includes(null)) return null;
	return {
		habits: caches.map((cache, i) => ({ title: files[i].basename, ...cache?.frontmatter })),
		breaks: parseBreaks(radar.settings.termBreakRanges, radar.runState?.termBreakDates),
	};
}
