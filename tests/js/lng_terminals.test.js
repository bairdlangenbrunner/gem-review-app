// The LNG terminals page over one made-up terminal: the page boots with trackers/lng_terminals/web/ext.js, and its own blocks (link checks, new rows, timeline, captive power) draw.
"use strict";
var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var stub = require("./stub_page.js");

var GEO_JS = fs.readFileSync(path.join(stub.ROOT, "review_core", "web", "geo.js"), "utf8");
var EXT = fs.readFileSync(path.join(stub.ROOT, "trackers", "lng_terminals", "web", "ext.js"), "utf8");
var URL1 = "https://www.example.com/press/capacity", URL2 = "https://www.example.com/press/other";

function page(data) {
  var none = function () { return Promise.resolve([]); };
  return stub.page({globals: {StaticStore: {caps: {decide: true, item: true}, whoami: function () { return Promise.resolve("RR"); }, load: function () { return Promise.resolve(data); },
    decide: none, item: none, flag: none}}, before: [[GEO_JS, "geo.js"]], after: [[EXT, "ext.js"]]});
}
function line(rid, extra) {
  return Object.assign({key: "a::" + rid, record_id: rid, pid: "T1", dir: "a", kind: "value", column: "Capacity", columns: ["Capacity"], cells: [], severity: "major", tier: "high",
    unit_text: "", current: "2", proposed: "3", current_ref: [], proposed_refs: [URL1, URL2], remove_refs: [], link_checks: {}, warnings: [], not_in_export: [],
    decision: null, reviewed: false, decided_by: null, decided_at: null, rechecked: true, reverified: true}, extra || {});
}
function dataset(lines) {
  return {built: "2026-01-01T09:00:00-05:00", dirs: ["a"], scope: {}, countries: ["Atlantis"], columns: ["Capacity"],
    terminals: [{pid: "T1", name: "Testport LNG Terminal", country: "Atlantis", dir: "a", units: [], lines: lines, items: []}]};
}
function draw(lines) {
  var P = page(dataset(lines));
  return P.booted.then(function () {
    var A = P.app.api;
    A.S.pipe = 0; A.S.tab = "all"; A.renderCard();
    return P.$("card").innerHTML;
  });
}

test("a link says what its check found, and a link with no saved check says so", function () {
  var checks = {}; checks[URL1] = {ok: false, words: ["3 mtpa"], why: "not found on the page", when: "2026-01-02"};
  return draw([line("cap", {link_checks: checks, warnings: ["This would remove 1 link GEM has now."]})]).then(function (h) {
    assert.match(h, /check failed/);
    assert.match(h, /not found on the page/);
    assert.match(h, /no check on file/);
    assert.match(h, /This would remove 1 link/);
  });
});

test("captive hardware and a field the export no longer has are named on the card", function () {
  return draw([line("cg", {kind: "captive", column: "CaptiveGasPower", columns: ["CaptiveGasPower"], current: "", proposed: "True", not_in_export: ["FIDYear"],
    captive: {captive_category: "mechanical_drive", hardware_summary: "Two gas turbines"}})]).then(function (h) {
    assert.match(h, /Two gas turbines/);
    assert.match(h, /not in GEM now: FIDYear/);
  });
});
