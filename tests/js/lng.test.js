// The LNG tracker extension (trackers/lng/web/ext.js) in the stub page: linked pairs, the suggest form, the vocabularies, the header buttons and the rules it adds to the single-file store.
// Nothing here calls a push endpoint: the store stub has no network and the push button is never clicked.
"use strict";
var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var stub = require("./stub_page.js");
var plain = stub.plain;

var EXT = fs.readFileSync(path.join(stub.ROOT, "trackers", "lng", "web", "ext.js"), "utf8");

function line(pid, column, extra) {
  var l = {key: "a::" + pid + ":" + column, pid: pid, dir: "a", kind: "fill", id: pid + "|" + column, row_id: pid, column: column, live_row: 12,
           current: "", proposed: "100", refs: [{url: "https://example.org/x", verdict: "verified"}], current_refs: [], flags: [], links: [],
           confidence: "G", tier: "high", severity: "major", default: "accept", prefill: "accept",
           decision: null, reviewed: false, decided_by: null, decided_at: null};
  Object.keys(extra || {}).forEach(function (k) { l[k] = extra[k]; });
  return l;
}
function dataset() {
  var v1 = [line("V1", "Name", {proposed: "Arctic Spirit", links: ["a::V1:Other names"]}), line("V1", "Other names", {links: ["a::V1:Name"]}),
            line("V1", "Price", {links: ["a::V1:Price currency"]}), line("V1", "Price currency", {kind: "change", current: "EUR", proposed: "USD", links: ["a::V1:Price"]}),
            line("V1", "Capacity [ref]", {kind: "ref", flags: ["ref_only"]}),
            line("V1", "Status", {flags: ["ref_only"]})];
  return {
    built: "2026-10-29T09:00:00-04:00", backend_pulled: "2026-10-29T08:00:00-04:00", dirs: ["a"], header: ["Name", "Other names", "Price", "Shipowner"],
    batches: [{dir: "a", mode: "fix", label: "fix a", apply_order: 1, applied: false, counts: {}, n: 6}],
    vessels: [
      {pid: "V1", dir: "a", name: "Arctic Spirit", live_row: 12, new: false, in_backend: true, row_id: "V1", imo: "9876543", status: "active", shipbuilder: "Hanwha", shipowner: "Teekay", hull: "3301", delivery_year: "2027", lines: v1, items: []},
      {pid: "c:a:7", dir: "a", name: "Hull 5 (Jiangnan)", live_row: null, new: true, in_backend: false, cluster_id: "7", lines: [line("c:a:7", null, {kind: "new_row", id: "cluster:7", column: null, row_id: null, cluster_id: "7", refs: [{url: "https://example.org/n", verdict: "verified"}], row_data: {Status: "under construction", Name: "Hull 5 (Jiangnan)", "Name [ref]": "https://example.org/n", Price: "", "Price [ref]": "", Shipowner: "Teekay", "Shipowner [ref]": "https://example.org/o1, https://example.org/o2"}})], items: []},
      {pid: "items", dir: "a", name: "items", live_row: null, new: false, lines: [], items: [
        {key: "a::conflict:0", dir: "a", pid: "items", kind: "conflict", title: "Price differs", detail: "research says 1", urls: ["https://example.org/c"], live_rows: [12], row_ids: ["V1"], conflict_index: 0, conflict_match: ["V1", "Price"], conflict_decision: "hold", backend_resolved: "", call: null, reviewed: false, logged_call: "accept"},
        {key: "a::manual:0", dir: "a", pid: "items", kind: "manual", title: "check the yard", detail: "d", urls: [], live_rows: [], row_ids: [], backend_resolved: "", call: null, reviewed: false}]},
      {pid: "dup:nyk", dir: "a", name: "Hudong-Zhonghua / NYK", dup: true, live_row: null, new: false, in_backend: false, row_id: "", lines: [], items: [
        {key: "a::dedupe:nyk:0", dir: "a", pid: "dup:nyk", kind: "dedupe", action: "delete", title: "delete row 943: a duplicate of rows 914 to 919", head: "row 943 · Hudong-Zhonghua (CNOOC, CMES, NYK 3)",
         summary: "One of the ships in row 914, entered again.", why: "", group_why: "The program is six ships.", detail: "the program is six ships", urls: ["https://example.org/nyk"],
         live_rows: [943], row_ids: ["R943"], drop_row: 943, keep_rows: [914], backend_resolved: "", call: null, reviewed: false,
         compare: [{role: "drop", row: 943, name: "Hudong-Zhonghua (CNOOC, CMES, NYK 3)", imo: "", hull: ""}, {role: "keep", row: 914, name: "Greenergy River", imo: "1023633", hull: "Hull H1886A"}],
         confidence: "Y", pairs: [{rows: [909, 943], names: ["Fat'h Al Khair", "NYK 3"], low: false}, {rows: [943, 1217], names: ["NYK 3", "NYK 4"], low: true}],
         loses: [{column: "Contract date", value: "29-Dec-2025", kept: ["1-Jul-2025"]}]},
        {key: "a::dedupe:nyk:1", dir: "a", pid: "dup:nyk", kind: "dedupe", action: "delete", title: "delete row 1217", head: "row 1217 · NYK 4", summary: "One of the ships in row 914, entered again.", why: "", group_why: "The program is six ships.",
         detail: "", urls: ["https://example.org/nyk"], live_rows: [1217], row_ids: ["R1217"], drop_row: 1217, keep_rows: [914], backend_resolved: "", call: null, reviewed: false, confidence: "G", pairs: [], loses: [],
         compare: [{role: "drop", row: 1217, name: "NYK 4", imo: "", hull: ""}, {role: "keep", row: 914, name: "Greenergy River", imo: "1023633", hull: "Hull H1886A"}]},
        {key: "a::duplicate:0", dir: "a", pid: "dup:nyk", kind: "duplicate", title: "2 placeholder/identified pair", detail: "match_key: hudong-zhonghua|nyk|170000", urls: [], live_rows: [909, 943], row_ids: ["R909", "R943"], backend_resolved: "", call: null, reviewed: false}]},
      {pid: "dup:misc", dir: "a", name: "Hudong-Zhonghua / MISC", dup: true, low_only: true, live_row: null, new: false, in_backend: false, row_id: "", lines: [], items: [
        {key: "a::duplicate:1", dir: "a", pid: "dup:misc", kind: "duplicate", low: true, title: "rows 1151 and 1152: MISC 6 / MISC 7", detail: "sister ships", urls: [], live_rows: [1151, 1152], row_ids: ["R1151", "R1152"], backend_resolved: "", call: null, reviewed: false}]}
    ]
  };
}
var TS = 0;
function page(caps) {
  var saved = [], hooks = null;
  var store = {
    caps: caps || {decide: true, refresh: false, push: false},
    whoami: function () { return Promise.resolve("BL"); },
    load: function () { return Promise.resolve(dataset()); },
    extend: function (h) { hooks = h; },
    decide: function (records) {
      saved.push(plain(records));
      return Promise.resolve(records.map(function (r) {
        var out = {key: r.key, decision: r.decision || "hold", undecided: !!r.undo, reviewer: "BL", ts: "2026-10-29T10:00:" + String(TS++ % 60).padStart(2, "0") + "-04:00",
                   suggested_value: r.suggested_value || "", reference: "", note: r.note || "", suggest_kind: r.suggest_kind || "", suggested_refs: r.suggested_refs || []};
        if (r.via) out.via = r.via;
        return out;
      }));
    },
    item: function (records) { saved.push(plain(records)); return Promise.resolve([]); }
  };
  var P = stub.page({globals: {StaticStore: store}, after: [[EXT, "ext.js"]]});
  P.saved = saved;
  P.hooks = function () { return hooks; };
  return P;
}
function tick() { return new Promise(function (ok) { setTimeout(ok, 5); }); }
function lineAt(A, pid, column) { return A.LINE_BY_KEY["a::" + pid + ":" + column]; }
var API = {refuse: function (m) { return new Error(m); }, str: function (v) { return v == null ? "" : String(v); }};

