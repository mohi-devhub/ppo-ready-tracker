"use strict";

const $ = (selector) => document.querySelector(selector);
const main = $("#main");
const overview = $("#overview");
const dialog = $("#editor");
const editor = $("#editor-form");
const dateFormat = (options) => new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" });
const shortDate = dateFormat({ day: "numeric", month: "short" });
const fullDate = dateFormat({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const weekday = dateFormat({ weekday: "short" });
const monthName = dateFormat({ month: "long", year: "numeric" });
const longDate = dateFormat({ day: "numeric", month: "short", year: "numeric" });
const devicePlanKey = "study-tracker:device-plan:v1";
const themes = ["system", "light", "dark"];
const kinds = ["SOLVE", "LEARN", "BUILD", "DSA", "PITCH", "+", "REDO", "REVIEW"];
const statuses = ["study", "office", "off"];
const appearance = matchMedia("(prefers-color-scheme: dark)");
const dayMs = 86_400_000;

let plan;
let storageKey;
let state;
let dayByDate;
let baseItems;
let sets;
let currentDay;
let model;
let statusTimer;
let saveEditor;
let returnFocus;
let weekDay;
let showAllCarry = false;

function node(tag, options = {}, ...children) {
  const element = document.createElement(tag);
  const { attrs, on, ...properties } = options;
  Object.assign(element, properties);
  for (const [name, value] of Object.entries(attrs ?? {})) {
    if (value !== null && value !== false) element.setAttribute(name, value === true ? "" : value);
  }
  for (const [name, listener] of Object.entries(on ?? {})) element.addEventListener(name, listener);
  element.append(...children.flat().filter((child) => child != null && typeof child !== "boolean"));
  return element;
}

function text(tag, value, className = "") {
  return node(tag, { textContent: value, className });
}

function button(label, action, className = "", attrs = {}) {
  return node("button", { type: "button", className, attrs, on: { click: action } }, label);
}

function link(label, href, className = "", attrs = {}) {
  return node("a", { href, className, attrs }, label);
}

function isoDate(value) {
  return value.toISOString().slice(0, 10);
}

function utcDate(key) {
  return new Date(key + "T00:00:00Z");
}

function addDays(key, number) {
  return isoDate(new Date(utcDate(key).getTime() + number * dayMs));
}

function dateLabel(format, key) {
  return format.format(utcDate(key));
}

function endLabel(date = plan.end) {
  const dt = utcDate(date);
  const parts = shortDate.formatToParts(dt);
  return `${parts.find(({ type }) => type === "month").value} ${dt.getUTCDate()}`;
}

function durationLabel(minutes) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return [hours && `${hours} h`, remainder && `${remainder} min`].filter(Boolean).join(" ");
}

function afterLabel() {
  return `After ${endLabel()}`;
}

function today() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: plan.timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const part = (name) => parts.find(({ type }) => type === name).value;
  return [part("year"), part("month"), part("day")].join("-");
}

function validDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && Number.isFinite(utcDate(value).getTime()) && isoDate(utcDate(value)) === value;
}

function inPlan(value) {
  return validDate(value) && value >= plan.start && value <= plan.end;
}

function nearestDay(key) {
  if (key < plan.start) return plan.start;
  return key > plan.end ? plan.end : key;
}

function blankState() {
  return { checked: [], dismissed: [], day: {}, edits: {}, added: [], afterNotes: "", theme: "system" };
}

function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function shortString(value, max = 400) {
  return typeof value === "string" && value.length <= max;
}

function readBackup(backup, context = { plan, dayByDate, sets, baseItems }) {
  const { plan, dayByDate, sets, baseItems } = context;
  if (!record(backup) || backup.plan !== plan.id || backup.version !== 1 || !record(backup.progress)) {
    throw new Error("Choose a version 1 backup from this study tracker.");
  }
  const value = backup.progress;
  if (!Array.isArray(value.checked) || !Array.isArray(value.dismissed) || !record(value.day)
      || !record(value.edits) || !Array.isArray(value.added) || !shortString(value.afterNotes, 12_000)
      || !themes.includes(value.theme)) {
    throw new Error("This backup is missing progress fields.");
  }

  const added = value.added.map((item) => {
    if (!record(item) || typeof item.id !== "string" || !/^custom-[a-f0-9-]{36}$/.test(item.id)
        || !dayByDate.has(item.date) || !kinds.includes(item.kind) || !shortString(item.text)
        || !item.text.trim() || typeof item.optional !== "boolean") {
      throw new Error("This backup contains an invalid added item.");
    }
    const { id, date, kind, text: name, optional } = item;
    const result = { id, date, kind, text: name, optional };
    if (kind === "SOLVE") {
      if (!sets.has(item.set) || !["E", "M", "H", "TBC"].includes(item.difficulty)) {
        throw new Error("A problem in this backup has an invalid set or difficulty.");
      }
      Object.assign(result, { set: item.set, difficulty: item.difficulty, problem: id });
    }
    return result;
  });

  const addedIds = new Set(added.map(({ id }) => id));
  if (addedIds.size !== added.length) throw new Error("This backup contains duplicate items.");
  const next = blankState();
  next.added = added;
  next.theme = value.theme;
  next.afterNotes = value.afterNotes;

  for (const [date, info] of Object.entries(value.day)) {
    if (!dayByDate.has(date) || !record(info) || (info.status != null && !statuses.includes(info.status))
        || (info.felt != null && ![1, 2, 3].includes(info.felt))
        || (info.note != null && !shortString(info.note, 240))) {
      throw new Error("This backup contains an invalid day entry.");
    }
    next.day[date] = { status: info.status, felt: info.felt, note: info.note };
  }

  for (const [id, edit] of Object.entries(value.edits)) {
    const item = baseItems.get(id);
    if (!item || !record(edit) || (edit.text != null && (!shortString(edit.text) || !edit.text.trim()))) {
      throw new Error("This backup contains an invalid edit.");
    }
    const result = {};
    if (edit.text != null) result.text = edit.text;
    if (edit.date != null) {
      const valid = item.type === "parked" || item.type === "pitch"
        ? !edit.date || (validDate(edit.date) && edit.date > plan.end)
        : (item.type !== "task" && !edit.date) || dayByDate.has(edit.date);
      if (!valid) throw new Error("This backup contains a date outside its allowed range.");
      result.date = edit.date;
    }
    if (edit.dates != null) {
      if (item.type !== "deadline" || !Array.isArray(edit.dates) || edit.dates.length > (item.tbc ? 2 : 1)
          || (!item.tbc && edit.dates.length !== 1) || !edit.dates.every((date) => dayByDate.has(date))) {
        throw new Error("This backup contains invalid deadline dates.");
      }
      result.dates = [...new Set(edit.dates)].sort();
    }
    next.edits[id] = result;
  }

  const itemExists = (id) => typeof id === "string" && (baseItems.has(id) || addedIds.has(id));
  const validCheck = (key) => typeof key === "string"
    && (itemExists(key) || /^p-\d+:[12]$/.test(key) && itemExists(key.split(":")[0]));
  if (!value.checked.every(validCheck) || !value.dismissed.every(itemExists)) {
    throw new Error("This backup contains an unknown item.");
  }
  next.checked = [...new Set(value.checked)];
  next.dismissed = [...new Set(value.dismissed)];
  return next;
}

