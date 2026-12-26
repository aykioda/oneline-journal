import type { Song } from "./music";

export type Slot = "morning" | "evening";
export const SLOTS: Slot[] = ["morning", "evening"];

export interface Day {
	date: string;
	path: string;
	morning: string;
	evening: string;
	highlight: boolean;
	habits: number | null;
	completedHabits: string[] | null;
	partialHabits: string[] | null;
	music: Song | null;
}

export interface Filter {
	mode: "all" | Slot | "highlights";
	query: string;
}

export function toSingleLine(text: string): string {
	return text.replace(/\s+/g, " ").trim();
}

export function isLineValue(value: unknown): boolean {
	return value == null || typeof value === "string" || typeof value === "number";
}

export function readLine(value: unknown): string {
	return value != null && isLineValue(value) ? toSingleLine(String(value)) : "";
}

export function filterDays(days: Day[], { mode, query }: Filter): Day[] {
	const q = query.trim().toLowerCase();
	const oneSlot = mode === "morning" || mode === "evening" ? mode : null;
	return days.filter((d) => {
		if (mode === "highlights" && !d.highlight) return false;
		const lines = oneSlot ? [d[oneSlot]] : [d.morning, d.evening, d.music && songLabel(d.music)];
		return lines.some((line) => line && line.toLowerCase().includes(q));
	});
}

export function songLabel({ title, service }: Song): string {
	return title || `${service} link`;
}

export function onThisDay(days: Day[], date: string): Day[] {
	return days.filter(
		(d) => d.date.slice(5) === date.slice(5) && d.date < date && (d.morning || d.evening || d.music)
	);
}

export function splitTags(text: string): { text: string; tag: boolean }[] {
	return text
		.split(/(?<=^|\s)(#[\p{L}\p{N}_/-]+)/u)
		.filter(Boolean)
		.map((part) => ({ text: part, tag: /^#[\p{L}\p{N}_/-]+$/u.test(part) }));
}
