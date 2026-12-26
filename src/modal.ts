import { Modal, setIcon } from "obsidian";
import type OneLinePlugin from "./main";
import { moment } from "./moment";
import type { Slot } from "./lines";
import { SLOT_UI } from "./view";

export class LineModal extends Modal {
	constructor(private plugin: OneLinePlugin, private slot: Slot) {
		super(plugin.app);
	}

	onOpen() {
		const date = this.plugin.today();
		const { icon, label, prompt } = SLOT_UI[this.slot];
		this.titleEl.setText(`${label} · ${moment(date).format("ddd, D MMM")}`);
		const row = this.contentEl.createDiv({ cls: `old-field old-${this.slot}` });
		setIcon(row.createSpan({ cls: "old-icon" }), icon);
		const input = row.createEl("input", { type: "text", placeholder: prompt });
		input.value = this.plugin.store.get(date)?.[this.slot] ?? "";
		input.addEventListener("keydown", async (e) => {
			if (e.key !== "Enter" || e.isComposing) return;
			e.preventDefault();
			if (await this.plugin.saveLine(date, this.slot, input.value)) this.close();
		});
		input.focus();
	}

	onClose() {
		this.contentEl.empty();
	}
}
