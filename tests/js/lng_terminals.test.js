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
    terminals: [{pid: "T1", terminal_id: "T1", name: "Testport LNG Terminal", country: "Atlantis", dir: "a", units: [], lines: lines, items: []}]};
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

test("a proposed link says whether the database holds it on this unit, on another unit, or not yet", function () {
  var d = dataset([line("cap", {units: ["G1"], ref_col: "Capacity [ref]"})]);
  d.terminals[0].db_refs = {}; d.terminals[0].db_refs[URL1] = {"Capacity [ref]": ["G2"]};
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    A.S.pipe = 0; A.S.tab = "all"; A.renderCard();
    var h = P.$("card").innerHTML;
    assert.match(h, /class="stag stag-elsewhere" href="https:\/\/www\.example\.com\/press\/capacity"/);
    assert.match(h, /in db: Capacity \(another unit\)/);
    assert.match(h, /class="stag stag-new" href="https:\/\/www\.example\.com\/press\/other"/);
  });
});

test("captive hardware and a field the export no longer has are named on the card", function () {
  return draw([line("cg", {kind: "captive", column: "CaptiveGasPower", columns: ["CaptiveGasPower"], current: "", proposed: "True", not_in_export: ["FIDYear"],
    captive: {captive_category: "mechanical_drive", hardware_summary: "Two gas turbines"}})]).then(function (h) {
    assert.match(h, /Two gas turbines/);
    assert.match(h, /not in GEM now: FIDYear/);
  });
});

// five cards: one with a change, one in development with nothing suggested, one not in development with only a question, one new terminal, one on the watch list
function mixed() {
  var d = dataset([line("cap", {decision: null})]), q = function (id, pid, kind) { return {key: "a::" + id, item_id: id, pid: pid, dir: "a", kind: kind, title: id, body: "text", reviewed: false}; };
  d.countries = ["Atlantis", "Lemuria"];
  Object.assign(d.terminals[0], {owner: "Deep Sea Gas", facility_type: "import", batch: "atlantis-20260101", tier_word: "exhaustive", area: "North Coast"});
  d.terminals.push({pid: "T2", terminal_id: "T2", name: "Quiet LNG Terminal", country: "Lemuria", dir: "a", units: [], lines: [], items: [q("quiet question", "T2", "concern")]},
    {pid: "new:harbor", name: "Harbor FSRU", country: "Lemuria", dir: "a", new: true, units: [], lines: [line("nt", {pid: "new:harbor", kind: "new_terminal", column: "New terminal", columns: [], proposed: "Harbor FSRU", decision: null})], items: []},
    {pid: "watch:reef", name: "Reef LNG", country: "Atlantis", dir: "a", watch: true, units: [], lines: [], items: [q("reef", "watch:reef", "monitor")]},
    {pid: "T3", terminal_id: "T3", name: "Settled LNG Terminal", country: "Atlantis", dir: "a", units: [], lines: [], items: [q("settled question", "T3", "concern")]});
  d.terminals[1].units = [{unit_id: "G1", UnitName: "Phase 1", Status: "proposed", LastUpdated: "2025-02-03", Researcher: "R. Searcher"}, {unit_id: "G2", UnitName: "Phase 2", Status: "cancelled"}];
  d.terminals[1].lines = [{key: "a::checked:T2", record_id: "checked:T2", pid: "T2", dir: "a", kind: "checked", severity: "check", column: "", columns: [], units: ["G1"], check_units: ["G1"],
    looked_at: true, research: {confirmed: 4, unresolved: 2}, checked_in_db: "", decision: null, reviewed: false}];
  return d;
}

test("the left list has two tabs, each with two under it, that always show, and each lists its own terminals", function () {
  var P = page(mixed());
  return P.booted.then(function () {
    var A = P.app.api, listed = function () { return A.S.visible.filter(function (i) { return !A.queueHides(i); }).map(function (i) { return A.cards()[i].name; }); };
    A.renderQueue();
    assert.match(P.$("qtabs").innerHTML, /suggestions <span class="n">3<[\s\S]*new <span class="n">2</);
    assert.doesNotMatch(P.$("qtabs").innerHTML, /data-qtab="check"/);
    assert.match(P.$("qsubs").innerHTML, /changes <span class="n">2<[\s\S]*to check <span class="n">1</);
    A.selectPipe(0); assert.equal(listed().sort().join("|"), "Settled LNG Terminal|Testport LNG Terminal");
    assert.equal(P.$("qhead").hidden, false);
    A.selectPipe(1); assert.equal(listed().join("|"), "Quiet LNG Terminal");
    assert.equal(P.$("qhead").hidden, true);
    A.selectPipe(2); assert.equal(listed().join("|"), "Harbor FSRU");
    assert.equal(P.$("qhead").hidden, false);
    A.selectPipe(3); assert.equal(listed().join("|"), "Reef LNG");
  });
});

test("a terminal to check shows its units and offers checked, and nothing to copy", function () {
  var d = mixed(), P = page(d);
  return P.booted.then(function () {
    var A = P.app.api; A.selectPipe(1);
    var h = P.$("card").innerHTML;
    assert.match(h, /looked at this terminal and suggests no change\. It confirmed 4 fields and could not settle 2/);
    assert.match(h, /<tr class="due"><td>Phase 1<\/td><td>proposed<\/td><td><\/td><td>2025-02-03<\/td><td>R\. Searcher/);
    assert.match(h, /<tr class="other"><td>Phase 2/);
    assert.match(h, />checked</); assert.match(h, /hold for later/); assert.match(h, /quiet question/);
    assert.doesNotMatch(h, />reject<|copy for Chrome/);
    assert.match(P.$("scope").innerHTML, /2 changes in view/);
    assert.match(P.$("pipes").innerHTML, /to check/);
  });
});

