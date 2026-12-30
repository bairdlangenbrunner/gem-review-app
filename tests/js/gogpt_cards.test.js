// The GOGPT page's three card kinds: a tracked plant's edits, its proposed additions (new unit rows and leads) and its watch list are separate cards of one queue, listed under section headers, and the addition and watch cards draw flat (no tabs), name the plant id, and link to the plant's other cards.
// app.js and trackers/gogpt/web/ext.js are loaded whole in a fresh VM context with a small stub of the page (stub_page.js), the way the page boots them.
"use strict";
var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var stub = require("./stub_page.js");

var GEO_JS = fs.readFileSync(path.join(stub.ROOT, "review_core", "web", "geo.js"), "utf8");
var GOGPT_EXT = fs.readFileSync(path.join(stub.ROOT, "trackers", "gogpt", "web", "ext.js"), "utf8");
var plain = stub.plain;

function page(data) {
  var store = {
    caps: {decide: true, item: true},
    whoami: function () { return Promise.resolve("BL"); },
    load: function () { return Promise.resolve(data); },
    decide: function () { return Promise.resolve([]); },
    item: function () { return Promise.resolve([]); },
    flag: function () { return Promise.resolve([]); }
  };
  // geo.js is loaded ahead of ext.js the way the page loads it (ext.js reads the shared basemaps at define time)
  return stub.page({globals: {StaticStore: store}, before: [[GEO_JS, "geo.js"]], after: [[GOGPT_EXT, "ext.js"]]});
}

var PR = "https://www.example.com/press/2026-05-18-brandywine";
function ver(ok) { var v = {}; v[PR] = {ok: ok, contains_value: ok, name_found: ok, note: ok ? "" : "timed out"}; return v; }
function line(pid, rid, extra) {
  var l = {key: "a::" + rid, record_id: rid, pid: pid, dir: "a", kind: "fill", column: "Start year", severity: "major", tier: "high",
           gem_unit_id: "G1", unit_name: "F701", current: "", proposed: "1996", current_ref: [], proposed_refs: [PR], verifications: ver(true),
           group: 2, group_label: "cells", checks: [12], decision: null, reviewed: false, decided_by: null, decided_at: null,
           researcher_notes: "", action: "", irp: false};
  Object.keys(extra || {}).forEach(function (k) { l[k] = extra[k]; });
  return l;
}
function item(pid, rid, extra) {
  var it = {key: "a::" + rid, record_id: rid, pid: pid, dir: "a", kind: "monitor", monitor_kind: "existing_plant", lead_for: "",
            item: "", monitor_reason: "", links: [PR], researcher_notes: "", group: 8, group_label: "new plants and units",
            checks: [51], call: null, call_note: "", decided_by: null, decided_at: null, pm: false, irp: false};
  Object.keys(extra || {}).forEach(function (k) { it[k] = extra[k]; });
  return it;
}
// Brandywine (L1): one edit on its plant card, a new unit row and a new-unit lead on its addition card, a battery project on its watch card;
// plus one untracked candidate plant with a new row that is ready to add.
function dataset() {
  var name = "Brandywine power facility", units = [{gem_unit_id: "G1", unit_name: "F701", status: "operating", irp_box: "no"}];
  return {
    built: "2026-10-23T09:00:00-04:00", dirs: ["a"], us: true,
    scope: {country: "United States", states: ["Maryland"], quarter: "q4-2026"},
    groups: [{id: 2, label: "cells", rows: [{row: 12, label: "start year"}]}, {id: 8, label: "new plants and units", rows: [{row: 51, label: "leads"}]}],
    plants: [
      {pid: "L1", plant_pid: "L1", card_kind: "plant", name: name, dir: "a", country: "United States", state: "Maryland", units: units,
       lines: [line("L1", "L1:G1:start-year")], items: []},
      {pid: "L1#add", plant_pid: "L1", card_kind: "addition", name: name, dir: "a", country: "United States", state: "Maryland", units: units,
       lines: [line("L1#add", "L1:new:unit-3", {kind: "new_row", column: "", unit_name: "Unit 3", gem_unit_id: "", proposed: "proposed, 300 MW",
                                                 fields: {Status: "proposed", "Capacity (MW)": "300"}, refs: {"Status Data Source": [PR]},
                                                 verifications: ver(false), ready: false, units: [], lane: "newunits", plant_name: name})],
       items: [item("L1#add", "L1:plant:monitor-3", {lead_for: "newunits", monitor_reason: "New unit lead: a fourth unit is under study."})]},
      {pid: "new:severn-barge-station", plant_pid: "", card_kind: "addition", name: "Severn barge station", dir: "a", country: "United States", state: "Maryland", units: [],
       lines: [line("new:severn-barge-station", "us-md-eia999:plant:newplant", {kind: "new_row", column: "", unit_name: "", gem_unit_id: "", proposed: "new plant",
                                                                                 fields: {"Owner(s)": "Acme Power LLC [100%]"}, refs: {"Owners Data Source": [PR]},
                                                                                 verifications: ver(true), ready: true, units: [], lane: "newplants", plant_name: "Severn barge station"})],
       items: []},
      {pid: "L1#watch", plant_pid: "L1", card_kind: "watch", name: name, dir: "a", country: "United States", state: "Maryland", units: units,
       lines: [], items: [item("L1#watch", "L1:plant:monitor-2", {monitor_reason: "A battery project shares the site."})]}
    ]
  };
}
function find(A, pid) { var hit = -1; A.cards().forEach(function (p, i) { if (p.pid === pid) hit = i; }); return hit; }
function showCard(P, pid, everyStatus) {
  var A = P.app.api;
  if (everyStatus) { A.FS.status = []; A.refilter(true); }      // Brandywine is operating, so the default in-development filter would hide its lines
  A.S.pipe = find(A, pid);
  A.renderCard();
  return P.$("card").innerHTML;
}

test("the queue lists the sections in order, with their card counts; a plant GEM does not track and new units at a tracked plant sit on the new tab", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var A = P.app.api;
    assert.deepEqual(plain(A.cards().map(function (p) { return p.pid; })), ["L1", "L1#add", "new:severn-barge-station", "L1#watch"]);
    A.S.hideDone = false;
    A.FS.status = []; A.refilter(true);          // every status on: Brandywine is operating, so the default filter would hide it
    A.selectPipe(find(A, "L1"));                 // the default view lists only new plants, so the page opened on that tab
    var html = P.$("pipes").innerHTML;
    var secs = [], re = /<li class="qsec">.*?>([a-z ]+)<\/span> <span class="n">(\d+)<\/span><\/li>/g, m;
    while ((m = re.exec(html))) secs.push(m[1] + " " + m[2]);
    assert.deepEqual(secs, ["watch list 1"]);
    // no plants heading or count over the list: the row above it holds only the copy batch button (Baird 2026-12-28)
    assert.doesNotMatch(html + P.$("qtabs").innerHTML, />plants<\/span>/);
    assert.equal(P.$("qhead").hidden, false);
    assert.doesNotMatch(html, /Severn barge station/);
    assert.match(P.$("qtabs").innerHTML, /data-qtab="new" aria-selected="false"[^>]*>new <span class="n">2<\/span>/);
    A.selectPipe(find(A, "new:severn-barge-station"));    // opening it switches the tab
    assert.equal(P.$("qhead").hidden, false);            // the new rows keep the copy batch button
    assert.match(P.$("qtabs").innerHTML, /data-qtab="new" aria-selected="true"/);
    assert.match(P.$("pipes").innerHTML, /Severn barge station[\s\S]*?new plant/);
    A.selectPipe(find(A, "L1#add"));
    html = P.$("pipes").innerHTML;
    // the queue rows say what each card is, and the addition and watch rows name the plant id, not the card id
    assert.match(P.$("qsubs").innerHTML, /data-qsub="rows" aria-selected="true"[^>]*>new plants and units <span class="n">2<\/span>/);
    assert.match(html, /Brandywine power facility[\s\S]*?1 new unit, 1 lead/);   // the new units at a tracked plant sit on the new tab too
    assert.match(P.$("qtabs").innerHTML, /data-qtab="new" aria-selected="true"/);
    assert.doesNotMatch(html, /L1#add/);
    A.selectPipe(find(A, "L1#watch"));
    html = P.$("pipes").innerHTML;
    assert.match(html, /watch/);
    assert.doesNotMatch(html, /L1#add|L1#watch/);
  });
});