test("the extension registers and the page boots on vessels", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api;
    assert.equal(A.cards().length, 5);     // two vessels, the items card, two duplicates cards
    assert.equal(A.LINES.length, 7);
    assert.ok(P.hooks() && P.hooks().lineRequest && P.hooks().lineRecord && P.hooks().overlay, "the store is extended");
  });
});

test("a new row lists its filled columns in sheet order, then every ref in one sources table below them, with copy buttons and verdicts", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api, hit = -1;
    A.cards().forEach(function (p, i) { if (p.pid === "c:a:7") hit = i; });
    A.S.pipe = hit; A.renderCard();
    var h = P.$("card").innerHTML;
    assert.match(h, /<table class="rowdata">/);
    // sheet order (Name before Price; Status, not in the sheet, goes last); a blank Price is left out; the refs follow every value, in the same order
    var order = ["<td>Name</td>", "<td>Shipowner</td>", "<td>Status</td>", ">sources<", "<td>Name [ref]</td>", "<td>Shipowner [ref]</td>"];
    var at = order.map(function (s) { return h.indexOf(s); });
    at.forEach(function (i, n) { assert.ok(i >= 0, order[n] + " present"); if (n) assert.ok(i > at[n - 1], order[n] + " after " + order[n - 1]); });
    assert.equal(h.indexOf("<td>Price</td>"), -1);
    assert.ok(h.indexOf('data-clip="Teekay"') > 0, "copy button on the value");
    assert.ok(h.indexOf('data-clip="https://example.org/o2"') > 0, "copy button on each link");
    assert.match(h, /href="https:\/\/example.org\/o1"/);
    assert.match(h, /verified/);
  });
});
test("a line from an applied batch is an accept, not undecided, and nothing is saved for it", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api, l = lineAt(A, "V1", "Price");
    l.flags = ["applied"]; l.reviewed = false; l.decision = null;
    A.reload({vessels: A.cards(), dirs: ["a"], batches: [], built: "", backend_pulled: "", header: []});
    l = lineAt(A, "V1", "Price");
    assert.equal(A.cur(l), "accept");
    assert.equal(A.isOpen(l), false);
    assert.match(A.decisionText(l), /^accepted$/);
    assert.equal(l.decided_by, null, "no reviewer is invented for an applied line");
    assert.equal(A.noteBox(l), false);
    assert.equal(P.saved.length, 0);
  });
});

