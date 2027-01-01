import { recap } from "./garden.mjs";
import { today, shift, span, monday, dateLabel, dailyValue, streak, habitScore, TARGET_MINUTES, minutesLabel, CATEGORIES, weeklyHours,
  linksIn, search, tags, validDate, uid } from "./model.mjs";
import { el, button, nav, external, url, p, sub, icon, iconButton, iconLink, heading, panel, empty, actions, badge, row, field, input, area, select, searchField, requireText, checked } from "./ui.mjs";
import { readingForm, timeForm } from "./daily.mjs";
import { habitArt, tint } from "./toys.mjs";
import { completedStudy } from "./app.js";

const desc = (items) => [...items].reverse().sort((a, b) => (b.date || "").localeCompare(a.date || ""));
const byId = (items, id) => items.find((item) => item.id === id);
const badgeList = (values) => values.map((value) => badge(value));
const action = (title, click) => button(title, click, { cls: "primary", glyph: "plus" });
function replace(items, entry, fields) {
  if (entry) Object.assign(entry, fields);
  else items.push({ id: uid(), ...fields });
}
function bookForm(ctx, book) {
  ctx.edit(book ? "Edit book" : "Add book", [
    field("Title", input("title", book?.title, { required: true })),
    field("Status", select("status", ["Reading", "Up next", "Finished", "Paused"], book?.status || "Reading")),
  ], (values) => replace(ctx.w.books, book, { ...values, title: requireText(values.title) }), { feedback: book ? { id: "book-" + book.id } : "book" });
}
function pageForm(ctx, book, log) {
  ctx.edit(log ? "Edit pages read" : "Log pages", [
    field("Book", select("book", ctx.w.books.map(({ id, title }) => [id, title]), book.id)),
    field("Pages read", input("pages", log?.pages ?? "", { type: "number", min: 1, max: 10000, required: true })),
    field("Date", input("date", log?.date || ctx.date, { type: "date", required: true })),
  ], (values) => replace(ctx.w.pages, log, { ...values, pages: Number(values.pages) }), { feedback: "book" });
}
export function bookPages(ctx) {
  const active = ctx.w.books.find(({ status }) => status === "Reading") || ctx.w.books[0];
  if (active) pageForm(ctx, active);
  else bookForm(ctx);
}
export function readingPage(ctx) {
  const week = monday(ctx.date);
  const count = ctx.w.reading.filter(({ date }) => date >= week && date <= ctx.date).length;
  const list = el("div", { class: "paper-list" });
  const show = (query) => {
    const words = query.toLowerCase().trim().split(/\s+/);
    const entries = desc(ctx.w.reading).filter((item) => words.every((word) =>
      [item.title, item.link, item.takeaway, ...item.tags].join(" ").toLowerCase().includes(word)));
    list.replaceChildren(...(entries.length ? entries.map((item) => el("article", { class: "paper-slip" },
      row(item.title, item.date, iconButton("Edit " + item.title, "edit", () => readingForm(ctx, item))),
      item.takeaway && p(item.takeaway, "paper-takeaway"), actions(badgeList(item.tags), external("Open", item.link, "inline-link"))))
      : [empty(ctx.w.reading.length ? "No reading entries match." : "Add a paper or blog and keep one thing you learned.",
        null, "books")]));
  };
  const selected = byId(ctx.w.reading, ctx.part);
  show(selected?.title || "");
  const books = ctx.w.books.map((book) => {
    const total = ctx.w.pages.filter(({ book: id }) => id === book.id).reduce((sum, page) => sum + page.pages, 0);
    return el("article", { class: "book-object", attrs: { "data-toy": "book-" + book.id } },
      button([icon("book"), el("strong", {}, book.title), el("span", {}, total + " pages read")], () => pageForm(ctx, book), {
        cls: "book-cover", attrs: { "aria-label": "Log pages for " + book.title },
      }),
      el("div", { class: "book-meta" }, badge(book.status, book.status === "Reading"),
        iconButton("Edit " + book.title, "edit", () => bookForm(ctx, book))));
  });
  return el("div", { class: "reading-room" }, heading("Reading log", count + (count === 1 ? " paper or blog this week" : " papers and blogs this week"),
    action("Log reading", () => readingForm(ctx))),
    el("div", { class: "reading-layout" },
      panel("Papers and blogs", [searchField("Search reading", selected?.title || "", show), list], null, "paper-panel"),
      el("div", { class: "stack" },
        panel("Bookshelf", books.length ? el("div", { class: "bookshelf" }, books)
          : empty("Add a book to start logging pages.", button("Add book", () => bookForm(ctx), { glyph: "plus" }), "books"),
        books.length > 0 && iconButton("Add book", "plus", () => bookForm(ctx)), "shelf-panel"),
        ctx.w.pages.length > 0 && panel("Page log", desc(ctx.w.pages).map((entry) => {
          const book = byId(ctx.w.books, entry.book);
          return row(book?.title || "Book", entry.date + " · " + entry.pages + " pages",
            book && iconButton("Edit pages", "edit", () => pageForm(ctx, book, entry)));
        })))));
}
function problemForm(ctx, problem) {
  ctx.edit(problem ? "Edit problem" : "Log DSA problem", [
    field("Problem name", input("name", problem?.name, { required: true })),
    field("Link", input("link", problem?.link, { type: "url" })),
    el("div", { class: "form-grid" },
      field("Topic", input("topic", problem?.topic, { placeholder: "e.g. Binary search" })),
      field("Difficulty", select("difficulty", ["Unspecified", "Easy", "Medium", "Hard"], problem?.difficulty))),
    field("Date", input("date", problem?.date || ctx.date, { type: "date", required: true })),
    field("Short note", area("note", problem?.note, { maxLength: 500 })),
    el("label", { class: "check-label" }, input("solved", "", { type: "checkbox", checked: problem?.solved ?? true }), "Solved"),
    el("label", { class: "check-label" }, input("revisit", "", { type: "checkbox", checked: problem?.revisit ?? false }), "Flag for revisit"),
  ], (values) => {
    ctx.checkUrl(values.link);
    replace(ctx.w.dsa, problem, { ...values, name: requireText(values.name, "Enter the problem name."),
      solved: Object.hasOwn(values, "solved"), revisit: Object.hasOwn(values, "revisit") });
  });
}
export function dsaPage(ctx) {
  const items = desc(ctx.w.dsa);
  const revisit = ctx.part === "revisit";
  const selected = byId(items, ctx.part);
  const topics = [...new Set(items.map((item) => item.topic).filter(Boolean))].sort();
  const activeTopic = topics.find((topic) => ctx.part === "topic-" + encodeURIComponent(topic));
  const list = selected ? [selected] : revisit ? items.filter((item) => item.revisit)
    : activeTopic ? items.filter(({ topic }) => topic === activeTopic) : items;
  const counts = {};
  for (const item of items) if (item.solved) {
    const topic = item.topic || "Uncategorised";
    counts[topic] = (counts[topic] || 0) + 1;
  }
  return el("div", {}, heading("DSA log", dailyValue(ctx.w, "dsa", ctx.date) + " solved today", items.length > 0 && action("Log problem", () => problemForm(ctx))),
    el("div", { class: "tabs" }, ["all", "revisit"].map((tab) => button(tab === "all" ? "All problems" : "Revisit (" + items.filter((item) => item.revisit).length + ")",
      () => { location.hash = "dsa/" + tab; }, { attrs: { "aria-pressed": revisit === (tab === "revisit") } }))),
    topics.length > 0 && el("div", { class: "topic-chips", attrs: { "aria-label": "Filter by topic" } },
      topics.map((topic) => button(topic, () => { location.hash = "dsa/topic-" + encodeURIComponent(topic); },
        { attrs: { "aria-pressed": activeTopic === topic } }))),
    el("div", { class: "split" },
      panel(revisit ? "Revisit" : "Problems", list.length ? list.map((item) => row(
        item.name, [item.date, item.topic, item.difficulty !== "Unspecified" && item.difficulty, item.solved ? "Solved" : "Open", item.note].filter(Boolean).join(" · "),
        actions(external("Open", item.link, "inline-link"), button(item.revisit ? "Flagged" : "Revisit", () => ctx.mutate(() => { item.revisit = !item.revisit; }),
          { attrs: { "aria-pressed": item.revisit, "aria-label": "Revisit " + item.name } }), iconButton("Edit " + item.name, "edit", () => problemForm(ctx, item)))))
        : empty(revisit ? "Problems you flag will appear here." : "Your first problem starts the path.",
          !revisit && button("Log a problem", () => problemForm(ctx)), "tiles"), null, revisit ? "revisit-pile" : "problem-stack"),
      panel("Solved by topic", Object.keys(counts).length ? Object.entries(counts).sort(([a], [b]) => a.localeCompare(b))
        .map(([topic, total]) => row(topic, "", badge(total, true))) : empty("Topic counts appear after you log solved problems."))));
}
const periods = ["Yearly", "Quarterly", "Monthly"];
function multi(title, items, selected, label) {
  return el("fieldset", { class: "link-choices" }, el("legend", {}, title), items.length ? items.map((item) =>
    el("label", { class: "check-label" }, input("linked-" + item.id, "", { type: "checkbox", checked: selected.includes(item.id) }), label(item))) : sub("No entries to link."));
}
function goalForm(ctx, goal) {
  ctx.edit(goal ? "Edit goal" : "Add goal", [
    field("Goal", input("title", goal?.title, { required: true })),
    el("div", { class: "form-grid" }, field("Horizon", select("period", periods, goal?.period || "Yearly")),
      field("Target date", input("target", goal?.target, { type: "date" }))),
    field("Progress (%)", input("progress", goal?.progress ?? 0, { type: "number", min: 0, max: 100, required: true })),
    multi("Projects", ctx.w.projects, goal?.projects || [], (item) => item.name),
    multi("Habits", ctx.w.habits.filter((item) => !item.archived || goal?.habits.includes(item.id)), goal?.habits || [], (item) => item.name),
  ], (values) => replace(ctx.w.goals, goal, {
    title: requireText(values.title), period: values.period, target: values.target, progress: Number(values.progress),
    projects: ctx.w.projects.filter(({ id }) => Object.hasOwn(values, "linked-" + id)).map(({ id }) => id),
    habits: ctx.w.habits.filter(({ id }) => Object.hasOwn(values, "linked-" + id)).map(({ id }) => id),
  }));
}
function progressBar(value, label) {
  const bar = el("b");
  bar.style.width = Math.max(0, Math.min(100, value)) + "%";
  return el("div", { class: "progress-track", attrs: { role: "img", "aria-label": label } }, bar);
}
export function goalsPage(ctx) {
  if (!ctx.w.goals.length) {
    return el("div", {}, heading("Goals"),
      panel(null, [el("div", { class: "goal-path" }, ["Yearly goal","Quarterly goal","Monthly milestone"].map((title,i) =>
        el("div", {}, icon(["mount","goals","study"][i]), el("h2", {}, title),
          sub(["Choose a direction.", "Define one result.", "Pick the next step."][i])))),
        action("Add goal", () => goalForm(ctx))], null, "goal-start"));
  }
  return el("div", {}, heading("Goals", "", action("Add goal", () => goalForm(ctx))),
    el("div", { class: "stack" }, periods.map((period) => {
      const goals = ctx.w.goals.filter((item) => item.period === period);
      return panel(period === "Monthly" ? "Monthly milestones" : period + " goals", goals.length
        ? goals.map((item) => el("div", { class: "goal-record stack" }, row(item.title, item.target ? "By " + item.target : "",
          actions(badge(item.progress + "%", true), button("Edit", () => goalForm(ctx, item)))),
          progressBar(item.progress, item.progress + " percent complete"),
          actions(item.projects.map((id) => byId(ctx.w.projects, id)).filter(Boolean).map((x) => nav(x.name, "projects/" + x.id, "section-link")),
            item.habits.map((id) => byId(ctx.w.habits, id)).filter(Boolean).map((x) => nav(x.name, "habits", "section-link")))))
        : empty("No " + period.toLowerCase() + " goals yet.", null, "plant"), null, "goal-level goal-" + period.toLowerCase());
    })));
}
function projectForm(ctx, project) {
  ctx.edit(project ? "Edit project" : "Add project", [
    field("Name", input("name", project?.name, { required: true })),
    field("Status", select("status", ["Active", "Planned", "Paused", "Shipped", "Archived"], project?.status || "Active")),
    field("Next action", input("next", project?.next)),
    field("Links, one per line", area("links", project?.links.join("\n"))),
  ], (values) => {
    const links = values.links.split("\n").map((value) => value.trim()).filter(Boolean);
    links.forEach(ctx.checkUrl);
    replace(ctx.w.projects, project, { name: requireText(values.name), status: values.status, next: values.next, links, log: project?.log || [] });
  });
}
export function projectsPage(ctx) {
  if (!ctx.w.projects.length) return el("div",{},heading("Projects"),empty("What would you like to work on?", action("Add project",()=>projectForm(ctx)), "projects"));
  const projects = ctx.part ? ctx.w.projects.filter(({ id }) => id === ctx.part) : ctx.w.projects;
  return el("div", {}, heading("Projects", "", action("Add project", () => projectForm(ctx))),
    ctx.part && nav("All projects", "projects", "section-link"),
    el("div", { class: "split project-bank" }, projects.map((item) => panel(item.name, el("div", { class: "stack" },
      el("p", {}, badge(item.status, item.status === "Active")), item.next ? p(item.next) : sub("Set the next action in Edit."),
      item.links.length > 0 && el("div", { class: "stack" }, item.links.map((link) => external(link, link, "inline-link"))),
      item.log.length > 0 && el("div", {}, desc(item.log).map((log) => row(log.text, log.date))),
      actions(button("Add update", () => ctx.edit("Project update", [field("Update", area("text", "", { required: true }))], (values) => {
        item.log.push({ date: ctx.date, text: requireText(values.text, "Enter an update.") });
      }), { glyph: "plus" }))),
    button("Edit", () => projectForm(ctx, item))))));
}
async function compressImage(file) {
  if (!/^image\/(jpeg|png|webp|heic|heif|gif|avif)$/.test(file.type) || file.size > 24 * 1024 * 1024) throw new Error("Choose an image under 24 MB.");
  const objectURL = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectURL;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error("The image is empty.");
    const scale = Math.min(1, 1440 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = el("canvas", { width: Math.round(image.naturalWidth * scale), height: Math.round(image.naturalHeight * scale) });
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", .85);
  } catch {
    throw new Error("This image could not be opened. Try a JPEG, PNG or WebP.");
  } finally { URL.revokeObjectURL(objectURL); }
}
function visionForm(ctx, item) {
  ctx.edit(item ? "Edit vision entry" : "Add vision entry", [
    field("Theme", input("theme", item?.theme || "", { placeholder: "e.g. Health or Work" })),
    field("Quote or image description", area("text", item?.text, { maxLength: 600 })),
    field("Image URL (optional)", input("url", item?.url, { type: "url" })),
    field("Upload an image", input("image", "", { type: "file", accept: "image/*" })),
    item?.media && el("label", { class: "check-label" }, input("remove", "", { type: "checkbox" }), "Remove uploaded image"),
  ], async (values) => {
    ctx.checkUrl(values.url);
    const file = values.image;
    const upload = file?.size > 0 && await compressImage(file);
    const id = item?.id || uid();
    const media = upload ? id : values.url || Object.hasOwn(values, "remove") ? null : item?.media || null;
    if (!values.text && !values.url && !media) throw new Error("Add a quote or an image.");
    const fields = { id, theme: values.theme || "General", text: values.text, url: upload ? "" : values.url, media };
    if (upload) ctx.media[id] = upload;
    else if (!media) delete ctx.media[id];
    if (item) Object.assign(item, fields);
    else ctx.w.vision.push(fields);
    ctx.persistMedia();
  });
}
export function visionPage(ctx) {
  const themes = [...new Set(ctx.w.vision.map((item) => item.theme))];
  return el("div", {}, heading("Vision board", "", themes.length > 0 && action("Add to board", () => visionForm(ctx))),
    themes.length ? el("div", { class: "stack" }, themes.map((theme) => panel(theme, el("div", { class: "vision-columns" },
      ctx.w.vision.filter((item) => item.theme === theme).map((item) => {
        const src = ctx.media[item.media] || (ctx.w.settings.remoteImages === true && url(item.url));
        return el("article", { class: "vision-tile" }, src && el("img", { src, alt: item.text || theme, loading: "lazy", referrerPolicy: "no-referrer" }),
          !src && item.url && external("Open image", item.url, "inline-link"),
          item.text && el("blockquote", {}, item.text),
          el("div", { class: "tile-actions" }, button("Edit", () => visionForm(ctx, item)),
            button("Remove", () => ctx.confirm("Remove this vision entry?", "", () => {
              ctx.w.vision = ctx.w.vision.filter(({ id }) => id !== item.id);
              delete ctx.media[item.media];
              ctx.persistMedia();
            }))));
      }))))) : panel(null, empty("Collect an image or a quote that feels worth keeping.", button("Add to board", () => visionForm(ctx), { glyph: "plus" }), "vision"), null, "vision-empty"));
}
export function noteForm(ctx, note, initial) {
  ctx.edit(note ? "Edit note" : "New note", [
    field("Title", input("title", note?.title || "")),
    field("Note", area("body", note?.body || initial || "", { required: true, placeholder: "Use [[Note title]] to link another note." })),
    field("Tags, comma-separated", input("tags", note?.tags.join(", "))),
  ], (values) => {
    const body = requireText(values.body, "Write a note first.");
    replace(ctx.w.notes, note, { title: values.title || body.split("\n")[0].slice(0, 110),
      body, tags: tags(values.tags), date: note?.date || ctx.date });
  });
}
export function captureForm(ctx) {
  ctx.edit("Quick capture", [field("Note", area("body", "", { required: true, placeholder: "What’s on your mind?" }))], (values) => {
    const body = requireText(values.body, "Write a note first.");
    ctx.w.notes.push({ id: uid(), title: body.split("\n")[0].slice(0, 110), body, date: ctx.date, tags: [] });
  }, { submit: "Capture" });
}
export function showSearch(ctx, command = true) {
  const list = el("div", { class: "search-results command-list", attrs: { id: "command-results" } });
  let cursor = 0;
  let entries = [];
  const mark = () => {
    const items = [...list.querySelectorAll("button, a")];
    items.forEach((item, i) => item.toggleAttribute("data-current", i === cursor));
    items[cursor]?.scrollIntoView({ block: "nearest" });
  };
  let guide = [];
  const update = (query) => {
    const text = query.trim().toLowerCase();
    const actions = command ? [
      { name: "Quick capture", icon: "plus", open: () => captureForm(ctx) },
      { name: "Log study time", icon: "routine", open: () => timeForm(ctx) },
      { name: "Log a paper or blog", icon: "reading", open: () => readingForm(ctx) },
      ...ctx.commands.map(([route, name]) => ({ name, route, icon: route })),
    ].filter((item) => item.name.toLowerCase().includes(text)) : [];
    const records = text ? search(ctx.w, text, [...ctx.studyRecords(), ...guide]).slice(0, 60).map((item) => ({
      name: item.name, route: item.route + "/" + item.id, icon: item.route, detail: item.label,
    })) : [];
    entries = [...actions, ...records];
    cursor = 0;
    list.replaceChildren(...(entries.length ? entries.map((item) => item.open
      ? button([icon(item.icon), el("span", {}, item.name)], item.open, { cls: "command-row" })
      : nav([icon(item.icon), el("span", {}, item.name), item.detail && el("small", {}, item.detail)], item.route, "command-row"))
      : [sub(text ? "Nothing matches that search." : "Try a title, topic, tag or date.")]));
    mark();
  };
  const box = searchField(command ? "Search anything" : "Search your workspace", "", update);
  const field = box.querySelector("input");
  field.addEventListener("keydown", (event) => {
    if (event.key === "Escape") { event.preventDefault(); ctx.close(); return; }
    if (!entries.length) return;
    if (["ArrowDown", "ArrowUp"].includes(event.key)) {
      event.preventDefault();
      cursor = (cursor + (event.key === "ArrowDown" ? 1 : -1) + entries.length) % entries.length;
      mark();
    } else if (event.key === "Enter") {
      event.preventDefault();
      list.querySelectorAll("button, a")[cursor]?.click();
    }
  });
  list.addEventListener("click", (event) => { if (event.target.closest("a")) ctx.close(); });
  ctx.edit(command ? "Command palette" : "Search", [box, list], null, { command: true });
  update("");
  ctx.guideRecords().then(items => { guide = items; if (field.isConnected) update(field.value); });
  field.focus();
}
function noteText(ctx, body) {
  return body.split(/(\[\[[^\]\n]+\]\])/g).map((part) => {
    if (!part.startsWith("[[")) return part;
    const title = part.slice(2, -2).trim();
    const note = ctx.w.notes.find((item) => item.title.toLowerCase() === title.toLowerCase());
    return note ? nav(title, "notes/" + note.id) : el("span", { title: "Note not found" }, part);
  });
}
export function notesPage(ctx) {
  const selected = byId(ctx.w.notes, ctx.part);
  if (validDate(ctx.part) && ctx.w.days[ctx.part]) {
    const entry = ctx.w.days[ctx.part];
    return el("div", {}, heading(dateLabel(ctx.part), "", nav("All notes", "notes", "button")),
      panel("Journal", [p(entry.journal || "No entry on this day."), external("ML problem", entry.mlLink, "inline-link")]));
  }
  if (selected) {
    const backlinks = ctx.w.notes.filter((note) => note !== selected && linksIn(note.body).some((title) => title.toLowerCase() === selected.title.toLowerCase()));
    return el("div", {}, nav("All notes", "notes", "section-link"),
      heading(selected.title, selected.date, button("Edit note", () => noteForm(ctx, selected))),
      panel(null, [p(noteText(ctx, selected.body), "note-preview"), actions(badgeList(selected.tags))], null, "note-detail"),
      el("div", { class: "stack after-panel" }, panel("Backlinks", backlinks.length ? backlinks.map((item) => row(item.title, item.date, nav("Open", "notes/" + item.id, "section-link")))
        : empty("Links from other notes will appear here."))));
  }
  return el("div", {}, heading("Notes", "", ctx.w.notes.length > 0 && action("New note", () => noteForm(ctx))),
    panel("All notes", [actions(button("Search workspace", () => showSearch(ctx, false), { glyph: "search" })),
      ctx.w.notes.length ? desc(ctx.w.notes).map((item) => row(item.title, [item.date, ...item.tags].join(" · "), nav("Open", "notes/" + item.id, "section-link")))
        : empty("Keep an idea, observation or question here.", button("Capture a note", () => captureForm(ctx), { glyph: "plus" }), "notes")]));
}
function metrics(ctx, date) {
  const start = monday(date);
  const end = shift(start, 6) < ctx.date ? shift(start, 6) : ctx.date;
  const dates = end < start ? [] : span(end, Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1);
  return {
    score: habitScore(ctx.w, dates),
    dsa: dates.reduce((sum, date) => sum + dailyValue(ctx.w, "dsa", date), 0),
    reading: ctx.w.reading.filter((item) => item.date >= start && item.date <= end).length,
    hours: weeklyHours(ctx.w, date, completedStudy()),
  };
}
export function reviewPage(ctx) {
  const start = validDate(ctx.part) ? monday(ctx.part) : monday(ctx.date);
  const existing = ctx.w.reviews[start];
  const totals=metrics(ctx,start);
  const { score, dsa, reading, hours } = totals;
  const showRecap=()=>ctx.mutate(()=>{ctx.recap=start;});
  const cards = [[score.percent + "%", "Habit completion"], [dsa, "DSA solved"], [reading, "Papers read"], [minutesLabel(hours.total) + " / 25h", "Study time"]];
  let current = 0;
  const prompts = [
    { title: "What went well?", fields: [field("Wins", area("wins", existing?.wins, { rows: 5 }))] },
    { title: "What got in the way?", fields: [field("What slipped", area("slipped", existing?.slipped, { rows: 5 }))] },
    { title: "What matters next week?", fields: [1, 2, 3].map((number) =>
      field("Next week’s priority " + number, input("top" + number, existing?.priorities[number - 1]))) },
  ];
  const indicator = el("p", { class: "review-counter", attrs: { role: "status" } });
  const steps = prompts.map(({ title, fields }, i) =>
    el("section", { class: "review-step", hidden: i !== 0 }, el("h2", {}, title), fields));
  const goBack = button("Back", () => { current--; activate(); });
  const goNext = button("Continue", () => { current++; activate(); }, { cls: "primary" });
  const save = button("Save weekly review", null, { type: "submit", cls: "primary" });
  function activate(focus = true) {
    indicator.textContent = "Question " + (current + 1) + " of " + prompts.length;
    steps.forEach((step, i) => { step.hidden = i !== current; });
    goBack.hidden = current === 0;
    goNext.hidden = current === steps.length - 1;
    save.hidden = !goNext.hidden;
    if (focus) steps[current].querySelector("input, textarea")?.focus({ preventScroll: true });
  }
  activate(false);
  const reviewForm = el("form", { class: "review-form", on: { submit(event) {
    event.preventDefault();
    if (current < steps.length - 1) { current++; activate(); return; }
    const values = Object.fromEntries(new FormData(event.currentTarget));
    ctx.mutate(() => {
      const priorities = [values.top1, values.top2, values.top3].map((value) => value.trim()).filter(Boolean);
      ctx.w.reviews[start] = { wins: values.wins.trim(), slipped: values.slipped.trim(), priorities };
      const id = "review-" + start;
      const body = ["Wins\n" + values.wins, "What slipped\n" + values.slipped,
        cards.map(([amount, label]) => label + " — " + amount).join("\n"), "Next week\n" + priorities.join("\n")].join("\n\n");
      const next = { id, title: "Weekly review · " + start, body, tags: ["weekly-review"], date: ctx.date };
      const note = byId(ctx.w.notes, id);
      if (note) Object.assign(note, next);
      else ctx.w.notes.push(next);
    });
    showRecap();
    ctx.say("Weekly review saved to Notes.");
  } } }, indicator, steps, el("div", { class: "review-actions" }, goBack, goNext, save));
  return el("div", {}, heading("Weekly review", "Week of " + dateLabel(start),
    actions(iconLink("Previous week", "review/" + shift(start, -7), "up"), start < monday(ctx.date) && iconLink("Next week", "review/" + shift(start, 7), "down"))),
    el("div", { class: "review-layout" },
      existing && ctx.recap===start ?
        panel(null,[recap(ctx,start,totals,completedStudy()),button("Edit review",()=>ctx.mutate(()=>{ctx.recap=null;}))],null,"review-instrument") :
        panel(null,[reviewForm,existing && button("View recap",showRecap,{glyph:"play"})],null,"review-instrument"),
      panel("Week in review", [
        el("div", { class: "review-metrics" }, cards.slice(0, 3).map(([amount, label]) => el("div", {}, el("strong", {}, amount), sub(label)))),
        el("details", { class: "timeline-more" }, el("summary", {}, "Study hours"), sub(cards[3][0])),
      ], existing && iconLink("Open saved note", "notes/review-" + start, "notes"))));
}
function bars(rows, max, unit) {
  if (!rows.length) return empty("Nothing logged yet.");
  return el("div", { class: "chart" }, rows.map(([label, value, display]) =>
    el("div", { class: "chart-row" }, el("span", {}, label), progressBar(max > 0 ? value / max * 100 : 0, label + " " + (display ?? value)),
      el("span", {}, display ?? (value + unit)))));
}
const short = (date) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(date + "T00:00:00Z"));
export function insightsPage(ctx) {
  const { w, date } = ctx;
  const selected = validDate(ctx.part) ? monday(ctx.part) : monday(date);
  const { hours } = metrics(ctx, selected);
  const weekDates = span(shift(selected, 6), 7).filter((day) => day <= date);
  const weekStarts = [3, 2, 1, 0].map((i) => shift(selected, -i * 7));
  const dsaStart = w.settings.commitStart;
  const dsaEnd = dsaStart ? shift(dsaStart, 44) : "";
  const challengeDays = !dsaStart || dsaStart > date ? [] : span(date < dsaEnd ? date : dsaEnd,
    Math.round((Date.parse(date < dsaEnd ? date : dsaEnd) - Date.parse(dsaStart)) / 86_400_000) + 1);
  const commit = challengeDays.reduce((sum, key) => sum + dailyValue(w, "dsa", key), 0);
  const dsaTarget = w.habits.find(({ id }) => id === "dsa")?.target || 3;
  const logged = desc(w.time).filter((item) => item.date >= selected && item.date <= shift(selected, 6));
  const waterTarget = w.habits.find(({ id }) => id === "water")?.target || 2000;
  const sleep = w.habits.find(({ id }) => id === "sleep");
  const readingWeeks = weekStarts.map(key =>
    [short(key), w.reading.filter(item => item.date >= key && item.date <= shift(key, 6)).length]);
  const chartPanel = (id, title, children) => tint(panel(title, children, null, "chart-panel"), w.settings, id);
  return el("div", {}, heading("Insights", "Week of " + dateLabel(selected), actions(
    nav("Previous", "insights/" + shift(selected, -7), "button"), selected < monday(date) && nav("Next", "insights/" + shift(selected, 7), "button"),
    action("Log time", () => timeForm(ctx)))),
    el("div", { class: "split" },
      panel("Study hours", el("div", { class: "stack" },
        bars([["This week", hours.total, minutesLabel(hours.total) + " / 25h"]], TARGET_MINUTES, ""),
        bars(Object.entries(hours.split).map(([key, value]) => [CATEGORIES[key], value, minutesLabel(value)]), Math.max(...Object.values(hours.split), 60), ""),
        sub("Includes checked study-plan estimates and time you log."))),
      panel("Habit completion", bars(weekDates.map((key) => [short(key), habitScore(w, [key]).percent]), 100, "%")),
      chartPanel("dsa", "Commit45", [
        bars([["Solved", commit, commit + " / " + dsaTarget * 45]], dsaTarget * 45, ""),
        dsaStart ? sub("Started " + dsaStart) : nav("Set start date", "routine", "section-link"),
      ]),
      chartPanel("water", "Water", bars(weekDates.map((key) => [short(key), dailyValue(w, "water", key)]), waterTarget, " ml")),
      chartPanel("sleep", "Sleep-time streak", [sub(sleep ? streak(w, sleep, date) + " days asleep by the target time" : "Add a sleep habit."),
        bars(weekDates.map((key) => [short(key), dailyValue(w, "sleep", key), dailyValue(w, "sleep", key) ? "Done" : "—"]), 1, "")]),
      chartPanel("paper", "Papers and blogs per week", bars(readingWeeks, Math.max(7, ...readingWeeks.map(([, count]) => count)), "")),
      chartPanel("book", "Book pages", bars(weekDates.map((key) => [short(key), dailyValue(w, "book", key)]),
        Math.max(10, ...weekDates.map((key) => dailyValue(w, "book", key))), " pages")),
      panel("Time log", logged.length ? logged.map((item) => row(item.label, item.date + " · " + minutesLabel(item.minutes),
        actions(button("Edit", () => timeForm(ctx, item)), button("Remove", () => ctx.confirm("Remove this time entry?", item.label, () => {
          ctx.w.time = ctx.w.time.filter(({ id }) => id !== item.id);
        }))))) : empty("Log time for an activity to add it to the weekly total."))));
}
