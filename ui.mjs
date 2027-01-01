import { glyphs } from "./icons.mjs";

export function icon(name) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", name === "alps" ? "0 0 24 24" : "0 0 256 256");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("stroke", "none");
  svg.setAttribute("stroke-width", "1.8");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("icon");
  svg.innerHTML = glyphs[name] || glyphs.notes;
  return svg;
}
export const $ = (selector, root = document) => root.querySelector(selector);
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  const { class: cls, attrs, on, ...other } = props;
  if (cls) node.className = cls;
  Object.assign(node, other);
  for (const [key, value] of Object.entries(attrs || {})) if (value != null) node.setAttribute(key, value);
  for (const [key, listener] of Object.entries(on || {})) node.addEventListener(key, listener);
  node.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}
export function button(label, click, { cls = "", glyph, attrs, ...options } = {}) {
  return el("button", { class: cls, type: "button", attrs, on: { click }, ...options }, glyph && icon(glyph), label);
}
export const nav = (title, route, cls = "", glyph) => el("a", { href: "#" + route, class: cls }, glyph && icon(glyph), title);
export function url(value) {
  if (!value) return "";
  try {
    const target = new URL(value);
    return ["https:", "http:"].includes(target.protocol) && !target.username && !target.password ? target.href : "";
  } catch { return ""; }
}
export function external(label, href, cls = "") {
  const target = url(href);
  return target && el("a", { href: target, target: "_blank", rel: "noopener noreferrer", class: cls }, label, icon("arrow"));
}
export function iconLink(label, route, glyph) {
  return el("a", { href: "#" + route, class: "icon-pad", attrs: { "aria-label": label, title: label } }, icon(glyph));
}
export function iconButton(label, glyph, click, options = {}) {
  return button("", click, { ...options, glyph, cls: "icon-pad " + (options.cls || ""),
    attrs: { "aria-label": label, title: label, ...options.attrs } });
}
const blankArt = (kind) => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 120 82");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("blank-art");
  const design = {
    books: '<path class="blank-fill" d="M28 24h17v42H28zM48 19h16v47H48zm22 9 13-5 14 36-13 5z"/>',
    notes: '<path class="blank-fill" d="M34 15h40l13 13v36H34z"/><path class="blank-line" d="M44 34h27m-27 8h29m-29 8h17"/>',
    tiles: '<path class="blank-fill" d="m44 16 14 8v16l-14 8-14-8V24zm29 15 14 8v16l-14 8-14-8V39z"/>',
    vision: '<rect class="blank-fill" x="30" y="16" width="58" height="47" rx="8"/><path class="blank-line" d="m31 55 16-13 10 7 15-17 15 17"/><circle class="blank-line" cx="47" cy="28" r="4"/>',
    plant: '<path class="blank-fill" d="M38 46h43l-7 19H45zM57 40c-16-1-22-11-20-19 11 0 20 7 20 19Zm5-3c1-15 8-21 21-22-1 12-8 20-21 22Z"/><path class="blank-line" d="M59 46V26"/>',
  };
  svg.innerHTML = '<ellipse cx="60" cy="69" rx="44" ry="7" class="blank-shadow"/>' + (design[kind] || design.plant) +
    '<path class="blank-line" d="M19 25v9m-4.5-4.5h9m76-13v8m-4-4h8"/>';
  return svg;
};
export const p = (text, cls = "") => el("p", { class: cls }, text);
export const sub = (text) => p(text, "muted");
export const heading = (title, detail, action) => el("header", { class: "page-head" },
  el("div", {}, el("h1", {}, title), detail && sub(detail)), action);
export function panel(title, contents, action, cls = "") {
  return el("section", { class: "surface " + cls },
    title && el("header", { class: "surface-head" }, el("h2", {}, title), action), contents);
}
export const empty = (message, action, kind) => el("div", { class: "empty-state" }, blankArt(kind), sub(message), action);
export const actions = (...items) => el("div", { class: "actions" }, items);
export const badge = (text, active = false) => el("span", { class: "badge" + (active ? " active" : "") }, text);
export const row = (name, detail, controls, leading) =>
  el("div", { class: "record-row" }, leading, el("div", { class: "record-text" }, el("strong", {}, name), detail && sub(detail)), controls);
export const field = (title, input) => el("label", { class: "life-field" }, el("span", {}, title), input);
export function input(name, value = "", opts = {}) {
  return el("input", { name, value, type: "text", maxLength: 500, ...opts });
}
export function area(name, value = "", opts = {}) {
  return el("textarea", { name, value, rows: 3, maxLength: 18000, ...opts });
}
export function select(name, values, choice) {
  return el("select", { name }, values.map((entry) => {
    const [value, label] = Array.isArray(entry) ? entry : [entry, entry];
    return el("option", { value, selected: String(choice) === String(value) }, label);
  }));
}
export function checked(name, flag, action, key) {
  return el("label", { class: "check-label" }, el("input", { type: "checkbox", checked: Boolean(flag), attrs: { "data-keep": key },
    on: action ? { change: (event) => action(event.target.checked) } : undefined }), name);
}
export function svgRing(amount, total, label) {
  const fraction = total > 0 ? Math.min(1, amount / total) : 0;
  const graphic = el("div", { class: "life-ring", attrs: { role: "img", "aria-label": label } }, el("span", {}, Math.round(fraction * 100) + "%"));
  graphic.style.setProperty("--arc", fraction * 360 + "deg");
  return graphic;
}
export const formValues = (form) => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));
export function requireText(value, message = "Enter a title.") {
  if (!value?.trim()) throw new Error(message);
  return value.trim();
}
export function searchField(placeholder, value, action) {
  return el("label", { class: "search-field" }, icon("search"), el("input", { type: "search", placeholder, value,
    attrs: { "aria-label": placeholder }, on: { input: (event) => action(event.target.value) } }));
}
export function download(filename, raw) {
  const objectURL = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
  const anchor = el("a", { href: objectURL, download: filename });
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectURL), 60_000);
}
