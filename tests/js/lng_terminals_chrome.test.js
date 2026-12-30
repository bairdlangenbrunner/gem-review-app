// The LNG terminals "copy for Chrome" message: one terminal's accepted changes, worded for the LNG form, where a status or a year is an entry on a timeline and not a box.
"use strict";
var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var stub = require("./stub_page.js");

var GEO_JS = fs.readFileSync(path.join(stub.ROOT, "review_core", "web", "geo.js"), "utf8");
var EXT = fs.readFileSync(path.join(stub.ROOT, "trackers", "lng_terminals", "web", "ext.js"), "utf8");
var OLD = "https://www.example.com/old", NEW = "https://www.example.com/new", GONE = "https://www.example.com/gone";

function line(rid, extra) {
  return Object.assign({key: "a::" + rid, record_id: rid, pid: "T100", dir: "a", kind: "value", column: "Capacity", columns: ["Capacity"], ref_col: "Capacity [ref]", cells: [], severity: "major", tier: "high",
    units: ["G1"], unit_text: "", current: {Capacity: "2"}, proposed: "3", proposed_values: {Capacity: "3"}, current_ref: [OLD], proposed_refs: [OLD, NEW], remove_refs: [], link_checks: {}, warnings: [], not_in_export: [],
    notes: "", delete: false, in_gem: false, value_in_gem: false, decision: "accept", reviewed: true, decided_by: null, decided_at: null, rechecked: false, reverified: false}, extra || {});
}
function timeline(rid, event, extra) {
  return line(rid, Object.assign({kind: "timeline", column: "Status timeline", columns: ["Status timeline"], ref_col: "Status [ref]", current: {}, proposed: event.status + " " + event.year, proposed_values: {}, current_ref: [], proposed_refs: [NEW],
    event: Object.assign({status: "", sub_status: "", year: "", part: "", planned: false, stated: "", note: ""}, event)}, extra || {}));
}
function message(lines, over) {
  var card = Object.assign({pid: "T100", terminal_id: "T100", name: "Testport LNG Terminal", country: "Atlantis", area: "", dir: "a", units: [{unit_id: "G1", UnitName: "Phase 1"}], lines: lines, items: []}, over || {});
  lines.forEach(function (l) { l.pid = card.pid; });
  var none = function () { return Promise.resolve([]); };
  var data = {built: "2026-01-01T09:00:00-05:00", dirs: ["a"], scope: {}, countries: ["Atlantis"], columns: ["Capacity"], terminals: [card]};
  var P = stub.page({globals: {StaticStore: {caps: {decide: true, item: true}, whoami: function () { return Promise.resolve("RR"); }, load: function () { return Promise.resolve(data); }, decide: none, item: none, flag: none}},
    before: [[GEO_JS, "geo.js"]], after: [[EXT, "ext.js"]]});
  return P.booted.then(function () { return P.app.chromeText(P.app.api.cards()[0]); });
}

test("the message opens the terminal's own edit page and points to the LNG instructions", function () {
  return message([line("cap")]).then(function (t) {
    assert.match(t, /lng-terminals-researcher\/main\/docs\/chrome_apply_instructions\.md/);
    assert.match(t, /projects\/edit\/100\n/);
    assert.match(t, /Set to: 3/);
    assert.ok(t.indexOf(NEW) > 0);
    assert.ok(t.indexOf(OLD) < 0, "a link the box has already is not listed again");
    assert.match(t, /Record id: cap/);
  });
});

test("changes that were not accepted are off limits, and a rejected one is never sent", function () {
  return message([line("cap"), line("cost", {column: "Cost", columns: ["Cost"], current: {Cost: ""}, proposed_values: {Cost: "777"}, decision: "reject"})]).then(function (t) {
    assert.match(t, /NOT INCLUDED[^\n]*Cost \(rejected\)/);
    assert.ok(t.indexOf("777") < 0);
  });
});

test("a planned date is a new scheduled entry with the year it was stated, and the old plan stays", function () {
  return message([timeline("plan", {status: "operating", year: "2030", planned: true, stated: "2026"})]).then(function (t) {
    assert.match(t, /"Unit Scheduled Events Timeline" card/);
    assert.match(t, /Status operating, Event year 2030, "Data source year" 2026/);
    assert.match(t, /An older plan with another year stays as it is/);
  });
});

test("a changed planned year is never typed over the old one", function () {
  return message([line("lp", {column: "LatestPlannedStartYear", columns: ["LatestPlannedStartYear"], ref_col: "StartDate [ref]", current: {LatestPlannedStartYear: "2027"}, proposed_values: {LatestPlannedStartYear: "2030"}})]).then(function (t) {
    assert.match(t, /A plan is never overwritten/);
    assert.match(t, /Leave the entry for 2027 in place/);
  });
});

