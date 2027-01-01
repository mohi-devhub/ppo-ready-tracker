import assert from "node:assert/strict";
import test from "node:test";
import { fresh, shift, streak } from "../model.mjs";
import { changeWater, waterState, undoSolve, resetSolves, challengeState, daySummary, timelineAt, skyAt, habitColour } from "../desk-model.mjs";

const start = "2027-01-01";
const date = shift(start, 1);

test("water fills one glass per pour, reaches the eight-glass goal and can undo", () => {
  const habit = fresh(start).habits.find(({ id }) => id === "water");
  let total = 0;
  for (let count = 0; count < 8; count++) {
    const state = waterState(total, habit.target, habit.increment);
    assert.equal(state.fractions.length, 8);
    assert.equal(state.fractions.filter(Boolean).length, count);
    assert.equal(state.next, count);
    assert.equal(state.reached, false);
    total = changeWater(total, habit.increment, 1);
  }
  const full = waterState(total, habit.target, habit.increment);
  assert.equal(full.reached, true);
  assert.equal(full.next, -1);
  total = changeWater(total, habit.increment, -1);
  assert.equal(total, 1750);
  assert.equal(waterState(total, habit.target, habit.increment).reached, false);
  assert.equal(changeWater(0, habit.increment, -1), 0);
});

test("water honours existing targets, partial glasses and custom increments", () => {
  assert.equal(waterState(1000, 2500, 250).fractions.length, 10);
  assert.equal(waterState(400, 600, 250).fractions[1], .6);
  assert.deepEqual(waterState(500, 600, 250).fractions, [1, 1, 0]);
  assert.deepEqual(waterState(600, 600, 250).fractions, [1, 1, 1]);
  const grouped = waterState(1250, 5000, 125);
  assert.ok(grouped.fractions.length <= 12);
  assert.equal(grouped.increment, 125);
});

test("Commit45 sockets reflect today's solved count and 45 tiles keep their dates", () => {
  const w = fresh(start);
  const dsa = w.habits.find(({ id }) => id === "dsa");
  w.settings.commitStart = start;
  w.days[start] = { habits: { dsa: 3 } };
  w.dsa.push({ id: "problem", solved: true, date });
  let state = challengeState(w, date, dsa);
  assert.deepEqual(state.sockets, [true, false, false]);
  assert.equal(state.tiles.length, 45);
  assert.deepEqual(state.tiles.slice(0, 3), [
    { date: start, state: "done" }, { date, state: "today" }, { date: shift(start, 2), state: "future" },
  ]);
  w.days[date] = { habits: { dsa: 2 } };
  state = challengeState(w, date, dsa);
  assert.deepEqual(state.sockets, [true, true, true]);
  assert.equal(state.completeDays, 2);
  assert.deepEqual(state.tiles[44], { date: shift(start, 44), state: "future" });
});

test("tired day folds optional work, keeps streaks and counts only required tasks", () => {
  const w = fresh(start);
  const project = w.habits.find(({ id }) => id === "project");
  for (const item of w.habits) if (item !== project) item.archived = true;
  w.days[start] = { habits: { project: 1 } };
  w.days[date] = { tired: true };
  const tasks = [{ id: "project", kind: "BUILD", optional: true, done: false }, { id: "reading", kind: "LEARN", optional: false, done: true }];
  assert.equal(streak(w, project, date), 1);
  assert.deepEqual(daySummary(w, date, tasks), { tired: true, done: true, visible: [tasks[1]] });
  w.days[date].tired = false;
  assert.equal(daySummary(w, date, tasks).done, false);
  assert.equal(w.days[start].habits.project, 1);
});
test("the horizon keeps the next start across midnight and follows the device clock", () => {
  const w = fresh(start);
  const clock = new Date(2027, 0, 1, 23, 40);
  const current = timelineAt(w, start, clock);
  assert.equal(current.current.title, "Free time");
  assert.equal(current.next.start, "00:10");
  assert.equal(current.remaining, 1800);
  assert.equal(skyAt(8), "dawn");
  assert.equal(skyAt(12), "day");
  assert.equal(skyAt(21), "night");
  assert.equal(habitColour({ habitColours: { water: "rose" } }, "water"), "rose");
  assert.equal(habitColour({ habitColours: { water: "unknown" } }, "water"), "blue");
});

test("undo reverses just the most recent solve today and keeps the log", () => {
  const w = fresh(start);
  w.settings.commitStart = start;
  const habit = w.habits.find(h => h.id === "dsa");
  const previous = { date: start, id: "earlier", solved: true };
  const latest = { date, id: "last", solved: true, note: "Review this", revisit: true };
  const open = { date, id: "open", solved: false };
  w.dsa = [1,2,3].map(id => ({ date, id: String(id), solved: true }));
  w.dsa.push(latest, previous, open);
  const original = structuredClone(w.dsa);
  undoSolve(w, date);
  assert.equal(challengeState(w, date, habit).solved, 3);
  original[3].solved = false;
  assert.deepEqual(w.dsa, original);
  resetSolves(w, date);
  for (const item of original) if (item.date === date) item.solved = false;
  assert.deepEqual(w.dsa, original);
  assert.equal(w.settings.commitStart, start);
  assert.deepEqual(challengeState(w, date, habit).sockets, [false, false, false]);
});

test("Commit45 corrections include old daily counts and leave other habits and dates alone", () => {
  const w = fresh(start);
  const habit = w.habits.find(h => h.id === "dsa");
  undoSolve(w, date);
  resetSolves(w, date);
  assert.deepEqual(w.days, {});
  w.days[start] = { habits: { dsa: 3 } };
  w.days[date] = { habits: { dsa: 3, water: 750 }, journal: "Good day" };
  w.dsa.push({ date, id: "tap", solved: true });
  undoSolve(w, date);
  assert.equal(w.dsa[0].solved, false);
  undoSolve(w, date);
  assert.equal(challengeState(w, date, habit).solved, 2);
  resetSolves(w, date);
  undoSolve(w, date);
  assert.deepEqual(w.days[date], { habits: { dsa: 0, water: 750 }, journal: "Good day" });
  assert.equal(w.days[start].habits.dsa, 3);
});
