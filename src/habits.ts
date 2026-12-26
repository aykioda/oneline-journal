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

function isScheduled(fm: Frontmatter, date: string, breaks: Breaks): boolean {
	const weekday = moment(date, KEY).day();
	const target = fm.target == null ? EVERY_DAY : [fm.target].flat().map(Number);
	if (!target.includes(weekday)) return false;

	const onBreak = breaks.dates.has(date) || breaks.ranges.some(([from, to]) => date >= from && date <= to);
	const inactive = onBreak ? "term" : "break";
	const subHabits: unknown[] = Array.isArray(fm.subHabits) && fm.subHabits.length ? fm.subHabits : [""];
	return subHabits.some((item) => {
		const { days, mode } = subHabitSchedule(item);
		return parseDays(days).includes(weekday) && mode !== inactive;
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

export function completionFor(habits: Frontmatter[], date: string, breaks: Breaks): Completion {
	const due = habits.filter((fm) => isScheduled(fm, date, breaks));
	const completed = due.filter((fm) => isCompleted(fm, date)).length;
	return {
		scheduled: due.length,
		completed,
		percent: due.length ? Math.round((completed / due.length) * 100) : 0,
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

export interface HabitRadarApi {
	getDailyCompletion(dates: string[]): Promise<Record<string, Completion>>;
}

// Habit Radar 4.1+ calculates completion itself, so its note format can change freely.
export function habitRadarApi(app: App): HabitRadarApi | null {
	const api = (app as any).plugins?.plugins?.["habit-radar"]?.api;
	return typeof api?.getDailyCompletion === "function" ? api : null;
}

export function readHabitRadar(app: App): { habits: Frontmatter[]; breaks: Breaks } | null {
	const radar = (app as any).plugins?.plugins?.["habit-radar"];
	const folder = String(radar?.settings?.habitFolder ?? "").trim().replace(/^\/+|\/+$/g, "");
	if (!folder) return null;
	const caches = app.vault
		.getMarkdownFiles()
		.filter((file) => file.path.startsWith(`${folder}/`))
		.map((file) => app.metadataCache.getFileCache(file));
	if (!caches.length || caches.includes(null)) return null;
	return {
		habits: caches.map((cache) => cache?.frontmatter ?? {}),
		breaks: parseBreaks(radar.settings.termBreakRanges, radar.runState?.termBreakDates),
	};
}
