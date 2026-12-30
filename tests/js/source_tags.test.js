// Source tags on the GOGPT page (Dan O'Beirne 2026-12-18): every link on a plant gets a short tag, its publisher and a number, the same on
// every card of the plant; each value shows its own sources beside it; a tag says whether the database already holds the link in that
// cell, under another field, or not at all; a Wayback copy shares its original's tag; the card opens with a list of its sources.
"use strict";
var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var stub = require("./stub_page.js");

var GEO_JS = fs.readFileSync(path.join(stub.ROOT, "review_core", "web", "geo.js"), "utf8");
var GOGPT_EXT = fs.readFileSync(path.join(stub.ROOT, "trackers", "gogpt", "web", "ext.js"), "utf8");

function page(data) {
  var store = {caps: {decide: true, item: true}, whoami: function () { return Promise.resolve("DO"); }, load: function () { return Promise.resolve(data); },
               decide: function () { return Promise.resolve([]); }, item: function () { return Promise.resolve([]); }, flag: function () { return Promise.resolve([]); }};
  return stub.page({globals: {StaticStore: store}, before: [[GEO_JS, "geo.js"]], after: [[GOGPT_EXT, "ext.js"]]});
}

var LIC = "https://leap.epa.ie/docs/licence-p1234.pdf";
var CASE = "https://www.pleanala.ie/en-ie/case/316789";
var NEWS = "https://www.rte.ie/news/2026/kilshane";
var SAVED = "https://web.archive.org/web/20260101000000/https://www.pleanala.ie/en-ie/case/316789";
function ok(urls) { var v = {}; urls.forEach(function (u) { v[u] = {ok: true, contains_value: true, name_found: true, note: ""}; }); return v; }
function line(rid, extra) {
  var l = {key: "a::" + rid, record_id: rid, pid: "L1", dir: "a", kind: "change", column: "Capacity (MW)", columns: ["Capacity (MW)"], severity: "major", tier: "high",
           gem_unit_id: "G1", unit_name: "GT1", current: {"Capacity (MW)": "400"}, proposed_values: {"Capacity (MW)": "460"}, ref_col: "Capacity Data Source",
           current_ref: [NEWS], proposed_refs: [LIC], refs_for: {"Capacity (MW)": [LIC]}, field_ref_cols: {"Capacity (MW)": "Capacity Data Source"},
           verifications: ok([LIC, CASE, SAVED]), group: 2, group_label: "cells", checks: [12], decision: null, reviewed: false, notes: "", action: "", irp: false};
  Object.keys(extra || {}).forEach(function (k) { l[k] = extra[k]; });
  return l;
}
function dataset() {
  var units = [{gem_unit_id: "G1", unit_name: "GT1", status: "pre-construction"}, {gem_unit_id: "G2", unit_name: "GT2", status: "pre-construction"}];
  var db = {};
  db[NEWS] = {"Capacity Data Source": ["G1"]};
  db[CASE] = {"Status Data Source": ["G1", "G2"]};
  db["https://www.irishtimes.com/old-story"] = {"Status Data Source": ["G2"]};
  return {
    built: "2026-12-18T09:00:00-05:00", dirs: ["a"], us: false, scope: {country: "Ireland", states: [], quarter: "q4-2026"},
    groups: [{id: 2, label: "cells", rows: [{row: 12, label: "capacity"}]}],
    plants: [
      {pid: "L1", plant_pid: "L1", card_kind: "plant", name: "Kilshane power station", dir: "a", country: "Ireland", state: "", units: units, db_refs: db,
       lines: [line("L1:G1:capacity"),
               line("L1:G1:status", {column: "Status", columns: ["Status"], current: {Status: "announced"}, proposed_values: {Status: "pre-construction"},
                                     ref_col: "Status Data Source", current_ref: [CASE], proposed_refs: [CASE, LIC],
                                     refs_for: {Status: [CASE, LIC]}, field_ref_cols: {Status: "Status Data Source"}}),
               line("L1:G2:capacity", {gem_unit_id: "G2", unit_name: "GT2", current_ref: [], proposed_refs: [SAVED], refs_for: {"Capacity (MW)": [SAVED]}})],
       items: []},
      {pid: "L1#add", plant_pid: "L1", card_kind: "addition", name: "Kilshane power station", dir: "a", country: "Ireland", state: "", units: units, db_refs: db,
       lines: [line("L1:new:gt3", {kind: "new_row", column: "", columns: ["Capacity (MW)", "Status"], gem_unit_id: "", unit_name: "GT3", current: {}, current_ref: null,
                                   proposed_values: {"Capacity (MW)": "150", Status: "announced"}, proposed_refs: [LIC, CASE],
                                   refs_by_col: {"Capacity Data Source": [LIC], "Status Data Source": [CASE]},
                                   refs_for: {"Capacity (MW)": [LIC], Status: [CASE]}, field_ref_cols: {"Capacity (MW)": "Capacity Data Source", Status: "Status Data Source"},
                                   units: [], lane: "newunits", plant_name: "Kilshane power station", ready: true})],
       items: []}
    ]
  };
}
function show(P, pid) {
  var A = P.app.api;
  A.S.hideDone = false; A.FS.status = []; A.refilter(true);
  A.S.pipe = A.cards().findIndex(function (p) { return p.pid === pid; }); A.S.tab = "all";
  A.renderCard();
  return P.$("card").innerHTML;
}
function tagOf(html, url) {
  var m = new RegExp('<a class="stag stag-(\\w+)" href="' + url.replace(/[.?*+^$()[\]{}|\\/]/g, "\\$&") + '"[^>]*>([^<]+)').exec(html);
  return m ? m[2] + " " + m[1] : null;
}

