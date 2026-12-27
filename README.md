# One Line a Day

An Obsidian plugin for keeping a tiny journal: one line in the morning, one in the evening, and a song of the day. Lines live in your daily notes and are shown as a scrollable timeline.

```yaml
---
morning: Frost on the window, slow coffee #home
evening: Dinner with old friends
highlight: true
music: https://music.apple.com/us/album/better-together/1440857781?i=1440857786
music-title: Better Together – Jack Johnson
habit-completion: 83
completed-habits:
  - Read
  - Write
partial-habits:
  - Run 1/2
---
```

- **Write** from the timeline, or with the "Write line for now", "Write morning line" and "Write evening line" commands. Use the arrows to fill in earlier days.
- **Timeline** of every day, newest first. Click a line to edit it, a date to open its note, or the star to highlight the day. Switch to months or years to see which days have lines, and click one to jump to it.
- **On this day** shows your lines from the same date in earlier years.
- **Filter** by morning, evening, highlights, text or `#tag`.

On a phone, swipe the top card left or right to change the day, and pinch the timeline to move between days, months and years. In the years view, tap a month to open it. Next to the song field, a button pastes the link from your clipboard.

Animations are off if your device is set to reduce motion.

## Song of the day

Paste a YouTube Music, YouTube, Spotify or Apple Music link into the third field on the timeline page, or use the "Add song of the day" command. The title appears in the timeline and opens the song when clicked.

- The link is saved as `music` and the title as `music-title`. Tracking parts of the link are removed. You can edit the title in the note.
- To find the title, the plugin sends the link to YouTube, Spotify or Apple. Nothing else is sent. If you are offline, it tries again later, for songs from the last 30 days.
- Links you type into the `music` property yourself get a title too. If you change a link there, clear `music-title` so the new title can be found.

## Habit Radar

If [Habit Radar](https://github.com/aykioda/habit-radar) is enabled, each day's completion rate is saved to that day's note as `habit-completion` once the day is over, with the habits you finished in `completed-habits` and the ones you started in `partial-habits`.

Every scheduled habit counts equally, and a partly completed habit earns the share of its sub-habits you checked in. Two finished habits and one at 1/2 make 83%. Habit Radar's own "Daily completion" ring counts finished habits only, so it can be lower.

The timeline page shows today's live rate at the top and the saved rate beside each day. Click a rate to see each habit. Completed and partly completed habits come from the note, so they stay even after Habit Radar drops them (it keeps about four months). Missed habits are worked out from your current Habit Radar schedule.

- Days that already have a rate but no list are filled in, as long as Habit Radar still has the same result for them.
- Habit Radar clears sub-habit check-ins after midnight, so the plugin keeps them as you go. Partial check-ins made on another device count only if they sync here before Habit Radar clears them.
- If Obsidian was closed at midnight, missed days are filled in the next time it opens, up to 30 days back.
- Yesterday's rate can still go up during today, in case check-ins sync late from another device.
- Days without scheduled habits are skipped. A missing daily note is created only if you checked in at least one habit.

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