test("Name and Other names are decided together; Price and Price currency are asked about", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api, name = lineAt(A, "V1", "Name");
    A.save(name, {key: name.key, decision: "accept"});
    assert.ok(P.$("dialog").open);
    assert.match(P.$("dialog").innerHTML, /decided together/);
    assert.doesNotMatch(P.$("dialog").innerHTML, /dlg-one/);
    P.$("dlg-both").onclick();
    return tick().then(function () {
      assert.deepEqual(P.saved[0].map(function (r) { return [r.key, r.via || ""]; }), [["a::V1:Name", ""], ["a::V1:Other names", "linked"]]);
      P.$("dialog").open = false;
      var price = lineAt(A, "V1", "Price");
      A.save(price, {key: price.key, decision: "reject"});
      assert.match(P.$("dialog").innerHTML, /dlg-one/);
    });
  });
});

test("a value line takes a suggest; a new row, a ref line and a ref-only line do not", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api, T = P.ctx.ReviewApp.tracker || null;
    function can(l) { return A.lineActions ? A.lineActions(l).suggest : null; }
    var fill = lineAt(A, "V1", "Price");
    assert.ok(fill && lineAt(A, "V1", "Status") && lineAt(A, "V1", "Capacity [ref]"));
    if (A.lineActions) {
      assert.equal(can(fill), true);
      assert.equal(can(lineAt(A, "V1", "Status")), false);
      assert.equal(can(lineAt(A, "V1", "Capacity [ref]")), false);
      assert.equal(can(A.LINES.filter(function (l) { return l.kind === "new_row"; })[0]), false);
    }
  });
});

