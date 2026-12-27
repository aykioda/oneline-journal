import { debounce, ItemView, Notice, Platform, setIcon, WorkspaceLeaf } from "obsidian";
import { KEY } from "./dailyNotes";
import { createField, setValue } from "./field";
import { completionFor, habitsFor, isHabitNote, mergeSaved, percentDone, readHabitRadar } from "./habits";
import { Day, Filter, filterDays, onThisDay, Slot, SLOTS, songLabel, splitTags, toSingleLine } from "./lines";
import type OneLinePlugin from "./main";
import { moment } from "./moment";
import { parseMusicLink, Song } from "./music";
import {
	animate,
	celebrate,
	countUp,
	fadeIn,
	flash,
	fold,
	pop,
	rise,
	rock,
	slideIn,
	slidePill,
	turn,
	twirl,
	unfold,
	zoomFrom,
} from "./motion";
import { onPinch, onSwipe } from "./touch";

export const VIEW_TYPE = "one-line-a-day";
const PAGE = 60;

export const SLOT_UI: Record<Slot, { icon: string; label: string; prompt: string }> = {
	morning: { icon: "sun", label: "Morning", prompt: "One line for this morning" },
	evening: { icon: "moon", label: "Evening", prompt: "One line for this evening" },
};

export const MUSIC_PROMPT = "Paste a song link";

const MODES: [Filter["mode"], string][] = [
	["all", "All"],
	["morning", "Morning"],
	["evening", "Evening"],
	["highlights", "Highlights"],
];

type Zoom = "days" | "months" | "years";
const ZOOMS: [Zoom, string][] = [
	["days", "Days"],
	["months", "Months"],
	["years", "Years"],
];

export class TimelineView extends ItemView {
	private date = "";
	private followsToday = true;
	private filter: Filter = { mode: "all", query: "" };
	private zoom: Zoom = "days";
	private selectZoom!: (zoom: Zoom) => void;
	private filtersEl!: HTMLElement;
	private composerEl!: HTMLElement;
	private shownDone: { date: string; names: Set<string> } | null = null;
	private shownSong: { date: string; url: string | undefined } | null = null;
	private limit = PAGE;
	private editing = false;
	private expanded = new Set<string>();
	private shown = new Map<string, Day>();
	private shownRate: { date: string; percent: number } | null = null;
	private musicEl!: HTMLElement;
	private habitsEl!: HTMLElement;
	private saved: Record<Slot, string> = { morning: "", evening: "" };
	private inputs!: Record<Slot, HTMLTextAreaElement>;
	private dateEl!: HTMLElement;
	private nextEl!: HTMLButtonElement;
	private memoriesEl!: HTMLElement;
	private searchEl!: HTMLInputElement;
	private listEl!: HTMLElement;
	private observer?: IntersectionObserver;

	constructor(leaf: WorkspaceLeaf, private plugin: OneLinePlugin) {
		super(leaf);
	}

	getViewType() {
		return VIEW_TYPE;
	}

	getDisplayText() {
		return "One line a day";
	}

	getIcon() {
		return "sun-moon";
	}

	async onOpen() {
		this.date = this.plugin.today();
		this.contentEl.empty();
		const root = this.contentEl.createDiv({ cls: "old-view" });
		this.buildComposer(root);
		this.memoriesEl = root.createDiv();
		this.buildFilters(root);
		this.listEl = root.createDiv({ cls: "old-timeline" });

		this.register(this.plugin.store.subscribe(() => this.refresh()));
		const refreshSoon = debounce(() => this.refresh(), 200, true);
		this.registerEvent(
			this.app.metadataCache.on("changed", (file) => {
				if (isHabitNote(this.app, file.path)) refreshSoon();
			})
		);
		this.registerInterval(
			window.setInterval(() => {
				this.rollOver();
				this.renderHabits();
			}, 60_000)
		);
		this.registerDomEvent(document, "visibilitychange", () => {
			if (document.hidden) this.flush();
			else this.rollOver();
		});
		if (Platform.isMobile) {
			const nextDay = (step: number) => moment(this.date, KEY).add(step, "day").format(KEY);
			onSwipe(this.composerEl, (step) => nextDay(step) <= this.plugin.today(), (step) => this.moveTo(step));
			onPinch(this.listEl, (step) => {
				const next = ZOOMS[ZOOMS.findIndex(([zoom]) => zoom === this.zoom) + step];
				if (next) this.setZoom(next[0]);
			});
		}
		this.refresh();
		[this.composerEl, this.memoriesEl, this.filtersEl].forEach((el, i) => rise(el, i * 2));
		this.riseRows(4);
	}

