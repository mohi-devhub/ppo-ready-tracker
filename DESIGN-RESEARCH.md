# Finding the right first glance

A morning check-in starts with one question. What am I doing now? A second visit is often just a glass of water. I want both answers within a thumb's reach, with the rest available on demand.

## Visual field notes

I looked at the product pages and recent gallery selections in Chrome. These are visual observations and my own design targets, not measurements of the products' source code.

| Reference | Observation | Decision to test |
| --- | --- | --- |
| [Things 3](https://culturedcode.com/things/) | Weighty blue check against cool paper, a generous gap before the one-line proposition. The check has a physical edge. | A broad hit area and a coloured check that stays visible. |
| [Linear](https://linear.app/) | Bright headings sit well above quiet dense rows. Small differences in value separate the dark layers. | Keep 24–32 px between groups, 8–12 within. |
| [Raycast](https://www.raycast.com/) | High-contrast, close-set type. Shortcut and command share one baseline. | Instant keyboard palette with a visible shortcut. |
| [Arc](https://arc.net/) | A small loose mark surrounded by plenty of space on the current farewell page. | Put one recognisable silhouette in the header. |
| [Apple Fitness](https://www.apple.com/watch/close-your-rings/) | An unfinished ring has a clear end. Closure itself is the reward. | Keep a tinted track behind every completed arc. |
| [Apple Health](https://www.apple.com/health/) | Colour connects a symbol to a metric. Big digits sit alongside visually subordinate units. | Tabular digits, short units, persistent colour meanings. |
| [Streaks](https://streaks.app/) | A bold glyph doubles as a target, with the past behind a tap. | Do the common action on the object. Expand history separately. |
| [Gentler Streak](https://gentlerstories.com/gentlerstreak) | A landscape and a green activity band give rest a positive shape. | Preserve an inviting landscape and neutral progress on a tired day. |
| [Opal](https://opalapp.com/) | Bright centred type and one luminous object focus the eye. | Try one dial on a quiet night ground. |
| [Duolingo](https://blog.duolingo.com/hub/design/) | Simple forms, chunky bases and small expressive details. Feedback lives beside the action. | Let each socket pop once and settle, then stay filled. |
| [Not Boring](https://notbor.ing/) | Games inform the materials and response of ordinary objects. | Put the moving surface inside the glass. Press the object itself. |
| [Amie](https://amie.so/) | Current page leads with meeting notes, a dense left-aligned headline and blue primary action. | Put the current block in the biggest type. |
| [Notion Calendar](https://www.notion.com/product/calendar) | A spare schedule with compact labels and thin coloured accents separating activities. | Defer the full timeline until the time is tapped. |
| [Route 66 Centennial](https://www.awwwards.com/sites/route-66-centennial) and [Orchestrated](https://www.awwwards.com/sites/orchestrated) in [Sites of the Day](https://www.awwwards.com/websites/sites_of_the_day/) | The first builds depth with landscape silhouettes. The second puts a hot light source against near black. | Draw the same location in two different lighting conditions. Keep the copy on quiet sky. |
| [Godly recent picks](https://godly.website/) | A strip of bright app icons next to a blue surf illustration and high-contrast type. The gallery curates work without a ranked winner label. | One visual anchor, small high-chroma objects, stable gutters. |

## Studies

| Name | Structure | Type, colour and motion |
| --- | --- | --- |
| Alpine | Landscape across the day, habits left, task rail right. Stacks on the phone. | Bold grotesk on white, blue-green lake, apricot sky, bright orange marks. Glass rises and settles. |
| Tempo | Clock dial beside a board of activities, with a dark full-bleed stage. | High contrast digits with electric blue and citrus. Socket pulses. |
| Folio | A dated notebook with one vertical sequence and checks in the margin. | Reading serif, navy ink, raspberry stamp. A short twist on completion. |

The risk with the landscape is decorative space above the fold. The risks with the dial and notebook are ambiguous progress and weak at-a-glance grouping. Test each with exactly the same goals, both at zero and mid-session. All example data is fictional and lives in memory.

## Playwright comparison

Open [the comparison](prototypes/) and select a design. Clear toggles the empty morning. I captured both states at 390 and 1440 CSS pixels for each direction. The scale is 1 to 5, with 5 the strongest. These are design judgments from the renders and tap tests.

| Design | Hierarchy in two seconds | Colour restraint | Spacing | Label fit | Zero state | Motion | Product feel | Total /35 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Alpine | 5 | 4 | 5 | 5 | 5 | 4 | 5 | 33 |
| Tempo | 3 | 4 | 4 | 5 | 3 | 4 | 4 | 27 |
| Folio | 4 | 5 | 3 | 5 | 2 | 3 | 3 | 25 |

Alpine wins. In both widths the eye lands on the current block and has a clear route to water. The little boat and lit cabin give the first visit a sense of place even at zero. Tempo gives the minutes more importance than the activity. Folio’s ledger reads well on desktop but pushes the first drink down the phone screen. I kept the ledger for tasks and shrank Tempo’s timer to a quiet time label.

| Before | After | Why |
| --- | --- | --- |
| A static glass lifts as a whole | The water rises inside a stationary rim | The change reads as volume. |
| The first phone row has two outline checks | Each habit has a coloured object and a separate done mark | The empty state still gives useful cues. |
| All controls respond with the same bounce | Commands appear immediately, sockets settle on impact | Repeated navigation should stay fast. |