test("a terminal the research did not look at says so, and one updated since counts as done", function () {
  var d = mixed(); d.terminals[1].lines[0].looked_at = false;
  var e = mixed(); e.terminals[1].lines[0].checked_in_db = "2026-01-01";
  var P = page(d), Q = page(e);
  return Promise.all([P.booted, Q.booted]).then(function () {
    P.app.api.selectPipe(1); assert.match(P.$("card").innerHTML, /no record of looking at this terminal/);
    Q.app.api.selectPipe(1); assert.match(Q.$("card").innerHTML, /already checked in the database/);
    assert.equal(Q.app.api.cardDone(Object.assign({}, Q.app.api.cards()[1], {items: []})), true);
  });
});

test("no control accepts many changes at once", function () {
  var P = page(mixed());
  return P.booted.then(function () { assert.ok(!/bulkFiltered: true/.test(require("fs").readFileSync(require("path").join(__dirname, "../../trackers/lng_terminals/web/ext.js"), "utf8"))); });
});

test("the tabs show with a zero when nothing is staged for them", function () {
  var P = page(dataset([line("cap", {decision: null})]));
  return P.booted.then(function () {
    P.app.api.renderQueue();
    assert.match(P.$("qtabs").innerHTML, /new <span class="n">0</);
    assert.match(P.$("qsubs").innerHTML, /to check <span class="n">0</);
  });
});

test("the card head has the name, the id, the place and the links, and one button", function () {
  var P = page(mixed());
  return P.booted.then(function () {
    var A = P.app.api; A.selectPipe(0);
    var h = P.$("card").innerHTML;
    assert.match(h, /North Coast, Atlantis/);
    assert.match(h, /<a href="[^"]*\/projects\/edit\/1"[^>]*>project db/);
    assert.match(h, /copy for Chrome/);
    assert.doesNotMatch(h, /Deep Sea Gas|atlantis-20260101|exhaustive|accept all/);
  });
});

test("the country menu is a list of checkboxes with counts, and a ticked country is the only one in view", function () {
  var P = page(mixed());
  return P.booted.then(function () {
    var A = P.app.api, names = function () { return A.S.visible.map(function (i) { return A.cards()[i].name; }).sort(); };
    assert.match(P.$("f-country").innerHTML, /<details class="cdrop"/);
    assert.match(P.$("f-country").innerHTML, /value="Lemuria" checked> Lemuria \(2\)/);
    A.FS.country = ["Lemuria"]; A.changed();
    assert.equal(names().join("|"), "Harbor FSRU|Quiet LNG Terminal");
    assert.match(P.$("f-country").innerHTML, /value="Atlantis"> Atlantis \(3\)/);
    assert.match(P.$("scope").innerHTML, /Lemuria.*2 terminals,.*1 change in view/);
    A.FS.country = ["(none)"]; A.changed();
    assert.equal(names().join("|"), "");
  });
});

test("the status menu starts with everything ticked, in three groups, and filters by any unit's status", function () {
  var d = mixed();
  d.terminals[0].units = [{unit_id: "G1", Status: "Operating"}, {unit_id: "G2", Status: "proposed"}];
  d.terminals[1].units = [{unit_id: "G3", Status: "cancelled"}];
  d.terminals[4].units = [{unit_id: "G4", Status: "operating"}];
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api, html = function () { return P.$("f-status").innerHTML; }, names = function () { return A.S.visible.map(function (i) { return A.cards()[i].name; }).sort().join("|"); };
    assert.equal(A.S.visible.length, 5);
    assert.match(html(), /in development[\s\S]*value="proposed" checked> proposed \(1\)[\s\S]*value="new" checked> <b>new \(2\)[\s\S]*other statuses[\s\S]*value="operating" checked> operating \(2\)/);
    assert.match(html(), /value="shelved" disabled> shelved \(0\)/);
    assert.doesNotMatch(html(), /exception|priority/i);
    A.FS.status = ["proposed"]; A.changed();
    assert.equal(names(), "Testport LNG Terminal");
    assert.match(P.$("active-filters").innerHTML, /status: in development/);
    A.FS.status = ["new"]; A.changed();
    assert.equal(names(), "Harbor FSRU|Reef LNG");
    A.FS.status = ["(none)"]; A.changed();
    assert.equal(names(), "");
    A.FS.status = ["gone from this page"]; A.changed();
  });
});

test("the id leads the line under the name, with the links and the place on the same line", function () {
  return draw([line("cap")]).then(function (h) {
    assert.doesNotMatch(/<h2>[\s\S]*?<\/h2>/.exec(h)[0], /class="pid"/);
    assert.match(h, /<\/h2><div class="ctx"><span class="pid"[^>]*>T1<\/span><span>.*Atlantis/);
  });
});

test("a change, a new terminal and a question fold their notes under notes, with no batch or record line", function () {
  var row = line("nt", {kind: "new_terminal", column: "New terminal", columns: [], proposed: "Harbor FSRU", cells: [{column: "Status", value: "proposed", refs: [URL1], tier: "high"}], notes: "A new floating terminal."});
  return draw([line("cap", {notes: "The operator says 3."}), row, line("bare")]).then(function (h) {
    assert.equal((h.match(/<summary>notes<\/summary>/g) || []).length, 2);      // none on the line without a note
    assert.match(h, /A new floating terminal\./);
    assert.doesNotMatch(h, /notes &amp; record|record:<\/span>|ResearcherNotes/);
  });
});