test("the new tab splits into two sub-tabs: the cards with a row to add, and the ones with only leads or questions", function () {
  var data = dataset();
  // an untracked candidate with only a watch item, placed ahead of the others in the dataset
  data.plants.splice(1, 0, {pid: "new:patapsco-peaker", plant_pid: "", card_kind: "addition", name: "Patapsco peaker", dir: "a", country: "United States", state: "Maryland", units: [],
                            lines: [], items: [item("new:patapsco-peaker", "us-md:new:monitor-9", {monitor_kind: "new_to_tracker", monitor_reason: "A peaker in a utility plan."})]});
  var P = page(data);
  return P.booted.then(function () {
    var A = P.app.api;
    assert.deepEqual(plain(A.cards().map(function (p) { return p.pid; })), ["L1", "L1#add", "new:severn-barge-station", "new:patapsco-peaker", "L1#watch"]);
    A.S.hideDone = false;
    A.FS.status = []; A.refilter(true);
    A.selectPipe(find(A, "new:severn-barge-station"));
    var html = P.$("pipes").innerHTML;
    assert.equal(P.$("qsubs").hidden, false);
    assert.match(P.$("qsubs").innerHTML, /data-qsub="rows" aria-selected="true"[^>]*>new plants and units <span class="n">2<\/span>/);
    assert.match(P.$("qsubs").innerHTML, /data-qsub="leads" aria-selected="false"[^>]*>leads and questions <span class="n">1<\/span>/);
    assert.doesNotMatch(html, /class="qsec"/);
    assert.match(html, /Brandywine[\s\S]*Severn barge station/);
    assert.doesNotMatch(html, /Patapsco peaker/);
    A.selectPipe(find(A, "new:patapsco-peaker"));          // opening a lead card switches the sub-tab
    html = P.$("pipes").innerHTML;
    assert.match(P.$("qsubs").innerHTML, /data-qsub="leads" aria-selected="true"/);
    assert.match(html, /Patapsco peaker/);
    assert.equal(P.$("qhead").hidden, true);             // a lead or a question is nothing to type in, so no copy batch button
    assert.doesNotMatch(html, /Severn barge station/);
    A.selectPipe(find(A, "L1"));                           // off the new tab the sub-tabs go away
    assert.equal(P.$("qsubs").hidden, true);
  });
});

test("an add with only a grid queue behind it carries the red tag on its card and in the plant list, and no other add does", function () {
  var d = dataset(), pid = "new:severn-barge-station";
  d.plants.filter(function (p) { return p.pid === pid; })[0].lines[0].queue_only = true;
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    assert.match(showCard(P, pid), /class="chip queueonly"[^>]*>queue only, no other source</);
    A.S.hideDone = false;
    A.selectPipe(find(A, pid));                  // the new tab, where its row is listed
    assert.equal((P.$("pipes").innerHTML.match(/class="queuetag"/g) || []).length, 1);
    assert.doesNotMatch(showCard(P, "L1#add"), /queueonly/);
  });
});

test("an addition card draws flat: the unit row with its source tag, then the lead, and links back to the plant's other cards", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var A = P.app.api, html = showCard(P, "L1#add");
    assert.match(html, /<span class="pid"[^>]*>L1<\/span>/);           // the plant id, not L1#add
    assert.match(html, /class="flatcard"/);
    assert.doesNotMatch(html, /data-tab="lines"/);                       // no tabs on a flat card
    assert.match(html, /new units proposed at this plant/);
    assert.match(html, /no source verified/);                            // the unit row's one source did not load
    // the new unit row: its title (the plant's name is in the card head, so it is not repeated), and none of the chips that read the same on every new row
    assert.match(html, /<span class="col">New unit: Unit 3<\/span>/);
    assert.doesNotMatch(html, /under Brandywine power facility/);
    var row = /<div class="line [^"]*" id="line-1"[\s\S]*?<div class="controls">/.exec(html)[0];
    assert.doesNotMatch(row, /chip grp|unrated|chip major|new unit on a tracked plant/);
    assert.match(html, />new unit lead</);                               // the lead item: its kind says so, with no second chip
    assert.doesNotMatch(html, /chip lead/);
    assert.match(html, /value="research_further"/);                      // the lead's extra call
    var xc = /<span class="xcards">([\s\S]*?)<\/span>/.exec(html);
    assert.ok(xc, "no links to the plant's other cards");
    assert.match(xc[1], new RegExp('data-card="' + find(A, "L1") + '"[^>]*>plant edits'));
    assert.match(xc[1], new RegExp('data-card="' + find(A, "L1#watch") + '"[^>]*>watch list'));
    // the untracked candidate's row: its one source verified, titled "New plant" since the head has the name
    var cand = showCard(P, "new:severn-barge-station");
    assert.match(cand, /<span class="col">New plant<\/span>/);
    assert.doesNotMatch(cand, /sources? verified</);                     // every link checked out: no tag
    assert.match(cand, /<span class="where"><\/span>/);
  });
});

test("no card has bulk buttons, a watch card has no readiness chips and no research-further call; the plant card keeps its tabs", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var A = P.app.api, html = showCard(P, "L1#watch");
    assert.match(html, /watch list: nothing here changes a cell/);
    assert.doesNotMatch(html, /data-bulk=/);
    assert.doesNotMatch(html, /value="research_further"|chip lead|source verified|sources verified/);
    assert.match(html, /value="remove"/);
    assert.match(html, /<span class="pid"[^>]*>L1<\/span>/);
    var plant = showCard(P, "L1");
    assert.doesNotMatch(plant, /class="flatcard"/);
    assert.doesNotMatch(plant, /data-bulk=/);
    var xc = /<span class="xcards">([\s\S]*?)<\/span>/.exec(plant);
    assert.ok(xc && /proposed unit/.test(xc[1]) && /watch list/.test(xc[1]), "the plant card links to its addition and watch cards");
    // clicking a sibling link on the card selects that card (the card's click listener, as the page wires it)
    var target = find(A, "L1#add");
    A.S.pipe = find(A, "L1");
    var ev = {target: {closest: function (sel) { return sel === "a[data-card]" ? {getAttribute: function () { return String(target); }} : null; }}, preventDefault: function () {}};
    (P.$("card")._listeners.click || []).forEach(function (fn) { fn(ev); });
    assert.equal(A.S.pipe, target);
  });
});

test("the status filter goes on the current unit statuses, never a proposed one; in development and the other statuses are groups in the status menu, the others off by default", function () {
  var d = dataset();
  d.plants[0].units = [{gem_unit_id: "G1", unit_name: "F701", status: "pre-construction"}, {gem_unit_id: "G2", unit_name: "F702", status: "operating"}];
  d.plants[1].units = []; d.plants[3].units = [{gem_unit_id: "G1", unit_name: "F701", status: "retired"}];
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api, fs = A.FS, box = P.$("f-status");
    assert.equal(box.hidden, false);
    var html = box.innerHTML;
    var at = function (t) { return html.indexOf(t); };
    assert.ok(at("data-group=\"dev\"") < at('value="pre-construction"') && at('value="pre-construction"') < at("data-group=\"rest\""));
    assert.ok(at("data-group=\"rest\"") < at('value="operating"') && at('value="operating"') < at('value="retired"'));
    assert.doesNotMatch(html.slice(at("data-group=\"rest\"")), /checked/);   // off by default
    assert.doesNotMatch(html, /proposed/);                              // the proposed new-row Status is not a choice
    fs.status = ["pre-construction"]; A.refilter(true);                 // the addition card goes on what it proposes, not on the plant card's statuses
    assert.deepEqual(plain(A.S.visible.map(function (i) { return A.cards()[i].pid; })), ["L1"]);
    fs.status = ["Pre construction", "retired"]; A.refilter(true);       // spelling does not matter
    assert.deepEqual(plain(A.S.visible.map(function (i) { return A.cards()[i].pid; })), ["L1", "L1#watch"]);
  });
});

test("an inferred status's age is dropped so shelved - inferred 2 y and 4 y are one choice in development", function () {
  var d = dataset();
  d.plants[0].units = [{gem_unit_id: "G1", unit_name: "F701", status: "shelved - inferred 2 y"}, {gem_unit_id: "G2", unit_name: "F702", status: "shelved - inferred 4 y"}];
  var P = page(d);
  return P.booted.then(function () {
    var html = P.$("f-status").innerHTML;
    assert.equal((html.match(/value="shelved - inferred"/g) || []).length, 1);
    assert.ok(html.indexOf('data-group="dev"') < html.indexOf('value="shelved - inferred"') && html.indexOf('value="shelved - inferred"') < (html.indexOf('data-group="rest"') < 0 ? 1e9 : html.indexOf('data-group="rest"')));
  });
});

test("every in-development status is listed under its group; one no plant has is grayed out and cannot be ticked", function () {
  var d = dataset();
  d.plants[0].units = [{gem_unit_id: "G1", unit_name: "F701", status: "pre-construction"}, {gem_unit_id: "G2", unit_name: "F702", status: "operating"}];
  var P = page(d);
  return P.booted.then(function () {
    var html = P.$("f-status").innerHTML;
    ["announced", "pre-construction", "construction", "shelved", "shelved - inferred"].forEach(function (s) { assert.ok(html.indexOf('value="' + s + '"') >= 0, s); });
    assert.match(html, /value="announced" disabled/);
    assert.doesNotMatch(html, /value="pre-construction" disabled/);
    assert.match(html, /schild none/);
  });
});