	private riseRows(offset = 0) {
		this.listEl.findAll(".old-day, .old-months > div, .old-strip").slice(0, 14).forEach((row, i) => rise(row, i + offset));
	}

	async onClose() {
		this.observer?.disconnect();
		await this.flush();
	}

	refresh() {
		this.syncComposer();
		this.renderMusic();
		this.renderHabits();
		this.renderMemories();
		if (!this.editing) {
			this.renderTimeline();
			this.animateChanges();
		}
	}

	private animateChanges() {
		const days = this.plugin.store.all();
		if (this.shown.size) {
			for (const row of this.listEl.findAll(".old-day")) {
				const day = days.find((d) => d.date === row.dataset.date);
				const before = this.shown.get(row.dataset.date ?? "");
				if (!day) continue;
				const changed =
					SLOTS.some((slot) => day[slot] !== (before?.[slot] ?? "")) || day.music?.url !== before?.music?.url;
				if (changed) flash(row);
				const star = row.find(".old-star");
				if (day.highlight && !before?.highlight && star) pop(star);
			}
		}
		this.shown = new Map(days.map((day) => [day.date, day]));
	}

	private buildComposer(root: HTMLElement) {
		const el = (this.composerEl = root.createDiv({ cls: "old-composer" }));
		const nav = el.createDiv({ cls: "old-nav" });
		this.iconButton(nav, "chevron-left", "Previous day", () => this.moveTo(-1));
		this.dateEl = nav.createEl("button", { cls: "old-date", attr: { "aria-label": "Back to today" } });
		this.dateEl.addEventListener("click", () => this.setDate(this.plugin.today()));
		this.nextEl = this.iconButton(nav, "chevron-right", "Next day", () => this.moveTo(1));

		this.inputs = {} as Record<Slot, HTMLTextAreaElement>;
		for (const slot of SLOTS) {
			const { icon, label, prompt } = SLOT_UI[slot];
			const row = el.createDiv({ cls: `old-field old-${slot}` });
			setIcon(row.createSpan({ cls: "old-icon" }), icon);
			const input = createField(row, { placeholder: prompt, label });
			input.addEventListener("blur", () => this.flush());
			input.addEventListener("keydown", (e) => {
				if (e.key !== "Enter" || e.isComposing) return;
				e.preventDefault();
				input.blur();
			});
			this.inputs[slot] = input;
		}
		this.musicEl = el.createDiv({ cls: "old-field old-music" });
		this.habitsEl = el.createDiv();
	}

	private buildFilters(root: HTMLElement) {
		const el = (this.filtersEl = root.createDiv({ cls: "old-filters" }));
		this.tabs(el, MODES, (mode) => this.setFilter({ mode }));
		this.selectZoom = this.tabs(el, ZOOMS, (zoom) => this.setZoom(zoom));
		this.iconButton(el, "search", "Search", () => {
			if (el.hasClass("is-searching")) {
				el.removeClass("is-searching");
				this.search("");
			} else {
				el.addClass("is-searching");
				this.searchEl.focus();
			}
		}).addClass("old-search-toggle");
		this.searchEl = el.createEl("input", { type: "search", placeholder: "Search or #tag", attr: { enterkeyhint: "search" } });
		this.searchEl.addEventListener("input", () => this.setFilter({ query: this.searchEl.value }));
	}

