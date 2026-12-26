# One Line a Day

An Obsidian plugin for keeping a tiny journal: one line in the morning, one in the evening. Lines live in your daily notes and are shown as a scrollable timeline.

```yaml
---
morning: Frost on the window, slow coffee #home
evening: Dinner with old friends
highlight: true
---
```

- **Write** from the timeline, or with the "Write line for now", "Write morning line" and "Write evening line" commands. Use the arrows to fill in earlier days.
- **Timeline** of every day, newest first. Click a line to edit it, a date to open its note, or the star to highlight the day. Switch to months or years to see which days have lines, and click one to jump to it.
- **On this day** shows your lines from the same date in earlier years.
- **Filter** by morning, evening, highlights, text or `#tag`.

Folder, date format and template come from the Daily notes core plugin, or from Periodic Notes if its daily notes are on. Missing notes are created when you save a line.

Tags are searchable in the timeline only: Obsidian does not index `#tags` inside text properties.

## Install

Copy `main.js`, `manifest.json` and `styles.css` to `<vault>/.obsidian/plugins/one-line-a-day/`, then enable the plugin under Settings → Community plugins.

## Develop

```sh
npm install
npm run dev
npm test
npm run build
```