test("new plants split into new (in-dev) under in development and new (other) at the very bottom, by the statuses they propose", function () {
  var d = dataset();
  d.plants.push({pid: "new:old-mill", plant_pid: "", card_kind: "addition", name: "Old mill", dir: "a", country: "United States", state: "Maryland", units: [],
                 lines: [line("new:old-mill", "us-md-eia998:plant:newplant", {kind: "new_row", column: "", unit_name: "", gem_unit_id: "", proposed: "new plant",
                                                                             proposed_values: {}, units: [{unit_name: "1", fields: {Status: "operating"}}, {unit_name: "2", fields: {Status: "retired"}}],
                                                                             verifications: ver(true), ready: true, lane: "newplants", plant_name: "Old mill"})],
                 items: []});
  d.plants.push({pid: "new:byron-wayne", plant_pid: "", card_kind: "watch", name: "Byron to Wayne", dir: "a", country: "United States", state: "Illinois", units: [], lines: [],
                 items: [item("new:byron-wayne", "il:plant:monitor-9", {monitor_kind: "new_to_tracker", status: "cancelled", capacity_mw: "550"})]});
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api, html = P.$("f-status").innerHTML;
    assert.ok(html.indexOf('value="new (in-dev)"') > html.indexOf('value="shelved - inferred"'));
    assert.ok(html.indexOf('value="new (in-dev)"') < html.indexOf('data-group="rest"'));
    assert.ok(html.indexOf('value="new (other)"') > html.indexOf('value="retired"'));
    assert.match(html, /sgroup ssep"[^>]*><input type="checkbox" data-group="rest"/);
    assert.doesNotMatch(html, /value="new \(other\)" checked/);
    function shown() { return plain(A.S.visible.map(function (i) { return A.cards()[i].pid; })); }
    assert.deepEqual(shown(), ["L1#add", "new:severn-barge-station"]);      // no status given: in development by default
    A.FS.status = ["new (other)"]; A.refilter(true);
    assert.deepEqual(shown(), ["new:old-mill", "new:byron-wayne"]);     // a watch item proposed as cancelled is new (other) too
    A.FS.status = ["operating"]; A.refilter(true);
    assert.ok(A.S.visible.every(function (i) { return A.cards()[i].pid.indexOf("new:") !== 0; }));
  });
});

test("new units at a tracked plant go on the status they propose: an operating new unit is new (other), off by default, whatever the plant's status", function () {
  var d = dataset();
  d.plants[0].units = d.plants[1].units = d.plants[3].units = [{gem_unit_id: "G1", unit_name: "F701", status: "construction"}];
  d.plants[1].lines[0].proposed_values = {Status: "operating", "Start year": "1968"};
  d.plants[1].items = [];
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    function shown() { return plain(A.S.visible.map(function (i) { return A.cards()[i].pid; })); }
    assert.deepEqual(shown(), ["L1", "new:severn-barge-station", "L1#watch"]);
    A.FS.status = ["new (other)"]; A.refilter(true);
    assert.deepEqual(shown(), ["L1#add"]);
    A.FS.status = ["construction"]; A.refilter(true);
    assert.deepEqual(shown(), ["L1", "L1#watch"]);
  });
});

test("the plant card header gives unit count, current status and capacity, and has no ask-the-PM box", function () {
  var d = dataset();
  d.plants[0].units = [{gem_unit_id: "G1", unit_name: "F701", status: "operating", capacity: "1,200.5"}, {gem_unit_id: "G2", unit_name: "F702", status: "retired", capacity: "100"}, {gem_unit_id: "G3", unit_name: "F703", status: "operating", capacity: ""}];
  var P = page(d);
  return P.booted.then(function () {
    var ctx = /<div class="ctx">([\s\S]*?)<\/div>/.exec(showCard(P, "L1"));
    assert.ok(ctx);
    var text = plain(ctx[1]);
    assert.match(ctx[1], /3 units/);
    assert.doesNotMatch(ctx[1], /in the export/);
    assert.match(ctx[1], /status: operating 2, retired 1/);
    assert.match(ctx[1], /1,300\.5 MW/);
    assert.doesNotMatch(ctx[1], /pmplant|data-pmplant/);
  });
});

test("the ask-the-PM flag is gone from a card (taken off the page 2026-12-08)", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    assert.doesNotMatch(showCard(P, "L1"), /pmbox|data-pm|ask the PM/);
  });
});

test("the page opens on the plants in development plus the new ones: an operating plant and its other cards wait behind the other statuses", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var A = P.app.api;
    function shown() { return plain(A.S.visible.map(function (i) { return A.cards()[i].pid; })); }
    assert.deepEqual(plain(A.FS.status), ["announced", "pre-construction", "construction", "shelved", "shelved - inferred", "new (in-dev)", "other statuses - priority"]);
    assert.deepEqual(shown(), ["L1#add", "new:severn-barge-station"]);         // the addition card proposes a unit with no in-development status, so it is new (in-dev)
    assert.doesNotMatch(P.$("active-filters").innerHTML, /status/);            // the default draws no chip
    assert.equal(P.$("f-active").hidden, true);                                // and no active filters button
    assert.equal(A.routeHash(), "#/L1%23add");                                  // and nothing in the address
    // ticking operating on under other statuses in the status menu brings the plant card and, with it, its watch card (it follows the plant's status)
    A.FS.status = A.defaults().status.concat(["operating"]); A.refilter(true); A.renderActive();
    assert.deepEqual(shown(), ["L1", "L1#add", "new:severn-barge-station", "L1#watch"]);
    assert.match(P.$("active-filters").innerHTML, /status: in development, operating, new \(in-dev\), other statuses - priority/);
    assert.equal(P.$("active-filters").hidden, true);                          // the chips stay folded until the button is clicked
    assert.equal(P.$("f-active").hidden, false);
    assert.match(P.$("f-active").textContent, /active filters \(1\)/);
    assert.doesNotMatch(P.$("f-more").textContent, /\(/);                     // the status chip sits in the bar, not behind more filters
    // every status: written as "all" in the address, and read back
    A.FS.status = []; A.refilter(true); A.renderActive();
    assert.match(P.$("active-filters").innerHTML, /status: all/);
    assert.match(A.routeHash(), /sts=all/);
    // narrowing the status shows a chip in the bar but does not count toward more filters
    A.FS.status = ["construction"]; A.refilter(true); A.renderActive();
    assert.match(P.$("active-filters").innerHTML, /status: construction/);
    assert.doesNotMatch(P.$("f-more").textContent, /\(/);
    assert.deepEqual(shown(), []);
  });
});

function checkedLine(pid) {
  return line(pid, "checked:" + pid, {kind: "checked", column: "", severity: "check", tier: "", gem_unit_id: "", unit_name: "", current: {}, proposed: "",
                                       current_ref: [], proposed_refs: [], verifications: {}, group: 3, group_label: "status and timeline", checks: [10, 53], default: "hold"});
}
function withNoChangePlant(d) {
  d.plants.splice(1, 0, {pid: "L9", plant_pid: "L9", card_kind: "plant", no_changes: true, name: "Zed peaker", dir: "a", country: "United States", state: "Maryland",
                         units: [{gem_unit_id: "G3", unit_name: "1", status: "announced", capacity: "100", last_updated: "2025-03-03", researcher: "DO", research_status: "no changes"}],
                         lines: [checkedLine("L9")], items: []});
  return d;
}

test("a plant with no suggested changes: one flat card with a checked / hold for later line, the unit bookkeeping, and a to-check badge", function () {
  var P = page(withNoChangePlant(dataset()));
  return P.booted.then(function () {
    var A = P.app.api;
    assert.deepEqual(plain(A.S.visible.map(function (i) { return A.cards()[i].pid; })), ["L9", "L1#add", "new:severn-barge-station"]);   // announced: in the default view
    var html = showCard(P, "L9");
    assert.match(html, /class="flatcard"/);
    assert.doesNotMatch(html, /data-bulk=|data-tab="major"/);
    assert.match(html, /No suggested changes/);
    assert.match(html, /<b>no suggested changes<\/b>/);                         // the card head says it once, with no chip repeating it
    assert.doesNotMatch(html, /chip [^>]*>no suggested changes/);
    assert.doesNotMatch(html, /chip (high|major|minor|check)\b/);                 // no confidence or severity chip
    assert.match(html, /data-decide="accept"[^>]*>checked</);
    assert.match(html, /data-decide="hold"[^>]*>hold for later</);
    assert.doesNotMatch(html, /data-decide="reject"/);
    assert.match(html, /set Last Updated and Research status in the database/);
    assert.match(html, /<td>2025-03-03<\/td><td>DO<\/td><td>no changes<\/td>/);
    var ctx = /<div class="ctx">([\s\S]*?)<\/div>/.exec(html)[1];
    assert.doesNotMatch(ctx, /last updated/);
    assert.match(ctx, /<b>no suggested changes<\/b>/);
    assert.doesNotMatch(ctx, /unrated/);                                          // no confidence summary on this card
    A.S.hideDone = false; A.renderQueue();
    // the queue lists one tab at a time: a plant with nothing proposed sits on "to check", not "suggestions", and the page opens there when suggestions is empty
    assert.match(P.$("pipes").innerHTML, /Zed peaker/);
    assert.match(P.$("qtabs").innerHTML, /data-qtab="suggestions" aria-selected="false"[^>]*>suggestions <span class="n">0<\/span>/);
    assert.match(P.$("qtabs").innerHTML, />new <span class="n">2<\/span>/);
    assert.match(P.$("qtabs").innerHTML, />to check <span class="n">1<\/span>/);
    A.selectPipe(A.cards().findIndex(function (p) { return p.pid === "L9"; }));   // opening it switches the tab
    assert.match(P.$("qtabs").innerHTML, /data-qtab="check" aria-selected="true"/);
    assert.doesNotMatch(P.$("pipes").innerHTML, /Severn barge station/);
    assert.match(P.$("pipes").innerHTML, /Zed peaker[\s\S]*?<span class="n todo">to check<\/span>/);
    // a line like this refuses a call it does not offer, and takes the ones it does
    var l = A.LINES.filter(function (x) { return x.kind === "checked"; })[0];
    assert.deepEqual(plain(A.lineActions(l).buttons.map(function (b) { return b[0]; })), ["accept", "hold"]);
    l.reviewed = true; l.decision = "accept"; l.decided_by = "BL"; l.decided_at = "2026-10-23T10:00:00-04:00";
    A.renderQueue();
    assert.match(P.$("pipes").innerHTML, /Zed peaker[\s\S]*?<span class="n">checked<\/span>/);
    assert.match(showCard(P, "L9"), /checked by BL/);
    l.decision = "hold"; A.renderQueue();
    assert.match(P.$("pipes").innerHTML, /held for later/);
    assert.match(showCard(P, "L9"), /held for later by BL/);
  });
});