	private search(query: string) {
		if (query) this.filtersEl.addClass("is-searching");
		this.searchEl.value = query;
		this.setFilter({ query });
	}

	private setZoom(zoom: Zoom) {
		const level = (value: Zoom) => ZOOMS.findIndex(([name]) => name === value);
		const out = level(zoom) > level(this.zoom);
		this.selectZoom(zoom);
		if (zoom === this.zoom) return;
		this.zoom = zoom;
		this.limit = PAGE;
		this.renderTimeline();
		zoomFrom(this.listEl, out ? 1.08 : 0.92);
		this.riseRows();
	}

	private tabs<T extends string>(parent: HTMLElement, options: [T, string][], onPick: (value: T) => void) {
		const el = parent.createDiv({ cls: "old-modes" });
		const pill = createSpan({ cls: "old-pill" });
		const buttons = new Map<T, HTMLElement>();
		const select = (value: T) => {
			const from = pill.getBoundingClientRect();
			buttons.forEach((button, key) => button.toggleClass("is-active", key === value));
			buttons.get(value)?.prepend(pill);
			slidePill(pill, from);
		};
		for (const [value, label] of options) {
			const button = el.createEl("button");
			button.createSpan({ text: label });
			button.addEventListener("click", () => {
				select(value);
				onPick(value);
			});
			buttons.set(value, button);
		}
		select(options[0][0]);
		return select;
	}

	private setFilter(change: Partial<Filter>) {
		Object.assign(this.filter, change);
		this.limit = PAGE;
		this.renderTimeline();
		if (change.mode) {
			fadeIn(this.listEl);
			this.riseRows();
		}
	}

	private rollOver() {
		if (this.followsToday && this.date !== this.plugin.today()) this.setDate(this.plugin.today());
	}

	private moveTo(days: number) {
		this.setDate(moment(this.date, KEY).add(days, "day").format(KEY));
	}

	private setDate(date: string) {
		const today = this.plugin.today();
		if (date > today) return;
		this.flush();
		const direction = Math.sign(date.localeCompare(this.date));
		this.date = date;
		this.followsToday = date === today;
		this.saved = this.stored();
		for (const slot of SLOTS) setValue(this.inputs[slot], this.saved[slot]);
		this.renderMusic(true);
		this.refresh();
		if (direction) {
			for (const el of [this.dateEl, this.musicEl, this.habitsEl, ...SLOTS.map((slot) => this.inputs[slot])]) slideIn(el, direction * (Platform.isPhone ? 60 : 24));
		}
	}

	private stored(): Record<Slot, string> {
		const day = this.plugin.store.get(this.date);
		return { morning: day?.morning ?? "", evening: day?.evening ?? "" };
	}

	private async flush() {
		const date = this.date;
		await Promise.all(
			SLOTS.map(async (slot) => {
				const text = toSingleLine(this.inputs[slot].value);
				const before = this.saved[slot];
				if (text === before) return;
				this.saved[slot] = text;
				const ok = await this.plugin.saveLine(date, slot, text);
				if (!ok && this.date === date) this.saved[slot] = before;
				const icon = this.composerEl.find(`.old-${slot} .old-icon`);
				if (ok && text && icon) (slot === "morning" ? twirl : rock)(icon);
			})
		);
	}

	private syncComposer() {
		const today = this.plugin.today();
		const day = moment(this.date, KEY);
		this.dateEl.setText(this.date === today ? `Today, ${day.format("D MMMM")}` : day.format("ddd, D MMMM YYYY"));
		this.nextEl.disabled = this.date >= today;
		const stored = this.stored();
		for (const slot of SLOTS) {
			const input = this.inputs[slot];
			const dirty = toSingleLine(input.value) !== this.saved[slot];
			if (dirty || input === input.ownerDocument.activeElement) continue;
			this.saved[slot] = stored[slot];
			setValue(input, stored[slot]);
		}
	}

