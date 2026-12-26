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
	percent: number;
}

export interface HabitStatus {
	name: string;
	icon: string;
	done: boolean;
}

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

function isScheduled(fm: Frontmatter, date: string, breaks: Breaks): boolean {
	const weekday = moment(date, KEY).day();
	const target = fm.target == null ? EVERY_DAY : [fm.target].flat().map(Number);
	if (!target.includes(weekday)) return false;

	const onBreak = breaks.dates.has(date) || breaks.ranges.some(([from, to]) => date >= from && date <= to);
	const inactive = onBreak ? "term" : "break";
	const subHabits: unknown[] = Array.isArray(fm.subHabits) && fm.subHabits.length ? fm.subHabits : [""];
	return subHabits.some((item: any) => {
		const days = typeof item === "string" ? item.match(/\[(weekdays|weekends)]\s*$/i)?.[1] : item?.days;
		return parseDays(days).includes(weekday) && item?.mode !== inactive;
	});
}

// Habit Radar stores completed dates as a hex bitmap, one bit per day from bitmapEpoch.
function isCompleted(fm: Frontmatter, date: string): boolean {
	if (!fm.completionBitmap || !fm.bitmapEpoch) return false;
	const index = moment(date, KEY).diff(moment(String(fm.bitmapEpoch), KEY), "days");
	if (!(index >= 0)) return false;
	const byte = parseInt(String(fm.completionBitmap).slice((index >> 3) * 2, (index >> 3) * 2 + 2), 16) || 0;
	return ((byte >> (7 - (index % 8))) & 1) === 1;
}

export function habitsFor(habits: Frontmatter[], date: string, breaks: Breaks): HabitStatus[] {
	return habits
		.filter((fm) => isScheduled(fm, date, breaks))
		.map((fm) => ({ name: String(fm.title), icon: String(fm.icon ?? ""), done: isCompleted(fm, date) }));
}

// The names saved in the note decide what was done; Habit Radar adds icons and missed habits.
export function mergeSaved(saved: string[] | null, current: HabitStatus[]): HabitStatus[] {
	if (!saved) return current;
	const icons = new Map(current.map((habit) => [habit.name, habit.icon]));
	return [
		...saved.map((name) => ({ name, icon: icons.get(name) ?? "", done: true })),
		...current.filter((habit) => !saved.includes(habit.name)).map((habit) => ({ ...habit, done: false })),
	];
}

export function percentDone(habits: HabitStatus[]): number {
	return habits.length ? Math.round((habits.filter((habit) => habit.done).length / habits.length) * 100) : 0;
}

export function completionFor(habits: Frontmatter[], date: string, breaks: Breaks): Completion {
	const due = habitsFor(habits, date, breaks);
	const completed = due.filter((habit) => habit.done).length;
	return {
		scheduled: due.length,
		completed,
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