function backup() {
  return { version: 1, plan: plan.id, progress: state };
}

function say(message) {
  const element = $("#status");
  element.textContent = message;
  element.classList.toggle("shown", Boolean(message));
  clearTimeout(statusTimer);
  if (message) statusTimer = setTimeout(() => element.classList.remove("shown"), 4500);
}

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(backup()));
    return true;
  } catch {
    say("This device could not save progress. Export a backup before closing.");
    return false;
  }
}

function applyTheme() {
  const theme = state?.theme ?? "system";
  const dark = theme === "dark" || (theme === "system" && appearance.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]').content = dark ? "#121714" : "#f8faf8";
  $("#theme").value = theme;
}

function getItem(id) {
  const item = baseItems.get(id);
  if (item) return { ...item, ...state.edits[id] };
  const custom = state.added.find((entry) => entry.id === id);
  return custom ? { ...custom, type: "task" } : null;
}

function taskDate(task, deadlines) {
  if (task.deadline && !task.fixedDate) return deadlines.get(task.deadline).dates[0];
  const plannedDate = baseItems.get(task.id)?.date;
  if (task.date < plan.start && plannedDate && plannedDate >= plan.start) return plannedDate;
  return task.date;
}

function currentModel() {
  const checked = new Set(state.checked);
  const deadlines = new Map(plan.deadlines.map(({ id }) => {
    const item = getItem(id);
    return [id, { ...item, short: state.edits[id]?.text ?? item.short }];
  }));
  const tasks = [...plan.tasks.map(({ id }) => getItem(id)), ...state.added.map(({ id }) => getItem(id))]
    .map((task) => ({ ...task, date: taskDate(task, deadlines), check: task.deadline ?? task.id }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const byDate = new Map(plan.days.map(({ date }) => [date, []]));
  const deadlinesByDate = new Map(plan.days.map(({ date }) => [date, []]));
  const problems = new Map();
  for (const item of deadlines.values()) {
    if (item.historyStatus) continue;
    for (const date of item.dates) deadlinesByDate.get(date).push(item);
  }
  for (const task of tasks) byDate.get(task.date).push(task);
  const archived = (plan.archivedTasks ?? []).map((task) => ({ ...task, archived: true, check: task.id }));
  for (const task of [...tasks, ...archived]) {
    if (!task.problem) continue;
    const group = problems.get(task.problem) ?? { set: task.set, date: null, done: true };
    if (!task.archived) group.date = task.date;
    group.done &&= checked.has(task.check);
    problems.set(task.problem, group);
  }

  return { checked, deadlines, tasks, byDate, deadlinesByDate, problems: [...problems.values()] };
}

function dayDetails(date) {
  const info = dayByDate.get(date);
  const entry = state.day[date] ?? {};
  const status = entry.status ?? info.status;
  const tasks = model.byDate.get(date);
  const visible = status === "off" ? [] : status === "office" ? tasks.filter(({ kind }) => kind === "SOLVE") : tasks;
  const required = visible.filter((task) => !task.optional);
  const done = required.length
    ? required.every(({ check }) => model.checked.has(check))
    : visible.some(({ check }) => model.checked.has(check));
  return { ...info, ...entry, status, visible, hidden: tasks.filter((task) => !visible.includes(task)),
    done, required: required.length, deadlines: model.deadlinesByDate.get(date) };
}

function streak() {
  let count = 0;
  for (let day = nearestDay(currentDay); day >= plan.start && day <= currentDay; day = addDays(day, -1)) {
    const info = dayDetails(day);
    if (!info.required) continue;
    if (info.done) count += 1;
    else if (day !== currentDay) break;
  }
  return count;
}

function ring(value, total, small = false) {
  const progress = total ? Math.min(100, value / total * 100) : 0;
  const element = node("div", {
    className: small ? "ring week-ring" : "ring",
    attrs: { role: "img", "aria-label": `${value} of ${total} problems complete` },
  }, text("span", `${value}/${total}`));
  element.style.setProperty("--progress", `${progress}%`);
  return element;
}

function heading(title, subtitle, extra) {
  return node("header", { className: "section-head" },
    node("div", {}, text("h1", title), subtitle && text("p", subtitle, "muted")), extra);
}

function renderOverview() {
  const daysLeft = Math.max(0, Math.round((utcDate(plan.end) - utcDate(currentDay)) / dayMs) + 1);
  const count = streak();
  const counters = plan.sets.map((set) => {
    const complete = model.problems.filter((problem) => problem.set === set.id && problem.done).length;
    return node("div", { className: "set-metric" }, ring(complete, set.total),
      node("div", {}, text("strong", set.name), text("span", `${set.planned} planned`, "micro")));
  });
  overview.replaceChildren(
    node("div", { className: "overview-head" },
      node("div", {},
        text("div", `${dateLabel(longDate, plan.start)} — ${dateLabel(longDate, plan.end)}`, "eyebrow"),
        node("p", { className: "countdown" }, text("strong", String(daysLeft)), " days left")),
      node("div", { className: "streak", attrs: { title: "Consecutive scheduled days with all required items checked. Off days are skipped." } },
        text("strong", String(count)), text("span", "day streak", "micro"))),
    node("div", { className: "metrics" }, counters));
}

function tick(checked, label, action, focus) {
  return node("label", { className: "tick-hit" }, node("input", {
    type: "checkbox", checked, attrs: { "aria-label": label, "data-focus": focus },
    on: { change: (event) => action(event.target.checked) },
  }));
}

function setChecked(key, checked, focus) {
  state.checked = state.checked.filter((value) => value !== key);
  if (checked) state.checked.push(key);
  save();
  render(focus);
}

function editText(label, action, focus) {
  return button(label, action, "edit-text", { title: "Edit item", "data-focus": focus });
}

function taskRow(task, carry = false) {
  const checked = model.checked.has(task.check);
  const focus = `${carry ? "carry" : "task"}-${task.id}`;
  const name = task.text;
  const type = text("span", task.kind, "task-kind");
  const set = sets.get(task.set);
  const detail = [
    set && (task.number ? `${set.name} #${task.number}` : set.name),
    task.part && `Part ${task.part}`,
    task.minutes > 0 && durationLabel(task.minutes),
    task.optional && "Optional",
  ].filter(Boolean).join(" · ");
  return node("li", { className: `task-row${checked ? " is-checked" : ""}` },
    tick(checked, `Complete ${name}`, (value) => setChecked(task.check, value, focus), focus),
    carry ? text("span", dateLabel(shortDate, task.date), "task-kind") : type,
    node("div", { className: "task-content" },
      editText(name, () => editItem(task.id), `edit-${focus}`),
      detail && text("span", detail, "task-detail")),
    task.difficulty && text("span", task.difficulty, "grade"),
    carry && button("Dismiss", () => {
      if (!state.dismissed.includes(task.id)) state.dismissed.push(task.id);
      save();
      render("carry-heading");
      say("Dismissed from Carry over.");
    }, "quiet dismiss", { "aria-label": `Dismiss ${name}` }));
}

function dayControls(date, info) {
  const label = node("span", { className: "micro", textContent: "Felt" });
  const rating = node("div", { className: "rating", attrs: { role: "group", "aria-label": "Felt rating" } },
    [1, 2, 3].map((number) => button(String(number), () => {
      const entry = state.day[date] ??= {};
      entry.felt = entry.felt === number ? null : number;
      save();
      render(`felt-${date}-${number}`);
    }, "felt", { "aria-pressed": info.felt === number ? "true" : "false", "data-focus": `felt-${date}-${number}` })));
  const note = node("input", {
    type: "text", value: info.note ?? "", placeholder: "One-line note", maxLength: 240,
    attrs: { "aria-label": `Note for ${dateLabel(fullDate, date)}` },
    on: { input: (event) => {
      (state.day[date] ??= {}).note = event.target.value;
      save();
    } },
  });
  return node("div", { className: "day-controls" }, label, rating, note);
}

function dayCard(date) {
  const info = dayDetails(date);
  const isSunday = utcDate(date).getUTCDay() === 0;
  const classes = ["day-card"];
  if (info.status === "off") classes.push("is-off");
  if (info.deadlines.length) classes.push("is-deadline");
  if (date === plan.firstOfficeDay) classes.push("is-start");
  if (info.done) classes.push("is-done");

  const header = node("header", { className: "day-head" },
    node("h2", { className: "day-date", attrs: { "aria-label": dateLabel(fullDate, date) } },
      text("span", date.slice(-2), "day-number"),
      node("span", { className: "day-label micro" }, dateLabel(weekday, date),
        text("span", dateLabel(shortDate, date).replace(/^\d+ /, "")))),
    node("div", { className: "day-flags" },
      info.label && text("span", info.label, "micro"),
      info.status === "office" && text("span", "Office day", "chip"),
      info.done && text("span", "Done", "chip done"),
      info.deadlines.map((deadline) => text("span",
        `${deadline.short}${deadline.tbc ? " · TBC" : ""}`, "deadline-label"))),
    button("Day settings", () => editDay(date), "quiet day-settings", { "data-focus": `day-edit-${date}` }));

  const content = info.status === "off"
    ? text("p", "Planned off", "off-label")
    : info.visible.length
      ? node("ul", { className: "task-list" }, info.visible.map((task) => taskRow(task)))
      : text("p", "No items scheduled.", "muted day-empty");

  const hidden = info.hidden.length ? node("details", { className: "hidden-tasks" },
    text("summary", `Show ${info.hidden.length} scheduled ${info.hidden.length === 1 ? "item" : "items"}`),
    node("ul", { className: "task-list" }, info.hidden.map((task) => taskRow(task)))) : null;

  const hasReview = isSunday && info.visible.some(({ kind }) => kind === "REVIEW");
  return node("article", { id: `day-${date}`, className: classes.join(" ") },
    header, content, hidden,
    node("footer", { className: "day-foot" },
      hasReview && text("p", "Use the note for what shipped, slipped, or moves.", "micro review-note"),
      dayControls(date, info),
      button("+ Add item", () => editItem(null, date), "quiet add-item", { "data-focus": `add-${date}` })));
}

function carryOver() {
  const missed = model.tasks.filter((task) => task.date >= plan.start && task.date < currentDay
    && !(task.optional && task.kind === "LEARN") && !model.checked.has(task.check)
    && !state.dismissed.includes(task.id) && (task.kind !== "REDO" || state.edits[task.id]?.text || !baseItems.has(task.id)));
  return node("aside", { className: "panel carry" },
    node("header", { className: "panel-head" },
      node("h2", { id: "carry-heading", tabIndex: -1, attrs: { "data-focus": "carry-heading" } }, "Carry over"),
      text("span", String(missed.length), "count-chip")),
    missed.length
      ? node("ul", { className: "task-list" }, missed.slice(0, showAllCarry ? missed.length : 5).map((task) => taskRow(task, true)))
      : text("p", "You’re caught up.", "muted empty"),
    missed.length > 5 && button(showAllCarry ? "Show fewer" : `Show all ${missed.length}`, () => {
      showAllCarry = !showAllCarry;
      render("carry-more");
    }, "quiet", { "data-focus": "carry-more" }));
}

function todayView() {
  if (!inPlan(currentDay)) {
    const before = currentDay < plan.start;
    const destination = before ? plan.start : plan.end;
    return node("div", { className: "view-stack" },
      heading("Today", dateLabel(fullDate, currentDay)),
      node("div", { className: "today-grid" },
        node("section", { className: "panel empty outside" },
          text("h2", `${before ? "The plan starts" : "The plan ended"} ${endLabel(before ? plan.start : plan.end)}`),
          link(before ? "Open the first week" : "Open the final week", `#week/${destination}`),
          !before && link(afterLabel(), "#after")),
        carryOver()));
  }
  return node("div", { className: "view-stack" },
    heading("Today", dateLabel(fullDate, currentDay), link("Open week", `#week/${currentDay}`, "button")),
    node("div", { className: "today-grid" }, dayCard(currentDay), carryOver()));
}

function weekView(date) {
  const week = plan.weeks.find((entry) => entry.start <= date && entry.end >= date);
  const start = nearestDay(week.start);
  const number = String(week.number).padStart(2, "0");
  const goal = model.problems.filter((problem) => problem.date && problem.date >= start && problem.date <= week.end);
  const complete = goal.filter((problem) => problem.done).length;
  const nav = node("div", { className: "week-controls" },
    week.number > 0 ? link("‹ Previous", `#week/${nearestDay(plan.weeks[week.number - 1].start)}`, "button") : button("‹ Previous", () => {}, "", { disabled: true }),
    week.number < plan.weeks.length - 1 ? link("Next ›", `#week/${plan.weeks[week.number + 1].start}`, "button") : button("Next ›", () => {}, "", { disabled: true }));
  const days = [];
  for (let day = start; day <= week.end; day = addDays(day, 1)) days.push(dayCard(day));
  return node("div", { className: "view-stack" },
    node("header", { className: "section-head week-head" },
      node("div", {},
        text("div", `WEEK ${number} · ${dateLabel(shortDate, start)} — ${dateLabel(shortDate, week.end)}`, "eyebrow"),
        text("h1", week.title), text("p", week.summary, "muted"),
        week.minutes != null && text("p", `${durationLabel(week.minutes)} budgeted`, "micro")),
      node("div", { className: "week-progress" }, ring(complete, goal.length, true), text("span", "Week done", "micro"))),
    nav, node("div", { className: "week-grid" }, days));
}

function capacityTable() {
  const showEarly = plan.sets.every((set) => Number.isInteger(set.early));
  const columns = ["TensorTonic set", ...(showEarly ? ["By Jan 3"] : []), `By ${endLabel()}`, afterLabel()];
  const total = (key) => plan.sets.reduce((sum, set) => sum + set[key], 0);
  return node("section", { className: "panel capacity" },
    node("header", { className: "panel-head" }, text("h2", "Problem capacity")),
    node("table", {},
      node("thead", {}, node("tr", {}, columns.map((name) => node("th", { scope: "col" }, name)))),
      node("tbody", {}, plan.sets.map((set) => node("tr", {},
        node("th", { scope: "row" }, set.name), showEarly && text("td", String(set.early)),
        text("td", String(set.planned)), text("td", String(set.after))))),
      node("tfoot", {}, node("tr", {}, node("th", { scope: "row" }, "Total"),
        showEarly && text("td", String(total("early"))),
        text("td", String(total("planned"))), text("td", String(total("after")))))),
    text("p", `${plan.capacity.phaseA} Phase A + ${plan.capacity.phaseB} Phase B slots · ${plan.capacity.newWorkSlots} for new work · ${plan.capacity.redoSlots} conditional Sunday redos`, "muted"),
    text("p", "Probability & Statistics · add more if needed", "micro"),
    node("div", { className: "sources micro" }, "Problem sources",
      plan.sources.filter((source) => /^https:\/\//.test(source.url))
        .map((source) => link(source.name, source.url, "", { target: "_blank", rel: "noopener noreferrer" }))));
}

function monthGrid(start) {
  const first = utcDate(start);
  const next = isoDate(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1)));
  const offset = (first.getUTCDay() + 6) % 7;
  const cells = Array.from({ length: offset }, () => node("span", { attrs: { "aria-hidden": "true" } }));
  for (let day = start; day < next; day = addDays(day, 1)) {
    if (!inPlan(day)) {
      cells.push(text("span", String(Number(day.slice(-2))), "calendar-cell outside-day"));
      continue;
    }
    const info = dayDetails(day);
    const flags = [];
    if (info.status === "off") flags.push("off");
    if (info.done) flags.push("done");
    if (info.deadlines.length) flags.push("deadline");
    if (day === plan.firstOfficeDay) flags.push("start");
    if (day === currentDay) flags.push("current");
    const details = info.deadlines.map((item) => item.tbc ? `${item.short} TBC` : item.short);
    const description = [dateLabel(fullDate, day), ...flags, ...details].join(", ");
    const classes = ["calendar-cell", ...flags.map((flag) => `calendar-${flag}`)].join(" ");
    cells.push(link(String(Number(day.slice(-2))), `#week/${day}`, classes, {
      "aria-label": description, title: description, "aria-current": day === currentDay ? "date" : null,
    }));
  }
  return node("section", { className: "panel month" }, text("h2", dateLabel(monthName, start)),
    node("div", { className: "month-grid" },
      ["M", "T", "W", "T", "F", "S", "S"].map((letter) => text("span", letter, "weekday micro")), cells));
}

function calendarView() {
  const legend = [
    ["work", "Work day"], ["done", "Done"], ["deadline", "Deadline / TBC"],
    ["off", "Planned off"], ["start", `${endLabel(plan.firstOfficeDay)} · ${plan.milestoneLabel ?? "Milestone"}`],
  ];
  const months = [];
  const first = utcDate(plan.start);
  for (let offset = 0; ; offset += 1) {
    const month = isoDate(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + offset, 1)));
    if (month > plan.end) break;
    months.push(monthGrid(month));
  }
  return node("div", { className: "view-stack" },
    heading("Calendar", `${dateLabel(monthName, plan.start)} through ${dateLabel(monthName, plan.end)}`),
    node("div", { className: "calendar-grid" }, months),
    node("ul", { className: "calendar-legend" }, legend.map(([key, label]) => node("li", {},
      node("span", { className: `legend-swatch calendar-${key}`, attrs: { "aria-hidden": "true" } }), label))),
    capacityTable());
}

