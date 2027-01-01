import { object, slosh, sceneState } from "./moments.mjs";
import { lake } from "./alpine.mjs";
import { $, el, icon, button, nav, iconLink, iconButton, input, field, url } from "./ui.mjs";
import { dailyValue, complete, commitDay, streak, monday, shift, habitScore, minutesLabel, TARGET_MINUTES } from "./model.mjs";
import { colours, habitColour, waterState, changeWater, undoSolve, resetSolves, challengeState, timelineAt } from "./desk-model.mjs";

const artNS = "http://www.w3.org/2000/svg";
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

function art(viewBox, markup, cls = "") {
  const svg = document.createElementNS(artNS, "svg");
  svg.setAttribute("viewBox", viewBox);
  svg.setAttribute("class", cls);
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = markup;
  return svg;
}
export function tint(element, settings, id) {
  const [ink, surface, nightInk, nightSurface] = colours[habitColour(settings, id)];
  element.classList.add("has-toy-tint");
  for (const [key, value] of Object.entries({ ink, surface, "night-ink": nightInk, "night-surface": nightSurface })) {
    element.style.setProperty("--toy-" + key, value);
  }
  return element;
}
export function habitArt(id, data={}) {
  const stage = Math.min(7, Math.max(0,data.count||0));
  const image = object(id==="project"&&stage>=3 ? "plant" : id);
  const wrap=el("span",{ class:"habit-art emblem emblem-"+id }, image);
  if(id==="project") {
    image.style.scale=String(.8+stage*.048);
    if(stage>=5) wrap.append(object("flower","flower-bud"));
  }
  if(id==="paper")wrap.style.setProperty("--pile",Math.min(4,stage));
  return wrap;
}
export function emptyArt(kind = "projects") {
  return habitArt(({notes:"journal",reading:"book",dsa:"dsa"})[kind] || "project");
}
function glass(fraction, position) {
  const id = "tumbler-" + position;
  const rim = "M3 6Q3 4 6 4H30Q33 4 33 6L29 40Q28 44 25 44H11Q8 44 7 40Z";
  return art("0 0 36 48",`<defs><clipPath id="${id}"><path d="${rim}"/></clipPath></defs>
    <path class="glass-base" d="${rim}"/>
    <g clip-path="url(#${id})">
     ${fraction ? `<g transform="translate(0 ${42-fraction*30})"><g class="liquid"><path d="M-20 0q10-6 21 0t20 0t22 0t22 0v50h-85Z"/>
       <path d="M-16 6q12-5 23 0t20 0t20 0v48h-70Z" class="ripple"/><circle cx="23" cy="15" r="2"/><circle cx="19" cy="21" r="1"/></g></g>` : ""}
     <path class="reflection" d="M8 9l2 18M13 40h11"/>
    </g><path class="drop" d="M18 0q-7 10 0 10t0-10Z"/>`,"glass");
}

function touchUndo(node, undo) {
  let point, timeout, fired = false;
  function cancel() { clearTimeout(timeout); point = null; }
  node.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    point = [event.clientX, event.clientY];
    fired = false;
    timeout = setTimeout(() => { fired = true; undo(); }, 440);
  });
  node.addEventListener("pointermove", (event) => {
    if (point && Math.hypot(event.clientX - point[0], event.clientY - point[1]) > 10) cancel();
  });
  for (const key of ["pointerup", "pointercancel", "pointerleave"]) node.addEventListener(key, cancel);
  node.addEventListener("contextmenu", (event) => { if (point || fired) event.preventDefault(); });
  node.addEventListener("click", (event) => {
    if (fired) { fired = false; event.stopImmediatePropagation(); event.preventDefault(); }
  }, { capture: true });
}
const number = (value, key, unit = "", scale = 1) => el("span", { class: "rolling-number",
  attrs: { "data-number": key, "data-value": value, "data-scale": scale, "data-unit": unit } },
  (value / scale).toLocaleString(undefined, { maximumFractionDigits: 2 }) + unit);

