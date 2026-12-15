// The "undecided" count in the decision menu counts the questions and watch items on a card that always shows them (GOGPT's new, leads and watch cards), so on the leads and questions tab it agrees with the state menu and the list. A tracked plant's own questions still count only when a filter puts items in view.
// app.js and trackers/gogpt/web/ext.js are loaded whole in a fresh VM context with a small stub of the page (stub_page.js), the way the page boots them.
"use strict";
var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var stub = require("./stub_page.js");

var GEO_JS = fs.readFileSync(path.join(stub.ROOT, "review_core", "web", "geo.js"), "utf8");
var GOGPT_EXT = fs.readFileSync(path.join(stub.ROOT, "trackers", "gogpt", "web", "ext.js"), "utf8");

function page(data) {
  var store = {
    caps: {decide: true, item: true},
    whoami: function () { return Promise.resolve("BL"); },
    load: function () { return Promise.resolve(data); },
    decide: function () { return Promise.resolve([]); },
    item: function () { return Promise.resolve([]); },
    flag: function () { return Promise.resolve([]); }
  };
  return stub.page({globals: {StaticStore: store}, before: [[GEO_JS, "geo.js"]], after: [[GOGPT_EXT, "ext.js"]]});
}

var PR = "https://www.example.com/press/2026-05-18-brandywine";
function item(pid, rid, extra) {
  var it = {key: "a::" + rid, record_id: rid, pid: pid, dir: "a", kind: "monitor", monitor_kind: "new_to_tracker", lead_for: "",
            item: "", monitor_reason: "A peaker in a utility plan.", links: [PR], researcher_notes: "", group: 8, group_label: "new plants and units",
            checks: [51], call: null, call_note: "", decided_by: null, decided_at: null, pm: false, irp: false};
  Object.keys(extra || {}).forEach(function (k) { it[k] = extra[k]; });
  return it;
}
function dataset() {
  var units = [{gem_unit_id: "G1", unit_name: "F701", status: "operating", irp_box: "no"}];
  return {
    built: "2026-12-15T09:00:00-05:00", dirs: ["a"], us: true,
    scope: {country: "United States", states: ["Kentucky"], quarter: "q4-2026"},
    groups: [{id: 8, label: "new plants and units", rows: [{row: 51, label: "leads"}]}],
    plants: [
      {pid: "L1", plant_pid: "L1", card_kind: "plant", name: "Brandywine power facility", dir: "a", country: "United States", state: "Kentucky", units: units,
       lines: [], items: [item("L1", "L1:G1:qa-status-1", {kind: "concern", concern_type: "Status"})]},
      {pid: "new:patapsco-peaker", plant_pid: "", card_kind: "addition", name: "Patapsco peaker", dir: "a", country: "United States", state: "Kentucky", units: [],
       lines: [], items: [item("new:patapsco-peaker", "us-ky:new:monitor-9"), item("new:patapsco-peaker", "us-ky:new:monitor-10", {call: "dismissed", decided_by: "BL", decided_at: "2026-12-15T10:00:00-05:00"})]}
    ]
  };
}
function find(A, pid) { var hit = -1; A.cards().forEach(function (p, i) { if (p.pid === pid) hit = i; }); return hit; }

test("the undecided count includes the open items on a leads card, not a tracked plant's questions", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var A = P.app.api;
    A.S.hideDone = false;
    A.FS.status = []; A.refilter(true);
    A.selectPipe(find(A, "new:patapsco-peaker"));       // the leads and questions tab
    var chip = A.facetCounts("decision", ["undecided", "accept", "hold", "reject", "suggest"]);
    assert.equal(chip.undecided, 1);                    // the open watch item on the leads card; the decided one and the plant's question are left out
  });
});