	private renderMusic(discardText = false) {
		const typing = this.musicEl.find("input") as HTMLInputElement | null;
		if (typing && !discardText && (typing.value || typing === typing.ownerDocument.activeElement)) return;

		this.musicEl.empty();
		setIcon(this.musicEl.createSpan({ cls: "old-icon", attr: { "aria-label": "Song of the day" } }), "music");
		const date = this.date;
		const song = this.plugin.store.get(date)?.music;
		const added = song && this.shownSong?.date === date && this.shownSong.url !== song.url;
		this.shownSong = { date, url: song?.url };
		if (song) {
			const link = this.songLink(this.musicEl, song);
			if (added) {
				rock(this.musicEl.children[0]);
				slideIn(link, 16);
			}
			this.iconButton(this.musicEl, "x", "Remove song", () =>
				this.plugin.attempt(() => this.plugin.store.setMusic(date, null))
			);
			return;
		}

		const input = this.musicEl.createEl("input", {
			type: "text",
			placeholder: MUSIC_PROMPT,
			attr: { "aria-label": "Song of the day", inputmode: "url", enterkeyhint: "done", autocapitalize: "off", autocorrect: "off" },
		});
		const save = async () => {
			const text = input.value.trim();
			if (!text) return;
			input.value = "";
			input.blur();
			if (!(await this.plugin.saveMusic(date, text)) && input.isConnected && !input.value) input.value = text;
		};
		if (Platform.isMobile) {
			this.iconButton(this.musicEl, "clipboard-paste", "Paste song link", async () => {
				try {
					input.value = parseMusicLink(await navigator.clipboard.readText())?.url ?? "";
				} catch {
					input.focus();
					return;
				}
				if (input.value) await save();
				else new Notice("There is no song link on the clipboard.");
			});
		}
		input.addEventListener("paste", () => window.setTimeout(() => parseMusicLink(input.value) && save()));
		input.addEventListener("blur", save);
		input.addEventListener("keydown", (e) => {
			if (e.key === "Enter" && !e.isComposing) save();
		});
	}

	private songLink(parent: HTMLElement, song: Song) {
		return parent.createEl("a", {
			cls: "old-song",
			text: songLabel(song),
			href: song.url,
			attr: { target: "_blank", rel: "noopener", "aria-label": `Open in ${song.service}` },
		});
	}

	private renderSong(parent: HTMLElement, song: Song) {
		const line = parent.createDiv({ cls: "old-line old-music" });
		setIcon(line.createSpan({ cls: "old-icon", attr: { "aria-label": "Song of the day" } }), "music");
		this.songLink(line, song);
	}

	private renderHabits() {
		this.habitsEl.empty();
		let percent = this.plugin.store.get(this.date)?.habits ?? null;
		let count = "";
		let done: Set<string> | null = null;
		if (this.date === moment().format(KEY)) {
			const radar = readHabitRadar(this.app);
			const today = radar && completionFor(radar.habits, this.date, radar.breaks, this.plugin.settings.partials);
			if (radar && today?.scheduled) {
				const habits = habitsFor(radar.habits, this.date, radar.breaks, this.plugin.settings.partials);
				done = new Set(habits.filter((habit) => habit.done).map((habit) => habit.name));
				percent = today.percent;
				count = ` (${today.completed} of ${today.scheduled}${today.partial ? `, ${today.partial} partly` : ""})`;
			}
		}
		if (percent === null) return;
		const row = this.habitsEl.createDiv({ cls: "old-today-habits" });
		const text = this.habitToggle(row, this.date, "");
		const bar = row.createDiv({ cls: "old-bar" }).createDiv();
		bar.style.width = `${percent}%`;
		const sameDay = this.shownRate?.date === this.date;
		const before = sameDay && this.shownRate ? this.shownRate.percent : 0;
		countUp(before, percent, (value) => {
			text.setText(`Habits ${value}%${count}`);
			return text.isConnected;
		});
		if (sameDay && done && before < 100 && percent === 100) celebrate(row);
		if (before !== percent) animate(bar, [{ width: `${before}%` }, { width: `${percent}%` }], 400);
		this.shownRate = { date: this.date, percent };
		if (this.expanded.has(this.date)) this.renderHabitList(row, this.date, percent);

		const known = this.shownDone?.date === this.date ? this.shownDone.names : null;
		if (known && done) {
			for (const item of row.findAll(".old-habit")) {
				const name = item.dataset.name ?? "";
				if (done.has(name) && !known.has(name)) pop(item.children[0] as HTMLElement);
			}
		}
		this.shownDone = done && { date: this.date, names: done };
	}