export function waterToy(ctx, habit) {
  const state = waterState(dailyValue(ctx.w, habit.id, ctx.date), habit.target, habit.increment);
  const pour = direction => () => {
    const next = changeWater(state.total, state.increment, direction);
    if (next === state.total) return;
    const index = direction > 0 ? state.next : state.fractions.findLastIndex(Boolean);
    ctx.setHabit(habit.id, next, { id: "water", index, previousFill: state.fractions[index],
      goal: next >= state.goal && !state.reached, undo: direction < 0 });
    if (direction < 0) navigator.vibrate?.(8);
    if (direction < 0) ctx.say(state.increment + " ml removed.");
  };
  const tray = el("div", { class: "glass-tray" }, state.fractions.map((fraction, i) => {
    const item = button(glass(fraction, i), pour(1), { cls: "glass-button", attrs: {
      "aria-label": "Glass " + (i + 1) + ". Add " + state.increment + " ml" + (fraction ? ". Hold to undo." : ""),
      "data-index": i, "data-keep": "glass-" + i,
    } });
    item.style.setProperty("--glass-i", i);
    if (fraction) touchUndo(item, pour(-1));
    return item;
  }));
  return tint(el("article", { class: "surface feature water-toy", attrs: { "data-toy": "water" } },
    el("header", { class: "toy-head" }, el("h3", {}, object("water"),habit.name),
      iconButton("Undo water pour", "undo", pour(-1), { disabled: state.total <= 0 })),
    tray, el("div", { class: "toy-meta" },
      el("b", {}, number(state.total, "water", " L", 1000), " / " + state.goal / 1000 + " L"),
      el("span", {}, state.reached ? "Goal met" : state.increment + " ml per tap"))), ctx.w.settings, habit.id);
}

function openPath(ctx,state,day) {
  const chips=el("div",{class:"challenge-path",attrs:{"aria-label":"Challenge days"}},
    state.tiles.map((tile,i)=>{
      const r=Math.floor(i/5), c=r%2?4-i%5:i%5;
      const chip=el("span",{title:tile.date||"Day "+(i+1),attrs:{"data-state":tile.state,
        "aria-label":(tile.date||"Day "+(i+1))+" "+tile.state,
        "data-badge":[7,15,30,45].includes(i+1)?"":null,
        "aria-current":i+1===day?"date":null}},i+1,
        i+1===day&&object("flag","trail-flag"));
      chip.style.gridArea=(r+1)+" / "+(c+1);
      chip.style.setProperty("--from",i%5===0?"0px":r%2?"120%":"-120%");
      chip.style.setProperty("--dy",i%5===0&&i?"-40px":"0px");
      if(i<44)chip.dataset.line=i%5===4?"down":r%2?"left":"right";
      return chip;
    }));
  ctx.edit("Commit45", [
    el("p",{},(day?"Day "+day+" of 45 · ":"")+state.completeDays+" days completed"),
    chips,el("p",{class:"muted"},"Meet your target on days 7, 15, 30 and 45 to earn the four trail badges."),
    nav("Problem log","dsa","button","dsa"),nav("Set challenge dates","routine","button","routine"),
  ], null,{focus:false});
}
export function solveControls(ctx, solved) {
  const date = ctx.date;
  const undo = () => {
    ctx.mutate(() => undoSolve(ctx.w, date), { id: "dsa", undo: true });
    ctx.say("Undid one solve. " + dailyValue(ctx.w, "dsa", date) + " solved today.");
  };
  const reset = () => ctx.edit("Reset today’s solves?", [
    el("p", {}, "This sets today’s count to zero and marks today’s solved problems as open. Your notes, earlier days and challenge start date stay the same.")
  ], () => {
    resetSolves(ctx.w, date);
    ctx.say("Today’s Commit45 count is back to zero.");
  }, { submit: "Reset today" });
  return el("div", { class: "solve-controls" },
    button("Undo", undo, { disabled: !solved, glyph: "undo",
      attrs: { title: "Undo the last solve today", "aria-label": "Undo last solve", "data-keep": "dsa-undo" } }),
    button("Reset today", reset, { disabled: !solved,
      attrs: { "aria-label": "Reset today’s solves", "data-keep": "dsa-reset" } }));
}

