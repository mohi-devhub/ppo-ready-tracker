import { projectsFromPlan, fresh, validDate, CATEGORIES } from "./model.mjs";

const database = "life-os";
const legacyPlan = "study-tracker:device-plan:v1";
const progressKey = /^study-tracker:(.+):v1$/;
const object = (value) => !!value && typeof value === "object" && !Array.isArray(value);
const listOf = (value, accept) => Array.isArray(value) && value.every(accept);
const ready = (transaction) => new Promise((resolve, reject) => {
  transaction.oncomplete = () => resolve();
  transaction.onerror = () => reject(transaction.error);
  transaction.onabort = () => reject(transaction.error);
});
const result = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
export function parsePlan(value) {
  if (!object(value) || typeof value.id !== "string" || !value.id || value.id.length > 100
      || typeof value.title !== "string" || !value.title || value.title.length > 100
      || !validDate(value.start) || !validDate(value.end) || value.start > value.end
      || !["days", "tasks", "deadlines", "weeks", "sets", "projects", "phases", "rules", "sources"]
        .every((key) => listOf(value[key], object))
      || !object(value.after) || !["parked", "pitches", "tracks"].every((key) => Array.isArray(value.after[key]))) {
    throw new Error("Choose a valid study plan.");
  }
  const dates = new Set(value.days.map(({ date }) => date));
  const range = (date) => dates.has(date);
  const items = [...value.tasks, ...value.deadlines, ...value.projects.flatMap((group) => group.gates || []),
    ...value.after.parked, ...value.after.pitches, ...(value.archivedTasks || []), ...(value.after.retiredItems || [])];
  if (!dates.has(value.start) || !dates.has(value.end) || dates.size !== value.days.length
      || ![...dates].every(validDate) || !value.tasks.every((task) => range(task.date) && typeof task.text === "string")
      || !value.deadlines.every((item) => listOf(item.dates, range))
      || !value.weeks.length || !value.sets.length
      || !value.projects.every((group) => listOf(group.gates, object))
      || !items.every((item) => object(item) && typeof item.id === "string")
      || new Set(items.map(({ id }) => id)).size !== items.length) {
    throw new Error("The plan has missing dates or invalid item IDs.");
  }
  return value;
}
export function parseProgress(value) {
  return object(value) && value.version === 1 && typeof value.plan === "string" && object(value.progress)
    && ["checked", "dismissed", "added"].every((key) => Array.isArray(value.progress[key]))
    && ["day", "edits"].every((key) => object(value.progress[key]))
    && typeof value.progress.afterNotes === "string" && ["system", "light", "dark"].includes(value.progress.theme);
}
export function legacySnapshot(storage) {
  const raw = {};
  for (let i = 0; i < (storage?.length || 0); i++) {
    const key = storage.key(i);
    if (key === legacyPlan || progressKey.test(key)) raw[key] = storage.getItem(key);
  }
  return raw;
}
export function migrate(raw, date) {
  const tracker = { plan: null, progress: {} };
  const workspace = fresh(date);
  for (const [key, value] of Object.entries(raw)) {
    try {
      const record = JSON.parse(value);
      if (key === legacyPlan) tracker.plan = parsePlan(record);
      else if (parseProgress(record)) tracker.progress[record.plan] = record;
    } catch { /* The original snapshot remains available even if a field could not be read. */ }
  }
  workspace.projects = projectsFromPlan(tracker.plan);
  const active = tracker.progress[tracker.plan?.id] ?? Object.values(tracker.progress)[0];
  if (active) workspace.settings.theme = active.progress.theme;
  return { workspace, tracker };
}
export const validImage = (value) => typeof value === "string" && /^data:image\/(?:jpeg|png|webp);base64,[\w+/=]+$/.test(value);
const string = (value) => typeof value === "string";
const nonnegative = (value) => Number.isFinite(value) && value >= 0;
const id = (value) => object(value) && string(value.id) && value.id.length > 0;
const tagged = (value) => listOf(value.tags, string);
const time = (value) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
function unique(value, accept) {
  return listOf(value, (item) => id(item) && accept(item)) && new Set(value.map(({ id }) => id)).size === value.length;
}
function validateWorkspace(w) {
  if (!object(w) || (w.tasks !== undefined && !unique(w.tasks, x => validDate(x.date) && string(x.title) && typeof x.done === "boolean"))
      || (w.resources !== undefined && (!object(w.resources) || !Object.values(w.resources).every(x => typeof x === "boolean")))
      || !validDate(w.created) || !object(w.settings) || !object(w.days) || !object(w.routines)
      || !object(w.guide) || !object(w.reviews) || !["system", "light", "dark"].includes(w.settings.theme)
      || !["commitStart", "switchDate", "lastExport"].every((key) => w.settings[key] === "" || validDate(w.settings[key]))
      || !unique(w.habits, (x) => string(x.name) && ["check", "count"].includes(x.type)
        && x.target > 0 && x.increment > 0 && string(x.unit) && (!x.since || validDate(x.since)))
      || !["weekday", "saturday", "sunday"].every((key) => unique(w.routines[key], (x) => time(x.start) && time(x.end) && string(x.title)))
      || !unique(w.time, (x) => validDate(x.date) && nonnegative(x.minutes) && Object.hasOwn(CATEGORIES, x.category))
      || !unique(w.notes, (x) => string(x.title) && string(x.body) && validDate(x.date) && tagged(x))
      || !unique(w.reading, (x) => string(x.title) && string(x.link) && string(x.takeaway) && validDate(x.date) && tagged(x))
      || !unique(w.books, (x) => string(x.title) && string(x.status))
      || !unique(w.pages, (x) => string(x.book) && validDate(x.date) && nonnegative(x.pages))
      || !unique(w.dsa, (x) => string(x.name) && string(x.link) && string(x.topic) && string(x.difficulty) && string(x.note) && validDate(x.date))
      || !unique(w.goals, (x) => string(x.title) && string(x.period) && nonnegative(x.progress) && listOf(x.projects, string) && listOf(x.habits, string))
      || !unique(w.projects, (x) => string(x.name) && string(x.status) && string(x.next) && listOf(x.links, string)
        && listOf(x.log, (y) => object(y) && validDate(y.date) && string(y.text)))
      || !unique(w.vision, (x) => string(x.theme) && string(x.text) && string(x.url))
      || !Object.entries(w.days).every(([key, value]) => validDate(key) && object(value)
        && (!value.habits || object(value.habits) && Object.values(value.habits).every(Number.isFinite))
        && (!value.journal || string(value.journal)) && (!value.mlLink || string(value.mlLink)))
      || !Object.entries(w.reviews).every(([key, value]) => validDate(key) && object(value)
        && string(value.wins) && string(value.slipped) && listOf(value.priorities, string))
      || !Object.values(w.guide).every((value) => typeof value === "boolean")) {
    throw new Error("This backup is missing valid workspace data.");
  }
  return w;
}
export function encodeBackup(workspace, tracker, media) {
  return JSON.stringify({ format: "life-os", version: 1, workspace, tracker, media });
}
export function decodeBackup(raw) {
  const record = JSON.parse(raw);
  if (!object(record) || record.format !== "life-os" || record.version !== 1) throw new Error("Choose a Life OS JSON backup.");
  const { workspace, tracker, media } = record;
  validateWorkspace(workspace);
  if (!object(tracker) || !object(tracker.progress) || !Object.entries(tracker.progress).every(([key, v]) => parseProgress(v) && key === v.plan)
      || !object(media) || !Object.values(media).every(validImage)) throw new Error("This backup is missing valid study or image data.");
  if (tracker.plan !== null) parsePlan(tracker.plan);
  return { workspace, tracker, media };
}
async function openDatabase() {
  const request = indexedDB.open(database, 1);
  request.onupgradeneeded = () => { request.result.createObjectStore("state"); };
  return result(request);
}
export function upgradeWorkspace(workspace) {
  return { tasks: [], resources: {}, ...workspace, schema: 2 };
}

