const SWIPE_DISTANCE = 60;

type Listen = (el: HTMLElement, type: "touchstart" | "touchmove" | "touchend" | "touchcancel", fn: (e: TouchEvent) => void) => void;

const listen: Listen = (el, type, fn) => el.addEventListener(type, fn, { passive: false });

// Swiping right goes back (-1), swiping left goes forward (1).
export function onSwipe(el: HTMLElement, canGo: (step: -1 | 1) => boolean, go: (step: -1 | 1) => void) {
	el.dataset.ignoreSwipe = "true";
	let start: Touch | null = null;
	let dx = 0;
	let horizontal = false;

	const reset = () => {
		start = null;
		dx = 0;
		horizontal = false;
		el.style.transform = "";
	};
	listen(el, "touchstart", (e) => {
		reset();
		if (e.touches.length === 1 && e.target !== el.ownerDocument.activeElement) start = e.touches[0];
	});
	listen(el, "touchmove", (e) => {
		if (!start || e.touches.length > 1) return reset();
		dx = e.touches[0].clientX - start.clientX;
		const dy = e.touches[0].clientY - start.clientY;
		if (!horizontal) {
			if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) return reset();
			if (Math.abs(dx) < 10) return;
			horizontal = true;
		}
		e.preventDefault();
		el.style.transform = `translateX(${dx * (canGo(dx > 0 ? -1 : 1) ? 0.5 : 0.12)}px)`;
	});
	listen(el, "touchend", () => {
		const step = dx > 0 ? -1 : 1;
		const from = el.style.transform;
		const done = horizontal && Math.abs(dx) >= SWIPE_DISTANCE && canGo(step);
		reset();
		if (done) go(step);
		else if (from) el.animate([{ transform: from }, { transform: "none" }], { duration: 200, easing: "ease-out" });
	});
	listen(el, "touchcancel", reset);
}

// Pinching in zooms out (1), spreading zooms in (-1).
export function onPinch(el: HTMLElement, zoom: (step: -1 | 1) => void) {
	let start = 0;
	const distance = ({ touches: [a, b] }: TouchEvent) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
	listen(el, "touchstart", (e) => {
		start = e.touches.length === 2 ? distance(e) : 0;
	});
	listen(el, "touchmove", (e) => {
		if (!start || e.touches.length !== 2) return;
		e.preventDefault();
		const scale = distance(e) / start;
		if (scale > 0.7 && scale < 1.4) return;
		start = 0;
		zoom(scale < 1 ? 1 : -1);
	});
	for (const type of ["touchend", "touchcancel"] as const) listen(el, type, () => (start = 0));
}
