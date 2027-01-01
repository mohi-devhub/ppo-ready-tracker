import { chromium, webkit } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { extname, resolve, sep } from "node:path";
import assert from "node:assert/strict";
import { fresh, shift, projectsFromPlan } from "../model.mjs";

const date = "2027-01-01";
const root = process.cwd();
const output = process.argv[2] || "test-results";
const files = {".svg":"image/svg+xml",".webp":"image/webp",".css":"text/css",".js":"text/javascript",".mjs":"text/javascript",".html":"text/html",".png":"image/png",".woff2":"font/woff2",".webmanifest":"application/manifest+json",".json":"application/json"};
const server = createServer((req,res) => {
  const file = resolve(root, "." + (req.url === "/" ? "/index.html" : req.url));
  const type = files[extname(file)];
  if (!file.startsWith(root+sep) || !type || req.url.includes("..") || !existsSync(file)) return res.writeHead(404).end();
  res.writeHead(200, {"Content-Type":type+"; charset=utf-8"});
  res.end(readFileSync(file));
});
await new Promise(ok => server.listen(0,"127.0.0.1",ok));
const base = "http://127.0.0.1:"+server.address().port+"/";
const mobile = { width:390,height:844 };
const desktop = { width:1440,height:900 };
const nav = {habits:"Habits", study:"Plan", today:"Today"};
const plan = existsSync("plan.json") ? JSON.parse(readFileSync("plan.json")) : null;
const menu = {reading:"Reading log",dsa:"DSA log",vision:"Vision board",notes:"Notes",prep:"Evals prep"};
const more = {goals:"Goals",projects:"Projects",routine:"Routine",review:"Weekly review",insights:"Insights",settings:"Settings"};
const studyViews = ["week","calendar","map","after"];
const failures = [];
function example(theme, mode) {
  const sample = mode !== "zero";
  const w = fresh(sample ? "2026-11-06" : date);
  Object.assign(w.settings,{theme,commitStart:sample?"2026-12-30":"",lastExport:date});
  w.projects=projectsFromPlan(plan);
  if (sample) {
    for (let i=1;i<=56;i++) {
      const habits = {};
      w.habits.forEach((h,j) => {if ((i*7+j*3)%11>2) habits[h.id]=h.target;});
      if (i<3) habits.dsa = 3;
      w.days[shift(date,-i)] = {habits};
    }
    w.days[date] = {habits:{water:1250,exercise:1,phone:1}};
    w.dsa = ["Two pointers","Prefix sums"].map((name,i)=>({name,id:"d"+i,date,topic:"Arrays",difficulty:"Easy",solved:true,revisit:i===0,link:"",note:"Check boundary cases."}));
    w.reading.push({id:"p",title:"The shape of a good eval",tags:["evals"],link:"",takeaway:"Start by looking at the errors.",date});
    w.notes.push({id:"n",date,title:"Reading plan",tags:["study"],body:"Review [[Paired comparisons]] on Friday."},{id:"n2",date,title:"Paired comparisons",tags:["evals"],body:"Resample the same items together."});
    w.goals = ["Yearly","Quarterly","Monthly"].map((period,i)=>({period,title:["Build a research portfolio","Publish a benchmark","Draft an evaluation report"][i],target:"",progress:25+20*i,id:"g"+i,habits:["paper"],projects:["project-0"]}));
    w.projects.forEach((item,i)=>{item.next=["Label the next batch","Listen to a full episode","Compare scheduling baselines"][i];});
    w.books.push({id:"b",title:"A Walk in the Woods",status:"Reading"});
    w.pages.push({id:"pg",date,book:"b",pages:12});
    w.time = ["learning","projects","ml","papers","dsa"].map((category,i)=>({category,id:"t"+i,date:shift(date,i),minutes:90+i*13,label:"Practice"}));
    w.vision = ["An hour by the water.","Make room for curiosity.","A long trail with a view."].map((text,i)=>({text,id:"v"+i,url:"",theme:"Outside"}));
    w.guide.expectations = true;
  }
  return {workspace:w, tracker:{plan,progress:{}},media:{}};
}
async function read(p,key="workspace") {
  return p.evaluate(key => new Promise(resolve=>{
    const request=indexedDB.open("life-os");
    request.onsuccess=()=>{
      const db=request.result;
      db.transaction("state").objectStore("state").get(key).onsuccess=e=>{db.close();resolve(e.target.result)};
    };
  }),key);
}
async function freshPage(browser,size,theme,mode,reduced=false) {
  const ctx=await browser.newContext({viewport:size,timezoneId:"Asia/Kolkata",colorScheme:theme,hasTouch:size===mobile,
    reducedMotion:reduced?"reduce":"no-preference",serviceWorkers:"block"});
  const p=await ctx.newPage();
  p.on("pageerror", e=>{ console.log(e.message); failures.push(e.stack); });
  p.setDefaultTimeout(4500);
  await p.clock.setFixedTime(new Date(date+(theme==="dark"?"T22:14":"T08:42")+":00+05:30"));
  await p.goto(base+"manifest.webmanifest");
  const records=example(theme,mode);
  if (mode==="one-left") {
    await p.route("**/plan.json", route=>route.fulfill({status:404}));
    records.tracker.plan=null;
    const w=records.workspace;
    w.settings.commitStart=shift(date,-6);
    w.settings.lastExport=shift(date,-10);
    w.days[date].habits=Object.fromEntries(w.habits.map(h=>[h.id,h.target]));
    w.days[date].habits.dsa=1;
    w.days[date].habits.exercise=0;
  }
  await p.evaluate(data=>new Promise((resolve,reject)=>{
    const req=indexedDB.open("life-os",1);
    req.onupgradeneeded=()=>req.result.createObjectStore("state");
    req.onsuccess=()=>{
      const db=req.result;
      const tx=db.transaction("state","readwrite");
      for(const [k,value] of Object.entries(data)) tx.objectStore("state").put(value,k);
      tx.oncomplete=()=>{db.close();resolve()};
      tx.onabort=()=>reject(tx.error);
    };
  }),records);
  await p.goto(base);
  await p.waitForSelector(".glass-tray");
  await p.evaluate(()=>document.fonts.ready);
  const before=JSON.parse(await read(p,"before-alpine"));
  assert.deepEqual(before.workspace,records.workspace);
  assert.deepEqual(before.tracker,records.tracker);
  assert.deepEqual(await read(p),{...records.workspace,schema:2,tasks:[],resources:{}});
  return p;
}
async function go(p,name) {
  if (studyViews.includes(name)) await p.locator('[data-view="'+name+'"]').click();
  else {
    const bar=p.locator("#mobile-nav:visible, .desktop-nav:visible");
    const text=nav[name] ?? (menu[name]?"Library":"More");
    await bar.getByText(text,{exact:true}).click();
    if(name==="prep") await p.locator('#sheet a[href="#prep"]').click();
    else if(!nav[name]) await p.locator("#sheet").getByText(menu[name]||more[name],{exact:true}).click();
  }
  await p.waitForFunction(n=>location.hash==="#"+n && !document.querySelector("#sheet").open,name);
  if (name==="prep") await p.waitForSelector(".guide-section");
  await p.waitForTimeout(230);
  assert.ok(await p.locator("#workspace").innerText());
}
async function visit(browser,size,theme,mode) {
  const p=await freshPage(browser,size,theme,mode);
  for (const name of ["today","habits","study",...plan?studyViews:[],...Object.keys(menu),...Object.keys(more)]) {
    if (name!=="today") await go(p,name);
    const id=[name,size.width,theme,mode].join("-");
    await p.evaluate(()=>window.scrollTo(0,0));
    const problems=await p.evaluate(()=>{
      const wide=[...document.querySelectorAll("body *")].filter(x=>x.clientWidth && x.getBoundingClientRect().right>innerWidth+1 && !x.closest(".guide-index,.views,.formula,.table-scroll,.metric-scroll")).slice(0,3);
      return document.documentElement.scrollWidth>innerWidth ? wide.map(x=>[x.tagName,x.className]).concat([document.documentElement.scrollWidth]):[];
    });
    if(problems.length) failures.push([id,problems]);
    await p.screenshot({path:output+"/"+id+".png",animations:"disabled"});
  }
  console.log("Reviewed routes",size.width,theme,mode);
  await p.context().close();
}
async function dailyFinish(browser) {
  const p=await freshPage(browser,mobile,"light","one-left");
  assert.equal(await p.locator(".next-panel .focus-row").count(),1);
  assert.equal(await p.locator(".gem-bed .lit").count(),3);
  assert.ok(await p.locator(".focus-layout + .data-notice").count());
  await p.setViewportSize({width:320,height:640});
  await p.waitForFunction(()=>document.querySelector(".today-ring").getBoundingClientRect().bottom <
    document.getElementById("mobile-nav").getBoundingClientRect().top);
  await go(p,"habits");
  await p.locator('[data-keep="habit-exercise"]').click();
  await p.locator(".day-confetti").waitFor({state:"attached"});
  assert.equal((await read(p)).days[date].celebrated,true);
  await go(p,"today");
  assert.equal(await p.locator(".day-arc").getAttribute("data-percent"),"100");
  await p.locator(".day-confetti").waitFor({state:"detached",timeout:2000});
  await p.locator("[data-toy=exercise]").click();
  await p.locator(".focus-row[data-target=exercise]").click();
  assert.equal(await p.locator(".day-confetti").count(),0);
  assert.equal(await p.locator(".now-scene.finished").count(),1);
  await p.context().close();
  console.log("Day completion across pages passed");
}
async function homeMotion(browser) {
  const p=await freshPage(browser,mobile,"light","zero");
  await p.evaluate(()=>{
    window.movements=new Set();
    document.addEventListener("animationstart",event=>movements.add(event.animationName),true);
  });
  const played=names=>p.waitForFunction(list=>list.every(name=>movements.has(name)),names);
  await p.locator(".glass-button").first().tap();
  await played(["slosh","drop"]);
  await p.locator(".glass-button").first().click({delay:530});
  await played(["tip","drain","spill"]);
  await p.locator(".pour-layer").waitFor({state:"detached"});
  assert.equal(await p.locator(".liquid").count(),0);
  await p.locator(".sockets").tap();
  await played(["gem-drop","flare"]);
  await p.locator("[data-toy=exercise]").tap();
  await played(["close-ring"]);
  await p.locator(".done-shelf [data-toy=exercise] .toy-state").waitFor();
  await p.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  await played(["shimmer","drift"]);
  if (plan) {
    const count=await p.locator(".day-left").innerText();
    for(const [time,paused] of [["10:52",true],["13:00",true],["20:40",true],["22:00",false],["02:00",true]]){
      await p.clock.setFixedTime(new Date(date+"T"+time+":00+05:30"));
      await p.waitForFunction(t=>document.querySelector(".now-time").textContent.includes(t),{
        "10:52":"10:30", "13:00":"11:30", "20:40":"20:30", "22:00":"22:00", "02:00":"00:30"
      }[time]);
      assert.equal(await p.locator(".day-page [data-task]").count()===0,paused);
      assert.equal(await p.locator(".day-left").innerText(),count);
    }
    await played(["title-in"]);
  }
  await p.context().close();
  console.log("Motion, shelf and routine changes passed");
}
async function correctSolves(browser,size) {
  const p=await freshPage(browser,size,"light","zero",true);
  const click=s=>p.locator(s).first().click();
  const undo=p.getByRole("button",{name:"Undo last solve"});
  const reset=p.getByRole("button",{name:"Reset today’s solves"});
  assert.ok(await undo.isDisabled() && await reset.isDisabled());
  for(let n=0;n<4;n++)await click(".sockets");
  const counter=p.locator(".challenge-toy .toy-meta b");
  assert.equal(await counter.innerText(),"4 / 3 solved");
  await undo.click();
  assert.equal(await counter.innerText(),"3 / 3 solved");
  assert.equal(await p.locator(".gem-bed .lit").count(),3);
  await reset.click();
  await click("#sheet-close");
  assert.equal(await counter.innerText(),"3 / 3 solved");
  await reset.click();
  await click("#sheet-submit");
  await p.waitForSelector("#sheet",{state:"hidden"});
  await p.reload();
  await p.waitForSelector(".sockets");
  assert.equal(await counter.innerText(),"0 / 3 solved");
  assert.equal(await p.locator(".gem-bed .lit").count(),0);
  assert.ok(await undo.isDisabled() && await reset.isDisabled());
  const cleared=await read(p);
  assert.equal(cleared.settings.commitStart,date);
  assert.equal(cleared.dsa.length,4);
  assert.ok(cleared.dsa.every(problem=>!problem.solved));
  await go(p,"habits");
  await p.getByRole("button",{name:"+1 solved"}).click();
  await undo.click();
  assert.ok(await reset.isDisabled());
  await p.context().close();
  console.log("Commit45 undo, cancel, reset and reload passed",size.width);
}
async function prioritiesOnHome(p,size) {
  assert.equal(await p.locator(".next-panel :is([data-toy=water],[data-toy=dsa])").count(),0);
  const ids=await p.locator(".day-page [data-toy]").evaluateAll(nodes=>nodes.map(n=>n.dataset.toy));
  assert.equal(ids.length,10);
  assert.equal(new Set(ids).size,ids.length);
  if (size===desktop) {
    const widgets=p.locator(".next-panel,.today-ring,.feature-grid .feature");
    assert.equal(await widgets.count(),4);
    assert.ok(await widgets.evaluateAll(nodes=>nodes.every(n=>n.getBoundingClientRect().bottom<=innerHeight)));
  }
  const rows=p.locator(".day-page [data-task]");
  assert.ok(await rows.count()<=3);
  if (!await rows.count()) return;
  const original=await rows.evaluateAll(nodes=>nodes.map(n=>n.dataset.task));
  const info=rows.first().locator(".task-info");
  const title=await info.getAttribute("aria-label");
  await info.click();
  assert.ok((await p.locator("#sheet").innerText()).includes(title));
  await p.locator("#sheet-close").click();
  const left=()=>p.locator(".day-left").innerText();
  const initial=await left();
  await rows.first().locator("input").click();
  assert.equal(await left(),(parseInt(initial)-1)+" left");
  assert.deepEqual(await rows.evaluateAll(nodes=>nodes.map(n=>n.dataset.task)),original);
  await rows.first().locator("input").click();
  assert.equal(await left(),initial);
}
async function exercise(browser,size) {
  await correctSolves(browser,size);
  const p=await freshPage(browser,size,"light","zero",true);
  const click=s=>p.locator(s).first().click();
  assert.equal(await p.locator(".next-panel .focus-row").count(),3);
  await prioritiesOnHome(p,size);
  assert.equal(await p.locator(".gem-bed button").count(),0);
  await click(".ring-open");
  await p.locator("#sheet .week-dial").waitFor();
  await click("#sheet-close");
  for(let n=0;n<8;n++) await click(".glass-button");
  assert.equal(await p.locator(".liquid").count(),8);
  assert.equal((await read(p)).days[date].habits.water,2000);
  await click(".water-toy .icon-pad");
  await p.locator(".glass-button").first().click({delay:550});
  assert.equal((await read(p)).days[date].habits.water,1500);
  for(let n=0;n<3;n++)await click(".sockets");
  assert.equal(await p.locator(".lit").count(),3);
  await click(".path-link");
  assert.equal(await p.locator(".challenge-path span").count(),45);
  assert.equal(await p.locator(".challenge-path [data-state=done]").count(),1);
  await click("#sheet-close");
  await click(".rest-toggle");
  assert.equal(await p.locator("[data-toy=project]").count(),0);
  await click(".rest-toggle");
  for(const h of ["project","exercise","phone","sleep"])await click("[data-toy="+h+"]");
  for(const [h,k,v] of [["ml","link","https://example.com/"],["paper","title","Test paper"],["book","title","Test book"],["book","pages","27"],["journal","journal","A fine day"]]) {
    await click("[data-toy="+h+"]");
    await p.locator("#sheet [name="+k+"]").fill(v);
    await click("#sheet-submit");
    await p.waitForSelector("#sheet",{state:"hidden"});
  }
  assert.equal(await p.locator(".small-toy.complete").count(),8);
  await click(".day-horizon");await click("#sheet-close");
  await p.keyboard.press("Control+k");
  await p.locator("#sheet input").fill("test paper");
  assert.ok(await p.locator(".command-row").count()>=2);
  await p.keyboard.press("Escape");
  await go(p,"habits");
  assert.equal(await p.locator("weekly-island canvas[data-ready]").count(),0);
  await click(".garden-caption button:last-child");
  assert.equal(await p.locator(".awards article").count(),7);
  await click("#sheet-close");
  await click(".garden-caption button:first-child");
  assert.equal(await p.locator(".garden-history article").count(),1);
  await click("#sheet-close");
  await click('.heat-wrap [data-grid-today]');
  assert.match(await p.locator('.history-week [aria-current=date]').innerText(), /1500 ml/);
  await p.locator('#sheet [name=day]').fill("2026-12-23");
  assert.equal(await p.locator('.history-week .record-row').count(),7);
  await click("#sheet-close");
  await click(".habit-tools summary");await click(".habit-tools .icon-pad");
  await p.locator("#sheet [name=target]").fill("2500");await click("#sheet-submit");
  await go(p,"prep");await click(".guide-section .check-label input");await click(".guide-resources input");
  await go(p,"routine");await p.getByText("Sunday",{exact:true}).first().click();
  await go(p,"review");await p.locator("[name=wins]").fill("I read a paper");
  await p.getByText("Continue",{exact:true}).click();await p.getByText("Continue",{exact:true}).click();
  await p.getByText("Save weekly review",{exact:true}).click();
  await p.locator(".week-recap").waitFor();
  assert.match(await p.locator(".week-recap").innerText(), /1 read\b/);
  await go(p,"settings");
  const save=p.waitForEvent("download");await p.getByText("Export backup",{exact:true}).click();
  const blob=JSON.parse(readFileSync(await (await save).path()));
  assert.equal(blob.workspace.habits[0].target,2500);
  assert.equal(blob.workspace.notes.length,2);
  await go(p,"today");await click(".glass-button");
  await go(p,"settings");
  await p.locator("#workspace-import").setInputFiles({name:"test.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(blob))});
  await click("#sheet-submit");
  await p.waitForSelector("#sheet",{state:"hidden"});
  await p.goto(base);
  await p.waitForSelector('.glass-tray');
  await p.reload();
  await p.waitForSelector(".glass-tray");
  const stored=JSON.parse(await read(p,"before-polish"));
  assert.deepEqual(stored.workspace,blob.workspace);
  assert.deepEqual(stored.tracker,blob.tracker);
  assert.deepEqual(stored.media,blob.media);
  assert.deepEqual(await read(p),blob.workspace);
  assert.deepEqual(await read(p,"tracker"),blob.tracker);
  await p.context().close();
  console.log("Interactions and restore passed",size.width);
}
mkdirSync(output,{recursive:true});
const browser=await chromium.launch({channel:"chrome"});
try {
  if(!process.argv.includes("--actions-only")) {
    for (const mode of ["zero","sample"]) for(const theme of ["light","dark"]) {
      await Promise.all([mobile,desktop].map(size=>visit(browser,size,theme,mode)));
    }
  }
  await homeMotion(browser);
  await dailyFinish(browser);
  await exercise(browser,desktop);
  const offline = await browser.newPage({viewport:mobile});
  await offline.goto(base);
  await offline.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await offline.reload();
  await offline.waitForSelector(".glass-tray");
  await offline.context().setOffline(true);
  await offline.reload();
  await offline.waitForSelector(".glass-tray");
  await offline.waitForFunction(()=>document.querySelector('[data-toy="phone"] img').naturalWidth>0);
  await go(offline,"prep");
  await go(offline,"reading");
  await offline.context().close();
  console.log("Offline reload passed");
  const safari=await webkit.launch();
  try { await exercise(safari,mobile); } finally {await safari.close();}
  assert.deepEqual(failures,[]);
} finally {await browser.close();server.close();}
