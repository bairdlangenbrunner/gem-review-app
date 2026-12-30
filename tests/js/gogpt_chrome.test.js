// The GOGPT card's "copy for Chrome" button: one plant's accepted changes as a message for Claude in Chrome on the GEM web form.
// The message names the plant and its database page, lists each accepted change with its current and new value and the links to add, lists the changes that were not accepted as off limits, carries the SOP rules, and asks for a read-back. Nothing is copied while nothing on the card is accepted.
"use strict";
var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var stub = require("./stub_page.js");

var GEO_JS = fs.readFileSync(path.join(stub.ROOT, "review_core", "web", "geo.js"), "utf8");
var GOGPT_EXT = fs.readFileSync(path.join(stub.ROOT, "trackers", "gogpt", "web", "ext.js"), "utf8");

function page(data, extra) {
  var store = {
    caps: {decide: true, item: true},
    whoami: function () { return Promise.resolve("BL"); },
    load: function () { return Promise.resolve(data); },
    decide: function () { return Promise.resolve([]); },
    item: function () { return Promise.resolve([]); },
    flag: function () { return Promise.resolve([]); }
  };
  var g = {StaticStore: store};
  Object.keys(extra || {}).forEach(function (k) { g[k] = extra[k]; });
  return stub.page({globals: g, before: [[GEO_JS, "geo.js"]], after: [[GOGPT_EXT, "ext.js"]]});
}

var SEC = "https://www.sec.gov/Archives/edgar/data/1/lnt-20260630.htm";
var DNR = "https://programs.iowadnr.gov/easyair/permit-69395";
var OLD = "https://www.eia.gov/electricity/data/eia860/xls/eia8602022.zip";
function ver(urls) { var v = {}; urls.forEach(function (u) { v[u] = {ok: true, contains_value: true, name_found: true, note: ""}; }); return v; }
function line(pid, rid, extra) {
  var l = {key: "a::" + rid, record_id: rid, pid: pid, dir: "a", kind: "change", column: "Status", columns: ["Status"], ref_col: "Status Data Source",
           severity: "major", tier: "high", gem_unit_id: "G1", unit_name: "RH", current: {Status: "announced"}, current_ref: [OLD],
           proposed_values: {Status: "pre-construction"}, proposed_refs: [SEC, DNR], verifications: ver([SEC, DNR]),
           group: 1, group_label: "status", checks: [8], decision: null, reviewed: false, decided_by: null, decided_at: null,
           researcher_notes: "", action: "Set Status of unit RH (G1) to pre-construction. It now says announced. Add the 2 links below to the Status Data Source box. Keep the links already there.", irp: false, sibling_unit_ids: [], sibling_current: {}};
  Object.keys(extra || {}).forEach(function (k) { l[k] = extra[k]; });
  return l;
}
var OLD_DETAIL = "AM 05/2026: The county board rejected the proposal. https://www.wqad.com/old";
var NEW_ENTRY = "January 2026: The cooperative applied for an air construction permit.\n\n" + DNR;
function dataset() {
  var name = "Bobcat Energy Center", units = [{gem_unit_id: "G1", unit_name: "RH", status: "announced", irp_box: "no"}, {gem_unit_id: "G2", unit_name: "3", status: "announced", irp_box: "yes"}];
  return {
    built: "2026-10-29T09:00:00-04:00", dirs: ["a"], us: true,
    scope: {country: "United States", states: ["Iowa"], quarter: "q4-2026"},
    groups: [{id: 1, label: "status", rows: [{row: 8, label: "status"}]}],
    plants: [
      {pid: "L100001062090", plant_pid: "L100001062090", card_kind: "plant", name: name, dir: "a", country: "United States", state: "Iowa", units: units,
       lines: [
         line("L100001062090", "L100001062090:G1:status", {decision: "accept", reviewed: true, irp: true}),
         line("L100001062090", "L100001062090:plant:owner-s", {kind: "plant", column: "Owner(s)", columns: ["Owner(s)"], ref_col: "Owners Data Source", reverified: true,
              current: {"Owner(s)": "Interstate Power and Light Co [100%]"}, current_ref: [SEC], proposed_values: {"Owner(s)": "Interstate Power and Light Co [100%]"}, proposed_refs: [SEC],
              sibling_unit_ids: ["G2"], sibling_current: {G2: "Interstate Power and Light Co [100%]"}, decision: "accept", reviewed: true, severity: "minor",
              action: "Leave Owner(s) of all 2 units of Bobcat Energy Center as Interstate Power and Light Co [100%]. It is still correct."}),
         line("L100001062090", "L100001062090:G1:status-detail", {column: "Status Detail", columns: ["Status Detail"], ref_col: "Status Detail",
              current: {"Status Detail": OLD_DETAIL}, current_ref: ["https://www.wqad.com/old"], proposed_values: {"Status Detail": NEW_ENTRY + "\n\n" + OLD_DETAIL}, proposed_refs: [DNR],
              decision: "accept", reviewed: true, action: "Add the entry below at the top of the Status Detail box of unit RH (G1), above the text already there.\n\n" + NEW_ENTRY}),
         line("L100001062090", "L100001062090:G2:start-year", {kind: "fill", column: "Start year", columns: ["Start year"], ref_col: "Start Year Data Source", gem_unit_id: "G2", unit_name: "3",
              current: {"Start year": ""}, current_ref: [], proposed_values: {"Start year": "2029"}, decision: "hold", reviewed: true}),
         line("L100001062090", "L100001062090:G2:capacity", {kind: "change", column: "Capacity (MW)", columns: ["Capacity (MW)"], ref_col: "Capacity Data Source", gem_unit_id: "G2", unit_name: "3",
              current: {"Capacity (MW)": "250"}, current_ref: [], proposed_values: {"Capacity (MW)": "262"}})
       ],
       items: [{key: "a::L100001062090:entity:new-co", record_id: "L100001062090:entity:new-co", pid: "L100001062090", dir: "a", kind: "entity", gem_unit_id: "", unit_name: "",
                entity_name: "Bobcat Holdings LLC", role: "parent", lookup_result: "No match in the entity list.", links: [], verifications: {}, notes: "", call: null, call_note: "",
                group: 1, group_label: "status", checks: [19], pm: false, irp: false},
               {key: "a::L100001062090:entity:ipl", record_id: "L100001062090:entity:ipl", pid: "L100001062090", dir: "a", kind: "entity", gem_unit_id: "", unit_name: "",
                entity_name: "Interstate Power and Light Co", role: "owner", lookup_result: "Entity appears on 28 units. Reuse existing entity ID; do NOT create a new one.", links: [], verifications: {}, notes: "", call: null, call_note: "",
                group: 1, group_label: "status", checks: [19], pm: false, irp: false}]},
      {pid: "L100001062090#add", plant_pid: "L100001062090", card_kind: "addition", name: name, dir: "a", country: "United States", state: "Iowa", units: units,
       lines: [line("L100001062090#add", "L100001062090:new:gt1", {kind: "new_row", column: "", columns: ["Unit name", "Capacity (MW)"], ref_col: "", unit_name: "GT1", gem_unit_id: "",
                    current: {}, current_ref: null, proposed_values: {"Unit name": "GT1", "Capacity (MW)": "21.3"}, proposed_refs: [SEC], refs_by_col: {"Capacity Data Source": [SEC]},
                    units: [], lane: "newunits", plant_name: name, ready: true, decision: "accept", reviewed: true, action: ""})],
       items: []},
      {pid: "new:severn-barge-station", plant_pid: "", card_kind: "addition", name: "Severn barge station", dir: "a", country: "United States", state: "Iowa", units: [],
       lines: [line("new:severn-barge-station", "us-ia-x:plant:newplant", {kind: "new_row", column: "", columns: ["Owner(s)"], ref_col: "", unit_name: "", gem_unit_id: "",
                    current: {}, current_ref: null, proposed_values: {"Owner(s)": "Acme Power LLC [100%]"}, proposed_refs: [SEC], refs_by_col: {"Owners Data Source": [SEC]},
                    units: [{unit_name: "1", fields: {"Capacity (MW)": "300", Status: "announced"}, refs_by_col: {"Status Data Source": [SEC]}, notes: "", action: ""}],
                    lane: "newplants", plant_name: "Severn barge station", ready: true, decision: "accept", reviewed: true, action: ""})],
       items: []},
      {pid: "L2", plant_pid: "L2", card_kind: "plant", name: "Quiet station", dir: "a", country: "United States", state: "Iowa", units: [{gem_unit_id: "G9", unit_name: "1", status: "announced"}],
       lines: [line("L2", "L2:G9:status", {gem_unit_id: "G9", unit_name: "1"})], items: []}
    ]
  };
}
function find(A, pid) { var hit = -1; A.cards().forEach(function (p, i) { if (p.pid === pid) hit = i; }); return hit; }
function showCard(P, pid) { var A = P.app.api; A.FS.status = []; A.FS.decision = ""; A.S.hideDone = false; A.refilter(true); A.S.pipe = find(A, pid); A.renderCard(); return P.$("card").innerHTML; }
function click(P, sel) {
  var ev = {target: {closest: function (s) { return s === sel ? {getAttribute: function () { return "1"; }} : null; }}, preventDefault: function () {}};
  (P.$("card")._listeners.click || []).forEach(function (fn) { fn(ev); });
}

