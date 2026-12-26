# One Line a Day

An Obsidian plugin for keeping a tiny journal: one line in the morning, one in the evening. Lines live in your daily notes and are shown as a scrollable timeline.

```yaml
---
morning: Frost on the window, slow coffee #home
evening: Dinner with old friends
highlight: true
habit-completion: 80
completed-habits:
  - Read
  - Run
---
```

- **Write** from the timeline, or with the "Write line for now", "Write morning line" and "Write evening line" commands. Use the arrows to fill in earlier days.
- **Timeline** of every day, newest first. Click a line to edit it, a date to open its note, or the star to highlight the day. Switch to months or years to see which days have lines, and click one to jump to it.
- **On this day** shows your lines from the same date in earlier years.
- **Filter** by morning, evening, highlights, text or `#tag`.

## Habit Radar

If [Habit Radar](https://github.com/aykioda/habit-radar) is enabled, each day's completion rate (habits completed out of habits scheduled) is saved to that day's note as `habit-completion`, and the habits you completed as `completed-habits`, once the day is over. It matches the "Daily completion" ring on the Habit Radar dashboard.

The timeline page shows today's live rate at the top and the saved rate beside each day. Click a rate to see each habit. Completed habits come from the note, so they stay even after Habit Radar drops them (it keeps about four months). Missed habits are worked out from your current Habit Radar schedule.

- Days that already have a rate but no list are filled in, as long as Habit Radar still has the same result for them.
- If Obsidian was closed at midnight, missed days are filled in the next time it opens, up to 30 days back.
- Yesterday's rate can still go up during today, in case check-ins sync late from another device.
- Days without scheduled habits are skipped. A missing daily note is created only if you completed at least one habit.

## Daily notes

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