	private habitToggle(parent: HTMLElement, date: string, text: string) {
		const open = this.expanded.has(date);
		const button = parent.createEl("button", {
			cls: "old-habits",
			attr: { "data-date": date, "aria-expanded": String(open), "aria-label": open ? "Hide habits" : "Show habits" },
		});
		const label = button.createSpan({ text });
		setIcon(button.createSpan({ cls: "old-chevron" }), open ? "chevron-up" : "chevron-down");
		button.addEventListener("click", () => {
			this.toggleHabits(date);
		});
		return label;
	}

	private async toggleHabits(date: string) {
		const lists = () => this.contentEl.findAll(`.old-habit-list[data-date="${date}"]`);
		const opening = !this.expanded.has(date);
		if (opening) this.expanded.add(date);
		else {
			await Promise.all(lists().map(fold));
			this.expanded.delete(date);
		}
		this.renderHabits();
		if (!this.editing) this.renderTimeline();
		if (opening) lists().forEach(unfold);
		this.contentEl.findAll(`.old-habits[data-date="${date}"] .old-chevron`).forEach(turn);
	}

	private renderHabitList(parent: HTMLElement, date: string, percent: number) {
		const el = parent.createDiv({ cls: "old-habit-list", attr: { "data-date": date } });
		const note = (text: string) => el.createDiv({ cls: "old-note", text });
		const radar = readHabitRadar(this.app);
		const isToday = date === moment().format(KEY);
		const day = isToday ? undefined : this.plugin.store.get(date);
		const completed = day?.completedHabits ?? null;
		const partial = day?.partialHabits ?? null;
		if (!radar && !completed && !partial) {
			note("Turn on Habit Radar to see each habit.");
			return;
		}
		const habits = mergeSaved(
			completed,
			partial,
			radar ? habitsFor(radar.habits, date, radar.breaks, this.plugin.settings.partials) : []
		);
		if (percent > 0 && !habits.some((habit) => habit.done || habit.parts)) {
			note("Habit Radar no longer has the details for this day.");
			return;
		}
		for (const { name, icon, done, parts } of habits) {
			const label = done ? "Completed" : parts ? "Partly completed" : "Not completed";
			const item = el.createDiv({ cls: "old-habit", attr: { "aria-label": label, "data-name": name } });
			item.toggleClass("is-partial", !!parts);
			item.toggleClass("is-done", done);
			setIcon(item.createSpan({ cls: "old-icon" }), done ? "circle-check" : parts ? "contrast" : "circle");
			item.createSpan({ text: [icon, name, parts?.join("/")].filter(Boolean).join(" ") });
		}
		if (!radar) note("Turn on Habit Radar to see the habits you missed.");
		else if (percentDone(habits) !== percent) {
			note(`Your habits or their history have changed since ${percent}% was recorded.`);
		}
	}

	private renderMemories() {
		this.memoriesEl.empty();
		const days = onThisDay(this.plugin.store.all(), this.date);
		if (!days.length) return;
		const el = this.memoriesEl.createDiv({ cls: "old-memories" });
		el.createDiv({ cls: "old-heading", text: "On this day" });
		for (const day of days) {
			const years = Number(this.date.slice(0, 4)) - Number(day.date.slice(0, 4));
			const row = el.createDiv({ cls: "old-memory" });
			const link = row.createEl("a", { text: years === 1 ? "1 year ago" : `${years} years ago` });
			link.addEventListener("click", (e) => this.openNote(day, e));
			for (const slot of SLOTS) if (day[slot]) this.renderLine(row, day, slot, false);
			if (day.music) this.renderSong(row, day.music);
		}
	}