test("the card head carries the copy for Chrome button; clicking it copies the plant's accepted changes as one message with the rules", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var A = P.app.api, copied = [], toasts = [];
    A.copyText = function (t, m) { copied.push(t); toasts.push(m); };
    A.toast = function (m) { toasts.push(m); };
    var html = showCard(P, "L100001062090");
    assert.match(html, /<button type="button" class="bulk chrome" data-chrome="1"[^>]*>[^<]*copy for Chrome<\/button>/);
    assert.doesNotMatch(html, /data-bulk=/);
    click(P, "button[data-chrome]");
    assert.equal(copied.length, 1);
    var t = copied[0];
    assert.match(toasts[0], /copied for Claude in Chrome/);
    // the opening points at the public instructions page; the message carries only this plant's specifics
    assert.match(t, /^You are helping Baird apply reviewed edits to one plant in the GEM project database web form\.\nBefore you touch the form, open this page and read all of it: https:\/\/raw\.githubusercontent\.com\/bairdlangenbrunner\/gogpt-researcher\/main\/docs\/chrome_apply_instructions\.md\nThat page says how to fill in the form\. This message says what to change\. If you cannot open the page, stop and tell me\.\n\n/);
    assert.match(t, /\n\nAPPLIER: Baird Langenbrunner\nDATE: \d{4}-\d\d-\d\d\nCOUNTRY: United States\nPLANT: Bobcat Energy Center \(GEM plant id L100001062090; Iowa, United States\)\nOpen: https:\/\/gem-project-db\.herokuapp\.com\/projects\/edit\/100001062090\n\nEDITS \(3\), already in the order of work\n\n/);
    // clearing the Validation Report is required, said before the changes and again after them (Baird 2026-12-23)
    assert.match(t, /REQUIRED ON EVERY PLANT: CLEAR THE VALIDATION REPORT\n[\s\S]*Only oil and gas count\. Ignore every item on a unit whose main fuel is coal or bioenergy[\s\S]*Fix every other item still there, even when this message does not mention it\.[\s\S]*\n\nAPPLIER:/);
    assert.match(t, /BEFORE YOU LEAVE THIS PLANT: reload, read the validation panel on the page, and fix every item left that is not on a coal or bioenergy unit\.[\s\S]*VALIDATION: L100001062090, before/);
    // the how-to lives on the instructions page, not in the message
    assert.doesNotMatch(t, /RULES|ORDER OF WORK|UNIT NAMES|On the form|Record of Full Updates|Never press Return/);
    // the three accepted edits, in card order except that ownership goes last, with the current and new values and the links to add; the two kept links are never repeated
    assert.match(t, /EDITS \(3\), already in the order of work\n\n1\. Unit RH \(G1\): Status\n   Now: announced\n   Set to: pre-construction\n   Add to the Status Data Source box:\n     https:\/\/www\.sec\.gov[^\n]*\n     https:\/\/programs\.iowadnr\.gov[^\n]*\n   Also tick the IRP box on this unit\.\n/);
    assert.match(t, /   The researcher wrote: Set Status of unit RH \(G1\) to pre-construction\.[^\n]*\n   Record id: L100001062090:G1:status\n/);
    assert.match(t, /3\. All 2 units of the plant \(G1, G2\), the same value on each: Owner\(s\)\n   Now: Interstate Power and Light Co \[100%\]\n   Leave as: Interstate Power and Light Co \[100%\]\n   Owners Data Source: the link is already in the box\. Add nothing there\.\n/);
    // Status Detail: the new entry only, between marker lines; its links stay in the text
    assert.match(t, /2\. Unit RH \(G1\): Status Detail\n   Now: the box starts with "AM 05\/2026: The county board rejected the proposal\. https:\/\/www\.wqad\.com\/old"\n   New entry for the top of the box:\n---- begin ----\nJanuary 2026: The cooperative applied for an air construction permit\.\n\nhttps:\/\/programs\.iowadnr\.gov\/easyair\/permit-69395\n---- end ----\n/);
    assert.doesNotMatch(t, /---- begin ----\n[\s\S]*AM 05\/2026[\s\S]*---- end ----/);
    // research status: updated on every existing unit an accepted edit touches, once each
    assert.match(t, /RESEARCH STATUS \(instructions section 9\)\nupdated on units RH \(G1\), 3 \(G2\)\n\nNOT INCLUDED:/);
    assert.doesNotMatch(t, /added on the new/);
    // the held and undecided changes are off limits; the missing entity is named, the existing one is not
    assert.match(t, /NOT INCLUDED: leave these alone, they were not accepted: Unit 3 \(G2\) Start year \(held\); Unit 3 \(G2\) Capacity \(MW\) \(not decided yet\)\.\n\n/);
    // a company that only a question names (Bobcat Holdings LLC) is not in the message at all
    assert.doesNotMatch(t, /Bobcat Holdings/);
    // the read-back format is on the instructions page
    assert.match(t, /WHEN DONE\nReload the page and reply with the read-back in section 11 of the instructions page, one JSON object per record id, one per validation fix, and the VALIDATION line\.[^\n]*VALIDATION CHECK: 1 of 1 plants read no errors[^\n]*\nDo not write DONE while a Validation Report item is open[^\n]*\nWhen everything is finished, end your last reply with the word DONE on its own line\. If you are waiting on the researcher, do not write it yet\.\n$/);
    assert.equal(t, P.app.chromeText(A.cards()[A.S.pipe]));
  });
});