export function challengeToy(ctx,habit) {
  const state=challengeState(ctx.w,ctx.date,habit);
  const day=commitDay(ctx.w.settings.commitStart,ctx.date);
  const chain=streak(ctx.w,habit,ctx.date);
  const flame=object("fire");
  flame.style.scale=String(Math.min(1.24,.86+chain*.055));
  const add=()=>ctx.quickDsa({id:"dsa",index:state.sockets.indexOf(false),goal:state.solved+1===habit.target});
  return tint(el("article",{class:"surface feature challenge-toy",attrs:{"data-toy":"dsa"}},
    el("header",{class:"toy-head"},el("h3",{},object("dsa"),habit.name),
      el("span",{class:"chain",title:chain+" day streak"},flame,chain),
      button([day?"Day "+day+" of 45":"Set start",icon("next")],()=>openPath(ctx,state,day),
        {cls:"path-link",attrs:{"aria-label":(day?"Day "+day+" of 45":"Set start")+". View 45-day path"}})),
    el("div",{class:"gem-row"},
      el("div",{class:"gem-bed",attrs:{"aria-hidden":true}},state.sockets.map((filled,i)=>
        el("span",{class:filled?"lit":"",attrs:{"data-index":i}},filled&&object("gem")))),
      button("+1 solved",add,{cls:"sockets primary",attrs:{"data-keep":"dsa-add"}})),
    el("div",{class:"toy-meta"},el("b",{},number(state.solved,"dsa")," / "+habit.target+" solved"),
      solveControls(ctx,state.solved))),ctx.w.settings,habit.id);
}

const shortNames = new Map([["Phone-free first 10 min", "Phone-free"], ["Asleep by 12:30 AM", "Sleep"], ["Project block","Project"], ["Read a book","Book"], ["Paper or blog","Paper"]]);
export function smallToy(ctx, habit, options) {
  const value = dailyValue(ctx.w, habit.id, ctx.date);
  const done = complete(ctx.w, habit, ctx.date);
  const start = monday(ctx.date);
  const papers = ctx.w.reading.filter(entry => entry.date >= start && entry.date <= ctx.date);
  const blocks = Object.keys(ctx.w.days).filter(key => key >= start && key <= ctx.date && complete(ctx.w, habit, key)).length;
  const { action, detail, state, press = null } = options;
  const name = shortNames.get(habit.name) || habit.name;
  const hint = habit.id === "paper" && done ? papers.at(-1)?.title :
    habit.id === "phone" ? "First 10 min" : habit.id === "sleep" ? "By 12:30 am" : detail;
  const illustration = habitArt(habit.id, { done, ratio: Math.min(1, value / habit.target),
    count: habit.id === "project" ? blocks : papers.length, finished: Boolean(state?.finished) });
  return tint(button([illustration, el("span", { class: "habit-name" }, name),
    el("span", { class: "toy-caption" }, done ? hint && habit.type !== "check" ? hint : "Done" : hint || "Not yet"),
    el("span", { class: "toy-state" }, done && icon("check"))], action, { cls: "surface small-toy" + (done ? " complete" : ""), attrs: {
      "data-toy": habit.id, "aria-label": [name, done && habit.type === "check" ? "Done" : hint || "Not yet", name !== habit.name && habit.name, done && "complete"].filter(Boolean).join(" "), title: habit.name,
      "aria-pressed": press, "data-keep": "toy-" + habit.id,
    } }), ctx.w.settings, habit.id);
}

