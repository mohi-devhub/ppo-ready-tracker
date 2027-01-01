import { priorities, canStudy, focusQueue, dayProgress } from "./focus.mjs";
import { activeBlock, clockMinutes, complete, dailyValue, excused, orderedBlocks, routineFor, shift, validDate } from "./model.mjs";

export const colours = {
  blue: ["#187fdb", "#cceaff", "#70c1ff", "#244779"],
  gold: ["#e45620", "#ffe1c0", "#ff9060", "#74382e"],
  coral: ["#f23958", "#ffd5dd", "#ff6587", "#65233c"],
  lilac: ["#7458ed", "#dbd4ff", "#ae98ff", "#483878"],
  mint: ["#008c83", "#8befe0", "#44dcbd", "#225458"],
  bark: ["#e0800d", "#ffe0a2", "#ffba5a", "#875127"],
  leaf: ["#109b56", "#8ee8ae", "#5bdf91", "#155534"],
  rose: ["#dc458b", "#ffd0eb", "#ff87bf", "#6b3847"],
  slate: ["#277de2", "#b4dcff", "#74b4ff", "#234771"],
  indigo: ["#5857e6", "#c4ccff", "#a7afff", "#363874"],
};
const unique = {
  water: "blue", dsa: "gold", exercise: "coral", paper: "lilac", ml: "mint",
  book: "bark", project: "leaf", journal: "rose", phone: "slate", sleep: "indigo",
};
export const habitColour = (settings, id) => {
  const override = settings.habitColours?.[id];
  return Object.hasOwn(colours, override) ? override : unique[id] || "leaf";
};
export function skyAt(hour) {
  return hour >= 5 && hour < 10 ? "dawn" : hour >= 10 && hour < 18 ? "day" : "night";
}
export function waterState(total, target, step) {
  const goal = Math.max(1, Number(target) || 2000);
  const increment = Math.max(1, Number(step) || 250);
  const capacity = Math.ceil(Math.ceil(goal / increment) / 12) * increment;
  const fractions = Array.from({ length: Math.ceil(goal / capacity) }, (_, i) =>
    Math.min(1, Math.max(0, total - i * capacity) / Math.min(capacity, goal - i * capacity)));
  const next = fractions.indexOf(fractions.find((fraction) => fraction < 1));
  return { total, goal, increment, capacity, fractions, next, reached: total >= goal };
}
export function changeWater(total, increment, direction) {
  return Math.max(0, Number(total) + Math.max(1, Number(increment) || 250) * (direction < 0 ? -1 : 1));
}
export function undoSolve(workspace, date) {
  if (!dailyValue(workspace, "dsa", date)) return;
  const last = workspace.dsa.findLast(item => item.date === date && item.solved);
  if (last) last.solved = false;
  else workspace.days[date].habits.dsa--;
}

export function resetSolves(workspace, date) {
  for (const item of workspace.dsa) {
    if (item.date === date && item.solved) item.solved = false;
  }
  const counts = workspace.days[date]?.habits;
  if (counts?.dsa) counts.dsa = 0;
}

export function challengeState(workspace, date, habit) {
  const solved = dailyValue(workspace, habit.id, date);
  const displayed = Math.min(habit.target, 8);
  const sockets = Array.from({ length: displayed }, (_, i) => solved >= Math.ceil((i + 1) * habit.target / displayed));
  const start = workspace.settings.commitStart;
  const tiles = Array.from({ length: 45 }, (_, index) => {
    if (!validDate(start)) return { state: "future", date: null };
    const day = shift(start, index);
    const state = day > date ? "future" : complete(workspace, habit, day) ? "done" : excused(workspace, habit, day) ? "rest" : day === date ? "today" : "empty";
    return { state, date: day };
  });
  return { solved, sockets, tiles, completeDays: tiles.filter(({ state }) => state === "done").length };
}
export function personalTasks(w,date) {
  return w.tasks.filter(item=>item.date===date).map(item=>({...item,text:item.title,personal:item}));
}

export function daySummary(workspace, date, tasks) {
  const tired = Boolean(workspace.days[date]?.tired);
  const habits = workspace.habits.filter((habit) => !habit.archived && !excused(workspace, habit, date));
  const visible = priorities(tasks.filter(item => !(tired && item.kind === "BUILD" && item.optional)));
  const progress = dayProgress(habits,visible,workspace,date);
  return {visible, tired, done: progress.percent===100};
}

export function homeFocus(w,date,tasks,now) {
  const daily = daySummary(w,date,tasks);
  const { current, minute } = timelineAt(w,date,now);
  const available = daily.visible.filter(task => task.personal || task.kind==="+" || canStudy(current));
  const queue = focusQueue(w,date,available,minute);
  const queuedHabits = new Set(queue.map(item => item.habit));
  const queuedTasks = new Set(queue.map(item => item.task));
  const habits = w.habits.filter(h => !h.archived && !excused(w,h,date));
  const small = habits.filter(h => h.id!=="water" && h.id!=="dsa");
  return {
    ...daily, habits, queue,
    paused: daily.visible.length - available.length,
    rows: available.filter(t => !queuedTasks.has(t)),
    waiting: small.filter(h => !complete(w,h,date) && !queuedHabits.has(h)),
    checkedOff: small.filter(h => complete(w,h,date))
  };
}
export function timelineAt(workspace, date, now) {
  const minute = now.getHours() * 60 + now.getMinutes();
  const elapsed = minute + now.getSeconds() / 60;
  const { key, blocks } = routineFor(workspace, date);
  const previous = routineFor(workspace, shift(date, -1)).blocks;
  const tomorrow = routineFor(workspace, shift(date, 1)).blocks;
  const sorted = orderedBlocks(blocks);
  const current = activeBlock(sorted, minute) || (minute < 720 ? activeBlock(previous, minute, true) : null);
  const events = [
    ...previous.filter((item) => clockMinutes(item.start) < 240).map((item) => ({ item, time: clockMinutes(item.start) })),
    ...sorted.map((item) => ({ item, time: clockMinutes(item.start) + (clockMinutes(item.start) < 240 ? 1440 : 0) })),
    ...tomorrow.filter((item) => clockMinutes(item.start) >= 240).map((item) => ({ item, time: 1440 + clockMinutes(item.start) })),
  ].sort((a, b) => a.time - b.time);
  const next = events.find((event) => event.time > elapsed && event.item !== current);
  return { key, current, next: next?.item, remaining: next ? Math.ceil((next.time - elapsed) * 60) : null, minute };
}