test("new units at a tracked plant and a new plant have their own wording; a card with nothing accepted copies nothing and says so; a watch card has no button", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var A = P.app.api, copied = [], toasts = [];
    A.copyText = function (t) { copied.push(t); };
    A.toast = function (m) { toasts.push(m); };
    showCard(P, "L100001062090#add"); click(P, "button[data-chrome]");
    var add = copied.pop();
    assert.match(add, /Open: https:\/\/gem-project-db\.herokuapp\.com\/projects\/edit\/100001062090\n/);
    assert.match(add, /NEW UNITS \(1\)\n\n1\. Add a new unit at this plant, named GT1, with these fields:\n     Unit name: GT1\n     Capacity \(MW\): 21\.3\n[\s\S]*?     Links to add:\n       Capacity Data Source: https:\/\/www\.sec\.gov[^\n]*\n   Record id: L100001062090:new:gt1\n/);
    assert.doesNotMatch(add, /EDITS \(|UNIT NAMES|ADDING A UNIT/);
    assert.match(add, /RESEARCH STATUS \(instructions section 9\)\nadded on the new unit GT1\n\n/);
    assert.doesNotMatch(add, /updated on/);
    showCard(P, "new:severn-barge-station"); click(P, "button[data-chrome]");
    var np = copied.pop();
    assert.match(np, /added on the new unit 1\n/);
    // a plant GEM does not track: the side panel creates the project itself, from the front page (Baird 2026-12-24)
    assert.match(np, /\nAPPROVED: NEW PROJECTS TO CREATE\nI approve creating this new project in the GEM project database at https:\/\/gem-project-db\.herokuapp\.com:\n- Severn barge station\nPasting this message is my approval\. Do not ask me to confirm it[^\n]*\n[^\n]*It never covers deleting: if you think a project, a unit or anything else has to be deleted, stop and ask me first\.\n/);
    assert.doesNotMatch(add, /APPROVED: NEW PROJECTS/);
    // a suspected duplicate is skipped without a question and reported with a recommendation, for a new unit as for a new plant
    [add, np].forEach(function (m) {
      assert.match(m, /\nPOSSIBLE DUPLICATES: SKIP, THEN LOOK INTO THEM\n[\s\S]*do not create or add it, and do not ask me\. Go straight on to the next plant\.\n[\s\S]*write the line POSSIBLE DUPLICATES: NEEDS REVIEW[\s\S]*your best recommendation/);
    });
    assert.doesNotMatch(np, /create the project anyway/);
    assert.match(np, /PLANT: Severn barge station \(new to GEM; Iowa, United States\)\nThis plant is not in GEM yet\. Create its project first, then fill it in\. I have already approved creating it \(see APPROVED at the top\): do not ask again\.\n1\. Open https:\/\/gem-project-db\.herokuapp\.com\/\n2\. Check that Combustion is the selected project type\.[^\n]*\n3\. Click "Units" at the top of the page\.\n4\. Look in the list for a project named exactly: Severn barge station\n[^\n]*do not create another[^\n]*\n5\. Click "New Project" at the top right\.\n6\. Type this name in the name box, exactly: Severn barge station\n   Then press Return\./);
    assert.doesNotMatch(np, /already created this project|\nOpen: /);
    assert.match(np, /NEW PROJECT: Severn barge station, then the address of its edit page\.\n/);
    assert.doesNotMatch(add, /Create its project|NEW PROJECT/, "a new unit at a tracked plant creates no project");
    assert.match(np, /NEW PLANT \(1\)\n\n1\. Fill in the plant fields of Severn barge station in Iowa, United States\. Set these fields on the project you created above, and leave any field already filled in that matches:\n   Then add unit 1, named 1:\n     Capacity \(MW\): 300\n     Status: announced\n     Links to add:\n       Status Data Source: https:\/\/www\.sec\.gov[^\n]*\n   Last, after the units, set the ownership fields of the plant:\n     Owner\(s\): Acme Power LLC \[100%\]\n     Links to add:\n       Owners Data Source: https:\/\/www\.sec\.gov/);
    // nothing accepted: the button still works and copies every proposed change that is not rejected, with a note saying so
    var html = showCard(P, "L2");
    assert.match(html, /class="bulk chrome" data-chrome="1"/);
    assert.doesNotMatch(html, /aria-disabled/);
    var before = copied.length;
    click(P, "button[data-chrome]");
    assert.equal(copied.length, before + 1);
    assert.match(copied[copied.length - 1], /NOTE: nothing on this card has been accepted yet/);
  });
});

test("country and coordinates come first and ownership last: location edits lead the list, location fields lead each entry, a new plant's owners follow its units", function () {
  var d = dataset(), bob = d.plants[0], sev = d.plants[2];
  bob.lines.push(line("L100001062090", "L100001062090:plant:location", {kind: "plant", column: "Latitude", columns: ["Location accuracy", "Longitude", "Latitude"], ref_col: "",
    current: {Latitude: "41.1", Longitude: "-91.5", "Location accuracy": "approximate"}, proposed_values: {Latitude: "41.2", Longitude: "-91.6", "Location accuracy": "exact"},
    proposed_refs: [], sibling_unit_ids: ["G2"], decision: "accept", reviewed: true, action: ""}));
  sev.lines[0].proposed_values = {"Owner(s)": "Acme Power LLC [100%]", Longitude: "-91.0", "Country/Area": "United States", Latitude: "41.0"};
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api, copied = [];
    A.copyText = function (t) { copied.push(t); };
    A.toast = function () {};
    showCard(P, "L100001062090"); click(P, "button[data-chrome]");
    var t = copied.pop();
    assert.match(t, /EDITS \(4\), already in the order of work\n\n1\. All 2 units of the plant \(G1, G2\), the same value on each: Latitude, Longitude, Location accuracy\n   Latitude:\n   Now: 41\.1\n   Set to: 41\.2\n   Longitude:\n   Now: -91\.5\n   Set to: -91\.6\n   Location accuracy:\n/);
    assert.match(t, /\n2\. Unit RH \(G1\): Status\n[\s\S]*\n3\. Unit RH \(G1\): Status Detail\n[\s\S]*\n4\. All 2 units of the plant \(G1, G2\), the same value on each: Owner\(s\)\n/);
    showCard(P, "new:severn-barge-station"); click(P, "button[data-chrome]");
    var np = copied.pop();
    assert.match(np, /leave any field already filled in that matches:\n     Country\/Area: United States\n     Latitude: 41\.0\n     Longitude: -91\.0\n   Then add unit 1[\s\S]*\n   Last, after the units, set the ownership fields of the plant:\n     Owner\(s\): Acme Power LLC \[100%\]\n/);
  });
});

