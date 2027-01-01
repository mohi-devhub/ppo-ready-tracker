# Life OS

A private, offline-capable workspace for daily routines, habits, study, projects and notes.

## Open locally

Run `python3 -m http.server 8973 --bind 127.0.0.1` from this folder and open [Life OS](http://127.0.0.1:8973/). Keep the address and browser profile consistent so that the browser can find its data. A local plan.json is picked up on first use. You can also choose Plan → Plan files → Load plan.

On GitHub Pages, serve the repository root over HTTPS. The app uses relative paths. Keep personal files out of the published branch. Open the app online once before using it offline.

## Navigation

**Today** shows the current and next routine blocks. Tap the scene for the timeline. Up next and the habit strip share one list. Completed habits move to Done today. Water and Commit45 have dedicated controls.

The Day ring counts active habits and up to three required tasks. Today keeps the same priorities as you complete them and combines repeat topics. Study rows pause during commutes, office hours, work from home and sleep. Tap a task title for the full instructions. The complete schedule stays in Plan.

**Water and Commit45** work directly on Today. Tap a glass to add water and hold one to undo. Use +1 solved to record a solve. Undo reverses the latest solve for today. Reset today asks for confirmation and clears today's count. Both keep the affected problems in the DSA log as open, with their notes. Tap the day label to see the full trail.

**Habits** contains the weekly garden, gallery, trophy shelf, tappable heatmaps and Manage controls. **Plan** opens the existing tracker. **Library** holds Notes, Reading log, DSA log, Vision board and the evals guide. **More** holds Routine, Projects, Goals, Insights, Weekly review and Settings.

Use Cmd+K or Ctrl+K for commands and search. Option+Shift+N or Alt+Shift+N opens quick capture.

## Back up or move

Use More → Settings → Export backup on the source device. Save the JSON privately. Use Import backup on the destination and confirm the restore. Export the destination first if it already has data you need. For the original study-only export, load the matching plan before choosing Plan files → Import study progress.

Settings offers a download of the local snapshot taken before the upgrade. A new browser, address or separate installed app may have a different store. See [DECISIONS.md](DECISIONS.md).

The public site contains the app and its defaults. Your chosen plan supplies project names and the guide label on your device. Uploaded vision images stay local. Remote images appear as links until you enable automatic loading in Settings. Opening external links or enabling remote images contacts those sites.

## Checks

Run `node --test tests/*.test.mjs` for the logic tests. For browser tests install Chrome, run `npm ci` and `npx playwright install webkit`, then `npm run test:browser`. This writes local screenshots to the ignored test-results folder using temporary browser profiles. A private plan.json enables the plan-specific views and retention check. Never publish screenshots of personal plans.

Read the [design research](DESIGN-RESEARCH.md), open the [three prototypes](prototypes/) or inspect the [design system](DESIGN.md).

## Artwork and libraries

The habit objects use [Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji), supplied as WebP by [LobeHub](https://github.com/lobehub/fluent-emoji). Copyright Microsoft Corporation and LobeHub. See the [MIT licence](assets/licenses/fluent.txt). The control and navigation outlines are [Phosphor](https://github.com/phosphor-icons/core) Regular, distributed under its [MIT licence](assets/licenses/phosphor.txt). The face-down phone, mountain mark and lake artwork belong to this app.

The garden uses a local, tree-shaken build of [Three.js](https://github.com/mrdoob/three.js) r188 under the [MIT licence](assets/licenses/three.txt). It loads on demand when you view the garden. Sounds and phone tilt start turned off. You can change both in Settings, along with the name in the greeting.