	private renderTimeline() {
		this.observer?.disconnect();
		this.listEl.empty();
		const days = filterDays(this.plugin.store.all(), this.filter);
		if (!days.length) {
			const filtered = this.filter.mode !== "all" || this.filter.query.trim();
			this.listEl.createDiv({
				cls: "old-empty",
				text: filtered ? "Nothing matches." : "Your timeline starts with the first line you write above.",
			});
			return;
		}
		if (this.zoom !== "days") {
			this.renderOverview(days, this.zoom);
			return;
		}
		let month = "";
		for (const day of days.slice(0, this.limit)) {
			if (day.date.slice(0, 7) !== month) {
				month = day.date.slice(0, 7);
				this.listEl.createDiv({ cls: "old-heading old-month", text: moment(day.date, KEY).format("MMMM YYYY") });
			}
			this.renderDay(day);
		}
		if (days.length > this.limit) {
			const sentinel = this.listEl.createDiv({ cls: "old-sentinel" });
			this.observer = new IntersectionObserver((entries) => {
				if (this.editing || !entries.some((e) => e.isIntersecting)) return;
				this.limit += PAGE;
				this.renderTimeline();
			});
			this.observer.observe(sentinel);
		}
	}

	private renderOverview(days: Day[], zoom: "months" | "years") {
		const byDate = new Map(days.map((d) => [d.date, d]));
		const months = [...new Set(days.map((d) => d.date.slice(0, 7)))];
		if (zoom === "months") {
			const grid = this.listEl.createDiv({ cls: "old-months" });
			for (const month of months) {
				const el = grid.createDiv({ attr: { "data-month": month } });
				el.createDiv({ cls: "old-heading", text: moment(month, "YYYY-MM").format("MMMM YYYY") });
				const cells = this.renderCells(el.createDiv({ cls: "old-calendar" }), month, byDate);
				cells[0].style.gridColumnStart = String(moment(month, "YYYY-MM").weekday() + 1);
			}
			return;
		}
		for (const year of new Set(months.map((m) => m.slice(0, 4)))) {
			this.listEl.createDiv({ cls: "old-heading old-month", text: year });
			for (const month of months.filter((m) => m.startsWith(year)).reverse()) {
				const row = this.listEl.createDiv({ cls: "old-strip" });
				row.createSpan({ cls: "old-weekday", text: moment(month, "YYYY-MM").format("MMM") });
				this.renderCells(row, month, byDate, !Platform.isPhone);
				if (!Platform.isPhone) continue;
				row.setAttrs({ role: "button", "aria-label": `Open ${moment(month, "YYYY-MM").format("MMMM YYYY")}` });
				row.addEventListener("click", () => {
					this.setZoom("months");
					this.listEl.find(`[data-month="${month}"]`)?.scrollIntoView({ block: "center" });
				});
			}
		}
	}

	private renderCells(parent: HTMLElement, month: string, byDate: Map<string, Day>, clickable = true) {
		return Array.from({ length: moment(month, "YYYY-MM").daysInMonth() }, (_, i) => {
			const day = byDate.get(`${month}-${String(i + 1).padStart(2, "0")}`);
			const cell = parent.createEl(day && clickable ? "button" : "div", { cls: "old-cell" });
			if (!day) return cell;
			for (const slot of SLOTS) cell.toggleClass(`has-${slot}`, !!day[slot]);
			cell.toggleClass("is-highlight", day.highlight);
			if (!clickable) return cell;
			const lines = [day.morning, day.evening, day.music ? `♪ ${songLabel(day.music)}` : ""].filter(Boolean);
			cell.setAttr("aria-label", [moment(day.date, KEY).format("ddd, D MMM YYYY"), ...lines].join("\n"));
			cell.addEventListener("click", () => this.showDay(day.date));
			return cell;
		});
	}

