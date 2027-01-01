import { awards } from "./garden.mjs";
import { object } from "./moments.mjs";
import { taskLabel, growth, dayProgress } from "./focus.mjs";
import { defaultHabits, CATEGORIES, dateLabel, shift, monday, span, orderedBlocks, routineFor, clockMinutes,
  dailyValue, complete, excused, tracked, streak, weeklyHours, minutesLabel, entryFor, uid, tags } from "./model.mjs";
import { el, icon, button, nav, external, p, sub, iconLink, iconButton, heading, panel, empty, actions, badge, row, field, input, area, select, checked, requireText } from "./ui.mjs";
import { colours, homeFocus, personalTasks, timelineAt } from "./desk-model.mjs";
import { waterToy, challengeToy, solveControls, smallToy, habitArt, horizon, weekRings, tint } from "./toys.mjs";
import * as study from "./app.js";

const templates = { weekday: "Weekday", saturday: "Saturday", sunday: "Sunday" };
const links = [
  ["Striver / Commit45", "https://takeuforward.org"],
  ["Deep-ML", "https://www.deep-ml.com"],
  ["Daily papers", "https://huggingface.co/papers"],
];

export function recordReading(ctx, entry) {
  const old = ctx.w.reading.find((item) => item.id === entry.id);
  const before = old && { ...old };
  if (old) Object.assign(old, entry);
  else ctx.w.reading.push(entry);
  const title = entry.title;
  const body = [entry.takeaway, entry.link].filter(Boolean).join("\n\n");
  const note = ctx.w.notes.find((note) => note.id === "reading-" + entry.id);
  if (note && (note.title !== before?.title || note.body !== [before?.takeaway, before?.link].filter(Boolean).join("\n\n"))) return;
  const next = { id: "reading-" + entry.id, title, body, tags: [...new Set(["reading", ...entry.tags])], date: entry.date };
  if (note) Object.assign(note, next);
  else ctx.w.notes.push(next);
}
export function readingForm(ctx, entry) {
  const draft = entry || entryFor(ctx.w, ctx.date).paper;
  ctx.edit(entry ? "Edit reading" : "Log a paper or blog", [
    field("Title", input("title", draft?.title, { required: true })),
    field("Link", input("link", draft?.link, { type: "url" })),
    field("One-line takeaway", input("takeaway", draft?.takeaway, { maxLength: 280 })),
    el("div", { class: "form-grid" }, field("Date", input("date", entry?.date || ctx.date, { type: "date", required: true })),
      field("Tags, comma-separated", input("tags", entry?.tags.join(", ")))),
    !entry && field("Minutes studied (optional)", input("minutes", "", { type: "number", min: 0, max: 1440, placeholder: "e.g. 30" })),
  ], (values) => {
    const title = requireText(values.title);
    ctx.checkUrl(values.link);
    recordReading(ctx, { ...values, title, id: entry?.id ?? uid(), tags: tags(values.tags), minutes: undefined });
    if (Number(values.minutes) > 0) logMinutes(ctx, values.date, "papers", Number(values.minutes), title);
    if (ctx.w.days[values.date]?.paper) delete ctx.w.days[values.date].paper;
  }, { feedback: "paper" });
}
export function logMinutes(ctx, date, category, minutes, label) {
  ctx.w.time.push({ id: uid(), date, category, minutes, label });
}
export function timeForm(ctx, item, defaults = {}) {
  ctx.edit(item ? "Edit study time" : "Log study time", [
    field("Activity", input("label", item?.label ?? defaults.label ?? "", { required: true })),
    field("Category", select("category", Object.entries(CATEGORIES), item?.category ?? defaults.category ?? "learning")),
    el("div", { class: "form-grid" }, field("Date", input("date", item?.date ?? ctx.date, { type: "date", required: true })),
      field("Minutes", input("minutes", item?.minutes ?? defaults.minutes ?? "", { type: "number", required: true, min: 1, max: 1440 }))),
  ], (values) => {
    const label = requireText(values.label, "Enter an activity.");
    if (item) Object.assign(item, { ...values, label, minutes: Number(values.minutes) });
    else logMinutes(ctx, values.date, values.category, Number(values.minutes), label);
  });
}
function lineForBlock(block, current, ctx) {
  const duration = (clockMinutes(block.end) - clockMinutes(block.start) + 1440) % 1440;
  return el("li", { class: "time-row" + (current ? " current" : ""), attrs: { "aria-current": current ? "time" : null } },
    el("time", {}, block.start + "–" + block.end), el("span", {}, block.title),
    block.category ? iconButton("Log time for " + block.title, "plus", () => timeForm(ctx, null,
      { category: block.category, minutes: duration, label: block.title })) : block.optional && badge("Optional"));
}
function openTimeline(ctx) {
  const { key, blocks } = routineFor(ctx.w, ctx.date);
  const { current } = timelineAt(ctx.w, ctx.date, new Date());
  ctx.edit(templates[key] + " routine", [
    el("ol", { class: "timeline timeline-sheet" }, orderedBlocks(blocks).map((block) => lineForBlock(block, block.id === current?.id, ctx))),
    nav("Edit routine template", "routine/" + key, "button", "edit"),
  ], null);
}
function journalForm(ctx) {
  ctx.edit("Today’s journal", [field("One-line entry", input("journal", entryFor(ctx.w, ctx.date).journal,
    { required: true, maxLength: 300, placeholder: "What do you want to remember?" }))],
  (values) => { ctx.day().journal = values.journal; }, { feedback: "journal" });
}
function mlForm(ctx, habit) {
  const current = entryFor(ctx.w, ctx.date).mlLink;
  ctx.edit("ML coding problem", [
    field("Problem link", input("link", current, { type: "url", placeholder: "https://…" })),
    external("Open Deep-ML", links[1][1], "inline-link"),
  ], (values) => {
    ctx.checkUrl(values.link);
    ctx.day().mlLink = values.link;
    const habits = ctx.day().habits ??= {};
    habits.ml = (habits.ml || 0) + habit.increment;
  }, { submit: "Log problem", feedback: "ml" });
}
function habitOptions(ctx, habit) {
  const value = dailyValue(ctx.w, habit.id, ctx.date);
  const done = complete(ctx.w, habit, ctx.date);
  switch (habit.id) {
    case "paper": {
      const recent = ctx.w.reading.findLast((item) => item.date === ctx.date);
      const total = ctx.w.reading.filter((item) => item.date >= monday(ctx.date) && item.date <= ctx.date).length;
      return {
        action: () => readingForm(ctx, recent),
        detail: total ? total + " this week" : "Log a read",
      };
    }
    case "book":
      return { action: () => ctx.bookPages(), detail: value ? value + " pages" : "Log pages",
        state: { finished: ctx.w.books.some(({ status }) => status === "Finished") } };
    case "journal":
      return { action: () => journalForm(ctx), detail: done ? "Entry saved" : "Write a line" };
    case "ml":
      return { action: () => mlForm(ctx, habit), detail: value ? value + " logged" : "Log a problem" };
    default: {
      const check = habit.type === "check";
      return {
        press: check ? done : null,
        action: () => check ? ctx.setHabit(habit.id, done ? 0 : habit.target, { id: habit.id, undo: done })
          : ctx.bump(habit.id, habit.increment, { id: habit.id }),
        detail: check ? done ? "Done" : habit.id === "exercise" ? "Move today" : habit.id === "project" ? "Focus block" : "" : value + " / " + habit.target,
      };
    }
  }
}
function personalTask(ctx, item) {
  ctx.edit(item ? "Edit task" : "Add task", [
    field("Task", input("title", item?.title, { required: true, placeholder: "What needs doing?" })),
    field("Date", input("date", item?.date || ctx.date, { type: "date", required: true })),
  ], values => {
    const entry = { title: requireText(values.title), date: values.date };
    if (item) Object.assign(item, entry);
    else ctx.w.tasks.push({ id: uid(), done: false, ...entry });
  });
}
function dayRing(ctx,weekly,habits,tasks,growing) {
  const {hits,total,percent}=dayProgress(habits,tasks,ctx.w,ctx.date);
  const dial=document.createElementNS("http://www.w3.org/2000/svg","svg");
  dial.setAttribute("viewBox","0 0 108 108");
  dial.setAttribute("aria-hidden","true");
  dial.innerHTML='<defs><linearGradient id="apricot" x2="1" y2="1"><stop stop-color="#ffb542"/><stop offset="1" stop-color="#fa542f"/></linearGradient></defs>'+
    '<g transform="rotate(-90 54 54)" fill="none" stroke-width="10"><circle cx="54" cy="54" r="47" stroke="var(--surface-quiet)"/>'+
    '<circle class="day-arc" pathLength="100" cx="54" cy="54" r="47" stroke="url(#apricot)" stroke-dasharray="100" stroke-dashoffset="'+(100-percent)+'" stroke-linecap="round" data-percent="'+percent+'"/></g>';
  const detail=()=>{
    ctx.edit("Your day",[
      el("p",{},hits+" of "+total+" complete · "+percent+"%"),
      sub("Your active habits and up to three required tasks count once each. Study still counts during a break."),
      weekRings(ctx,weekly),
      row("Level "+growing.level,growing.xp+" XP · "+growing.next+" to the next level",object("week")),
      sub("10 XP per habit goal and 5 per personal or timed study task. Level 2 adds a sailboat. Level 3 brings fireflies."),
      nav("Garden and trophies","habits","button","trophy"),nav("Insights","insights","button","insights")
    ],null,{focus:false});
  };
  return el("section",{class:"surface today-ring"},
    button([el("span",{class:"dial"},dial,el("span",{class:"ring-number"},percent+"%")),
      el("span",{class:"ring-notes"},el("strong",{},percent===100?"Day complete":"Day ring"),el("span",{class:"day-left"},(total-hits)+" left"),el("small",{},dateLabel(ctx.date))),
      icon("next")],detail,{cls:"ring-open",attrs:{"data-keep":"ring"}}),
    button(["Tired day",el("span",{class:"switch"})],()=>ctx.toggleTired(),{cls:"rest-toggle",attrs:{"aria-pressed":!!ctx.w.days[ctx.date]?.tired,"data-keep":"tired"}}));
}

