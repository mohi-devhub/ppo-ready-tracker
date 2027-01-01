import assert from "node:assert/strict";
import test from "node:test";
import { projectsFromPlan, guideName, activeBlock, commitDay, dailyValue, defaultHabits, exportDue, fresh, habitScore, linksIn, routineFor, search, shift,
  streak, studyCategory, waterTotal, weeklyHours } from "../model.mjs";
import { decodeBackup, encodeBackup, legacySnapshot, migrate, parsePlan } from "../storage.mjs";

const jan1 = "2027-01-01";
const jan4 = "2027-01-04";
const task = { id: "original-problem", date: jan1, kind: "SOLVE", text: "Existing solve", minutes: 30, set: "ml", problem: "problem-1" };
const plan = {
  id: "legacy", title: "Study plan", start: jan1, end: jan1, timeZone: "Asia/Kolkata",
  days: [{ date: jan1, status: "study" }], weeks: [{ start: jan1, end: jan1, number: 0 }],
  tasks: [task], deadlines: [], sets: [{ id: "ml", name: "ML", planned: 1, total: 1 }],
  projects: [], phases: [], rules: [], sources: [], after: { parked: [], pitches: [], tracks: [] },
};
const previous = {
  version: 1, plan: plan.id,
  progress: { checked: [task.id], dismissed: ["old"], day: { [jan1]: { felt: 3, note: "Keep my note" } },
    edits: { [task.id]: { text: "Edited solve" } }, added: [], afterNotes: "Keep this", theme: "dark" },
};