function genericCheck(item, detail, prefix = "") {
  const focus = `tick-${item.id}`;
  const checked = model.checked.has(item.id);
  return node("li", { className: `map-row${checked ? " is-checked" : ""}` },
    tick(checked, `Complete ${item.text}`, (value) => setChecked(item.id, value, focus), focus),
    prefix && text("span", prefix, "micro map-date"),
    node("div", {},
      editText(item.text, () => editItem(item.id), `edit-${item.id}`),
      detail && text("span", detail, "task-detail")));
}

function deadlineRow(item) {
  const dates = item.dates.map((date) => dateLabel(shortDate, date)).join(" / ");
  const prefix = `${dates || item.window || "Date"}${item.tbc ? " · TBC" : ""}`;
  return genericCheck(item, item.detail, prefix);
}

function mapView() {
  const deadlines = [...model.deadlines.values()];
  const rows = deadlines.filter((item) => !item.historyStatus).map(deadlineRow);
  const history = deadlines.filter((item) => item.historyStatus);
  const pastDays = plan.days.filter(({ date }) => date < plan.start
    && (state.day[date]?.note || state.day[date]?.felt || model.byDate.get(date).length > 0));
  const projects = plan.projects.map((group) => node("section", { className: "panel project" },
    node("header", { className: "panel-head" }, text("h2", group.title)),
    node("ul", { className: "map-list" }, group.gates.map(({ id }) => {
      const item = getItem(id);
      const when = item.date ? dateLabel(shortDate, item.date) : item.timing;
      return genericCheck(item, [when, item.detail].filter(Boolean).join(" · "));
    }))));
  return node("div", { className: "view-stack" }, heading("The map"),
    node("section", { className: "panel deadlines" },
      node("header", { className: "panel-head" }, text("h2", "Hard deadlines"), text("span", "IST", "micro")),
      node("ul", { className: "map-list deadline-list" }, rows),
      plan.deadlineNote && text("p", plan.deadlineNote, "muted map-note")),
    history.length > 0 && node("section", { className: "panel" },
      node("header", { className: "panel-head" }, text("h2", "Commitment history")),
      node("ul", { className: "map-list" }, history.map((item) => node("li", { className: "map-row history-row" },
        text("span", item.dates.map((date) => dateLabel(shortDate, date)).join(" / "), "micro map-date"),
        node("div", {}, text("strong", item.text),
          text("span", item.historyStatus, "task-detail")))))),
    pastDays.length > 0 && node("details", { className: "hidden-tasks" },
      text("summary", "Pre-start notes and tasks"),
      node("div", { className: "week-grid" }, pastDays.map(({ date }) => dayCard(date)))),
    node("div", { className: "project-grid" }, projects),
    text("p", plan.ocrTargets, "muted"),
    plan.shipRules && node("section", { className: "panel" },
      node("header", { className: "panel-head" }, text("h2", "Launch checklist · Tiers 1 and 2")),
      node("ul", { className: "parked" }, plan.shipRules.map((rule) => text("li", rule)))),
    plan.blogs && node("section", { className: "panel" },
      node("header", { className: "panel-head" }, text("h2", "Blogs and portfolio")),
      text("p", "Publish on mohith.xyz and cross-post new blogs to X and HF.", "muted map-note"),
      node("ul", { className: "map-list" }, plan.blogs.map(([name, timing]) => node("li", { className: "map-row" },
        node("div", {}, text("strong", name), text("span", timing, "task-detail")))))),
    node("section", { className: "panel normal-day" },
      node("header", { className: "panel-head" }, text("h2", "A normal day")),
      node("div", { className: "phases" }, plan.phases.map((phase) => node("section", {},
        text("h3", phase.title), node("ul", {}, phase.rules.map((rule) => text("li", rule))))))),
    node("div", { className: "rule-grid" }, plan.rules.map((rule) => node("section", {},
      text("h3", rule.title), text("p", rule.text, "muted")))));
}

