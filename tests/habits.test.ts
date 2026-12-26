import { expect, test } from "vitest";
import { completionFor, datesToRecord, habitsFor, mergeSaved, parseBreaks } from "../src/habits";

const none = parseBreaks("", []);
const done = { bitmapEpoch: "2026-03-02", completionBitmap: "8080" };

test("counts completed over scheduled habits", () => {
	const habits = [{ ...done, subHabits: [{ name: "a" }] }, { subHabits: ["b @07:30"] }, {}];
	expect(completionFor(habits, "2026-03-02", none)).toEqual({ scheduled: 3, completed: 1, percent: 33 });
	expect(completionFor(habits, "2026-03-03", none).completed).toBe(0);
	expect(completionFor(habits, "2026-03-10", none).completed).toBe(1);
	expect(completionFor(habits, "2026-03-01", none).completed).toBe(0);
	expect(completionFor(habits, "2026-06-01", none).completed).toBe(0);
});

test.each([
	[{ days: "weekdays" }, 1, 0],
	[{ days: "weekends" }, 0, 1],
	[{ days: "Mon, Wed" }, 1, 0],
	[{ days: [6] }, 0, 1],
	["x [weekends]", 0, 1],
])("respects sub-habit days %j", (sub, monday, saturday) => {
	expect(completionFor([{ subHabits: [sub] }], "2026-03-02", none).scheduled).toBe(monday);
	expect(completionFor([{ subHabits: [sub] }], "2026-03-07", none).scheduled).toBe(saturday);
});

test("lists each scheduled habit", () => {
	const habits = [{ ...done, title: "Read", icon: "📖" }, { title: "Run" }, { title: "Off", target: [2] }];
	expect(habitsFor(habits, "2026-03-02", none)).toEqual([
		{ name: "Read", icon: "📖", done: true },
		{ name: "Run", icon: "", done: false },
	]);
});

test("saved names win over Habit Radar", () => {
	const current = [{ name: "Read", icon: "📖", done: false }, { name: "Run", icon: "", done: true }];
	expect(mergeSaved(["Read", "Gone"], current)).toEqual([
		{ name: "Read", icon: "📖", done: true },
		{ name: "Gone", icon: "", done: true },
		{ name: "Run", icon: "", done: false },
	]);
	expect(mergeSaved(null, current)).toBe(current);
});

test("respects target weekdays", () => {
	expect(completionFor([{ target: [1] }], "2026-03-02", none).scheduled).toBe(1);
	expect(completionFor([{ target: [2] }], "2026-03-02", none).scheduled).toBe(0);
});

test("respects term breaks", () => {
	const habits = [{ subHabits: [{ mode: "term" }] }, { subHabits: [{ mode: "break" }] }, { subHabits: [{ mode: "break" }] }];
	const breaks = parseBreaks("2026-03-02 to 2026-03-03\nnonsense\n2026-03-06", ["2026-03-10"]);
	const count = (d: string) => completionFor(habits, d, breaks).scheduled;
	expect(["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-06", "2026-03-10"].map(count)).toEqual([2, 2, 1, 2, 2]);
});

test("records from the last recorded day up to yesterday", () => {
	expect(datesToRecord("2026-03-02", "")).toEqual(["2026-03-01"]);
	expect(datesToRecord("2026-03-02", "2026-03-01")).toEqual(["2026-03-01"]);
	expect(datesToRecord("2026-03-02", "2026-02-26")).toEqual(["2026-02-27", "2026-02-28", "2026-03-01"]);
	expect(datesToRecord("2026-03-02", "2020-01-01")).toHaveLength(30);
});