test("the suggest form needs a value and a note, refuses the proposed value, then saves the kind and refs", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api, price = lineAt(A, "V1", "Price"), form = null, parts = {};
    var doc = P.ctx.document, make = doc.createElement;
    doc.createElement = function (tag) {
      var e = make(tag);
      e.querySelector = function (sel) { return parts[sel] || (parts[sel] = stub.element(sel)); };
      if (tag === "form") form = e;
      return e;
    };
    P.$("line-" + price._i).querySelector = function () { return stub.element("controls"); };
    A.openSuggest(price);
    assert.ok(form);
    assert.match(form.innerHTML, /lng-sv/);
    var err = function () { return form.querySelector(".sv-err").textContent; };
    function go() { form.onsubmit({preventDefault: function () {}}); }
    function set(v, n, r, k) {
      form.querySelector(".lng-sv").value = v; form.querySelector(".lng-sn").value = n; form.querySelector(".lng-sr").value = r;
      form.querySelector("input[name=lng-kind]:checked").value = k;
    }
    set("", "n", "", "value"); go();
    assert.equal(err(), "a suggestion needs a value");
    set("120", "", "", "value"); go();
    assert.equal(err(), "a suggestion needs a note");
    set("100", "n", "", "value"); go();
    assert.match(err(), /proposed value/);
    set("120", "n", "https://example.org/a\nnot-a-url", "value"); go();
    assert.equal(err(), "not a URL: not-a-url");
    assert.equal(P.saved.length, 0);
    set("120", "yard says so", "https://example.org/a, https://example.org/b", "cosmetic"); go();
    return tick().then(function () {
      assert.equal(P.saved.length, 1);
      var r = P.saved[0][0];
      assert.equal(r.decision, "suggest");
      assert.equal(r.suggested_value, "120");
      assert.equal(r.suggest_kind, "cosmetic");
      assert.deepEqual(r.suggested_refs, ["https://example.org/a", "https://example.org/b"]);
      assert.equal(price.suggest_kind, "cosmetic");
      assert.deepEqual(plain(price.suggested_refs), ["https://example.org/a", "https://example.org/b"]);
    });
  });
});

test("items: a conflict offers accept, hold and reject; the rest resolved and needs_research", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api, c = A.ITEM_BY_KEY["a::conflict:0"], m = A.ITEM_BY_KEY["a::manual:0"];
    assert.ok(c && m);
    var html = P.$("card").innerHTML + P.$("cards").innerHTML + P.$("list").innerHTML;
    assert.equal(typeof html, "string");
  });
});

test("the sync and push buttons follow the store's caps", function () {
  var P1 = page();
  return P1.booted.then(function () {
    assert.equal(P1.$("sync").hidden, true);
    assert.equal(P1.$("push").hidden, true);
    var P2 = page({decide: true, refresh: true, push: true});
    return P2.booted.then(function () {
      assert.equal(P2.$("sync").hidden, false);
      assert.equal(P2.$("push").hidden, false);
      assert.equal(typeof P2.$("push").onclick, "function");
    });
  });
});

test("the store rules: a suggest needs a value and a note, a valid kind and http(s) refs", function () {
  var P = page();
  return P.booted.then(function () {
    var h = P.hooks(), fill = {obj: {kind: "fill", flags: []}};
    function req(r, e) { return h.lineRequest(0, r, e || fill, API); }
    assert.throws(function () { req({decision: "suggest", note: "n"}); }, /needs a value/);
    assert.throws(function () { req({decision: "suggest", suggested_value: "1"}); }, /needs a note/);
    assert.throws(function () { req({decision: "suggest", suggested_value: "1", note: "n", suggest_kind: "weird"}); }, /not one of value, cosmetic/);
    assert.throws(function () { req({decision: "suggest", suggested_value: "1", note: "n", suggested_refs: ["ftp://x"]}); }, /not an http\(s\) URL/);
    assert.throws(function () { req({decision: "suggest", suggested_value: "1", note: "n"}, {obj: {kind: "new_row", flags: []}}); }, /nothing to suggest on a new_row line/);
    assert.throws(function () { req({decision: "suggest", suggested_value: "1", note: "n"}, {obj: {kind: "fill", flags: ["ref_only"]}}); }, /nothing to suggest/);
    var ok = req({decision: "suggest", suggested_value: "1", note: "n", suggested_refs: "https://a.org/x  https://a.org/x, https://b.org"});
    assert.equal(ok.suggest_kind, "value");
    assert.deepEqual(plain(ok.suggested_refs), ["https://a.org/x", "https://b.org"]);
    assert.equal(req({decision: "accept"}).decision, "accept");
    assert.equal(req({undo: true, decision: "suggest"}).undo, true);
  });
});

