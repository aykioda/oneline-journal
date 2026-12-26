import { expect, test } from "vitest";
import { completionFor, datesToRecord, habitsFor, mergeSaved, updatePartials, parseBreaks } from "../src/habits";

const none = parseBreaks("", []);
const done = { bitmapEpoch: "2026-03-02", completionBitmap: "8080" };

test("counts completed over scheduled habits", () => {
	const habits = [{ ...done, subHabits: [{ name: "a" }] }, { subHabits: ["b @07:30"] }, {}];
	expect(completionFor(habits, "2026-03-02", none)).toEqual({ scheduled: 3, completed: 1, partial: 0, percent: 33 });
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
	["Read | 07:30 | weekdays | cue: after coffee | #slot-a", 1, 0],
	["Walk | chain | Sat | after: habits/Gym.md::c | #b", 0, 1],
	["Mon | any | #c", 1, 1],
	["Note \\| weekends | 2min: Mon | #d", 1, 1],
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
	expect(mergeSaved(["Read", "Gone"], null, current)).toEqual([
		{ name: "Read", icon: "📖", done: true },
		{ name: "Gone", icon: "", done: true },
		{ name: "Run", icon: "", done: false },
	]);
	expect(mergeSaved(null, null, current)).toBe(current);
});

test("partial habits earn a share of the rate", () => {
	const run = { title: "Run", subHabits: ["a", "b"], timesTodayDate: "2026-03-02", slotsDoneToday: ["a"] };
	const habits = [{ ...done, title: "Read" }, { ...done, title: "Write" }, run];
	expect(completionFor(habits, "2026-03-02", none)).toEqual({ scheduled: 3, completed: 2, partial: 1, percent: 83 });

	const kept = updatePartials({ "2026-01-01": { Old: [1, 2] } }, habits, none, "2026-02-01");
	expect(kept).toEqual({ "2026-03-02": { Run: [1, 2] } });
	const cleared = { title: "Run", subHabits: ["a", "b"] };
	expect(completionFor([cleared], "2026-03-02", none, kept).percent).toBe(50);
	expect(updatePartials(kept, [cleared], none, "2026-02-01")).toEqual(kept);
	const undone = { ...run, slotsDoneToday: undefined };
	expect(updatePartials(kept, [undone], none, "2026-02-01")).toEqual({ "2026-03-02": {} });
	expect(completionFor([undone], "2026-03-02", none, kept).percent).toBe(0);
	expect(completionFor([{ ...cleared, ...done }], "2026-03-02", none, kept)).toMatchObject({ completed: 1, partial: 0 });
});

test("only sub-habits due that day count", () => {
	const fm = { subHabits: [{ days: "Mon" }, { days: "Tue" }], timesTodayDate: "2026-03-02", slotsDoneToday: ["a"] };
	expect(completionFor([fm], "2026-03-02", none).completed).toBe(1);
});

test("saved partial habits are shown again", () => {
	expect(mergeSaved(null, ["Run far 1/2", "junk"], [{ name: "Run far", icon: "🏃", done: true }])).toEqual([
		{ name: "Run far", icon: "🏃", done: false, parts: [1, 2] },
	]);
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

test("reads term and break from one-line sub-habits", () => {
	const habits = [{ subHabits: ["a | term | #1"] }, { subHabits: ["b | 07:00-08:00 | break | #2"] }];
	const breaks = parseBreaks("2026-03-02", []);
	expect(completionFor(habits, "2026-03-02", breaks).scheduled).toBe(1);
	expect(completionFor(habits, "2026-03-03", breaks).scheduled).toBe(1);
});

test("counts only the one-line sub-habits due that day", () => {
	const habit = { title: "Read", subHabits: ["a | #1", "b | weekends | #2", "c | Mon | #3"], timesTodayDate: "2026-03-02", slotsDoneToday: ["1"] };
	expect(habitsFor([habit], "2026-03-02", none)[0].parts).toEqual([1, 2]);
});