test("the country menu lists only countries: the states are picked in the state menu, with no state buttons under the countries", function () {
  var d = dataset();
  d.scope.states = ["Maryland", "Illinois"];
  d.plants.push({pid: "new:byron-wayne", plant_pid: "", card_kind: "watch", name: "Byron to Wayne", dir: "a", country: "United States", state: "Illinois", units: [], lines: [],
                 items: [item("new:byron-wayne", "il:plant:monitor-9", {monitor_kind: "new_to_tracker", status: "announced", capacity_mw: "550"})]});
  var P = page(d);
  return P.booted.then(function () {
    assert.doesNotMatch(P.$("f-country").innerHTML, /sgrid|sbtn|data-st=|stoggle/);
    assert.match(P.$("f-state").innerHTML, /value="Illinois"[^>]*> IL - Illinois/);
    assert.match(P.$("f-state").innerHTML, /value="Maryland"[^>]*> MD - Maryland/);
  });
});

test("a plant in development not updated this cycle sits on to check with its suggestions and a plant checked line", function () {
  var d = dataset(), L1 = d.plants[0];
  L1.units = [{gem_unit_id: "G1", unit_name: "F701", status: "construction", irp_box: "no", last_updated: "2025-01-01"}];
  L1.to_check = true;
  var cl = checkedLine("L1"); cl.severity = "major";
  L1.lines.push(cl);
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    A.S.hideDone = false; A.renderQueue();
    assert.match(P.$("qtabs").innerHTML, />to check <span class="n">1<\/span>/);
    A.selectPipe(A.cards().findIndex(function (p) { return p.pid === "L1"; }));   // opening it switches the tab
    assert.match(P.$("qtabs").innerHTML, /data-qtab="check" aria-selected="true"/);
    var html = showCard(P, "L1");
    assert.match(P.$("pipes").innerHTML, /Brandywine power facility[\s\S]*?<span class="n todo">to check<\/span>/);
    assert.match(html, /data-tab="major"/);                                       // a tabbed card: the suggestions stay on it
    assert.match(html, /Plant checked this cycle/);
    assert.doesNotMatch(html, /chip [^>]*>not updated this cycle/);               // said in the card head, next line
    assert.match(html, /<b>in development, not updated this cycle<\/b>/);
    assert.doesNotMatch(html, /<b>no suggested changes<\/b>/);
    var l = A.LINES.filter(function (x) { return x.kind === "checked"; })[0];
    l.reviewed = true; l.decision = "accept"; l.decided_by = "BL"; l.decided_at = "2026-12-08T10:00:00-05:00";
    A.renderQueue();
    assert.match(P.$("pipes").innerHTML, /Brandywine power facility[\s\S]*?<span class="n">checked<\/span>/);
  });
});

test("a plant with suggestions stays on suggestions; its in-development units with nothing suggested get a units to check card, highlighted", function () {
  var d = dataset(), L1 = d.plants[0];
  var units = [{gem_unit_id: "G1", unit_name: "F701", status: "construction", last_updated: "2025-01-01"},
               {gem_unit_id: "G2", unit_name: "F702", status: "construction", last_updated: "2025-01-01"},
               {gem_unit_id: "G3", unit_name: "F703", status: "operating", last_updated: "2025-01-01"}];
  L1.units = units;
  var cl = checkedLine("L1#check"); cl.record_id = "checked:L1"; cl.check_units = ["G2"];
  d.plants.splice(1, 0, {pid: "L1#check", plant_pid: "L1", check_of: "L1", card_kind: "plant", no_changes: true, name: L1.name, dir: "a",
                         country: "United States", state: "Maryland", units: units.map(function (u) { return Object.assign({}, u); }), lines: [cl], items: []});
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    A.S.hideDone = false; A.renderQueue();
    assert.match(P.$("qtabs").innerHTML, />to check <span class="n">1<\/span>/);
    assert.match(P.$("qtabs").innerHTML, />suggestions <span class="n">1<\/span>/);
    var html = showCard(P, "L1#check");
    assert.match(html, /<tr class="due"><td>[^<]*F702/);
    assert.match(html, /<tr class="other"><td>[^<]*F701/);                          // suggestions on the plant edits card
    assert.match(html, /<b>units to check: nothing suggested for them<\/b>/);
    assert.match(html, />plant edits &rarr;</);
    assert.match(showCard(P, "L1"), />units to check &rarr;</);
  });
});

function clickTab(P, tab) {
  var btn = {getAttribute: function () { return tab; }};
  var ev = {target: {closest: function (sel) { return /data-qtab/.test(sel) ? btn : null; }}};
  (P.$("qtabs")._listeners.click || []).forEach(function (fn) { fn(ev); });
}
function clickTab(P, tab) {
  var btn = {getAttribute: function () { return tab; }};
  var ev = {target: {closest: function (sel) { return /data-qtab/.test(sel) ? btn : null; }}};
  (P.$("qtabs")._listeners.click || []).forEach(function (fn) { fn(ev); });
}
test("an empty to check tab shows a note, not the card of the tab before", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var A = P.app.api;
    A.S.hideDone = false;
    assert.match(showCard(P, "L1", true), /Brandywine power facility/);       // every status: Brandywine is operating
    clickTab(P, "check");
    assert.match(P.$("qtabs").innerHTML, /data-qtab="check" aria-selected="true"/);
    var html = P.$("card").innerHTML;
    assert.match(html, /Nothing to check/);
    assert.match(html, /suggestions tab to the left/);
    assert.doesNotMatch(html, /Brandywine power facility/);
    assert.equal(A.S.pipe, -1);
    clickTab(P, "suggestions");       // back: the first card opens again
    assert.match(P.$("card").innerHTML, /Brandywine power facility/);
  });
});

test("the plant type menu splits backup and emergency power from primary power", function () {
  var d = dataset();
  d.plants[2].lines[0].proposed_values = {"Backup Power": "yes"};        // Severn barge station: a backup fleet
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    A.FS.status = []; A.FS.decision = ""; A.refilter(true);
    var html = P.$("f-dc").innerHTML;
    assert.match(html, />plant type</);
    assert.match(html, /value="dc" checked> backup and emergency power \(1 card\)/);
    assert.match(html, /value="other" checked> primary power \(3 cards\)/);
    var shown = function () { return A.S.visible.map(function (i) { return A.cards()[i].pid; }); };
    A.FS.dc = "dc"; A.refilter(true);
    assert.equal(shown().join(","), "new:severn-barge-station");
    assert.match(P.$("active-filters").innerHTML, /plant type: backup and emergency power/);
    assert.match(P.$("f-dc").innerHTML, /value="dc" checked>[\s\S]*value="other">/);
    A.FS.dc = "other"; A.refilter(true);
    assert.equal(shown().indexOf("new:severn-barge-station"), -1);
    assert.ok(shown().indexOf("L1") >= 0);
    A.FS.dc = "1"; A.refilter(true);                                       // an address from before the menu (dc=1) meant data centers only
    assert.equal(shown().join(","), "new:severn-barge-station");
  });
});

test("the IRP box under primary power hides findings from utility resource plans", function () {
  var d = dataset();
  d.plants[0].lines.forEach(function (l) { l.irp = true; });           // every L1 record comes from a plan
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api, shown = function () { return A.S.visible.map(function (i) { return A.cards()[i].pid; }); };
    A.FS.status = []; A.FS.decision = ""; A.refilter(true);
    assert.match(P.$("f-dc").innerHTML, /value="other" checked> primary power[^<]*<\/label><label class="check sub"[^>]*><input type="checkbox" data-irp="1" checked> IRP \(1 card\)/);
    assert.ok(shown().indexOf("L1") >= 0);
    A.FS.noirp = true; A.refilter(true);
    assert.equal(shown().indexOf("L1"), -1);
    assert.ok(shown().length > 0);
    assert.match(P.$("active-filters").innerHTML, /IRP records hidden/);
    assert.match(P.$("f-dc").innerHTML, /data-irp="1"> IRP/);
    A.FS.dc = "dc"; A.refilter(true);                                       // primary power off: the IRP box is grayed out
    assert.match(P.$("f-dc").innerHTML, /data-irp="1" disabled> IRP/);
  });
});