test("a corrected year edits the entry it belongs to, and does not add the event twice", function () {
  return message([
    line("yr", {column: "ProposalYear", columns: ["ProposalYear"], ref_col: "ProposalDate [ref]", current: {ProposalYear: "2017"}, proposed_values: {ProposalYear: "2015"}}),
    timeline("ev", {status: "proposed", year: "2015"})
  ]).then(function (t) {
    assert.match(t, /The entry dated 2017 is the same event with the wrong year\. Change its Event year to 2015, and do not add another entry/);
  });
});

test("a status is set by its timeline entry, in the form's own word", function () {
  return message([
    line("st", {kind: "status", column: "Status", columns: ["Status"], ref_col: "Status [ref]", current: {Status: "operating"}, proposed: "idle", proposed_values: {Status: "idle"}}),
    timeline("ev", {status: "idle", year: "2026"})
  ]).then(function (t) {
    assert.match(t, /Set to: idled/);
    assert.match(t, /The entry that sets it is idled, Event year 2026/);
    assert.match(t, /"Current status: idled"/);
  });
});

test("a dead link the change drops is named for removal, and a computed column is not typed anywhere", function () {
  return message([line("cap", {current_ref: [GONE], proposed_refs: [NEW], remove_refs: [GONE]}), line("mt", {column: "CapacityinMtpa", columns: ["CapacityinMtpa"], ref_col: "", current: {}, proposed_values: {CapacityinMtpa: "3"}, proposed_refs: [], current_ref: []})]).then(function (t) {
    assert.match(t, new RegExp("Remove from that box[^\\n]*\\n\\s+" + GONE.replace(/[/.]/g, "\\$&")));
    assert.match(t, /CapacityinMtpa: the form has no box for this/);
  });
});

test("an owner is searched for before it is used, and created only when the reviewer said so", function () {
  var own = line("own", {column: "Owner", columns: ["Owner"], ref_col: "Owner [ref]", current: {Owner: "Old Co [100%]"}, proposed_values: {Owner: "New Gas Ltd [60%]; Known Co [40%]"}});
  function item(call) { return [{key: "a::e", record_id: "e", pid: "T100", dir: "a", kind: "entity", title: "New Gas Ltd", where: "", finding: "", links: [], call: call, call_note: ""}]; }
  return Promise.all([message([own], {items: item("create")}), message([Object.assign({}, own)], {items: item(null)})]).then(function (r) {
    assert.match(r[0], /APPROVED: NEW COMPANIES TO CREATE[\s\S]*Name "New Gas", Legal Entity Type the choice that matches Ltd/);
    assert.ok(r[1].indexOf("I approve creating") < 0);
    assert.match(r[1], /Known Co: the research found it/);
  });
});

test("a new terminal gets the create steps and its years as timeline entries", function () {
  var cells = [["TerminalName", "Severn LNG Terminal"], ["Country/Area", "Atlantis"], ["Latitude", "1.5"], ["UnitName", "Phase 1"], ["FacilityType", "import"], ["Status", "proposed"], ["ProposalYear", "2025"], ["LatestPlannedStartYear", "2031"]]
    .map(function (c) { return {column: c[0], value: c[1], refs: [NEW], tier: "high"}; });
  return message([line("new", {kind: "new_terminal", column: "", columns: [], units: [], unit_text: "Phase 1", proposed: "Severn LNG Terminal", proposed_values: {}, current: {}, cells: cells})],
    {pid: "new:severn", terminal_id: "", name: "Severn LNG Terminal", units: []}).then(function (t) {
    assert.match(t, /APPROVED: NEW PROJECTS TO CREATE[\s\S]*- Severn LNG Terminal/);
    assert.match(t, /POSSIBLE DUPLICATES/);
    assert.match(t, /Milestone: Status proposed, Event year 2025/);
    assert.match(t, /Scheduled: Status operating, Event year 2031/);
    assert.match(t, /choose LNG as the project type/);
  });
});