function pitchRow(source) {
  const item = getItem(source.id);
  const tries = [1, 2].map((number) => {
    const key = `${item.id}:${number}`;
    return tick(model.checked.has(key), `${item.text}, run ${number}`, (value) => setChecked(key, value, key), key);
  });
  return node("li", { className: "pitch-row" },
    node("div", {}, editText(item.text, () => editItem(item.id), `edit-${item.id}`),
      item.date && text("span", dateLabel(shortDate, item.date), "task-detail")),
    node("div", { className: "pitch-ticks" }, tries));
}

function afterView() {
  const overflow = plan.sets.filter(({ after }) => after);
  const notes = node("textarea", {
    rows: 5, maxLength: 12_000, value: state.afterNotes, placeholder: "Notes for what comes next",
    attrs: { "aria-labelledby": "after-notes-title" },
    on: { input: (event) => { state.afterNotes = event.target.value; save(); } },
  });
  const parked = plan.after.parked.map(({ id }) => {
    const item = getItem(id);
    return node("li", {}, editText(item.text, () => editItem(id), `edit-${id}`),
      item.date && text("span", dateLabel(shortDate, item.date), "task-detail"));
  });
  return node("div", { className: "view-stack" }, heading(afterLabel()),
    node("section", { className: "panel overflow" },
      node("header", { className: "panel-head" }, text("h2", `${overflow.reduce((sum, group) => sum + group.after, 0)} problems carry forward`)),
      node("ul", {}, overflow.map((group) => node("li", {}, text("strong", group.name),
        text("span", `${group.after} remaining · ${plan.after.problemRanges[group.id]}`, "micro")))),
      text("p", "Probability & Statistics and Core ML have zero planned overflow.", "muted")),
    node("div", { className: "phases" }, plan.after.tracks.map((section) =>
      node("section", { className: "panel after-track" }, text("h2", section.title),
        section.text && text("p", section.text, "muted"),
        section.items && node(section.ordered ? "ol" : "ul", { className: "after-items" },
          section.items.map((item) => text("li", item)))))),
    node("section", { className: "panel" }, node("header", { className: "panel-head" }, text("h2", plan.after.tracks.some((section) => section.ordered) ? "Tier 4 · Parked ideas" : "Parked projects")),
      node("ul", { className: "parked" }, parked)),
    node("section", { className: "panel" }, node("header", { className: "panel-head" },
      text("h2", "Project pitches"), text("span", "2 min aloud", "micro")),
    node("ul", { className: "pitch-list" }, plan.after.pitches.map(pitchRow))),
    node("section", { className: "panel notes" },
      node("header", { className: "panel-head" }, node("h2", { id: "after-notes-title" }, "Notes")), notes));
}