function taskRow(ctx,item,upcoming=false) {
  const {title,label} = taskLabel(item);
  const check = el("input", {type:"checkbox", checked:item.done,
    attrs:{"aria-label":item.text, "data-keep":"task-"+item.id},
    on:{change:event=>{
      const value = event.target.checked;
      if (item.personal) ctx.mutate(()=>{item.personal.done=value;});
      else study.tickStudy(item.check,value);
    }}});
  const open = () => item.personal ? personalTask(ctx,item.personal) : ctx.edit("Study task",
    [p(item.text),item.minutes>0 && sub(minutesLabel(item.minutes)),nav("Open plan","study","button","study")],null);
  const duration = item.minutes>0 ? minutesLabel(item.minutes) : "";
  return el("div",{class:"desk-task"+(upcoming?" focus-row":""),
    attrs:{"data-task":item.id}}, check,
    button([el("span",{},title),el("small",{},upcoming?duration:[label,duration].filter(Boolean).join(" · "))],
      open,{cls:"task-info",attrs:{title:item.text,"aria-label":item.text}}));
}

function nextPanel(ctx,daily) {
  const {date,w}=ctx;
  const names={exercise:"Exercise",phone:"Phone-free start",paper:"Read a paper or blog",book:"Read a book",ml:"ML coding",project:"Project time",journal:"Write a journal entry",sleep:"Wind down for sleep"};
  const defaults=new Map(defaultHabits().map(h=>[h.id,h.name]));
  return el("section",{class:"surface next-panel"},
    el("header",{class:"surface-head"},el("h2",{},"Up next"),iconButton("View routine","routine",()=>openTimeline(ctx))),
    !daily.queue.length && el("div",{class:"caught-up"},object(daily.done?"trophy":"flower"),
      el("div",{},el("strong",{},daily.done?"That’s a wrap.":"A clear stretch."),
        sub(daily.done?"Enjoy the rest of your day.":daily.paused?"Your study tasks will return after this block.":"Check the day ring for what’s left."))),
    daily.queue.map(({habit:h,task,time})=>{
      if(task) return taskRow(ctx,task,true);
      const {id}=h;
      const name=defaults.get(id)===h.name?names[id]:h.name;
      const clock=[Math.floor(time/60)%24,time%60].map(n=>String(n).padStart(2,"0")).join(":");
      const hint=h.type==="check"?clock:dailyValue(w,id,date)+" / "+h.target;
      const {action,press}=habitOptions(ctx,h);
      return tint(button([object(id),el("span",{class:"next-name"},name),
        el("small",{},hint), icon(press===undefined?"next":"circle")],action,
        {cls:"focus-row",attrs:{"data-toy":id,"data-target":id,"data-keep":"toy-"+id,
          "aria-pressed":press,title:name}}),w.settings,id);
    }));
}