test("a data center running its generators as non-emergency power counts as a power plant, and a plant with both kinds of unit is under both", function () {
  var d = dataset();
  d.plants[2].lines[0].proposed_values = {"Backup Power": "no"};         // prime power at a data center
  d.plants[2].lines[0].checks = [39];
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    A.FS.status = []; A.FS.decision = ""; A.refilter(true);
    var shown = function () { return A.S.visible.map(function (i) { return A.cards()[i].pid; }); };
    assert.match(P.$("f-dc").innerHTML, /value="dc" checked> backup and emergency power \(0 cards\)/);
    A.FS.dc = "other"; A.refilter(true);
    assert.ok(shown().indexOf("new:severn-barge-station") >= 0);
    var d2 = dataset();                                                   // the same plant with a backup fleet beside the prime units
    d2.plants[2].lines[0].proposed_values = {"Backup Power": "no"};
    d2.plants[2].lines[0].units = [{fields: {"Backup Power": "yes"}}];
    var P2 = page(d2);
    return P2.booted.then(function () {
      var B = P2.app.api, shown2 = function () { return B.S.visible.map(function (i) { return B.cards()[i].pid; }); };
      B.FS.status = []; B.FS.decision = ""; B.FS.dc = "dc"; B.refilter(true);
      assert.equal(shown2().join(","), "new:severn-barge-station");
      B.FS.dc = "other"; B.refilter(true);
      assert.ok(shown2().indexOf("new:severn-barge-station") >= 0);
    });
  });
});

test("a plant with one backup unit beside blank units is under both plant types", function () {
  var d = dataset();
  d.plants[2].lines[0].proposed_values = {};
  d.plants[2].units = [{gem_unit_id: "U1", backup: ""}, {gem_unit_id: "U2", backup: ""}, {gem_unit_id: "U3", backup: ""}, {gem_unit_id: "U4", backup: "yes"}];
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    A.FS.status = []; A.FS.decision = ""; A.FS.dc = "other"; A.refilter(true);
    var shown = function () { return A.S.visible.map(function (i) { return A.cards()[i].pid; }); };
    assert.ok(shown().indexOf("new:severn-barge-station") >= 0);
    A.FS.dc = "dc"; A.refilter(true);
    assert.ok(shown().indexOf("new:severn-barge-station") >= 0);
  });
});

test("a new plant with blank units beside a backup unit is under both plant types; a tracked unit edited to backup no longer counts as primary", function () {
  var d = dataset();
  d.plants[2].lines[0].proposed_values = {};
  d.plants[2].lines[0].units = [{fields: {}}, {fields: {}}, {fields: {"Backup Power": "yes"}}];
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api, shown = function () { return A.S.visible.map(function (i) { return A.cards()[i].pid; }); };
    A.FS.status = []; A.FS.decision = ""; A.FS.dc = "other"; A.refilter(true);
    assert.ok(shown().indexOf("new:severn-barge-station") >= 0);
    var d2 = dataset();                                                   // L1's one unit, blank in the export, is proposed as backup
    d2.plants[0].units = [{gem_unit_id: "G1", unit_name: "F701", status: "operating", backup: ""}];
    d2.plants[0].lines[0] = line("L1", "L1:G1:backup", {kind: "change", column: "Backup Power", gem_unit_id: "G1", current: {"Backup Power": ""}, proposed_values: {"Backup Power": "yes"}});
    var P2 = page(d2);
    return P2.booted.then(function () {
      var B = P2.app.api, shown2 = function () { return B.S.visible.map(function (i) { return B.cards()[i].pid; }); };
      B.FS.status = []; B.FS.decision = ""; B.FS.dc = "other"; B.refilter(true);
      assert.equal(shown2().indexOf("L1"), -1);
      B.FS.dc = "dc"; B.refilter(true);
      assert.ok(shown2().indexOf("L1") >= 0);
    });
  });
});

test("the status question button on a tabbed card gives the fold notice, then Show anyway opens the tabs on items; on a flat card it stays put and opens the item groups", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var A = P.app.api;
    showCard(P, "L1");
    function clickLink(tab) {
      var a = {getAttribute: function () { return tab; }, tagName: "A"};
      var ev = {target: {closest: function (q) { return q === "[data-tab]" ? a : null; }}, preventDefault: function () {}};
      (P.$("card")._listeners.click || []).forEach(function (fn) { fn(ev); });
      return P.$("card").innerHTML;
    }
    var html = clickLink("items");
    assert.match(P.$("dialog").innerHTML, /regular update, though some exceptions can apply when planned or actual status changes are found during research/);
    P.$("dlg-close").onclick();                                         // "OK, I understand": still folded on major
    assert.equal(A.S.tab, "major");
    assert.equal(A.S.moreTabs, false);
    clickLink("items"); P.$("dlg-show").onclick();                      // "Show anyway": the tabs open on items
    html = P.$("card").innerHTML;
    assert.equal(A.S.tab, "items");
    assert.equal(A.S.moreTabs, true);
    assert.match(html, /role="tab" data-tab="items" aria-selected="true"/);
    assert.match(html, /role="tab" data-tab="minor"/);
    A.S.pipe = find(A, "new:severn-barge-station"); A.S.tab = "major"; A.renderCard();   // an addition card has no tabs
    clickLink("items");
    assert.equal(A.S.tab, "major");
  });
});

test("with hide done on, a new plant with its row decided stays listed until its open question is answered (Baird 2026-12-28), then is never opened from its sub-tab, even clicked again", function () {
  var d = dataset();
  var sev = d.plants[2];                                                // Severn barge station: its one row decided, an open question left
  sev.lines[0].reviewed = true; sev.lines[0].decision = "accept";
  sev.items = [item(sev.pid, "us-md:new:qa-1", {kind: "concern", concern_type: "owner"})];
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api, iSev = find(A, "new:severn-barge-station");
    A.S.hideDone = true; A.FS.status = []; A.FS.decision = ""; A.refilter(true);
    function clickSub(v) {
      var ev = {target: {closest: function (q) { return q === "button[data-qsub]" ? {getAttribute: function () { return v; }} : null; }}};
      (P.$("qsubs")._listeners.click || []).forEach(function (fn) { fn(ev); });
    }
    assert.equal(A.cardDone(A.cards()[iSev]), false);                  // its row has a call, but the open question counts as undecided and keeps it on the list
    A.selectPipe(iSev);                                                // opens the new tab, where the card is listed
    assert.equal(A.queueHides(iSev), false);
    assert.equal(A.facetCounts("decision", ["undecided"]).undecided > 0, true);
    var q = A.cards()[iSev].items[0];
    q.reviewed = true; q.call = "dismissed"; A.refilter(true);          // answered: now it is done
    assert.equal(A.cardDone(A.cards()[iSev]), true);
    assert.equal(A.queueHides(iSev), true);
    sev = A.cards()[iSev];
    A.S.pipe = iSev; A.renderQueue(); A.renderCard();                  // left open, as right after its last call
    clickSub("leads"); clickSub("rows");                                // onto the rows sub-tab, then clicked again
    assert.notEqual(A.S.pipe, iSev);
    A.S.pipe = iSev; A.renderCard();
    clickSub("rows");
    assert.notEqual(A.S.pipe, iSev);
  });
});

test("a no-change plant already checked in the database this cycle loads grayed out as checked, and hide done drops it", function () {
  var d = withNoChangePlant(dataset());
  d.plants[1].units[0].last_updated = "2026-10-01";
  d.plants[1].lines[0].checked_in_db = "2026-10-01";
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api, i = A.cards().findIndex(function (p) { return p.pid === "L9"; }), l = A.cards()[i].lines[0];
    assert.equal(A.dstate(l), "undecided");                 // no call was made on the page
    assert.equal(A.isOpen(l), false);                       // but it is not open: the counts and hide done treat it as done
    var html = showCard(P, "L9");
    assert.match(html, /class="line[^"]* dim/);
    assert.match(html, /already checked in the database this cycle/);
    // the default view (undecided, hide done) leaves it out, the same as a plant a person marked checked
    assert.ok(A.S.visible.indexOf(i) < 0);
    // a person's call still wins
    l.reviewed = true; l.decision = "hold"; l.decided_by = "BL"; l.decided_at = "2026-10-30T10:00:00-04:00";
    assert.equal(A.isOpen(l), false);
    assert.match(showCard(P, "L9"), /held for later by BL/);
  });
});

test("the unit table of a no-change plant groups the rows by status, in development first, and grays out the rest", function () {
  var d = withNoChangePlant(dataset());
  d.plants[1].units = [{gem_unit_id: "G1", unit_name: "1", status: "retired", capacity: "50", last_updated: "2020-01-01", researcher: "", research_status: ""},
                       {gem_unit_id: "G2", unit_name: "2", status: "operating", capacity: "60", last_updated: "2024-01-01", researcher: "DO", research_status: "no changes"},
                       {gem_unit_id: "G3", unit_name: "3", status: "shelved - inferred 2 y", capacity: "70", last_updated: "", researcher: "", research_status: ""},
                       {gem_unit_id: "G4", unit_name: "4", status: "mothballed", capacity: "80", last_updated: "", researcher: "", research_status: ""},
                       {gem_unit_id: "G5", unit_name: "5", status: "announced", capacity: "90", last_updated: "", researcher: "", research_status: ""},
                       {gem_unit_id: "G6", unit_name: "6", status: "operating", capacity: "61", last_updated: "", researcher: "", research_status: ""}];
  var P = page(d);
  return P.booted.then(function () {
    var html = showCard(P, "L9");
    var rows = html.match(/<tr( class="other")?><td>[^<]*<\/td><td>([^<]*)<\/td>/g).map(function (r) { return (/class="other"/.test(r) ? "*" : "") + /<td>([^<]*)<\/td>$/.exec(r)[1]; });
    assert.deepEqual(rows, ["announced", "shelved - inferred 2 y", "*mothballed", "*operating", "*operating", "*retired"]);   // in development first, then the rest alphabetically, export order within a status
    assert.match(html, /<tr class="other"><td>unit 2 \(G2\)<\/td><td>operating<\/td>[\s\S]*?<tr class="other"><td>unit 6 \(G6\)<\/td><td>operating<\/td>/);
    assert.match(html, /units-say[^>]*>The grayed rows are not in development/);
    d.plants[1].units = d.plants[1].units.slice(0, 2); P.app.api.reload(d);
    assert.match(showCard(P, "L9"), /No unit here is in development/);
    d.plants[1].units = d.plants[1].units.slice(0, 0).concat([{gem_unit_id: "G5", unit_name: "5", status: "announced", capacity: "90"}]); P.app.api.reload(d);
    assert.doesNotMatch(showCard(P, "L9"), /units-say|class="other"/);
  });
});

