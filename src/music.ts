export type Service = "YouTube Music" | "YouTube" | "Spotify" | "Apple Music";

export interface MusicLink {
	url: string;
	service: Service;
}

export interface Song extends MusicLink {
	title: string;
}

interface TitleRequest {
	url: string;
	read: (json: any) => string;
}

export function parseMusicLink(value: unknown): MusicLink | null {
	const text = typeof value === "string" ? value : "";
	const uri = text.match(/\bspotify:(track|album|playlist|episode):(\w+)/);
	if (uri) return { url: `https://open.spotify.com/${uri[1]}/${uri[2]}`, service: "Spotify" };

	const found = text.match(/https?:\/\/[^\s<>"]+/)?.[0];
	if (!found) return null;
	let url: URL;
	try {
		url = new URL(found);
	} catch {
		return null;
	}
	const host = url.hostname.replace(/^(www|m)\./, "");

	if (["music.youtube.com", "youtube.com", "youtu.be"].includes(host)) {
		const service = host === "music.youtube.com" ? "YouTube Music" : "YouTube";
		const base = service === "YouTube Music" ? "https://music.youtube.com" : "https://www.youtube.com";
		const id = host === "youtu.be" ? url.pathname.slice(1) : url.searchParams.get("v") ?? url.pathname.match(/^\/shorts\/([\w-]+)/)?.[1];
		if (id && /^[\w-]{11}$/.test(id)) return { url: `${base}/watch?v=${id}`, service };
		const list = url.pathname === "/playlist" && url.searchParams.get("list");
		return list ? { url: `${base}/playlist?list=${encodeURIComponent(list)}`, service } : null;
	}
	if (host === "open.spotify.com") {
		const path = url.pathname.match(/\/(track|album|playlist|episode)\/(\w+)/);
		return path && { url: `https://open.spotify.com/${path[1]}/${path[2]}`, service: "Spotify" };
	}
	if (host === "spotify.link" && url.pathname.length > 1) {
		return { url: `https://spotify.link${url.pathname}`, service: "Spotify" };
	}
	if (host === "music.apple.com" && /\/(album|song|playlist|music-video)\//.test(url.pathname)) {
		const track = url.searchParams.get("i");
		const query = track && /^\d+$/.test(track) ? `?i=${track}` : "";
		return { url: `https://music.apple.com${url.pathname}${query}`, service: "Apple Music" };
	}
	return null;
}

export function titleRequest({ url, service }: MusicLink): TitleRequest | null {
	if (service === "Spotify") {
		return { url: `https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`, read: (json) => json?.title ?? "" };
	}
	if (service === "Apple Music") {
		const { pathname, searchParams } = new URL(url);
		const id = searchParams.get("i") ?? pathname.match(/\/(\d+)\/?$/)?.[1];
		const country = pathname.match(/^\/([a-z]{2})\//)?.[1] ?? "us";
		if (!id) return null;
		return {
			url: `https://itunes.apple.com/lookup?id=${id}&country=${country}`,
			read: (json) => {
				const item = json?.results?.[0];
				return [item?.trackName ?? item?.collectionName, item?.artistName].filter(Boolean).join(" – ");
			},
		};
	}
	return {
		url: `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url.replace("music.youtube", "www.youtube"))}`,
		read: (json) => {
			// Songs without a video belong to auto-generated "Artist - Topic" channels.
			const artist = String(json?.author_name ?? "").match(/^(.+) - Topic$/)?.[1];
			return [json?.title, artist].filter(Boolean).join(" – ");
		},
	};
}
