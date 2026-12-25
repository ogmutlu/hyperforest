# User guide

In Hyperforest, trees are called *hypertrees* and nodes are called *vertices*. New here? The [README](../README.md) shows
the basics.

- [Tutorial](#tutorial)
- [Create vertices](#create-vertices)
- [Thoughts and readings](#thoughts-and-readings)
- [Resize and fit](#resize-and-fit)
- [Buckets](#buckets)
- [Habits](#habits)
- [Achievements](#achievements)
- [The graph and the vertex panel](#the-graph-and-the-vertex-panel)
- [Linked hypertrees](#linked-hypertrees)
- [Snap to grid and pedantic mode](#snap-to-grid-and-pedantic-mode)
- [Focus timer](#focus-timer)
- [Focus time and session history](#focus-time-and-session-history)
- [Files, export, and import](#files-export-and-import)
- [Sessions from hiper](#sessions-from-hiper)
- [Read the code](#read-the-code)

## Tutorial

On first launch, the website and desktop app offer an interactive practice
walkthrough. Use the actual controls to create vertices, drag and
connect a vertex, save a note and focus session, count a habit repetition, and
filter session history. The guide highlights the relevant controls and advances
when you perform each action. Practice runs in memory; it does not change your
workspace, desktop files, or saved history filters. Skip or finish it to dismiss
it on this device. Use **Tutorial** at the bottom to practice again, including
before choosing a desktop directory.

## Create vertices

Create a hypertree. The right column holds Edit graph and Options at the top,
then a divider and six creation buttons below. Hover or focus a symbol to see
its name. New vertices default to children of the current selection. The parent and
hypertree-link selectors sit side by side below the name and type settings;
you can choose another parent or create an isolated vertex. The chosen parent
stays selected after creation. Thoughts and buckets are the exceptions: they start isolated
and ask only for their text or name. Choose a vanilla goal, a deadline with a live
countdown, a thought, a reading with an optional file path or website, or a habit
with a repetition target per day, week, or month.

Right-click a vertex and choose **Rename** in either graph mode. Graph labels
wrap over up to three lines. A reading vertex shows its percentage as a ring.
For other circular vertices, use **Edit graph → Notes → Time estimate (minutes)**
to set a focus target. The ring fills up to 100%. Clear the estimate to remove it.

## Thoughts and readings

Thought headings use the first few words. Longer text is previewed inside the
rounded card with three dots; single-click to select it, or double-click to open
the full editable text. Reading progress
can be saved as a percentage or as pages read out of a total; the two update
together. Reading websites open in a new browser tab; desktop attachments open
in the system viewer. Backup ZIPs retain attachment paths, not their files.

## Resize and fit

In edit mode, drag the bottom-right handle of a thought or bucket to resize it.
Sizes are saved, and thought previews wrap to fit. The **Show all** button at the
bottom left fits every visible vertex into the graph area.

## Buckets

Thought cards snap edge-to-edge when dragged close together. Create a bucket and
drop vertices inside to group them visually. Select a bucket to see its contents
in the inspector; select a listed vertex to inspect it. Drag the bucket to carry its contents,
or drag a member out to release it. Buckets expand to fit their contents, retain
membership across reloads and backups, and do not change tree connections. Standalone
thoughts and buckets are allowed in pedantic mode. Root vertices and other buckets
cannot be placed inside a bucket.

## Habits

Record and undo habit repetitions or valued entries (numeric thresholds/caps such
as pages read `≥ 30` or clock-time bounds such as wake-up time `≤ 07:30`) from
the selected vertex's counter. **History** next to it opens a monthly calendar
with completed days in green and missed valued days in amber. Weeks start on
Monday; progress uses the local calendar, and history remains saved across periods.

Habit actions form a compact horizontal row. Record, history, and history-edit
labels appear on hover or keyboard focus. **Change habit history** edits counts
by date, with recorded days paginated in groups of 14. Setting a day's count to
zero removes its repetitions; other days and their timestamps are preserved.

## Achievements

The trophy icon beside **Session history** opens the full-screen **Achievements**
Trophy Hall, featuring resetting **Today’s Early Wins**, core achievements,
open-ended milestone series (every +5 hours focused, +10 sessions, +5 Pomodoros,
and more), and hidden Easter eggs. Permanent unlocks are saved in
`workspace.yaml` (retroactively backfilled for existing workspaces with a single
summary toast) and announced with bottom-right popups and tiered synthesized chimes.

## The graph and the vertex panel

Creation turns on Edit graph and places only the new vertex; existing positions
stay unchanged. Use **Fit graph** to see vertices beyond the current view, or
**Arrange vertices** in edit mode to request a new layout. Drag active vertices in either
mode. Enable **Edit graph** to resize cards and reconnect edge handles. Drag the graph’s bottom-right corner to resize its height;
the chosen height is remembered on this device across hypertrees and restarts.
Switching hypertrees restores the last pan and zoom of that tab,
without moving any saved vertices.
Color, finish, and delete appear
as a vertical icon strip to the left of the right toolbar. The panel above the
graph keeps a fixed height for every vertex kind, with the name, Notes, and Focus
on the left and type-specific controls on the right on wider screens. Notes and
Focus sit beside the name; long names end in an ellipsis.  A document symbol marks
nonblank notes; a chain symbol marks links to another hypertree.
**Options (gear) → Selected vertex panel** switches between the compact top
panel and a narrow panel to the left of the graph. The default is left on wide
screens and above on narrow screens; an explicit choice takes precedence and is remembered on
this device for web and desktop. Choose **Automatic (screen size)** to restore
the responsive default.

Use the **Hide vertex panel** toggle to collapse the inspector; its state is
remembered on this device. Right-click a vertex (or press Shift+F10 while it is
focused) for **Session history**, Notes, Details, bucket contents, and editing actions.
If a context-menu action opens a closed panel, clicking empty graph space closes
it again. A panel that was already open stays open.

## Linked hypertrees

Use the arrow beside a parent to collapse or expand its descendants. Linked
hypertrees start collapsed. Expand a link to work on the original children.
Adding, editing, finishing or deleting a child changes it everywhere. Removing
the link itself leaves the source tree intact. Each occurrence has its own
positions and collapse settings.

When an older workspace opens, local branches under a link move into the
source hypertree with their notes and saved sessions. Same-name siblings get
numbered suffixes. A branch that cannot move safely stays local with a warning
on the link. Moving a branch releases any bucket membership across trees.

## Snap to grid and pedantic mode

Enable **Options → Snap to grid** for the current hypertree to show a dotted
grid while dragging. Vertices snap to the nearest free grid point. After a pan,
the view snaps to the grid at the current zoom without moving any vertices.
Grid settings, collapse states, linked layouts, pan and zoom are saved on this
device. Tutorial practice keeps its own temporary view.

**Options (gear) → pedantic** requires
connected graphs and connected color classes, excluding standalone thoughts and
buckets. It is off by default.

## Focus timer

Double-click a goal or select **Focus** to start its timer. **Pause** freezes the
large timer in place; **Resume** continues it. Space toggles pause/resume in the
large focus view; focused buttons keep their normal keyboard behavior.
**Minimize** (or Escape) switches
to a compact timer without changing whether it is running or paused; **Expand**
opens the large timer again. **Save & finish** retains the session. Internal goals
use the task name `General`; leaf goals use their own name. Finishing a goal
preserves its subtree, notes, and history. Deletion removes vertices but retains
session history.

## Focus time and session history

**Today**, beside the Hyperforest name, shows focus across the whole workspace
in hours and minutes. The history icon to its right opens session history. The selected goal's
total appears beneath its name. Click it for saved sessions with start and end
times. **Direct** shows work on the vertex itself. **Cumulative** also includes
descendants and linked trees. Each saved session is listed once.
On desktop, a narrow status bar holds
**Autosaved** and interface zoom. Hover or focus **Autosaved** for the directory
and last save time; click for storage controls. Editing
controls for arranging, coloring, finishing, and deleting goals appear in
**Edit graph** mode; **Finish goal** and **Delete hypertree/subtree**
follow **Vertex color**. The gear at the top of the right column opens **Options** directly.
**Workspace actions (⋯)** contains export, import, tab
ordering, and clear-data controls. The same controls serve web and desktop, with
rows wrapping at narrower widths.

Session history uses a wide, compact table with 100 sessions per page and its own
scroll area. Date and subject filters update totals, daily and session averages,
longest session, and active-day counts. Rust clips recorded focus periods to the
selected local dates, excluding pauses and unsaved focus. Daily averages include
zero-focus days. Blank dates mean the first saved session through today.
The calendar buttons open a shared picker, and history remembers its last valid
date range across reopening and app restarts.
Desktop interface zoom is remembered across restarts.

## Files, export, and import

The desktop app saves the current YAML workspace and real Markdown files in a
directory you choose. **Export** creates a ZIP using the same format:

```text
workspace.yaml     editable workspace metadata
notes/*.md         editable Markdown notes
structure.yaml     derived detailed hierarchy and time report
simple.yaml        derived names, hierarchy, and readable durations
```

**Import** accepts this ZIP format. No older formats or migrations are supported.
Desktop Export/Import use native Save/Open dialogs. The web app downloads/uploads
the same ZIP, so either app can restore the other's export. Import previews the
archive before replacing the current workspace. A running timer is paused only in
the exported copy; it does not accrue time while the backup is being transferred.
The browser stores its current in-memory snapshot in localStorage; it can exchange
workspaces with desktop through these ZIPs. JSON is used for internal transport,
not as an alternative backup format.

Read [data and reports](DATA.md) before editing files, and
[desktop storage and backups](../DESKTOP.md) for conflict handling and recovery.

## Sessions from hiper

In hiper, open **Settings** and save this app's data folder, or run
`hiper set --hyperfokus-dir "/path/to/data"`. Saving a titled session in hiper's
CLI or TUI delivers it through `hiper-inbox/*.json`. The desktop app imports it
on its next autosave (within 30 seconds while open), or when the workspace opens.
An exact tree title receives the session at that tree's root. Otherwise an exact,
unique node title receives it, with linked nodes resolved to their target tree.
Multiple links to the same tree count as one destination. Otherwise a node with that
name under the `hiper` tree receives it; the tree and node are created as needed.
The import preserves pause intervals and leaves any active desktop timer alone.
Inbox files are removed only after the updated workspace is saved, and replaying
an entry does not duplicate the session. Invalid files remain with a sync error.

## Read the code

A useful order for learning is:

1. [Architecture](ARCHITECTURE.md): dependencies and the path of one command.
2. [`crates/domain/src/model.rs`](../crates/domain/src/model.rs): Rust records/enums.
3. [`crates/domain/src/lib.rs`](../crates/domain/src/lib.rs): validated state and transitions.
4. [`transition.rs`](../crates/domain/src/transition.rs), then `validation.rs`, `graph.rs`, and `time.rs`.
5. [`crates/bridge/src/document.rs`](../crates/bridge/src/document.rs): conversion at the boundary.
6. [`src/domainClient.ts`](../src/domainClient.ts), then [`src/storage.ts`](../src/storage.ts): typed calls and persistence.
7. [`src/App.tsx`](../src/App.tsx), [`src/Graph.tsx`](../src/Graph.tsx), and the small graph/clock components.
8. [Verification](VERIFICATION.md): assumptions, proof obligations, and extraction instructions.

[Development](DEVELOPMENT.md) covers coding style, tests, builds, and deployment.
[Performance](PERFORMANCE.md) records the browser and actual desktop tests.
The GitHub Pages workflow builds and tests the shared Rust domain before publishing
the web app.