export function horizon(ctx,openRoutine,growing,done) {
  const scene=document.querySelector(".day-horizon .scenery") || el("span",{class:"scenery",attrs:{"aria-hidden":true}});
  if(!scene.childElementCount)scene.innerHTML=lake();
  const board=ctx.w.vision;
  const thought=board.length && board[Math.floor(Date.parse(ctx.date)/86400000)%board.length];
  const src=thought && (ctx.media[thought.media] || (ctx.w.settings.remoteImages === true && url(thought.url)));
  const hero=button([scene,el("span",{class:"horizon-copy"},
    el("span",{class:"greeting"}),
    el("span",{class:"now-line"},el("span",{class:"live"},el("i"),"Now"),el("time",{class:"now-time"})),
    el("strong",{class:"now-title"}),
    el("span",{class:"next-line"},icon("next"),el("span")),
    (src || thought?.text) && ctx.w.days[ctx.date]?.focus && el("span",{class:"today-focus"},ctx.w.days[ctx.date].focus)),
    el("span",{class:"open-day"},icon("routine")),
    el("span",{class:"sr-only"},"Open routine timeline")],openRoutine,
    {cls:"day-horizon",attrs:{"data-keep":"routine"}});
  hero.dataset.name=ctx.profileName||"";
  const motto=thought?.text || ctx.w.days[ctx.date]?.focus || (src && thought.theme);
  const focus=()=>ctx.edit("Today’s focus",[
    field("One thing to keep in mind",input("focus",ctx.w.days[ctx.date]?.focus,{maxLength:110,placeholder:"One small step…"})),
    thought?.text&&el("p",{class:"muted"},thought.text),
    src&&el("img",{src,alt:thought.theme||"Vision board",class:"vision-focus",referrerPolicy:"no-referrer"}),
    nav("Vision board","vision","button","vision")
  ],values=>{ctx.day().focus=values.focus;});
  return el("section",{class:"now-scene"+(done?" finished":""),attrs:{"data-level":growing.level}},
    hero,button([src?el("img",{src,alt:"",referrerPolicy:"no-referrer"}):icon("focusDay"),
      el("span",{},done?"Day complete":motto||"Set a focus for today"),icon("edit")],focus,{cls:"motto"+(done?" all-done":"")}));
}
export function refreshHorizon(node,workspace,date,now=new Date()) {
  if(!node) {sceneState(null,now); return;}
  const level=Number(node.parentElement.dataset.level);
  sceneState(node,now,level);
  const {current,next,remaining}=timelineAt(workspace,date,now);
  const hour=now.getHours();
  const first=workspace.settings.firstName??node.dataset.name;
  const greeting="Good "+(hour<12?"morning":hour<17?"afternoon":"evening")+(first?", "+first:"");
  const left=Math.ceil(remaining/60);
  const title=current?.title??"Free time";
  const brief=title=>({
    "Plan the day and pick a paper":"Plan the day","Office · lunch walk":"Office",
    "Wind down · journal and pick DSA problems":"Wind down","Projects or self-learning":"Project time",
    "DSA · Commit45":"DSA practice"
  })[title]||title;
  const upcoming=next?"Next · "+brief(next.title)+" at "+next.start:"No later blocks";
  const copy=current?current.start+" – "+current.end:"Open";
  const timer=remaining==null?"":"   /   "+minutesLabel(left)+" left";
  const token=greeting+title+copy+timer+upcoming;
  if(node.dataset.time===token)return;
  const heading=$(".now-title",node);
  if(node.dataset.time && heading.textContent!==brief(title)&&!reduceMotion.matches) {
    heading.animate([{opacity:0,transform:"translateY(9px)"},{opacity:1,transform:"none"}],{duration:280,easing:"ease-out"});
  }
  node.dataset.time=token;
  $(".greeting",node).textContent=greeting;
  $(".now-time",node).textContent=copy+timer;
  heading.textContent=brief(title);
  $(".next-line span",node).textContent=upcoming;
}