test("the close-out panel lists the no-change plants by whether they were checked, and the draft counts them", function () {
  var d = withNoChangePlant(dataset());
  d.plants.splice(2, 0, {pid: "L8", plant_pid: "L8", card_kind: "plant", no_changes: true, name: "Old mill", dir: "a", country: "United States", state: "Maryland",
                         units: [{gem_unit_id: "G4", unit_name: "1", status: "operating", capacity: "50", last_updated: "", researcher: "", research_status: ""}],
                         lines: [checkedLine("L8")], items: []});
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    var l9 = A.LINES.filter(function (x) { return x.record_id === "checked:L9"; })[0];
    l9.reviewed = true; l9.decision = "accept"; l9.decided_by = "BL"; l9.decided_at = "2026-10-23T10:00:00-04:00";
    A.S.panel = "closeout"; A.S.pipe = -1;
    A.renderCard();
    var html = P.$("card").innerHTML;
    assert.match(html, /no suggested changes, marked checked <span class="n">\(1\)<\/span>[\s\S]*?Zed peaker/);
    assert.match(html, /no suggested changes, not checked yet <span class="n">\(1\)<\/span>[\s\S]*?Old mill/);
    assert.match(html, /3 tracked plants on the page, 1 checked; 2 had no suggested change, 1 of them marked checked\./);
  });
});

test("a minor change nobody has decided loads as held and grayed out; a decided one keeps its call", function () {
  var data = dataset();
  data.plants[0].lines.push(line("L1", "L1:G1:start-year-ref", {severity: "minor", kind: "reverified"}),
                            line("L1", "L1:G1:status-detail", {severity: "minor", column: "Status detail", decision: "accept", reviewed: true, decided_by: "BL", decided_at: "2026-10-25T10:00:00"}));
  var P = page(data);
  return P.booted.then(function () {
    var A = P.app.api, ls = A.cards()[find(A, "L1")].lines;
    assert.equal(A.dstate(ls[0]), "undecided", "a major change is left alone");
    assert.equal(A.dstate(ls[1]), "hold");
    assert.equal(A.dstate(ls[2]), "accept");
    A.S.tab = "all";                  // the default undecided filter hides it on the minor tab, like any decided change
    var html = showCard(P, "L1");
    assert.match(html, /held by default: a minor change/);
  });
});

test("select all in the status menu asks first when it would tick an other status; in development only goes straight through", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var A = P.app.api, dlg = P.$("dialog");
    function boxes(vals) { return vals.map(function (v) { return {value: v, checked: A.defaults().status.indexOf(v) >= 0, disabled: false}; }); }
    var cur = boxes(["construction", "new (in-dev)", "operating"]);
    P.ctx.document.querySelectorAll = function () { return cur; };
    var click = function () { P.$("f-status").onclick({target: {classList: {contains: function (c) { return c === "ctoggle"; }}}, stopPropagation: function () {}}); };
    click();
    assert.equal(dlg.open, true);
    assert.match(dlg.innerHTML, /not an expected part of the regular update/);
    assert.equal(cur[2].checked, false);                          // nothing changes until Show anyway
    P.$("dlg-ok").onclick();
    assert.equal(cur[2].checked, false);
    click(); P.$("dlg-show").onclick();
    assert.ok(cur.every(function (i) { return i.checked; }));
    assert.deepEqual(plain(A.FS.status), []);                      // every box ticked is every status
    dlg.open = false;
    cur = boxes(["construction", "new (in-dev)"]); cur[0].checked = false;
    click();
    assert.equal(dlg.open, false);                                 // only in-development boxes left to tick: no popup
    assert.ok(cur.every(function (i) { return i.checked; }));
  });
});

test("a plant card shows only its major changes tab until the + opens the others; the minus folds them back onto major", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var A = P.app.api, html = showCard(P, "L1");
    assert.match(html, /data-tab="major"/);
    assert.doesNotMatch(html, /role="tab" data-tab="(minor|items|all)"/);
    assert.match(html, /data-tabfold="open" aria-expanded="false"/);
    function click(sel, val) {
      var ev = {target: {closest: function (q) { return q === sel ? {getAttribute: function () { return val; }, tagName: "BUTTON"} : null; }}, preventDefault: function () {}};
      (P.$("card")._listeners.click || []).forEach(function (fn) { fn(ev); });
      return P.$("card").innerHTML;
    }
    // the notice comes first: "OK, I understand" leaves the tabs folded
    html = click("button[data-tabfold]", "open");
    assert.doesNotMatch(html, /role="tab" data-tab="minor"/);
    assert.match(P.$("dialog").innerHTML, /not an expected part of the regular update[\s\S]*Show anyway[\s\S]*OK, I understand/);
    P.$("dlg-close").onclick();
    assert.equal(A.S.moreTabs, false);
    // "Show anyway" opens them
    click("button[data-tabfold]", "open");
    P.$("dlg-show").onclick();
    html = P.$("card").innerHTML;
    assert.match(html, /role="tab" data-tab="minor"/);
    assert.match(html, /role="tab" data-tab="all"/);
    assert.match(html, /data-tabfold="close" aria-expanded="true"/);
    A.S.tab = "items";
    html = click("button[data-tabfold]", "close");
    assert.equal(A.S.tab, "major");
    assert.doesNotMatch(html, /role="tab" data-tab="items"/);
  });
});

test("a note that names a file on the researcher's computer grays the file name and keeps its links", function () {
  var A = page({cards: [], lines: [], items: []}).app.api;
  var h = A.linkText("Row C01-2036 in work/pjm/pjm_cycle_queue_2026-10-21.xlsx, see https://www.pjm.com/m/ProjectTransition/SISReportDetails?queueNumber=C01-2036.");
  assert.match(h, /<span class="localpath" title="[^"]+">work\/pjm\/pjm_cycle_queue_2026-10-21\.xlsx<\/span>,/);
  assert.match(h, /<a href="https:\/\/www\.pjm\.com\/m\/ProjectTransition\/SISReportDetails\?queueNumber=C01-2036"/);
  assert.doesNotMatch(h, /<a[^>]*>[^<]*localpath/);
  assert.match(A.linkText("saved as queue.csv"), /<span class="localpath"[^>]*>queue\.csv<\/span>/);
  assert.match(A.linkText("see /Users/bl/Desktop/x.pdf"), /localpath[^>]*>\/Users\/bl\/Desktop\/x\.pdf</);
  assert.doesNotMatch(A.linkText("the EIA-860M table for July 2026 and the 2026 work plan"), /localpath/);
  assert.doesNotMatch(A.linkText("https://example.com/data/queue.xlsx"), /localpath/);
});

test("a thermal input figure in a note is marked in red so it is not read as electrical capacity", function () {
  var A = page({cards: [], lines: [], items: []}).app.api;
  var h = A.linkText("Electrical capacity unknown. 89 generators, 495.5 MWth in all; the 2021 permit says 280 MW thermal. See https://example.gov/MWth.pdf");
  assert.match(h, /495\.5 <span class="mwth" title="[^"]+">MWth<\/span>/);
  assert.match(h, /280 <span class="mwth"[^>]*>MW thermal<\/span>/);
  assert.match(h, /<a href="https:\/\/example\.gov\/MWth\.pdf"/);
  assert.doesNotMatch(h, /<a[^>]*>[^<]*mwth/);
  assert.doesNotMatch(A.linkText("a 190 MW fleet, 2 MWe each"), /mwth/);
});

// a plant-level location line: the point moved from an approximate to an exact one read off a georeferenced map
function locLine(image) {
  return line("L1", "L1:plant:location", {kind: "plant", column: "Latitude", proposed: "43.15486, -83.62508",
    location: {method: "map", moved_m: 54600, current: {lat: 43.62, lon: -83.84, accuracy: "approximate"}, proposed: {lat: 43.15486, lon: -83.62508, accuracy: "exact"},
               image: image, control_points: [{feature: "grid corner 285400 m east", px: [287, 318], lat: 43.16391, lon: -83.63982}], fit_m: 0.1}});
}
var ASSET = new Array(65).join("a") + ".jpg";
var RENDER = {role: "render", caption: "saved map render", asset: ASSET, path: "batches/us-mi/staging/maps/L1.jpg", width: 1400, height: 1000};

