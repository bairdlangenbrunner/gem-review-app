// New rows and Beyond Fossil Fuels IDs on the GOGPT page (Dan O'Beirne 2026-12-21): a new row always shows capacity, owner, start year
// (scheduled in development, the operating milestone once running) and turbine or engine maker, with "Not found" in light red for a
// blank one; a long Status Detail is folded; a plant with a suggested change lists its BFF IDs, and the ones to add with a copy button.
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
function show(P, pid) {
  var A = P.app.api;
  A.S.hideDone = false; A.FS.status = []; A.refilter(true);
  A.S.pipe = A.cards().findIndex(function (p) { return p.pid === pid; }); A.S.tab = "all";
  A.renderCard();
  return P.$("card").innerHTML;
}
var LIC = "https://leap.epa.ie/docs/licence-p1234.pdf";
var LONG = "Planning permission granted by An Coimisiun Pleanala on 3 March 2026 for a 300 MW open cycle gas turbine plant with two units, " +
  "following an oral hearing; conditions include a 10 year permission and a limit on running hours.";
function newLine(rid, vals, extra) {
  var l = {key: "a::" + rid, record_id: rid, dir: "a", kind: "new_row", column: "", columns: Object.keys(vals), severity: "major", tier: "high",
           gem_unit_id: "", unit_name: "", current: {}, current_ref: null, proposed_values: vals, proposed_refs: [LIC], refs_by_col: {},
           refs_for: {}, field_ref_cols: {}, verifications: {}, units: [], lane: "newplants", plant_name: "X", ready: true,
           group: 2, group_label: "cells", checks: [12], decision: null, reviewed: false, notes: "", action: "", irp: false};
  Object.keys(extra || {}).forEach(function (k) { l[k] = extra[k]; });
  return l;
}
function dataset() {
  return {
    built: "2026-12-21T09:00:00-05:00", dirs: ["a"], us: false, scope: {country: "Ireland", states: [], quarter: "q4-2026"},
    groups: [{id: 2, label: "cells", rows: [{row: 12, label: "capacity"}]}],
    plants: [
      {pid: "new:kilmore", plant_pid: "", card_kind: "addition", name: "Kilmore power station", dir: "a", country: "Ireland", state: "", units: [],
       lines: [newLine("new:kilmore", {"Owner(s)": "Kilmore Energy Ltd [100%]", City: "Kilmore"}, {units: [
         {unit_name: "GT1", fields: {Status: "pre-construction", "Capacity (MW)": "150", "Start year": "2029", "Status Detail": LONG}},
         {unit_name: "GT2", fields: {Status: "operating", "Number Of Engines": "4", "Milestone: operating": "May 2024"}},
         {unit_name: "GT3", fields: {Status: "shelved"}}],
         bff: {plant: {have: [], add: "IE-35"}, units: [{gem_unit_id: "", unit_name: "GT1", have: [], add: ["IE-35-1"]}], source: "m.csv"}})], items: []},
      {pid: "L9#add", plant_pid: "L9", card_kind: "addition", name: "Aghada power station", dir: "a", country: "Ireland", state: "", units: [],
       lines: [newLine("L9:new:gt5", {Status: "announced", "Capacity (MW)": "100"}, {lane: "newunits", unit_name: "GT5", plant_current: {"Owner(s)": "ESB [100%]"}})], items: []},
      {pid: "L1", plant_pid: "L1", card_kind: "plant", name: "Tawnaghmore power station", dir: "a", country: "Ireland", state: "",
       units: [{gem_unit_id: "G1", unit_name: "1", status: "operating"}],
       bff: {plant: {have: [], add: "IE-25"}, units: [{gem_unit_id: "G1", unit_name: "1", have: [], add: ["IE-25-1"]}], source: "bff-to-gem-mapping-2026-10-26.csv"},
       lines: [newLine("L1:G1:cap", {}, {kind: "change", column: "Capacity (MW)", columns: ["Capacity (MW)"], gem_unit_id: "G1", unit_name: "1",
         current: {"Capacity (MW)": "50"}, proposed_values: {"Capacity (MW)": "52"}, lane: undefined})], items: []},
      {pid: "L2", plant_pid: "L2", card_kind: "plant", name: "Huntstown power station", dir: "a", country: "Ireland", state: "",
       units: [{gem_unit_id: "G2", unit_name: "1", status: "operating"}],
       bff: {plant: {have: ["IE-5"], add: ""}, units: [{gem_unit_id: "G2", unit_name: "1", have: ["IE-5-1"], add: []}], source: "x.csv"},
       lines: [newLine("L2:G2:cap", {}, {kind: "change", column: "Capacity (MW)", columns: ["Capacity (MW)"], gem_unit_id: "G2", unit_name: "1",
         current: {"Capacity (MW)": "300"}, proposed_values: {"Capacity (MW)": "343"}, lane: undefined})], items: []}
    ]
  };
}