export function weekRings(ctx, weekly) {
  const start = monday(ctx.date);
  const dates = Array.from({ length: 7 }, (_, i) => shift(start, i)).filter((date) => date <= ctx.date);
  const score = habitScore(ctx.w, dates);
  const habit = ctx.w.habits.find(({ id }) => id === "dsa");
  const completed = habit ? dates.filter((date) => complete(ctx.w, habit, date)).length : 0;
  const ring = [
    ["Study", weekly.total / TARGET_MINUTES, minutesLabel(weekly.total) + " / 25h", 45],
    ["Habits", score.percent / 100, score.percent + "%", 33],
    ["Commit45", completed / 7, completed + " / 7 days", 21],
  ];
  const graphic = art("0 0 110 110", '<g transform="rotate(-90 55 55)">' + ring.map(([, value,, radius], i) =>
    `<circle cx="55" cy="55" r="${radius}" class="ring-rail"/><circle cx="55" cy="55" r="${radius}" class="ring-live ring-${i}" pathLength="100" stroke-dasharray="${Math.min(1, value) * 100} 100" opacity="${value ? 1 : 0}"/>`).join("") +
    '</g><path d="m49 55 4 4 8-8" class="ring-center"/>', "week-dial");
  return el("section", { class: "surface week-instrument" },
    el("header", { class: "surface-head" }, el("h2", {}, "This week"), iconLink("Open weekly insights", "insights", "insights")),
    el("div", { class: "week-gauges" }, graphic, el("dl", {}, ring.map(([label,, value], i) =>
      el("div", {}, el("dt", {}, el("i", { class: "ring-dot ring-" + i }), label), el("dd", {}, value))))));
}

export function playToy(root, effect, oldNumbers) {
  if (!effect) return;
  const toy = root.querySelector('[data-toy="' + CSS.escape(effect.id) + '"]');
  if (toy) {
    toy.classList.add(effect.undo ? "toy-undo" : "toy-play");
    const child = toy.querySelector('[data-index="' + String(effect.index) + '"]');
    if (child) child.classList.add("toy-hit");
    if (effect.id==="water" && child) {
      if (effect.undo && effect.previousFill && !reduceMotion.matches) {
        const layer = glass(effect.previousFill,effect.index).querySelector(".liquid").parentNode;
        layer.classList.add("pour-layer");
        child.querySelector(".reflection").before(layer);
        layer.addEventListener("animationend",()=>layer.remove(),{once:true});
      }
      slosh(child);
      if(!effect.undo&&!reduceMotion.matches)scatter(child,6,"toy-confetti");
    }
    if (effect.goal) {
      toy.classList.add("toy-goal");
      if (!reduceMotion.matches) scatter(toy, 9, "toy-confetti");
    }
  }
  if (reduceMotion.matches) return;
  const animated = root.querySelector('[data-number="' + CSS.escape(effect.id) + '"]');
  const previous = oldNumbers.get(effect.id);
  if (!animated || previous == null) return;
  const target = Number(animated.dataset.value);
  const scale = Number(animated.dataset.scale);
  animated.animate([{opacity:.35,transform:"translateY("+Math.sign(target-previous)*48+"%)"},{transform:"translateY(0)",opacity:1}],{duration:230,easing:"ease-out"});
  const start = performance.now();
  const update = (now) => {
    if (!animated.isConnected) return;
    const fraction = Math.min(1, (now - start) / 245);
    const current = previous + (target - previous) * (1 - (1 - fraction) ** 3);
    animated.textContent = (scale === 1 ? Math.round(current) : Math.round(current / 10) / 100).toLocaleString(undefined, { maximumFractionDigits: 2 }) + animated.dataset.unit;
    if (fraction < 1) requestAnimationFrame(update);
    else animated.textContent = (target / scale).toLocaleString(undefined, { maximumFractionDigits: 2 }) + animated.dataset.unit;
  };
  requestAnimationFrame(update);
}

export function scatter(host, count, kind) {
  const layer = el("span", { class: "spark-layer " + kind, attrs: { "aria-hidden": "true" } });
  for (let i = 0; i < count; i++) {
    const speck = el("i");
    const angle = i * Math.PI * 2 / count;
    const day=kind==="day-confetti";
    const radius = day ? 8+i%4*2.6 : 35+i%4*12;
    speck.style.setProperty("--dx", Math.cos(angle) * radius + (day?"vw":"px"));
    speck.style.setProperty("--dy", Math.sin(angle) * radius + (day?"vh":"px"));
    speck.style.setProperty("--spin", (i * 47) + "deg");
    speck.style.setProperty("--delay", i % 4 * 24 + "ms");
    layer.append(speck);
  }
  host.append(layer);
  setTimeout(() => layer.remove(), 1400);
}