function currentRoute() {
  const [view, date] = location.hash.slice(1).split("/");
  return [ ["today", "week", "calendar", "map", "after"].includes(view) ? view : "today", inPlan(date) ? date : null ];
}

function focusControl(key) {
  const element = key && main.querySelector(`[data-focus="${CSS.escape(key)}"]`);
  if (element) {
    const details = element.closest("details");
    if (details) details.open = true;
    element.focus({ preventScroll: true });
  } else if (key?.startsWith("carry")) {
    $("#carry-heading")?.focus({ preventScroll: true });
  }
}

function render(focus) {
  model = currentModel();
  const [view, date] = currentRoute();
  for (const tab of document.querySelectorAll("#views a")) {
    if (tab.dataset.view === view) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  }
  renderOverview();
  const content = { today: todayView, week: () => weekView(date ?? weekDay), calendar: calendarView, map: mapView, after: afterView };
  main.replaceChildren(content[view]());
  focusControl(focus);
}

function navigate() {
  const [view, date] = currentRoute();
  if (view === "week" && date) weekDay = date;
  render();
  if (view === "week" && date) {
    document.getElementById(`day-${date}`)?.scrollIntoView({ block: "nearest" });
  } else {
    window.scrollTo(0, 0);
  }
  main.focus({ preventScroll: true });
}