test("a new plant shows its key fields on every unit, filled or Not found, and asks no start year of a shelved unit", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var h = show(P, "new:kilmore");
    var units = h.split('class="row1 newunit"');
    assert.match(units[0], /<td>Owner\(s\)<\/td><td>Kilmore Energy/);
    // GT1, in development: capacity and the scheduled start year are filled, the maker is not
    assert.match(units[1], /<td>Capacity \(MW\)<\/td><td>150/);
    assert.match(units[1], /<td>Start year<\/td><td>2029/);
    assert.match(units[1], /<tr class="keyrow"><td>Equipment Manufacturer\/Model<\/td><td><span class="notfound"[^>]*>Not found<\/span>/);
    // GT2, operating: engines but no capacity; the operating milestone is its start year
    assert.match(units[2], /<tr class="keyrow"><td>Capacity \(MW\)<\/td><td><span class="notfound"/);
    assert.match(units[2], /<td>Milestone: operating<\/td><td>May 2024/);
    assert.doesNotMatch(units[2], /Start year \(operating milestone\)/);
    // GT3, shelved: no start year asked for
    assert.doesNotMatch(units[3], /Start year/);
    assert.match(units[3], /<tr class="keyrow"><td>Capacity \(MW\)<\/td>/);
    // the key rows come first
    assert.ok(units[2].indexOf("Capacity (MW)") < units[2].indexOf("Number Of Engines"));
  });
});

test("a long Status Detail is folded to its first words and opens to the full text", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var h = show(P, "new:kilmore");
    assert.match(h, /<details class="clip"><summary><span class="pre">Planning permission granted[^<]*&hellip; <\/span><span class="more">show all<\/span><\/summary><div class="full">Planning permission[\s\S]*running hours\.<\/div><\/details>/);
    assert.match(h, /data-clip="Planning permission[^"]*running hours\."/);
  });
});

test("a new unit at a tracked plant shows the plant's owners from the database, and a missing scheduled start year", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var h = show(P, "L9#add");
    assert.match(h, /<td>Owner\(s\)<\/td><td><span class="faint">already in the database: ESB \[100%\]<\/span>/);
    assert.match(h, /<td>Start year \(scheduled\)<\/td><td><span class="notfound"/);
  });
});

test("a plant with a suggested change lists the Beyond Fossil Fuels IDs to add, or the one it holds", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var h = show(P, "L1");
    assert.match(h, /<b>Beyond Fossil Fuels ID to add<\/b>: Other IDs \(location\): IE-25 <button[^>]*data-clip="IE-25"[\s\S]*Other IDs \(unit\), unit 1: IE-25-1/);
    var h2 = show(P, "L2");
    assert.match(h2, /Beyond Fossil Fuels ID in the database: IE-5, and on 1 unit/);
  });
});

test("a new plant BFF already has shows its BFF codes with copy buttons", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var h = show(P, "new:kilmore");
    assert.match(h, /<div class="bffnew"[^>]*><b>Beyond Fossil Fuels ID<\/b>: Other IDs \(location\): IE-35 <button[^>]*data-clip="IE-35"[\s\S]*Other IDs \(unit\), unit GT1: IE-35-1/);
    assert.doesNotMatch(show(P, "L9#add"), /bffnew/);
  });
});