test("a location line's saved map render is an artifact asset: the /asset/ copy on the loopback server, the upload's url on the artifact page, a notice when that page has none yet", function () {
  var d = dataset(); d.plants[0].lines.push(locLine(RENDER));
  var P = page(d);
  return P.booted.then(function () {
    var html = showCard(P, "L1", true);
    assert.match(html, new RegExp('<div class="mapimg"><div class="rimgs"><figure class="rimg"><img loading="lazy" src="/asset/' + ASSET + '" alt="saved map render" width="1400" height="1000" data-rzoom="1"'));
    assert.match(html, /<figcaption>saved map render<\/figcaption>/);
    assert.match(html, /grid corner 285400 m east<\/td><td>287, 318<\/td><td>43.16391, -83.63982/);
    assert.match(html, /fit error 0.1 m/);
    assert.doesNotMatch(html, /batches\/us-mi/);                        // the repo path never reaches the page
    var d2 = dataset(); d2.plants[0].lines.push(locLine(Object.assign({url: "/_blob/abc123"}, RENDER)));
    var S = page(d2);
    return S.booted.then(function () {
      S.ctx.REVIEW_STATIC = {};                                         // the artifact page
      assert.match(showCard(S, "L1", true), /<img loading="lazy" src="\/_blob\/abc123" alt="saved map render"/);
      var d3 = dataset(); d3.plants[0].lines.push(locLine(RENDER));
      var N = page(d3);
      return N.booted.then(function () {
        N.ctx.REVIEW_STATIC = {};
        var h = showCard(N, "L1", true);
        assert.match(h, /<div class="rimg-none">image not uploaded<\/div><figcaption>saved map render<\/figcaption>/);
        assert.doesNotMatch(h, /<img[^>]*alt="saved map render"/);
      });
    });
  });
});

// ---- question cards: the researcher's question, what was found, what to do; the note folded away (Baird 2026-10-27, docs/questions.md) ----
var NOTE = "The study, dated February 13, 2025, adds a 430 MW combined cycle unit in 2029. I could not read the docket at https://example.com/docket/RPU-2021-0003. Synapse's comments of April 7, 2025 describe it. Nothing says the unit was dropped.";
function qa(extra) {
  return item("L1", "L1:G1:qa-existence-1", Object.assign({kind: "concern", concern_type: "existence", gem_unit_id: "G1", unit_name: "F701", notes: NOTE, links: [],
    question: "", finding: "", recommendation: "", recommendation_raw: "", proposed_value: {}, validation_errors: []}, extra));
}
function qaCard(extra) {
  var d = dataset();
  d.plants[0].items.push(qa(extra));
  var P = page(d);
  return P.booted.then(function () { P.app.api.S.tab = "items"; return showCard(P, "L1", true); });   // the plant card draws its items on the items tab
}

test("a question card with the four parts: the question is the headline, found and suggest open the body, the note sits under a notes dropdown", function () {
  return qaCard({question: "Is the 430 MW combined cycle unit from the 2024 study still planned?", finding: "No later filing names it. Alliant's June 30, 2026 quarterly lists only simple-cycle projects.",
                 recommendation: "Leave the unit as announced. Check again when Alliant files a combined cycle plan."}).then(function (html) {
    var card = /<div class="item[^"]*">[\s\S]*?<div class="icall">/.exec(html)[0];
    assert.match(card, /<b>Is the 430 MW combined cycle unit from the 2024 study still planned\?<\/b>/);
    assert.doesNotMatch(card, /<b>does this plant or unit exist/);
    assert.doesNotMatch(card, /question about existing data</);                           // a question reads as one: no kind chip
    var open = card.slice(0, card.indexOf("<details"));
    assert.match(open, /<div class="body"><span class="k">found<\/span>No later filing names it\. Alliant/);
    assert.match(open, /<div class="body"><span class="k">suggest<\/span>Leave the unit as announced\./);
    assert.doesNotMatch(open, /dated February 13/);
    var more = /<details data-more><summary>notes<\/summary>([\s\S]*?)<\/details>/.exec(card);
    assert.ok(more, "the notes dropdown");
    assert.match(more[1], /<span class="k">researcher notes<\/span>The study, dated February 13, 2025/);
    assert.match(more[1], /<a href="https:\/\/example\.com\/docket\/RPU-2021-0003"/);     // links in the note stay clickable
    assert.doesNotMatch(card, /<td>(question|finding|recommendation raw|notes)<\/td>/);   // none of the four parts repeats under all fields
    assert.doesNotMatch(card, /two checks, one question/);
  });
});

test("a question card without a finding (an older batch): the generic heading, the first two sentences of the note, the full note in the dropdown", function () {
  return qaCard({recommendation: "Keep the placeholder."}).then(function (html) {
    var card = /<div class="item[^"]*">[\s\S]*?<div class="icall">/.exec(html)[0];
    assert.match(card, /<b>does this plant or unit exist as GEM records it\?<\/b>/);
    var open = card.slice(0, card.indexOf("<details"));
    assert.match(open, /<div class="body">The study, dated February 13, 2025, adds a 430 MW combined cycle unit in 2029\. I could not read the docket at <a href="https:\/\/example\.com\/docket\/RPU-2021-0003"[^<]*<\/a>\.<\/div>/);
    assert.doesNotMatch(open, /Synapse/);
    assert.match(open, /<span class="k">suggest<\/span>Keep the placeholder\./);
    assert.match(card, /<details data-more><summary>notes<\/summary><div class="dtxt"><span class="k">researcher notes<\/span>The study[\s\S]*Nothing says the unit was dropped\./);
  });
});

test("a short note opens whole and gets no dropdown; a merged question carries no chip about it", function () {
  return qaCard({notes: "Two sources agree. Nothing to add.", recommendation: "Keep it.", merged_from: "L1:plant:qa-existence-1"}).then(function (html) {
    var card = /<div class="item[^"]*">[\s\S]*?<div class="icall">/.exec(html)[0];
    assert.match(card, /<div class="body">Two sources agree\. Nothing to add\.<\/div>/);
    assert.doesNotMatch(card, /data-more/);
    assert.doesNotMatch(card, /two checks, one question/);
    assert.doesNotMatch(card, /<td>merged from<\/td>/);
  });
});

test("the sentence cut keeps abbreviations and numbers together and falls back to a word boundary on a run-on note", function () {
  var A = page({cards: [], lines: [], items: []}).app.api;
  assert.deepEqual(plain(A.leadOf("Filed by Mr. Smith on Feb. 13. The U.S. docket is open. A third sentence.", 2)), {text: "Filed by Mr. Smith on Feb. 13. The U.S. docket is open.", cut: true});
  assert.deepEqual(plain(A.leadOf("One sentence only", 2)), {text: "One sentence only", cut: false});
  var long = new Array(60).join("word, more words and no period "), r = A.leadOf(long, 2);
  assert.ok(r.cut && r.text.length <= 481 && /\S…$/.test(r.text), r.text.length + " " + r.text.slice(-10));
});

test("a change that only swaps hidden characters is tagged characters and the card says which ones", function () {
  var d = dataset();
  d.plants[0].lines[0] = line("L1", "L1:G1:equipment", {kind: "change", column: "Equipment Manufacturer/Model",
    current: {"Equipment Manufacturer/Model": "Siemens Energy: SGT6‑9000HL"}, current_ref: [PR],
    proposed_values: {"Equipment Manufacturer/Model": "Siemens Energy: SGT6-9000HL"}, proposed: "Siemens Energy: SGT6-9000HL"});
  var P = page(d);
  return P.booted.then(function () {
    var html = showCard(P, "L1", true);
    assert.match(html, /tag-characters/);
    assert.doesNotMatch(html, /tag-change/);
    assert.match(html, /Same text as now\. Only hidden characters change: a non-breaking hyphen \(U\+2011\) becomes a plain hyphen\./);
  });
});

test("a change in visible text shows both values, with no change tag and no character note", function () {
  var d = dataset();
  d.plants[0].lines[0] = line("L1", "L1:G1:capacity", {kind: "change", column: "Capacity (MW)",
    current: {"Capacity (MW)": "445"}, current_ref: [PR], proposed_values: {"Capacity (MW)": "419"}, proposed: "419"});
  var P = page(d);
  return P.booted.then(function () {
    var html = showCard(P, "L1", true);
    assert.match(html, /445[\s\S]*419/);
    assert.doesNotMatch(html, /tag-change|tag-fill/);
    assert.doesNotMatch(html, /charnote/);
  });
});

test("the header and the country menu count plants the same way: each plant once, under the same filters", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var A = P.app.api;
    A.FS.status = []; A.changed();                 // every status on; redraws the header and the menus
    // four cards (Brandywine, new units at Brandywine, Brandywine watch, Severn barge station) are two plants
    assert.match(P.$("scope").innerHTML, /<span class="nplants"[^>]*>2 plants,<\/span>/);
    var m = P.$("f-country").innerHTML.match(/> United States \((\d+)\)/);
    assert.equal(m && m[1], "2");
  });
});