function taskSection(ctx,daily,personal) {
  const {rows,visible,paused}=daily;
  const other=personal.filter(t=>!visible.includes(t));
  const list = () => ctx.edit("Personal tasks",other.map(t=>row(t.text,"",
    iconButton("Edit "+t.text,"edit",()=>personalTask(ctx,t.personal)),
    checked(t.done?"Done":"Open",t.done,value=>ctx.mutate(()=>{t.personal.done=value;}),t.id))),null);
  const header=el("header",{class:"shelf-head"},el("h2",{},"Tasks"),
    actions(other.length>0&&iconButton("Other personal tasks","notes",list),
      iconButton("Add task","plus",()=>personalTask(ctx))));
  const message=paused ? "Study is paused for this block." : visible.length?"Your tasks are in Up next.":"No tasks scheduled.";
  return el("section",{class:"day-rail"},header,
    el("div",{class:"surface task-ledger"},rows.length?rows.map(t=>taskRow(ctx,t)):
      el("div",{class:"tasks-quiet"},object(paused?"book":"task"),el("div",{},el("strong",{},message),
        nav("Open plan","study","section-link","next")))));
}

export function todayPage(ctx) {
  const {w,date}=ctx;
  const personal=personalTasks(w,date);
  const daily=homeFocus(w,date,[...personal,...study.todayStudy(date)],new Date());
  const {habits,waiting,checkedOff}=daily;
  const completed=study.completedStudy();
  const weekly=weeklyHours(w,date,completed);
  const growing=growth(w,date,completed);
  const big=habits.filter(h=>h.id==="water"||h.id==="dsa").map(h=>h.id==="water"?waterToy(ctx,h):challengeToy(ctx,h));
  const renderHabit=h=>smallToy(ctx,h,habitOptions(ctx,h));
  return el("div",{class:"day-page"},
    el("h1",{class:"sr-only"},"Today"),
    el("div",{class:"focus-layout"},
      el("div",{class:"focus-first"},
        horizon(ctx,()=>openTimeline(ctx),growing,daily.done),
        nextPanel(ctx,daily),dayRing(ctx,weekly,habits,daily.visible,growing)),
      big.length>0&&el("div",{class:"feature-grid"},big)),
    el("div",{class:"day-spread"},
      el("section",{class:"habit-shelf"},
        el("header",{class:"shelf-head"},el("h2",{},"Habits"),iconLink("Manage habits","habits","settings")),
        waiting.length>0&&el("div",{class:"toy-shelf"},waiting.map(renderHabit)),
        checkedOff.length>0&&el("div",{class:"done-shelf"},el("strong",{},icon("check"),"Done today"),checkedOff.map(renderHabit)),
        !habits.length&&empty("Start with one small habit.",nav("Choose habits","habits","button","habits")),
        habits.length>0&&!waiting.length&&!checkedOff.length&&sub("Your remaining habits are above.")),
      taskSection(ctx,daily,personal)),
    w.tasks.some(t=>t.date!==date)&&el("details",{class:"more-tasks"},el("summary",{},"Personal tasks on other dates"),
      w.tasks.filter(t=>t.date!==date).map(t=>row(t.title,t.date,button("Edit",()=>personalTask(ctx,t)),
        checked(t.done?"Done":"Open",t.done,x=>ctx.mutate(()=>{t.done=x;}),t.id)))),
    el("nav",{class:"desk-links",attrs:{"aria-label":"Quick links"}},links.map(([name,link])=>external(name,link,"desk-link"))));
}