	private showDay(date: string) {
		const index = filterDays(this.plugin.store.all(), this.filter).findIndex((d) => d.date === date);
		this.zoom = "days";
		this.selectZoom("days");
		this.limit = Math.max(PAGE, index + PAGE / 2);
		this.renderTimeline();
		const row = this.listEl.find(`[data-date="${date}"]`);
		row?.scrollIntoView({ block: "center" });
		if (row) zoomFrom(row, 0.92);
	}

	private renderDay(day: Day) {
		const row = this.listEl.createDiv({ cls: "old-day", attr: { "data-date": day.date } });
		row.toggleClass("is-highlight", day.highlight);
		const date = moment(day.date, KEY);
		const side = row.createDiv({ cls: "old-side" });
		const stamp = side.createEl("a", { cls: "old-stamp", attr: { "aria-label": "Open daily note" } });
		stamp.createDiv({ cls: "old-num", text: date.format("D") });
		stamp.createDiv({ cls: "old-weekday", text: date.format("ddd") });
		stamp.addEventListener("click", (e) => this.openNote(day, e));

		if (day.habits !== null) this.habitToggle(side, day.date, `${day.habits}%`);

		const lines = row.createDiv({ cls: "old-lines" });
		const { mode } = this.filter;
		for (const slot of SLOTS) {
			const hidden = (mode === "morning" || mode === "evening") && mode !== slot;
			if (day[slot] && !hidden) this.renderLine(lines, day, slot, true);
		}
		if (day.music && mode !== "morning" && mode !== "evening") this.renderSong(lines, day.music);
		if (day.habits !== null && this.expanded.has(day.date)) this.renderHabitList(lines, day.date, day.habits);

		const star = this.iconButton(row, "star", day.highlight ? "Remove highlight" : "Highlight day", () =>
			this.plugin.attempt(() => this.plugin.store.setHighlight(day.date, !day.highlight))
		);
		star.addClass("old-star");
	}

	private renderLine(parent: HTMLElement, day: Day, slot: Slot, editable: boolean) {
		const line = parent.createDiv({ cls: `old-line old-${slot}` });
		setIcon(line.createSpan({ cls: "old-icon", attr: { "aria-label": SLOT_UI[slot].label } }), SLOT_UI[slot].icon);
		const text = line.createSpan({ cls: "old-text" });
		for (const part of splitTags(day[slot])) {
			if (!part.tag) {
				text.appendText(part.text);
				continue;
			}
			const tag = text.createEl("a", { cls: "tag", text: part.text });
			tag.addEventListener("click", (e) => {
				e.stopPropagation();
				this.search(part.text);
			});
		}
		if (editable) text.addEventListener("click", () => this.edit(line, text, day, slot));
	}

	private edit(line: HTMLElement, text: HTMLElement, day: Day, slot: Slot) {
		this.editing = true;
		text.remove();
		const input = createField(line, { cls: "old-edit", label: SLOT_UI[slot].label, value: day[slot] });
		input.focus();
		input.setSelectionRange(input.value.length, input.value.length);

		let done = false;
		const finish = async (save: boolean) => {
			if (done) return;
			done = true;
			const value = toSingleLine(input.value);
			if (save && value !== day[slot]) await this.plugin.saveLine(day.date, slot, value);
			this.editing = false;
			this.renderTimeline();
		};
		input.addEventListener("blur", () => finish(true));
		input.addEventListener("keydown", (e) => {
			if (e.isComposing) return;
			if (e.key === "Enter") {
				e.preventDefault();
				finish(true);
			}
			if (e.key === "Escape") finish(false);
		});
	}

	private openNote(day: Day, event: MouseEvent) {
		event.preventDefault();
		this.app.workspace.openLinkText(day.path, "", event.ctrlKey || event.metaKey);
	}

	private iconButton(parent: HTMLElement, icon: string, label: string, onClick: () => void) {
		const button = parent.createEl("button", { cls: "clickable-icon", attr: { "aria-label": label } });
		setIcon(button, icon);
		button.addEventListener("click", onClick);
		return button;
	}
}