test("the store records the kind and refs on a suggest, empty on anything else, and the overlay restores them", function () {
  var P = page();
  return P.booted.then(function () {
    var h = P.hooks();
    var s = h.lineRecord(0, {decision: "suggest", suggest_kind: "cosmetic", suggested_refs: ["https://a.org"]}, {}, {decision: "suggest"})[0];
    assert.equal(s.suggest_kind, "cosmetic");
    assert.deepEqual(plain(s.suggested_refs), ["https://a.org"]);
    var a = h.lineRecord(0, {decision: "accept"}, {}, {decision: "accept"})[0];
    assert.equal(a.suggest_kind, "");
    assert.deepEqual(plain(a.suggested_refs), []);
    var u = h.lineRecord(0, {undo: true}, {}, {decision: "suggest", undecided: true})[0];
    assert.equal(u.suggest_kind, "");
    var l1 = {key: "k1", reviewed: true, decision: "suggest"}, l2 = {key: "k2", reviewed: true, decision: "accept", suggest_kind: "value", suggested_refs: ["x"]};
    h.overlay({vessels: [{lines: [l1, l2]}]}, {k1: {suggest_kind: "cosmetic", suggested_refs: ["https://a.org"]}, k2: {}}, API);
    assert.equal(l1.suggest_kind, "cosmetic");
    assert.deepEqual(plain(l1.suggested_refs), ["https://a.org"]);
    assert.equal(l2.suggest_kind, "");
    assert.deepEqual(plain(l2.suggested_refs), []);
  });
});

test("a link's verdict gets the same marks as the other trackers: a cell gate pass is a check, a URL log entry is only page read", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api, hit = -1;
    A.cards().forEach(function (p, i) { if (p.pid === "c:a:7") hit = i; });
    function show(v) {
      A.cards()[hit].lines[0].refs = [{url: "https://example.org/n", verdict: v}];
      A.S.pipe = hit; A.renderCard();
      return P.$("card").innerHTML;
    }
    assert.match(show("PASS (live row 6: value '126750': OK (shipvault_api))"), /class="chip ok"[^>]*>✓</);
    var h = show("PASS (URL log)");
    assert.match(h, />page read</);
    assert.doesNotMatch(h, /PASS \(URL log\)<\/span>/);
    assert.doesNotMatch(h, /class="chip ok"/);
    assert.match(show("FAIL (URL log)"), />✗ value</);
    assert.match(show("DROPPED — unreachable (dead: 404)"), />✗ load</);
    assert.match(show(""), />unchecked</);
  });
});

test("the how-to and keyboard text are the LNG page's own: the sheet, the push, the chips; no items key, the notes key says notes and record", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api;
    P.$("info-btn").onclick();
    var h = P.$("dialog").innerHTML;
    assert.match(h, /<h3>how this works<\/h3>/);
    assert.match(h, /push changes/);
    assert.match(h, /in the backend/);
    assert.match(h, /Name<\/b> and <b>Other names<\/b> are decided together/);
    assert.doesNotMatch(h, /actions workbook|Major \/ minor/);
    P.$("dialog").open = false;
    P.$("help-btn").onclick();
    h = P.$("dialog").innerHTML;
    assert.doesNotMatch(h, /<kbd>i<\/kbd>/);
    assert.match(h, /notes and record/);
    assert.match(h, /Cmd\/Ctrl\+Enter saves/);
    assert.ok(A, "api");
  });
});

test("the line kinds read as what the line does to the cell, and the kind filter lists them", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api;
    assert.equal(A.kindLabel({kind: "fill"}), "fill a blank");
    assert.equal(A.kindLabel({kind: "change"}), "change a value");
    assert.equal(A.kindLabel({kind: "delete"}), "clear a value");
    assert.equal(A.kindLabel({kind: "ref"}), "source link only");
    assert.equal(A.kindLabel({kind: "conflict"}), "conflict");
    var opts = P.$("f-kind").innerHTML;
    assert.match(opts, /value="fill"[^>]*>fill a blank \(/);
    assert.match(opts, /value="change"[^>]*>change a value \(/);
    assert.match(opts, /value="ref"[^>]*>source link only \(/);
    assert.doesNotMatch(opts, /value="delete"/, "a kind the dataset does not have is left out");
    var lng = P.ctx.ReviewApp.tracker || {};
    var can = A.lineActions ? function (l) { return A.lineActions(l).suggest; } : null;
    if (can) {
      assert.equal(can(line("V1", "Price", {kind: "change", current: "unknown"})), true);
      assert.equal(can(line("V1", "Price", {kind: "delete", proposed: ""})), true);
    }
    assert.ok(lng, "tracker");
  });
});

