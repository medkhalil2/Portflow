# Berth booking calendar — direction cards

Spec (shared): Assign Berth page, Port Ops user. Pick a berth and a window (start→end) for one vessel call,
inside that call's tide window, without overlapping other bookings. Sample: MSC MINA (container, LOA 366 m,
draft 15.5 m), requested ETA Wed 10 Dec 06:00 → ETD Thu 11 Dec 02:00 (20 h), tide window Tue 9 Dec 04:00 → Fri 12 Dec 20:00.
Design system is fixed by the app (Tailwind: industrial monochrome + amber accent, Fira Sans / Fira Code), so
directions differ in structure, not in palette. Amber means one thing everywhere: "your window". Booked time is neutral
grey, conflict is red. Bookings in the drafts are sample data, not from the database.

| # | Source | Borrowed mechanism (one sentence) | Own form (from the domain) | Main object | Skeleton | Boldness |
|---|---|---|---|---|---|---|
| 1 | Best designer: Massimo Vignelli (timetable grids) + airport stand-planning boards | Each resource is a lane on one shared time axis; free space is what is left between blocks | Lanes are berths, the axis is the tide window; berths the vessel can't use stay visible with the reason | All berths at once, you place the block on any lane | Dark console: ruler on top, one lane per berth, summary bar below | Dark, control-room; one amber block |
| 2 | Real reference: Google Calendar week view (not screenshotted, described from use) | A block on a day×hour grid; existing events occupy cells; you move a block over it | Columns are the days of the tide window; hours outside the window are hatched, a 20 h call visibly wraps past midnight | One berth at a time (tabs), week grid | Light: berth tabs, 4-day grid, right rail summary | Familiar on purpose: "a calendar" |
| 3 | Best designer: Hara Kenya restraint (one decision per screen) | Show only the choices that are valid, hide the grid | The free windows are the objects: "Wed 06:00 → Thu 02:00, 14 h to spare"; slide inside one | Free windows per berth | Light cards, one ribbon per berth, a slider for fine position | Quiet; least spatial skill needed |

Alternates not built: (4) vertical day-timeline with berths as swimlane columns; (5) month heat-map of berth load with a day drill-down;
(6) roulette draw skipped: the app already fixes the visual language, so a random style would only fight it.
References 2 not viewed as screenshots; I know the product but did not capture it this session.
