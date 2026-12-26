import { expect, test } from "vitest";
import { filterDays } from "../src/lines";
import { parseMusicLink, titleRequest } from "../src/music";

test.each([
	["https://music.youtube.com/watch?v=dQw4w9WgXcQ&si=abc&list=RD1", "https://music.youtube.com/watch?v=dQw4w9WgXcQ", "YouTube Music"],
	["https://youtu.be/dQw4w9WgXcQ?si=abc", "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "YouTube"],
	["https://m.youtube.com/watch?v=dQw4w9WgXcQ", "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "YouTube"],
	["https://open.spotify.com/intl-de/track/4cOdK2wGLETKBW3PvgPWqT?si=x", "https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT", "Spotify"],
	["spotify:track:4cOdK2wGLETKBW3PvgPWqT", "https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT", "Spotify"],
	["https://spotify.link/AbC123", "https://spotify.link/AbC123", "Spotify"],
	["Listen: https://music.apple.com/us/album/better-together/1440857781?i=1440857786&uo=4 !", "https://music.apple.com/us/album/better-together/1440857781?i=1440857786", "Apple Music"],
	["https://music.apple.com/gb/song/better-together/1440857786", "https://music.apple.com/gb/song/better-together/1440857786", "Apple Music"],
])("reads %s", (text, url, service) => {
	expect(parseMusicLink(text)).toEqual({ url, service });
	expect(parseMusicLink(url)).toEqual({ url, service });
});

test.each(["", "Bach", null, 5, ["x"], "https://example.com/track/1", "https://open.spotify.com.evil.com/track/1", "https://open.spotify.com/user/me", "https://youtube.com/@channel", "javascript:alert(1)"])(
	"rejects %j", (value) => expect(parseMusicLink(value)).toBeNull()
);

const title = (link: string, json: unknown) => titleRequest(parseMusicLink(link)!)!.read(json);

test("builds title lookups", () => {
	const apple = titleRequest(parseMusicLink("https://music.apple.com/gb/album/x/1?i=22")!)!;
	expect(apple.url).toBe("https://itunes.apple.com/lookup?id=22&country=gb");
	expect(apple.read({ results: [{ trackName: "Song", artistName: "Band" }] })).toBe("Song – Band");
	expect(apple.read({ results: [] })).toBe("");
	expect(titleRequest(parseMusicLink("https://music.apple.com/us/playlist/x/pl.abc")!)).toBeNull();
	expect(titleRequest(parseMusicLink("https://music.youtube.com/watch?v=dQw4w9WgXcQ")!)!.url).toContain(encodeURIComponent("https://www.youtube.com/watch?v=dQw4w9WgXcQ"));
	expect(title("https://youtu.be/dQw4w9WgXcQ", { title: "Song", author_name: "Band - Topic" })).toBe("Song – Band");
	expect(title("https://youtu.be/dQw4w9WgXcQ", { title: "Band - Song (Video)", author_name: "BandVEVO" })).toBe("Band - Song (Video)");
	expect(title("spotify:track:abc", { title: "Song" })).toBe("Song");
});

test("days with only a song are listed and searchable", () => {
	const day: any = { date: "2026-01-01", morning: "", evening: "", highlight: false, music: { url: "u", service: "Spotify", title: "Blue Monday" } };
	expect(filterDays([day], { mode: "all", query: "blue" })).toHaveLength(1);
	expect(filterDays([day], { mode: "all", query: "red" })).toHaveLength(0);
	expect(filterDays([day], { mode: "morning", query: "" })).toHaveLength(0);
});
