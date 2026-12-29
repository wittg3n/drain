# drain

A quiet, precise download manager for the desktop. One continuous queue —
no sidebar, no dashboard grid, no cards — built around a plain-typographic
filter line and a signature segmented transfer visualization.

```
npm install
npm run dev        # http://localhost:1420
npm run build      # type-checks, then bundles to dist/
npm run tauri dev  # packaged desktop shell (requires Rust + Tauri v2)
```

## What this is

A functional interactive prototype of the full interface with a
simulated download engine: six seed downloads matching the brief's
first-screen composition, working pause/resume/retry/cancel, queue
reordering, priority and speed limits, scheduling, automatic retry,
search, filtering, sorting, rename, destination change, history and
clear, settings, keyboard shortcuts, and dialogs.

Every number on screen is internally consistent — sizes, speeds and
time-remaining are computed against each other, and the transfer
visualization is drawn from recorded per-portion transfer samples,
never from a decorative pattern.

## Adding and monitoring a download

Choose **Add link**, paste a URL per line and select **Continue** to review
the files. The info dialog shows the source, estimated size, category,
destination and description. In Windows, **Browse** opens the folder
picker. The browser preview accepts a typed path. **Download later**
leaves the transfer paused. Use **More options → At** for a timed start.

**Start download** starts the first file immediately. Other files in the
batch wait for available slots. Like the explicit Start action in the
queue, this can temporarily exceed the automatic concurrency limit.
The desktop app opens a separate status window. In the browser, use the
pop-out button to detach the status panel. Hide keeps the transfer going.
Reopen it from the row menu or expanded row with **Download window**.

Both views use the same simulator. Sizes, disk space and connection ranges
are simulated. No URL is fetched and no file is created or overwritten.
The speed limiter and completion options apply to the selected file.

## Architecture

The interface never talks to a network or mutates domain state.
Three layers:

```
src/engine/types.ts     the contract: DownloadItem, EngineAction, DownloadEngine
src/engine/engine.ts    SimulatedDownloadEngine — React-free domain object
src/engine/storage.ts   destination volume capacity (a real backend statfs's it)
src/engine/useEngine.tsx React binding: provider + tick loop + snapshot subscription
src/components/**       the interface, reading snapshots and dispatching actions
src-tauri/src/lib.rs    the seam for a real Rust engine (reference commands)
```

To connect a real backend, implement `DownloadEngine` against Tauri
commands and replace the provider's engine. The UI code does not change.
`probeUrl()` in `engine.ts` is the seam for the pre-download HEAD request
that supplies the dialog's file size; it reports `null` rather than a
guess when a server declares no content length, and the interface renders
its unknown-size state instead of inventing a figure.

A download's `size` is `number | null` throughout — unknown totals are a
first-class state, not a sentinel value. `speedHistory` is a bounded
per-item ring of transfer samples (150 samples ≈ 60 seconds at the 400ms
tick) that only the expanded download renders.

## Design language

- **Color** — strictly monochrome; luminance carries hierarchy. One
  restrained red (`#E58B85`) is reserved for error indication. No
  gradients, no glow, no glass, no colorful file icons. Inactive
  downloads are never dimmed as whole rows — their individual values are
  quieter, so every row stays readable and interactive. Every colour,
  spacing step and transition resolves to a token in `src/index.css`.
- **Typography** — Inter / Geist. Page title 28/600, dialog title 22/600,
  filename 15/500, primary values 14/500, body 14/400, secondary 13/400,
  technical annotations 12/400. Dynamic figures are tabular so columns
  never wobble.
- **Geometry** — 4px base spacing, 24–32px application padding, 1px
  borders, 5–6px control radii, 10–12px dialog radii, 1.5–1.75px icon
  strokes.
- **Header** — `Downloads │ ↓ 11.2 MB/s` on the left; search, the
  overflow menu and `Add link` on the right. The aggregate rate is the
  sum of every currently transferring download.
- **Navigation** — a horizontal typographic filter line
  (`All 6  Active 2  Queued 1 …`). The selected filter is bright and
  medium-weight with a 2px white underline; inactive filters are muted.
  Empty categories hide themselves, except All and whichever filter is
  selected. Sort sits at the far right. The line is sticky, so filtering
  stays reachable while the queue scrolls.
