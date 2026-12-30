# gem-review-app

The shared review app behind the GEM researcher repos. A reviewer opens a page of staged edits (a plant or a pipeline per card; GOGPT also gives a plant separate cards for its proposed additions and its watch list), accepts, holds or rejects each one, calls the items that are not cell edits, and the decisions land in that repo's decision log. The page, the store adapters, the decision log and the loopback server live here once; each tracker adds its own config and page extension under `trackers/<name>/`; each researcher repo keeps only its dataset builder, its Google ledger and its workbook consumers, and imports the rest from this sibling checkout (`../gem-review-app`, or `$GEM_REVIEW_APP`).

Start with `docs/plan.md`: what lives where, the dataset contract, the tracker config, the page hook points, the store interface and the single-file page format. `docs/refresh.md` is the plan for keeping every published page current (page registry, staleness check, hooks); built and in use, the hooks carry it. `docs/audit_pipelines_2026-10-22.md` is the open UX, UI and design audit of the pipelines page: a checklist of findings with code anchors, worked top to bottom. `docs/audit_lng_2026-11-05.md` is the same kind of list for the LNG carriers page, read against the GOGPT and pipelines pages.

Consumers today: `gogpt-researcher/review_app` (phase one), `pipelines-researcher/review_app` (phase two, landed 2026-10-09) and `lng-carriers-researcher/review_app` (phase three, built 2026-10-29 on the `baird` branch).

One way of writing notes across trackers: `docs/notes_style.md` is the shared guide for the researcher notes at the bottom of the cards and for everything else an agent writes for a person. Every researcher repo points at it and keeps only its own additions.

One look across trackers: a change to how a card shows something (link check marks, new-row layout, chips) lands on every tracker page that has the same thing, GOGPT, pipelines and LNG carriers alike, not just the one it was asked for. Shared drawing goes in `review_core/web/app.js` (for example `sourcesTable`, the sources block under a new row's data points (on GOGPT one per plant or unit), and `vmark`, the link check mark) and each tracker maps its own data onto it; only tracker-specific content, like GOGPT's engine-capacity grouping, stays in one extension.

Copy batch (the button over the left list, on GOGPT and LNG terminals) is one function in the core, `copyBatch` in `review_core/web/app.js`: the button, the dialog, the sizes, the next batch and the undo. A tracker passes only what differs, such as its noun, the message text and which cards it takes. The sizes are `BATCH_SIZES`, 5 and 10 for now (Baird 2026-12-30).

Hover text (Baird 2026-12-30): one or two short, plain sentences with a capital and a period that say what the thing is and what a click does. No file, script or column names, no checklist numbers on their own, and never just the label again.

Who changes what (2026-12-23): anyone with write access may push or merge to `main` without Baird's approval, `review_core/` included (Dan O'Beirne and Rob Rozansky among them). Each tracker's `trackers/<name>/` folder still belongs to that tracker's team. A change to `review_core/` reaches every tracker page, so run the tests and `python scripts/check_consumers.py --check` before pushing it. Force pushes to `main` and deleting it stay blocked. Shared by default does not mean identical: a tracker that needs its own look overrides the core in its `web/ext.css`, which loads after `style.css` (GOGPT's checklist and close-out styles live there). Green, yellow and red mean confidence only on every page; decisions and edit tags stay off them.

Tests: `python -m pytest tests -q` here runs the core on a synthetic tracker; each researcher repo's own review tests exercise its port.

## Saved filters survive a republish

What a reviewer's browser has saved (filters, the open card, view switches, theme) stays as it is when a page is rebuilt and republished. Do not rename or clear a storage key or reset a saved choice. A key that must change reads the old one (`legacyRouteKeys`), and only a saved value that would break the page is dropped, that value alone. `tests/js/saved_filters.test.js` covers the case where the saved card no longer passes the saved filters.