function field(label, control) {
  return node("label", { className: "field" }, text("span", label), control);
}

function dateField(value, { required = false, after = false } = {}) {
  return node("input", {
    type: "date", value: value ?? "", required, min: after ? addDays(plan.end, 1) : plan.start,
    attrs: { max: after ? null : plan.end },
  });
}

function options(values, selected) {
  return values.map(([value, label]) => node("option", { value, selected: value === selected }, label));
}

function openEditor(title, fields, action, submitLabel = "Save") {
  returnFocus = document.activeElement?.dataset.focus;
  $("#dialog-title").textContent = title;
  $("#dialog-submit").textContent = submitLabel;
  const error = node("p", { id: "dialog-error", className: "dialog-error", attrs: { role: "alert" } });
  $("#dialog-fields").replaceChildren(...fields, error);
  saveEditor = action;
  dialog.showModal();
  dialog.querySelector("input:not([type=hidden]), select, textarea")?.focus();
}

function editDay(date) {
  const info = dayDetails(date);
  const input = node("select", {}, options([["study", "Study day"], ["office", "Office day · solves only"], ["off", "Planned off"]], info.status));
  openEditor("Day settings", [
    text("p", dateLabel(fullDate, date), "muted"),
    field("Day type", input),
    text("p", "Changing the day type keeps all items on their existing dates.", "muted"),
  ], () => { (state.day[date] ??= {}).status = input.value; });
}

