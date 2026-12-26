import { expect, test } from "vitest";
import { dateFromPath, fillTemplate, pathForDate } from "../src/dailyNotes";
import { Day, filterDays, isLineValue, onThisDay, readLine, splitTags, toSingleLine } from "../src/lines";

const day = (date: string, morning = "", evening = "", highlight = false): Day => ({
	date, path: `${date}.md`, morning, evening, highlight, habits: null, completedHabits: null, partialHabits: null, music: null,
});

test.each([
	["", "YYYY-MM-DD", "2026-03-09.md"],
	["Journal", "YYYY/MM/DD", "Journal/2026/03/09.md"],
	["Journal", "YYYY/MM-MMMM/YYYY-MM-DD dddd", "Journal/2026/03-March/2026-03-09 Monday.md"],
])("path round-trips for %s %s", (folder, format, path) => {
	const config = { folder, format, template: "" };
	expect(pathForDate("2026-03-09", config)).toBe(path);
	expect(dateFromPath(path, config)).toBe("2026-03-09");
});

test("ignores notes that are not daily notes", () => {
	const config = { folder: "Journal", format: "YYYY-MM-DD", template: "" };
	for (const p of ["2026-03-09.md", "Journal/2026-03-09 idea.md", "Journal/2026-13-09.md", "Journal/2026-03-09.png"])
		expect(dateFromPath(p, config)).toBeNull();
});

test("fills template variables for the target date", () => {
	expect(fillTemplate("# {{title}} {{date}} {{date:dddd}}", "2026-03-09", "T$&")).toBe("# T$& 2026-03-09 Monday");
});

test("normalises values to one line", () => {
	expect(toSingleLine(" a\n b\t c ")).toBe("a b c");
	expect(readLine(2026)).toBe("2026");
	expect(readLine(null)).toBe("");
	expect(readLine(true)).toBe("");
	expect(isLineValue(["x"])).toBe(false);
});

test("filters by slot, highlight and text", () => {
	const days = [day("2026-01-03", "Run #health", ""), day("2026-01-02", "", "run late", true), day("2026-01-01")];
	const dates = (mode: any, query = "") => filterDays(days, { mode, query }).map((d) => d.date.slice(-2));
	expect(dates("all")).toEqual(["03", "02"]);
	expect(dates("morning", "RUN")).toEqual(["03"]);
	expect(dates("evening")).toEqual(["02"]);
	expect(dates("highlights")).toEqual(["02"]);
	expect(dates("all", "#health")).toEqual(["03"]);
});

test("finds the same date in earlier years only", () => {
	const days = [day("2027-05-01", "x"), day("2026-05-01", "x"), day("2025-05-01", "x"), day("2024-05-01"), day("2023-05-02", "x")];
	expect(onThisDay(days, "2026-05-01").map((d) => d.date)).toEqual(["2025-05-01"]);
});

test("splits tags but not mid-word hashes", () => {
	expect(splitTags("#a met C#x #b/c!").filter((p) => p.tag).map((p) => p.text)).toEqual(["#a", "#b/c"]);
	expect(splitTags("hi #a").map((p) => p.text).join("")).toBe("hi #a");
});
