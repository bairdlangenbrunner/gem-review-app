// The pipelines fuel filter (trackers/pipelines/web/ext.js): gas, and the Oil/NGL tab split into crude oil, refined products, NGL and LPG, petrochemicals, and other liquids. Every card has to fall in at least one group.
"use strict";
var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var stub = require("./stub_page.js");

var EXT = fs.readFileSync(path.join(stub.ROOT, "trackers", "pipelines", "web", "ext.js"), "utf8");
var plain = stub.plain;

// pid: [commodity, fuel, groups, name]. A card with no fuel is sorted by its name. The fuels are the values on the two tabs, plus a blank and one nobody has used yet
var CARDS = {
  G1: ["gas", "gas", ["gas"]], G2: ["gas", "gas and hydrogen", ["gas"]], G3: ["gas", "", ["gas"]],
  C1: ["oil", "oil", ["crude"]], C2: ["oil", "condensate", ["crude"]], C3: ["oil", "oil, condensate", ["crude"]],
  P1: ["oil", "oil products (only)", ["products"]], P2: ["oil", "naphtha (only)", ["products"]], P3: ["oil", "naphtha, oil products", ["products"]],
  N1: ["oil", "NGL", ["ngl"]], N2: ["oil", "LPG", ["ngl"]],
  M1: ["oil", "oil, NGL", ["crude", "ngl"]], M2: ["oil", "NGL, oil products", ["products", "ngl"]], M3: ["oil", "oil, oil products", ["crude", "products"]],
  M4: ["oil", "condensate/NGL", ["crude", "ngl"]],
  O1: ["oil", "CO2", ["other"]], O2: ["oil", "", ["other"]], O3: ["oil", undefined, ["other"]], O4: ["oil", "ammonia", ["other"]],
  E1: ["oil", "petrochemicals", ["chem"]], E2: ["oil", "", ["chem"], "Mont Belvieu-Longview Ethylene Pipeline"], E3: ["oil", "NGL", ["ngl"], "Lone Star Ethane Pipeline"],
  E4: ["oil", "petrochemicals - propylene", ["chem"]], E5: ["oil", "petrochemicals - butylenes", ["chem"]], E6: ["oil", "petrochemicals - pyrolysis gasoline", ["chem"]],
  L1: ["oil", "", ["crude"], "Hobbs to Midland and Loving to Midland crude lines"], L2: ["oil", "", ["products"], "Salt Lake City-Reno Products Pipeline"], L3: ["oil", "NGL", ["ngl"], "Old Crude Line"],
  B1: ["both", "", ["gas", "crude", "products", "ngl", "chem", "other"]]
};
function page(hash) {
  var data = {built: "2026-12-24T09:00:00-04:00", dirs: ["a"], scope: {commodity: "gas", countries: ["X"]}, pipelines: Object.keys(CARDS).map(function (pid) {
    return {pid: pid, name: CARDS[pid][3] || pid, commodity: CARDS[pid][0], fuel: CARDS[pid][1], scope_countries: ["X"], segments: [], items: [],
      lines: [{key: "a::" + pid + ":0", pid: pid, dir: "a", kind: "fill", column: "c", severity: "major", tier: "high", decision: null}]};
  })};
  var store = {caps: {}, whoami: function () { return Promise.resolve("BL"); }, load: function () { return Promise.resolve(data); }};
  return stub.page({globals: {StaticStore: store, location: {hash: hash || ""}}, after: [[EXT, "ext.js"]]});
}
function shown(A, fuel) {
  var f = A.defaults(); f.fuel = fuel; A.FS = f; A.refilter(true);
  return plain(A.S.visible).map(function (i) { return A.cards()[i].pid; }).sort();
}
function want(fuel) { return Object.keys(CARDS).filter(function (p) { return CARDS[p][2].some(function (g) { return fuel.indexOf(g) >= 0; }); }).sort(); }

