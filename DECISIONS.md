# Life OS decisions

## Delivery

The app is static HTML, CSS, native browser modules and inline SVG. GitHub Pages can serve the root of this repository. The only npm dependency runs the browser tests. Keeping the study engine and the store in place lets the new interface use every old record identifier. Library tools load on demand. The guide includes KaTeX output as native MathML, so opening a formula needs no network request.

The service worker stores a versioned list of shell assets, including local fonts and the guide. Bump the version in sw.js when changing a cached file. The worker handles requests under its own scope. There is no remote database or analytics service. A linked vision image still contacts the host the user chose. Upload a file to include its image data offline.

## Private data

The database stays at IndexedDB database `life-os`, store `state`, on the same origin. The first upgrade reads only original tracker entries from localStorage, snapshots the existing database and tracker values as JSON, then adds workspace schema 2 in the same transaction. Transaction failure rolls it back. The pre-redesign copy can be downloaded in Settings. Legacy entries remain in place. Records with unexpected fields and earlier backup records are retained. New fields hold personal tasks and reading status for individual guide links.

A full export contains workspace, tracker and media. It can include a private plan. Stored restore points stay on the source device. Settings validates an incoming file and keeps a local copy before replacing the active workspace. Restore replaces the current workspace instead of merging records from multiple devices. The weekly reminder uses the date of the last export or the date the workspace was created.

The local development origin can load a neighbouring plan.json when there is no stored plan. Published sites only read a user-selected file or stored plan. Keep plans, personal exports, test images and recordings out of Git.

## Interaction

The five destinations and visual tokens are described in [DESIGN.md](DESIGN.md). Habits use the same values in the daily view and history. Rest days excuse optional work. The first quick problem log can set the challenge start, and Routine allows an explicit date. Original targets take precedence over defaults. The 25-hour total runs Monday through Sunday. It combines checked study estimates and manual entries. A scheduled routine on its own contributes zero minutes.

## Focus and history

The upgrade keeps schema 2. A snapshot named before-focus preserves the current workspace, media, plan and legacy progress before the first update to an installed workspace. Local exports stay private. Settings can override the optional greeting name in personal/profile.json on loopback. Public sites use the name entered by the user.

The active list excludes parked work, declined applications and unconfirmed application decisions that only ask for a cutoff check and have no application window. Existing checks keep their IDs. A tired day pauses a missed streak and hides optional entries. The ring counts each visible habit target and required task once.

The garden uses one bloom per daily habit target. Weeks begin on Monday. Garden scenes, badges and XP are calculated from saved records so a restored backup can reconstruct them without another store. Editing historical entries can change the totals. A day-complete flag stops repeat celebrations.

The landscape animates SVG layers. A visibility observer loads the local Three.js module only for the garden, with the render loop capped at 60 Hz. The app falls back to SVG on connection or hardware limits, missing WebGL, reduced motion or opt-out. Leaving Habits releases the canvas and GPU resources. The service worker caches the optional modules after a successful visit.