// a page of n terminals with one accepted change each, for copy batch
function batchPage(n, over) {
  var none = function () { return Promise.resolve([]); };
  var cards = [];
  for (var i = 1; i <= n; i++) {
    var pid = "T" + (100 + i);
    cards.push({pid: pid, terminal_id: pid, name: "Port " + i, country: "Atlantis", area: "", dir: "a", units: [{unit_id: "G1", UnitName: "Phase 1"}], items: [], lines: [line("cap" + i, Object.assign({pid: pid}, over || {}))]});
  }
  var data = {built: "2026-01-01T09:00:00-05:00", dirs: ["a"], scope: {}, countries: ["Atlantis"], columns: ["Capacity"], terminals: cards};
  return stub.page({globals: {StaticStore: {caps: {decide: true, item: true}, whoami: function () { return Promise.resolve("RR"); }, load: function () { return Promise.resolve(data); }, decide: none, item: none, flag: none}},
    before: [[GEO_JS, "geo.js"]], after: [[EXT, "ext.js"]]});
}
function press(P, attr, value) {
  var ev = {currentTarget: P.$("dialog"), target: {closest: function (s) { return s === "button[" + attr + "]" ? {getAttribute: function () { return value; }} : null; }}};
  P.$("dialog")._listeners.click.forEach(function (fn) { fn(ev); });
}
function openBatch(P) { P.$("run-btn")._listeners.click.forEach(function (fn) { fn({}); }); return P.$("dialog").innerHTML; }

test("a batch takes 5 or 10 terminals, the next one starts after the terminals already copied, and undo brings them back", function () {
  var P = batchPage(12);
  return P.booted.then(function () {
    var A = P.app.api, copied = [];
    A.copyText = function (t) { copied.push(t); };
    A.FS.decision = ""; A.S.hideDone = false; A.refilter(true);
    var h = openBatch(P);
    assert.deepEqual(h.match(/data-runsize="\d+" aria-pressed="\w+"/g), ['data-runsize="5" aria-pressed="true"', 'data-runsize="10" aria-pressed="false"']);
    assert.match(h, /<b>5 terminals, 5 changes, about/);
    press(P, "data-runsize", "10");
    assert.match(P.$("dialog").innerHTML, />copy 10 terminals</);
    press(P, "data-runsize", "5");
    press(P, "data-runact", "copy");
    assert.match(copied[0], /TERMINALS IN THIS BATCH: 5\n/);
    assert.match(copied[0], /TERMINAL 5 OF 5 =/);
    assert.match(openBatch(P), /5 changes left out because they were copied before/);
    press(P, "data-runact", "copy");
    assert.notEqual(copied[1], copied[0]);
    openBatch(P); press(P, "data-runact", "back"); press(P, "data-runact", "copy");
    assert.equal(copied[2], copied[1], "undo takes back one copy, not all of them");
  });
});

test("a batch remembers its size and its copies under the keys reviewers' browsers already hold", function () {
  var P = batchPage(2);
  return P.booted.then(function () {
    var A = P.app.api;
    A.copyText = function () {};
    A.FS.decision = ""; A.S.hideDone = false; A.refilter(true);
    openBatch(P); press(P, "data-runsize", "10"); press(P, "data-runact", "copy");
    var ls = P.ctx.localStorage;
    assert.equal(ls.getItem("review-chrome-run-size:lng_terminals"), "10");
    var sent = JSON.parse(ls.getItem("review-chrome-sent:lng_terminals|"));
    assert.deepEqual(Object.keys(sent), ["a::cap1", "a::cap2"]);
    // the mark of these values as every earlier page wrote it: if it changes, every copied change goes out again
    var s = JSON.stringify([{Capacity: "3"}, [OLD, NEW], []]), h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    assert.equal(sent["a::cap1"][1], h);
  });
});

test("copying a batch accepts the changes with no call yet", function () {
  var P = batchPage(2, {decision: null, reviewed: false});
  return P.booted.then(function () {
    var A = P.app.api, saved = [];
    A.copyText = function () {};
    A.commit = function (recs) { saved = saved.concat(recs); return Promise.resolve(); };
    A.refilter(true);
    assert.match(openBatch(P), />accept and copy 2 terminals</);
    press(P, "data-runact", "copy");
    assert.deepEqual(saved.map(function (r) { return [r.key, r.decision, r.via]; }), [["a::cap1", "accept", "chrome-run"], ["a::cap2", "accept", "chrome-run"]]);
  });
});

test("the message never sends Chrome to a section the instructions page does not have", function () {
  var doc = path.join(stub.ROOT, "..", "lng-terminals-researcher", "docs", "chrome_apply_instructions.md");
  if (!fs.existsSync(doc)) return;
  var heads = (fs.readFileSync(doc, "utf8").match(/^## \d+/gm) || []).map(function (h) { return h.slice(3); });
  (EXT.match(/[Ss]ection (\d+) of the instructions|instructions,? section (\d+)/g) || []).forEach(function (m) { assert.ok(heads.indexOf(/\d+/.exec(m)[0]) >= 0, m); });
});