function editItem(id, date) {
  const item = id ? getItem(id) : null;
  const type = item?.type ?? "task";
  const label = node("textarea", { rows: 2, value: item?.text ?? "", maxLength: 400, required: true });
  const fields = [field("Item text", label)];
  let readDate;

  if (type === "deadline") {
    const day = dateField(item.dates[0], { required: !item.tbc });
    const alternate = item.tbc && item.alternate === true ? dateField(item.dates[1]) : null;
    fields.push(field(item.tbc ? "Tentative date" : "Date", day));
    if (alternate) fields.push(field("Alternate date", alternate));
    if (item.tbc) fields.push(text("p", "This deadline keeps its TBC label.", "muted"));
    readDate = () => ({ dates: [...new Set([day.value, alternate?.value].filter(Boolean))].sort() });
  } else if (type === "task") {
    const day = dateField(item ? taskDate(item, model.deadlines) : date, { required: true });
    fields.push(field("Date", day));
    readDate = () => ({ date: day.value });
    if (item?.deadline && !item.fixedDate) fields.push(text("p", "The matching deadline uses this date too.", "muted"));
  } else {
    const after = type === "parked" || type === "pitch";
    const day = dateField(item.date, { after });
    fields.push(field(type === "gate" ? "Override date" : "Date (optional)", day));
    readDate = () => ({ date: day.value });
  }

  let kind, problemSet, difficulty, optional;
  if (!item) {
    kind = node("select", {}, options(kinds.map((value) => [value, value]), "LEARN"));
    problemSet = node("select", {}, options(plan.sets.map(({ id, name }) => [id, name]), plan.sets[0].id));
    difficulty = node("select", {}, options(["E", "M", "H", "TBC"].map((value) => [value, value]), "TBC"));
    const metadata = node("div", { className: "problem-fields", hidden: true }, field("Problem set", problemSet), field("Difficulty", difficulty));
    kind.addEventListener("change", () => { metadata.hidden = kind.value !== "SOLVE"; });
    optional = node("input", { type: "checkbox" });
    fields.push(field("Row", kind), metadata, node("label", { className: "optional-input" }, optional, "Optional item"));
  }

  openEditor(item ? "Edit item" : "Add item", fields, () => {
    const name = label.value.trim();
    if (!name) throw new Error("Enter some item text.");
    const details = readDate();
    if (!item) {
      const customId = `custom-${crypto.randomUUID()}`;
      const custom = { id: customId, ...details, kind: kind.value, text: name, optional: optional.checked || kind.value === "REDO" };
      if (custom.kind === "SOLVE") Object.assign(custom, { problem: customId, set: problemSet.value, difficulty: difficulty.value });
      state.added.push(custom);
    } else if (baseItems.has(id)) {
      if (item.deadline && !item.fixedDate) {
        state.edits[item.deadline] = { ...state.edits[item.deadline], dates: [details.date] };
        delete details.date;
      }
      state.edits[id] = { ...state.edits[id], ...details, text: name };
    } else {
      Object.assign(state.added.find((entry) => entry.id === id), details, { text: name });
    }
  });
}

function downloadBackup() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup(), null, 2) + "\n"], { type: "application/json" }));
  const anchor = node("a", { href: url, download: `study-tracker-progress-${currentDay}.json` });
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  say("Progress backup exported.");
}

async function importBackup(event) {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  let next;
  try {
    if (file.size > 1024 * 1024) throw new Error("Choose a tracker file under 1 MB.");
    const raw = await file.text();
    const value = JSON.parse(raw);
    if (record(value) && Array.isArray(value.tasks)) {
      const context = preparePlan(value);
      if (document.documentElement.dataset.planSource !== "device") {
        throw new Error("This copy loads plan.json from the tracker folder. Refresh to load it.");
      }
      if (context.plan.id !== plan.id) throw new Error("Choose an updated file for this study plan.");
      readBackup(backup(), context);
      openEditor("Update study plan", [
        text("p", "Use the new schedule with your saved checkmarks, notes, and edits.", "muted"),
      ], () => {
        const currentBackup = backup();
        readBackup(currentBackup, context);
        localStorage.setItem(storageKey, JSON.stringify(currentBackup));
        localStorage.setItem(devicePlanKey, raw);
        location.reload();
      }, "Apply plan");
      return;
    }
    next = readBackup(value);
  } catch (error) {
    say(error instanceof SyntaxError ? "This file is not valid JSON." : error.message);
    return;
  }
  openEditor("Import progress", [
    text("p", "This replaces progress, notes, and edits on this device with the selected backup.", "muted"),
  ], () => { state = next; applyTheme(); }, "Import and replace");
}