export function snapshot(records, raw, date) {
  const previous = migrate(raw, date);
  const { workspace = previous.workspace, tracker = previous.tracker, media = {}, ...history } = records;
  return JSON.stringify({ format: "life-os", version: 1, workspace, tracker, media, legacy: raw, history });
}

export async function openStore(storage, date) {
  const db = await openDatabase();
  const raw = legacySnapshot(storage);
  const migration = db.transaction("state", "readwrite");
  const complete = ready(migration);
  const store = migration.objectStore("state");
  const current = await result(store.get("workspace"));
  if (current?.schema === 2 && !await result(store.count("before-polish"))) {
    const [workspace, tracker, media] = await Promise.all(["workspace","tracker","media"].map(key => result(store.get(key))));
    store.add(snapshot({ workspace, tracker, media }, raw, date), "before-polish");
  }
  if (current?.schema !== 2) {
    const [names, values] = await Promise.all([result(store.getAllKeys()), result(store.getAll())]);
    const records = Object.fromEntries(names.map((key, i) => [key, values[i]]));
    const initial = migrate(raw, date);
    if (!records["before-alpine"] && (names.length || Object.keys(raw).length)) {
      store.add(snapshot(records, raw, date), "before-alpine");
    }
    if (!records.tracker) store.add(initial.tracker, "tracker");
    if (!records["before-migration"] && Object.keys(raw).length) store.add({ date, raw }, "before-migration");
    store.put(upgradeWorkspace(current ?? initial.workspace), "workspace");
  }
  await complete;
  async function get(key) {
    return result(db.transaction("state").objectStore("state").get(key));
  }
  async function put(entries) {
    const tx = db.transaction("state", "readwrite");
    const done = ready(tx);
    for (const [key, value] of Object.entries(entries)) tx.objectStore("state").put(value, key);
    await done;
  }
  const has = async key => (await result(db.transaction("state").objectStore("state").count(key))) > 0;
  return { get, put, has };
}
