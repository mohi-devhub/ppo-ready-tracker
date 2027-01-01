import { lightAt, milestoneDays } from "./focus.mjs";
import { setTilt, prepareSound, sound, habitOrigin, flyFrom, ringMotion, sceneState } from "./moments.mjs";
import { $, el, icon, button, nav, sub, heading, panel, actions, badge, field, select, input, checked, download, url, iconButton, iconLink } from "./ui.mjs";
import { today, uid, exportDue, fresh, guideName, projectsFromPlan, validDate, entryFor } from "./model.mjs";
import { openStore, upgradeWorkspace, parsePlan, encodeBackup, decodeBackup, parseProgress } from "./storage.mjs";
import { todayPage, habitsPage, routinePage } from "./daily.mjs";
import { daySummary, personalTasks } from "./desk-model.mjs";
import { emptyArt, refreshHorizon, playToy, scatter, tint } from "./toys.mjs";
import * as study from "./app.js";

const groups = [
  ["Day", [["today", "Today"], ["habits", "Habits"], ["routine", "Routine"], ["review", "Weekly review"]]],
  ["Work", [["study", "Study plan"], ["prep", "Evals prep"], ["dsa", "DSA log"], ["projects", "Projects"]]],
  ["Library", [["notes", "Notes"], ["reading", "Reading log"], ["goals", "Goals"], ["vision", "Vision board"], ["insights", "Insights"]]],
];
const destinations = [...groups.flatMap(([, links]) => links), ["settings", "Settings"]];
const selectors = Object.fromEntries(destinations);
const routes = { today: todayPage, habits: habitsPage, routine: routinePage, prep: guidePage, settings: settingsPage };
const libraryRoutes = {
  reading: "readingPage", dsa: "dsaPage", goals: "goalsPage", projects: "projectsPage",
  vision: "visionPage", notes: "notesPage", review: "reviewPage", insights: "insightsPage",
};
let library, loadingLibrary;
function loadLibrary() {
  return loadingLibrary ??= import("./library.mjs").then((module) => { library = module; return module; });
}
function runLibrary(name) {
  if (library) return library[name](context);
  loadLibrary().then((module) => module[name](context), () => say("Could not open the library. Reload the app and try again."));
}
function pageContent(page) {
  if (Object.hasOwn(routes, page)) return routes[page](context);
  if (library) return library[libraryRoutes[page]](context);
  const loading = sub("Opening " + selectors[page].toLowerCase() + "…");
  loadLibrary().then(() => {
    if (route().page === page) render();
  }, () => { loading.textContent = "Could not open this page. Reload the app and try again."; });
  return loading;
}
const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");
const systemTheme = matchMedia("(prefers-color-scheme: dark)");
const narrow = matchMedia("(max-width: 860px)");
const sheet = $("#sheet");
const form = $("#sheet-form");
let workspace, tracker, media, store, onSave, previousFocus, toastTimer, guideContent, guideRequest, activePage;
let beforeDesign, sheetFeedback, lastDaily, hasSnapshot, hasPolishBackup, habitStart, lastMilestone, currentMinute;
const localSite = ["127.0.0.1","localhost","[::1]"].includes(location.hostname);
let pendingWrites = new Map();
let writeQueue = Promise.resolve();
let writeScheduled = false;
let date = today();
let keyboardFocus = false;

