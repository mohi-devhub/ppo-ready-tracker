import test from "node:test";
import assert from "node:assert/strict";
import { fresh } from "../model.mjs";
import { upgradeWorkspace, snapshot, decodeBackup, encodeBackup } from "../storage.mjs";
import { existsSync, readFileSync } from "node:fs";
const day = "2027-01-03";
test("existing records and unknown fields survive upgrade and restore, including media", () => {
  const workspace = fresh(day);
  Object.assign(workspace, {
    days: { [day]: { journal: "Morning", habits: { water: 750, exercise: 1 }, tired: true } },
    guide: { judges: true }, futureField: [1,2,3],
    reviews: { [day]: { wins: "OK", slipped: "", priorities: ["Read"] } },
    dsa: [{ id: "x", name: "A", topic: "", link: "", date: day, difficulty: "Easy", note: "", solved: true }],
    reading: [{ id: "r", title: "Title", date: day, link: "", takeaway: "One", tags: [] }],
    goals: [{ id: "g", title: "Goal", progress: 32, habits: ["exercise"], projects: [], period: "monthly" }],
    vision: [{ id: "abc", theme: "Outside", text: "", url: "" }],
    notes: [{ id: "n", title: "A", body: "[[B]]", tags: [], date: day }],
    books: [{ id: "book", title: "B", status: "Reading" }],
    pages: [{ id: "p", date: day, book: "book", pages: 22 }],
    time: [{ id: "t", date: day, category: "ml", minutes: 17 }]
  });
  const records = { workspace, media: { abc: "data:image/png;base64,AAAA" }, tracker: { plan: null, progress: {} } };
  const archive = snapshot({ ...records, earlier: "old" }, { prev: "legacy" }, day);
  assert.deepEqual(decodeBackup(archive), records);
  assert.deepEqual(JSON.parse(archive).history, { earlier: "old" });
  assert.equal(JSON.parse(archive).legacy.prev, "legacy");
  const updated = upgradeWorkspace(workspace);
  assert.deepEqual(updated, upgradeWorkspace(updated));
  for (const [name, value] of Object.entries(workspace)) assert.deepEqual(updated[name], value);
  updated.tasks.push({ id: "a", date: day, title: "Read", done: false });
  updated.resources.link = true;
  assert.deepEqual(decodeBackup(encodeBackup(updated, records.tracker, records.media)), { ...records, workspace: updated });
});
test("private plan retains every record after snapshot and restore", {skip: !existsSync("plan.json")}, () => {
  const plan = JSON.parse(readFileSync("plan.json", "utf8"));
  const saved = snapshot({tracker:{plan,progress:{}}}, {}, day);
  assert.deepEqual(decodeBackup(saved).tracker.plan, plan);
});