test("the message names the page's reviewer as the person applying the edits; a page without one names Baird", function () {
  var P = page(dataset(), {REVIEW_STATIC: {reviewer: "AL", reviewer_name: "Amalia Llano"}});
  return P.booted.then(function () {
    var A = P.app.api, copied = [];
    A.copyText = function (t) { copied.push(t); };
    A.toast = function () {};
    showCard(P, "L100001062090");
    click(P, "button[data-chrome]");
    var t = copied[0];
    assert.match(t, /^You are helping Amalia apply reviewed edits/);
    assert.match(t, /\nAPPLIER: Amalia Llano\n/);
    assert.doesNotMatch(t, /Baird/);
  });
});

test("a new plant's card puts each block's sources right under its data points: the plant's under the plant fields, each unit's under that unit", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var h = showCard(P, "new:severn-barge-station");
    var order = ["<td>Owner(s)</td>", ">sources<", "<td>Owners Data Source</td>", "unit 1", "<td>Capacity (MW)</td>", "<td>Status</td>", ">sources<", "<td>Status Data Source</td>"];
    var at = [], from = 0;
    order.forEach(function (s) { var i = h.indexOf(s, from); at.push(i); if (i >= 0) from = i + 1; });
    at.forEach(function (i, n) { assert.ok(i >= 0, order[n] + " present in order"); });
    assert.equal((h.match(/class="rowdata refs"/g) || []).length, 2);
  });
});

test("engine counts sit at the top of a card with the total capacity: on a new row, and on an edit that leaves the total as it is", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var A = P.app.api;
    var nr = A.cards()[find(A, "L100001062090#add")].lines[0];
    nr.proposed_values = {"Unit name": "GT1", Status: "announced", "Capacity Per Engine": "7.1", "Capacity (MW)": "21.3", "Number Of Engines": "3"};
    var h = showCard(P, "L100001062090#add");
    var order = ["<td>Capacity (MW)</td>", "<td>Number Of Engines</td>", "<td>Capacity Per Engine</td>", "<td>Unit name</td>", "<td>Status</td>"];
    var at = order.map(function (s) { return h.indexOf(s); });
    at.forEach(function (i, n) { assert.ok(i >= 0, order[n] + " present"); if (n) assert.ok(i > at[n - 1], order[n] + " after " + order[n - 1]); });
    var ed = A.cards()[find(A, "L100001062090")].lines.filter(function (l) { return l.column === "Capacity (MW)"; })[0];
    ed.columns = ["Number Of Engines"]; ed.column = "Number Of Engines";
    ed.current = {"Capacity (MW)": "250", "Number Of Engines": "2"}; ed.proposed_values = {"Number Of Engines": "3"};
    h = showCard(P, "L100001062090");
    var cap = h.indexOf('<td class="f">Capacity (MW)</td>'), eng = h.indexOf('<td class="f">Number Of Engines</td>');
    assert.ok(cap >= 0 && eng > cap, "the unchanged total shows just above the engine count");
  });
});

// ---- copy run for Chrome ----
// n tracked plants with one accepted status change each, all in development
function many(n) {
  var d = dataset(), out = [];
  for (var i = 1; i <= n; i++) {
    var id = "L" + (1000 + i);
    out.push({pid: id, plant_pid: id, card_kind: "plant", name: "Plant " + i, dir: "a", country: "United States", state: "Iowa",
              units: [{gem_unit_id: "U" + i, unit_name: "1", status: "announced"}],
              lines: [line(id, id + ":status", {gem_unit_id: "U" + i, unit_name: "1", decision: "accept", reviewed: true, tier: "medium"})], items: []});
  }
  d.plants = out;
  return d;
}
function dialogClick(P, attr, value) {
  var ev = {currentTarget: P.$("dialog"), target: {closest: function (s) { return s === "button[" + attr + "]" ? {getAttribute: function () { return value; }} : null; }}};
  P.$("dialog")._listeners.click.forEach(function (fn) { fn(ev); });
}
function openRun(P) { P.$("run-btn")._listeners.click.forEach(function (fn) { fn({}); }); return P.$("dialog").innerHTML; }

