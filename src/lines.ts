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
	const slots = mode === "morning" || mode === "evening" ? [mode] : SLOTS;
	return days.filter(
		(d) =>
			(mode !== "highlights" || d.highlight) &&
			slots.some((s) => d[s] && d[s].toLowerCase().includes(q))
	);
}

export function onThisDay(days: Day[], date: string): Day[] {
	return days.filter(
		(d) => d.date.slice(5) === date.slice(5) && d.date < date && (d.morning || d.evening)
	);
}

export function splitTags(text: string): { text: string; tag: boolean }[] {
	return text
		.split(/(?<=^|\s)(#[\p{L}\p{N}_/-]+)/u)
		.filter(Boolean)
		.map((part) => ({ text: part, tag: /^#[\p{L}\p{N}_/-]+$/u.test(part) }));
}