test("an operating plant with a suggested status change, planned retirement or retired year shows under other statuses - priority, with all its cards (Baird 2026-12-10, its own box 2026-12-11)", function () {
  var d = dataset();
  d.plants[0].lines.push(line("L1", "L1:G1:status", {kind: "change", column: "Status", columns: ["Status", "Retired year"], current: {Status: "operating", "Retired year": ""},
                                                     proposed_values: {Status: "retired", "Retired year": "2026"}}));
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    function shown() { return plain(A.S.visible.map(function (i) { return A.cards()[i].pid; })); }
    assert.deepEqual(shown(), ["L1", "L1#add", "new:severn-barge-station", "L1#watch"]);   // the plant card and its watch card come along with in development
    var html = P.$("f-status").innerHTML, at = function (t) { return html.indexOf(t); };
    assert.match(html, /<i>exceptions made for any unit that has planned or actual status changes found during research<\/i>/);
    assert.ok(at("exceptions made") < at('value="other statuses - priority"') && at('value="other statuses - priority"') < at('data-group="rest"'));
    assert.match(html, /value="other statuses - priority" checked> <b>other statuses - priority \(1\)<\/b>/);   // on by default, one plant
    assert.match(html, /class="snote sprio">operating 1</);
    A.FS.status = ["operating"]; A.refilter(true);
    assert.deepEqual(shown(), ["L1", "L1#watch"]);                                          // operating alone still shows it as before
    A.FS.status = ["announced", "pre-construction", "construction", "shelved", "shelved - inferred", "new (in-dev)"]; A.refilter(true);
    assert.deepEqual(shown(), ["L1#add", "new:severn-barge-station"]);                      // the priority box unticked: the operating plant goes
  });
});

test("an operating plant brought in by a status question says so in its head and links to the items tab (Baird 2026-12-11, Elwood)", function () {
  var d = dataset();
  d.plants[0].lines[0] = line("L1", "L1:G1:owner", {kind: "change", column: "Owner(s)", current: {"Owner(s)": "Old LLC [100%]"}, proposed_values: {"Owner(s)": "New LLC [100%]"}});
  d.plants[0].items.push(qa({record_id: "L1:G1:qa-status-2", key: "a::L1:G1:qa-status-2", concern_type: "Status", question: "Are units 8 and 9 really retired?"}));
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    A.S.pipe = find(A, "L1"); A.renderCard();
    var html = P.$("card").innerHTML;
    assert.match(html, /<div class="cnote"><a href="#" data-tab="items"[^>]*><b>see 1 question about its status or retirement on the items tab/);
    A.FS.status = []; A.refilter(true); A.S.pipe = find(A, "L1"); A.renderCard();
    assert.doesNotMatch(P.$("card").innerHTML, /cnote/);              // every status on: no exception, no note
  });
});

test("a card marked major by hand keeps its operating or cancelled plant in the default view (Baird 2026-12-28)", function () {
  var d = dataset();
  d.plants[0].lines.push(line("L1", "L1:G1:owner-s", {kind: "change", column: "Owner(s)", marked_major: true, current: {"Owner(s)": "Old LLC [100%]"}, proposed_values: {"Owner(s)": "New LLC [100%]"}}));
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    assert.ok(A.S.visible.indexOf(find(A, "L1")) >= 0);
    A.S.pipe = find(A, "L1"); A.renderCard();
    assert.match(P.$("card").innerHTML, /marked as a major change to decide/);
  });
});

test("a re-check that confirms an operating status is no exception", function () {
  var d = dataset();
  d.plants[0].lines.push(line("L1", "L1:G1:status", {kind: "match", reverified: true, column: "Status", current: {Status: "operating"}, proposed_values: {Status: "operating"}}));
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    assert.deepEqual(plain(A.S.visible.map(function (i) { return A.cards()[i].pid; })), ["L1#add", "new:severn-barge-station"]);
  });
});

test("a methods button sits next to guide (the shared how to) and opens the research steps for states and countries (Baird 2026-12-11)", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var btn = P.$("research-btn");
    assert.equal(typeof btn.onclick, "function");
    assert.equal(P.$("info-btn").textContent, "guide");
    btn.onclick();
    var html = P.$("dialog").innerHTML;
    assert.match(html, /<h3>how each state or country is researched<\/h3>/);
    ["Start from the database", "Prove the sources open", "Collect every lead", "Research every plant", "Decide what is new", "Check, then build this page", "US states and countries"].forEach(function (h) { assert.match(html, new RegExp(h)); });
    assert.doesNotMatch(html, /—|&mdash;|&rarr;/);       // plain notes: no em-dashes or arrows
  });
});

test("a state filter saved under the older key (country, states, quarter) is restored after a state is added to the page, then kept under the page's own key", function () {
  var ls = stub.memoryStorage();
  ls.setItem("review-route:United States|Maryland|q4-2026", "#/?st=Maryland");
  var data = dataset();
  data.scope.states = ["Maryland", "Texas"];         // the page gained a state since the filter was saved
  var store = {
    caps: {decide: true, item: true},
    whoami: function () { return Promise.resolve("BL"); },
    load: function () { return Promise.resolve(data); },
    decide: function () { return Promise.resolve([]); },
    item: function () { return Promise.resolve([]); },
    flag: function () { return Promise.resolve([]); }
  };
  var P = stub.page({globals: {StaticStore: store, localStorage: ls, REVIEW_STATIC: {reviewer: "BL", reviewer_name: "Baird Langenbrunner"}},
                     before: [[GEO_JS, "geo.js"]], after: [[GOGPT_EXT, "ext.js"]]});
  return P.booted.then(function () {
    assert.deepEqual(plain(P.app.api.FS.state), ["Maryland"]);
    assert.match(ls.getItem("review-page-route:gogpt|United States|Baird Langenbrunner") || "", /st=Maryland/);
  });
});

test("a note about one source sits under that source's address: a link as written, with no space or colon after it", function () {
  var d = dataset(), url = "https://edms.example.gov/app/doc/view?doc=15444007";
  d.plants[0].lines[0].verifications = {};
  d.plants[0].lines[0].verifications[url] = {ok: true, note: "Table 1 on page 4."};
  var P = page(d);
  return P.booted.then(function () {
    var html = showCard(P, d.plants[0].pid, true);
    assert.ok(html.indexOf('<span class="k src"><a href="' + url + '" target="_blank" rel="noopener">' + url + "</a></span>Table 1 on page 4.</div>") >= 0);
  });
});

test("a decided card says so in words beside its title, and the failed check shows on its link, not in the card head", function () {
  var d = dataset(), l = d.plants[0].lines[0], u1 = "https://a.example.gov/1", u2 = "https://a.example.gov/2";
  d.plants[0].lines.forEach(function (x) { x.verifications = {}; });
  l.verifications[u1] = {ok: true, contains_value: true, name_found: true}; l.verifications[u2] = {ok: true, contains_value: true, name_found: false};
  l.decision = "accept"; l.reviewed = true; l.decided_by = "BL"; l.decided_at = "2026-12-08T10:00:00-05:00";
  var P = page(d);
  return P.booted.then(function () {
    P.app.api.FS.decision = "";
    var html = showCard(P, d.plants[0].pid, true);
    assert.match(html, /chip decided[^>]*>✓ accepted</);
    assert.doesNotMatch(html, /chip failed/);
  });
});

test("a card with one proposed value labels the row value, since the title already names the field", function () {
  var d = dataset(), l = d.plants[0].lines[0];
  l.column = "City"; l.columns = ["City"]; l.current = {}; l.proposed_values = {City: "Dover"};
  var P = page(d);
  return P.booted.then(function () {
    var html = showCard(P, d.plants[0].pid, true);
    assert.match(html, /<td class="f">value<\/td>/);
    assert.doesNotMatch(html, /<td class="f">City<\/td>/);
  });
});

test("tags mark the exception only: a high confidence change with checked links has none, a medium one and a failed link do (Baird 2026-12-28)", function () {
  var url = "https://a.example.gov/1", ok = {ok: true, contains_value: true, name_found: true};
  function chipsOf(x) {
    var d = dataset();
    d.plants[0].lines = [line("L1", "L1:G1:start-year", Object.assign({proposed_refs: [url], irp: true, validation_fix: true}, x))];
    var P = page(d);
    return P.booted.then(function () {
      var html = showCard(P, "L1", true), row = /<div class="line [\s\S]*?<div class="controls">/.exec(html)[0];
      return (row.match(/<span class="(chip|tag)[^>]*>[^<]*/g) || []).map(function (t) { return t.replace(/^[^>]*>/, ""); });
    });
  }
  return Promise.all([chipsOf({verifications: {[url]: ok}}), chipsOf({tier: "medium", verifications: {[url]: Object.assign({}, ok, {contains_value: false})}})]).then(function (r) {
    assert.deepEqual(plain(r[0]).filter(function (t) { return t !== "add"; }), []);
    assert.ok(r[1].indexOf("medium") >= 0 && r[1].indexOf("✗ value") >= 0, r[1].join(", "));
  });
});

test("a first visit opens on the first tab with something in it, and saves nothing", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    assert.match(P.$("qtabs").innerHTML, /data-qtab="new" aria-selected="true"/);
    assert.match(P.$("pipes").innerHTML, /class="sel"/, "the open card is one the tab lists");
  });
});

test("a card for a plant GEM does not track never says its sources are new", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var html = showCard(P, "new:severn-barge-station");
    assert.match(html, /sources for this plant <span class="n">\(\d+\)<\/span>/);
    assert.doesNotMatch(html, /stag-where new/);
  });
});
