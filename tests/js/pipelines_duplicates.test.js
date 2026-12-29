// The pipelines duplicates tab (trackers/pipelines/web/ext.js): a group staged in duplicates.json is a card of its own tab, with the rows side by side and accept / hold / reject on each decision.
"use strict";
var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var stub = require("./stub_page.js");

var EXT = fs.readFileSync(path.join(stub.ROOT, "trackers", "pipelines", "web", "ext.js"), "utf8");

function page(fuel) {
  var row = function (role, pid, n, seg) { return {role: role, pid: pid, row: n, name: "Alpha", segment: seg, status: "operating"}; };
  var data = {built: "2026-12-28T09:00:00-04:00", dirs: ["a"], scope: {commodity: "oil", countries: ["X"]}, pipelines: [
    {pid: "P1", name: "Alpha", commodity: "oil", fuel: "oil", scope_countries: ["X"], segments: [], items: [],
      lines: [{key: "a::P1|5|c", pid: "P1", dir: "a", kind: "fill", column: "c", severity: "major", tier: "high", decision: null}]},
    {pid: "dup:g", dup: true, dup_pids: ["P1", "P2"], name: "Alpha twins", commodity: "oil", fuel: "oil", scope_countries: ["X"], segments: [], lines: [],
      items: [{key: "a::P1|5|__DEDUPE__:g:0", dir: "a", kind: "dedupe", action: "delete", head: "P1 · Alpha", group: "g", group_label: "Alpha twins", group_why: "Entered twice.",
        urls: ["https://x.example/1"], confidence: "Y", why: "Same line.", keep_ids: ["P2"], keep_rows: [9], drop_row: 5, sheet_row: 5, compare: [row("drop", "P1", 5, "main"), row("keep", "P2", 9, "")],
        loses: [{column: "SegmentName", value: "main", kept: []}], call: null, reviewed: false}]}]};
  var saved = [];
  var store = {caps: {decide: true}, whoami: function () { return Promise.resolve("BL"); }, load: function () { return Promise.resolve(data); },
    call: function (rows) { saved.push(rows); return Promise.resolve([]); }};
  var P = stub.page({globals: {StaticStore: store, location: {hash: "#/?fuel=" + (fuel || "crude")}}, after: [[EXT, "ext.js"]]});
  P.saved = saved;
  return P;
}
function openTab(P, name) {
  var btn = {getAttribute: function () { return name; }};
  P.$("qtabs")._listeners.click.forEach(function (fn) { fn({target: {closest: function () { return btn; }}}); });
}

test("a staged group is listed on the duplicates tab only", function () {
  var P = page();
  return P.booted.then(function () {
    assert.match(P.$("qtabs").innerHTML, /duplicates <span class="n">1<\/span>/);
    assert.doesNotMatch(P.$("pipes").innerHTML, /Alpha twins/);
    openTab(P, "duplicates");
    assert.match(P.$("pipes").innerHTML, /Alpha twins/);
    assert.match(P.$("pipes").innerHTML, /P1, P2/);
  });
});

test("the card shows the rows side by side, then the decision with its buttons", function () {
  var P = page();
  return P.booted.then(function () {
    openTab(P, "duplicates");
    var card = P.$("card").innerHTML;
    assert.match(card, /These 2 rows look like one pipeline entered more than once/);
    assert.match(card, /<tr class="drop"><td>5 /);
    assert.match(card, /every row: name Alpha · status operating/);
    assert.match(card, /<details class="igroup" data-g="dedupe" open><summary>decisions/);
    assert.match(card, /same pipeline as P2/);
    assert.match(card, /judgment call/);
    assert.match(card, />loses 1 value</);
    ["accept", "hold", "reject"].forEach(function (c) { assert.match(card, new RegExp('data-icallbtn="' + c + '"')); });
    assert.doesNotMatch(card, /data-bulk=/);
    assert.doesNotMatch(card, /all fields/);       // every field of the record is drawn
  });
});

test("with the group filtered out, the empty tab says the filters hide it", function () {
  var P = page("gas");
  return P.booted.then(function () {
    openTab(P, "duplicates");
    assert.match(P.$("card").innerHTML, /The filters hide 1 group,/);
  });
});
