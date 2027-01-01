import { complete, clockMinutes, monday, orderedBlocks, routineFor, shift, validDate, TARGET_MINUTES } from "./model.mjs";

export function inactive(item) {
  if (!item) return false;
  const unresolvedCutoff = item.tbc && !item.window && /decide whether to apply/i.test(item.text)
    && /\bcutoff\b/i.test(item.detail);
  return unresolvedCutoff || item.parked === true || item.applying === false || item.notApplying === true ||
    [item.status, item.decision, item.historyStatus, item.state, item.label, item.kind, item.text].some(value =>
      typeof value === "string" && /(?:^|[\s[(·])(?:parked|not[\s_-]*applying)\b/i.test(value));
}

const identity = {
  phone: /wake|phone.free/i, exercise: /exercise|walk or sport/i, dsa: /DSA|Commit45/i,
  paper: /paper|blog/i, book: /book/i, ml: /ml coding|ml problem/i, project: /project/i, journal: /journal|wind down|weekly review/i,
  sleep: /sleep/i,
};
const byCategory = { dsa:"dsa", paper:"papers", ml:"ml", project:"projects" };
const taskHabit = { SOLVE:"ml", BUILD:"project", DSA:"dsa", REVIEW:"journal", LEARN:"project", REDO:"ml" };
const topics = [
  ["mcnemar", /\bmcnemar\b/],
  ["bootstrap", /\bbootstrap(?:ping)?\b/],
  ["rank correlation", /\b(?:spearman|kendall|rank correlation)\b/],
  ["calibration", /\b(?:calibration|brier score|reliability diagram|ece)\b/],
  ["pass at k", /\bpass\s*@\s*k\b/],
  ["agreement", /\b(?:cohen.s kappa|fleiss|krippendorff)\b/],
  ["test retest", /\b(?:test.retest|flip rate)\b/],
];
const normalize = text => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();

function topicFor(item) {
  if (item.topic) return normalize(item.topic);
  const text = item.text || item.title || "";
  if (item.kind === "LEARN") {
    const topic = topics.find(([, matches]) => matches.test(text.toLowerCase()));
    if (topic) return topic[0];
  }
  return normalize(taskLabel(item).title) || item.id;
}

export function taskLabel(item) {
  const text = item.text || item.title || "";
  const parts = text.split(" · ");
  const hasLabel = !item.personal && parts.length > 1 && parts[0].length < 24;
  const label = item.personal ? "Personal" : hasLabel ? parts.shift() :
    item.kind === "+" ? "Reminder" : (item.kind || "Study").toLowerCase();
  const title = item.kind === "LEARN" ? parts.join(" · ").split(/[.!?]\s/)[0] : parts.join(" · ");
  return { title, label };
}

export function priorities(items) {
  const seen = new Set();
  const chosen = [];
  for (const item of [...items].sort((a,b)=>Number(!!a.optional)-Number(!!b.optional))) {
    if (inactive(item)) continue;
    const key = topicFor(item);
    if (key && seen.has(key)) continue;
    seen.add(key);
    chosen.push(item);
    if (chosen.length === 3) break;
  }
  return chosen;
}

export function canStudy(block) {
  return !/\b(commut(?:e|ing)|office|work(?:ing)? from home|wfh|sleep(?:ing)?|asleep|bedtime)\b/i.test(block?.title || "");
}

export function focusQueue(w,date,tasks,minute) {
  const blocks = orderedBlocks(routineFor(w,date).blocks);
  const dayTime = time => time < 240 ? time + 1440 : time;
  const now = dayTime(minute);
  function slot(id, task) {
    const category = byCategory[id];
    const time = task?.time;
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return dayTime(clockMinutes(time));
    const match = blocks.find(b => category && b.category === category) ??
      blocks.find(b => identity[id]?.test(b.title)) ??
      (task && blocks.find(b => b.category === "learning" || /plan (the )?day/i.test(b.title)));
    if (!match) return id==="sleep"?1470:id==="journal"?1440:now;
    return dayTime(clockMinutes(match.start));
  }
  const habits = w.habits.filter(h=>h.id!=="water" && h.id!=="dsa" && !h.archived && !(h.optional && w.days[date]?.tired) && !complete(w,h,date));
  const list = [
    ...habits.map(h=>({ habit:h, time:slot(h.id), priority:0 })),
    ...tasks.filter(t=>!t.done && !inactive(t)).map(t=>({task:t,time:slot(taskHabit[t.kind],t),priority:t.optional?2:1})),
  ];
  const current = blocks.find(b=>dayTime(clockMinutes(b.start))<=now && dayTime(clockMinutes(b.end))>now);
  const from = current ? dayTime(clockMinutes(current.start)) : now;
  const group = item => item.priority===2?3:item.time>=from && item.time<=now?0:item.time>now?1:2;
  return list.sort((a,b)=>group(a)-group(b)||a.time-b.time||a.priority-b.priority).slice(0,3);
}

export function dayProgress(habits,tasks,w,date) {
  const required=priorities(tasks).filter(t=>!t.optional);
  const total=habits.length+required.length;
  const hits=habits.filter(h=>complete(w,h,date)).length+required.filter(t=>t.done).length;
  return {hits,total,percent:total ? Math.floor(hits*100/total) : 0};
}

export function milestoneDays(w,date) {
  const start=w.settings.commitStart;
  const habit=w.habits.find(h=>h.id==="dsa");
  if (!validDate(start)||!habit) return [];
  return [7,15,30,45].filter(n=>{
    const key=shift(start,n-1);
    return key<=date && complete(w,habit,key);
  });
}

export function levelFor(xp) {
  return {xp, level:Math.floor(xp/100)+1, next:100-xp%100};
}

export function growth(w,date,study=[]) {
  const dates=new Set([...Object.keys(w.days),...w.dsa.map(i=>i.date),...w.reading.map(i=>i.date),...w.pages.map(i=>i.date)]);
  const weeks = new Map();
  const start=monday(date);
  function week(key) {
    const m=monday(key);
    if (!weeks.has(m)) weeks.set(m,{start:m,hits:0,minutes:0,days:0,counts:Array(7).fill(0)});
    return weeks.get(m);
  }
  let xp=0;
  for(const key of dates) {
    if(!validDate(key)||key>date) continue;
    const hits=w.habits.filter(h=>complete(w,h,key)).length;
    if(!hits) continue;
    const row=week(key);
    row.hits+=hits;
    row.days++;
    row.counts[(new Date(key+"T12:00:00Z").getUTCDay()+6)%7]=hits;
    xp+=hits*10;
  }
  for(const item of [...w.time,...study]) if(item.date<=date) week(item.date).minutes+=item.minutes;
  xp+=5*(w.tasks||[]).filter(t=>t.date<=date&&t.done).length + 5*study.filter(t=>t.date<=date).length;
  const current=week(start);
  const gallery=[...weeks.values()].sort((a,b)=>b.start.localeCompare(a.start));
  const milestones=milestoneDays(w,date);
  const badges=[
    ["First week",gallery.some(row=>row.days===7),"Log a habit on all seven days of one week.","week"],
    ...[7,15,30,45].map(n=>["Day "+n,milestones.includes(n),"Reach your Commit45 target on day "+n+".","gem"]),
    ["10 reads",w.reading.filter(i=>i.date<=date).length>=10,"Read ten papers or blogs.","book"],
    ["25 hours",gallery.some(row=>row.minutes>=TARGET_MINUTES),"Log 25 study hours in one week.","trophy"]
  ];
  return {...levelFor(xp),current,gallery,badges,milestones};
}
export function lightAt(hour) {
  return hour<5||hour>=19?"night":hour<10?"dawn":hour<17?"day":"sunset";
}
export function orbit(hour) {
  const night=lightAt(hour)==="night";
  const ratio=night?((hour+5)%24)/10:(hour-5)/14;
  return { x:536+ratio*190, y:86-51*Math.sin(Math.PI*ratio) };
}