test("each link on a plant gets one publisher tag, numbered across the plant's cards; a Wayback copy shares its original's tag", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var plant = show(P, "L1"), add = show(P, "L1#add");
    assert.doesNotMatch(plant, /<th>source<\/th>/);   // an edit lists its links once, in its Data Source row (Baird 2026-12-27)
    assert.equal(tagOf(plant, LIC).split(" ")[0], "epa-1");
    assert.equal(tagOf(plant, CASE).split(" ")[0], "abp-1");
    assert.match(plant, new RegExp('href="' + SAVED.replace(/[.?/]/g, "\\$&") + '"[^>]*>abp-1<span class="stag-saved">saved'));
    assert.equal(tagOf(add, LIC).split(" ")[0], "epa-1");        // the same tag on the plant's new units card
    assert.equal(tagOf(add, CASE).split(" ")[0], "abp-1");
  });
});

test("a tag says whether the database holds the link in this cell, under another field, or not at all", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var h = show(P, "L1");
    // the status edit: the case page is already in unit G1's Status Data Source; the licence is new there
    var row = /<td class="f">Status Data Source<\/td>[\s\S]*?<\/tr>/.exec(h)[0];
    assert.match(row, /stag stag-db"[^>]*>abp-1/);
    assert.match(row, /stag stag-new"[^>]*>epa-1/);
    // the GT2 capacity edit: the saved copy of the case page is in the database under Status, not under Capacity
    assert.match(h, /abp-1<span class="stag-saved">saved<\/span><\/a> ?(<button[^>]*>[^<]*<\/button>)?<span class="stag-pub">pleanala.ie<\/span><span class="stag-where">in db: Status<\/span>/);
    // the list at the top: folded, every link once, split by whether the database holds it (Baird 2026-12-28)
    assert.match(h, /<details class="igroup srclegend" data-g="sources"><summary>sources for this plant <span class="n">\(1 new, 3 already in the database\)<\/span><\/summary>/);
    var parts = /<div class="srcpanel">([\s\S]*?)<\/details>/.exec(h)[1].split('<div class="srcpart">');
    assert.match(parts[1], /^new to the database <span class="n">\(1\)[\s\S]*epa-1/);
    assert.match(parts[2], /^already in the database <span class="n">\(3\)[\s\S]*rte-1[\s\S]*abp-1[\s\S]*irishtimes-1/);
    assert.doesNotMatch(parts[2], /stag-elsewhere/);   // the list is about no one cell, so no "not in this cell" look
    P.app.api.S.igOpen.sources = true; P.app.api.renderCard();
    assert.match(P.$("card").innerHTML, /<details class="igroup srclegend" data-g="sources" open>/);   // stays open while the same card is redrawn
    assert.match(h, /irishtimes-1/);
  });
});