test("a run takes 5 or 10 plants, starts at 5, and the next run starts after the plants already copied", function () {
  var P = page(many(60));
  return P.booted.then(function () {
    var copied = [];
    P.app.api.copyText = function (t) { copied.push(t); };
    P.app.api.FS.status = []; P.app.api.FS.decision = ""; P.app.api.S.hideDone = false; P.app.api.refilter(true);
    var h = openRun(P);
    assert.equal(P.$("dialog").open, true);
    assert.deepEqual((h.match(/data-runsize="\d+" aria-pressed="\w+">\w+/g) || []).map(function (s) { return s.replace(/.*size="(\d+)".*pressed="(\w+)">(\w+)/, "$1 $2 $3"); }),
      ["5 true 5", "10 false 10"]);
    [["10", 10], ["5", 5]].forEach(function (c) {
      dialogClick(P, "data-runsize", c[0]);
      assert.match(P.$("dialog").innerHTML, new RegExp(">copy " + c[1] + " plants<"));
    });
    assert.equal(copied.length, 0, "nothing is copied before the copy button");
    dialogClick(P, "data-runact", "copy");
    assert.equal(P.$("dialog").open, false);
    assert.match(copied[0], /PLANT 1 OF 5 =+\n[\s\S]*PLANT: Plant 1 \([\s\S]*PLANT 5 OF 5 =+\n[\s\S]*PLANT: Plant 5 \(/);
    assert.doesNotMatch(copied[0], /PLANT: Plant 6 /);
    h = openRun(P);
    assert.match(h, /5 changes left out because they were copied before/);
    dialogClick(P, "data-runact", "copy");
    assert.match(copied[1], /PLANT: Plant 6 \([\s\S]*PLANT: Plant 10 \(/);
    assert.doesNotMatch(copied[1], /PLANT: Plant 5 /);
    // putting the last run back brings back that run only
    openRun(P); dialogClick(P, "data-runact", "back"); dialogClick(P, "data-runact", "copy");
    assert.equal(copied[2], copied[1]);
  });
});

test("the run message: one opening, the database, each plant's accepted changes, one ending; it asks for the RUN line the logger reads", function () {
  var d = many(2);
  d.plants[1].lines.push(line("L1002", "L1002:capacity", {column: "Capacity (MW)", columns: ["Capacity (MW)"], ref_col: "Capacity Data Source", gem_unit_id: "U2", unit_name: "1"}));
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api, copied = [];
    A.copyText = function (t) { copied.push(t); };
    A.FS.status = []; A.FS.decision = ""; A.S.hideDone = false; A.refilter(true);
    openRun(P); dialogClick(P, "data-runact", "copy");
    var t = copied[0];
    assert.match(t, /^You are helping Baird apply reviewed edits to 2 plants in the GEM project database web form, one plant after another\.\n/);
    assert.equal(t.split("Before you touch the form").length, 2);
    assert.equal(t.split("\nWHEN DONE\n").length, 2);
    assert.match(t, /\nDATABASE: live, https:\/\/gem-project-db\.herokuapp\.com\nAPPLIER: Baird Langenbrunner\n/);
    assert.match(t, /\nOpen: https:\/\/gem-project-db\.herokuapp\.com\/projects\/edit\/1002\n/);
    assert.match(t, /Record id: L1002:capacity/, "a change not decided yet is in the run: copying accepts it");
    assert.match(t, /Its first line is:\nRUN: live, 2 plants\n/);
    assert.equal(t.split("REQUIRED ON EVERY PLANT").length, 2, "the rule opens the message once");
    assert.equal(t.split("BEFORE YOU LEAVE THIS PLANT").length, 3, "and closes each plant");
    assert.match(t, /VALIDATION CHECK: \(plants whose validation panel shows no errors, not counting coal and bioenergy units\) of 2 plants read no errors/);
  });
});

test("a run on the suggestions tab leaves out new units and new plants, watch cards, held changes and plants the filters hide", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var A = P.app.api;
    A.FS.status = []; A.FS.decision = ""; A.S.hideDone = false; A.refilter(true);
    var run = P.app.chromeRun(0, false);
    assert.deepEqual(stub.plain(run.picked.map(function (x) { return x.p.name; })), ["Bobcat Energy Center", "Quiet station"]);
    assert.equal(run.creates, 0, "the suggestions tab lists no card of new units or plants");
    // a company GEM does not have holds nothing back: the side panel creates it (Baird 2026-12-28)
    var own = A.cards()[find(A, "L100001062090")].lines.filter(function (l) { return l.record_id === "L100001062090:plant:owner-s"; })[0];
    var was = [own.proposed_values["Owner(s)"], own.reverified];
    own.proposed_values["Owner(s)"] = "Bobcat Holdings LLC [50%]; NAES Corporation [30%]; Microsoft [15%]; City of Bobcat [5%]";
    own.reverified = false;
    own.owner_check = {"Bobcat Holdings LLC": {act: "create", name: "Bobcat Holdings", type: "LLC", etype: "legal entity", related: [{id: "E3", gem: "Bobcat Mining Ltd"}]},
                       "NAES Corporation": {act: "use", id: "E1", gem: "NAES Corp"},
                       "Microsoft": {act: "ask", name: "Microsoft", type: "", etype: "legal entity", why: "GEM has more than one entity with this name", near: [{id: "E4", gem: "Microsoft Corp"}, {id: "E5", gem: "Microsoft Corporation"}]}};
    run = P.app.chromeRun(0, false);
    assert.ok(run.picked[0].lines.indexOf(own) >= 0, "the ownership change goes");
    var t = P.app.chromeRunText(run.picked, false);
    assert.equal(t.split("OWNERS AND OPERATORS: USE THE ONE GEM HAS, OR CREATE IT").length, 2, "the steps are given once");
    assert.match(t, /\nAPPROVED: NEW OWNERS AND OPERATORS TO CREATE\nI approve creating these 2 companies as new entities in the GEM project database at https:\/\/gem-project-db\.herokuapp\.com, [^\n]*:\n- Bobcat Holdings \(Legal Entity Type: LLC\)\n- City of Bobcat\nPasting this message is my approval\./, "each new company is approved by name, a possible duplicate and a company GEM has are not");
    assert.match(t, /- Bobcat Holdings LLC: not in GEM\. [^\n]*create it: Name "Bobcat Holdings", Legal Entity Type LLC\. These have a similar name[^\n]*Bobcat Mining Ltd \(E3\)/);
    assert.match(t, /- NAES Corporation: in GEM already\. Use the entity shown as NAES Corp \(E1\)\. Do not create one\./);
    assert.match(t, /- Microsoft: possible duplicate\. [^\n]*Microsoft Corp \(E4\), Microsoft Corporation \(E5\)\. Ask me which it is before you use or create anything\./);
    assert.match(t, /- City of Bobcat: not looked up yet\./);
    var d = openRun(P);
    assert.match(d, /2 companies in this batch are not in GEM\u2019s entity list\.[^<]*<b>Bobcat Holdings<\/b> \(LLC\), <b>City of Bobcat<\/b>/);
    assert.match(d, /asks you about 1 possible duplicate: <b>Microsoft<\/b> against Microsoft Corp \(E4\)/);
    P.$("dialog").close && P.$("dialog").close();
    own.proposed_values["Owner(s)"] = was[0]; own.reverified = was[1]; delete own.owner_check;
    run = P.app.chromeRun(0, false);
    assert.equal(run.picked.length, 2);
    var ids = stub.plain(run.picked[0].lines.map(function (l) { return l.record_id; })).sort();
    assert.equal(ids.indexOf("L100001062090:G2:start-year"), -1, "a held change never goes");
    assert.ok(ids.indexOf("L100001062090:G2:capacity") >= 0, "an undecided change goes");
    assert.ok(ids.indexOf("L100001062090:plant:owner-s") >= 0, "an accepted minor change goes");
    assert.equal(run.fresh, 2, "Bobcat's capacity and Quiet station's status have no call yet");
    A.FS.q = "quiet"; A.refilter(true);
    assert.deepEqual(stub.plain(P.app.chromeRun(0, false).picked.map(function (x) { return x.p.name; })), ["Quiet station"], "the search leaves Bobcat out");
  });
});

test("on the new tab a run takes the cards of new units and new plants: a new plant's project is created by the side panel, and so is an owner GEM does not have", function () {
  var P = page(dataset());
  return P.booted.then(function () {
    var A = P.app.api, copied = [];
    A.copyText = function (t) { copied.push(t); };
    A.FS.status = []; A.FS.decision = ""; A.S.hideDone = false; A.refilter(true);
    A.selectPipe(find(A, "new:severn-barge-station"));        // opening it switches to the new tab, on its rows sub-tab
    assert.equal(P.$("qhead").hidden, false, "the copy batch button shows over the new rows");
    var run = P.app.chromeRun(5, false);
    assert.deepEqual(stub.plain(run.picked.map(function (x) { return [x.p.pid, x.lines.length]; })), [["L100001062090#add", 1], ["new:severn-barge-station", 1]]);
    assert.equal(run.creates, 1);
    var h = openRun(P);
    assert.match(h, /Copies the new plants and new units of the next cards in the list on the left/);
    assert.deepEqual(h.match(/data-runsize="\d+"/g), ['data-runsize="5"', 'data-runsize="10"'], "the new tab offers 5 or 10 only");
    assert.match(h, /1 plant in this batch is not in GEM yet\. The side panel creates a new project for each one/);
    assert.match(h, /<b>New unit GT1<\/b><div class="runval">Unit name: GT1<\/div><div class="runval">Capacity \(MW\): 21\.3<\/div><details><summary>1 link to add/);
    assert.match(h, /<b>New plant: a new project is created with this name<\/b><div class="runval">Owner\(s\): Acme Power LLC \[100%\]<\/div>[\s\S]*<b>New unit 1<\/b><div class="runval">Capacity \(MW\): 300<\/div>/);
    dialogClick(P, "data-runact", "copy");
    var t = copied[0];
    assert.match(t, /PLANT 1 OF 2 =+\n[\s\S]*\nOpen: https:\/\/gem-project-db\.herokuapp\.com\/projects\/edit\/100001062090\n[\s\S]*NEW UNITS \(1\)[\s\S]*PLANT 2 OF 2 =+\n[\s\S]*Create its project first[\s\S]*5\. Click "New Project" at the top right\.[\s\S]*NEW PLANT \(1\)/);
    assert.equal(t.split("Create its project first").length, 2, "only the plant GEM does not track gets a project");
    assert.match(t, /PLANTS IN THIS RUN: 2\n\nAPPROVED: NEW PROJECTS TO CREATE\nI approve creating this new project in the GEM project database at https:\/\/gem-project-db\.herokuapp\.com:\n- Severn barge station\n[\s\S]*?\n\nPOSSIBLE DUPLICATES: SKIP, THEN LOOK INTO THEM\n[\s\S]*?\n\nHOW TO WORK THROUGH THE RUN\n/, "the approval names each project once, before the plants");
    // copied once, so the next run has nothing; a practice run opens the test database's front page
    assert.equal(P.app.chromeRun(5, false).picked.length, 0);
    assert.match(P.app.chromeRunText(P.app.chromeRun(5, true).picked, true), /1\. Open https:\/\/testdata2-gem-project-db-9960d182aa9b\.herokuapp\.com\/\n/);
    // a new plant whose owner the database does not have goes too, with the steps to create it
    assert.match(t, /OWNERS AND OPERATORS ON THIS PLANT[^\n]*\n- Acme Power LLC: not looked up yet\./);
  });
});

