// The notes key: n opens and closes the notes of the current line, d does not (on the GOGPT page d then b opens the plant's database page), and typing n in a field does nothing.
"use strict";
var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("node:fs");
var path = require("node:path");
var stub = require("./stub_page.js");

function load(tracker) {
  var none = function () { return Promise.resolve([]); };
  var read = function () { return fs.readFileSync(path.join.apply(path, [stub.ROOT].concat([].slice.call(arguments))), "utf8"); };
  var data = {built: "2026-01-01T09:00:00-05:00", dirs: ["a"], scope: {}, countries: [], columns: [], pipelines: [], plants: [], ships: [], terminals: []};
  return stub.page({globals: {StaticStore: {caps: {decide: true, item: true}, whoami: function () { return Promise.resolve("RR"); }, load: function () { return Promise.resolve(data); },
    decide: none, item: none, flag: none}}, before: [[read("review_core", "web", "geo.js"), "geo.js"]], after: tracker ? [[read("trackers", tracker, "web", "ext.js"), "ext.js"]] : []});
}
function press(P, key, target) {
  P.listeners.keydown.forEach(function (f) { (f.fn || f)({key: key, target: target || stub.element("body"), preventDefault: function () {}, stopPropagation: function () {}}); });
}

["", "gogpt", "pipelines", "lng", "lng_terminals"].forEach(function (tracker) {
  test("n toggles the current line's notes and d does not: " + (tracker || "core"), function () {
    var P = load(tracker);
    return P.booted.then(function () {
      var fold = {open: false}, find = function (sel) { return /details\[data-more\]/.test(sel) ? fold : null; };
      P.app.api.S.line = 0;
      P.$("line-0").querySelector = find;
      press(P, "n"); assert.equal(fold.open, true);
      press(P, "n"); assert.equal(fold.open, false);
      P.$("card").querySelector = function () { return fold; };
      press(P, "d"); assert.equal(fold.open, false);
      var field = stub.element("input"); field.tagName = "INPUT"; field.matches = function () { return false; };
      press(P, "n", field); assert.equal(fold.open, false);
    });
  });
});

test("gogpt: d then b opens the card's database page, or the database's front page for a new plant or no card", function () {
  var P = load("gogpt");
  return P.booted.then(function () {
    var HOME = "https://gem-project-db.herokuapp.com/", opened = [], clicked = 0, S = P.app.api.S;
    var make = P.ctx.document.createElement;                                    // the page opens a clicked link, never window.open
    P.ctx.document.createElement = function (tag) { var el = make(tag); if (tag === "a") el.click = function () { opened.push(el.href); }; return el; };
    P.$("card").querySelector = function () { return null; };
    S.pipe = -1; S.panel = null;
    press(P, "b"); assert.deepEqual(opened, []);                               // b alone does nothing
    press(P, "d"); press(P, "b"); assert.deepEqual(opened, [HOME]);            // no card showing
    S.pipe = 0; press(P, "d"); press(P, "b"); assert.deepEqual(opened, [HOME, HOME]);   // a new plant's card has no database page
    P.$("card").querySelector = function () { return {click: function () { clicked++; }}; };
    press(P, "d"); press(P, "b"); assert.equal(clicked, 1); assert.equal(opened.length, 2);
  });
});
