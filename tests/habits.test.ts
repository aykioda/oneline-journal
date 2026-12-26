import { expect, test } from "vitest";
import { completionFor, datesToRecord, habitRadarApi, parseBreaks } from "../src/habits";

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
	["Read | 07:30 | weekdays | cue: after coffee | #slot-a", 1, 0],
	["Walk | chain | Sat | after: habits/Gym.md::c | #b", 0, 1],
	["Mon | any | #c", 1, 1],
	["Note \\| weekends | 2min: Mon | #d", 1, 1],
])("respects sub-habit days %j", (sub, monday, saturday) => {
	expect(completionFor([{ subHabits: [sub] }], "2026-03-02", none).scheduled).toBe(monday);
	expect(completionFor([{ subHabits: [sub] }], "2026-03-07", none).scheduled).toBe(saturday);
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

test("finds the Habit Radar API only when it is there", () => {
	const getDailyCompletion = async () => ({});
	expect(habitRadarApi({ plugins: { plugins: { "habit-radar": { api: { getDailyCompletion } } } } } as any)).not.toBeNull();
	expect(habitRadarApi({ plugins: { plugins: { "habit-radar": {} } } } as any)).toBeNull();
	expect(habitRadarApi({} as any)).toBeNull();
});