function route() {
  const [name, part] = location.hash.slice(1).split("/");
  return { page: ["week", "calendar", "map", "after"].includes(name) ? "study" : selectors[name] ? name : "today", part: part || "" };
}
function say(message, showToast=true) {
  const node = $("#status");
  node.replaceChildren(icon("check"), el("span", {}, message));
  node.classList.toggle("shown",showToast);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove("shown"), 3500);
}
function writeAlert(message) {
  const node = $("#save-alert");
  node.textContent = message;
  node.hidden = !message;
}
function enqueue(key, value) {
  pendingWrites.set(key, value);
  if (writeScheduled) return;
  writeScheduled = true;
  queueMicrotask(flush);
}
function flush() {
  writeScheduled = false;
  if (!pendingWrites.size) return writeQueue;
  const updates = Object.fromEntries(pendingWrites);
  pendingWrites = new Map();
  if (!store) return writeQueue;
  writeQueue = writeQueue.catch(() => {}).then(() => store.put(updates)).then(() => writeAlert(""), () => {
    for (const [key, value] of Object.entries(updates)) if (!pendingWrites.has(key)) pendingWrites.set(key, value);
    writeAlert("Changes could not be stored. Export a backup before closing.");
  });
  return writeQueue;
}
function applyTheme() {
  const theme = workspace?.settings.theme || "system";
  const sky = lightAt(new Date().getHours());
  const dark = theme === "dark" || theme === "system" && (sky === "night" || systemTheme.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.documentElement.dataset.sky = sky;
  $('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue("--page").trim();
}
function edit(title, fields, save, options = {}) {
  const opening = !sheet.open;
  if (opening) previousFocus = document.activeElement;
  const toy = opening ? (previousFocus?.closest(".small-toy,.focus-row") || (options.feedback && document.querySelector('[data-toy="' + CSS.escape(options.feedback) + '"]'))) : null;
  const art = toy?.querySelector(".habit-art, .object");
  sheetFeedback = options.feedback;
  onSave = save;
  $("#sheet-title").textContent = title;
  $("#sheet-fields").replaceChildren(...fields.filter(Boolean));
  sheet.classList.toggle("command-sheet", Boolean(options.command));
  $("#sheet-submit").textContent = options.submit || "Save";
  $("#sheet-submit").parentElement.hidden = !save;
  $("#sheet-error").textContent = "";
  const avatarSlot = $("#sheet-avatar");
  avatarSlot.replaceChildren();
  avatarSlot.hidden = !art;
  const show = () => {
    if (art) {
      const avatar = art.cloneNode(true);
      avatar.style.viewTransitionName = "habit-object";
      avatarSlot.append(avatar);
      tint(avatarSlot, workspace.settings, toy.dataset.toy);
      art.style.viewTransitionName = "";
    }
    if (!sheet.open) sheet.showModal();
    sheet.scrollTop = 0;
    if (options.focus !== false) $("#sheet-fields").querySelector("input:not([type=hidden]), textarea, select, button, a")?.focus({ preventScroll: true });
  };
  if (art && !keyboardFocus && !lessMotion.matches && document.startViewTransition) {
    art.style.viewTransitionName = "habit-object";
    const transition = document.startViewTransition(show);
    transition.ready.catch(() => {});
  } else show();
}
function close() { if (sheet.open) sheet.close(); }
function confirm(title, message, save) {
  edit(title, [message && sub(message)].filter(Boolean), save, { submit: "Confirm" });
}
function change(work, effect) {
  const old = new Map([...document.querySelectorAll("[data-number]")].map((node) => [node.dataset.number, Number(node.dataset.value)]));
  work();
  enqueue("workspace", workspace);
  render({ interaction: true });
  playToy($("#life"), effect, old);
  if (effect) { if (!effect.undo) flyFrom(effect.id,habitStart); sound(workspace.settings.sounds,effect.id); }
  habitStart=null;
}
function toggleTired() {
  const shelf = $(".habit-shelf");
  const nodes = shelf ? [...shelf.querySelectorAll("[data-toy]")] : [];
  const positions = new Map(nodes.map((node) => [node.dataset.toy, node.getBoundingClientRect()]));
  const disappearing = nodes.filter((node) => workspace.habits.find((habit) => habit.id === node.dataset.toy)?.optional);
  if (!context.day().tired && !lessMotion.matches) {
    for (const node of disappearing) {
      const rect = positions.get(node.dataset.toy);
      if (rect.bottom < 0 || rect.top > innerHeight) continue;
      const ghost = node.cloneNode(true);
      ghost.classList.add("fold-ghost");
      ghost.setAttribute("inert", "");
      ghost.setAttribute("aria-hidden", "true");
      Object.assign(ghost.style, { inset: rect.top + "px auto auto " + rect.left + "px", width: rect.width + "px", height: rect.height + "px" });
      document.body.append(ghost);
      ghost.animate([{ opacity: .68, transform: "scaleY(1)" }, { opacity: 0, transform: "translateY(-10px) scaleY(.6)" }],
        { duration: 190, easing: "cubic-bezier(.2,.7,.2,1)" }).finished.then(() => ghost.remove(), () => ghost.remove());
    }
  }
  change(() => { context.day().tired = !context.day().tired; });
  if (lessMotion.matches) return;
  for (const node of document.querySelectorAll(".habit-shelf [data-toy]")) {
    const before = positions.get(node.dataset.toy);
    const after = node.getBoundingClientRect();
    const dx = before ? before.left - after.left : 0;
    const dy = before ? before.top - after.top : -8;
    if (!dx && !dy) continue;
    node.animate([{ transform: `translate(${dx}px,${dy}px)`, opacity: before ? 1 : 0 }, { transform: "translate(0,0)", opacity: 1 }],
      { duration: 250, easing: "cubic-bezier(.16,1,.3,1)" });
  }
}
function checkUrl(link) {
  if (link && !url(link)) throw new Error("Enter a complete http or https link.");
}
const context = {
  get w() { return workspace; },
  get media() { return media; },
  get date() { return date; },
  get part() { return route().part; },
  edit, confirm, close, say, checkUrl, mutate: change, toggleTired,
  bookPages: () => runLibrary("bookPages"),
  get commands() { return Object.entries(selectors); },
  studyRecords: () => study.findRecords(),
  guideRecords: async () => {
    if (!guideContent) guidePage(context);
    await guideRequest;
    return [...(guideContent?.content.querySelectorAll("[data-section]") || [])].map(section => ({
      name: section.querySelector("h2").textContent, detail: section.textContent, route: "prep", id: section.dataset.section, label: "Guide"
    }));
  },
  day: () => workspace.days[date] ??= {},
  persist: () => enqueue("workspace", workspace),
  persistMedia: () => enqueue("media", media),
  setHabit(id, value, effect) {
    change(() => { (context.day().habits ??= {})[id] = value; }, effect);
  },
  bump(id, amount, effect) {
    const value = entryFor(workspace, date).habits?.[id] ?? 0;
    context.setHabit(id, Math.max(0, value + amount), effect);
  },
  quickDsa(effect) {
    const first = !workspace.dsa.some((item) => item.date === date);
    change(() => {
      if (!workspace.settings.commitStart) workspace.settings.commitStart = date;
      workspace.dsa.push({ id: uid(), date, name: "Untitled problem", link: "", topic: "", difficulty: "Unspecified", solved: true, revisit: false, note: "" });
    }, effect);
    if (first) say("Problem logged. Add its details in DSA.");
  },
};
function navItem(title, id, page, cls) {
  const link = nav(el("span", {}, title), id, cls, id);
  link.setAttribute("aria-label", title);
  link.title = title;
  if (page === id) link.setAttribute("aria-current", "page");
  return link;
}
const shelves = {
  Library: ["notes", "reading", "dsa", "vision", "prep"],
  More: ["routine", "projects", "goals", "insights", "review", "settings"],
};
function buildNav(page) {
  const menu = (name, glyph) => {
    const links = shelves[name];
    return button(name, () => edit(name, [
      el("nav", { class: "directory" }, links.map(key => navItem(selectors[key], key, page, "side-link"))),
    ], null, { focus: false }), { cls: "mobile-tab", glyph, attrs: { "aria-current": links.includes(page) ? "page" : null } });
  };
  const bar = () => [
    navItem("Today", "today", page, "mobile-tab"),
    navItem("Habits", "habits", page, "mobile-tab"),
    navItem("Plan", "study", page, "mobile-tab"),
    menu("Library", "reading"), menu("More", "more"),
  ];
  $("#mobile-nav").replaceChildren(...bar());
  const command = button([icon("search"), el("kbd", {}, "⌘ K")], () => runLibrary("showSearch"),
    { cls: "command-button", attrs: { "aria-label": "Search and commands", title: "Search and commands (Ctrl or ⌘ + K)" } });
  const switchTheme = iconButton("Switch theme", "moon", () => {
    workspace.settings.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    context.persist();
    applyTheme();
    render({ navigation: false });
  }, { cls: "switch-theme" });
  switchTheme.append(icon("sun"));
  $("#top").replaceChildren(nav([icon("alps"), "Life OS"], "today", "wordmark"),
    el("nav", { class: "desktop-nav", attrs: { "aria-label": "Pages" } }, bar()),
    actions(command, switchTheme, iconButton("Quick capture", "plus", () => runLibrary("captureForm"), { cls: "top-capture" })));
}
sheet.addEventListener("click", event => {
  if (event.target.closest("a[href^='#']")) close();
});
function observeGoals(interaction) {
  const tasks = [...personalTasks(workspace,date), ...study.todayStudy(date)];
  const { done } = daySummary(workspace, date, tasks);
  if (done && interaction && lastDaily?.date === date && !lastDaily.done && !context.day().celebrated) {
    context.day().celebrated = true;
    context.persist();
    if (!lessMotion.matches) scatter(document.body, 26, "day-confetti");
    const ring=$(".today-ring")?.getBoundingClientRect();
    say("Day complete. Nicely done.",!ring || ring.bottom<0 || ring.top>innerHeight);
  }
  const newest=milestoneDays(workspace,date).at(-1);
  if(interaction && newest && newest!==lastMilestone && !done) {
    const marker="commit"+newest;
    if(!context.day()[marker]){
      context.day()[marker]=true;
      context.persist();
      say("Day "+newest+" badge unlocked. See your trophy shelf in Habits.");
      if(!lessMotion.matches)scatter(document.body,16,"day-confetti");
    }
  }
  lastMilestone=newest;
  lastDaily = { date, done };
}
function render({ navigation = false, interaction = false } = {}) {
  if (!workspace) return;
  date = today();
  const { page } = route();
  selectors.prep = guideName(tracker.plan);
  if (navigation || page !== activePage) buildNav(page);
  activePage = page;
  const reminder = exportDue(workspace, date) && el("aside", { class: "data-notice" }, sub("Time for this week’s backup."),
    button("Export backup", exportWorkspace, { glyph: "download" }));
  const current = document.activeElement;
  const key = current?.dataset.keep;
  const previousRing = $(".day-arc")?.dataset.percent;
  const life = $("#life");
  if (page!=="today") sceneState(null,new Date());
  $("#study").hidden = page !== "study";
  life.hidden = page === "study";
  if (page === "study") {
    study.showStudy({ scroll: navigation && location.hash.startsWith("#week/") });
  } else {
    const content = pageContent(page);
    if (reminder && page === "today") content.querySelector(".focus-layout").after(reminder);
    life.replaceChildren(...[page !== "today" && reminder, content].filter(Boolean));
    if (page === "today") {
      refreshHorizon($(".day-horizon", life), workspace, date);
      currentMinute=Math.floor(Date.now()/60000);
      if(interaction) ringMotion(previousRing==null?null:Number(previousRing));
    }
    if (key) life.querySelector('[data-keep="' + CSS.escape(key) + '"]')?.focus({ preventScroll: true });
  }
  if (interaction || page === "today" || lastDaily?.date !== date) observeGoals(interaction);
  if (navigation && !(page === "study" && location.hash.startsWith("#week/"))) {
    window.scrollTo(0, 0);
    const workspaceView = $("#workspace");
    workspaceView.toggleAttribute("data-keyboard-focus", keyboardFocus);
    workspaceView.focus({ preventScroll: true });
  }
  document.title = selectors[page] + " · Life OS";
}
function guidePage(ctx) {
  const intro = heading(selectors.prep, "A field guide for model behaviour and evals.");
  if (!guideContent) {
    if (!guideRequest) {
      guideRequest = fetch("prep.html").then((response) => {
        if (!response.ok) throw new Error("Guide unavailable");
        return response.text();
      }).then((html) => {
        guideContent = document.createElement("template");
        guideContent.innerHTML = html;
        if (route().page === "prep") render();
      }).catch(() => {
        guideRequest = null;
        const target = $("#guide-loading");
        if (target) target.replaceChildren(sub("Could not open the guide."), button("Retry", () => render()));
      });
    }
    return el("div", {}, intro, el("div", { id: "guide-loading" }, sub("Opening guide…")));
  }
  const content = guideContent.content.cloneNode(true);
  const sections = [...content.querySelectorAll("[data-section]")];
  const read = sections.filter((section) => ctx.w.guide[section.dataset.section]).length;
  const status = badge(read + " / " + sections.length + " sections read", read > 0);
  const markers = sections.map(section => el("i", { class: ctx.w.guide[section.dataset.section] ? "read" : "" }));
  status.setAttribute("role", "status");
  const index = el("aside", { class: "guide-index" }, el("h2", {}, "On this page"));
  for (const section of sections) {
    const id = section.dataset.section;
    section.id = "guide-" + id;
    const title = section.querySelector("h2").textContent;
    const shortcut = button(title, () => section.scrollIntoView({ block: "start" }), {
      glyph: ctx.w.guide[id] ? "check" : "next", attrs: { "data-read": ctx.w.guide[id] ? "" : null },
    });
    index.append(shortcut);
    if (ctx.w.guide[id]) section.classList.add("guide-read");
    const check = el("input", { type: "checkbox", checked: ctx.w.guide[id] || false, on: { change(event) {
      ctx.w.guide[id] = event.target.checked;
      ctx.persist();
      shortcut.toggleAttribute("data-read", event.target.checked);
      shortcut.replaceChildren(icon(event.target.checked ? "check" : "next"), title);
      section.classList.toggle("guide-read", event.target.checked);
      markers[sections.indexOf(section)].classList.toggle("read",event.target.checked);
      status.textContent = sections.filter((entry) => ctx.w.guide[entry.dataset.section]).length + " / " + sections.length + " sections read";
    } } });
    section.append(el("label", { class: "check-label" }, check, "Mark section read"));
  }
  for (const link of content.querySelectorAll("a")) {
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const resource = link.href;
    const state = el("input", { type: "checkbox", checked: !!ctx.w.resources[resource],
      attrs: { "aria-label": "Read " + link.textContent }, on: { change: () => {
        ctx.w.resources[resource] = state.checked;
        ctx.persist();
      } } });
    link.before(state);
  }
  const section = sections.find(item => item.dataset.section === ctx.part);
  if (section) requestAnimationFrame(() => section.scrollIntoView());
  return el("div", {}, intro, el("div", { class: "guide-layout" },
    panel(null, [el("div", { class: "guide-cover" }, emptyArt("reading"), el("div", { class: "guide-progress" }, status, el("div",{class:"chapters"},markers))),
      content], null, "guide"), index));
}
function settingsPage(ctx) {
  const name=input("firstName",ctx.w.settings.firstName??ctx.profileName??"",{maxLength:32,placeholder:"Your name"});
  name.addEventListener("input",()=>{ctx.w.settings.firstName=name.value.trim();ctx.persist();});
  const options=el("div",{class:"stack"},
    field("Greeting name",name),
    checked("Soft sounds",Boolean(ctx.w.settings.sounds),enabled=>{
      ctx.w.settings.sounds=enabled;prepareSound(enabled);sound(enabled,"water");ctx.persist();
    },"sounds"),
    checked("Tilt the landscape",Boolean(ctx.w.settings.tilt),async enabled=>{
      try { await setTilt(enabled,true);ctx.w.settings.tilt=enabled;ctx.persist(); }
      catch(error) { ctx.say(error.message); render(); }
    },"tilt"),
    sub("Tilt uses the device motion sensor. Reduced motion keeps the landscape still."),
    checked("Use 3D in the weekly garden",ctx.w.settings.garden3D!==false,enabled=>{
      ctx.w.settings.garden3D=enabled;ctx.persist();
    },"garden3d"),
    checked("Load remote vision images",ctx.w.settings.remoteImages===true,enabled=>{
      ctx.w.settings.remoteImages=enabled;ctx.persist();
    },"remote-images"),
    sub("Off by default. Turning this on contacts image hosts. Uploaded images always stay on this device."));
  const appearance = select("theme", [["system", "Follow time and device"], ["light", "Light"], ["dark", "Dark"]], ctx.w.settings.theme);
  appearance.addEventListener("change", () => {
    ctx.w.settings.theme = appearance.value;
    ctx.persist();
    applyTheme();
  });
  return el("div", {}, heading("Settings"), el("div", { class: "split" },
    panel("Appearance", [field("Theme", appearance),options]),
    panel("Backup and restore", el("div", { class: "stack" },
      sub("Your data lives in this browser or home-screen app. Export a JSON backup to move it to another device."),
      ctx.w.settings.lastExport && sub("Last export " + ctx.w.settings.lastExport),
      actions(button("Export backup", exportWorkspace, { cls: "primary", glyph: "download" }),
        button("Import backup", () => $("#workspace-import").click())),
      hasPolishBackup && button("Download pre-polish backup",async()=>download("life-os-before-polish.json",await store.get("before-polish"))),
      hasSnapshot && button("Download pre-focus backup",async()=>download("life-os-before-focus.json",await store.get("before-focus"))),
      beforeDesign && button("Download pre-redesign backup", () => download("life-os-before-redesign.json", beforeDesign)),
      el("input", { id: "workspace-import", type: "file", accept: ".json,application/json", hidden: true,
        on: { change: (event) => readFile(event, importWorkspace) } })))));
}
function exportWorkspace() {
  const old = workspace.settings.lastExport;
  try {
    workspace.settings.lastExport = date;
    const backup = encodeBackup(workspace, tracker, media);
    download("life-os-" + date + ".json", backup);
    enqueue("workspace", workspace);
    render();
    say("Backup exported.");
  } catch {
    workspace.settings.lastExport = old;
    say("Backup could not be exported.");
  }
}
async function importWorkspace(raw) {
  const incoming = decodeBackup(raw);
  incoming.workspace = upgradeWorkspace(incoming.workspace);
  if (incoming.tracker.plan) study.preparePlan(incoming.tracker.plan);
  edit("Restore workspace?", [sub("The selected backup replaces this device’s current workspace. A copy of the current workspace is kept before restoring.")],
    async () => {
      if (!store) throw new Error("Local storage is unavailable. Open the app in a browser window that allows storage.");
      await flush();
      await store.put({ "before-restore": { workspace, tracker, media }, ...incoming });
      ({ workspace, tracker, media } = incoming);
      applyTheme();
      if (tracker.plan) study.loadStudy(tracker.plan, tracker.progress[tracker.plan.id]);
      else study.unloadStudy();
      say("Workspace restored.");
    }, { submit: "Restore backup" });
}
async function readFile(event, apply) {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  try {
    if (file.size > 70 * 1024 * 1024) throw new Error("Choose a JSON file under 70 MB.");
    await apply(await file.text());
  } catch (error) { say(error instanceof SyntaxError ? "Choose a valid JSON file." : error.message); }
}
function attachPlan(plan) {
  if (!tracker.plan && !workspace.projects.length) {
    workspace.projects = projectsFromPlan(plan);
    enqueue("workspace",workspace);
  }
  tracker.plan = plan;
  enqueue("tracker",tracker);
}
function loadPlan(raw) {
  const plan = parsePlan(JSON.parse(raw));
  study.preparePlan(plan);
  edit(tracker.plan ? "Update study plan" : "Load study plan", [
    sub(tracker.plan && tracker.plan.id !== plan.id
      ? "This is a different plan. Progress for your other plan stays in your backup."
      : "The plan stays on this device. Your saved checkmarks and notes are matched by their existing IDs."),
  ], () => {
    study.loadStudy(plan, tracker.progress[plan.id]);
    attachPlan(plan);
    say("Study plan loaded.");
  }, { submit: "Apply plan" });
}
async function restoreProgress(raw) {
  const value = JSON.parse(raw);
  if (Array.isArray(value?.tasks)) return loadPlan(raw);
  if (!parseProgress(value)) throw new Error("Choose an exported study progress file.");
  return study.importProgress(value);
}
$("#sheet-close").addEventListener("click", close);
sheet.addEventListener("close", () => {
  $("#sheet-avatar").replaceChildren();
  if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
});
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!onSave) return;
  const submit = $("#sheet-submit");
  if (submit.disabled) return;
  submit.disabled = true;
  try {
    const values = Object.fromEntries(Array.from(new FormData(form), ([key, value]) => [key, typeof value === "string" ? value.trim() : value]));
    const feedback = sheetFeedback;
    await onSave(values);
    enqueue("workspace", workspace);
    await flush();
    close();
    render({ interaction: true });
    if (feedback) {
      const effect=typeof feedback==="string"?{id:feedback}:feedback;
      playToy($("#life"), effect, new Map());
      flyFrom(effect.id,habitStart);
      sound(workspace.settings.sounds,effect.id);
    }
    habitStart=null;
  } catch (error) { $("#sheet-error").textContent = error.message; }
  finally { submit.disabled = false; }
});
$("#choose-study-plan").addEventListener("click", () => $("#study-plan-file").click());
$("#study-import").addEventListener("click", () => $("#study-progress-file").click());
$("#study-plan-file").addEventListener("change", (event) => readFile(event, loadPlan));
$("#study-progress-file").addEventListener("change", (event) => readFile(event, restoreProgress));
$("#capture").append(icon("plus"));
$("#capture").classList.add("primary");
$("#capture").addEventListener("click", () => runLibrary("captureForm"));
$(".skip-link").addEventListener("click", (event) => {
  event.preventDefault();
  $("#workspace").setAttribute("data-keyboard-focus", "");
  $("#workspace").focus();
});
function locateHabit(event) {
  if (!sheet.open) habitStart=habitOrigin(event.target);
}
document.addEventListener("pointerdown", event => {
  keyboardFocus = false;
  prepareSound(workspace?.settings.sounds);
  locateHabit(event);
}, { capture: true });
document.addEventListener("keydown", event => {
  keyboardFocus = true;
  if (event.key==="Enter" || event.key===" ") locateHabit(event);
}, { capture: true });
window.addEventListener("hashchange", () => {
  if (sheet.open) close();
  if (!lessMotion.matches && !keyboardFocus && document.startViewTransition) {
    const transition = document.startViewTransition(() => render({ navigation: true }));
    transition.ready.catch(error => {
      if (error.name !== "AbortError") console.error(error);
    });
    return;
  }
  render({ navigation: true });
  if (!lessMotion.matches && !keyboardFocus) {
    const panel = route().page === "study" ? $("#study") : $("#life");
    panel.animate([{ transform: "translateY(4px)" }, { transform: "translateY(0)" }],
      { duration: 190, easing: "cubic-bezier(.2,.75,.3,1)" });
  }
});
window.addEventListener("keydown", (event) => {
  if (!workspace || event.repeat || event.defaultPrevented) return;
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    if (!$("#editor").open) runLibrary("showSearch");
  }
  if (event.altKey && event.shiftKey && event.code === "KeyN") {
    event.preventDefault();
    if (!$("#editor").open) runLibrary("captureForm");
  }
});
systemTheme.addEventListener("change", applyTheme);
narrow.addEventListener("change", () => { if (route().page === "today") render(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
setInterval(() => {
  if (document.hidden || !workspace) return;
  if (document.documentElement.dataset.sky !== lightAt(new Date().getHours())) applyTheme();
  if (date !== today() && !sheet.open) render();
  if (route().page==="today" && currentMinute!==Math.floor(Date.now()/60000) && !sheet.open){
    const previous=$(".now-title")?.textContent;
    render();
    if(!lessMotion.matches && previous!==$(".now-title")?.textContent)
      $(".now-title")?.classList.add("new-block");
  }
  if (route().page === "today" && !document.hidden) refreshHorizon($(".day-horizon"), workspace, date);
}, 1000);

let pull;
const handle = $("#sheet-handle");
handle.addEventListener("pointerdown", (event) => {
  if (!narrow.matches || !event.isPrimary || event.button !== 0) return;
  pull = { start: event.clientY, time: performance.now() };
  handle.setPointerCapture(event.pointerId);
  sheet.classList.add("sheet-drag");
});
handle.addEventListener("pointermove", (event) => {
  if (!pull) return;
  sheet.style.setProperty("--sheet-drag", Math.max(0, event.clientY - pull.start) + "px");
});
function releaseSheet(event, allow) {
  if (!pull) return;
  const delta = event.clientY - pull.start;
  const speed = delta / Math.max(1, performance.now() - pull.time);
  pull = null;
  sheet.classList.remove("sheet-drag");
  if (allow && (delta > 88 || delta > 30 && speed > .6)) close();
  sheet.style.removeProperty("--sheet-drag");
}
handle.addEventListener("pointerup", (event) => releaseSheet(event, true));
handle.addEventListener("pointercancel", (event) => releaseSheet(event, false));
document.addEventListener("click", (event) => {
  if (event.isTrusted && event.pointerType === "touch" && event.target.closest("button, input[type=checkbox], .mobile-tab")) {
    navigator.vibrate?.(8);
  }
}, { capture: true });

applyTheme();
try {
  store = await openStore(localStorage, date);
  [workspace, tracker, media] = await Promise.all([store.get("workspace"), store.get("tracker"), store.get("media")]);
} catch {
  workspace = upgradeWorkspace(fresh(date));
  tracker = { plan: null, progress: {} };
  writeAlert("Browser storage is unavailable. Work in this tab, then export a backup.");
}
media ??= {};
if(store) {
  beforeDesign=await store.get("before-alpine");
  hasSnapshot=await store.has("before-focus");
  hasPolishBackup=await store.has("before-polish");
}
if(workspace.settings.tilt)setTilt(true,false).catch(()=>{});
if(localSite && navigator.onLine && workspace.settings.firstName==null){
  const profile=new AbortController();
  addEventListener("pagehide",()=>profile.abort(),{once:true});
  fetch("./personal/profile.json",{cache:"no-store",signal:profile.signal}).then(r=>r.ok?r.json():null).then(data=>{
    if(typeof data?.name==="string") {
      context.profileName=data.name;
      if(route().page==="today" && $(".day-horizon")){
        $(".day-horizon").dataset.name=data.name;
        refreshHorizon($(".day-horizon"),workspace,date);
      }
    }
  }).catch(()=>{});
}
study.connectStudy({
  saveProgress(backup) {
    tracker.progress[backup.plan] = backup;
    enqueue("tracker", tracker);
    if (route().page !== "study") render({ interaction: true });
    else if (lastDaily) observeGoals(true);
  },
  backupStudy(backup) { enqueue("before-study-restore", backup); },
});
if (tracker.plan) {
  try { study.loadStudy(tracker.plan, tracker.progress[tracker.plan.id]); }
  catch { say("The saved plan is backed up. Load a valid plan from Study plan."); }
}
$("#loading").remove();
if (store && !tracker.plan && localSite) {
  fetch("./plan.json", { cache: "no-store" }).then(async response => {
    if (!response.ok) return;
    const plan = parsePlan(await response.json());
    if (tracker.plan || sheet.open) return;
    study.loadStudy(plan, tracker.progress[plan.id]);
    attachPlan(plan);
    render();
  }).catch(() => {});
}
applyTheme();
render({ navigation: true });
const warmLibrary = () => loadLibrary().catch(() => {});
if (window.requestIdleCallback) requestIdleCallback(warmLibrary, { timeout: 600 });
else setTimeout(warmLibrary, 180);
if ("serviceWorker" in navigator) navigator.serviceWorker.register("./sw.js").catch(() => {});