function showPlanPicker(problem = "") {
  $("#views").hidden = true;
  const input = node("input", { type: "file", accept: ".json,application/json", hidden: true });
  const load = button("Choose plan file", () => input.click(), "primary");
  const error = node("p", { className: "dialog-error", textContent: problem, attrs: { role: "alert" } });
  input.addEventListener("change", async () => {
    const file = input.files[0];
    input.value = "";
    if (!file) return;
    try {
      if (file.size > 1024 * 1024) throw new Error("Choose a plan file under 1 MB.");
      const raw = await file.text();
      loadPlan(JSON.parse(raw));
      try {
        localStorage.setItem(devicePlanKey, raw);
      } catch {
        say("The plan is open. This device could not save it for next time.");
      }
    } catch {
      showPlanPicker("Could not read this study plan. Choose your plan.json file.");
    }
  });
  main.replaceChildren(node("section", { className: "panel empty outside" },
    text("h1", "Load your study plan"),
    text("p", "Choose your plan.json file. It stays in this browser or Dock app.", "muted"),
    node("div", {}, load, input), error));
}

function preparePlan(value) {
  if (!record(value) || !shortString(value.id, 100) || !shortString(value.title, 100)
      || !validDate(value.start) || !validDate(value.end)
      || !["days", "tasks", "deadlines", "weeks", "sets", "projects", "phases", "rules", "sources"]
        .every((key) => Array.isArray(value[key]))) {
    throw new Error("Choose a valid study tracker plan.");
  }
  return {
    plan: value,
    dayByDate: new Map(value.days.map((day) => [day.date, day])),
    sets: new Map(value.sets.map((set) => [set.id, set])),
    baseItems: new Map([
      ...[...value.tasks, ...(value.archivedTasks ?? [])].map((item) => ({ ...item, type: "task" })),
      ...value.deadlines.map((item) => ({ ...item, type: "deadline" })),
      ...value.projects.flatMap((group) => group.gates.map((item) => ({ ...item, type: "gate" }))),
      ...value.after.pitches.map((item) => ({ ...item, type: "pitch" })),
      ...[...value.after.parked, ...(value.after.retiredItems ?? [])].map((item) => ({ ...item, type: "parked" })),
    ].map((item) => [item.id, item])),
  };
}

function loadPlan(value) {
  ({ plan, dayByDate, sets, baseItems } = preparePlan(value));
  storageKey = `study-tracker:${plan.id}:v1`;
  state = blankState();
  try {
    const stored = localStorage.getItem(storageKey);
    if (stored) state = readBackup(JSON.parse(stored));
  } catch {
    say("Saved progress could not be loaded. Import a backup to restore it.");
  }

  currentDay = today();
  weekDay = nearestDay(currentDay);
  applyTheme();
  navigate();
  $("#brand-name").textContent = plan.title;
  document.title = `${plan.title} · Study tracker`;
  $('[data-view="after"]').textContent = afterLabel();
  $("#views").hidden = false;
  $("#export").disabled = false;
  $("#import").disabled = false;
  window.addEventListener("hashchange", navigate);
  window.addEventListener("storage", (event) => {
    if (event.key !== storageKey || !event.newValue) return;
    try {
      state = readBackup(JSON.parse(event.newValue));
      applyTheme();
      render();
    } catch {
      say("A change in another tab could not be loaded.");
    }
  });
  document.addEventListener("visibilitychange", refreshDate);
  setInterval(refreshDate, 60_000);
}

async function start() {
  if (document.documentElement.dataset.planSource === "device") {
    try {
      const raw = localStorage.getItem(devicePlanKey);
      if (raw) {
        loadPlan(JSON.parse(raw));
        return;
      }
      showPlanPicker();
    } catch {
      showPlanPicker("Choose your plan file to restore the tracker.");
    }
    return;
  }

  try {
    if (location.protocol === "file:") throw new Error("Open this tracker from an HTTPS site or a local web server.");
    const response = await fetch("./plan.json");
    if (!response.ok) throw new Error("Check that plan.json was uploaded alongside index.html.");
    loadPlan(await response.json());
  } catch (error) {
    main.replaceChildren(text("h1", "Could not load the tracker"), text("p", error.message, "muted"));
  }
}

function refreshDate() {
  const key = today();
  if (key !== currentDay) {
    currentDay = key;
    render();
  }
}

$(".skip-link").addEventListener("click", (event) => {
  event.preventDefault();
  main.focus();
});
$("#dialog-cancel").addEventListener("click", () => dialog.close());
editor.addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    saveEditor();
    dialog.close();
    const saved = save();
    render(returnFocus);
    if (saved) say($("#dialog-submit").textContent === "Import and replace" ? "Progress imported." : "Saved.");
  } catch (error) {
    $("#dialog-error").textContent = error.message;
  }
});
$("#export").addEventListener("click", downloadBackup);
$("#import").addEventListener("click", () => $("#import-file").click());
$("#import-file").addEventListener("change", importBackup);
$("#theme").addEventListener("change", (event) => {
  if (!state) return;
  state.theme = event.target.value;
  applyTheme();
  save();
});
appearance.addEventListener("change", applyTheme);
applyTheme();
start();
