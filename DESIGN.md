# Alpine

The lake is a clock. Its upper bank carries the current block, with the next start directly underneath. The cabin, paddler and treeline are drawn with inline SVG. Use one scene per day, quiet surfaces below it and coloured objects for things the user can touch. The desktop top bar and phone dock share five destinations. The list of tools is a sheet.

## Foundations

| Token | Light | Dark |
| --- | --- | --- |
| canvas | #f6f7f9 | #10131c |
| surface | #ffffff | #1a1e2b |
| ink | #192234 | #f3f5fc |
| muted | #5b6679 | #adb7ce |
| action | #b44010 | #ffab75 |
| signal | #ff713c | #ff8956 |
| success | #147259 | #79dbb8 |

The sky changes from apricot to midnight violet. The snow, glints, pines and cabin also change exposure. The illustration palette lives in alpine.css. Workspace tokens live in theme.css. Habit hues use light and dark foreground pairs in desk-model.mjs. Keep colour out of the card floor. Use text and shape to signal completion too.

## Measure

Space Grotesk Bold carries block titles and headings. Inter carries controls and copy with tabular numbers. Use four steps per screen, 13 px for captions, 16 for text and inputs, 21 for section headings, 32–48 for the main heading. Grow long titles vertically. Give single-line controls intrinsic room. Keep text columns under 75 characters.

Use the 4 px half step and the 8 px base. Start at 16 px phone gutters and 24 px between sections. Align both rails to the landscape. A small control has a 12 px radius, a card 20 px and a scene 24 px. A hairline with 2 px contact and 12 px ambient shadow anchors a surface. The drawer uses a larger diffuse shadow.

## Interaction

Use a 150 ms press, 220 ms sheet and 280 ms settle. The slightly underdamped response approximates a spring with mass 1, stiffness 420 and damping 30. The water and plant have up to 560 ms. Day completion is a single brief shower. Animate transforms and opacity, let the final state receive input immediately, keep keyboard commands instantaneous and disable movement for reduced motion. Text is always the source of truth for numbers. A long press has an accessible undo alternative.

## Daily focus

Keep the first phone viewport for the lake, three suggestions and one progress ring. The clock runs from dawn at 05:00 to daylight at 10:00, sunset at 17:00 and stars at 19:00, using local time. A short greeting, one current block and a single upcoming start take priority. The board or daily focus sits by the shore. Tap the ring for weekly details.

On desktop, stack Water and Commit45 between Up next and the ring. Each small habit has a single home. It moves from the strip into Up next when its turn approaches and lands in Done today with its own colour and a check. Task titles take two lines at most. A title opens the full text. The daily target stays fixed while work, commute and sleep blocks hide study rows.

Use 3D Fluent objects for habits and regular Phosphor silhouettes for controls. A lit gem records a solve. Only the orange button logs one. Small finished objects gather below the remaining habits. Keep XP inside Habits and the ring detail. The garden uses a shared palette of foliage, pond and warm fruit. Each completion adds one flower.

Use the same tab highlight across pages, with a 220 ms shared transition. UI sounds and phone tilt require a choice in Settings. Reduced motion retains the time palette, static glass levels, earned gems, plant growth, garden and celebration text.
