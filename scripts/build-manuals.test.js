"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { faults, isChecked, published, revise, fromSet } = require("./build-manuals.js");

const BUTTONS = ["+ Control Pad", "A Button", "R Button"];
const good = () => ({
  id: "a-game-us", title: "A Game", region: "US",
  manual: { archive: "a-game-manual", pages: 20, cover: 0, spreads: true, lang: ["en"] },
  controls: [{ press: ["A Button"], does: "Jump" }],
  sources: [{ archive: "a-game-manual", page: 4 }],
  checks: [{ method: "page-picture", archive: "a-game-manual", page: 4, date: "2026-12-28" }],
});
const second = (url) => ({ method: "second-source", url, date: "2026-12-28" });

test("a good record has no faults", () => assert.deepEqual(faults(good(), "a-game-us", BUTTONS), []));

test("a scan alone is enough, without controls", () => {
  const r = good();
  delete r.controls; delete r.sources; delete r.checks;
  assert.deepEqual(faults(r, "a-game-us", BUTTONS), []);
  assert.equal(published(r).checked, false);
});

test("a button the console doesn't have is refused", () => {
  const r = good();
  r.controls[0].press = ["X Button"];
  assert.match(faults(r, "a-game-us", BUTTONS).join(), /no "X Button"/);
  r.controls[0].press = ["A Button up"];
  assert.match(faults(r, "a-game-us", BUTTONS).join(), /no "A Button up"/);
  r.controls[0].press = ["+ Control Pad up"];
  assert.deepEqual(faults(r, "a-game-us", BUTTONS), []);
});

test("controls need a source, and checked can't be written by hand", () => {
  const r = good();
  delete r.sources;
  r.checked = true;
  const f = faults(r, "a-game-us", BUTTONS).join();
  assert.match(f, /need sources/);
  assert.match(f, /unknown field "checked"/);
});

test("checked needs the page's picture and something else", () => {
  const r = good();
  assert.equal(isChecked(r), false);
  r.checks.push(Object.assign({}, r.checks[0], { page: 5 }));
  assert.equal(isChecked(r), false);
  r.checks.push(second("https://example.org/controls"));
  assert.equal(isChecked(r), true);
  r.checks = [second("https://example.org/controls"), { method: "ocr-text", archive: "a-game-manual", date: "2026-12-28" }];
  assert.equal(isChecked(r), false);
});

test("a guide site known to be wrong can't confirm anything", () => {
  const r = good();
  r.checks.push(second("https://www.almarsguides.com/x"));
  assert.match(faults(r, "a-game-us", BUTTONS).join(), /not accepted/);
});

test("rev goes up only for a changed record, and a removed one is retired", () => {
  const a = published(good()), b = Object.assign(published(good()), { id: "b-us" });
  const one = revise("gba", [a, b], null, "2026-01-01");
  assert.deepEqual(revise("gba", [a, b], one, "2026-02-02"), one);
  const two = revise("gba", [Object.assign({}, a, { title: "New" })], one, "2026-02-02");
  assert.equal(two.version, 2);
  assert.deepEqual(two.records.map((r) => [r.rev, !!r.retired, r.updatedAt]), [[2, false, "2026-02-02"], [2, true, "2026-02-02"]]);
});

test("a set's line becomes a record with only a manual", () => {
  const [r] = fromSet({ archive: "a-set", region: "US", lang: ["en"], manuals: [{ title: "Pokémon: Tom's & Co.", file: "Pokemon (USA).pdf", pages: 12 }] });
  assert.equal(r.id, "pokemon-toms-and-co-us");
  assert.deepEqual(r.manual, { archive: "a-set", file: "Pokemon (USA).pdf", pages: 12, cover: 0, lang: ["en"] });
  assert.deepEqual(faults(r, r.id, BUTTONS), []);
});

test("a manual needs its number of pictures", () => {
  const r = good();
  delete r.manual.pages;
  assert.match(faults(r, "a-game-us", BUTTONS).join(), /manual.pages/);
});
