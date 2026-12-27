// A republished page keeps the filters saved in the reviewer's browser (Baird 2026-12-22).
"use strict";
var test = require("node:test");
var assert = require("node:assert");
var stub = require("./stub_page.js");

function line(pid, decision) {
  return {key: "a::" + pid, record_id: pid, pid: pid, dir: "a", kind: "fill", column: "Start year", severity: "major", tier: "high", unit_name: "1",
          current: "", proposed: "1996", current_ref: [], proposed_refs: [], verifications: {}, decision: decision, reviewed: !!decision, decided_by: null, decided_at: null};
}
function data(firstDecision) {
  return {built: "2026-12-22T00:00:00-05:00", dirs: ["a"], scope: {id: "x"},
          cards: [{pid: "P1", name: "one", dir: "a", lines: [line("P1", firstDecision)], items: []},
                  {pid: "P2", name: "two", dir: "a", lines: [line("P2", null)], items: []}]};
}
function open(d, storage) {
  var store = {caps: {decide: true}, whoami: function () { return Promise.resolve("BL"); }, load: function () { return Promise.resolve(d); }};
  return stub.page({globals: {StaticStore: store, localStorage: storage},
                    after: [["ReviewApp.define({cards_key: 'cards', routeKey: function () { return 'k'; }});", "t.js"]]});
}

test("a saved card the rebuild decided does not reset the saved filters", async function () {
  var storage = stub.memoryStorage(), key = "k";
  storage.setItem(key, "#/P1?q=o");
  var P = open(data("accept"), storage);
  await P.booted;
  assert.strictEqual(P.app.api.FS.q, "o");
  assert.strictEqual(P.app.api.FS.decision, "undecided");
  assert.match(storage.getItem(key), /q=o/);
});

test("the same filters come back when the address still carries them", async function () {
  var storage = stub.memoryStorage();
  storage.setItem("k", "#/P1?q=o");
  var store = {caps: {decide: true}, whoami: function () { return Promise.resolve("BL"); }, load: function () { return Promise.resolve(data("accept")); }};
  var P = stub.page({globals: {StaticStore: store, localStorage: storage, location: {hash: "#/P1?q=o"}},
                     after: [["ReviewApp.define({cards_key: 'cards', routeKey: function () { return 'k'; }});", "t.js"]]});
  await P.booted;
  assert.strictEqual(P.app.api.FS.q, "o");
});
