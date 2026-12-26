import { Component, debounce, requestUrl } from "obsidian";
import { KEY } from "./dailyNotes";
import { toSingleLine } from "./lines";
import type OneLinePlugin from "./main";
import { moment } from "./moment";
import { MusicLink, titleRequest } from "./music";

const LOOKBACK_DAYS = 30;

export class MusicTitles extends Component {
	private titles = new Map<string, Promise<string>>();
	private tried = new Set<string>();

	constructor(private plugin: OneLinePlugin) {
		super();
	}

	onload() {
		const fillSoon = debounce(() => this.fill(), 100);
		this.register(this.plugin.store.subscribe(fillSoon));
		this.registerDomEvent(window, "online", () => {
			this.tried.clear();
			this.fill();
		});
	}

	private fill() {
		const oldest = moment().subtract(LOOKBACK_DAYS, "days").format(KEY);
		for (const { date, music } of this.plugin.store.all()) {
			if (date < oldest) return;
			const key = `${date} ${music?.url}`;
			if (!music || music.title || this.tried.has(key)) continue;
			this.tried.add(key);
			this.fillOne(date, music);
		}
	}

	private async fillOne(date: string, music: MusicLink) {
		const title = await this.lookUp(music);
		if (title) await this.plugin.attempt(() => this.plugin.store.setMusicTitle(date, music.url, title));
	}

	private lookUp(music: MusicLink): Promise<string> {
		const known = this.titles.get(music.url);
		if (known) return known;
		const request = titleRequest(music);
		if (!request) return Promise.resolve("");
		const title = (async () => {
			try {
				return toSingleLine(String(request.read((await requestUrl(request.url)).json)));
			} catch (e) {
				console.warn("One Line a Day: could not look up the song title", e);
				this.titles.delete(music.url);
				return "";
			}
		})();
		this.titles.set(music.url, title);
		return title;
	}
}