test("each group lists its own pipelines, and a pipeline with two fuels is under both", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api;
    ["gas", "crude", "products", "ngl", "chem", "other"].forEach(function (g) { assert.deepEqual(shown(A, [g]), want([g]), g); });
    assert.deepEqual(shown(A, ["crude", "products", "ngl", "chem", "other"]), want(["crude", "products", "ngl", "chem", "other"]));
  });
});

test("no pipeline falls outside the groups, and nothing ticked shows nothing", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api;
    assert.deepEqual(shown(A, ["gas", "crude", "products", "ngl", "chem", "other"]), Object.keys(CARDS).sort());
    assert.deepEqual(shown(A, []), Object.keys(CARDS).sort());
    assert.deepEqual(shown(A, ["(none)"]), []);
  });
});

test("the menu counts each group, and the liquid total counts a two-fuel pipeline once", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api, h;
    shown(A, ["gas"]);
    h = P.$("f-fuel").innerHTML;
    assert.match(h, /> gas \(4\)</);
    assert.match(h, /> liquid \(26\)</);
    assert.match(h, /> crude oil \(8\)</);
    assert.match(h, /> refined products \(7\)</);
    assert.match(h, /> NGL and LPG \(8\)</);
    assert.match(h, /> petrochemicals \(6\)</);
    assert.match(h, /> other liquids \(5\)</);
  });
});

test("the header shows one liquid box when every group is ticked, and the groups otherwise", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api;
    function boxes(f) { shown(A, f); return (P.$("scope").innerHTML.match(/fbox"[^>]*>[^<]*/g) || []).map(function (s) { return s.split(">")[1]; }); }
    assert.deepEqual(boxes([]), ["gas", "liquid"]);
    assert.deepEqual(boxes(["crude", "ngl"]), ["crude oil", "NGL and LPG"]);
  });
});

test("a saved link from before the split still means every liquid", function () {
  return Promise.all([["oil", ["crude", "products", "ngl", "chem", "other"]], ["gas|oil", []], ["ngl", ["ngl"]], ["all", []]].map(function (c) {
    var P = page("#/?fuel=" + c[0]);
    return P.booted.then(function () { assert.deepEqual(plain(P.app.api.FS.fuel), c[1], c[0]); });
  }));
});

test("the select-all button ticks every fuel, then clears them all", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api;
    function click() { P.$("f-fuel").onclick({target: {classList: {contains: function (c) { return c === "ctoggle"; }}}, stopPropagation: function () {}}); }
    function label() { return /class="ctoggle">([^<]*)</.exec(P.$("f-fuel").innerHTML)[1]; }
    shown(A, ["gas"]);
    assert.equal(label(), "select all");
    click();
    assert.deepEqual(plain(A.FS.fuel), []);
    assert.equal(A.S.visible.length, Object.keys(CARDS).length);
    assert.equal(label(), "deselect all");
    click();
    assert.equal(A.S.visible.length, 0);
    assert.equal(label(), "select all");
    click();
    assert.equal(A.S.visible.length, Object.keys(CARDS).length);
  });
});

test("the card header names the fuel in the sheet's words, between country and status", function () {
  var P = page();
  return P.booted.then(function () {
    var A = P.app.api, all = A.cards();
    all.forEach(function (p) { p.country = "Canada"; p.status = "operating"; });
    function header(pid) {
      A.S.pipe = all.findIndex(function (p) { return p.pid === pid; });
      A.renderCard();
      return /<div class="ctx">(.*?)<\/div>/.exec(P.$("card").innerHTML)[1];
    }
    [["M2", "NGL, oil products"], ["G2", "gas and hydrogen"], ["G3", "gas"], ["O2", "not recorded"]].forEach(function (c) {
      assert.ok(header(c[0]).indexOf("<span>Canada</span><span>fuel: " + c[1] + "</span><span>status: operating</span>") >= 0, c[0]);
    });
    all[0].name_card = {cells: 1, pids: 1, clears: 0, basis: [], entity_id: [], aliases: []};
    assert.doesNotMatch(header(all[0].pid), /fuel:/, "an owner spelling has no fuel");
  });
});