- **The row** — every file is one continuous 80px row on a single shared
  five-track template, used by every collapsed row, expanded header and
  completed item alike:

  ```
  identity          bar              pct      status   actions
  minmax(0,1.4fr)   minmax(96px,1fr) 4.5rem   9rem     3.75rem + 1.75rem
  ```

  **No track is `auto` or `max-content`.** A track sized to its content
  moves the moment a row's text changes width — a long error, a
  three-digit percentage, a wider action label — which is exactly how rows
  end up misaligned with each other. The bar and the percentage occupy
  separate tracks rather than one flexible cell, so the bar always ends on
  the same line whatever the percentage reads, and both action slots have
  fixed widths so a row reading "Show in folder" and a row reading "Retry"
  put their buttons at the same x.

  Three things are deliberately _not_ grid children: the reorder grip is
  absolutely positioned in the row's leading padding, the hairline separator
  is a pseudo-element on the bar cell (so it sits outside the fill and never
  crosses it), and the row's own surfaces are spans behind the content. One
  `--row-gap` variable drives both the column gap and the separator offset.
  The scrolling list sets `scrollbar-gutter: stable`, so rows do not shift
  sideways when the list becomes scrollable.

  Filenames truncate in the middle so the extension always survives, with
  the full name on hover. Primary actions are permanently visible, and using
  one never expands or collapses the row. Track _count_ and _order_ are
  identical at every width — the container queries step the track sizes, not
  the structure — so column alignment holds from 720px to 2560px.

- **Failure state** — a failed row shows an outlined alert mark and "Failed"
  in muted red in the status column, with the plain-language cause and any
  confirmed saved bytes on the filename's secondary line ("Connection lost ·
  70.4 MB saved"). Saved bytes are only claimed when the engine has actually
  written them. Retry takes the same slot Pause would, with an accessible
  name and tooltip; once a retry is under way the word becomes "Retrying…"
  and the button is held disabled so a second press cannot stack an attempt.
  The error is preserved until the transfer is whole, progress is never
  reset, and nothing shifts when the label changes — the alert icon occupies
  a slot that always exists.
- **`SegmentedProgress`** — the signature indicator. It is sized _by_ its
  container, never the reverse: it measures the width it is given, derives
  how many whole segments fit, and draws an SVG at exactly that size with no
  intrinsic width of its own. Below twelve segments it compresses the pitch
  rather than collapsing into an illegible block. The leading segment fills
  partially so the reading is exact. Completed `#E6E6E6`, remaining
  `#343434`, paused `#929292`, failed `#878787`. An unknown content length
  produces a slow indeterminate pulse rather than a fabricated percentage.
- **Expanded state** — selecting a row reveals additional information in
  place on an elevated `#151515` surface: `TransferSpeedGraph` on the left
  (fine strokes, a shared baseline, a line through their upper endpoints,
  a marker at the newest sample, `-60s … Now`), and four property rows on
  the right (source with copy, save-to with folder, connections, speed
  limit). Nothing already in the row is repeated.
- **`DownloadInfoDialog`** — the confirmation shown whenever the app has
  a valid download URL: file identity with inline rename, destination
  selector with a storage gauge, optional advanced settings, then Cancel /
  Download later / Start download. Unknown sizes and insufficient space
  are handled inline, never with a disruptive alert.
- **Default order** — active · failed · queued · paused · completed,
  until the user chooses a sort. A row moves only when its state changes,
  never while the user is reading it.

## Download animations

Press `M` on Downloads or open Settings → Motion to watch a simulated
128 MB transfer. The dedicated preview also opens directly with
`npm run dev -- --open /?motion`. Press Escape or M to return to Downloads.

The preview expands the actual row, pauses at 34%, loses the connection
at 55%, retries after two seconds, then finishes and moves below the
companion transfer. Pause playback, switch between 1× and 0.5×, or replay
from zero. The graph shows 15 seconds here and 60 seconds on the queue.
Preview events never enter the queue, history, network or filesystem.

## Keyboard

| Key      | Action                                                      |
| -------- | ----------------------------------------------------------- |
| `Ctrl V` | Add link from clipboard (opens the download dialog)         |
| `Ctrl F` | Search                                                      |
| `Ctrl ,` | Settings                                                    |
| `1–6`    | Filter: all · active · queued · paused · failed · completed |
| `M`      | Toggle download preview                                     |
| `A`      | Pause all / resume all                                      |
| `Space`  | Pause or resume the focused row                             |
| `Enter`  | Expand the focused row · in the dialog, start the download  |
| `Esc`    | Collapse · close dialogs                                    |
| `?`      | Shortcut list                                               |

## Tauri v2

`src-tauri/` contains a buildable v2 shell (`tauri.conf.json`, `Cargo.toml`,
`main.rs`, `lib.rs`) with `engine_dispatch` and `engine_snapshot` command
stubs mapped to the same action vocabulary the simulator already speaks.
An icon at `src-tauri/icons/icon.png` is required before `tauri build`.

## Notes and limitations

- The prototype runs entirely in memory: reloading resets the seed state
  (this is intentional for a demo; persist snapshots to change that).
- "Open file" / "Reveal in folder" / clipboard reads are stubbed where a
  browser sandbox blocks them; each is wired to the system in Tauri.
- File-type glyphs carry the extension as text in a single luminance —
  never colorful type illustrations.
