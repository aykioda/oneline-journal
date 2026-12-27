// A one-line field that grows, so long lines stay visible on narrow screens.
export function createField(parent: HTMLElement, options: { cls?: string; placeholder?: string; label?: string; value?: string }) {
	const field = parent.createEl("textarea", {
		cls: ["old-input", options.cls ?? ""].filter(Boolean),
		attr: { rows: "1", enterkeyhint: "done", "aria-label": options.label ?? "" },
	});
	field.placeholder = options.placeholder ?? "";
	setValue(field, options.value ?? "");
	field.addEventListener("input", () => fit(field));
	let width = 0;
	new ResizeObserver(() => {
		if (field.offsetWidth === width) return;
		width = field.offsetWidth;
		fit(field);
	}).observe(field);
	return field;
}

export function setValue(field: HTMLTextAreaElement, value: string) {
	field.value = value;
	fit(field);
}

function fit(field: HTMLTextAreaElement) {
	field.style.height = "auto";
	if (field.scrollHeight) field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`;
}