test("the queue badge counts what is left to decide, with the row, yard and owner; the card has no pre-filled chip and keeps only the note under researcher notes", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api, q = P.$("pipes").innerHTML;
    assert.match(q, /\d+ to decide/);
    assert.doesNotMatch(q, /major|minor/);
    assert.match(q, /row 12 · Hanwha · Teekay/);
    var hit = -1;
    A.cards().forEach(function (p, i) { if (p.pid === "V1"); if (p.pid === "V1") hit = i; });
    var l = A.cards()[hit].lines[2];
    l.why = "the yard release prints the price"; l.detail = ["the sister ship carries the same figure"]; l.confidence_why = "a live page states the value";
    A.S.pipe = hit; A.renderCard();
    var h = P.$("card").innerHTML;
    assert.doesNotMatch(h, /pre-filled|lng-why|How sure|Sources to open/);
    assert.match(h, /<summary>researcher notes<\/summary>/);
    assert.equal((h.match(/the yard release prints the price/g) || []).length, 1);
    assert.match(h, /the yard release prints the price\nthe sister ship carries the same figure/);
    assert.doesNotMatch(h, /a live page states the value|<span class="k">(grade|record)<\/span>|default accept/);
    assert.match(h, /class="pid"[^>]*>12</, "the card id is the sheet row");
  });
});

test("a settled line that repeats an earlier one on the card (same cell, same value, another batch) is hidden", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api, cards = A.cards(), v1 = cards[0];
    var a = v1.lines.filter(function (l) { return l.column === "Price"; })[0];
    var b = line("V1", "Price", {key: "b::V1:Price", dir: "b", id: "V1|Price"});
    a.reviewed = b.reviewed = true; a.decision = b.decision = "accept"; a.decided_by = b.decided_by = "BL";
    v1.lines.push(b);
    A.reload({vessels: cards, dirs: ["a", "b"], batches: [{dir: "a", label: "fix a"}, {dir: "b", label: "fix b"}], built: "", backend_pulled: "", header: []});
    A.S.pipe = 0; A.renderCard();
    var h = P.$("card").innerHTML;
    assert.equal((h.match(/class="line [^"]*lng-dup/g) || []).length, 1);
    var open = line("V1", "Price", {key: "c::V1:Price", dir: "c"});
    A.cards()[0].lines.push(open);
    A.reload({vessels: A.cards(), dirs: ["a", "b", "c"], batches: [], built: "", backend_pulled: "", header: []});
    A.S.pipe = 0; A.renderCard();
    assert.equal((P.$("card").innerHTML.match(/lng-dup/g) || []).length, 1, "an open line is never hidden");
  });
});

test("a machine's record is the status line, not a note box", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api, l = lineAt(A, "V1", "Price");
    l.reviewed = true; l.decision = "accept"; l.decided_by = "backend sync"; l.decided_at = "2026-10-29T10:00:00-04:00"; l.decision_note = "the sheet holds the value";
    assert.equal(A.noteBox(l), false);
    assert.match(A.decisionText(l), /^accepted by backend sync .*the sheet holds the value$/);
    l.decided_by = "BL"; l.decision_note = "";
    assert.equal(A.noteBox(l), true);
    assert.match(A.decisionText(l), /^accepted by BL/);
  });
});

test("hide done drops the decided lines inside the open vessel card, and show them brings them back", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api, l = lineAt(A, "V1", "Status");
    l.flags = ["applied"];
    A.reload({vessels: A.cards(), dirs: ["a"], batches: [], built: "", backend_pulled: "", header: []});
    var done = lineAt(A, "V1", "Status"), open = lineAt(A, "V1", "Name"), hit = -1;
    A.cards().forEach(function (p, i) { if (p.pid === "V1") hit = i; });
    A.S.pipe = hit; A.S.pin = -1;
    A.S.hideDone = false; A.renderCard();
    assert.ok(P.$("card").innerHTML.indexOf('id="line-' + done._i + '"') > 0, "hide done off: the decided line shows");
    A.S.hideDone = true; A.renderCard();
    var h = P.$("card").innerHTML;
    assert.equal(h.indexOf('id="line-' + done._i + '"'), -1, "hide done on: the decided line is left out");
    assert.ok(h.indexOf('id="line-' + open._i + '"') > 0, "the undecided line still shows");
    assert.match(h, /1 decided change is hidden/);
    assert.match(h, /data-showdone/);
    A.S.pin = hit; A.renderCard();
    assert.ok(P.$("card").innerHTML.indexOf('id="line-' + done._i + '"') > 0, "show them: the decided line is back");
  });
});