test("a run is what the left list shows: the decision filter and hide done pick its plants and changes, and a minor change held by default stays out", function () {
  var d = many(3);
  d.plants[1].lines[0].decision = null; d.plants[1].lines[0].reviewed = false;                     // Plant 2: nothing decided
  d.plants[2].lines.push(line("L1003", "L1003:capacity", {column: "Capacity (MW)", columns: ["Capacity (MW)"], ref_col: "Capacity Data Source", gem_unit_id: "U3", unit_name: "1"}));   // Plant 3: one accepted, one open
  d.plants[2].lines.push(line("L1003", "L1003:fuel", {column: "Fuel", columns: ["Fuel"], ref_col: "Fuel Data Source", gem_unit_id: "U3", unit_name: "1", severity: "minor"}));
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    function names(run) { return stub.plain(run.picked.map(function (x) { return x.p.name + ": " + x.lines.map(function (l) { return l.column; }).join(", "); })); }
    A.FS.status = []; A.FS.decision = "undecided"; A.S.hideDone = true; A.refilter(true);
    assert.deepEqual(names(P.app.chromeRun(0, false)), ["Plant 2: Status", "Plant 3: Capacity (MW)"], "Plant 1 is done, so the list and the run leave it out; Plant 3's accepted status is hidden too");
    var h = openRun(P);
    assert.match(h, /2 plants, 2 changes[^<]*<\/b> 2 of them are not accepted yet\. /);
    assert.match(h, />accept and copy 2 plants</);
    assert.match(h, /not accepted yet<\/span>/);
    A.FS.decision = "accept"; A.S.hideDone = false; A.refilter(true);
    assert.deepEqual(names(P.app.chromeRun(0, false)), ["Plant 1: Status", "Plant 3: Status"]);
    A.FS.decision = ""; A.refilter(true);
    assert.deepEqual(names(P.app.chromeRun(0, false)), ["Plant 1: Status", "Plant 2: Status", "Plant 3: Status, Capacity (MW)"]);
  });
});

test("copying a live run saves an accept for each change with no call yet; a practice run saves none; a failed save says not to paste", function () {
  var d = many(2);
  d.plants[1].lines[0].decision = null; d.plants[1].lines[0].reviewed = false;
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api, copied = [], sent = [], fail = true;
    A.copyText = function (t) { copied.push(t); };
    A.Store.decide = function (recs) {
      if (fail) return Promise.reject(new Error("offline"));
      sent.push(stub.plain(recs));
      return Promise.resolve(recs.map(function (r) { return {key: r.key, decision: r.decision, reviewer: "BL", ts: "2026-12-23T09:00:00-05:00"}; }));
    };
    A.FS.status = []; A.FS.decision = ""; A.S.hideDone = false; A.refilter(true);
    openRun(P);
    P.$("dialog")._listeners.change.forEach(function (fn) { fn({target: {id: "run-practice", checked: true}}); });
    dialogClick(P, "data-runact", "copy");
    assert.equal(copied.length, 1);
    assert.equal(A.cards()[1].lines[0].decision, null, "practice leaves the change undecided");
    openRun(P);
    P.$("dialog")._listeners.change.forEach(function (fn) { fn({target: {id: "run-practice", checked: false}}); });
    dialogClick(P, "data-runact", "copy");
    return new Promise(function (r) { setTimeout(r, 0); }).then(function () {
      assert.equal(P.$("dialog").open, true, "the dialog stays open when the accepts are not saved");
      assert.match(P.$("run-err").textContent, /not saved \(offline\), so do not paste/);
      assert.equal(P.app.chromeRun(0, false).picked.length, 2, "nothing is remembered as copied");
      fail = false;
      dialogClick(P, "data-runact", "copy");
      return new Promise(function (r) { setTimeout(r, 0); });
    }).then(function () {
      assert.deepEqual(sent, [[{key: "a::L1002:status", decision: "accept", via: "chrome-run"}]]);
      assert.equal(P.$("dialog").open, false);
      assert.equal(A.cards()[1].lines[0].decision, "accept");
      assert.equal(P.app.chromeRun(0, false).picked.length, 0, "both plants are remembered as copied");
    });
  });
});

test("a practice run opens the test database and is not remembered; a change edited after it was copied goes out again", function () {
  var P = page(many(1));
  return P.booted.then(function () {
    var A = P.app.api, copied = [];
    A.copyText = function (t) { copied.push(t); };
    A.FS.status = []; A.FS.decision = ""; A.S.hideDone = false; A.refilter(true);
    openRun(P);
    P.$("dialog")._listeners.change.forEach(function (fn) { fn({target: {id: "run-practice", checked: true}}); });
    dialogClick(P, "data-runact", "copy");
    assert.match(copied[0], /DATABASE: practice, https:\/\/testdata2-/);
    assert.match(copied[0], /RUN: practice, 1 plant\n/);
    assert.doesNotMatch(copied[0], /https:\/\/gem-project-db\.herokuapp\.com/);
    assert.equal(P.app.chromeRun(5, false).picked.length, 1);
    openRun(P);
    P.$("dialog")._listeners.change.forEach(function (fn) { fn({target: {id: "run-practice", checked: false}}); });
    dialogClick(P, "data-runact", "copy");
    assert.equal(P.app.chromeRun(5, false).picked.length, 0);
    A.cards()[0].lines[0].proposed_values = {Status: "construction"};
    assert.equal(P.app.chromeRun(5, false).picked.length, 1);
  });
});