test("a link that backs only some of an edit's values says which; one that backs them all does not", function () {
  var d = dataset(), l = d.plants[0].lines[1];
  l.columns = ["Status", "Milestone: pre-construction"];
  l.proposed_values["Milestone: pre-construction"] = "2026-03";
  l.current_ref = []; l.refs_for = {Status: [CASE, LIC], "Milestone: pre-construction": [LIC]};
  var P = page(d);
  return P.booted.then(function () {
    var row = /<td class="f">Status Data Source<\/td>[\s\S]*?<\/tr>/.exec(show(P, "L1"))[0];
    assert.equal(row.match(/stag-backs/g).length, 1);
    assert.match(row, /abp-1<\/a>[\s\S]*?<span class="stag-backs">backs Status<\/span>/);
  });
});

test("a new row puts each field's sources beside it instead of a sources table under the values", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var h = show(P, "L1#add");
    assert.match(h, /<table class="rowdata withsrc">/);
    assert.match(h, /<td>Capacity \(MW\)<\/td><td>150[\s\S]*?<td class="s">[\s\S]*?stag-new"[^>]*>epa-1/);
    assert.match(h, /<td>Status<\/td><td>announced[\s\S]*?<td class="s">[\s\S]*?stag-where">in db: Status \(another unit\)<\/span>/);
    assert.doesNotMatch(h, /<div class="srchead">sources<\/div>/);
  });
});

test("a Latest Activity edit that bites carries a status trigger chip and says why under its value", function () {
  var d = dataset();
  d.plants[0].lines.push(line("L1:G1:latest-activity", {column: "Latest Activity", columns: ["Latest Activity"], kind: "fill", current: {"Latest Activity": ""},
    proposed_values: {"Latest Activity": "Year: 2024, Month: 2, Day: 21"}, ref_col: "Latest Activity Data Source", current_ref: [], proposed_refs: [NEWS],
    refs_for: {"Latest Activity": [NEWS]}, field_ref_cols: {"Latest Activity": "Latest Activity Data Source"},
    bite: "Even with this date the unit is past the two-year mark (February 2026), so it should now be shelved (inferred)."}));
  var P = page(d);
  return P.booted.then(function () {
    var h = show(P, "L1");
    assert.match(h, />status trigger<\/span>/);
    assert.match(h, /<div class="bite">Even with this date the unit is past the two-year mark/);
  });
});

test("s shows and hides the card's source list (Baird 2026-12-28)", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    show(P, "L1");
    var d = P.ctx.document.querySelector("#card details.srclegend"), S = P.app.api.S;
    function press() { P.listeners.keydown.forEach(function (f) { f({key: "s", target: {tagName: "BODY"}, preventDefault: function () {}}); }); }
    press();
    assert.equal(d.open, true); assert.equal(S.igOpen.sources, true);
    press();
    assert.equal(d.open, false); assert.equal(S.igOpen.sources, false);
  });
});

test("the publisher beside a tag carries a year only when the address holds a date", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var A = P.app.api;
    assert.equal(A.publisherLabel("https://www.utilitydive.com/news/2025/03/14/gas-plant"), "utilitydive.com, 2025");
    assert.equal(A.publisherLabel("https://www.example.com/press/2026-05-18-plant"), "example.com, 2026");
    assert.equal(A.publisherLabel("https://www.eia.gov/electricity/data/eia860m/"), "EIA");
    assert.equal(A.publisherLabel("https://psc.ky.gov/case/2025-00045"), "Kentucky PSC", "a docket number is not a date");
    assert.equal(A.publisherLabel("https://web.archive.org/web/20260101000000/https://www.rte.ie/a"), "rte.ie", "the saved copy's own date is not the publication's");
  });
});
