export const TARGET_MINUTES = 25 * 60;
export const CATEGORIES = { dsa: "DSA", papers: "Papers", ml: "ML coding", projects: "Projects", learning: "Self-learning" };
const dayMs = 86_400_000;
const dateFormat = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const dateKey = (date) => date.toISOString().slice(0, 10);
const dayAt = (date) => new Date(date + "T00:00:00Z");
export const shift = (date, days) => dateKey(new Date(+dayAt(date) + days * dayMs));
export const span = (end, count) => Array.from({ length: count }, (_, i) => shift(end, i + 1 - count));
export const monday = (date) => shift(date, -((dayAt(date).getUTCDay() + 6) % 7));
export const dateLabel = (date) => dateFormat.format(dayAt(date));
export const validDate = (v) => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(+dayAt(v)) && dateKey(dayAt(v)) === v;
export const today = (now = new Date()) =>
  [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
export const uid = () => crypto.randomUUID();
export const tags = (value) => [...new Set(value.split(",").map((tag) => tag.trim()).filter(Boolean))];
export function minutesLabel(minutes) {
  const hours = Math.floor(minutes / 60);
  return [hours ? hours + "h" : "", minutes % 60 ? minutes % 60 + "m" : ""].filter(Boolean).join(" ") || "0m";
}
const rows = (template, entries) => entries.map(([start, end, title, category, optional], i) => ({
  id: template + i, start, end, title, category: category || "", optional: Boolean(optional),
}));
export function defaultRoutines() {
  return {
    weekday: rows("w", [
      ["07:00", "07:10", "Wake and water"], ["07:10", "07:50", "Exercise"], ["07:50", "08:15", "Shower and breakfast"],
      ["08:15", "09:45", "DSA · Commit45", "dsa"], ["09:45", "10:00", "Plan the day and pick a paper"],
      ["10:00", "10:30", "Get ready"], ["10:30", "11:30", "Commute and paper", "papers"],
      ["11:30", "20:30", "Office · lunch walk"], ["20:30", "21:30", "Commute and book"], ["21:30", "22:00", "Dinner"],
      ["22:00", "22:40", "ML coding", "ml"], ["22:40", "23:30", "Projects or self-learning", "projects", true],
      ["23:30", "00:10", "Free time"], ["00:10", "00:30", "Wind down · journal and pick DSA problems"], ["00:30", "07:00", "Sleep"],
    ]),
    saturday: rows("s", [
      ["08:00", "08:15", "Wake"], ["08:15", "09:00", "Exercise"], ["09:15", "10:45", "DSA · Commit45", "dsa"],
      ["10:45", "11:25", "Paper", "papers"], ["11:30", "20:30", "Work from home"], ["20:30", "21:30", "Dinner"],
      ["21:30", "22:10", "One ML problem", "ml"], ["22:10", "00:30", "Free time"],
    ]),
    sunday: rows("u", [
      ["08:30", "09:30", "Wake and slow morning"], ["09:30", "11:00", "DSA · Commit45", "dsa"], ["11:00", "13:00", "Long walk or sport"],
      ["14:00", "17:00", "Project block", "projects", true], ["17:00", "17:30", "Weekly review"],
      ["17:30", "23:30", "Free time"], ["23:30", "08:30", "Sleep"],
    ]),
  };
}
export function defaultHabits() {
  return [
    ["water", "Water", "count", 2000, 250, "ml"], ["exercise", "Exercise", "check", 1, 1, ""],
    ["dsa", "Commit45", "count", 3, 1, "problems"], ["paper", "Paper or blog", "count", 1, 1, "reads"],
    ["ml", "ML coding", "count", 1, 1, "problems"], ["book", "Read a book", "count", 1, 1, "pages"],
    ["project", "Project block", "check", 1, 1, "", true], ["phone", "Phone-free first 10 min", "check", 1, 1, ""],
    ["journal", "Journal", "check", 1, 1, ""], ["sleep", "Asleep by 12:30 AM", "check", 1, 1, ""],
  ].map(([id, name, type, target, increment, unit, optional]) => ({ id, name, type, target, increment, unit, optional: Boolean(optional), archived: false }));
}
export function projectsFromPlan(plan) {
  if (!plan) return [];
  const topic = text => typeof text === "string" ? text.split(" · ")[0].trim() : "";
  const groups = new Set(plan.projects.map(group => topic(group.title)));
  const names = new Set(plan.tasks.filter(task => task.kind === "BUILD")
    .map(task => topic(task.text)).filter(name => name && groups.has(name)));
  return [...names].map((name, i) => ({
    id: "project-" + i, name, status: "Active", next: "", links: [], log: [],
  }));
}

export function guideName(plan) {
  const firstDay = plan?.deadlines.find(event => typeof event.short === "string" && / day 1\b/i.test(event.short));
  const name = firstDay?.short.split(/ day 1\b/i)[0].trim();
  return (name && name.length <= 32 ? name : "Evals") + " prep";
}

export function fresh(date = today()) {
  return {
    created: date, settings: { theme: "system", commitStart: "", switchDate: "", lastExport: "" },
    habits: defaultHabits(), routines: defaultRoutines(),
    days: {}, reading: [], books: [], pages: [], dsa: [], goals: [], notes: [], vision: [],
    projects: [],
    time: [], guide: {}, reviews: {},
  };
}
export const entryFor = (workspace, day) => workspace.days[day] ?? {};
export function dailyValue(workspace, habit, day) {
  const entry = entryFor(workspace, day);
  const amount = entry.habits?.[habit] ?? 0;
  if (habit === "dsa") return Math.max(0, amount + workspace.dsa.filter((item) => item.date === day && item.solved).length);
  if (habit === "paper") return Math.max(0, amount + workspace.reading.filter((item) => item.date === day).length);
  if (habit === "book") return Math.max(0, amount + workspace.pages.filter((item) => item.date === day).reduce((sum, item) => sum + item.pages, 0));
  if (habit === "journal") return Number(Boolean(entry.journal?.trim() || amount));
  return Math.max(0, amount);
}
export const waterTotal = (workspace, day) => dailyValue(workspace, "water", day);
export const complete = (workspace, habit, date) => dailyValue(workspace, habit.id, date) >= habit.target;
export const excused = (workspace, habit, date) => habit.optional && Boolean(entryFor(workspace, date).tired);
export const tracked = (workspace, habit, date) => date >= (habit.since || workspace.created)
  && (habit.id !== "dsa" || date >= (workspace.settings.commitStart || workspace.created));
export function streak(workspace, habit, date) {
  let total = 0;
  for (let key = date; tracked(workspace, habit, key); key = shift(key, -1)) {
    if (complete(workspace, habit, key)) total++;
    else if (key !== date && !workspace.days[key]?.tired) break;
  }
  return total;
}
export function habitScore(workspace, dates) {
  let hits = 0, target = 0;
  for (const date of dates) {
    for (const habit of workspace.habits) {
      if (habit.archived || !tracked(workspace, habit, date) || excused(workspace, habit, date) && !complete(workspace, habit, date)) continue;
      target++;
      hits += Number(complete(workspace, habit, date));
    }
  }
  return { hits, target, percent: target ? Math.round(100 * hits / target) : 0 };
}
export function commitDay(start, date) {
  if (!validDate(start) || date < start) return 0;
  return Math.min(45, Math.round((dayAt(date) - dayAt(start)) / dayMs) + 1);
}
export function routineFor(workspace, date, { includeOptional = false } = {}) {
  const weekday = dayAt(date).getUTCDay();
  const key = weekday === 0 ? "sunday" : weekday === 6 ? "saturday" : "weekday";
  const switchDate = workspace.settings.switchDate || (workspace.settings.commitStart ? shift(workspace.settings.commitStart, 45) : "");
  const blocks = workspace.routines[key].flatMap((item) => {
    if (!includeOptional && item.optional && entryFor(workspace, date).tired) return [];
    return [switchDate && date >= switchDate && item.category === "dsa"
      ? { ...item, title: "Morning project block", category: "projects" } : item];
  });
  return { key, blocks };
}
export const clockMinutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
export function orderedBlocks(blocks) {
  const anchor = Math.min(...blocks.map(({ start }) => clockMinutes(start) >= 240 ? clockMinutes(start) : 1440), 1440);
  const offset = (block) => (clockMinutes(block.start) - anchor + 1440) % 1440;
  return [...blocks].sort((a, b) => offset(a) - offset(b));
}
export function activeBlock(blocks, minute, carried = false) {
  return blocks.find(({ start, end }) => {
    const from = clockMinutes(start);
    const to = clockMinutes(end);
    if (from === to) return false;
    if (carried) return (to < from && minute < to) || (from < 240 && minute >= from && minute < to);
    return to < from ? minute >= from : minute >= from && minute < to && from >= 240;
  });
}
export function weeklyHours(workspace, date, study = []) {
  const start = monday(date);
  const end = shift(start, 6);
  const split = Object.fromEntries(Object.keys(CATEGORIES).map((key) => [key, 0]));
  for (const { category, minutes, date } of [...workspace.time, ...study]) {
    if (Object.hasOwn(split, category) && date >= start && date <= end) split[category] += minutes;
  }
  return { start, end, split, total: Object.values(split).reduce((sum, value) => sum + value, 0) };
}
export function studyCategory(task) {
  if (task.kind === "DSA") return "dsa";
  if (task.kind === "BUILD") return "projects";
  if (task.kind === "SOLVE") return "ml";
  if (task.kind === "LEARN" || task.kind === "REVIEW" || task.kind === "REDO") return "learning";
  return "";
}
export function linksIn(body) {
  return [...body.matchAll(/\[\[([^\]\n]+)\]\]/g)].map((match) => match[1].trim());
}
export function search(workspace, query, extra = []) {
  const terms = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const lists = [
    ...workspace.notes.map((item) => ({ ...item, label: "Note", route: "notes", name: item.title, detail: item.body })),
    ...workspace.reading.map((item) => ({ ...item, label: "Reading", route: "reading", name: item.title, detail: item.takeaway })),
    ...workspace.dsa.map((item) => ({ ...item, label: "DSA", route: "dsa", detail: item.note })),
    ...workspace.books.map(book => ({ ...book, label: "Book", route: "reading", name: book.title, detail: book.status })),
    ...workspace.goals.map(goal => ({ ...goal, label: "Goal", route: "goals", name: goal.title, detail: goal.period + " " + goal.target })),
    ...workspace.projects.map(project => ({ ...project, label: "Project", route: "projects", detail: [project.next, project.status, ...project.links, ...project.log.map(row => row.text)].join(" ") })),
    ...workspace.habits.map(habit => ({ ...habit, label: "Habit", route: "habits", detail: habit.unit })),
    ...workspace.vision.map(tile => ({ ...tile, label: "Vision", route: "vision", name: tile.text || tile.theme, detail: tile.theme + " " + tile.url })),
    ...workspace.time.map(log => ({ ...log, id: log.date, label: "Time", route: "insights", name: log.label || CATEGORIES[log.category], detail: log.category })),
    ...Object.entries(workspace.routines).flatMap(([id, blocks]) => blocks.map(block => ({ id, label: "Routine", route: "routine", name: block.title, detail: [id,block.start,block.end].join(" ") }))),
    ...Object.entries(workspace.days).flatMap(([date, entry]) => [
      entry.journal && { id: date, label: "Journal", route: "notes", name: entry.journal, date },
      entry.mlLink && { id: date, label: "ML coding", route: "notes", name: entry.mlLink, date },
    ].filter(Boolean)),
    ...Object.entries(workspace.reviews).map(([date, review]) => ({ id: date, label: "Review", name: "Week of " + date,
      route: "review", date, detail: [review.wins, review.slipped, ...review.priorities].join(" ") })),
    ...(workspace.tasks || []).map(t => ({ ...t, label: "Task", route: "today", name: t.title })),
    ...extra,
  ];
  return lists.filter((item) => {
    const content = [item.name, item.detail, item.link, item.topic, item.difficulty, item.date, item.label, ...(item.tags || [])].join(" ").toLowerCase();
    return terms.every((term) => content.includes(term));
  }).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
}
export function exportDue(workspace, date) {
  return shift(workspace.settings.lastExport || workspace.created, 7) <= date;
}