test("a dated step's links are in the message under the step's own name, and a new status row lists its links even when the unit's Data Source cell holds them", function () {
  var d = many(1), l = d.plants[0].lines[0];
  l.current_ref = [SEC, DNR];
  d.plants[0].lines.push(line("L1001", "L1001:step", {column: "", columns: ["Milestone: announced"], ref_col: "", gem_unit_id: "U1", unit_name: "1", current: {"Milestone: announced": ""}, current_ref: null,
    proposed_values: {"Milestone: announced": "March 2024"}, proposed_refs: [DNR], milestone_refs: {"Milestone: announced Data Source": [DNR]}, decision: "accept", reviewed: true, action: "Put the link in the entry's source."}));
  var P = page(d);
  return P.booted.then(function () {
    P.app.api.FS.status = []; P.app.api.FS.decision = ""; P.app.api.S.hideDone = false; P.app.api.refilter(true);
    var t = P.app.chromeRunText(P.app.chromeRun(5, false).picked, false);
    // the step is a row of the timeline card, not a box: the message says which row, what to do when it is there undated, and where its links go
    assert.match(t, /the row whose status is announced\.\n   If that row is there with no "Event year": click edit on it and set the date to March 2024 /);
    assert.match(t, /If there is no announced row: add one with that date\./);
    assert.match(t, /give this date under "Milestone: announced" and the row's links under "Milestone: announced Data Source"/);
    assert.ok(t.indexOf('   Add to the "Status Datasource" box of that announced row (click edit on the row to see it):\n     ' + DNR + "\n") > 0);
    assert.ok(t.indexOf("   Set to: pre-construction\n   Add to the Status Data Source box:\n     " + SEC + "\n     " + DNR + "\n") > 0);
    assert.doesNotMatch(t, /already in the box/);
  });
});

test("an edit two batches share is remembered for each, so it is not offered again", function () {
  var d = many(1), other = line("L1001", "L1001:status", {key: "b::L1001:status", dir: "b", gem_unit_id: "U1", unit_name: "1", decision: "accept", reviewed: true, tier: "medium", proposed_refs: [DNR]});
  d.plants[0].lines.push(other);
  var P = page(d);
  return P.booted.then(function () {
    P.app.api.copyText = function () {}; P.app.api.FS.status = []; P.app.api.FS.decision = ""; P.app.api.S.hideDone = false; P.app.api.refilter(true);
    openRun(P); dialogClick(P, "data-runact", "copy");
    assert.equal(P.app.chromeRun(5, false).picked.length, 0);
  });
});

test("a plant-wide line of several columns shows each sibling's own value, not [object Object]", function () {
  var d = many(1);
  d.plants[0].lines = [line("L1001", "L1001:loc", {kind: "plant", column: "Latitude", columns: ["Latitude", "Longitude"], ref_col: "", gem_unit_id: "U1", current: {Latitude: "41.1", Longitude: "-91.5"}, proposed_values: {Latitude: "41.2", Longitude: "-91.6"},
    proposed_refs: [], sibling_unit_ids: ["U9"], sibling_current: {U9: {Latitude: "40.0", Longitude: "-91.5"}}, decision: "accept", reviewed: true})];
  var P = page(d);
  return P.booted.then(function () {
    P.app.api.FS.status = []; P.app.api.FS.decision = ""; P.app.api.S.hideDone = false; P.app.api.refilter(true);
    var t = P.app.chromeRunText(P.app.chromeRun(5, false).picked, false);
    assert.match(t, /Now: 41\.1 on U1; 40\.0 on U9\n/); assert.match(t, /Now: -91\.5\n/);
  });
});

// ---- counts agree with what is listed (Baird 2026-12-23) ----
function nplants(P) { return +(P.$("scope").innerHTML.match(/>(\d+) plants?,<\/span>/) || [])[1]; }
function tabN(P, name) { return +(P.$("qtabs").innerHTML.match(new RegExp(name + ' <span class="n">(\\d+)')) || [])[1]; }
function rows(P) { return (P.$("pipes").innerHTML.match(/<li data-i=/g) || []).length; }

test("hide done: the header, the state menu and the tab all leave out a finished plant; a decision filter for decided changes makes the switch wait", function () {
  var d = many(3);
  d.plants[1].lines[0].decision = null; d.plants[1].lines[0].reviewed = false;       // Plants 1 and 3 are done, Plant 2 is open
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    A.FS.status = []; A.FS.decision = ""; A.S.hideDone = true; A.changed();
    assert.equal(rows(P), 1); assert.equal(tabN(P, "suggestions"), 1); assert.equal(nplants(P), 1);
    assert.match(P.$("f-state").innerHTML, /Iowa \(1\)/);
    A.FS.decision = "accept"; A.changed();
    assert.equal(A.hideDoneOn(), false, "accept asks for decided changes, so hide done waits");
    assert.equal(rows(P), 2); assert.equal(tabN(P, "suggestions"), 2); assert.equal(nplants(P), 2);
    assert.match(P.$("card").innerHTML, /id="line-\d+"/, "the open card shows its accepted change");
    assert.equal(A.S.hideDone, true, "the saved switch is untouched");
    A.S.hideDone = false; A.FS.decision = ""; A.changed();
    assert.equal(rows(P), 3); assert.equal(nplants(P), 3);
  });
});

test("a plant whose changes are all decided is done even with a question open: hide done drops it, and with the switch off its row names the open item", function () {
  var d = many(1);
  d.plants[0].items = [{key: "a::L1001:qa-1", record_id: "L1001:qa-1", pid: "L1001", dir: "a", kind: "concern", gem_unit_id: "", unit_name: "", concern_type: "existence", question: "Is it built?", call: null, reviewed: false}];
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    A.FS.status = []; A.FS.decision = ""; A.S.hideDone = true; A.changed();
    assert.equal(rows(P), 0, "the open question does not keep the plant listed");
    assert.equal(nplants(P), 0); assert.equal(tabN(P, "suggestions"), 0);
    A.S.hideDone = false; A.changed();
    assert.equal(rows(P), 1);
    assert.match(P.$("pipes").innerHTML, /1 &middot; done &middot; 1 item open/);
  });
});

test("a card opens on the minor tab when the filter shows only its minor changes, and decided by counts follow the filters", function () {
  var d = many(2);
  d.plants[0].lines.push(line("L1001", "L1001:fuel", {column: "Fuel", columns: ["Fuel"], ref_col: "Fuel Data Source", gem_unit_id: "U1", unit_name: "1", severity: "minor"}));
  d.plants.forEach(function (p) { p.lines[0].decided_by = "BL"; });
  d.plants[1].state = "Texas";
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    A.FS.status = []; A.FS.decision = "hold"; A.S.hideDone = false; A.changed();
    assert.equal(A.S.tab, "minor", "the held minor change is what the filter lists");
    A.FS.decision = "accept"; A.changed();
    assert.equal(A.S.tab, "major");
    A.FS.decision = "undecided"; A.changed();
    assert.match(P.$("f-by").innerHTML, />BL \(2\)</);
    A.FS.state = ["Texas"]; A.changed();
    assert.match(P.$("f-by").innerHTML, />BL \(1\)</);
  });
});

