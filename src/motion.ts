const SPRING = "cubic-bezier(0.34, 1.5, 0.64, 1)";
const isReduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function animate(el: Element, frames: Keyframe[], duration = 180, delay = 0, easing = "ease-out"): Promise<unknown> {
	if (isReduced()) return Promise.resolve();
	return el.animate(frames, { duration, delay, easing, fill: "backwards" }).finished.catch(() => {});
}

export const fadeIn = (el: HTMLElement) => animate(el, [{ opacity: 0 }, { opacity: 1 }], 150);

export const slideIn = (el: HTMLElement, x: number) =>
	animate(el, [{ opacity: 0, transform: `translateX(${x}px)` }, { opacity: 1, transform: "none" }]);

export const pop = (el: HTMLElement) =>
	animate(el, [{ transform: "scale(0.5)" }, { transform: "scale(1.35)", offset: 0.6 }, { transform: "none" }], 280);

export const flash = (el: HTMLElement) =>
	animate(el, [{ opacity: 0.2, transform: "translateY(-4px)" }, { opacity: 1, transform: "none" }], 300);

export function unfold(el: HTMLElement) {
	el.findAll(".old-habit").forEach((item, i) =>
		animate(item, [{ opacity: 0, transform: "translateY(-4px)" }, { opacity: 1, transform: "none" }], 160, Math.min(i * 25, 250))
	);
	return animate(el, [{ height: "0", overflow: "hidden" }, { height: `${el.offsetHeight}px`, overflow: "hidden" }]);
}

export const fold = (el: HTMLElement) =>
	animate(el, [
		{ height: `${el.offsetHeight}px`, opacity: 1, overflow: "hidden" },
		{ height: "0", opacity: 0, overflow: "hidden" },
	], 140);

export const rise = (el: Element, index = 0) =>
	animate(el, [{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], 280, Math.min(index * 35, 420));

export const zoomFrom = (el: Element, scale: number) =>
	animate(el, [{ opacity: 0, transform: `scale(${scale})` }, { opacity: 1, transform: "none" }], 240);

export const twirl = (el: Element) =>
	animate(el, [{ transform: "rotate(0) scale(1)" }, { transform: "rotate(200deg) scale(1.4)", offset: 0.5 }, { transform: "rotate(360deg) scale(1)" }], 550);

export const rock = (el: Element) =>
	animate(el, [0, -28, 20, -10, 0].map((deg, i) => ({ transform: `rotate(${deg}deg) scale(${i % 4 ? 1.25 : 1})` })), 550);

export const turn = (el: Element) => animate(el, [{ transform: "rotate(180deg)" }, { transform: "none" }], 220);

export function slidePill(pill: HTMLElement, from: DOMRect) {
	const to = pill.getBoundingClientRect();
	if (!from.width || !to.width) return;
	animate(
		pill,
		[{ transformOrigin: "left", transform: `translateX(${from.left - to.left}px) scaleX(${from.width / to.width})` }, { transformOrigin: "left", transform: "none" }],
		260,
		0,
		SPRING
	);
}

export function countUp(from: number, to: number, show: (value: number) => boolean) {
	if (isReduced() || from === to) return void show(to);
	const start = performance.now();
	const step = (now: number) => {
		const t = Math.min(1, Math.max(0, (now - start) / 450));
		if (show(Math.round(from + (to - from) * (1 - (1 - t) ** 3))) && t < 1) requestAnimationFrame(step);
	};
	show(from);
	requestAnimationFrame(step);
}

export function celebrate(parent: HTMLElement) {
	if (isReduced()) return;
	const colors = ["green", "yellow", "orange", "pink", "purple"];
	for (let i = 0; i < 18; i++) {
		const dot = parent.createSpan({ cls: "old-spark" });
		dot.style.background = `var(--color-${colors[i % colors.length]})`;
		dot.style.left = `${5 + (i * 90) / 17}%`;
		const x = (Math.random() - 0.5) * 60;
		const y = -30 - Math.random() * 50;
		animate(
			dot,
			[
				{ opacity: 1, transform: "none" },
				{ opacity: 1, transform: `translate(${x}px, ${y}px) rotate(180deg)`, offset: 0.5 },
				{ opacity: 0, transform: `translate(${x * 1.4}px, ${y + 50}px) rotate(360deg)` },
			],
			900 + Math.random() * 300
		).then(() => dot.remove());
	}
}
