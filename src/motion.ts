export function animate(el: HTMLElement, frames: Keyframe[], duration = 180, delay = 0): Promise<unknown> {
	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();
	return el.animate(frames, { duration, delay, easing: "ease-out", fill: "backwards" }).finished.catch(() => {});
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