test("a card of items only is done once each item has its call, so hide done drops it", function () {
  var d = many(1);
  d.plants.push({pid: "L1001#watch", plant_pid: "L1001", card_kind: "watch", name: "Plant 1", dir: "a", country: "United States", state: "Iowa", units: [], lines: [],
    items: [{key: "a::L1001:watch-1", record_id: "L1001:watch-1", pid: "L1001#watch", dir: "a", kind: "monitor", gem_unit_id: "", unit_name: "", watch_case: "other scope", call: "hold", reviewed: true}]});
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api, w = A.cards()[1];
    assert.equal(A.cardDone(w), true);
    w.items[0].call = null; w.items[0].reviewed = false;
    assert.equal(A.cardDone(w), false);
  });
});

test("undo most recent copy forgets the run and takes back the accepts that copy saved, leaving a change given another call since", function () {
  var d = many(3);
  d.plants.forEach(function (p) { p.lines[0].decision = null; p.lines[0].reviewed = false; });
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api, sent = [], wait = function () { return new Promise(function (r) { setTimeout(r, 0); }); };
    A.copyText = function () {};
    A.Store.decide = function (recs) {
      sent.push(stub.plain(recs));
      return Promise.resolve(recs.map(function (r) { return r.undo ? {key: r.key, undecided: true, reviewer: "BL", ts: new Date().toISOString()} : {key: r.key, decision: r.decision, reviewer: "BL", ts: new Date().toISOString()}; }));
    };
    A.FS.status = []; A.FS.decision = "undecided"; A.S.hideDone = true; A.refilter(true);
    assert.match(openRun(P), />accept and copy 3 plants</);
    dialogClick(P, "data-runact", "copy");
    return wait().then(function () {
      assert.equal(A.cards()[0].lines[0].decision, "accept");
      assert.equal(P.app.chromeRun(0, false).picked.length, 0);
      A.cards()[2].lines[0].decision = "reject";                         // a call made since the copy is left alone
      assert.match(openRun(P), />undo most recent copy</);
      dialogClick(P, "data-runact", "back");
      return wait();
    }).then(function () {
      assert.deepEqual(sent[1], [{key: "a::L1001:status", undo: true}, {key: "a::L1002:status", undo: true}]);
      assert.equal(A.cards()[0].lines[0].reviewed, false);
      assert.equal(A.cards()[2].lines[0].decision, "reject");
      assert.deepEqual(stub.plain(P.app.chromeRun(0, false).picked.map(function (x) { return x.p.name; })), ["Plant 1", "Plant 2"]);
    });
  });
});

test("the header says how many decisions are made, by the rule the decision menu uses, and counts minor changes apart", function () {
  var d = many(2);
  d.plants[1].lines[0].decision = null; d.plants[1].lines[0].reviewed = false;
  d.plants[1].lines.push(line("L1002", "L1002:fuel", {column: "Fuel", columns: ["Fuel"], ref_col: "Fuel Data Source", gem_unit_id: "U2", unit_name: "1", severity: "minor", decision: null, reviewed: false}));
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api;
    function shown() { return P.$("scope").innerHTML.replace(/<[^>]*>/g, " ").replace(/\s+/g, " "); }
    A.FS.status = []; A.FS.decision = ""; A.S.hideDone = false; A.changed();
    assert.match(shown(), /2 plants, 1 of 2 decisions made, 1 minor change left/);
    A.S.hideDone = true; A.changed();
    assert.match(shown(), /1 plant, 1 of 2 decisions made/, "hide done and the decision filter change what is listed, not how far the review is");
    A.FS.decision = "undecided"; A.changed();
    assert.match(shown(), /1 of 2 decisions made/);
    assert.equal(A.facetCounts("decision", ["undecided"]).undecided, 1);
    A.FS.decision = ""; A.FS.q = "Plant 1"; A.changed();
    assert.match(shown(), /1 of 1 decision made/);
    assert.doesNotMatch(shown(), /minor/);
  });
});

test("a dated step's card is headed with the step and its date", function () {
  var d = many(1);
  d.plants[0].lines = [line("L1001", "L1001:milestone-pre-construction", {column: "", columns: ["Milestone: pre-construction"], proposed_values: {"Milestone: pre-construction": "January 2024"},
    current: {"Milestone: pre-construction": ""}, gem_unit_id: "U1", unit_name: "1", decision: null, reviewed: false})];
  var P = page(d);
  return P.booted.then(function () {
    P.app.api.FS.status = []; P.app.api.FS.decision = ""; P.app.api.S.pipe = 0; P.app.api.changed();
    assert.match(P.$("card").innerHTML, /<span class="col">Status timeline: pre-construction, January 2024<\/span>/);
  });
});

test("a change copied before but with no call now goes out again and is labeled; one still accepted stays out", function () {
  var P = page(many(3));
  return P.booted.then(function () {
    var A = P.app.api, wait = function () { return new Promise(function (r) { setTimeout(r, 0); }); };
    A.copyText = function () {};
    A.FS.status = []; A.FS.decision = ""; A.S.hideDone = false; A.refilter(true);
    openRun(P);
    dialogClick(P, "data-runact", "copy");
    return wait().then(function () {
      assert.equal(P.app.chromeRun(0, false).picked.length, 0);
      [0, 2].forEach(function (i) { var l = A.cards()[i].lines[0]; l.decision = null; l.reviewed = false; });      // their accepts were lost
      A.refilter(true);
      var run = P.app.chromeRun(0, false);
      assert.deepEqual(stub.plain(run.picked.map(function (x) { return x.p.name; })), ["Plant 1", "Plant 3"]);
      assert.equal(run.again, 2);
      assert.equal(run.sent, 1);
      var h = openRun(P);
      assert.match(h, /2 of them were copied before but have no saved call/);
      assert.match(h, /not accepted yet, copied before/);
      assert.match(h, /1 change left out because it was copied before/);
    });
  });
});

test("a run counts as copied only once the shared log has its accepts; a second press tries the shared log again", function () {
  var d = many(1);
  d.plants[0].lines[0].decision = null; d.plants[0].lines[0].reviewed = false;
  var P = page(d);
  return P.booted.then(function () {
    var A = P.app.api, calls = 0, up = false, state = "synced", wait = function () { return new Promise(function (r) { setTimeout(r, 0); }); };
    A.copyText = function () {};
    A.Store.decide = function (recs) { calls++; return Promise.resolve(recs.map(function (r) { return {key: r.key, decision: r.decision, reviewer: "BL", ts: "2026-12-25T09:00:00-05:00"}; })); };
    A.Store.status = function () { return {state: state, message: ""}; };
    A.Store.settled = function () { state = up ? "synced" : "error"; return up ? Promise.resolve() : Promise.reject(new Error("offline")); };
    A.FS.status = []; A.FS.decision = ""; A.S.hideDone = false; A.refilter(true);
    openRun(P);
    dialogClick(P, "data-runact", "copy");
    return wait().then(function () {
      assert.match(P.$("run-err").textContent, /not saved \(offline\)/);
      assert.equal(P.app.chromeRun(0, false).picked.length, 1, "not remembered as copied");
      up = true;
      dialogClick(P, "data-runact", "copy");
      return wait();
    }).then(function () {
      assert.equal(calls, 1);
      assert.equal(P.$("dialog").open, false);
      assert.equal(P.app.chromeRun(0, false).picked.length, 0);
    });
  });
});