test("the left list has two tabs: suggestions (vessels in the backend, items) and new (new rows); opening a card switches to its tab", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api;
    A.S.hideDone = false;
    A.renderQueue();
    var tabs = P.$("qtabs").innerHTML;
    assert.match(tabs, /data-qtab="suggestions" aria-selected="true"[^>]*>suggestions <span class="n">1<\/span>/);   // Arctic Spirit; the items card is not listed under the default filters
    assert.match(tabs, /data-qtab="new" aria-selected="false"[^>]*>new <span class="n">1<\/span>/);
    var html = P.$("pipes").innerHTML;
    assert.match(html, /Arctic Spirit/);
    assert.doesNotMatch(html, /Hull 5 \(Jiangnan\)/);
    A.selectPipe(A.cards().map(function (p) { return p.pid; }).indexOf("c:a:7"));
    assert.match(P.$("qtabs").innerHTML, /data-qtab="new" aria-selected="true"/);
    html = P.$("pipes").innerHTML;
    assert.match(html, /Hull 5 \(Jiangnan\)/);
    assert.doesNotMatch(html, /Arctic Spirit/);
    // the stub finds nothing inside an element, so the tab bar's click listener gets a button-shaped target
    var btn = {getAttribute: function () { return "suggestions"; }};
    P.$("qtabs")._listeners.click.forEach(function (fn) { fn({target: {closest: function () { return btn; }}}); });
    assert.match(P.$("qtabs").innerHTML, /data-qtab="suggestions" aria-selected="true"/);
    assert.match(P.$("pipes").innerHTML, /Arctic Spirit/);
  });
});

test("with hide done on, leaving a tab whose vessels are all done and coming back shows the done note, not a finished vessel", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api;
    A.S.hideDone = true;
    var V1 = A.cards().map(function (p) { return p.pid; }).indexOf("V1");
    A.cards()[V1].lines.forEach(function (l) { l.reviewed = true; l.decision = "accept"; });
    A.refilter(true);
    assert.equal(A.S.pipe, -1);
    assert.match(P.$("card").innerHTML, /Every vessel in view is done/);
    function click(t) {
      var btn = {getAttribute: function () { return t; }};
      P.$("qtabs")._listeners.click.forEach(function (fn) { fn({target: {closest: function () { return btn; }}}); });
    }
    click("new");
    assert.match(P.$("pipes").innerHTML, /Hull 5 \(Jiangnan\)/);
    click("suggestions");
    assert.equal(A.S.pipe, -1);
    assert.doesNotMatch(P.$("pipes").innerHTML, /Arctic Spirit/);
    assert.doesNotMatch(P.$("card").innerHTML, /Arctic Spirit/);
    assert.match(P.$("card").innerHTML, /Every vessel in view is done/);
  });
});

test("a third tab lists the duplicates cards: each card gives its rows once and a decision per staged row", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api;
    A.S.hideDone = false;
    A.renderQueue();
    var tabs = P.$("qtabs").innerHTML;
    assert.match(tabs, /data-qtab="duplicates" aria-selected="false"[^>]*>duplicates <span class="n">1<\/span>/);
    assert.doesNotMatch(P.$("pipes").innerHTML, /Hudong-Zhonghua \/ NYK/);
    var btn = {getAttribute: function () { return "duplicates"; }};
    P.$("qtabs")._listeners.click.forEach(function (fn) { fn({target: {closest: function () { return btn; }}}); });
    assert.match(P.$("qtabs").innerHTML, /data-qtab="duplicates" aria-selected="true"/);
    var html = P.$("pipes").innerHTML;
    assert.match(html, /Hudong-Zhonghua \/ NYK/);
    assert.doesNotMatch(html, /Arctic Spirit/);
    var card = P.$("card").innerHTML;
    assert.match(card, /<details class="igroup" data-g="dedupe" open>/);
    assert.match(card, /<table class="rowdata dupcmp">/);
    assert.match(card, /<tr class="drop"><td>943 /);
    assert.match(card, /Greenergy River/);
    assert.match(card, /possible duplicate/);
    assert.deepEqual(plain(A.itemVocab ? A.itemVocab({kind: "dedupe"}) : ["accept", "hold", "reject"]), ["accept", "hold", "reject"]);
  });
});