test("migration preserves the exact plan, checks, edits, dismissed items, journal and theme", () => {
  const entries = [["study-tracker:device-plan:v1", JSON.stringify(plan)], ["study-tracker:legacy:v1", JSON.stringify(previous)], ["other-app", "ignore"]];
  const storage = { length: entries.length, key: (i) => entries[i][0], getItem: (key) => Object.fromEntries(entries)[key] };
  const snapshot = legacySnapshot(storage);
  assert.equal(Object.keys(snapshot).length, 2);
  const { workspace, tracker } = migrate(snapshot, jan1);
  assert.deepEqual(tracker.plan, plan);
  assert.deepEqual(tracker.progress.legacy, previous);
  assert.equal(workspace.settings.theme, "dark");
  assert.equal(storage.getItem("study-tracker:legacy:v1"), JSON.stringify(previous));
});
test("streak skips an excused day, keeps a completed tired day, and today's pending check is allowed", () => {
  const w = fresh(jan1);
  const habit = defaultHabits().find(({ id }) => id === "project");
  w.days[jan1] = { habits: { project: 1 } };
  w.days[shift(jan1, 1)] = { tired: true };
  w.days[shift(jan1, 2)] = { tired: true, habits: { project: 1 } };
  assert.equal(streak(w, habit, jan4), 2);
  assert.equal(streak(w, habit, shift(jan4, 1)), 0);
  w.days[shift(jan1, 1)].tired = false;
  assert.equal(streak(w, habit, jan4), 1);
  assert.equal(habitScore(w, [shift(jan1, 2)]).hits, 1);
  w.days[shift(jan1, 1)].tired = true;
  assert.equal(habitScore(w, [shift(jan1, 1)]).target, 9);
});
test("water totals are measured in millilitres and per-date", () => {
  const w = fresh(jan1);
  w.days[jan1] = { habits: { water: 250 * 10 } };
  assert.equal(waterTotal(w, jan1), 2500);
  assert.equal(waterTotal(w, shift(jan1, 1)), 0);
  w.days[jan1].habits.water -= 250;
  assert.equal(waterTotal(w, jan1), 2250);
});
test("a Commit45 day uses calendar boundaries and caps at 45", () => {
  assert.equal(commitDay("", jan1), 0);
  assert.equal(commitDay(jan4, jan1), 0);
  assert.equal(commitDay(jan1, jan1), 1);
  assert.equal(commitDay(jan1, shift(jan1, 44)), 45);
  assert.equal(commitDay(jan1, shift(jan1, 45)), 45);
});
test("tired days hide optional blocks and Commit45 transitions on the next morning", () => {
  const w = fresh(jan1);
  w.settings.commitStart = jan1;
  w.days[jan4] = { tired: true };
  assert.equal(routineFor(w, jan4).blocks.some(({ optional }) => optional), false);
  assert.equal(routineFor(w, jan4, { includeOptional: true }).blocks.some(({ optional }) => optional), true);
  assert.equal(routineFor(w, shift(jan1, 44)).blocks.some(({ category }) => category === "dsa"), true);
  assert.equal(routineFor(w, shift(jan1, 45)).blocks.some(({ category }) => category === "dsa"), false);
  const weekday = routineFor(w, jan1).blocks;
  assert.equal(activeBlock(weekday, 5, true).title, "Free time");
  assert.equal(activeBlock(weekday, 20, true).title, "Wind down · journal and pick DSA problems");
  assert.equal(activeBlock(weekday, 660).title, "Commute and paper");
});
test("weekly hours count explicit time plus completed studies by category, Monday to Sunday", () => {
  const w = fresh(jan1);
  w.time = [
    { date: jan4, category: "dsa", minutes: 30 },
    { date: shift(jan4, 6), category: "papers", minutes: 40 },
    { date: shift(jan4, 7), category: "dsa", minutes: 90 },
    { date: shift(jan4, -1), category: "ml", minutes: 90 },
    { date: jan4, category: "projects", minutes: 50 },
  ];
  const done = [{ date: jan4, category: studyCategory(task), minutes: 30 }, { date: jan4, category: "learning", minutes: 60 }];
  assert.deepEqual(weeklyHours(w, shift(jan4, 2), done), {
    start: jan4, end: shift(jan4, 6), split: { dsa: 30, papers: 40, ml: 30, projects: 50, learning: 60 }, total: 210,
  });
});
test("JSON backup round-trips logs, media and legacy progress, and rejects invalid records", () => {
  const w = fresh(jan1);
  w.days[jan1] = { journal: "Keep this" };
  w.notes.push({ id: "a", title: "A", body: "test", date: jan1, tags: [] });
  const tracker = { plan, progress: { legacy: previous } };
  const media = { image: "data:image/jpeg;base64,AAAAAA==" };
  assert.deepEqual(decodeBackup(encodeBackup(w, tracker, media)), { workspace: w, tracker, media });
  assert.throws(() => decodeBackup(encodeBackup(w, tracker, { image: "https://example.com" })));
  assert.throws(() => decodeBackup(encodeBackup({ ...w, time: [{}] }, tracker, media)));
});
test("existing study plan loads without changing IDs, dates and metadata", () => {
  assert.deepEqual(parsePlan(structuredClone(plan)), plan);
  assert.equal(parsePlan(plan).tasks[0].id, "original-problem");
  assert.throws(() => parsePlan({ ...plan, tasks: [...plan.tasks, task] }), /invalid item IDs/);
});
test("reading, DSA, backlinks and backup reminders derive from dated records", () => {
  const w = fresh(jan1);
  w.reading.push({ id: "p", title: "Judge reliability", date: jan1, tags: ["evals"], takeaway: "Examples" });
  w.dsa.push({ id: "d", name: "Small solve", topic: "Graph", date: jan1, solved: true });
  w.notes.push({ id: "n", title: "Nice note", body: "[[Another note]]", date: jan1, tags: [] });
  assert.equal(dailyValue(w, "paper", jan1), 1);
  assert.equal(dailyValue(w, "dsa", jan1), 1);
  assert.equal(search(w, "judge evals")[0].id, "p");
  assert.equal(search(w, "graph")[0].id, "d");
  assert.deepEqual(linksIn(w.notes[0].body), ["Another note"]);
  assert.equal(exportDue(w, shift(jan1, 6)), false);
  assert.equal(exportDue(w, shift(jan1, 7)), true);
});

test("a clean device has no named projects until a private plan supplies them",()=>{
  const devicePlan={...plan,projects:[{title:"Beacon · Demo",gates:[]},{title:"Inactive",gates:[]}],
    tasks:[{...task,kind:"BUILD",text:"Beacon · Test"}, {...task,id:"b",kind:"BUILD",text:"Beacon · Ship"}],
    deadlines:[{id:"event",short:"Example day 1 · Office",dates:[jan1]}]};
  assert.deepEqual(fresh(jan1).projects,[]);
  assert.equal(guideName(null),"Evals prep");
  assert.equal(guideName(devicePlan),"Example prep");
  const local=migrate({"study-tracker:device-plan:v1":JSON.stringify(devicePlan)},jan1);
  assert.deepEqual(local.workspace.projects,projectsFromPlan(devicePlan));
  assert.deepEqual(local.workspace.projects.map(({name,id})=>[name,id]),[["Beacon","project-0"]]);
  assert.deepEqual(local.tracker.plan, devicePlan);
});
