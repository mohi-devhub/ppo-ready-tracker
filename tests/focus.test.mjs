import { test } from "node:test";
import assert from "node:assert/strict";
import { fresh, shift, streak } from "../model.mjs";
import { focusQueue, inactive, growth, dayProgress, levelFor, milestoneDays, lightAt, orbit } from "../focus.mjs";
import { changeWater, waterState, homeFocus } from "../desk-model.mjs";

const start = "2027-01-04";
test("focus follows the current routine, includes timed work and skips dormant or complete entries", () => {
  const w=fresh(start);
  const tasks=[{kind:"LEARN",time:"09:50"},{kind:"LEARN",time:"08:30",status:"parked"},{kind:"SOLVE",time:"08:40",done:true}];
  const queue=()=>focusQueue(w,start,tasks,505).map(i=>i.habit?.id||i.task.kind);
  assert.deepEqual(queue(),["LEARN","paper","book"]);
  w.days[start]={habits:{water:2000,dsa:3},tired:true};
  assert.deepEqual(queue(),["LEARN","paper","book"]);
  w.routines.weekday.find(b=>b.category==="papers").start="09:46";
  assert.deepEqual(queue(),["paper","LEARN","book"]);
  for (const item of [{text:"Decide whether to apply", tbc:true, detail:"Check cutoff"},{status:"not-applying"},{parked:true},{decision:"Not applying"},{label:"parked, not now"}]) assert.ok(inactive(item));
  assert.ok(!inactive({text:"Compare imbalanced samples"}));
  assert.ok(!inactive({text:"Decide whether to apply", tbc:true, detail:"Check cutoff", window:"May"}));
});
test("rest freezes even required habits, without giving a free completion", () => {
  const w=fresh(start);
  const water=w.habits[0];
  w.days[start]={habits:{water:2000}};
  w.days[shift(start,1)]={tired:true};
  assert.equal(streak(w,water,shift(start,2)),1);
  assert.equal(dayProgress([water],[],w,shift(start,1)).hits,0);
  w.days[shift(start,1)].tired=false;
  assert.equal(streak(w,water,shift(start,2)),0);
});
test("XP has no duplicate rewards and garden weeks roll over on Monday",()=>{
  const w=fresh(start);
  for(let n=0;n<7;n++)w.days[shift(start,n)]={habits:{water:2000,exercise:1}};
  w.tasks=[{done:true,date:start}];
  const summary=growth(w,shift(start,7));
  assert.equal(summary.xp,145);
  assert.equal(summary.level,2);
  assert.equal(summary.current.hits,0);
  assert.equal(summary.gallery[1].hits,14);
  assert.ok(summary.badges[0][1]);
  assert.deepEqual(growth(w,shift(start,7)),summary);
  assert.equal(levelFor(99).level,1);
  assert.equal(levelFor(100).level,2);
});
test("challenge badges unlock on the milestone date when that day's target is met",()=>{
  const w=fresh(start);
  w.settings.commitStart=start;
  for(const day of [7,15,30,45]) {
    const date=shift(start,day-1);
    w.days[date]={habits:{dsa:2}};
    assert.ok(!milestoneDays(w,date).includes(day));
    w.days[date].habits.dsa++;
    assert.equal(milestoneDays(w,date).at(-1),day);
  }
});
test("water totals never go negative and settle at the final glass",()=>{
  const fill=x=>waterState(changeWater(x,250,1),2000,250);
  assert.equal(fill(1500).next,7);
  assert.ok(fill(1750).reached);
  assert.equal(changeWater(0,250,-1),0);
});
test("sky and celestial position follow local time",()=>{
  assert.deepEqual([7,12,18,23].map(lightAt),["dawn","day","sunset","night"]);
  assert.ok(orbit(12).y<orbit(6).y);
  assert.ok(orbit(20).x<orbit(1).x);
});

test("home has a single place for each habit, including after completion",()=>{
  const w=fresh(start);
  for(let hour=0;hour<24;hour++){
    const {waiting,queue}=homeFocus(w,start,[],new Date(2027,0,4,hour,15));
    const ids=[...waiting,...queue.map(item=>item.habit)].map(h=>h.id);
    assert.equal(ids.length,8);
    assert.equal(new Set(ids).size,8);
    assert.ok(!ids.includes("water")&&!ids.includes("dsa"));
  }
  w.days[start]={habits:{exercise:1}};
  const state=homeFocus(w,start,[],new Date(2027,0,4,7,30));
  assert.deepEqual(state.checkedOff.map(h=>h.id),["exercise"]);
  assert.ok(!state.queue.some(i=>i.habit?.id==="exercise"));
});
test("three fixed priorities cover distinct topics and pause without changing the ring",()=>{
  const w=fresh(start);
  const tasks=["Judge vs human bootstrap CI","CS109 · Sampling and bootstrap","Indeed · Bootstrap confidence intervals",
    "McNemar and paired bootstrap","Spearman and Kendall","Calibration"].map((text,id)=>({text,kind:"LEARN",id,time:"09:45"}));
  const at=(h,m=45)=>homeFocus(w,start,tasks,new Date(2027,0,4,h,m));
  const morning=at(9);
  assert.deepEqual(morning.visible.map(t=>t.id),[0,3,4]);
  assert.equal(morning.rows.length+morning.queue.filter(i=>i.task).length,3);
  assert.equal(dayProgress(w.habits,tasks,w,start).total,w.habits.length+3);
  tasks[0].done=true;
  for(const hour of [1,6,10,13,20]){
    const state=at(hour);
    assert.equal(state.paused,3);
    assert.equal(state.rows.length,0);
    assert.ok(state.queue.every(i=>!i.task));
    assert.equal(dayProgress(state.habits,state.visible,w,start).hits,1);
  }
  assert.deepEqual(at(22).visible,morning.visible);
  tasks.unshift({kind:"+",text:"Call",personal:true});
  assert.deepEqual(at(14).rows,[tasks[0]]);
  w.days[start]={habits:Object.fromEntries(w.habits.map(h=>[h.id,h.target]))};
  for(const task of at(14).visible)task.done=true;
  assert.equal(at(14).done,true);
  assert.equal(tasks.at(-1).done,undefined);
});