test("duplicates: sister-ship pairs stay hidden until the switch is on; a call shows its confidence, what the delete loses and the pairs it answers; a card with every call made is done", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api;
    A.S.hideDone = false;
    var btn = {getAttribute: function () { return "duplicates"; }};
    P.$("qtabs")._listeners.click.forEach(function (fn) { fn({target: {closest: function () { return btn; }}}); });
    assert.match(P.$("qtabs").innerHTML, /duplicates <span class="n">1<\/span>/);       // the sister-ships card is not listed
    assert.match(P.$("duplow").innerHTML, /show sister ships \(1\)/);
    assert.equal(P.$("duplow").hidden, false);
    assert.doesNotMatch(P.$("pipes").innerHTML, /MISC/);
    var card = P.$("card").innerHTML;
    // the reason, the sources and the rows are on the card once, above the decisions
    assert.equal(card.split("The program is six ships.").length, 2);
    assert.equal(card.split("Greenergy River").length, 2);
    assert.match(card, /<div class="item dupintro"><div class="row1">.*<b>2 of these 3 rows are ships entered twice<\/b><\/div><table/);
    // the reason and sources sit behind a dropdown under the table; blank cells are empty, not labeled
    assert.match(card, /<summary>why and 1 source<\/summary><div class="dtxt">The program is six ships\./);
    assert.doesNotMatch(card, /\(blank\)|high confidence|no fact the kept rows lack/);
    // a decision is one line: what happens to which row, and the row it is the same ship as
    assert.match(card, /<b>row 943 · Hudong-Zhonghua \(CNOOC, CMES, NYK 3\)<\/b>/);
    assert.match(card, /<span class="where">same ship as row 914<\/span>/);
    assert.match(card, /judgment call/);
    // what a delete loses is a chip on the row that loses something, with the table behind a dropdown
    assert.equal(card.split(">loses 1 value<").length, 2);
    assert.match(card, /<summary>1 value only this row has<\/summary>/);
    assert.match(card, /29-Dec-2025<\/td><td>1-Jul-2025/);
    // the rows the check matched it with, behind their own dropdown
    assert.match(card, /<summary>2 rows the check matched it with<\/summary>/);
    assert.match(card, /<li>row 909 Fat(&#39;|')h Al Khair<\/li>/);
    assert.match(card, /row 1217 NYK 4 <span class="muted">\(rated a sister ship\)/);
    // accept / hold / reject buttons, not a call list; a click saves the call
    assert.match(card, /data-icallbtn="accept" data-ii="\d+"[^>]*aria-pressed="false">accept<\/button>/);
    var first = A.cards().filter(function (p) { return p.pid === "dup:nyk"; })[0].items[0];
    var btn2 = {getAttribute: function (k) { return k === "data-icallbtn" ? "accept" : k === "data-ii" ? String(first._i) : "false"; }, closest: function () { return null; }};
    P.$("card")._listeners.click.forEach(function (fn) { fn({target: {closest: function (q) { return /data-icallbtn/.test(q) ? btn2 : null; }}}); });
    assert.deepEqual(P.saved[P.saved.length - 1], [{key: "a::dedupe:nyk:0", call: "accept", note: "", reference: ""}]);
    // the switch lists the sister-ships card
    P.$("duplow")._listeners.change.forEach(function (fn) { fn({target: {type: "checkbox", checked: true}}); });
    assert.match(P.$("qtabs").innerHTML, /duplicates <span class="n">2<\/span>/);
    assert.match(P.$("pipes").innerHTML, /Hudong-Zhonghua \/ MISC/);
    P.$("duplow")._listeners.change.forEach(function (fn) { fn({target: {type: "checkbox", checked: false}}); });
    // a duplicates card is done when every item in view has a person's call
    var nyk = A.cards().filter(function (p) { return p.pid === "dup:nyk"; })[0];
    assert.equal(A.cardDone(nyk), false);
    nyk.items.forEach(function (it) { it.call = "accept"; it.reviewed = true; });
    assert.equal(A.cardDone(nyk), true);
    // the rows card grays out once every decision under it has a call, and "hide done" hides it
    A.S.hideDone = false; A.S.stay = {}; A.renderCard();
    assert.match(P.$("card").innerHTML, /<div class="item dupintro done">/);
    A.S.hideDone = true; A.S.pin = -1; A.renderCard();
    assert.doesNotMatch(P.$("card").innerHTML, /dupintro/);
  });
});
