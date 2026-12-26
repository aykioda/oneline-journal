import { moment as obsidianMoment } from "obsidian";
import type momentType from "moment";

// Obsidian's typings expose moment as a namespace, which TypeScript will not call.
export const moment = obsidianMoment as unknown as typeof momentType;