function heatmap(ctx, habit) {
  const date = ctx.date;
  const end = shift(monday(date), 6);
  function showHistory(event) {
    const chosen = event.target.closest("[data-day]")?.dataset.day || date;
    const calendar = input("day", chosen, { type: "date", max: date });
    const days = el("div", { class: "history-week", attrs: { "aria-live": "polite" } });
    function update() {
      if (!calendar.value || !calendar.validity.valid) return;
      const last = shift(monday(calendar.value), 6);
      days.replaceChildren(...span(last, 7).filter(key => key <= date).map(key => {
        const value = dailyValue(ctx.w, habit.id, key);
        const done = complete(ctx.w, habit, key);
        const label = done ? "Done" : excused(ctx.w, habit, key) ? "Rest" : value ? "Partial" : "No entry";
        const detail = habit.type === "count" ? [value, habit.unit].join(" ") : "";
        const line = row(dateLabel(key), detail, badge(label, done));
        if (key === calendar.value) line.setAttribute("aria-current", "date");
        return line;
      }));
    }
    calendar.addEventListener("change", update);
    update();
    ctx.edit(habit.name + " history", [field("Week containing", calendar), days], null, { focus: false });
  }
  return button(el("span", { class: "heat" }, span(end, 140).map((key) => {
    const level = key > date ? "future" : !tracked(ctx.w, habit, key) ? "untracked" : complete(ctx.w, habit, key) ? "done" :
      excused(ctx.w, habit, key) ? "rest" : dailyValue(ctx.w, habit.id, key) ? "partial" : "none";
    return el("i", { title: key + " · " + level, attrs: { "data-day": key, "data-level": level, "data-grid-today": key === date ? "" : null, "aria-hidden": "true" } });
  })), showHistory, { cls: "heat-wrap", attrs: { "aria-label": "Open " + habit.name + " history by week" } });
}
function habitForm(ctx, habit) {
  const builtin = Boolean(habit && habit.since === undefined);
  const typeControl = habit && builtin ? input("type", habit.type, { type: "hidden" }) : field("Type", select("type", [["check", "Checkbox"], ["count", "Counter"]], habit?.type || "check"));
  ctx.edit(habit ? "Edit habit" : "Add habit", [
    field("Name", input("name", habit?.name, { required: true })),
    typeControl,
    el("div", { class: "form-grid" }, field("Daily target", input("target", habit?.target || 1, { type: "number", min: 1, max: 100000, required: true })),
      field("Amount added per tap", input("increment", habit?.increment || 1, { type: "number", min: 1, max: 100000, required: true }))),
    field("Widget colour", select("colour", [["", "Automatic"], ...Object.keys(colours).map((name) => [name, name[0].toUpperCase() + name.slice(1)])], habit ? ctx.w.settings.habitColours?.[habit.id] || "" : "")),
    field("Unit (optional)", input("unit", habit?.unit, { placeholder: "pages, ml, minutes…" })),
    el("label", { class: "check-label" }, input("optional", "", { type: "checkbox", checked: Boolean(habit?.optional) }), "Optional on tired days"),
  ], (values) => {
    const count = values.type === "count";
    const fields = { name: requireText(values.name), type: values.type, target: count ? Number(values.target) : 1,
      increment: count ? Number(values.increment) : 1, unit: values.unit, optional: Object.hasOwn(values, "optional") };
    const key = habit?.id || uid();
    if (habit) Object.assign(habit, fields);
    else ctx.w.habits.push({ id: key, since: ctx.date, archived: false, ...fields });
    const palette = ctx.w.settings.habitColours ??= {};
    if (Object.hasOwn(colours, values.colour)) palette[key] = values.colour;
    else delete palette[key];
  });
}
export function habitsPage(ctx) {
  const live = ctx.w.habits.filter((habit) => !habit.archived);
  const retired = ctx.w.habits.filter((habit) => habit.archived);
  const move = (habit, direction) => ctx.mutate(() => {
    const i = ctx.w.habits.indexOf(habit);
    const next = ctx.w.habits.indexOf(live[live.indexOf(habit) + direction]);
    [ctx.w.habits[i], ctx.w.habits[next]] = [ctx.w.habits[next], ctx.w.habits[i]];
  });
  return el("div", {},
    heading("Habits", live.filter(h=>complete(ctx.w,h,ctx.date)).length+" of "+live.filter(h=>!excused(ctx.w,h,ctx.date)||complete(ctx.w,h,ctx.date)).length+" complete today", button("Add habit", () => habitForm(ctx), { glyph: "plus", cls: "primary" })),
    awards(ctx,study.completedStudy()),
    el("div", { class: "split habit-cards" }, live.map((habit, i) => {
      const value = dailyValue(ctx.w, habit.id, ctx.date);
      const total = streak(ctx.w, habit, ctx.date);
      const status = excused(ctx.w, habit, ctx.date) ? "Rest day" : complete(ctx.w, habit, ctx.date) ? "Complete" : "Today";
      return tint(el("article", { class: "surface habit-profile" }, el("header", { class: "surface-head" },
        el("div", {}, el("h2", {}, habit.name), el("span",{class:"habit-chain",style:"--fire:"+Math.min(1.4,.74+.064*total)},object("fire"),total+(total===1?" day":" days")+(ctx.w.days[ctx.date]?.tired?" · Frozen":""))),
        habitArt(habit.id, { done: complete(ctx.w, habit, ctx.date), ratio: value / habit.target })),
        badge(status, status === "Complete"),
        heatmap(ctx, habit), el("p", { class: "heat-key" }, "20 weeks", el("span", {}, "Tap for daily totals")),
        actions(habit.type === "check"
          ? checked("Done today", Boolean(value), (enabled) => ctx.setHabit(habit.id, Number(enabled)), "habit-" + habit.id)
          : el("span", {}, value + " / " + habit.target + (habit.unit ? " " + habit.unit : "")),
        habit.id === "dsa" ? [button("+1 solved", () => ctx.quickDsa()), solveControls(ctx,value)] :
          habit.id === "paper" ? button("Log reading", () => readingForm(ctx)) :
          habit.id === "book" ? iconButton("Log pages", "book", () => ctx.bookPages()) :
          habit.type === "count" && button("+" + habit.increment, () => ctx.bump(habit.id, habit.increment))),
        el("details", {class:"habit-tools"}, el("summary",{}, "Manage"), actions(iconButton("Edit " + habit.name, "edit", () => habitForm(ctx, habit)),
          iconButton("Move " + habit.name + " up", "up", () => move(habit, -1), { disabled: i === 0 }),
          iconButton("Move " + habit.name + " down", "down", () => move(habit, 1), { disabled: i === live.length - 1 }),
          button("Archive", () => ctx.mutate(() => { habit.archived = true; }))))), ctx.w.settings, habit.id);
    })),
    retired.length > 0 && el("details", { class: "timeline-more" }, el("summary", {}, "Archived habits"),
      retired.map((habit) => row(habit.name, "", button("Restore", () => ctx.mutate(() => { habit.archived = false; }))))));
}
function routineBlockForm(ctx, template, block) {
  ctx.edit(block ? "Edit routine block" : "Add routine block", [
    field("Block", input("title", block?.title, { required: true })),
    el("div", { class: "form-grid" }, field("Start", input("start", block?.start, { type: "time", required: true })),
      field("End", input("end", block?.end, { type: "time", required: true }))),
    field("Study category", select("category", [["", "None"], ...Object.entries(CATEGORIES)], block?.category || "")),
    el("label", { class: "check-label" }, input("optional", "", { type: "checkbox", checked: Boolean(block?.optional) }), "Optional on tired days"),
  ], (values) => {
    if (values.start === values.end) throw new Error("Use different start and end times.");
    const fields = { ...values, title: requireText(values.title), optional: Object.hasOwn(values, "optional") };
    if (block) Object.assign(block, fields);
    else ctx.w.routines[template].push({ id: uid(), ...fields });
  });
}
export function routinePage(ctx) {
  const template = Object.hasOwn(templates, ctx.part) ? ctx.part : routineFor(ctx.w, ctx.date).key;
  const { settings } = ctx.w;
  const settingsForm = el("form", { class: "stack", on: { submit(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    ctx.mutate(() => { settings.commitStart = values.get("start"); settings.switchDate = values.get("switch"); });
    ctx.say("Routine dates saved.");
  } } },
  field("Commit45 start date", input("start", settings.commitStart, { type: "date" })),
  field("Switch the morning DSA block to projects", input("switch", settings.switchDate, { type: "date" })),
  sub(settings.commitStart ? "Automatic switch on " + dateLabel(shift(settings.commitStart, 45)) + " unless you set a different date." : "The DSA block switches automatically after day 45 once you set a start date."),
  actions(button("Save dates", null, { type: "submit", cls: "primary" })));
  return el("div", {}, heading("Routine", "Edit the schedule for each kind of day."),
    el("div", { class: "tabs", attrs: { "aria-label": "Day templates" } }, Object.entries(templates).map(([key, title]) =>
      button(title, () => { location.hash = "routine/" + key; }, { attrs: { "aria-pressed": key === template } }))),
    el("div", { class: "split" },
      panel(templates[template], orderedBlocks(ctx.w.routines[template]).map((block) =>
        row(block.title, block.start + "–" + block.end + (block.optional ? " · Optional" : ""),
          actions(button("Edit", () => routineBlockForm(ctx, template, block),
            { attrs: { "aria-label": "Edit " + block.title } }),
          button("Remove", () => ctx.confirm("Remove this block?", block.title, () => {
            ctx.w.routines[template] = ctx.w.routines[template].filter((item) => item.id !== block.id);
          }))))),
      button("Add block", () => routineBlockForm(ctx, template), { glyph: "plus" })),
      panel("Commit45 dates", settingsForm)));
}
