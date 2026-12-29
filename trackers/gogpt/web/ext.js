/* GOGPT extension for the shared review app (gem-review-app). Loads after review_core/web/app.js and registers everything GOGPT-only through ReviewApp.define: the checklist groups and the checklist pane, the where filter (country and state), units on a plant, new rows, the IRP chip, watch items and the close-out panel. */
(function () {
  "use strict";
  if (!window.ReviewApp || !window.ReviewApp.define) return;
  var TB = (window.REVIEW_STATIC || {}).tracker || {};

  window.ReviewApp.define(function (A) {
    var $ = A.$, esc = A.esc, linkText = A.linkText, chip = A.chip, tipAttrs = A.tipAttrs, blankv = A.blankv, cur = A.cur, S = A.S;
    var ROW_LABEL = {};        // checklist row number -> its label (from the dataset's groups)
    var VIEW = "plants";       // the left pane: "plants" (the queue) or "checklist" (the QC/Country checklist groups)
    var EMPTY_OPEN = false;    // the open queue tab was clicked and lists nothing: the card pane shows its note until a card is opened
        var QTAB = "suggestions";  // the queue tab: "suggestions" (tracked plants with something proposed: edits, items, watch), "check" (plants the batch proposed nothing for) or "new" (plants GEM does not track yet and new units at tracked plants)
    try { var qt = localStorage.getItem("review-qtab"); if (qt === "check" || qt === "new") QTAB = qt; } catch (e) { /* ignore */ }
    var NEWSUB = "rows";       // the new tab's sub-tab: "rows" (cards with a new plant or unit row to add) or "leads" (cards with only leads or questions) (Baird 2026-12-09)
    try { if (localStorage.getItem("review-newsub") === "leads") NEWSUB = "leads"; } catch (e) { /* ignore */ }
    var closeoutCopy = {};     // the close-out panel's copy buttons: units, draft

    var KIND_LABEL = {plant: "plant-wide", reverified: "re-verified", checked: "no suggested changes", monitor: "watch item", entity: "new owner or operator to create"};
    var MONITOR_LABEL = {new_to_tracker: "watch item: new to the tracker", existing_plant: "watch item: existing plant"};
    var LEAD_LABEL = {newunits: "new unit lead", newplants: "new plant lead"};
    var KIND_TIP = {concern: "a question the researcher raised about data already in GEM: a value that could not be checked, two sources that disagree, a possible duplicate. It never changes a cell by itself",
                    entity: "an owner, operator or parent that is not in GEM's entity list yet. Claude in Chrome creates it from the Owner box when the ownership change goes in",
                    new_to_tracker: "a plant or project GEM does not track at all yet. The researcher found it but it did not clear the bar for a new row (too early, too small, or too thin on evidence). Decide whether it goes into the database now, stays on the watchlist, goes to the possible-updates sheet, or comes off the list",
                    existing_plant: "something to watch on a plant GEM already tracks: a permit in progress, an expansion, a retirement date to confirm. The plant's row is not changed by this item",
                    lead: "the researcher found signs of a new unit or plant but not enough to write the row: no capacity, no status, or no source that states them. Decide whether it goes into the database now, gets researched further in the next batch, stays on the watchlist, goes to the possible-updates sheet, or comes off the list"};
    // the three sections of the left list, in page order: what a card is decides where it sits (review_data.py card_kind)
    // the new tab splits its cards in two: the ones with a row to add (a new plant or new units) first, then the ones with only leads or questions
    var SECTION = {plant: "plants", addition: "proposed additions", watch: "watch list", newrows: "new rows to add", newleads: "leads and questions"};
    var SECTION_TIP = {plant: "plants GEM tracks in this scope. On the suggestions tab: the ones with proposed cell edits, questions about existing data or owners to create. On the to check tab: the ones the batch proposed nothing for, and the units in development not updated this cycle that have nothing suggested (highlighted), which you mark checked once you have looked at them",
                       addition: "on the new tab: the plants GEM does not track yet, and the new units the batch proposes at tracked plants, with the leads that are not ready to add yet",
                       watch: "things to keep an eye on at plants GEM already tracks; nothing here changes a cell",
                       newrows: "the major decisions: plants GEM does not track yet and new units at tracked plants where the batch wrote the row to add. Accepting one adds it to the database",
                       newleads: "the smaller calls: leads, watch items and questions on whether something is new. No row is written yet, so nothing here adds to the database by itself"};
    var BY_PLANT = {};         // GEM plant id -> {plant: card index, addition: card index, watch: card index}
    var TIER_TIP = {high: "green: one fully checked source (a status change needs two independent publishers)",
                    medium: "yellow: a single source on a status change, or a source that only partly supports the value",
                    low: "red: a single weak or unchecked source"};
    var CONCERN_ISSUE = {unverified_value: "a value could not be checked against its source", conflict: "two sources disagree",
                         duplicate: "this may duplicate another row", missing_source: "a value has no source link",
                         capacity: "the capacity figure needs a closer look", status: "the status needs a closer look",
                         ownership: "the owner or operator needs a closer look",
                         // the normalized kinds (review_app/checklist.py CONCERN_KINDS in gogpt-researcher)
                         existence: "does this plant or unit exist as GEM records it?", scope: "is this in the tracker's scope?",
                         "capacity-threshold": "is this above the capacity threshold?", identity: "which plant or unit is this?",
                         attribution: "who owns or operates this?", "conversion-link": "how does this link to a coal or other unit?",
                         location: "where exactly is this?", source: "the source needs a closer look", validation: "a GEM validation error",
                         other: "a question about this plant's data"};

    // ---- small helpers ----
    function D() { return A.D; }
    function FS() { return A.FS; }
    function plants() { return A.cards(); }
    // the checklist group of a line or item as a string ("1".."9" or "other"); review_data.py sets it
    function groupOf(o) { return o.group == null ? "other" : String(o.group); }
    function groupLabel(gid) {
      var g = (D().groups || []).filter(function (x) { return String(x.id) === gid; })[0];
      return g ? g.label : (gid === "other" ? "other" : "group " + gid);
    }
    // "new:<name>" ids mark a plant GEM does not track yet (a discovery candidate on the monitor list)
    function untracked(p) { return !p.pid || p.pid.indexOf("new:") === 0; }
    // plant (its edits) | addition (new plant, or new units and leads at a tracked plant) | watch; older datasets carry no card_kind
    function cardKind(p) { return p.card_kind || (untracked(p) ? "addition" : "plant"); }
    // the GEM plant id behind a card: the "<id>#add" and "<id>#watch" cards share it with the plant card; "" for a plant GEM does not track
    function plantId(p) { return p.plant_pid != null ? p.plant_pid : (untracked(p) ? "" : String(p.pid || "").replace(/#(add|watch)$/, "")); }
    function isLead(it) { return it.kind === "monitor" && !!it.lead_for; }
    // the other cards of the same plant: [{kind, index, card}], in section order
    function siblings(p) {
      var id = plantId(p), by = id && BY_PLANT[id], out = [];
      if (!by) return out;
      ["plant", "check", "addition", "watch"].forEach(function (k) { if (by[k] != null && plants()[by[k]] !== p) out.push({kind: k, index: by[k], card: plants()[by[k]]}); });
      return out;
    }
    function unitOf(p, id) {
      var us = (p && p.units) || [];
      for (var i = 0; i < us.length; i++) if (us[i].gem_unit_id === id) return us[i];
      return null;
    }
    function unitText(u, id) {
      if (!u) return id ? "unit " + id : "";
      return "unit " + (u.unit_name ? u.unit_name + " (" + u.gem_unit_id + ")" : u.gem_unit_id);
    }
    function unitNames(p) {
      return p.units.map(function (u) { return String(u.unit_name || u.gem_unit_id || "").trim(); }).filter(Boolean);
    }
    // a new row is a new unit (lane newunits) or a new plant; an older dataset without the lane goes by the unit name
    function newUnit(l) { return l.lane ? l.lane === "newunits" : !!l.unit_name; }
    // where on the plant a line lands: "unit F701 (G100000401771)", "plant-wide (4 units)", "under Fisk Generating Station" (a new unit row; a new plant row has no where)
    function rowLabel(l) {
      var p = plants()[l._p];
      if (l.kind === "new_row") return newUnit(l) ? "under " + (l.plant_name || (p && p.name) || "the plant") : "";
      if (l.kind === "plant") {
        var n = 1 + (l.sibling_unit_ids || []).length;
        return "plant-wide" + (n > 1 ? " (" + n + " units)" : "");
      }
      return unitText(unitOf(p, l.gem_unit_id), l.gem_unit_id);
    }
    // the unit a line sits under for grouping: "" = plant-wide
    function lineUnit(l) { return l.kind === "plant" || l.kind === "new_row" ? "" : (l.gem_unit_id || ""); }
    function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }

    // ---- where: the one location filter (country and state) ----
    function countries() { return A.uniq(plants().map(function (p) { return p.country; })); }
    // a country's batch states; a non-US batch's "state" is its country name, which is not a state
    function realStates(k) {
      var all = (D().scope && D().scope.states) || [];
      return all.filter(function (s) { return s !== k && plants().some(function (p) { return p.country === k && p.state === s; }); });
    }
    function andList(xs) { return xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1]; }
    function placeName(k) { var st = realStates(k); return st.length ? andList(st) + ", " + k : k; }
    var NO_COUNTRY = "(none)";   // FS.country sentinel: every box unticked, so nothing matches (empty = no filter)
    // the countries in view: the ticked ones, or all of them when none is ticked
    function countriesInView() {
      var all = countries(), sel = FS().country || [];
      return sel.length ? all.filter(function (k) { return sel.indexOf(k) >= 0; }) : all;
    }
    // the states offered, alphabetically: those of every country in view that has states (the United States, say), so a page with the United States and Germany offers the US states with both countries ticked (Baird 2026-12-02)
    function stateChoices() {
      var cs = countriesInView(), out = [];
      cs.forEach(function (k) { out = out.concat(realStates(k)); });
      return out.sort(function (a, b) { return a.localeCompare(b); });
    }
    // ticked values in the filter, leaving out the nothing-ticked sentinel
    function picked(v) { return (v || []).filter(function (x) { return x !== NO_COUNTRY; }); }
    // the last state subset the reviewer picked: when the state menu goes away (the country is unticked) and comes back, that subset returns instead of all states
    var lastStates = [];
    function rememberStates() { var st = picked(FS().state); if (st.length) lastStates = st; }
    // after the countries change: keep the states that are still offered, and bring the remembered subset back when the menu was gone
    function reconcileStates(hadChoices) {
      var f = FS(), ok = stateChoices(), keep = picked(f.state).filter(function (st) { return ok.indexOf(st) >= 0; });
      if (!keep.length && !hadChoices && ok.length) keep = lastStates.filter(function (st) { return ok.indexOf(st) >= 0; });
      f.state = keep.length === ok.length ? [] : keep;
    }
    // drop from a saved route only the countries and states no longer on this page; the rest of the choice stays (none left = the whole page)
    function pruneWhere() {
      var fs = FS(), all = countries(), sts = stateChoices();
      function keep(sel, known) { return (sel || []).filter(function (x) { return !picked([x]).length || known.indexOf(x) >= 0; }); }
      fs.country = keep(fs.country, all);
      fs.state = keep(fs.state, sts);
    }
    // two-letter postal codes for the US states: the header boxes show the code, the state menu shows the code and the full name
    var ABBR = {"Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR", "California": "CA", "Colorado": "CO", "Connecticut": "CT", "Delaware": "DE", "District of Columbia": "DC", "Florida": "FL", "Georgia": "GA", "Hawaii": "HI", "Idaho": "ID", "Illinois": "IL", "Indiana": "IN", "Iowa": "IA", "Kansas": "KS", "Kentucky": "KY", "Louisiana": "LA", "Maine": "ME", "Maryland": "MD", "Massachusetts": "MA", "Michigan": "MI", "Minnesota": "MN", "Mississippi": "MS", "Missouri": "MO", "Montana": "MT", "Nebraska": "NE", "Nevada": "NV", "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", "Ohio": "OH", "Oklahoma": "OK", "Oregon": "OR", "Pennsylvania": "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", "Tennessee": "TN", "Texas": "TX", "Utah": "UT", "Vermont": "VT", "Virginia": "VA", "Washington": "WA", "West Virginia": "WV", "Wisconsin": "WI", "Wyoming": "WY", "Puerto Rico": "PR"};
    function abbr(st) { return ABBR[st] || st; }
    // one checkbox menu (the same as the pipelines reviewer's country menu): any ticked value matches, none ticked is no filter, each with its live count under the other filters
    function checkMenu(id, label, values, field, counts, show) {
      var box = $(id), fs = FS(), sel = fs[field] || [], n = sel.length, was = box.querySelector("details"), open = was && was.open;
      box.hidden = !values.length;
      if (box.hidden) return;
      box.innerHTML = '<details class="cdrop"' + (open ? " open" : "") + "><summary>" + label + '</summary><div class="cmenu"><button type="button" class="ctoggle">' + (!n || picked(sel).length === values.length ? "deselect all" : "select all") + "</button>" +
        values.map(function (k) { return '<label class="check"><input type="checkbox" value="' + esc(k) + '"' + (!n || sel.indexOf(k) >= 0 ? " checked" : "") + "> " + esc(show ? show(k) : k) + " (" + counts[k] + ")</label>"; }).join("") + "</div></details>";
    }
    // the country and state menus; the state menu shows once a country that has states is in view
    // one plant, however many cards it has: a tracked plant's plant, "new units at" and watch cards share its GEM location id
    function plantIdOf(p) { return p.plant_pid || p.pid; }
    // a plant counts once under a menu value when any of its rows or items passes every other filter (Baird 2026-12-09: the menus used to count rows)
    // a card "hide done" drops from every list: the header count and the menu counts leave it out too, so they add up to what the tabs list (Baird 2026-12-23)
    function hiddenDone(p) { return A.hideDoneOn() && A.cardDone(p); }
    // the plants every filter and "hide done" leave in view, each once however many cards it has
    function plantsInView() {
      var fs = FS(), q = fs.q.trim().toLowerCase(), ids = {};
      plants().forEach(function (p) {
        if (p.statewide || ids[plantIdOf(p)] || hiddenDone(p)) return;
        if (p.lines.concat(p.items).some(function (o) { return A.match(o, p, fs, null, q); })) ids[plantIdOf(p)] = 1;
      });
      return Object.keys(ids).length;
    }
    // the changes a reviewer can see on the plants in view (Baird 2026-12-23): under the filters and "hide done", the major changes while the cards
    // show only their major tab, and the minor ones too once the + has opened the other tabs (or a card is open on one of them)
    function minorShown() { return !!A.S.moreTabs || (A.S.tab !== "major" && A.S.tab !== "items"); }
    function changesInView() {
      var fs = FS(), q = fs.q.trim().toLowerCase(), S = A.S, hd = A.hideDoneOn(), minor = minorShown(), n = 0;
      plants().forEach(function (p) {
        if (p.statewide || hiddenDone(p)) return;
        p.lines.forEach(function (l) {
          if (!A.match(l, p, fs, null, q)) return;
          if (hd && !A.isOpen(l) && !S.stay[l.key]) return;
          if (!minor && A.sevOf(l) === "minor") return;
          n++;
        });
      });
      return n;
    }
    function plantCounts(values, keyOf, skip) {
      var fs = FS(), q = fs.q.trim().toLowerCase(), seen = {}, out = {};
      values.forEach(function (k) { out[k] = 0; seen[k] = {}; });
      plants().forEach(function (p) {
        if (p.statewide || hiddenDone(p)) return;
        var keys = keyOf(p).filter(function (k) { return k in out; }), id = plantIdOf(p);
        if (!keys.length || !p.lines.concat(p.items).some(function (o) { return A.match(o, p, fs, skip, q); })) return;
        keys.forEach(function (k) { if (!seen[k][id]) { seen[k][id] = 1; out[k]++; } });
      });
      return out;
    }
    function renderCountries() {
      var all = countries(), sts = stateChoices();
      var cc = plantCounts(all, function (p) { return [p.country]; }, "country");
      var sc = plantCounts(sts, function (p) { return [p.state]; }, "state");
      checkMenu("f-country", "country", all, "country", cc);
      checkMenu("f-state", "state", sts, "state", sc, function (st) { return abbr(st) === st ? st : abbr(st) + " - " + st; });
      renderStatus();
      renderPlantType();
    }
    // ---- status: the plant's current status (its units' statuses), grouped into in development and the rest ----
    // statuses compare by letters only, so "pre-construction" and "Pre construction" match; an inferred status carries its age ("shelved - inferred 2 y"), which is dropped so every age is one choice
    function statusBase(s) { return String(s || "").trim().replace(/\s+\d+\s*y(ears?)?$/i, ""); }
    function statusKey(s) { return statusBase(s).toLowerCase().replace(/[^a-z]/g, ""); }
    var DEV_STATUS = ["announced", "preconstruction", "construction", "shelved", "shelvedinferred"];
    var DEV_LABEL = ["announced", "pre-construction", "construction", "shelved", "shelved - inferred"];
    // the other statuses GEM uses, always in the menu so a page with no plant in one still shows it grayed out
    var REST_LABEL = ["operating", "mothballed", "retired", "cancelled", "cancelled - inferred"];
    function isDev(s) { return DEV_STATUS.indexOf(statusKey(s)) >= 0; }
    // the statuses a card's plant has now: its units' statuses as they stand in the database. A status the researcher proposes (a change line, a new row) never counts; a card with no unit rows yet has no current status
    function statusesOf(p) {
      var out = [];
      function add(units) { (units || []).forEach(function (u) { var v = statusBase(u.status); if (v && out.indexOf(v) < 0) out.push(v); }); }
      add(p.units);
      // a watch card with no unit rows of its own takes its plant card's statuses, so "in development" keeps a plant's other cards in view
      if (!out.length && !untracked(p) && cardKind(p) === "watch") {
        var at = BY_PLANT[plantId(p)], pc = at && at.plant != null ? plants()[at.plant] : null;
        if (pc) add(pc.units);
      }
      return out;
    }
    // the page opens on the plants in development (plus the new plants proposed in development): the rest is under "other statuses" and "new (other)" in the status menu, off until ticked
    function devDefault() { return DEV_LABEL.concat([NEW_DEV, PRIORITY]); }
    function isDefaultStatus(sel) { return sel.map(statusKey).sort().join("|") === devDefault().map(statusKey).sort().join("|"); }
    // every status on the page: in development first (all five, announced to shelved, in that order), then the rest alphabetically (the known ones too); a status the page has no plant in is left out of `have` and shows grayed out
    function statusChoices() {
      var seen = {}, all = [];
      plants().forEach(function (p) { if (!byProposal(p)) statusesOf(p).forEach(function (s) { if (!seen[statusKey(s)]) { seen[statusKey(s)] = s; all.push(s); } }); });
      var dev = DEV_STATUS.map(function (k, i) { return seen[k] || DEV_LABEL[i]; });
      var rest = all.filter(function (s) { return !isDev(s); });
      REST_LABEL.forEach(function (l) { if (!seen[statusKey(l)]) rest.push(l); });
      rest.sort(function (a, b) { return a.localeCompare(b); });
      return {dev: dev, rest: rest, have: all};
    }
    // the addition cards (a plant GEM does not track yet, or new units proposed at a tracked plant) filter on the statuses their new rows and leads propose, not on the plant's current status:
    // "new (in-dev)" when any proposed status is in development (shelved included) or none is given, "new (other)" when every one is outside it (operating, retired and so on).
    // So a new unit row that is already operating, such as a 1968 peaker missing from GEM, stays off the default view (Baird 2026-10-27)
    var NEW_DEV = "new (in-dev)", NEW_OTHER = "new (other)";
    function byProposal(p) { return untracked(p) || cardKind(p) === "addition"; }
    // "other statuses - priority" (Baird 2026-12-11): its own box in the status menu, on by default, for the plants outside in development whose cards suggest a status change
    var PRIORITY = "other statuses - priority";
    // the menu's boxes that are not a database status: the two new boxes and the priority box
    function isPseudo(s) { return s === NEW_DEV || s === NEW_OTHER || s === PRIORITY; }
    function newStatusOf(p) {
      var ss = [];
      p.lines.forEach(function (l) {
        if (l.kind !== "new_row") return;
        [l.proposed_values || {}].concat((l.units || []).map(function (u) { return u.fields || {}; })).forEach(function (f) { if (f.Status) ss.push(f.Status); });
      });
      p.items.forEach(function (it) { if (it.status) ss.push(it.status); });
      return !ss.length || ss.some(isDev) ? NEW_DEV : NEW_OTHER;
    }
    // the exception to the status filter (Baird 2026-12-10): a plant outside in development (operating, mothballed and so on) whose cards suggest a status change,
    // a planned retirement or a retired year, or ask a question about one, is shown under the "other statuses - priority" box (its own box since 2026-12-11), and so are all its other cards with their suggestions
    var STATUS_CHANGE_COLS = ["Status", "Planned retire", "Retired year"];
    function changesStatus(p) {
      if (!p) return false;
      var byLine = (p.lines || []).some(function (l) {
        if (l.marked_major) return true;      // Baird marked this one card major in the batch: its plant always shows (2026-12-28)
        if (l.reverified) return false;
        var pv = l.proposed_values || {}, cv = l.current || {};
        return STATUS_CHANGE_COLS.some(function (c) {
          var v = String(pv[c] == null ? "" : pv[c]).trim();
          return v !== "" && statusKey(v) !== statusKey(cv[c]);
        });
      });
      return byLine || (p.items || []).some(statusQuestion);
    }
    function statusQuestion(it) { return /^(status|planned retire|retired year)$/i.test(String(it.concern_type || "").trim()); }
    function statusException(p) { return changesStatus(p) || siblings(p).some(function (s) { return changesStatus(s.card); }); }
    // a tracked plant the priority box brings in: every unit outside in development, and a status change suggested on one of its cards
    function isPriority(p) { if (byProposal(p)) return false; var ss = statusesOf(p); return !!ss.length && !ss.some(isDev) && statusException(p); }
    // the card's head says why the exception brought it in, and links to the questions, which sit on the items tab behind the + (Baird 2026-12-11, after Elwood)
    function exceptionNote(p) {
      var sel = FS().status || [], ss = statusesOf(p);
      if (cardKind(p) !== "plant" || sel.indexOf(PRIORITY) < 0 || !isPriority(p)) return "";
      if (ss.some(function (s) { return sel.some(function (x) { return statusKey(x) === statusKey(s); }); })) return "";
      var nq = (p.items || []).filter(statusQuestion).length;
      if (nq) return '<a href="#" data-tab="items"' + ' class="qbtn"' + tipAttrs("this plant is outside in development, but a question asks about its status or retirement, so it shows here with all its suggestions") + "><b>see " +
        plural(nq, "question") + " about its status or retirement " + (noChanges(p) ? "in the items below &darr;" : "on the items tab &rarr;") + "</b></a>";
      return "<b>" + (changesStatus(p) ? ((p.lines || []).some(function (l) { return l.marked_major; }) ? "marked as a major change to decide" : "a status or retirement change is suggested here") : "another card for this plant has a change to decide") + "</b>";
    }
    // the plant's Beyond Fossil Fuels gasDB IDs (review_data.py from bff_ids.py, on plants with a suggested change only): a missing one
    // the GEM-BFF crosswalk is sure of, to type into Other IDs while the plant is open, or else the plant ID GEM holds (Dan O'Beirne 2026-12-21)
    function bffAdds(b) {
      var adds = [];
      if (b.plant && b.plant.add) adds.push("Other IDs (location): " + esc(b.plant.add) + A.copyBtn(b.plant.add));
      (b.units || []).forEach(function (u) {
        (u.add || []).forEach(function (c) { adds.push("Other IDs (unit), unit " + esc(u.unit_name || u.gem_unit_id) + ": " + esc(c) + A.copyBtn(c)); });
      });
      return adds;
    }
    // a new row BFF already has (Dan O'Beirne 2026-12-21: keep the two datasets matched): its codes, to type into Other IDs when the row is created
    function bffNewRow(l) {
      var b = l.bff, adds = b ? bffAdds(b) : [];
      if (!adds.length) return "";
      return '<div class="bffnew"' + tipAttrs("this plant is already in the Beyond Fossil Fuels gasDB (" + (b.source || "") + "): one BFF plant in the country has the same name " +
        "and sits within 3 km, or has the same total capacity when GEM has no point yet, and no GEM plant holds it. A unit code is given only for a clear pair. " +
        "In the web form, add each to Other IDs with the type Beyond Fossil Fuels.") + "><b>Beyond Fossil Fuels ID</b>: " + adds.join("; ") + "</div>";
    }
    function bffNote(p) {
      var b = p.bff;
      if (!b) return "";
      var adds = bffAdds(b);
      var tip = "Beyond Fossil Fuels gasDB IDs, from the GEM-BFF crosswalk (" + (b.source || "no file") + "). An ID is listed to add only when the crosswalk notes raise no doubt, " +
        "the two points are within 3 km and no other GEM plant holds it. In the web form, add it to Other IDs with the type Beyond Fossil Fuels.";
      if (adds.length) return '<span class="bff"' + tipAttrs(tip) + "><b>Beyond Fossil Fuels ID to add</b>: " + adds.join("; ") + "</span>";
      var have = (b.plant && b.plant.have) || [];
      var nu = (b.units || []).filter(function (u) { return (u.have || []).length; }).length;
      return '<span class="bff faint"' + tipAttrs(tip) + ">Beyond Fossil Fuels ID in the database: " + (have.length ? esc(have.join(", ")) : "none for the plant") +
        (nu ? ", and on " + plural(nu, "unit") : "") + "</span>";
    }
    function statusOn(p, sel) {
      if (byProposal(p)) return sel.indexOf(newStatusOf(p)) >= 0;
      var ss = statusesOf(p);
      if (!ss.length) return !(sel.length === 1 && sel[0] === NO_COUNTRY);     // a card whose status the page does not know stays in view unless every box is unticked
      if (ss.some(function (s) { return sel.some(function (x) { return statusKey(x) === statusKey(s); }); })) return true;
      return sel.indexOf(PRIORITY) >= 0 && isPriority(p);
    }
    // the status menu in the bar: an "in development" box that ticks its five statuses together, each with its live count, then "new (in-dev)".
    // Below a divider, the other statuses (operating, retired, cancelled and so on) sit under an "other statuses" box, then "new (other)" at the very bottom, all off by default
    function renderStatus() {
      var box = $("f-status");
      if (!box) return;
      var fs = FS(), q = fs.q.trim().toLowerCase(), ch = statusChoices(), news = plants().filter(byProposal).map(newStatusOf), prio = plants().filter(isPriority), all = ch.have.concat([NEW_DEV, NEW_OTHER].filter(function (s) { return news.indexOf(s) >= 0; })).concat(prio.length ? [PRIORITY] : []), sel = fs.status || [], n = sel.length, counts = {};
      var was = box.querySelector("details"), open = was && was.open;
      box.hidden = !all.length;
      if (box.hidden) return;
      counts = plantCounts(all, function (p) {
        var mine = byProposal(p) ? [statusKey(newStatusOf(p))] : statusesOf(p).map(statusKey);
        if (isPriority(p)) mine.push(statusKey(PRIORITY));
        return all.filter(function (s) { return mine.indexOf(statusKey(s)) >= 0; });
      }, "status");
      // the priority box's plants by their status, for the small line under it
      var pkeys = ch.rest.map(function (s) { return "p:" + statusKey(s); });
      var pcounts = plantCounts(pkeys, function (p) { return isPriority(p) ? statusesOf(p).map(function (s) { return "p:" + statusKey(s); }) : []; }, "status");
      var pline = ch.rest.filter(function (s) { return pcounts["p:" + statusKey(s)]; }).map(function (s) { return esc(s) + " " + pcounts["p:" + statusKey(s)]; }).join(" &middot; ");
      function avail(s) { return all.some(function (x) { return statusKey(x) === statusKey(s); }); }
      function on(s) { return avail(s) && (!n || sel.some(function (x) { return statusKey(x) === statusKey(s); })); }
      function group(id, label, tip, xs) {
        if (!xs.length) return "";
        var have = xs.filter(avail), k = have.filter(on).length;
        return '<label class="check sgroup"' + tipAttrs(tip) + '><input type="checkbox" data-group="' + id + '"' + (have.length ? "" : " disabled") + (have.length && k === have.length ? " checked" : "") + (k && k < have.length ? ' data-partial="1"' : "") + "> <b>" + label + "</b></label>" +
          xs.map(function (s) { var ok = avail(s); return '<label class="check schild' + (ok ? "" : " none") + '"' + (ok ? "" : tipAttrs("no plant on this page has this status")) + '><input type="checkbox" value="' + esc(s) + '"' + (ok ? "" : " disabled") + (on(s) ? " checked" : "") + "> " + esc(s) + " (" + (counts[s] || 0) + ")</label>"; }).join("");
      }
      function newBox(s, tip, cls, have) {
        var ok = have != null ? have > 0 : news.indexOf(s) >= 0;
        return '<label class="check sgroup' + cls + (ok ? "" : " none") + '"' + tipAttrs(ok ? tip : "no plant like this on this page") + '><input type="checkbox" value="' + esc(s) + '"' + (ok ? "" : " disabled") + (on(s) ? " checked" : "") + "> <b>" + esc(s) + " (" + (counts[s] || 0) + ")</b></label>";
      }
      var restOn = ch.rest.concat([NEW_OTHER]).filter(on).length;
      box.innerHTML = '<details class="cdrop"' + (open ? " open" : "") + '><summary>status' + (restOn ? ' <span class="n">+' + restOn + "</span>" : "") + '</summary><div class="cmenu"><button type="button" class="ctoggle">' + (!n || picked(sel).length === all.length ? "deselect all" : "select all") + "</button>" +
        group("dev", "in development", "announced, pre-construction, construction, shelved and shelved-inferred: the plants the update is about", ch.dev) +
        newBox(NEW_DEV, "new plants and new units this page proposes adding as in development (shelved included), or with no status given", "") +
        '<div class="snote ssep"><i>exceptions made for any unit that has planned or actual status changes found during research</i></div>' +
        newBox(PRIORITY, "plants outside in development (operating, mothballed and so on) where a card suggests a status change, a planned retirement or a retired year, or asks about one. They show with all their suggestions. On by default", "", prio.length) +
        (pline ? '<div class="snote sprio">' + pline + "</div>" : "") +
        group("rest", "other statuses", "every status outside in development: operating, retired, cancelled and so on. Off by default, so the page stays on the plants the update is about", ch.rest).replace('class="check sgroup"', 'class="check sgroup ssep"') +
        newBox(NEW_OTHER, "new plants and new units this page proposes adding with a status outside in development, such as operating or retired. Off by default", "") + "</div></details>";
      Array.prototype.forEach.call(box.querySelectorAll("input[data-partial]"), function (i) { i.indeterminate = true; });
    }
    // header: the ticked countries as boxes, alphabetical (a country's hover lists the states shown), then the plant count.
    // A country or state the filter leaves out is not shown at all, and the boxes do nothing on a click: the filter dropdowns are the one place to tick and untick (Baird 2026-10-26)
    function renderScope() {
      var el = $("scope");
      if (!el || !D()) return;
      var fs = FS(), inView = countriesInView();
      // the plant count is the plants every filter leaves in view, each plant once however many cards it has (Baird 2026-12-09: it used to count
      // cards in the ticked countries and ignore the other filters, so it disagreed with the country menu); it adds up to the country menu's ticked counts
      var n = plantsInView();
      function box(name, tip, shown) { return '<span class="cbox"' + tipAttrs(tip) + ">" + esc(shown || name) + "</span>"; }
      function sorted(xs) { return xs.slice().sort(function (a, b) { return a.localeCompare(b); }); }
      // the states are not boxes of their own (Baird 2026-12-02): a country's box lists the states shown when hovered
      var states = stateChoices().filter(function (st) { return !fs.state.length || fs.state.indexOf(st) >= 0; });
      function countryTip(k) {
        var mine = sorted(states.filter(function (st) { return realStates(k).indexOf(st) >= 0; }));
        return "country filter: " + k + (mine.length ? "\nstates shown: " + mine.join(", ") : "");
      }
      el.innerHTML = sorted(inView).map(function (k) { return box(k, countryTip(k)); }).join("") +
        '<span class="nplants"' + tipAttrs("plants in view under the filters" + (A.hideDoneOn() ? " and hide done" : "") + ", each counted once. A plant with cards on two tabs, such as edits and proposed new units, is counted on both tabs, so the tabs can add up to more") + ">" + plural(n, "plant") + ",</span>" +
        '<span class="nplants nchanges"' + tipAttrs("changes you can see on those plants under the filters" + (A.hideDoneOn() ? " and hide done" : "") + (minorShown() ? ", major and minor" : ": major changes only. Open the + on a card to count the minor ones too")) + ">" + plural(changesInView(), "change") + " in view</span>";
      el.onclick = null;
    }

    // ---- checklist groups ----
    // per checklist group: everything in it (edits and items) and how much is still open
    function groupStats() {
      var out = {};
      (D().groups || []).forEach(function (g) { out[String(g.id)] = {total: 0, open: 0, rows: {}}; });
      A.LINES.concat(A.ITEMS).forEach(function (o) {
        var gid = groupOf(o), s = out[gid] || (out[gid] = {total: 0, open: 0, rows: {}});
        if (!A.counted(o)) return;
        var open = A.isOpen(o);
        s.total++;
        if (open) s.open++;
        (o.checks || []).forEach(function (n) { s.rows[n] = s.rows[n] || {total: 0, open: 0}; s.rows[n].total++; if (open) s.rows[n].open++; });
      });
      return out;
    }
    // captive power: the records that tick checklist rows 6 and 44 (captive plants at LNG terminals) and row 39 (gas-fired data centers, US only), selected together
    var CAPTIVE_ROWS = [6, 39, 44];
    function isCaptive(o) { return (o.checks || []).some(function (n) { return CAPTIVE_ROWS.indexOf(n) >= 0; }); }
    // plants with a related data center: any record of the plant (on any of its cards) ticks row 39, the gas-fired data center row; read once per loaded dataset
    var DC_ROW = 39, dcFor = null, dcSet = {};
    function hasDataCenter(p) {
      if (dcFor !== D()) {
        dcFor = D(); dcSet = {};
        plants().forEach(function (q) {
          if (q.lines.concat(q.items).some(function (o) { return (o.checks || []).indexOf(DC_ROW) >= 0; })) dcSet[plantId(q) || q.pid] = true;
        });
      }
      return !!dcSet[plantId(p) || p.pid];
    }
    // plant type: backup and emergency power (Backup Power "yes" on a proposed row, a staged value or a unit in the export, or a data center that does not say "no") apart from primary power, every plant that runs as a main supply (Baird 2026-12-08, renamed 2026-12-10)
    // fs.dc is "" (both kinds), "dc" (backup and emergency only) or "other"; "1" is an address from before the menu, when the box meant data centers only
    // Baird 2026-12-09: only emergency and backup fleets are "backup". A data center whose generators run as non-emergency (prime or bridge) power,
    // Backup Power "no" with no unit marked "yes", is a power plant like any other; a data center that says neither stays with backup, the usual case;
    // a plant with both kinds of unit (a backup fleet beside prime turbines) is under both
    var bkFor = null, bkSet = {};
    function yesNo(v) { v = String(v == null ? "" : v).trim().toLowerCase(); return v === "yes" || v === "no" ? v : ""; }
    function backupMarks(o) {
      var pv = o.proposed_values || o.fields || {}, cur = o.current && typeof o.current === "object" ? o.current : {};
      return [pv["Backup Power"], cur["Backup Power"]].concat((o.units || []).map(function (u) { return (u.fields || {})["Backup Power"]; })).map(yesNo);
    }
    function backupSides(p) {
      if (bkFor !== D()) {
        bkFor = D(); bkSet = {};
        // m.rest: a unit that ends up not marked "yes" (blank or "no"), so the plant also runs as a main supply.
        // Each tracked unit's value is the export's, unless an edit on any of the plant's cards proposes one for that unit;
        // a new plant's or new unit's rows count as they are proposed (Dan 2026-12-11: a backup unit beside blank units dropped the plant from primary power)
        var eff = {};
        plants().forEach(function (q) {
          var id = plantId(q) || q.pid, m = bkSet[id] = bkSet[id] || {}, e = eff[id] = eff[id] || {};
          (q.units || []).forEach(function (u) { var v = yesNo(u.backup); if (v) m[v] = true; if (u.gem_unit_id && !(u.gem_unit_id in e)) e[u.gem_unit_id] = v; });
        });
        plants().forEach(function (q) {
          var id = plantId(q) || q.pid, m = bkSet[id], e = eff[id];
          q.lines.concat(q.items).forEach(function (o) {
            backupMarks(o).forEach(function (v) { if (v) m[v] = true; });
            var v = yesNo((o.proposed_values || {})["Backup Power"]);
            if (v && o.gem_unit_id && o.gem_unit_id in e) e[o.gem_unit_id] = v;
            (o.units || []).forEach(function (u) { if (yesNo((u.fields || {})["Backup Power"]) !== "yes") m.rest = true; });
          });
        });
        Object.keys(eff).forEach(function (id) { var e = eff[id]; if (Object.keys(e).some(function (k) { return e[k] !== "yes"; })) bkSet[id].rest = true; });
      }
      var m = bkSet[plantId(p) || p.pid] || {};
      // a unit with Backup Power blank is a regular unit, so a backup unit beside blank or "no" units puts the plant under both (Dan 2026-12-11: such a plant dropped out of primary power)
      if (m.yes && (m.no || m.rest)) return ["dc", "other"];
      if (m.yes) return ["dc"];
      if (m.no) return ["other"];
      return [hasDataCenter(p) ? "dc" : "other"];
    }
    function dcMode(v) { return v === "1" || v === true ? "dc" : v === "dc" || v === "other" ? v : ""; }
    var DC_LABEL = {dc: "backup and emergency power", other: "primary power"};
    var DC_TIP = {dc: "engine or turbine fleets kept for outages: units marked Backup Power yes, and gas-fired data centers (QC/Country checklist row 39, US only) that do not say Backup Power no",
                  other: "plants that run as a main supply, whether to the grid, an industrial site or a data center: a data center whose generators are non-emergency (prime or bridge power, Backup Power no) is here"};
    var IRP_TIP = "findings from a utility integrated resource plan (IRP). Untick to hide them and see primary power without the plan records";
    function renderPlantType() {
      var box = $("f-dc");
      if (!box) return;
      var fs = FS(), q = fs.q.trim().toLowerCase(), mode = dcMode(fs.dc), was = box.querySelector("details"), open = was && was.open, n = {dc: 0, other: 0, irp: 0};
      plants().forEach(function (p) {
        var recs = p.lines.concat(p.items);
        if (recs.some(function (o) { return A.match(o, p, fs, "irp", q); }) && recs.some(function (o) { return o.irp; })) n.irp++;
        if (!recs.some(function (o) { return A.match(o, p, fs, "dc", q); })) return;
        backupSides(p).forEach(function (k) { n[k]++; });
      });
      // the IRP box sits under primary power: unticked, every record from a utility resource plan drops out (Baird 2026-12-15)
      var primaryOn = !mode || mode === "other";
      box.innerHTML = '<details class="cdrop"' + (open ? " open" : "") + '><summary' + tipAttrs("show backup and emergency power, primary power, or both") + '>plant type' + (mode ? ' <span class="n">1 of 2</span>' : "") + '</summary><div class="cmenu">' +
        ["dc", "other"].map(function (k) {
          return '<label class="check"' + tipAttrs(DC_TIP[k]) + '><input type="checkbox" value="' + k + '"' + (!mode || mode === k ? " checked" : "") + "> " + DC_LABEL[k] + " (" + plural(n[k], "card") + ")</label>" +
            (k === "other" ? '<label class="check sub"' + tipAttrs(IRP_TIP) + '><input type="checkbox" data-irp="1"' + (fs.noirp ? "" : " checked") + (primaryOn ? "" : " disabled") + "> IRP (" + plural(n.irp, "card") + ")</label>" : "");
        }).join("") + "</div></details>";
    }
    function captiveStats() {
      var s = {total: 0, open: 0};
      A.LINES.concat(A.ITEMS).forEach(function (o) {
        if (!isCaptive(o) || !A.counted(o)) return;
        s.total++;
        if (A.isOpen(o)) s.open++;
      });
      return s;
    }
    // ---- the queue tabs: suggestions | to check | new ----
    // the new tab holds every addition card, so it matches "new (in-dev)" and "new (other)" in the status menu: plants GEM does not track yet and new units proposed at a tracked plant (Baird 2026-10-29)
    // the section a card sits under in the left list; on the new tab, whether it carries a row to add
    function sectionOf(p) { return qtabOf(p) !== "new" ? cardKind(p) : p.lines.length ? "newrows" : "newleads"; }
    // the new tab's cards keep their slots in the dataset's order, but the ones with a row to add move ahead of the ones with only leads or questions
    function newRowsFirst(cs) {
      var slots = [], cards = [];
      cs.forEach(function (p, i) { p.lines = p.lines || []; p.items = p.items || []; if (qtabOf(p) === "new") { slots.push(i); cards.push(p); } });
      var sorted = cards.filter(function (p) { return p.lines.length; }).concat(cards.filter(function (p) { return !p.lines.length; }));
      slots.forEach(function (i, n) { cs[i] = sorted[n]; });
    }
    // a plant in development not updated this cycle (`to_check`, set by the dataset builder) sits on to check with its suggestions (Baird 2026-12-08)
    function qtabOf(p) { return byProposal(p) && !p.statewide ? "new" : noChanges(p) || p.to_check ? "check" : "suggestions"; }
    function setQtab(t) {
      QTAB = t;
      try { localStorage.setItem("review-qtab", t); } catch (e) { /* ignore */ }
    }
    // the new tab's two sub-tabs: cards with a row to add, and cards with only leads or questions
    function newSubOf(p) { return p.lines.length ? "rows" : "leads"; }
    function setNewSub(t) {
      NEWSUB = t;
      try { localStorage.setItem("review-newsub", t); } catch (e) { /* ignore */ }
    }
    // whether the left list shows a card: its tab is open and, on the new tab, its sub-tab too
    function inQueue(p) { return qtabOf(p) === QTAB && (QTAB !== "new" || newSubOf(p) === NEWSUB); }
    // the tab buttons with how many cards each would list under the current filters, and how many of them are still open
    function renderQtabs() {
      var box = $("qtabs");
      if (!box) return;
      var all = plants(), c = {suggestions: {n: 0, open: 0}, check: {n: 0, open: 0}, new: {n: 0, open: 0}}, sub = {rows: {n: 0, open: 0}, leads: {n: 0, open: 0}};
      S.visible.forEach(function (i) {
        var p = all[i], done = A.cardDone(p), t = c[qtabOf(p)];
        if (A.hideDoneOn() && done && i !== S.pin) return;
        t.n++;
        if (!done) t.open++;
        if (qtabOf(p) === "new") { var u = sub[newSubOf(p)]; u.n++; if (!done) u.open++; }
      });
      var tip = {suggestions: "plants GEM tracks with proposed edits, questions or owners to create, then the watch list",
                 new: "plants GEM does not track yet that the batch proposes adding, and new units proposed at plants GEM already tracks",
                 check: "plants the batch proposed nothing for, and plants in development not updated this cycle with their suggestions: look each one over, set its Last Updated and Research status in the database, then mark it checked"};
      box.innerHTML = [["suggestions", "suggestions"], ["check", "to check"], ["new", "new"]].map(function (t) {
        var k = c[t[0]];
        return '<button type="button" role="tab" data-qtab="' + t[0] + '" aria-selected="' + (QTAB === t[0]) + '"' + tipAttrs(tip[t[0]] + ". " + k.open + " of the " + k.n + " listed still open") + ">" +
          t[1] + ' <span class="n">' + k.n + "</span></button>";
      }).join("");
      // the row under the tabs holds only the copy batch button: the tabs carry the counts (Baird 2026-12-28). On the new tab it shows
      // only over the cards with a row to add: a lead or a question is nothing to type in (Baird 2026-12-24)
      if ($("qhead")) $("qhead").hidden = (QTAB === "new" && NEWSUB !== "rows") || VIEW === "checklist";
      var sbox = $("qsubs");
      if (!sbox) return;
      sbox.hidden = QTAB !== "new";
      sbox.innerHTML = [["rows", "new plants and units", SECTION_TIP.newrows], ["leads", "leads and questions", SECTION_TIP.newleads]].map(function (t) {
        var k = sub[t[0]];
        return '<button type="button" role="tab" data-qsub="' + t[0] + '" aria-selected="' + (NEWSUB === t[0]) + '"' + tipAttrs(t[2] + ". " + k.open + " of the " + k.n + " listed still open") + ">" +
          t[1] + ' <span class="n">' + k.n + "</span></button>";
      }).join("");
    }
    // the first card the open tab lists: a card the list leaves out (hide done: every row on it decided) is never opened from a tab, so a tab that counts 0 shows its note (Baird 2026-12-11)
    function firstInQueue() { return S.visible.filter(function (i) { return inQueue(plants()[i]) && !A.queueHides(i); })[0]; }
    function onQtabClick(e) {
      var b = e.target.closest("button[data-qtab]");
      if (!b) return;
      if (b.getAttribute("data-qtab") === QTAB && (A.S.pipe < 0 || !A.queueHides(A.S.pipe))) return;    // the open tab clicked again: only when its open card is one the list leaves out
      setQtab(b.getAttribute("data-qtab"));
      // an empty sub-tab gives way to the other one when that has cards
      if (QTAB === "new" && firstInQueue() == null) { setNewSub(NEWSUB === "rows" ? "leads" : "rows"); if (firstInQueue() == null) setNewSub("rows"); }
      var first = firstInQueue();
      if (first != null) A.selectPipe(first);
      else { EMPTY_OPEN = true; A.S.panel = null; A.S.pipe = -1; A.S.line = -1; A.renderQueue(); A.renderCard(); }       // an empty tab shows its note, not the card of the tab before
      $("pipes").scrollTop = 0;
    }
    function onQsubClick(e) {
      var b = e.target.closest("button[data-qsub]");
      if (!b) return;
      if (b.getAttribute("data-qsub") === NEWSUB && (A.S.pipe < 0 || !A.queueHides(A.S.pipe))) return;
      setNewSub(b.getAttribute("data-qsub"));
      var first = firstInQueue();
      if (first != null) A.selectPipe(first);
      else { EMPTY_OPEN = true; A.S.panel = null; A.S.pipe = -1; A.S.line = -1; A.renderQueue(); A.renderCard(); }       // an empty tab shows its note, not the card of the tab before
      $("pipes").scrollTop = 0;
    }
    function setView(v) {
      if (v !== "plants" && v !== "checklist") return;
      VIEW = v;
      try { localStorage.setItem("review-view", v); } catch (e) { /* ignore */ }
      var pm = $("pane-mode");
      if (pm) Array.prototype.forEach.call(pm.querySelectorAll("button[data-view]"), function (b) {
        b.setAttribute("aria-selected", String(b.getAttribute("data-view") === v));
      });
      A.renderQueue();
    }
    // the left pane in checklist mode: one row per QC/Country checklist group with how much of it is still open; a click filters the plants to that group. A group with nothing open gets a check mark.
    function renderChecklist() {
      var gs = groupStats(), h = [], closeout = S.panel === "closeout", cs = captiveStats();
      if (cs.total) {
        h.push('<li data-captive="1" class="grp captive' + (FS().captive ? " sel" : "") + (!cs.open ? " done" : "") + '"' +
          tipAttrs("captive power, rows " + CAPTIVE_ROWS.join(", ") + ": captive plants at LNG terminals (rows 6 and 44) and gas-fired data centers (row 39, US only). Click to list them together") + ">" +
          '<div class="pname">' + (!cs.open ? "✓ " : "") + 'captive power</div><div class="pmeta"><span class="grow">rows ' + CAPTIVE_ROWS.join(", ") + "</span>" +
          (cs.open ? '<span class="n todo">' + cs.open + " open of " + cs.total + "</span>" : '<span class="n">' + cs.total + " &middot; done</span>") + "</div></li>");
      }
      (D().groups || []).forEach(function (g) {
        var gid = String(g.id), s = gs[gid] || {total: 0, open: 0, rows: {}};
        if (A.hideDoneOn() && s.total && !s.open && !g.panel && FS().group !== gid) return;
        var rows = (g.rows || []).filter(function (r) { return s.rows[r.row]; }).map(function (r) {
          var rs = s.rows[r.row];
          return '<span class="grow-row' + (rs.open ? "" : " done") + '"' + tipAttrs("checklist row " + r.row + ": " + r.label + (r.optional ? " (optional)" : "")) + ">" +
            (rs.open ? "" : "✓ ") + "row " + r.row + " <span class=\"n\">" + (rs.open ? rs.open + " open" : rs.total) + "</span></span>";
        });
        var badge = g.panel ? '<span class="n">' + (closeout ? "open" : "click to open the panel") + "</span>" :
          !s.total ? '<span class="n">nothing staged</span>' :
          s.open ? '<span class="n todo">' + s.open + " open of " + s.total + "</span>" : '<span class="n">' + s.total + " &middot; done</span>";
        h.push('<li data-g="' + esc(gid) + '" class="grp' + (FS().group === gid || (g.panel && closeout) ? " sel" : "") + (s.total && !s.open ? " done" : "") + '">' +
          '<div class="pname">' + (s.total && !s.open ? "✓ " : "") + esc((g.id === "other" ? "" : g.id + ". ") + g.label) + "</div>" +
          '<div class="pmeta"><span class="grow">' + esc(g.blurb || "") + '</span>' + badge + "</div>" +
          (rows.length ? '<div class="grows">' + rows.join(" ") + "</div>" : "") + "</li>");
      });
      $("pipes").innerHTML = h.join("");
    }
    // a click on the captive power chip: filter to its rows, decided or not, and show the plants
    function selectCaptive() {
      FS().captive = !FS().captive;
      if (FS().captive) FS().decision = "";
      A.changed();
      setView("plants");
    }
    // a click on a checklist group: filter the plants to it and show them
    function selectGroup(gid) {
      var g = (D().groups || []).filter(function (x) { return String(x.id) === gid; })[0];
      if (g && g.panel) {
        // the close-out group is not a filter: it opens a panel in the card pane that gathers what the end-of-state checklist rows need (units to mark, a summary draft, the sheets to update)
        S.panel = S.panel === "closeout" ? null : "closeout";
        S.line = -1;
        A.renderQueue(); A.renderCard();
        return;
      }
      FS().group = FS().group === gid ? "" : gid;
      FS().decision = "";                 // a group lists everything in it, decided or not
      A.changed();
      setView("plants");
    }

    // ---- line pieces ----
    // a plant-wide line: the same value lands on every unit row of the plant
    function siblingRow(l) {
      var ids = l.sibling_unit_ids || [];
      if (!ids.length) return "";
      var p = plants()[l._p], sc = l.sibling_current || {};
      var txt = ids.map(function (id) {
        var u = unitOf(p, id), nm = u && u.unit_name ? u.unit_name : id;
        var v = sc[id];
        if (v && typeof v === "object") {
          var has = !blankv(v.Latitude) && !blankv(v.Longitude);
          return nm + (has ? " (now " + v.Latitude + ", " + v.Longitude + (blankv(v["Location accuracy"]) ? "" : ", " + v["Location accuracy"]) + ")" : " (blank now)");
        }
        return nm + (blankv(v) ? " (blank now)" : " (now " + v + ")");
      }).join(", ");
      return '<tr class="note"><td></td><td colspan="3"><div class="faint">the same edit lands on the other unit rows of this plant: ' + esc(txt) + "</div></td></tr>";
    }
    // ---- location block: two satellite patches (Esri World Imagery, zoom 16, a 2 by 2 grid of tiles) with a crosshair ----
    var ESRI_TILE = window.ReviewGeo.BASEMAPS.satellite.url;     // the shared basemaps and tile math (review_core/web/geo.js)
    var ESRI_ATTRIBUTION = "Imagery: Esri, Maxar, Earthstar Geographics, and the GIS User Community";
    var LOC_ZOOM = 16;
    var METHOD_WORDS = {address: "placed from an address", site_reference: "placed from a site reference in a document",
                        dataset: "taken from a dataset point", map: "georeferenced from a map in a document",
                        imagery: "placed from the satellite picture of the plant"};
    var tileXY = window.ReviewGeo.tileXY;
    function locPoint(pt) { return pt && typeof pt.lat === "number" && typeof pt.lon === "number"; }
    function locPane(title, pt) {
      var h = '<div class="pane"><div class="ttl">' + esc(title) + "</div>";
      if (!locPoint(pt)) return h + '<div class="nopt">no coordinate in GEM yet</div></div>';
      var t = tileXY(pt.lat, pt.lon, LOC_ZOOM), x0 = Math.floor(t.x - 0.5), y0 = Math.floor(t.y - 0.5), imgs = "";
      for (var dy = 0; dy < 2; dy++) {
        for (var dx = 0; dx < 2; dx++) {
          var u = ESRI_TILE.replace("{z}", LOC_ZOOM).replace("{y}", y0 + dy).replace("{x}", x0 + dx);
          // tiles embedded at build time (an artifact page cannot load images from other hosts)
          if (pt.tiles && pt.tiles.uris && pt.tiles.x0 === x0 && pt.tiles.y0 === y0) u = pt.tiles.uris[dy * 2 + dx];
          imgs += '<img loading="lazy" alt="" src="' + esc(u) + '" style="left:' + (dx * 50) + "%;top:" + (dy * 50) + '%">';
        }
      }
      var cx = (t.x - x0) / 2 * 100, cy = (t.y - y0) / 2 * 100;
      h += '<div class="tiles">' + imgs + '<span class="cross h" style="left:' + cx.toFixed(2) + "%;top:" + cy.toFixed(2) + '%"></span>' +
        '<span class="cross v" style="left:' + cx.toFixed(2) + "%;top:" + cy.toFixed(2) + '%"></span></div>';
      h += '<div class="coord">' + esc(pt.lat.toFixed(5) + ", " + pt.lon.toFixed(5)) + (pt.accuracy ? " (" + esc(pt.accuracy) + ")" : "");
      if (pt.satellite) h += ' <a href="' + esc(pt.satellite) + '" target="_blank" rel="noopener">satellite</a>';
      if (pt.pin) h += ' <a href="' + esc(pt.pin) + '" target="_blank" rel="noopener">pin</a>';
      return h + "</div></div>";
    }
    function movedText(m) {
      if (m == null || m === "") return "GEM had no point";
      m = Number(m);
      return "moved " + (m >= 1000 ? (m / 1000).toFixed(1) + " km" : Math.round(m) + " m");
    }
    function locationBlock(loc) {
      var cur = loc.current || {}, pro = loc.proposed || {};
      var cap = [METHOD_WORDS[loc.method] || loc.method, movedText(loc.moved_m)];
      if (cur.accuracy && pro.accuracy && cur.accuracy !== pro.accuracy) cap.push(cur.accuracy + " to " + pro.accuracy);
      else if (pro.accuracy) cap.push(pro.accuracy);
      var h = '<div class="loc"><div class="panes">' + locPane("now", cur) + locPane("proposed", pro) + "</div>" +
        '<div class="cap">' + cap.filter(Boolean).map(esc).join(", ") + "</div>" +
        '<div class="attr">' + esc(ESRI_ATTRIBUTION) + "</div>";
      // the saved map render is an artifact asset ({role, caption, asset, url, path, width, height}; review_core/assets.py), drawn by the shared image block:
      // the loopback server's /asset/ copy, the upload's url on the artifact page, or "image not uploaded" while that page has none (click opens it full size)
      var img = loc.image;
      if (typeof img === "string") img = img ? {url: img, caption: "saved map render"} : null;   // an older dataset's bare repo path
      if (img) {
        h += '<div class="mapimg">' + window.ReviewGeo.imageBlock([img]);
        var cps = loc.control_points || [];
        if (cps.length) {
          h += '<table class="cpts"><tr><th>feature</th><th>pixel</th><th>lat, lon</th></tr>' + cps.map(function (c) {
            var px = c.px || [];
            return "<tr><td>" + esc(c.feature || "") + "</td><td>" + esc(px.join(", ")) + "</td><td>" + esc(typeof c.lat === "number" && typeof c.lon === "number" ? c.lat.toFixed(5) + ", " + c.lon.toFixed(5) : "") + "</td></tr>";
          }).join("") + "</table>";
        }
        if (loc.fit_m != null) h += '<div class="attr">fit error ' + esc(loc.fit_m) + " m</div>";
        h += "</div>";
      }
      return h + "</div>";
    }
    // engine counts on a card: the total capacity, the number of engines and the capacity per engine sit together at the top of the value list
    var CAP_GROUP = ["Capacity (MW)", "Number Of Engines", "Capacity Per Engine"];
    function hasEngines(cols) { return cols.indexOf("Number Of Engines") >= 0 || cols.indexOf("Capacity Per Engine") >= 0; }
    function capFirst(cols) {
      if (!hasEngines(cols)) return cols;
      return CAP_GROUP.filter(function (c) { return cols.indexOf(c) >= 0; }).concat(cols.filter(function (c) { return CAP_GROUP.indexOf(c) < 0; }));
    }
    // an edit card's value rows in that order; when the line sets engine fields but not the total, the unit's current total shows as an unchanged row beside them
    function editValueRows(l) {
      var pv = l.proposed_values || {}, curv = l.current || {}, cols = Object.keys(pv);
      if (!cols.length || !hasEngines(cols)) return A.valueRows(l);
      if (cols.indexOf("Capacity (MW)") < 0 && !blankv(curv["Capacity (MW)"])) cols.push("Capacity (MW)");
      return capFirst(cols).map(function (c) {
        if (!(c in pv) && blankv(curv[c])) return "";
        return A.valueRow(c, curv[c], c in pv ? pv[c] : curv[c], l.reverified, l);
      }).join("");
    }
    // the fields a reviewer always sees on a new row, filled or not, at the top of its table: capacity, owner, start year and
    // turbine or engine maker; one the research did not find reads "Not found" in light red (Dan O'Beirne 2026-12-21)
    var KEY_CAP = {label: "Capacity (MW)", cols: ["Capacity (MW)"]}, KEY_OWNER = {label: "Owner(s)", cols: ["Owner(s)"]},
        KEY_EQUIP = {label: "Equipment Manufacturer/Model", cols: ["Equipment Manufacturer/Model"]};
    // the start year to look for by status: a unit in development has a scheduled start year, an operating, mothballed or retired
    // one an operating milestone; a shelved or cancelled unit never gets a start year in GEM, so it is not asked for
    function startKey(status) {
      var k = statusKey(status);
      if (/^(shelved|cancelled)/.test(k)) return null;
      if (DEV_STATUS.indexOf(k) >= 0) return {label: "Start year (scheduled)", cols: ["Start year"]};
      if (k) return {label: "Start year (operating milestone)", cols: ["Milestone: operating", "Start year"]};
      return {label: "Start year", cols: ["Start year", "Milestone: operating"]};
    }
    // the key fields of one table: on a new plant with unit rows the owner sits with the plant fields and the rest with each unit;
    // a key filled one level up (the plant's own capacity, say) shows there and is not asked for again
    function newRowKeys(l, vals, isUnit, plantVals) {
      var units = l.units || [], status = vals.Status || (plantVals || {}).Status;
      var keys = units.length && !isUnit ? [KEY_OWNER] : units.length ? [KEY_CAP, startKey(status), KEY_EQUIP] :
        [KEY_CAP, KEY_OWNER, startKey(status || (units[0] && units[0].fields && units[0].fields.Status)), KEY_EQUIP];
      return keys.filter(Boolean).map(function (k) {
        var up = isUnit && k.cols.some(function (c) { return !blankv((plantVals || {})[c]); });
        var down = !isUnit && units.some(function (u) { return k.cols.some(function (c) { return !blankv((u.fields || {})[c]); }); });
        return up || down ? null : k;
      }).filter(Boolean);
    }
    // a long Status Detail shows its first lines, and opens to the full text
    var CLIP_AT = 140;
    function clipText(c, v) {
      v = String(v);
      if (c !== "Status Detail" || v.length <= CLIP_AT + 40) return esc(v);
      var cut = v.slice(0, CLIP_AT).replace(/\s+\S*$/, "");
      return '<details class="clip"><summary><span class="pre">' + esc(cut) + '&hellip; </span><span class="more">show all</span></summary>' +
        '<div class="full">' + esc(v) + "</div></details>";
    }
    // the data points of a new row: the key fields first (filled or "Not found"), then every other filled field, each with a copy button
    // and, beside it, the source tags of the links behind that field (block: the plant or unit block whose refs_for and field_ref_cols
    // say which links back which field; keys: from newRowKeys; known: values the database already holds, such as a new unit's plant owners)
    function newRowTable(vals, block, l, keys, known) {
      vals = vals || {}; keys = keys || []; known = known || {};
      var withSrc = !!(block && block.refs_for);
      function row(c) {
        var src = withSrc ? '<td class="s">' + A.fieldSources(c, {_p: l._p, refs_for: block.refs_for, field_ref_cols: block.field_ref_cols,
          verifications: l.verifications, columns: Object.keys(vals), proposed_refs: []}, []) + "</td>" : "";
        return "<tr><td>" + esc(c) + "</td><td>" + clipText(c, vals[c]) + A.copyBtn(vals[c]) + "</td>" + src + "</tr>";
      }
      var done = {}, tr = [];
      keys.forEach(function (k) {
        var have = k.cols.filter(function (c) { return !blankv(vals[c]); });
        if (k === KEY_CAP) have = have.length ? capFirst(Object.keys(vals)).filter(function (c) { return CAP_GROUP.indexOf(c) >= 0 && !blankv(vals[c]); }) : [];
        if (have.length) { have.forEach(function (c) { done[c] = true; tr.push(row(c)); }); return; }
        var kn = k.cols.map(function (c) { return known[c]; }).filter(function (v) { return !blankv(v); })[0];
        tr.push('<tr class="keyrow"><td>' + esc(k.label) + "</td><td>" + (kn ? '<span class="faint">already in the database: ' + esc(kn) + "</span>" :
          '<span class="notfound"' + tipAttrs("the research did not find this value; the researcher notes say what was searched") + ">Not found</span>") + "</td>" + (withSrc ? '<td class="s"></td>' : "") + "</tr>");
      });
      capFirst(Object.keys(vals)).forEach(function (c) { if (!done[c] && !blankv(vals[c])) tr.push(row(c)); });
      return tr.length ? '<table class="rowdata' + (withSrc ? " withsrc" : "") + '">' + tr.join("") + "</table>" : "";
    }
    // a block's source links in one sources table right under its data points: the plant's under the plant fields, each unit's under that unit's fields
    function newRowRefs(refs, l) {
      return A.sourcesTable(Object.keys(refs || {}).map(function (c) { return [c, A.asList(refs[c])]; }), function (u) { return A.vmark(u, l); });
    }
    function newRowBody(l) {
      var units = l.units || [];
      // the title already says new unit or new plant; a new plant that brings unit rows gets one line saying one call covers them all
      var h = newUnit(l) || !units.length ? "" :
        '<div class="faint">A plant GEM does not track yet, with ' + units.length + " unit row" + (units.length === 1 ? "" : "s") + " to add under it. One call covers the plant and its units.</div>";
      // a dataset with per-field sources (refs_for) puts them beside each value; an older one keeps the sources table under the values
      h += bffNewRow(l);
      var pv = l.proposed_values || {}, pkeys = newRowKeys(l, pv, false);
      h += l.refs_for ? newRowTable(pv, l, l, pkeys, l.plant_current) : newRowTable(pv, null, l, pkeys, l.plant_current) + newRowRefs(l.refs_by_col, l);
      // a new plant's unit rows: each one its own small table under the plant fields, with that unit's sources right under it
      units.forEach(function (u) {
        h += '<div class="row1 newunit"><span class="col">unit ' + esc(u.unit_name || "(unnamed)") + "</span></div>" +
          (u.refs_for ? newRowTable(u.fields, u, l, newRowKeys(l, u.fields || {}, true, pv)) : newRowTable(u.fields, null, l, newRowKeys(l, u.fields || {}, true, pv)) + newRowRefs(u.refs_by_col, l));
        if (u.action) h += '<div class="dtxt"><span class="k">what to change</span>' + linkText(u.action) + "</div>";
        if (u.notes) h += '<div class="dtxt"><span class="k">researcher notes</span>' + linkText(u.notes) + "</div>";
      });
      return h;
    }
    // the IRP box state of the unit a line or item sits on: "yes" / "no" / "" (unknown or no unit)
    function irpBoxOf(o) {
      var p = plants()[o._p], u = p && o.gem_unit_id ? unitOf(p, o.gem_unit_id) : null;
      return u ? (u.irp_box || "") : "";
    }
    // the chip on a new row with a source link that was not found stating a value (url_verifier.py at staging); none when they all do. The marks in the row's table show each link
    function readinessChip(l) {
      var urls = A.asList(l.proposed_refs), v = l.verifications || {}, n = urls.length;
      var k = urls.filter(function (u) { return v[u] && v[u].contains_value; }).length;
      var links = n + " source link" + (n === 1 ? "" : "s");
      if (!n) return chip("no source link", "single", "this row cites no source link: read the researcher notes before accepting");
      if (!k) return chip("no source verified", "single", "none of the " + links + " on this row was checked to state its value: read the sources before accepting");
      if (k === n) return "";
      return chip(k + " of " + n + " sources verified", "single",
        k + " of the " + links + " on this row loaded and states a value on the page. The marks in the table below show each link's checks");
    }

    // a plant's lines sit under unit headings when it has several units, or both plant-wide and unit lines
    function grouped(p) {
      return !!p && (p.units.length > 1 || p.lines.some(function (l) { return lineUnit(l) === ""; }) && p.lines.some(function (l) { return lineUnit(l) !== ""; }));
    }
    // a new plant's row names the plant only when the card head does not already say that name
    function newPlantTitle(l, name) {
      var p = plants()[l._p];
      return p && p.name === name ? "New plant" : "New plant: " + name;
    }
    // the word beside a decided "checked" line's title; every other line uses the shared ones (app.js decidedChip)
    function decidedText(l) {
      if (l.kind !== "checked") return null;   // the shared words
      var d = cur(l);
      return d === "accept" || preChecked(l) ? "\u2713 checked" : d === "hold" ? "held for later" : "";
    }

    // the tag on an add that nothing but a grid operator's queue stands behind (review_data.py queue_only, Baird 2026-12-24)
    var QUEUE_TIP = "the only source is a grid operator's interconnection queue, or a page that copies one. No news story, permit, filing or company page was found for this project";
    function queueOnlyChip() { return chip("queue only, no other source", "queueonly", QUEUE_TIP); }
    function queueOnlyCard(p) { return (p.lines || []).some(function (l) { return l.kind === "new_row" && l.queue_only; }); }

    // a change that names a company close to one GEM has: Claude in Chrome asks before it uses or creates one (scripts/owner_check.py).
    // A company that is simply new is created without a question, so it carries no chip; the run dialog names it
    function ownerChips(l) {
      return ownersOf([l]).filter(function (o) { return o.check && o.check.act === "ask"; }).map(function (o) {
        return chip("possible duplicate company", "oo", o.name + ": " + o.check.why + ": " + entityList(o.check.near) + ". Claude in Chrome asks you before it uses or creates one");
      });
    }

    // the plant's current unit statuses and capacity for the card header: "operating 2, retired 1" and "450 MW" (units with no capacity in the export are left out of the sum)
    function unitStatusText(p) {
      var by = {}, order = [];
      (p.units || []).forEach(function (u) { var s = statusBase(u.status); if (!s) return; if (!(s in by)) { by[s] = 0; order.push(s); } by[s]++; });
      return order.length ? esc("status: " + order.map(function (s) { return s + (p.units.length > 1 ? " " + by[s] : ""); }).join(", ")) : "";
    }
    function unitCapacityText(p) {
      var n = 0, any = false;
      (p.units || []).forEach(function (u) { var v = parseFloat(String(u.capacity || "").replace(/,/g, "")); if (isFinite(v)) { n += v; any = true; } });
      return any ? esc(String(Math.round(n * 10) / 10).replace(/\B(?=(\d{3})+(?!\d))/g, ",") + " MW") : "";
    }
    // the latest Last Updated date over the plant's units, as the export shows it (an ISO date, so the largest string is the latest)
    function lastUpdatedText(p) {
      var best = "";
      (p.units || []).forEach(function (u) { var v = String(u.last_updated || "").trim(); if (v > best) best = v; });
      return best ? esc("last updated " + best) : "";
    }
    // a plant card with no suggested changes: its one line is the "checked" line
    // a "new units at" card: its new unit rows, its leads (watch items) and its questions on whether something is new
    function addCount(p, sep, unitWord) {
      var leads = p.items.filter(function (it) { return it.kind === "monitor"; }).length, qs = p.items.length - leads;
      var parts = [];
      if (p.lines.length || (!leads && !qs)) parts.push(plural(p.lines.length, unitWord || "new unit"));
      if (leads) parts.push(plural(leads, "lead"));
      if (qs) parts.push(plural(qs, "question"));
      return parts.join(sep);
    }
    function noChanges(p) { return !!p.no_changes || (cardKind(p) === "plant" && p.lines.length > 0 && p.lines.every(function (l) { return l.kind === "checked"; })); }
    // a no-change plant whose every unit shows a Last Updated on or after the cycle start (`checked_in_db`, set by the dataset builder):
    // someone already checked it in the database this cycle, so its line is done (grayed, out of the counts) until a person calls it
    function preChecked(l) { return l.kind === "checked" && !!l.checked_in_db && !cur(l); }
    // a tracked plant counts as checked when every change on it has a call other than hold (a no-change plant: its line is marked checked, here or in the database)
    // a plant with a to check card for its units in development with nothing suggested counts once that card is marked too
    function cardChecked(p) { return p.lines.length > 0 && p.lines.every(function (l) { var d = cur(l); return preChecked(l) || (d && d !== "hold"); }); }
    function plantChecked(p) {
      var at = !p.check_of && BY_PLANT[plantId(p)], ck = at && at.check != null ? plants()[at.check] : null;
      return cardChecked(p) && (!ck || cardChecked(ck));
    }
    // the "checked" line on a to check card that also carries suggestions
    function checkLineOf(p) { return p.lines.filter(function (l) { return l.kind === "checked"; })[0]; }
    function withSuggestions(l) { var p = l.kind === "checked" && l._p != null ? plants()[l._p] : null; return !!(p && p.to_check && !noChanges(p)); }
    // one per plant: a plant's to check card counts with its plant card (plantChecked)
    function trackedPlants() { return plants().filter(function (p) { return cardKind(p) === "plant" && !p.statewide && !untracked(p) && !p.check_of; }); }
    // the body of a "checked" line: what to do, then every unit of the plant with its research bookkeeping as the export shows it
    function checkedBody(l) {
      var p = plants()[l._p], units = p.units || [];
      var n = (p.items || []).length;
      // check_units (set by the dataset builder): the units in development not updated this cycle, highlighted in the table (Baird 2026-12-10)
      var due = l.check_units || null, dueN = due ? due.length : 0;
      var h = '<p class="checked-say">' + (withSuggestions(l) ? "This plant is in development and no unit was updated this cycle. Decide its suggestions." :
        p.check_of ? "The research batch has suggestions for other units of this plant (open plant edits above), but none for the " + (dueN === 1 ? "highlighted unit" : "highlighted units") + ", which " + (dueN === 1 ? "is" : "are") + " in development and not updated this cycle." :
        "The research batch proposed no change for this plant." + (n ? " It did leave " + (n === 1 ? "a note" : n + " notes") + " below, which may need a fix by hand." : "")) +
        " Look " + (dueN ? (dueN === 1 ? "the highlighted unit" : "the highlighted units") : "it") + " over, set Last Updated and Research status in the database, then mark it checked here. Hold it for later if you want to come back to it.</p>";
      if (!units.length) return h + '<p class="muted">The export lists no unit for this plant.</p>';
      // the rows sit in status groups: the in-development statuses first (announced to shelved, in that order), then the rest alphabetically, each group in export order.
      // Only the units in development need their bookkeeping set; the others (operating, retired and so on) are grayed out
      var sorted = unitsByStatus(units), other = sorted.filter(function (u) { return !isDev(u.status); }).length;
      // the table sits in a box that scrolls sideways when the window is narrow, so its columns keep their widths instead of crushing into each other
      h += '<div class="units-wrap"><table class="pair units"><tr><th>unit</th><th>status</th><th>capacity (MW)</th><th>last updated</th><th>researcher</th><th>research status</th></tr>' +
        sorted.map(function (u) {
          var cls = due ? (due.indexOf(u.gem_unit_id) >= 0 ? "due" : "other") : isDev(u.status) ? "" : "other";
          return "<tr" + (cls ? ' class="' + cls + '"' : "") + "><td>" + esc(unitText(u)) + "</td><td>" + esc(u.status || "") + "</td><td>" + esc(u.capacity || "") + "</td><td>" + esc(u.last_updated || "") + "</td><td>" + esc(u.researcher || "") + "</td><td>" + esc(u.research_status || "") + "</td></tr>";
        }).join("") + "</table></div>";
      if (due && dueN) h += '<p class="muted units-say">' + (dueN === 1 ? "The highlighted unit needs" : "The highlighted units need") + " its Last Updated and Research status set. The grayed rows do not: they are not in development, already updated this cycle, or carry suggestions on the plant edits card.</p>";
      else if (other) h += '<p class="muted units-say">' + (other === units.length ? "No unit here is in development, so none needs its Last Updated or Research status set." : "The grayed rows are not in development (operating, retired, mothballed and so on) and do not need their Last Updated or Research status set.") + "</p>";
      return h;
    }
    // the units in status order: the five in-development statuses first, in their fixed order, then the other statuses alphabetically; within a status, as the export lists them
    function unitsByStatus(units) {
      function rank(u) { var i = DEV_STATUS.indexOf(statusKey(u.status)); return i >= 0 ? i : DEV_STATUS.length; }
      return units.map(function (u, i) { return {u: u, i: i}; }).sort(function (a, b) {
        var d = rank(a.u) - rank(b.u);
        if (!d && rank(a.u) === DEV_STATUS.length) d = statusBase(a.u.status).toLowerCase().localeCompare(statusBase(b.u.status).toLowerCase());
        return d || a.i - b.i;
      }).map(function (x) { return x.u; });
    }

    // ---- items ----
    function concernHead(it) {
      var t = String(it.concern_type || "concern");
      if (CONCERN_ISSUE[t]) return CONCERN_ISSUE[t];
      // a column name: "Capacity (MW): a question about this value"
      return /^[A-Z]/.test(t) ? t + ": a question about this value" : t.replace(/_/g, " ");
    }

    // ---- old ask-the-PM flag records (the flag was taken off the page 2026-12-08; records already in a log are read and ignored) ----
    // an ask-the-PM flag: key "pm::<line or item key>", or "pm::<dir>::plant:<pid>" for a whole plant
    function applyFlagRecord(r) {
      var key = String(r.key || "").replace(/^pm::/, ""), o = A.LINE_BY_KEY[key] || A.ITEM_BY_KEY[key];
      if (!o && r.kind === "plant") plants().forEach(function (p) { if (p.pid === r.pid && (!r.dir || p.dir === r.dir)) o = p; });
      if (!o) return;
      o.pm_flag = !!r.on && !r.undecided;
      o.pm_note = o.pm_flag ? (r.note || "") : "";
      o.pm_by = o.pm_flag ? r.reviewer : null;
    }
    // ---- close-out panel (checklist group 9) ----
    // Not one plant: what the end-of-state rows of the QC/Country checklist need, computed from the decisions made so far. Nothing here is saved; it is read off the page and typed into the sheets.
    function closeoutHtml() {
      var data = D(), LINES = A.LINES, ITEMS = A.ITEMS, dstate = A.dstate;
      var links = data.links || {}, us = !!data.us, scope = data.scope || {}, where = (scope.states || []).join(", ") || scope.country || "";
      var quarter = scope.quarter || "";
      function link(key, fallback) {
        var l = links[key];
        return l && l.url ? '<a href="' + esc(l.url) + '" target="_blank" rel="noopener">' + esc(l.label) + " ↗</a>" : esc(fallback || (l && l.label) || key);
      }
      function row(n) { return '<span class="rown"' + tipAttrs("QC/Country checklist row " + n + (ROW_LABEL[n] ? ": " + ROW_LABEL[n] : "")) + ">row " + n + "</span>"; }
      function plantOf(o) { return plants()[o._p]; }
      // units: every unit a staged change touches, by what its decisions add up to
      var units = {updated: [], open: [], none: []}, itemsOnly = [], seen = {};
      plants().forEach(function (p) {
        if (p.statewide || untracked(p)) return;
        // a plant with a watch card or an addition card but no edits card: items only, listed once per plant
        if (!p.lines.length && p.items.length) {
          var id = plantId(p);
          if (!BY_PLANT[id] || BY_PLANT[id].plant == null) { if (!seen[id]) { seen[id] = 1; itemsOnly.push(p); } }
          return;
        }
        p.units.forEach(function (u) {
          var ls = p.lines.filter(function (l) { return lineUnit(l) === u.gem_unit_id || (lineUnit(l) === "" && l.kind === "plant"); });
          if (!ls.length) return;
          var acc = ls.some(function (l) { return cur(l) === "accept"; });
          var open = ls.some(function (l) { var d = cur(l); return !d || d === "hold" || d === "suggest"; });
          var entry = {p: p, u: u, n: ls.length, nAcc: ls.filter(function (l) { return cur(l) === "accept"; }).length};
          (acc ? units.updated : open ? units.open : units.none).push(entry);
        });
      });
      function unitLine(e) { return esc(e.p.name) + " · " + esc(unitText(e.u)) + ' <span class="n">(' + e.nAcc + " of " + e.n + " accepted)</span>"; }
      function unitText2(e) { return e.p.name + "\t" + (e.u.unit_name || "") + "\t" + e.u.gem_unit_id; }
      function unitList(title, list, say) {
        if (!list.length) return "";
        return '<details class="colist"' + (list.length <= 12 ? " open" : "") + "><summary>" + esc(title) + ' <span class="n">(' + list.length + ")</span></summary><p class=\"muted\">" + esc(say) + "</p><ul>" +
          list.map(function (e) { return "<li>" + unitLine(e) + "</li>"; }).join("") + "</ul></details>";
      }
      function plantList(title, list, say) {
        if (!list.length) return "";
        return '<details class="colist"' + (list.length <= 12 ? " open" : "") + "><summary>" + esc(title) + ' <span class="n">(' + list.length + ")</span></summary><p class=\"muted\">" + esc(say) + "</p><ul>" +
          list.map(function (p) { return "<li>" + esc(p.name) + ' <span class="n">(' + plural(p.units.length, "unit") + (lastUpdatedText(p) ? ", " + lastUpdatedText(p) : "") + ")</span></li>"; }).join("") + "</ul></details>";
      }
      // the numbers behind the summary draft
      var c = {accept: 0, hold: 0, reject: 0, suggest: 0, undecided: 0};
      LINES.forEach(function (l) { c[dstate(l)]++; });
      var statusAcc = LINES.filter(function (l) { return l.column === "Status" && cur(l) === "accept" && l.kind !== "reverified"; });
      var newRows = LINES.filter(function (l) { return l.kind === "new_row" && cur(l) === "accept"; });
      var watchNew = ITEMS.filter(function (it) { return it.kind === "monitor" && it.monitor_kind === "new_to_tracker"; });
      var watchOld = ITEMS.filter(function (it) { return it.kind === "monitor" && it.monitor_kind !== "new_to_tracker" && !isLead(it); });
      var leads = ITEMS.filter(isLead);
      var promote = ITEMS.filter(function (it) { return it.kind === "monitor" && it.call === "add_to_database"; });
      var moreResearch = ITEMS.filter(function (it) { return it.kind === "monitor" && it.call === "research_further"; });
      var toSheet = ITEMS.filter(function (it) { return it.kind === "monitor" && it.call === "possible_updates"; });
      var held = ITEMS.filter(function (it) { return it.kind === "monitor" && it.call === "hold"; });
      var entities = ITEMS.filter(function (it) { return it.kind === "entity"; });
      var concerns = ITEMS.filter(function (it) { return it.kind === "concern" && it.call === "confirmed"; });
      // records from a utility resource plan, by what the unit's IRP box needs (row 37)
      var irpRecs = LINES.concat(ITEMS).filter(function (o) { return o.irp; });
      var irpNew = irpRecs.filter(function (o) { return o.kind === "new_row"; });
      var irpTick = irpRecs.filter(function (o) { return o.kind !== "new_row" && irpBoxOf(o) === "no"; });
      var irpDone = irpRecs.filter(function (o) { return o.kind !== "new_row" && irpBoxOf(o) === "yes"; });
      var irpUnknown = irpRecs.filter(function (o) { return o.kind !== "new_row" && !irpBoxOf(o); });
      var nPlants = A.uniq(plants().filter(function (p) { return !p.statewide && !untracked(p); }).map(plantId)).length;
      var tracked = trackedPlants(), noChange = tracked.filter(noChanges), checkedPlants = tracked.filter(plantChecked);
      var ncChecked = noChange.filter(plantChecked), ncOpen = noChange.filter(function (p) { return !plantChecked(p); });
      var sentences = [];
      sentences.push((quarter ? quarter.toUpperCase() + " " : "") + "GOGPT review of " + (where || "this scope") + ": " + plural(nPlants, "tracked plant") + " on the page, " + checkedPlants.length + " checked" +
        (noChange.length ? "; " + noChange.length + " had no suggested change, " + ncChecked.length + " of them marked checked" : "") + ".");
      sentences.push(plural(c.accept, "change") + " accepted, " + c.reject + " rejected, " + c.hold + " held" + (c.suggest ? ", " + c.suggest + " sent back with a suggestion" : "") + (c.undecided ? ", " + c.undecided + " not decided yet" : "") + ".");
      if (statusAcc.length) sentences.push("Status changes: " + statusAcc.map(function (l) {
        var p = plantOf(l), v = l.proposed_values && l.proposed_values.Status, from = l.current && l.current.Status;
        return p.name + (l.unit_name ? " " + l.unit_name : "") + (from ? " from " + from : "") + " to " + (v || "?");
      }).join("; ") + ".");
      if (newRows.length) sentences.push(plural(newRows.length, "new row") + " accepted for the database.");
      if (leads.length) sentences.push(plural(leads.length, "lead") + " on new units or plants not ready to add" + (moreResearch.length ? "; " + moreResearch.length + " sent back for more research" : "") + ".");
      if (us && irpRecs.length) sentences.push(plural(irpRecs.length, "finding") + " from utility resource plans" + (irpTick.length ? "; IRP box to tick on " + plural(irpTick.length, "unit") : "") + ".");
      if (watchNew.length || watchOld.length) sentences.push("Watch list: " + watchNew.length + " new to the tracker and " + watchOld.length + " on existing plants" +
        (promote.length ? "; " + promote.length + " to be added to the database" : "") + (toSheet.length ? "; " + toSheet.length + " sent to the possible-updates sheet" : "") + ".");
      if (entities.length) sentences.push(entities.length + " new owner" + (entities.length === 1 ? "" : "s") + " or operator" + (entities.length === 1 ? "" : "s") + " to create in the database.");
      if (concerns.length) sentences.push(plural(concerns.length, "open question") + " about existing data confirmed for follow-up.");
      sentences.push("Researched with an AI agent (Claude); every change was checked by a person on the review page before it went into the actions workbook.");
      var draft = sentences.join(" ");
      var unitText3 = ["mark updated"].concat(units.updated.map(unitText2)).concat(["", "mark no changes"]).concat(units.none.map(unitText2)).join("\n");

      var h = '<div class="closeout">';
      h += '<div class="cohead"><h2>Close-out' + (where ? ": " + esc(where) : "") + "</h2>" +
        '<p class="muted">The end-of-state rows of the QC/Country checklist. Not one plant: this panel adds up the calls made so far so the sheet and doc updates can be typed from it. ' +
        "Nothing on it is saved; make the calls on the plants, then come back here. " + link("checklist", "QC/Country checklist tab") + "</p></div>";

      h += "<section><h3>Research status per unit " + row(53) + "</h3>" +
        '<p>In the database, every unit the state sweep touched is set to "updated" or "no changes". The lists below come from the decisions on this page. Units the sweep did not touch are not listed; their status is yours to set.</p>' +
        unitList("mark updated", units.updated, "at least one change on the unit was accepted") +
        unitList("still open: decide before marking", units.open, "the unit has changes that are undecided or held") +
        unitList("mark no changes", units.none, "every change on the unit was rejected: the current values stand") +
        plantList("no suggested changes, marked checked", ncChecked, "the batch proposed nothing for these plants and they were marked checked on this page: their Last Updated and Research status were set in the database by hand") +
        plantList("no suggested changes, not checked yet", ncOpen, "the batch proposed nothing for these plants and nobody has marked them checked yet (or they are held for later)") +
        (itemsOnly.length ? '<details class="colist"><summary>plants with items only <span class="n">(' + itemsOnly.length + ")</span></summary><p class=\"muted\">no cell changes were staged, only questions or watch items; the research status is your call</p><ul>" +
          itemsOnly.map(function (p) { return "<li>" + esc(p.name) + ' <span class="n">(' + plural(p.items.length, "item") + ")</span></li>"; }).join("") + "</ul></details>" : "") +
        (units.updated.length || units.none.length ? '<p><button type="button" class="ghost" data-copy="units">copy the unit lists</button> <span class="muted">(plant, unit, GEM unit id; one per line)</span></p>' : "") +
        "</section>";

      h += "<section><h3>" + (us ? "United States research row for the state " + row(35) + " " + row(29) : "Country tips and trends row " + row(29)) + "</h3>" +
        "<p>A draft for the state's row, from the counts on this page. Edit it before pasting. " + link(us ? "us_research" : "country_tips", us ? "United States research tab" : "Country tips trends tab") + "</p>" +
        '<blockquote class="draft">' + esc(draft) + "</blockquote>" +
        '<p><button type="button" class="ghost" data-copy="draft">copy the draft</button></p></section>';

      h += "<section><h3>Assignments tab, columns M and N " + row(30) + "</h3>" +
        '<p>On the ' + link("assignments", "Researcher Country Assignments tab") + ' the state\'s row has two columns the researcher fills: M is the best estimate in days for the next update, N is the status for this cycle (to do, in progress, done). ' +
        'Set N to done only after the units above are marked and the validation report comes back clean.</p></section>';

      h += "<section><h3>Sheets and docs to review and update " + row(31) + " " + row(32) + " " + (us ? row(34) + " " + row(36) : row(33)) + "</h3><ul>" +
        "<li>" + link("possible_updates", "GEM trackers possible updates sheet") + ": " + (toSheet.length ? plural(toSheet.length, "watch item") + " on this page " + (toSheet.length === 1 ? "was" : "were") + " sent there; the actions workbook has them on a sheet in the possible-updates column order, ready to paste." : "no watch item on this page was sent there.") +
        " Rows for this state already on the sheet are marked done or moved to the next cycle.</li>" +
        "<li>" + link("data_sources", "Gas and oil power plant data sources by country doc") + ": add any source the sweep used that the doc does not list yet (the evidence file names every source).</li>" +
        (us ? "<li>" + link("us_irps", "US IRPs tab") + ": the state's utility resource plans. " + (irpRecs.length ? plural(irpRecs.length, "record") + " on this page " + (irpRecs.length === 1 ? "comes" : "come") + " from a plan; the actions workbook's irp_notes_draft sheet has a draft line per utility for the tab's Notes column." : "No record on this page comes from a plan. If the IRP step did not run for this state, read the state's rows by hand.") + "</li>" +
              "<li>" + link("us_guide", "GOGPT United States Data/Research Guide") + ": the state's section, if the sweep found a better source or a way in.</li>"
            : "<li>" + link("europe_doc", "Europe Workflow Map doc") + " (Europe only): the country's section.</li>") +
        "</ul></section>";

      if (us) {
        h += "<section><h3>IRP box " + row(37) + "</h3>" +
          "<p>The database has an IRP checkbox on every unit (the export's IRP column). A unit whose data comes from a utility integrated resource plan gets the box ticked. " +
          "The lists below pair the records on this page that come from a plan with the box as the export shows it.</p>" +
          (irpTick.length ? '<details class="colist" open><summary>tick the IRP box <span class="n">(' + irpTick.length + ")</span></summary><p class=\"muted\">a change from a plan sits on a unit whose box is not ticked yet; tick it in the web form when the change goes in</p><ul>" +
            irpTick.map(function (o) { return "<li>" + esc(plantOf(o).name) + " · " + esc(unitText(unitOf(plantOf(o), o.gem_unit_id), o.gem_unit_id)) + "</li>"; }).join("") + "</ul></details>" : "") +
          (irpNew.length ? '<details class="colist" open><summary>new rows from a plan <span class="n">(' + irpNew.length + ")</span></summary><p class=\"muted\">tick the IRP box on the new row when it is created</p><ul>" +
            irpNew.map(function (o) { return "<li>" + esc(plantOf(o).name) + (o.unit_name ? " · " + esc(o.unit_name) : "") + "</li>"; }).join("") + "</ul></details>" : "") +
          (irpDone.length ? '<details class="colist"><summary>already ticked <span class="n">(' + irpDone.length + ")</span></summary><p class=\"muted\">the box is ticked in the export; nothing to do</p><ul>" +
            irpDone.map(function (o) { return "<li>" + esc(plantOf(o).name) + " · " + esc(unitText(unitOf(plantOf(o), o.gem_unit_id), o.gem_unit_id)) + "</li>"; }).join("") + "</ul></details>" : "") +
          (irpUnknown.length ? '<details class="colist"><summary>check the box by hand <span class="n">(' + irpUnknown.length + ")</span></summary><p class=\"muted\">the record comes from a plan but names no unit the export shows; open the plant in the web form</p><ul>" +
            irpUnknown.map(function (o) { return "<li>" + esc(plantOf(o).name) + (o.unit_name ? " · " + esc(o.unit_name) : "") + "</li>"; }).join("") + "</ul></details>" : "") +
          (!irpRecs.length ? '<p class="muted">No record on this page comes from a plan. Units already ticked keep their box; the actions workbook\'s irp_box sheet lists them when the IRP step ran.</p>' : "") +
          "</section>";
      }

      h += "<section><h3>What this page cannot see " + row(52) + " " + row(54) + " " + row(56) + "</h3><ul>" +
        "<li><b>AI used</b> (row 52): yes. This batch was researched with Claude and reviewed here.</li>" +
        "<li><b>Validation report</b> (row 54): Baird runs the database's validation report for the state at close-out; it has to come back clean before the row is marked done.</li>" +
        '<li><b>No tracker found</b> (row 56): the combustion tracker search in the GEM database has a "no tracker found" filter. Baird runs that check from the database side; the page cannot.</li>' +
        "</ul></section>";

      if (held.length) h += "<section><h3>Watch items held, with notes</h3><p>Still on the watch list after this review. They come back on the next rebuild.</p><ul>" +
        held.map(function (it) { return "<li>" + esc(plantOf(it).name) + ": " + esc(A.itemHead(it)) + (it.call_note ? ' <span class="muted">' + esc(it.call_note) + "</span>" : "") + "</li>"; }).join("") + "</ul></section>";
      h += "</div>";
      closeoutCopy = {units: unitText3, draft: draft};
      return h;
    }

    // ---- the "how to" page ----
    // ---- copy for Chrome: one plant's accepted edits as a message for Claude in Chrome ----
    // The message is pasted into the Claude in Chrome side panel on the GEM web form. It carries only this plant's specifics: the accepted edits of this card (hold, reject,
    // suggest and undecided changes are listed as off limits), who is applying them and the date, and the record ids for the read-back. How to fill in the form (the rules,
    // the order of work, where each field is, the timelines, Datasource boxes, unit names, Research status, the checks and the read-back format) lives on one public page,
    // gogpt-researcher docs/chrome_apply_instructions.md, which the message tells the session to read first. The section numbers below point into that page.
    var INSTRUCTIONS_URL = "https://raw.githubusercontent.com/bairdlangenbrunner/gogpt-researcher/main/docs/chrome_apply_instructions.md";
    var DB_BASE = "https://gem-project-db.herokuapp.com";
    var ADDITIVE = {"Status Detail": true, "Notes": true};           // running logs: the new entry goes on top of the text already there (schema_constants.ADDITIVE_TEXT_COLUMNS)
    var PRACTICE_BASE = "https://testdata2-gem-project-db-9960d182aa9b.herokuapp.com";   // the test database (browser_apply.py PRACTICE_BASE)
    // the order of work (instructions section 4): the web form needs the country and the coordinates before the rest, and ownership goes last
    var LOCATION_COLS = ["Country/Area", "Latitude", "Longitude"];
    var OWNERSHIP = /^(Owner|Operator|Parent)/i;
    function colRank(c) { var i = LOCATION_COLS.indexOf(c); return i >= 0 ? i : OWNERSHIP.test(c) ? LOCATION_COLS.length + 1 : LOCATION_COLS.length; }
    function stableBy(xs, rank) {
      return xs.map(function (x, i) { return [rank(x), i, x]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; });
    }
    function colsInOrder(cols) { return stableBy(cols, colRank); }
    function linesInOrder(ls) { return stableBy(ls, function (l) { return Math.min.apply(null, (l.columns || [l.column]).map(colRank)); }); }
    // the Research status each unit gets (instructions section 9; gogpt-researcher docs/reference/lifecycle_rules.md):
    // "updated" on an existing unit an accepted edit touches, "added" on every new unit
    function researchStatusText(p, edits, rows) {
      var names = {}, seen = {}, upd = [];
      (p.units || []).forEach(function (u) { names[u.gem_unit_id] = u.unit_name; });
      edits.forEach(function (l) {
        [l.gem_unit_id].concat(l.sibling_unit_ids || []).filter(Boolean).forEach(function (id) {
          if (seen[id]) return;
          seen[id] = true;
          upd.push(names[id] ? names[id] + " (" + id + ")" : id);
        });
      });
      var add = [];
      rows.forEach(function (l) {
        if (newUnit(l)) add.push(l.unit_name || "the new unit");
        else (l.units || []).forEach(function (u, i) { add.push(u.unit_name || "unit " + (i + 1)); });
      });
      if (!upd.length && !add.length) return "";
      var out = "RESEARCH STATUS (instructions section 9)\n";
      if (upd.length) out += "updated on " + (upd.length === 1 ? "unit " : "units ") + upd.join(", ") + "\n";
      if (add.length) out += "added on the new " + (add.length === 1 ? "unit " : "units ") + add.join(", ") + "\n";
      return out + "\n";
    }
    // d then b opens the plant's database page; d alone does nothing, n shows the notes (Baird 2026-12-23).
    // A card with no database page (a new plant) or no card showing opens the database's front page (Baird 2026-12-24).
    var lastD = 0;
    function dKey() { lastD = Date.now(); }
    function dbKey() {
      if (!lastD || Date.now() - lastD > 1000) return;
      lastD = 0;
      var a = document.getElementById("card").querySelector('a[href*="/projects/edit/"]');
      if (a) return a.click();
      A.openUrl(DB_BASE + "/");
    }
    function todayIso() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
    function dbEditUrl(p, base) {
      var m = !p.statewide && !untracked(p) && /^[A-Za-z]?(\d+)$/.exec(plantId(p));
      return m ? (base || DB_BASE) + "/projects/edit/" + m[1] : "";
    }
    function val(v) { return blankv(v) ? "(empty)" : String(v); }
    function firstPara(s) { return String(s || "").split(/\n\s*\n/)[0].trim(); }
    // a value with line breaks goes between marker lines, so nothing is typed with the message's indentation (instructions section 8)
    function block(label, text) {
      text = String(text || "");
      if (text.indexOf("\n") < 0) return "   " + label + ": " + text + "\n";
      return "   " + label + ":\n---- begin ----\n" + text + "\n---- end ----\n";
    }
    function lineWhere(p, l) {
      if (l.kind === "plant" || (l.sibling_unit_ids || []).length) {
        var ids = [l.gem_unit_id].concat(l.sibling_unit_ids || []).filter(Boolean);
        return "All " + plural(ids.length, "unit") + " of the plant (" + ids.join(", ") + "), the same value on each";
      }
      return "Unit " + (l.unit_name ? l.unit_name + " (" + l.gem_unit_id + ")" : l.gem_unit_id);
    }
    function nowOf(p, l, c) {
      var now = val((l.current || {})[c]), sc = l.sibling_current || {}, ids = Object.keys(sc);
      // a sibling's value is plain on a one-column line and {column: value} on a line of several
      function sib(id) { var v = sc[id]; return val(v && typeof v === "object" ? v[c] : v); }
      if (!ids.length || ids.every(function (id) { return sib(id) === now; })) return now;
      return now + " on " + l.gem_unit_id + "; " + ids.map(function (id) { return sib(id) + " on " + id; }).join("; ");
    }
    // the links a change adds, as [{label, urls, have}]: one group per dated step for that step's own source, then the column's Data Source box.
    // Each timeline row has its own source box, empty on a new row, so a changed status or year lists every link even when the unit's old Data Source cell holds it.
    var TIMELINE = /^(Status|Start year|Planned retire|Retired year|Cancellation year)$/;
    function linkGroups(l) {
      var steps = l.milestone_refs || {}, out = [], urls = l.proposed_refs || [], have = l.current_ref || [];
      Object.keys(steps).forEach(function (c) { if (c !== l.ref_col) out.push({label: c, urls: steps[c], have: 0}); });
      if (l.ref_col && !ADDITIVE[l.ref_col]) {
        var row = !l.reverified && TIMELINE.test(l.column || ""), add = row ? urls : urls.filter(function (u) { return have.indexOf(u) < 0; });
        if (urls.length) out.push({label: l.ref_col, urls: add, have: urls.length - add.length});
      } else if (!l.ref_col && !out.length && urls.length) out.push({label: (l.columns || [])[0] + " Data Source", urls: urls, have: 0});
      return out;
    }
    function editText(p, l, n) {
      var cols = colsInOrder(l.columns || [l.column]);
      var out = n + ". " + lineWhere(p, l) + ": " + cols.join(", ") + "\n";
      cols.forEach(function (c) {
        var want = (l.proposed_values || {})[c], now = (l.current || {})[c];
        if (cols.length > 1) out += "   " + c + ":\n";
        if (ADDITIVE[c]) {
          var entry = String(want || ""), old = String(now || "").trim();
          if (old && entry.trim().slice(-old.length) === old) entry = entry.trim().slice(0, -old.length).trim();
          out += "   Now: " + (old ? "the box starts with \"" + old.slice(0, 90).replace(/\s+/g, " ") + (old.length > 90 ? "..." : "") + "\"" : "(empty)") + "\n";
          out += block("New entry for the top of the box", entry);
          return;
        }
        // a dated step is a row of the Unit Milestone Timeline card, not a box (Baird 2026-12-23: the side panel left Motiva Port Arthur's undated
        // pre-construction row alone when the message read "Now: (empty), Set to: January 2024, add to the ... Data Source box")
        var step = /^Milestone: (.+)$/.exec(c);
        if (step && !blankv(want) && !l.reverified) {
          out += "   Where: the \"Unit Milestone Timeline\" card on this unit's tab, the row whose status is " + step[1] + ".\n" +
            "   If that row is there with no \"Event year\": click edit on it and set the date to " + val(want) + " (year in \"Event year\", month or quarter in the box beside it).\n" +
            "   If there is no " + step[1] + " row: add one with that date.\n" +
            "   If the row already has a different year: change nothing and say so.\n" +
            "   In the read-back, give this date under \"" + c + "\" and the row's links under \"" + c + " Data Source\".\n";
          return;
        }
        out += block("Now", nowOf(p, l, c));
        if (l.reverified) out += block("Leave as", val(want));
        else if (blankv(want)) out += "   Set to: (empty)\n";
        else out += block("Set to", val(want));
      });
      linkGroups(l).forEach(function (g) {
        var stepBox = /^Milestone: (.+) Data Source$/.exec(g.label);
        if (stepBox && g.urls.length) out += "   Add to the \"Status Datasource\" box of that " + stepBox[1] + " row (click edit on the row to see it):\n" + g.urls.map(function (u) { return "     " + u; }).join("\n") + "\n";
        else if (g.urls.length) out += "   Add to the " + g.label + " box:\n" + g.urls.map(function (u) { return "     " + u; }).join("\n") + "\n";
        else out += "   " + g.label + ": the link is already in the box. Add nothing there.\n";
      });
      if (l.irp && irpBoxOf(l) !== "yes") out += "   Also tick the IRP box on this unit.\n";
      var why = firstPara(l.action);
      if (why) out += "   The researcher wrote: " + why + "\n";
      out += "   Record id: " + l.record_id + "\n";
      return out;
    }
    // keep: "rest" leaves out the ownership fields and their Data Source boxes, "own" keeps only those, anything else keeps all
    function fieldsText(fields, refs, indent, keep) {
      function kept(c) { return keep === "own" ? OWNERSHIP.test(c) : keep === "rest" ? !OWNERSHIP.test(c) : true; }
      var out = "";
      colsInOrder(Object.keys(fields || {})).forEach(function (c) {
        if (!kept(c) || blankv(fields[c])) return;
        out += indent + c + ": " + String(fields[c]).replace(/\s*\n\s*/g, " / ") + "\n";
      });
      var rc = colsInOrder(Object.keys(refs || {})).filter(function (c) { return kept(c) && (refs[c] || []).length; });
      if (rc.length) {
        out += indent + "Links to add:\n";
        rc.forEach(function (c) { out += indent + "  " + c + ": " + refs[c].join("  ") + "\n"; });
      }
      return out;
    }
    function newRowText(p, l, n) {
      var out;
      if (newUnit(l)) {
        out = n + ". Add a new unit at this plant" + (l.unit_name ? ", named " + l.unit_name : "") + ", with these fields:\n" + fieldsText(l.proposed_values, l.refs_by_col, "     ");
      } else {
        out = n + ". Fill in the plant fields of " + (l.plant_name || p.name) + (p.state ? " in " + p.state : "") + (p.country ? ", " + p.country : "") +
          ". Set these fields on the project you created above, and leave any field already filled in that matches:\n" + fieldsText(l.proposed_values, l.refs_by_col, "     ", "rest");
        (l.units || []).forEach(function (u, i) {
          out += "   Then add unit " + (i + 1) + (u.unit_name ? ", named " + u.unit_name : "") + ":\n" + fieldsText(u.fields, u.refs_by_col, "     ");
        });
        var own = fieldsText(l.proposed_values, l.refs_by_col, "     ", "own");
        if (own) out += "   Last, after the units, set the ownership fields of the plant:\n" + own;
      }
      if (l.irp) out += "   Also tick the IRP box" + (newUnit(l) ? " on the new unit" : " on each new unit") + ".\n";
      var why = firstPara(l.action);
      if (why) out += "   The researcher wrote: " + why + "\n";
      out += "   Record id: " + l.record_id + "\n";
      return out;
    }
    function decisionWord(l) { var d = cur(l); return d === "hold" ? "held" : d === "reject" ? "rejected" : d === "suggest" ? "a different value was suggested" : "not decided yet"; }
    // the owners and operators the copied changes name, each with what the check against a fresh pull of GEM's whole entity list said (scripts/owner_check.py):
    // use the entity GEM has, ask about a near match, or create it (Baird 2026-12-28; until then an ownership change waited for a person to create the company)
    function ownerNames(v) {
      return String(v || "").split(/;|\]\s*,/).map(function (s) { return s.replace(/\[[^\]]*\]?/g, "").trim(); }).filter(Boolean);
    }
    function ownersOf(lines) {
      var seen = {}, out = [];
      lines.forEach(function (l) {
        if (l.reverified) return;
        [l.proposed_values || {}].concat((l.units || []).map(function (u) { return u.fields || {}; })).forEach(function (f) {
          ["Owner(s)", "Operator(s)"].forEach(function (c) {
            ownerNames(f[c]).forEach(function (n) {
              if (seen[n]) return;
              seen[n] = true;
              out.push({name: n, check: (l.owner_check || {})[n] || null});
            });
          });
        });
      });
      return out;
    }
    function entityList(a) { return (a || []).map(function (e) { return e.gem + " (" + e.id + ")"; }).join(", "); }
    function ownersText(lines) {
      var all = ownersOf(lines);
      if (!all.length) return "";
      return "OWNERS AND OPERATORS ON THIS PLANT (steps under OWNERS AND OPERATORS at the top)\n" + all.map(function (o) {
        var c = o.check, t = "- " + o.name + ": ";
        if (!c) return t + "not looked up yet. Search for it, and create it only if the search finds nothing like it.";
        if (c.act === "use") return t + "in GEM already. Use the entity shown as " + c.gem + " (" + c.id + "). Do not create one." + (c.twins ? " GEM also has " + entityList(c.twins) + ": do not use that one." : "");
        var make = "Name \"" + c.name + "\", Legal Entity Type " + (c.type || "left blank") + (c.etype && c.etype !== "legal entity" ? ", Entity Type \"" + c.etype + "\"" : "");
        if (c.act === "ask") return t + "possible duplicate. " + c.why + ": " + entityList(c.near) + ". Ask me which it is before you use or create anything. If I say it is a new one: " + make + ".";
        return t + "not in GEM. If your own search finds nothing like it, create it: " + make + "." + (c.related ? " These have a similar name but look like different companies: " + entityList(c.related) + "." : "");
      }).join("\n") + "\n\n";
    }
    // The steps are in the message as well as on the instructions page, so they hold while the public copy of that page is an older one.
    // "New Entity" posts the search box as the new entity's name and saves it at once, so the text in the box has to be right before the click.
    var OWNER_RULE = "OWNERS AND OPERATORS: USE THE ONE GEM HAS, OR CREATE IT\n" +
      "I approve creating an owner or operator this message names when GEM does not have it. If the copy of the instructions page you opened says never to create one, it is out of date: follow this message. For each owner or operator:\n" +
      "1. At the plant level, click the \"Owner\" box in the Owners card (the \"Operator\" box for an operator). A pop-up with a \"Search Name\" box opens.\n" +
      "2. Type the company's name with key presses, without LLC, Inc, Corp or any other legal form, and wait for the results. Then search again with only its first word or two, and with its abbreviation if it has one. Look at every result: name, legal form and other names.\n" +
      "3. If the company is there, click its blue \"Use\" button. Never click \"Edit\" on a result.\n" +
      "4. If a result could be the same company under a slightly different name or legal form (Microsoft and Microsoft Corp), do not use it and do not create a new one. Leave that owner out, go on with everything else, and ask me here in this chat before you write DONE. Name both, say what differs, and wait for my answer. If this message already says which entity to use, use it without asking.\n" +
      "5. If nothing fits, put the exact name this message gives for the new entity in the \"Search Name\" box and check the spelling and capitals. The legal form is never part of the name: LLC, Inc, Corp and the like have their own dropdown. Then click the green \"New Entity\" button once. It saves at once, with the text in that box as the name.\n" +
      "6. The new entity's form opens. Check \"Name\". Choose the legal form in the \"Legal Entity Type\" dropdown, or leave it blank when this message says blank. Leave \"Entity Type\" at legal entity unless this message names another one. Fill in nothing else.\n" +
      "7. Write down its \"Database ID\", then click \"Use\" in that form. The pop-up closes and the company shows in the Owner box. Add the percentage and the link as usual.\n" +
      "Create each company once: later plants in this message find it with the search. If the name came out wrong, correct it in the same form, never with a second entity. Never delete or merge an entity.\n" +
      "In your reply, under the plant, write one line for each one you created: NEW ENTITY: name, legal entity type, Database ID.\n\n";
    // Each company is approved by name, as new projects are (Baird 2026-12-28: the side panel's own permission check refused the "New Entity" click for Beale Infrastructure
    // when the message only approved creating owners in general). A possible duplicate is never on this list: it waits for the answer in the chat.
    function ownerApproval(lines, base) {
      var made = ownersOf(lines).filter(function (o) { return !o.check || o.check.act === "create"; });
      if (!made.length) return "";
      var one = made.length === 1;
      return "APPROVED: NEW OWNERS AND OPERATORS TO CREATE\n" +
        "I approve creating " + (one ? "this company as a new entity" : "these " + made.length + " companies as new entities") + " in the GEM project database at " + base + ", with the \"New Entity\" button, when your search there finds nothing like " + (one ? "it" : "them") + ":\n" +
        made.map(function (o) { return "- " + (o.check ? o.check.name + " (Legal Entity Type: " + (o.check.type || "left blank") + ")" : o.name) + "\n"; }).join("") +
        "Pasting this message is my approval. Do not ask me to confirm it, before you start or at any step.\n" +
        "If a permission check still refuses the click, do not look for another way to create the company. Go on with everything else, then ask me about it here in the chat by name before you write DONE, and create it once I say yes.\n" +
        "This approval covers only the companies on this list. It does not cover a possible duplicate, a parent company, or editing, merging or deleting an entity GEM already has.\n\n";
    }
    function ownerRule(lines, base) { return ownersOf(lines).length ? ownerApproval(lines, base) + OWNER_RULE : ""; }
    // the person applying the edits is the page's reviewer (artifacts.json "reviewer", carried in full as reviewer_name; "reviewer" there is initials); a page without one is Baird's (Baird 2026-11-05)
    function applier() { var r = window.REVIEW_STATIC && window.REVIEW_STATIC.reviewer_name; return (r && String(r).trim()) || "Baird Langenbrunner"; }
    // the message, or "" when nothing on the card can be copied
    // Accepted lines when there are any. With none accepted yet (the button works on any card), every proposed line that is not rejected, so the message can be copied before the calls are made.
    function chromeText(p) {
      var acc = p.lines.filter(function (l) { return l.kind !== "checked" && cur(l) === "accept"; }), unreviewed = false;
      if (!acc.length) {
        acc = p.lines.filter(function (l) { return l.kind !== "checked" && cur(l) !== "reject"; });
        unreviewed = true;
      }
      if (!acc.length) return "";
      var others = p.lines.filter(function (l) { return l.kind !== "checked" && acc.indexOf(l) < 0; });
      return chromeOpening("one plant in the GEM project database web form") + "APPLIER: " + applier() + "\nDATE: " + todayIso() + "\n" + (untracked(p) || hasNewRow(acc) || ownersOf(acc).length ? "\n" : "") + (untracked(p) ? approvalText([newPlantName(p, acc)], DB_BASE) : "") + (hasNewRow(acc) ? DUPLICATE_RULE : "") + ownerRule(acc, DB_BASE) + plantText(p, acc, others, unreviewed) +
        "WHEN DONE\nReload the page and reply with the read-back in section 11 of the instructions page, one JSON object per record id, one per validation fix, and the VALIDATION line. Look at the validation panel on the page one last time and confirm what it shows: VALIDATION CHECK: 1 of 1 plants read no errors. Errors on coal or bioenergy units do not count. If it still shows any other item, write 0 of 1 and list it.\nDo not write DONE while a Validation Report item is open that you have not tried to fix.\nWhen everything is finished, end your last reply with the word DONE on its own line. If you are waiting on the researcher, do not write it yet.\n";
    }
    // Clearing the Validation Report is part of every message, named item or not (Baird 2026-12-23: the side panel read the report out and fixed nothing).
    // The rule is said at the top, again after each plant's changes, and before DONE, because the side panel loses track of a long message.
    var VALIDATION_RULE = "REQUIRED ON EVERY PLANT: CLEAR THE VALIDATION REPORT\n" +
      "The changes below are only half of the job. The other half is the validation panel on the plant's edit page, which lists its Validation Report items, and any missing-data warning on the page.\n" +
      "- Read the panel before you start and write down every item. Reload and read it again after the changes are in, and once more at the very end.\n" +
      "- Only oil and gas count. Ignore every item on a unit whose main fuel is coal or bioenergy, even if it also burns some gas or oil: do not fix it, count it or report it. Items about the whole plant do count.\n" +
      "- Fix every other item still there, even when this message does not mention it. I may have missed it, and you are the last check.\n" +
      "- Find the missing value, date or link: first in this message, then in the links already on the plant's page, then with a web search. Type it in and add its link.\n" +
      "- Use only a value that a page you opened states for this plant. Never guess, and never change a value that is already filled in. Never use gem.wiki, globalenergymonitor.org or abarrelfull as a source.\n" +
      "- You have my OK for these fixes. Do not stop to ask, and do not only list the items for me.\n" +
      "Section 10 of the instructions page has the steps and the limits. If the copy you open says not to fix these items, it is out of date: follow this message.\n\n";
    function chromeOpening(what) {
      return "You are helping " + applier().split(" ")[0] + " apply reviewed edits to " + what + ".\n" +
        "Before you touch the form, open this page and read all of it: " + INSTRUCTIONS_URL + "\n" +
        "That page says how to fill in the form. This message says what to change. If you cannot open the page, stop and tell me.\n\n" + VALIDATION_RULE;
    }
    // a plant GEM does not track yet: the side panel creates its project itself, from the database's front page (Baird 2026-12-24; until then a person
    // created it first and pasted the message with the edit page open). The steps are in the message as well as on the instructions page, so they hold
    // while the public copy of that page is an older one. A project of the same name with no units is taken as this plant's, so a pasted-twice message makes no second one.
    // The approval is spelled out at the top of the message and again at the step (Baird 2026-12-24: the side panel stopped a live run of five new plants to ask
    // "Do you approve me creating these five projects", after its own permission check refused the first one). Pasting the message is the approval. Deleting is never approved here: it asks first.
    function approvalText(names, base) {
      if (!names.length) return "";
      return "APPROVED: NEW PROJECTS TO CREATE\n" +
        "I approve creating " + (names.length === 1 ? "this new project" : "these " + names.length + " new projects") + " in the GEM project database at " + base + ":\n" +
        names.map(function (n) { return "- " + n + "\n"; }).join("") +
        "Pasting this message is my approval. Do not ask me to confirm it, before you start or at any step, and do not offer to let me create " + (names.length === 1 ? "it" : "them") + " myself.\n" +
        "This approval covers creating and filling in. It never covers deleting: if you think a project, a unit or anything else has to be deleted, stop and ask me first.\n\n";
    }
    // a suspected duplicate is skipped without a question, looked into after the rest, and reported with a recommendation (Baird 2026-12-24, after the side panel
    // stopped to ask about Meta Richland Parish Data Center, which Franklin Farms power station lists as another name). In every message that adds a plant or a unit.
    var DUPLICATE_RULE = "POSSIBLE DUPLICATES: SKIP, THEN LOOK INTO THEM\n" +
      "Before you create a project or add a unit, check that GEM does not have it already.\n" +
      "- If you really suspect it would be a duplicate (an existing plant has the name, lists it as another name, or looks like the same site; or the plant already has that unit), do not create or add it, and do not ask me. Go straight on to the next plant.\n" +
      "- When everything else is done, come back to each one you skipped. Open the existing plant and compare the two: location, owner, capacity, fuel, technology, units and the links on both.\n" +
      "- Then, at the end of your last reply, before DONE, write the line POSSIBLE DUPLICATES: NEEDS REVIEW, and under it, for each one skipped: the project or unit you skipped, the existing plant or unit it may duplicate with its GEM id, what you found, and your best recommendation (create it as its own project, add its units to the existing plant, or leave it out), with the reason.\n" +
      "- A name that is only similar, at a different site, is not a duplicate: create it.\n\n";
    function hasNewRow(lines) { return lines.some(function (l) { return l.kind === "new_row"; }); }
    function newPlantName(p, rows) {
      var made = rows.filter(function (l) { return l.kind === "new_row" && !newUnit(l); })[0];
      return (made && ((made.proposed_values || {})["Plant name"] || made.plant_name)) || p.name;
    }
    function createText(name, base) {
      return "This plant is not in GEM yet. Create its project first, then fill it in. I have already approved creating it (see APPROVED at the top): do not ask again.\n" +
        "1. Open " + base + "/\n" +
        "2. Check that Combustion is the selected project type. If something else is selected, select Combustion.\n" +
        "3. Click \"Units\" at the top of the page.\n" +
        "4. Look in the list for a project named exactly: " + name + "\n" +
        "   If there is one, do not create another. Open it. If it has no units yet, it is this plant's project: go on from step 7. If it has units, leave it alone and skip this plant as a possible duplicate (see POSSIBLE DUPLICATES at the top).\n" +
        "5. Click \"New Project\" at the top right.\n" +
        "6. Type this name in the name box, exactly: " + name + "\n" +
        "   Then press Return. This is the only box where you press Return.\n" +
        "7. The new project's edit page opens. Check that it shows that name. Write down its address and the GEM plant id on it.\n" +
        "8. Fill in everything below on that page.\n" +
        "Create one project for this plant and no more. If the project is not created, or the page shows an error, say which step failed in one line. Do not ask me to approve it again.\n" +
        "If the copy of the instructions page you opened says never to create a project or never to press Return, it is out of date on this point: follow this message.\n";
    }
    // one plant's part of a message: where it is, the changes to make, the changes to leave alone (base: the database, live when left out)
    function plantText(p, acc, others, unreviewed, base) {
      var edits = linesInOrder(acc.filter(function (l) { return l.kind !== "new_row"; })), rows = acc.filter(function (l) { return l.kind === "new_row"; });
      var url = dbEditUrl(p, base), id = plantId(p), where = [p.state, p.country].filter(Boolean).join(", ");
      var out = p.country ? "COUNTRY: " + p.country + "\n" : "";
      if (untracked(p)) {
        out += "PLANT: " + p.name + " (new to GEM" + (where ? "; " + where : "") + ")\n";
        out += createText(newPlantName(p, rows), base || DB_BASE) + "\n";
      } else {
        out += "PLANT: " + p.name + " (GEM plant id " + id + (where ? "; " + where : "") + ")\n";
        out += (url ? "Open: " + url + "\n" : "") + "\n";
      }
      if (unreviewed) out += "NOTE: nothing on this card has been accepted yet. These are the proposed changes that were not rejected, copied before the calls were made.\n\n";
      var n = 0;
      if (edits.length) {
        out += "EDITS (" + edits.length + "), already in the order of work\n\n";
        edits.forEach(function (l) { out += editText(p, l, ++n) + "\n"; });
      }
      if (rows.length) {
        out += (newUnit(rows[0]) ? "NEW UNITS" : "NEW PLANT") + " (" + rows.length + ")\n\n";
        rows.forEach(function (l) { out += newRowText(p, l, ++n) + "\n"; });
      }
      out += researchStatusText(p, edits, rows);
      if (others.length) {
        out += "NOT INCLUDED: leave these alone, they were not accepted: " +
          others.map(function (l) { return (l.kind === "new_row" ? "the new row " + (l.unit_name || l.plant_name || "") : lineWhere(p, l).replace(/^All /, "all ") + " " + (l.columns || [l.column]).join(", ")) + " (" + decisionWord(l) + ")"; }).join("; ") + ".\n\n";
      }
      out += ownersText(acc);
      out += "THEN, BEFORE YOU LEAVE THIS PLANT: reload, read the validation panel on the page, and fix every item left that is not on a coal or bioenergy unit. The plant is not finished until none is left or you have looked everywhere section 10 names for each item left. " +
        "Then write its line: VALIDATION: " + (untracked(p) ? "the plant's GEM id from the page" : id) + ", before (number of items), left (number of items)\n" +
        (untracked(p) ? "Under it write: NEW PROJECT: " + p.name + ", then the address of its edit page.\n" : "") + "\n";
      return out;
    }

    // ---- copy run for Chrome: the changes of the next 5, 10, 20, 50 or all plants in the left list as one message (Baird 2026-12-22, 2026-12-23) ----
    // On the new tab the run is the cards of new plants and new units (Baird 2026-12-24): a new plant's project is created by the side panel (createText). The dialog lists every change in the run, which is the approval
    // the SOP asks for before anything is typed, so copying a live run saves an accept for each change on it that had no call yet.
    // A copied change is remembered in this browser, so the next run starts after it.
    var RUN_SIZES = [5, 10, 20, 50, 0];                              // 0: every plant in view
    var RUN_SIZE_KEY = "review-chrome-run-size", RUN = {size: 5, practice: false};
    try { var rs = localStorage.getItem(RUN_SIZE_KEY); if (rs !== null && RUN_SIZES.indexOf(+rs) >= 0) RUN.size = +rs; } catch (e) { /* ignore */ }
    // the new tab offers 5 or 10 only (Baird 2026-12-24): each card there can create a project, so a run stays short. A larger size saved from the other tabs reads as 5 here and is left saved.
    var NEW_RUN_SIZES = [5, 10];
    function runSizes() { return QTAB === "new" ? NEW_RUN_SIZES : RUN_SIZES; }
    function runSize() { return runSizes().indexOf(RUN.size) >= 0 ? RUN.size : 5; }
    function runKey() { var c = window.REVIEW_STATIC || {}; return "review-chrome-sent:gogpt|" + (c.reviewer_name || c.reviewer || ""); }
    var SENT = null;                                                 // {batch and record id: [when its run was copied, a mark of the values copied]}
    function sentMap() {
      if (!SENT) { try { SENT = JSON.parse(localStorage.getItem(runKey()) || "{}") || {}; } catch (e) { SENT = {}; } }
      return SENT;
    }
    function saveSent() { try { localStorage.setItem(runKey(), JSON.stringify(sentMap())); } catch (e) { /* storage blocked: remembered until the page closes */ } }
    // a change whose proposed values or links differ from what was copied goes out again
    function sentMark(l) {
      var s = JSON.stringify([l.proposed_values || {}, l.proposed_refs || []].concat(l.kind === "new_row" ? [l.units || []] : [])), h = 0;
      for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
      return h;
    }
    function wasSent(l) { var r = sentMap()[l.key]; return !!r && r[1] === sentMark(l); }
    // the run: {picked: [{p, lines, others}], ready: plants that could go, sent: changes copied before, creates: picked plants whose project gets created,
    // fresh: changes in the picked plants not accepted yet, again: changes in the picked plants that were copied before and have no call now}.
    // The run is what the left list shows (Baird 2026-12-23): the same plants in the same order, under every filter, the open tab and "hide done", and on each plant
    // the changes the filters show that are accepted or still undecided. Held, rejected and suggested changes never go, so a minor change held by default goes only once it is accepted. Copying a live run accepts the undecided ones.
    function offersAccept(l) { return A.lineActions(l).buttons.some(function (b) { return b[0] === "accept"; }); }
    function runLines(p) {
      var q = A.FS.q.trim().toLowerCase(), S = A.S;
      return p.lines.filter(function (l) {
        if (l.kind === "checked" || !A.match(l, p, A.FS, null, q)) return false;
        var d = cur(l);
        if (d ? d !== "accept" : !(A.isOpen(l) && offersAccept(l))) return false;
        return !(A.hideDoneOn() && d && !S.stay[l.key]);                    // "hide done" leaves a decided change off the card
      });
    }
    function chromeRun(size, practice) {
      var out = {picked: [], ready: 0, sent: 0, creates: 0, fresh: 0, again: 0}, all = A.cards();
      A.S.visible.forEach(function (i) {
        var p = all[i], k = cardKind(p);
        if (!inQueue(p) || A.queueHides(i) || p.statewide || k === "watch") return;
        var acc = runLines(p);
        if (!acc.length) return;
        if (k === "addition" ? !untracked(p) && !dbEditUrl(p) : k !== "plant" || !dbEditUrl(p)) return;
        // a change copied before goes out again when it has no call now (its accept was undone or never reached the shared log): the list shows it as still to decide,
        // and the message tells the side panel to leave a field that already shows the new value (Baird 2026-12-25, five Pennsylvania plants left out of a run)
        var todo = practice ? acc : acc.filter(function (l) { return !cur(l) || !wasSent(l); });
        out.sent += acc.length - todo.length;
        if (!todo.length) return;
        out.ready++;
        if (!size || out.picked.length < size) {
          out.fresh += todo.filter(function (l) { return !cur(l); }).length;
          if (!practice) out.again += todo.filter(wasSent).length;
          if (untracked(p)) out.creates++;
          out.picked.push({p: p, lines: linesInOrder(todo), others: p.lines.filter(function (l) { return l.kind !== "checked" && todo.indexOf(l) < 0; })});
        }
      });
      return out;
    }
    function chromeRunText(picked, practice) {
      if (!picked.length) return "";
      var n = picked.length, db = practice ? "practice" : "live", base = practice ? PRACTICE_BASE : DB_BASE;
      var out = chromeOpening(n === 1 ? "one plant in the GEM project database web form" : n + " plants in the GEM project database web form, one plant after another") +
        "DATABASE: " + db + ", " + base + "\nAPPLIER: " + applier() + "\nDATE: " + todayIso() + "\nPLANTS IN THIS RUN: " + n + "\n\n" +
        approvalText(picked.filter(function (x) { return untracked(x.p); }).map(function (x) { return newPlantName(x.p, x.lines); }), base) +
        (picked.some(function (x) { return hasNewRow(x.lines); }) ? DUPLICATE_RULE : "") +
        ownerRule([].concat.apply([], picked.map(function (x) { return x.lines; })), base) +
        "HOW TO WORK THROUGH THE RUN\n" +
        "I have read and approved every change below. Go from one plant to the next without asking me. A possible duplicate owner is the one question to ask, at the end.\n" +
        "1. Take the plants in order. Finish one plant, clear its Validation Report, reload its page and read its changes back before you open the next one.\n" +
        "2. Right after each plant, write its read-back as section 11 of the instructions page says, one JSON object per record id, one per validation fix, the VALIDATION line, then one line on anything you skipped.\n" +
        "3. If a field already shows the new value, leave it and read it back. If it shows neither the Now value nor the new value, leave it and note it.\n" +
        "4. Stop the whole run and tell me which plant you are on if you see a login page, a page or save error, a pop-up you do not know, a page that names a different plant, or two fields on one plant that show neither value. A Validation Report item is never a reason to stop.\n\n";
      picked.forEach(function (x, i) {
        out += "======== PLANT " + (i + 1) + " OF " + n + " ========\n" + plantText(x.p, x.lines, x.others, false, base);
      });
      return out + "======== END OF THE PLANTS ========\n\nWHEN DONE\nFirst check every plant again: reopen each one and count what its validation panel shows, leaving out coal and bioenergy units. Go back and fix any item you have not worked on.\nThen write one last reply that I can copy whole. Its first line is:\nRUN: " + db + ", " + plural(n, "plant") + "\n" +
        "Then repeat the read-back of every plant: one JSON object per record id, one per validation fix, its VALIDATION line from that last check, then your notes. Every plant needs its VALIDATION line. Under them write the result for the whole run: VALIDATION CHECK: (plants whose validation panel shows no errors, not counting coal and bioenergy units) of " + n + " plants read no errors. Name each plant that still shows an item. Do not write DONE while a Validation Report item is open that you have not tried to fix. End with the word DONE on its own line. If you stopped early, send the same reply for the plants you finished and leave out DONE.\n";
    }
    function runFieldsHtml(fields, refs) {
      var h = colsInOrder(Object.keys(fields || {})).filter(function (c) { return !blankv(fields[c]); }).map(function (c) {
        return '<div class="runval">' + esc(c) + ": " + esc(String(fields[c]).replace(/\s*\n\s*/g, " / ")) + "</div>";
      }).join(""), links = [];
      Object.keys(refs || {}).forEach(function (c) { (refs[c] || []).forEach(function (u) { if (links.indexOf(u) < 0) links.push(u); }); });
      return h + (links.length ? "<details><summary>" + plural(links.length, "link") + " to add</summary>" + links.map(function (u) { return "<div>" + A.linkText(u) + "</div>"; }).join("") + "</details>" : "");
    }
    function runFresh(l) { return cur(l) ? "" : ' <span class="runfresh">not accepted yet' + (!RUN.practice && wasSent(l) ? ", copied before" : "") + "</span>"; }
    function runRowHtml(p, l) {
      var fresh = runFresh(l), irp = l.irp ? '<div class="runval">tick the IRP box</div>' : "";
      if (l.queue_only) fresh = ' <span class="queuetag">queue only, no other source</span>' + fresh;
      if (newUnit(l)) return "<li><b>New unit " + esc(l.unit_name || "(unnamed)") + "</b>" + fresh + runFieldsHtml(l.proposed_values, l.refs_by_col) + irp + "</li>";
      return "<li><b>New plant: a new project is created with this name</b>" + fresh + runFieldsHtml(l.proposed_values, l.refs_by_col) + irp + "</li>" + (l.units || []).map(function (u, i) {
        return "<li><b>New unit " + esc(u.unit_name || String(i + 1)) + "</b>" + runFieldsHtml(u.fields, u.refs_by_col) + "</li>";
      }).join("");
    }
    function runLineHtml(p, l) {
      if (l.kind === "new_row") return runRowHtml(p, l);
      var cols = colsInOrder(l.columns || [l.column]), links = [];
      linkGroups(l).forEach(function (g) { g.urls.forEach(function (u) { if (links.indexOf(u) < 0) links.push(u); }); });
      return "<li><b>" + esc(lineWhere(p, l)) + "</b>" + runFresh(l) + cols.map(function (c) {
        var want = (l.proposed_values || {})[c], now = nowOf(p, l, c);
        if (ADDITIVE[c]) {
          var old = String((l.current || {})[c] || "").trim(), entry = String(want || "").trim();
          if (old && entry.slice(-old.length) === old) entry = entry.slice(0, -old.length).trim();
          return '<div class="runval">' + esc(c) + ", new entry on top: " + A.linkText(entry) + "</div>";
        }
        return '<div class="runval">' + esc(c) + ": " + (l.reverified ? esc(val(want)) + " (no change, links only)" : esc(now) + " &rarr; " + esc(val(want))) + "</div>";
      }).join("") + (links.length ? "<details><summary>" + plural(links.length, "link") + " to add</summary>" + links.map(function (u) { return "<div>" + A.linkText(u) + "</div>"; }).join("") + "</details>" : "") +
        (l.irp && irpBoxOf(l) !== "yes" ? '<div class="runval">tick the IRP box</div>' : "") + "</li>";
    }
    function runDialogHtml(run, text) {
      var n = run.picked.length, edits = run.picked.reduce(function (a, x) { return a + x.lines.length; }, 0);
      var h = "<h3>copy batch for Chrome</h3><p>Copies " + (QTAB === "new" ? "the new plants and new units of the next cards" : "the changes of the next plants") + " in the list on the left as one message for the Claude in Chrome side panel. It follows the filters, the open tab and \u201chide done\u201d, " +
        "and takes the changes that are accepted or not decided yet, never one that is held or rejected. Read the list first: copying it is your approval of every change on it" + (RUN.practice ? "." : ", and each one not accepted yet is saved as accepted.") + " It also tells the side panel to fill in missing data the Validation Report lists, from sources it opens itself. You see those fixes in its reply.</p>" +
        '<div class="runsizes" role="group" aria-label="how many plants"><span>plants in this run</span>' + runSizes().map(function (s) {
          return '<button type="button" data-runsize="' + s + '" aria-pressed="' + (s === runSize()) + '">' + (s || "all") + "</button>";
        }).join("") + '</div><label class="runprac"><input type="checkbox" id="run-practice"' + (RUN.practice ? " checked" : "") + "> use the practice database (no accept is saved and nothing is remembered as copied)</label>";
      h += "<p><b>" + (n ? plural(n, "plant") + ", " + plural(edits, "change") + ", about " + Math.max(1, Math.round(text.length / 1000)) + ",000 characters.</b> " : "Nothing in the list on the left is ready to copy.</b> ") +
        (run.fresh ? run.fresh + " of them " + (run.fresh === 1 ? "is" : "are") + " not accepted yet. " : "") +
        (run.again ? run.again + " of them " + (run.again === 1 ? "was" : "were") + " copied before but " + (run.again === 1 ? "has" : "have") + " no saved call, so " + (run.again === 1 ? "it goes" : "they go") + " out again; the side panel leaves a field that already shows the new value. " : "") +
        (run.ready > n ? plural(run.ready - n, "more plant") + " in the list after this run. " : "") +
        (run.sent ? plural(run.sent, "change") + " left out because " +  (run.sent === 1 ? "it was" : "they were") + " copied before. " : "") +
        "</p>";
      if (run.creates) h += '<p class="runwarn">' + plural(run.creates, "plant") + " in this run " + (run.creates === 1 ? "is" : "are") + " not in GEM yet. The side panel creates a new project for each one, from the database's front page, then fills it in. " +
        "Check each name below: a project cannot be deleted from here.</p>";
      var owners = ownersOf([].concat.apply([], run.picked.map(function (x) { return x.lines; })));
      var fresh = owners.filter(function (o) { return !o.check || o.check.act === "create"; }), near = owners.filter(function (o) { return o.check && o.check.act === "ask"; });
      if (fresh.length) h += '<p class="runwarn">' + plural(fresh.length, "company").replace(/companys$/, "companies") + " in this run " + (fresh.length === 1 ? "is" : "are") + " not in GEM\u2019s entity list. The side panel searches again, then creates each one it does not find: " +
        fresh.map(function (o) { return "<b>" + esc(o.check ? o.check.name : o.name) + "</b>" + (o.check ? " (" + esc(o.check.type || (o.check.etype !== "legal entity" ? o.check.etype : "no legal form")) + ")" : ""); }).join(", ") + ".</p>";
      if (near.length) h += '<p class="runwarn">The side panel asks you about ' + plural(near.length, "possible duplicate") + ": " +
        near.map(function (o) { return "<b>" + esc(o.name) + "</b> against " + esc(entityList(o.check.near)); }).join("; ") + ".</p>";
      if (n > 10) h += '<p class="runwarn">This is a long run. The side panel can lose track of a long message, so check the first few plants before you leave it. 5 or 10 at a time is safer.</p>';
      h += '<ol class="runlist">' + run.picked.map(function (x) {
        return "<li><b>" + esc(x.p.name) + "</b>" + (x.p.state ? ", " + esc(x.p.state) : "") + "<ul>" + x.lines.map(function (l) { return runLineHtml(x.p, l); }).join("") + "</ul></li>";
      }).join("") + "</ol>";
      h += '<p class="err" id="run-err" role="alert"></p>';
      return h + '<div class="actions">' + (Object.keys(sentMap()).length ? '<button type="button" data-runact="back"' + tipAttrs("forget the most recent copy, so its plants go out in the next run, and set the changes that copy accepted back to undecided. It does not undo anything already typed into the database") + ">undo most recent copy</button>" : "") +
        '<button type="button" data-runact="close">close</button>' + (n ? '<button type="button" class="dlg-ok" data-runact="copy">' + (run.fresh && !RUN.practice ? "accept and copy " : "copy ") + plural(n, "plant") + "</button>" : "") + "</div>";
    }
    function showRun() {
      var dlg = $("dialog"), run = chromeRun(runSize(), RUN.practice), text = chromeRunText(run.picked, RUN.practice);
      dlg.setAttribute("data-kind", "run");
      dlg.innerHTML = runDialogHtml(run, text);
      RUN.now = {run: run, text: text};
      if (!dlg.open) dlg.showModal();
    }
    function onRunDialog(e) {
      var dlg = $("dialog");
      if (dlg.getAttribute("data-kind") !== "run") return;
      var size = e.target.closest("button[data-runsize]"), act = e.target.closest("button[data-runact]"), what = act && act.getAttribute("data-runact");
      if (size) {
        RUN.size = +size.getAttribute("data-runsize");
        try { localStorage.setItem(RUN_SIZE_KEY, String(RUN.size)); } catch (err) { /* ignore */ }
        showRun();
      } else if (what === "close") dlg.close();
      else if (what === "back") {
        // undo most recent copy (Baird 2026-12-23): the run is forgotten, so its plants go out again, and each accept that copy saved goes back to undecided.
        // An accept is the copy's own when the run marked it (third value), or, for a run copied before the mark existed, when it was saved within a minute of the copy.
        // A change given another call since is left alone.
        var m = sentMap(), last = Object.keys(m).reduce(function (a, k) { return Math.max(a, m[k][0]); }, 0);
        var keys = Object.keys(m).filter(function (k) { return m[k][0] === last; });
        var undo = keys.map(function (k) { return A.LINE_BY_KEY[k]; }).filter(function (l) {
          if (!l || cur(l) !== "accept") return false;
          var r = m[l.key], dt = Date.parse(l.decided_at || "") - last;
          return r[2] === 1 || (r[2] === undefined && dt > -5000 && dt < 60000);
        });
        if (RUN.saving) return;
        var forget = function () { keys.forEach(function (k) { delete m[k]; }); saveSent(); };
        if (!undo.length || !A.Store.caps.decide) { forget(); showRun(); A.toast("the last copy is undone: its plants will go out again"); return; }
        RUN.saving = true;
        A.commit(undo.map(function (l) { return {key: l.key, undo: true}; }), "undo of the last copy for Chrome").then(function () {
          RUN.saving = false;
          forget();
          A.changed();
          showRun();
          A.toast("the last copy is undone: " + plural(undo.length, "change") + " back to undecided");
        }).catch(function (err) {
          RUN.saving = false;
          var box = $("run-err");
          if (box) box.textContent = "The undo was not saved (" + err.message + "). Press the button again.";
        });
      } else if (what === "copy" && RUN.now && RUN.now.text) {
        var m0 = sentMap(), at = Object.keys(m0).reduce(function (a, k) { return Math.max(a, m0[k][0] + 1); }, Date.now()), now = RUN.now;     // never the same stamp as an earlier run, so "put the last run back" takes one run
        var n = now.run.picked.length, live = !RUN.practice, lines = [];
        now.run.picked.forEach(function (x) { lines = lines.concat(x.lines); });
        var fresh = live ? lines.filter(function (l) { return !cur(l); }) : [];
        if (fresh.length && !A.Store.caps.decide) return A.notYet();
        if (RUN.saving) return;
        // the copy comes first, while the click still allows it; the accepts follow, and the run counts as copied only once they are saved
        A.copyText(now.text, plural(n, "plant") + " copied for Claude in Chrome" + (live ? "" : " (practice database)") + ": paste into the side panel on the GEM web form");
        var done = function () {
          if (live) { lines.forEach(function (l) { sentMap()[l.key] = [at, sentMark(l), fresh.indexOf(l) >= 0 ? 1 : 0]; }); saveSent(); }
          dlg.close();
        };
        // "saved" means in the shared log, not only in this browser: the accepts of a run of 2026-12-23 were remembered as copied and then lost.
        // After a failed save the accepts already show on the page, so a second press has none to add and only tries the shared log again.
        var St = A.Store, unsaved = live && St.settled && St.status().state === "error";
        if (!fresh.length && !unsaved) return done();
        RUN.saving = true;
        (fresh.length ? A.commit(fresh.map(function (l) { return {key: l.key, decision: "accept", via: "chrome-run"}; }), "accept on " + plural(fresh.length, "change") + " copied for Chrome") : Promise.resolve()).then(function () {
          return St.settled ? St.settled() : null;
        }).then(function () {
          RUN.saving = false;
          done();
          A.refilter(true);
        }).catch(function (err) {
          RUN.saving = false;
          var box = $("run-err");
          if (box) box.textContent = "The accepts were not saved (" + err.message + "), so do not paste this run yet. Press the copy button again.";
        });
      }
    }
    function onRunPractice(e) {
      if (e.target && e.target.id === "run-practice") { RUN.practice = !!e.target.checked; showRun(); }
    }
    function chromeButton(p) {
      var k = cardKind(p);
      if (p.statewide || k === "watch" || noChanges(p)) return "";
      var n = p.lines.filter(function (l) { return l.kind !== "checked" && cur(l) === "accept"; }).length;
      return '<button type="button" class="bulk chrome" data-chrome="1"' +
        tipAttrs(n ? "copy this plant's " + plural(n, "accepted change") + " as a message to paste into Claude in Chrome on the GEM web form, with a link to the instructions page it follows" :
                     "nothing here is accepted yet: this copies every proposed change that is not rejected for Claude in Chrome") + ">&#10697; copy for Chrome</button>";
    }

    function info(savedWhere) {
      return "<h3>how this works</h3>" +
        "<p>This page shows the <b>edits a research batch proposes</b> for the Global Oil and Gas Plant Tracker. " +
        "Nothing here is in the GEM database yet, and nothing on this page can write to it. Your job is to say yes or no to each edit.</p>" +
        "<h4>what you see</h4>" +
        "<ul>" +
        "<li><b>Left list:</b> every plant in this scope, on three tabs. <b>Suggestions</b> holds the batch's changes to plants GEM tracks, in two sections. <b>Plants</b>: one card per tracked plant the batch proposes changes for, with its questions and owners to create. " +
        "<b>Watch list</b>: one card per tracked plant with something to keep an eye on. " +
        "<b>To check</b> holds the plants the batch proposed nothing for. Each shows one line, <b>no suggested changes</b>: look the plant over, set its Last Updated and Research status in the database, then mark it <b>checked</b> (or <b>hold for later</b>). A plant with suggestions stays on the suggestions tab, but its units in development that were not updated this cycle (Last Updated blank or before the cycle start) and have nothing suggested get a second card here, <b>units to check</b>, with those units highlighted. That is how the page can say every plant was looked at. A plant whose every unit already shows a Last Updated from this cycle loads grayed out as already checked in the database, so hide done drops it. <b>New</b> holds everything the batch proposes adding: one card per plant GEM does not track yet, and one \"new units at\" card per tracked plant with new unit rows, leads, or questions on whether something is new to the tracker (a possible duplicate, whether a unit exists, whether it passes the size threshold). It splits them into two sub-tabs: <b>new plants and units</b>, the major decisions, where the batch wrote the row for a new plant or new units; and <b>leads and questions</b>, the cards with only leads, watch items or questions and no row yet. " +
        "A plant can have a card in each section; the cards link to each other. Click a card to open it.</li>" +
        "<li><b>Card:</b> a plant's proposed changes, one per cell, grouped by unit. Each change shows the cell as it is <b>now</b> and the <b>proposed</b> value, " +
        "plus the source links that back it. A new link is <b>added next to</b> the links already in the Data Source cell. It never replaces one. " +
        "An addition or watch card has no tabs: its rows and items are all on one page.</li>" +
        "<li><b>Status filter:</b> the page opens on the plants <b>in development</b> (announced, pre-construction, construction, shelved and shelved-inferred) plus the plants new to the database, because the update is about them. " +
        "Below them, <b>other statuses - priority</b> (on by default) brings in the plants outside in development where a card suggests a status change, a planned retirement or a retired year, or asks about one; untick it to hide them. A card brought in that way says so in its head. " +
        "Operating, retired, cancelled and the other statuses are off until you tick them under <b>other statuses</b> in the status menu; an <b>active filters</b> button in the filter bar shows when one is on; click it to see the filters and clear one.</li>" +
        "<li><b>Major / minor:</b> a <b>major change</b> moves a value: it fills a blank, changes or clears a value, sets a plant-wide field, or adds a row. " +
        "A <b>minor change</b> means the value stands and only a source link is added (the value was checked again, or the cell already has a link), or the edit is to Status Detail. " +
        "The card opens on the major changes tab. The <b>+</b> next to it opens the <b>minor changes</b>, <b>items</b> and <b>everything</b> tabs, after a reminder that they are not an expected part of the regular update (<b>Show anyway</b> opens them, <b>OK, I understand</b> leaves them folded), and the <b>&minus;</b> folds them away again. A minor change loads as <b>held</b> and grayed out until you accept or reject it.</li>" +
        "<li><b>Color:</b> green means one fully checked source (a status change needs two independent publishers), yellow means one source or a partial match, and red means weak. " +
        "<b>unrated</b> means no rating. Green changes default to accept; the rest default to hold.</li>" +
        "<li><b>Tags:</b> a tag marks something to look at. A change with no confidence tag is high confidence, and a link with no mark beside it loaded, states the value and names the plant. A link that failed a check shows an ✗ and which check.</li>" +
        "<li><b>Location:</b> a proposed point shows two satellite pictures, the point GEM has now and the proposed one, with links to the satellite view and the pin. A <b>needs a second look</b> chip means the researcher was unsure: check the point in the picture before accepting.</li>" +
        "<li><b>Plant-wide:</b> a plant-level field such as the location or the owner is repeated on every unit row, so one accept covers all of them.</li>" +
        "<li><b>Copy for Chrome:</b> the button at the top right of a card (or press <kbd>c</kbd>) copies the plant's <b>accepted</b> changes as one message: the plant's database page to open, each change with its current and new value and the links to add, the changes to leave alone, and a link to the public instructions page that says how to fill in the form. " +
        "Paste it into the Claude in Chrome side panel on the GEM web form. The extension must be allowed to open raw.githubusercontent.com to read the instructions. The page itself never writes to the database. Accept the changes first: with nothing accepted yet, the button copies every proposed change that is not rejected.</li>" +
        "<li><b>Copy batch for Chrome:</b> the button above the plant list copies the accepted changes of several plants in view as one message. Pick 5, 10, 20, 50 or all, read the list of changes, then copy. " +
        "It leaves out changes that wait for a new owner or operator, and starts the next run after the plants already copied from this browser. On the <b>new</b> tab the same button copies the next 5 or 10 new plants and new units: " +
        "for a plant GEM does not track yet, the side panel creates the project itself, starting from the database's front page, then fills it in.</li>" +
        "<li><b>Items</b> tab: questions the researcher raised, plants and projects to watch, and owners or operators to create. They take a call and a note, but they never change a cell.</li>" +
        "<li><b>Checklist:</b> every change and item is sorted into one of the groups of the GOGPT QC/Country checklist. " +
        "The <b>checklist</b> menu under <b>more filters</b> shows one group at a time, decided or not.</li>" +
        "<li><b>Validation report:</b> a gray box headed <b>The database's validation report says</b> means the change answers an error on GEM's validation report.</li>" +
        "<li><b>Filters:</b> the <b>country</b>, <b>state</b> and <b>status</b> menus, decision and search sit in the bar at the top. The <b>plant type</b> menu splits backup and emergency power from primary power, meaning plants that run as a main supply to the grid, an industrial site or a data center; a data center whose generators run as non-emergency prime or bridge power counts as primary power. The <b>IRP</b> box under primary power hides every finding from a utility resource plan when unticked. " +
        "<b>more filters</b> holds kind, checklist, attribute, batch, confidence and decided by, and <b>reset</b> clears them all. <b>hide done</b> drops the plants whose changes all have a call, even when a question on them is still open. Turn it off to see those questions.</li>" +
        "</ul>" +
        "<h4>your four calls</h4>" +
        "<ul>" +
        "<li><b>accept:</b> yes, this edit goes into the actions workbook.</li>" +
        "<li><b>hold:</b> not sure yet, leave it open. If another value is right, hold the change and write the value and its link in the note. The researcher looks at it again.</li>" +
        "<li><b>reject:</b> no, do not apply this.</li>" +
        "</ul>" +
        "<p><b>A plant with no suggested changes</b> takes two calls instead: <b>checked</b> (you looked at it and set its Last Updated and Research status in the database) and <b>hold for later</b>.</p>" +
        "<h4>the five kinds of item</h4>" +
        "<ul>" +
        "<li><b>Question about existing data:</b> the researcher doubts something already in GEM: a value that could not be checked, two sources that disagree, a possible duplicate. " +
        "Calls: <b>confirmed</b> (the question stands and goes into the evidence file), <b>dismissed</b> (closed), <b>needs research</b> (back to the researcher).</li>" +
        "<li><b>Watch item, new to the tracker:</b> a plant or project GEM does not track at all yet. It is on the watch list for a named reason, such as no generator named yet, under the size threshold or a possible duplicate, with a date to look again. A project with one checked source that names it is a new row, not a watch item. It sits under proposed additions.</li>" +
        "<li><b>New unit lead</b> or <b>new plant lead:</b> the researcher found signs of a new unit or plant but not enough to write the row. It sits under proposed additions, beside the rows that are ready.</li>" +
        "<li><b>Watch item, existing plant:</b> something to keep an eye on at a plant GEM already tracks: a permit in progress, an expansion, a retirement date to confirm. The plant's row is not changed by the item. It sits under the watch list.</li>" +
        "<li><b>New owner or operator to create:</b> a company that is not in GEM's entity list. Claude in Chrome creates it from the Owner box of the web form when the ownership change goes in, after searching for it first.</li>" +
        "</ul>" +
        "<p><b>A new row</b> is titled <b>New unit</b> (a unit row under a plant GEM already tracks; the right-hand side names the plant) or <b>New plant</b> (with its unit rows under it; one call covers them all). " +
        "A red <b>queue only, no other source</b> tag means the only source is a grid operator's interconnection queue, or a page that copies one, so nothing else shows the project is real. The plant list shows the same tag, and the copy for Chrome list repeats it. " +
        "A new row carries a source tag only when a link needs a look: <b>1 of 2 sources verified</b> means one of the two links was not found to state a value, and <b>no source verified</b> means none was, so read the sources before accepting. " +
        "A new row has no confidence tag.</p>" +
        "<p><b>Utility resource plans</b> (IRP, United States only): when a finding comes from one, the unit's IRP box in the database needs a tick. The copied edits say so, and the close-out panel lists the units under row 37.</p>" +
        "<p><b>Watch items and leads take their own calls</b> instead of accept and reject: <b>incorporate into database</b> (it belongs in GEM now; the researcher writes it up as a full edit for the next batch), " +
        "<b>hold</b> (keep watching), <b>send to possible updates</b> (park it on the possible-updates sheet for a later cycle), and <b>remove from watchlist</b> (drop it, with a note saying why). " +
        "A lead has one more: <b>research further</b> (it goes on the next batch's briefs for a closer look before anyone adds it). " +
        "A candidate staged in two batches shows an \"also staged in\" chip: decide it once and give the copy the same call.</p>" +
        "<h4>what happens when you accept</h4>" +
        "<ol>" +
        "<li>Your click is saved at once in the decision log" + savedWhere + ". The GEM database is <b>not</b> touched.</li>" +
        "<li>When the batch is built, every accepted change goes into the <b>actions workbook</b> and the evidence file. Held and rejected changes are listed there as left out.</li>" +
        "<li>Someone then types the accepted changes into the GEM web form, by hand or with Claude in Chrome (see <b>Copy for Chrome</b>), with a person approving every save.</li>" +
        "</ol>" +
        "<h4>good to know</h4>" +
        "<ul>" +
        "<li><b>Undo:</b> click the pressed button again, or press <kbd>u</kbd>. Nothing is deleted; the log just records the undo.</li>" +
        "<li>A grayed change is already decided or held. A bright change still needs you.</li>" +
        "<li><b>decision log</b> at the top pushes your new calls to the shared log and opens the log.</li>" +
        "<li><b>help</b> holds this guide, <b>methods</b> (how each state or country was researched before it reached this page), the keyboard shortcuts (or press <kbd>?</kbd>) and <b>record issues</b>, the shared doc for problems with the page itself.</li>" +
        "<li><b>display</b> switches light and dark and changes the page's colors.</li>" +
        "</ul>";
    }

    // "how we research": the steps every US state and every country goes through before its suggestions reach the page (Baird 2026-12-11).
    // Plain language for reviewers; the working rules are gogpt-researcher's CLAUDE.md, docs/workflows.md and the Update and Discovery SOPs, and this text follows them
    function researchInfo() {
      return "<h3>how each state or country is researched</h3>" +
        "<p>Each page covers one or more <b>scopes</b>: a US state or a whole country. Every scope goes through the same steps before its suggestions reach this page. " +
        "No step writes to the GEM database. Everything ends here, as a suggestion for a person to accept or reject.</p>" +
        "<h4>1. Start from the database</h4>" +
        "<ul>" +
        "<li>A fresh download of every combustion plant in GEM, cut down to oil and gas. Coal and bioenergy rows stay visible for coal-to-gas conversions and shared sites.</li>" +
        "<li>The database's own <b>validation report</b>, its <b>no tracker found</b> list and its <b>Assigned Comments</b> for the scope. Every validation item on a gas or oil unit gets an edit with a source, or a question that says where we looked and found nothing.</li>" +
        "<li>Every <b>Data Source link already in GEM</b> is opened again. A dead link gets a saved copy from the Wayback Machine where one exists.</li>" +
        "<li>Rows a colleague already updated this cycle are changed only when a document disagrees with them.</li>" +
        "</ul>" +
        "<h4>2. Prove the sources open</h4>" +
        "<ul>" +
        "<li>Each scope has a written list of the sources that cover the whole state or country: the <b>complete air permit record system</b> (not just the public notice feed), the utility commission's dockets, <b>local planning records</b> (city, county and township agendas, rezonings, tax abatements, building permits), grid operator queues, resource plans and news.</li>" +
        "<li>Each one is opened before research starts, and a sample is saved. A page that refuses a plain download is tried again as a browser, then in real Chrome, then as a saved copy in the Wayback Machine. A search form or a paged table is never a stop: a script reads it.</li>" +
        "<li>A source that stays closed after every route is written down in the scope's <b>access ledger</b>, with every route tried and what a person must do instead, such as a phone call or a records request.</li>" +
        "</ul>" +
        "<h4>3. Collect every lead (the discovery part)</h4>" +
        "<p>Scripts read each of these sources in full. Every lead must get an answer before the batch can pass: added, matched to a plant GEM has, or put on the watch list with a reason.</p>" +
        "<ul>" +
        "<li><b>Air permits:</b> every facility in the permit system and its documents. Facilities that look like power plants but match no GEM plant become leads.</li>" +
        "<li><b>Interconnection queues</b> (US): every live gas, oil or fuel-not-shown request of 50 MW or more, or of unknown size, read market by market.</li>" +
        "<li><b>Data centers:</b> every site with generators. A backup fleet whose engines add up to 50 MW (20 MW in the EU and UK) is an add, and so is one of unknown size.</li>" +
        "<li><b>Resource plans:</b> the newest plan of every utility, cooperative, municipal utility and grid planner, read from start to end, including the alternative portfolios. A gas project in a draft plan is enough to add it.</li>" +
        "<li><b>Commission dockets and local records</b>, opened for every lead and every plant in development. They often name a project long before an air permit exists.</li>" +
        "<li><b>Federal data</b> (US): every plant in the Energy Information Administration's monthly generator list that GEM lacks. The same file, the Environmental Integrity Project list and the Sierra Club list are used to match plant IDs.</li>" +
        "<li><b>Captive power at LNG terminals:</b> the LNG team's captive power workbook, used as a list of leads.</li>" +
        "</ul>" +
        "<h4>4. Research every plant</h4>" +
        "<ul>" +
        "<li>A research agent takes one plant, or a few related plants, with a brief: its rows in GEM, its open validation items, the leads that match it and its existing links. It checks status and dates, capacity, owners, technology and fuel, start and retirement years, and the location.</li>" +
        "<li>A link counts only when the page states the value for this plant, not just when it loads. One fully checked source is enough. A status change needs two independent publishers to be green. GEM's own wiki and website are never cited.</li>" +
        "<li><b>Location:</b> a plant with an approximate or blank point gets an address search, geocoding and a look at the satellite picture. A point the agent was unsure of carries a <b>needs a second look</b> chip.</li>" +
        "<li>Status Detail and Notes are only ever added to, on top of the text already there. Data Source cells only gain links; none is removed.</li>" +
        "</ul>" +
        "<h4>5. Decide what is new</h4>" +
        "<ul>" +
        "<li>A final pass puts the plant results and the leads together. A project GEM lacks becomes a new row as soon as one checked source names it, places it in scope and gives a capacity, or none. A missing start year, owner or exact point does not hold it back.</li>" +
        "<li>Every new plant is checked for duplicates against GEM by name, county and distance, and against the web form's own save rules (a unique name, a fuel and technology on every unit, a dated milestone, a source for every value).</li>" +
        "<li>The watch list is only for seven named cases: no generator named yet, under the size threshold, drive or storage not settled, a possible duplicate, one option in a plan, belongs to another tracker, or nothing could be checked. Each has a date to look again. Batteries and other storage are never raised.</li>" +
        "</ul>" +
        "<h4>6. Check, then build this page</h4>" +
        "<ul>" +
        "<li>A checking script runs dozens of rules before anything is published: every lead answered, every listed source searched or its wall recorded, notes in plain language that say where to find each value, every question in four parts (question, finding, recommendation, notes).</li>" +
        "<li>Then the batch builds this page, the actions workbook and an evidence file that holds the reasoning.</li>" +
        "</ul>" +
        "<h4>US states and countries</h4>" +
        "<p>Both run every step above. US states also read the interconnection queues, match federal plant IDs and use the US resource plans tab of the Update sheet. " +
        "Countries use the national permit register, the grid operator's plans and the local records in their place. The size threshold is 50 MW, or 20 MW in the EU and UK.</p>" +
        "<p>A step can be cut short by the world, for example when a state agency's site is down. When that happens the batch says so in its notes and in the access ledger, and the step is checked again before the state is closed out.</p>";
    }
    function showResearch() {
      var dlg = $("dialog");
      dlg.setAttribute("data-kind", "info");
      dlg.innerHTML = researchInfo() + '<div class="actions"><button type="button" id="dlg-close">close</button></div>';
      $("dlg-close").onclick = function () { dlg.close(); };
      dlg.showModal();
      dlg.scrollTop = 0;
    }

    // the error text the database's validation report gave for a line or an item answering it
    function verrBox(o) {
      var errs = o.validation_errors || [];
      if (!errs.length) return "";
      return '<div class="verr"><span class="verr-h">The database\'s validation report says</span>' + errs.map(function (e) { return "<div>" + esc(e) + "</div>"; }).join("") + "</div>";
    }

    return {
      name: "gogpt",
      cards_key: "plants",
      words: {card: "plant", cards: "plants", line: "change", lines: "changes"},
      searchPlaceholder: "plant name / GEM id / unit",
      pidTip: "click to copy the GEM plant id",
      references: true,
      // the vocabularies: the built page's tracker block (TrackerConfig.page_block) wins for calls and note rules, so the watch-item calls stay in step with review_app/checklist.py WATCH_CALLS; these are the fallbacks
      line_kinds: ["fill", "change", "delete", "plant", "reverified", "new_row", "checked"],
      item_kinds: ["concern", "monitor", "entity", "other"],
      item_calls: TB.item_calls || {concern: ["confirmed", "dismissed", "needs_research"], monitor: ["add_to_database", "hold", "possible_updates", "research_further", "remove"]},
      other_calls: TB.other_calls || ["noted", "todo", "dismissed"],
      note_required: TB.note_required || ["monitor:remove"],
      // "research further" is a call on a lead only: a plain watch item never offers it
      itemCalls: function (kind, it) {
        if (kind !== "monitor" || isLead(it)) return null;
        var all = (TB.item_calls && TB.item_calls.monitor) || ["add_to_database", "hold", "possible_updates", "research_further", "remove"];
        return all.filter(function (c) { return c !== "research_further"; });
      },
      kind_label: KIND_LABEL,
      kind_tip: KIND_TIP,
      kindLabel: function (o, KL) { return o.kind === "monitor" ? (isLead(o) ? LEAD_LABEL[o.lead_for] : MONITOR_LABEL[o.monitor_kind] || KL.monitor) : (KL[o.kind] || o.kind); },
      kindTip: function (o, KT) {
        if (o.kind === "monitor") return (isLead(o) ? KT.lead : KT[o.monitor_kind]) || "";
        if (o.kind === "concern" && o.question) return concernHead(o) + " " + KT.concern;   // the generic heading moves to the chip when the question is the headline
        return KT[o.kind] || "";
      },
      call_label: {add_to_database: "incorporate into database", hold: "hold", possible_updates: "send to possible updates", research_further: "research further", remove: "remove from watchlist", needs_research: "needs research"},
      call_help: {add_to_database: "this belongs in GEM now: the researcher turns it into a full edit (a new row or a change) for the next batch",
                  hold: "not sure yet, leave it on the watchlist", possible_updates: "goes on the possible-updates sheet for a later cycle",
                  research_further: "worth a closer look before anyone adds it: the lead goes on the next batch's briefs",
                  remove: "take it off the watchlist for good; say why in the note"},
      call_hint: {concern: "confirmed: the concern stands and goes into the evidence file. dismissed: closed, nothing to do. needs research: back to the researcher for another pass",
                  monitor: "incorporate into database: this belongs in GEM now, the researcher writes it up as a full edit. hold: keep watching. send to possible updates: park it on the possible-updates sheet for a later cycle. research further (leads only): a closer look in the next batch before it is added. remove from watchlist: drop it, with a note saying why",
                  other: "noted: seen. todo: to do later. dismissed: closed"},
      sev_tip: {major: "major change: a cell value moves. A blank is filled, a value is changed or cleared, a plant-wide field is set, or a row is added",
                minor: "minor change: the value stands and only a source link is added (it was checked again, or the cell already has a link), or the edit is to Status Detail"},
      tier_tip: TIER_TIP,
      hideFields: ["headline", "gem_unit_id", "unit_name", "group", "group_label", "checks", "monitor_kind", "lead_for", "pm_flag", "pm_note", "pm_by", "duplicate_of", "concern_type_raw", "plant_name", "validation_errors", "validation_fix", "proposed_value", "ready", "queue_only", "question", "finding", "merged_from", "recommendation_raw"],
      itemFacets: ["group"],
      store: {flag: "/api/flag"},
      QK: {decision: "d", kind: "k", group: "g", tier: "t", dir: "dir", column: "col", q: "q", country: "c", state: "st", status: "sts", dc: "dc", noirp: "nirp", by: "by", captive: "cap"},
      routeEmpty: "all",         // every status (or country, state) ticked is written as "all" in the address, since the status default is not empty

      slots: {
        "header-buttons": '<button type="button" id="research-btn" data-after="info-btn" aria-label="how each state or country is researched"' +
          ' data-tip="how each state or country on this page was researched before its suggestions got here">methods</button>',
        "queue-pane": '<div id="qtabs" class="tabs qtabs" role="tablist" aria-label="queue"></div><div id="qsubs" class="tabs qtabs qsubs" role="tablist" aria-label="new" hidden></div>' +
          // the plants heading sits above the list, not in it, so the batch button stays in view and stays there when a run empties the list (Baird 2026-12-24)
          '<div id="qhead" class="qhead"><button type="button" id="run-btn" class="runbtn" aria-label="copy batch for Chrome" data-tip="copy the changes of the next 5, 10, 20, 50 or all plants in this list as one message for Claude in Chrome; on the new tab, the next 5 or 10 new plants and new units; shows the list first">copy batch &rarr;</button></div>',
        "filters": '<span id="f-country" class="countries" role="group" aria-label="country" hidden></span><span id="f-state" class="countries" role="group" aria-label="state" hidden></span><span id="f-status" class="countries" role="group" aria-label="status" hidden></span>' +
          '<span id="f-dc" class="countries ptype" role="group" aria-label="plant type"></span>' +
          '<label data-after="f-kind" id="f-group-label"><span data-tip="the group of the GOGPT QC/Country checklist every change and item is sorted into; pick one to see everything in it, decided or not">checklist</span> <select id="f-group"></select></label>'
      },

      // ---- filters ----
      defaults: function () { return {group: "", country: [], state: [], status: devDefault(), dc: "", noirp: false, captive: false}; },
      // items (questions, watch items, entity checks) sit beside the edits whenever a checklist group is on;
      // on an addition or watch card the items ARE the card, so they stay in view whatever the filters say
      itemsInView: function (fs, o, p) { return !!(fs.group || fs.captive || (p && cardKind(p) !== "plant")); },
      match: function (o, p, fs, skip) {
        if (skip !== "group" && fs.group && groupOf(o) !== fs.group) return false;
        if (fs.captive && !isCaptive(o)) return false;
        if (skip !== "country" && fs.country.length && fs.country.indexOf(p.country) < 0) return false;
        if (skip !== "state" && fs.state.length && fs.state.indexOf(p.state) < 0) return false;
        if (skip !== "dc" && dcMode(fs.dc) && backupSides(p).indexOf(dcMode(fs.dc)) < 0) return false;
        if (skip !== "irp" && fs.noirp && o.irp) return false;
        if (skip !== "status" && fs.status.length && !statusOn(p, fs.status)) return false;
        return true;
      },
      facetVal: function (o, facet) { return facet === "group" ? groupOf(o) : o[facet]; },
      renderChips: function () {
        renderScope();
        renderCountries();
        var groups = D().groups || [], gids = groups.map(function (g) { return String(g.id); }), gl = {};
        groups.forEach(function (g) { gl[String(g.id)] = (g.id === "other" ? "" : g.id + " · ") + g.label; });
        if (gids.indexOf("other") < 0 && A.LINES.concat(A.ITEMS).some(function (o) { return groupOf(o) === "other"; })) { gids.push("other"); gl.other = "other"; }
        A.facetSelect("f-group", "group", gids, gl);
      },
      selectFilters: ["group"],
      initFilters: function () {
        // a menu's select-all button and its checkboxes; all ticked is the same as none ticked
        function menu(id, field, values) {
          var box = $(id);
          box.onclick = function (e) {
            if (!e.target.classList.contains("ctoggle")) return;
            e.stopPropagation();
            var on = Array.prototype.every.call(box.querySelectorAll("input[type=checkbox]"), function (i) { return i.checked; });
            rememberStates();
            var had = stateChoices().length > 0;
            FS()[field] = on ? [NO_COUNTRY] : [];
            after(field, had);
          };
          box.onchange = function () {
            var boxes = box.querySelectorAll("input[type=checkbox]"), sel = Array.prototype.filter.call(boxes, function (i) { return i.checked; }).map(function (i) { return i.value; });
            rememberStates();
            var had = stateChoices().length > 0;
            FS()[field] = sel.length === boxes.length ? [] : sel.length ? sel : [NO_COUNTRY];
            after(field, had);
          };
        }
        // changing the countries can take the state menu away: drop states that are no longer offered
        function after(field, had) {
          if (field === "state") rememberStates();
          if (field === "country") reconcileStates(had);
          A.changed();
        }
        menu("f-country", "country");
        menu("f-state", "state");
        // the status menu: the group box ticks or unticks its statuses, the toggle button does every box in the menu; all ticked is the same as none ticked
        var rb = $("research-btn"), ib = $("info-btn");
        if (rb) rb.onclick = showResearch;
        if (ib) { ib.textContent = "guide"; ib.setAttribute("data-tip", "what the page shows and what each call does"); }     // the shared app calls it "how to" (Baird 2026-12-11)
        var sbox = $("f-status");
        function statusBoxes() { return Array.prototype.slice.call(document.querySelectorAll("#f-status input[value]:not(:disabled)")); }
        function setStatus() {
          var boxes = statusBoxes(), sel = boxes.filter(function (i) { return i.checked; }).map(function (i) { return i.value; });
          FS().status = sel.length === boxes.length ? [] : sel.length ? sel : [NO_COUNTRY];
          A.changed();
        }
        sbox.onclick = function (e) {
          if (!e.target.classList.contains("ctoggle")) return;
          e.stopPropagation();
          var boxes = statusBoxes(), allOn = boxes.every(function (i) { return i.checked; });
          function apply() { statusBoxes().forEach(function (i) { i.checked = !allOn; }); setStatus(); }
          // "select all" ticks the other statuses too, so it asks first the way ticking one of them does
          if (!allOn && boxes.some(function (i) { return !i.checked && isOther(i.value); })) { confirmOther(apply); return; }
          apply();
        };
        function isOther(v) { return !!v && v !== NEW_DEV && v !== PRIORITY && !isDev(v); }
        // ticking a status outside in development (the "other statuses" box or one of its statuses) changes nothing until the researcher clicks "Show anyway"; "OK, I understand" or closing the popup leaves the filter as it was
        function confirmOther(redo) {
          var dlg = $("dialog");
          dlg.setAttribute("data-kind", "info");
          dlg.innerHTML = "<h3>other statuses</h3><p><b>NOTE:</b> Checking statuses that aren't explicitly in development is not an expected part of the regular update.</p>" +
            '<div class="actions"><button type="button" class="dlg-alt" id="dlg-show">Show anyway</button><button type="button" class="dlg-ok" id="dlg-ok">OK, I understand</button></div>';
          $("dlg-ok").onclick = function () { dlg.close(); };
          $("dlg-show").onclick = function () { dlg.close(); redo(); };
          dlg.showModal();
        }
        // tick the group box or the one status, and the statuses under the group, then filter
        function tickStatus(group, value) {
          var t = group ? sbox.querySelector('input[data-group="' + group + '"]') : Array.prototype.filter.call(sbox.querySelectorAll("input[value]"), function (i) { return i.value === value; })[0];
          if (!t || t.disabled) return;
          t.checked = true;
          if (group) Array.prototype.forEach.call(sbox.querySelectorAll("input[value]:not(:disabled)"), function (i) { if (!isPseudo(i.value) && isDev(i.value) === (group === "dev")) i.checked = true; });
          setStatus();
        }
        sbox.onchange = function (e) {
          var g = e.target.getAttribute("data-group"), v = e.target.value;
          var other = g ? g === "rest" : isOther(v);
          if (other && e.target.checked) {
            renderStatus();     // the tick is not applied: draw the menu from the filter as it still is
            confirmOther(function () { tickStatus(g, v); });
            return;
          }
          if (g) Array.prototype.forEach.call(sbox.querySelectorAll("input[value]:not(:disabled)"), function (i) { if (!isPseudo(i.value) && isDev(i.value) === (g === "dev")) i.checked = e.target.checked; });
          setStatus();
        };
        // the plant type menu: both ticked or none ticked shows every plant (unticking the last box ticks both again)
        $("f-dc").onchange = function (e) {
          if (e && e.target && e.target.getAttribute && e.target.getAttribute("data-irp")) { FS().noirp = !e.target.checked; A.changed(); return; }
          var on = Array.prototype.filter.call(this.querySelectorAll("input[type=checkbox]:not([data-irp])"), function (i) { return i.checked; }).map(function (i) { return i.value; });
          FS().dc = on.length === 1 ? on[0] : "";
          A.changed();
        };
        // the plant type menu sits after the search bar, just before the more filters button group (not inside it)
        var fm = $("f-more"); fm = fm.closest(".fbtns") || fm; fm.parentNode.insertBefore($("f-dc"), fm);
        // kind and checklist sit with the other less-used filters
        var more = $("more-filters"), first = more.firstElementChild;
        [$("f-kind").closest("label"), $("f-group-label")].forEach(function (l) { if (l) more.insertBefore(l, first); });
        document.addEventListener("click", function (e) {
          Array.prototype.forEach.call(document.querySelectorAll("#f-country details, #f-state details, #f-status details, #f-dc details"), function (d) { if (d.open && !d.contains(e.target)) d.open = false; });
        });
      },
      syncControls: function () {
        var fs = FS();
        fs.dc = dcMode(fs.dc);
        pruneWhere();
      },
      activeChips: function (chipFn, when) {
        var fs = FS();
        if (when === "before") {
          // the status filter differs from its default (in development, new in development and the priority box): a chip says how
          var sel = fs.status || [];
          if (!isDefaultStatus(sel)) {
            var text, rest = sel.filter(function (x) { return x !== NO_COUNTRY && !isPseudo(x) && !isDev(x); });
            if (!sel.length) text = "status: all";
            else if (sel.length === 1 && sel[0] === NO_COUNTRY) text = "status: none";
            else {
              var dev = sel.filter(isDev), parts = [];
              if (dev.length === DEV_LABEL.length) parts.push("in development"); else parts = parts.concat(dev.map(statusBase));
              parts = parts.concat(rest);
              [NEW_DEV, PRIORITY, NEW_OTHER].forEach(function (s) { if (sel.indexOf(s) >= 0) parts.push(s); });
              text = "status: " + parts.join(", ");
            }
            chipFn("status", text, false);
          }
          if (fs.kind) chipFn("kind", "kind: " + (KIND_LABEL[fs.kind] || fs.kind), true);
          if (fs.group) chipFn("group", "checklist: " + groupLabel(fs.group), true);
          if (dcMode(fs.dc)) chipFn("dc", "plant type: " + DC_LABEL[dcMode(fs.dc)], false);
          if (fs.noirp) chipFn("noirp", "IRP records hidden", false);
          if (fs.captive) chipFn("captive", "captive power (rows " + CAPTIVE_ROWS.join(", ") + ")", false);
        }
      },
      progressNote: function () {
        var tracked = trackedPlants(), done = tracked.filter(plantChecked).length;
        return (tracked.length ? " &middot; " + done + " of " + plural(tracked.length, "plant") + " checked" : "");
      },
      progressHtml: function () {
        var gs = groupStats();
        return '<h4>by checklist group</h4><table class="sumtab"><tr><th>group</th><th>open</th><th>total</th></tr>' +
          (D().groups || []).filter(function (x) { return !x.panel; }).map(function (x) {
            var s = gs[String(x.id)] || {open: 0, total: 0};
            return "<tr><td>" + esc((x.id === "other" ? "" : x.id + " · ") + x.label) + '</td><td class="num">' + (s.total && !s.open ? "✓" : s.open) + '</td><td class="num">' + s.total + "</td></tr>";
          }).join("") + "</table>";
      },

      // ---- derived data ----
      onReload: function (data) {
        ROW_LABEL = {};
        BY_PLANT = {};
        newRowsFirst(data.cards || data[TB.cards_key || "plants"] || []);
        (data.groups || []).forEach(function (g) { (g.rows || []).forEach(function (r) { ROW_LABEL[r.row] = r.label; }); });
      },
      prepare: function (p, i) {
        p.units = p.units || [];
        var id = plantId(p);
        // a plant's "<id>#check" card (its units to check, beside its suggestions) keeps its own slot so the plant card stays the plant's
        if (id && !p.statewide) (BY_PLANT[id] = BY_PLANT[id] || {})[p.check_of ? "check" : cardKind(p)] = i;
        p._hay = [p.name, p.pid, id, p.state].concat(p.units.map(function (u) { return u.gem_unit_id + " " + u.unit_name; })).join(" ").toLowerCase();
        // a minor change nobody has decided loads as held (grayed out): a page default, not a saved record, so a person's call replaces it
        p.lines.forEach(function (l) {
          if (A.sevOf(l) !== "minor" || cur(l)) return;
          l.decision = "hold"; l.reviewed = true; l.decided_by = null; l.decided_at = null; l._autohold = true;
        });
      },

      // ---- the queue and the checklist pane ----
      renderQueue: function () { renderQtabs(); if (VIEW !== "checklist") return false; renderChecklist(); return true; },
      // the queue lists one tab at a time; opening a card from the other tab (a link, j / k never cross) switches to it
      queueShows: inQueue,
      emptyOpen: function () { return EMPTY_OPEN && firstInQueue() == null; },
      // what the card pane says when the open tab lists nothing (Baird 2026-12-10)
      emptyNote: function () {
        if (QTAB === "check") return "<b>Nothing to check.</b><br>Every plant in development has either been updated this cycle or has suggestions on the suggestions tab to the left. A plant with suggestions shows up here only when one of its units in development has nothing suggested and was not updated this cycle.";
        if (QTAB === "new") return "<b>Nothing new to add.</b><br>The batch proposes no new plants, new units, leads or questions" + (NEWSUB === "rows" ? " with a row to add" : "") + " under the current filters.";
        return "";
      },
      beforeSelect: function (p) {
        EMPTY_OPEN = false;
        if (!p || inQueue(p)) return false;
        setQtab(qtabOf(p));
        if (QTAB === "new") setNewSub(newSubOf(p));
        return true;
      },
      hideItemsSwitch: false,
      hideDoneInFilters: true,
      // a card with changes is done once every change has a call, even with questions still open, so "hide done" drops it (Baird 2026-12-23, replacing
      // the 2026-12-14 rule that an open question kept it listed). A card of items only (leads, questions, watch) keeps the core rule: done once each has its call.
      // So does a card on the new tab (Baird 2026-12-28): its open questions and owners to create count as undecided, so it stays listed until they are answered
      cardDone: function (p) { return cardKind(p) !== "addition" && p.lines.some(function (l) { return A.counted(l); }) ? !p.lines.some(A.isOpen) : null; },
      cardsInView: plantsInView,      // the progress line counts plants once, like the header
      // a header before the first card of each section, with how many of its cards the pane shows
      queueSection: function (p, prev, shown) {
        var k = sectionOf(p);
        if (qtabOf(p) === "new") return "";      // the new tab's sub-tabs name its two sections
        if (k === "plant") return "";            // the plants come first and need no heading: the tab names and counts them
        if (prev && sectionOf(prev) === k) return "";
        var n = shown.filter(function (x) { return sectionOf(x) === k; }).length;
        return '<span' + tipAttrs(SECTION_TIP[k]) + ">" + esc(SECTION[k]) + '</span> <span class="n">' + n + "</span>";
      },
      queueRow: function (p, i, x) {
        var un = unitNames(p), k = cardKind(p);
        var cl = noChanges(p) ? p.lines[0] : p.to_check ? checkLineOf(p) : null;
        if (cl) {       // a plant on the to check tab: to check, checked, or held for later
          var d = cur(cl);
          x.badge = d === "accept" || preChecked(cl) ? '<span class="n">checked</span>' : d === "hold" ? '<span class="n todo">held for later</span>' : '<span class="n todo">to check</span>';
        }
        var where = p.statewide ? "statewide" : k === "watch" ? "watch" :
          k === "addition" ? (untracked(p) ? "new plant" : addCount(p, ", ")) :
          (p.units.length + " unit" + (p.units.length === 1 ? "" : "s"));
        return '<div class="pname">' + esc(p.name || "(no name)") +
          (un.length && k === "plant" ? ' <span class="pseg">' + esc(un[0]) + (un.length > 1 ? " +" + (un.length - 1) : "") + "</span>" : "") +
          '</div><div class="pmeta"><span>' + esc(p.statewide ? p.state : (untracked(p) ? "not in GEM yet" : plantId(p))) + " &middot; " + esc(where) +
          '</span>' + (queueOnlyCard(p) ? '<span class="queuetag"' + tipAttrs(QUEUE_TIP) + ">queue only</span>" : "") + '<span class="grow"></span>' + x.badge + '</div>' + (x.dots ? '<div class="dots">' + x.dots + "</div>" : "");
      },
      onQueueClick: function (e) {
        if (e.target.closest("li[data-captive]")) return selectCaptive();
        var g = e.target.closest("li[data-g]");
        if (g) selectGroup(g.getAttribute("data-g"));
      },

      // ---- lines ----
      lineBody: function (l) {
        if (l.kind === "new_row") return newRowBody(l);
        if (l.kind === "checked") return checkedBody(l);
        var h = verrBox(l) + A.pairTable(editValueRows(l) + siblingRow(l) + A.refRow(l));
        // a Latest Activity edit that bites (the dataset's bite sentence): why it is a major change, right under its value
        if (l.bite) h += '<div class="bite">' + esc(l.bite) + "</div>";
        return h + (l.location ? locationBlock(l.location) : "");
      },
      lineChips: function (l, base) {
        var chips = [];
        if (l.kind === "checked") return chips;        // the card head says what this line is, and there is no proposed value to rate
        if (l.kind === "new_row") {        // the title says new unit or new plant. No confidence chip: it reads the same on every new row
          if (l.queue_only) chips.push(queueOnlyChip());
          chips.push(readinessChip(l));
          base = [];
        }
        chips = chips.concat(ownerChips(l));
        if (l.bite) chips.push(chip("status trigger", "single", "this Latest Activity date changes the unit's status, or will within six months, through the inferred statuses (shelved after two years without news, cancelled after four): " + l.bite));
        chips = chips.concat(base);
        if (l.location && l.location.needs_review) chips.push(chip("needs a second look", "single", "the researcher was not sure of this point: check it against the satellite picture before accepting"));
        return chips;
      },
      decidedText: decidedText,
      columnNoun: "attribute",
      actionLabel: "what to change",
      columnKey: function (c) { return /^(Latitude|Longitude|Location accuracy|City|Local area \(taluk, county\)|Major area \(prefecture, district\))$/.test(c) ? "Latitude" : c; },
      columnText: function (c) { return c === "Latitude" ? "Location" : c; },
      lineTitle: function (l) {
        var pv = l.proposed_values || {};
        if (l.kind === "checked") return withSuggestions(l) ? "Plant checked this cycle" : "No suggested changes";
        if (l.location) return "Location";
        if (l.kind === "new_row") {        // "New unit: CT31-1", "New plant: Gowanus repowering (3 units)"
          var n = (l.units || []).length;
          return (newUnit(l) ? "New unit: " + (pv["Unit name"] || l.unit_name || pv["Plant name"] || l.plant_name || "(unnamed)")
                             : newPlantTitle(l, pv["Plant name"] || l.plant_name || pv["Unit name"] || l.unit_name || "(unnamed)")) +
            (n ? " (" + n + " unit" + (n === 1 ? "" : "s") + ")" : "");
        }
        // a dated step of the status timeline names itself (Baird 2026-12-23: the card for Motiva Port Arthur's undated pre-construction step had
        // no heading, only the "validation report" chip, and the date was missed): "Status timeline: pre-construction, January 2024"
        var steps = (l.columns || []).filter(function (c) { return /^Milestone: /.test(c); });
        if (steps.length && steps.length === (l.columns || []).length)
          return "Status timeline: " + steps.map(function (c) { return c.replace(/^Milestone: /, "") + (pv[c] ? ", " + pv[c] : ""); }).join("; ");
        return l.column || "";
      },
      // the unit or plant a line sits on is named once: by its group heading, or by the card head on a plant without groups. Only a line under
      // "other units" (a unit the plant no longer lists) names its own
      lineWhere: function (l) {
        var p = plants()[l._p];
        return l.kind !== "checked" && l.kind !== "new_row" && lineUnit(l) && !unitOf(p, lineUnit(l)) ? rowLabel(l) : "";
      },
      // a card titled with its one field labels that field's row "value"; beside another value (an unchanged total) the row keeps its name
      rowName: function (c, l) { 
        var other = l && Object.keys(l.current || {}).some(function (k) { return k !== c && !/Data Source/.test(k) && !blankv(l.current[k]); });
        return l && !other && !l.location && Object.keys(l.proposed_values || {}).length === 1 && c === l.column ? "value" : c;
      },
      // a "checked" line offers checked and hold for later instead of accept / hold / reject
      lineActions: function (l) {
        if (l.kind !== "checked") return null;
        return {buttons: [["accept", "checked", "I looked at this plant and set its Last Updated and Research status in the database"], ["hold", "hold for later", "come back to this plant later"]]};
      },
      decisionText: function (l) {
        if (l._autohold && cur(l) === "hold" && !l.decided_by) return "held by default: a minor change. Accept or reject it to decide it";
        if (preChecked(l)) return "already checked in the database this cycle: every unit shows a Last Updated of " + l.checked_in_db + " or later";
        if (l.kind !== "checked" || !cur(l)) return null;
        return (cur(l) === "accept" ? "checked by " : "held for later by ") + (l.decided_by || "?") + " " + A.timeOf(l.decided_at) + (blankv(l.decision_note) ? "" : ". " + l.decision_note);
      },
      // a no-change plant already checked in the database this cycle: grayed and left out of the open counts, so "hide done" drops it
      counted: function (l) { return !preChecked(l); },
      dimmed: function (l) { return A.grayed(l) || preChecked(l); },
      lineClass: function (l) { return l.kind === "new_row" ? " newcard" : ""; },
      firstRef: function (l) {
        if (l.kind !== "new_row") return null;
        var refs = l.refs_by_col || {}, out = "";
        Object.keys(refs).forEach(function (c) { if (!out) out = A.asList(refs[c])[0] || ""; });
        return out;
      },
      // lines grouped by unit when the plant has several units
      groupLines: function (p, keep) {
        if (!grouped(p)) return null;
        var groups = [];
        var pw = keep.filter(function (l) { return lineUnit(l) === ""; });
        if (pw.length) groups.push({label: "plant-wide" + (p.units.length > 1 ? " (" + p.units.length + " units)" : ""), lines: pw});
        p.units.forEach(function (u) {
          groups.push({label: unitText(u), lines: keep.filter(function (l) { return lineUnit(l) === u.gem_unit_id; })});
        });
        var rest = keep.filter(function (l) { return lineUnit(l) && !unitOf(p, lineUnit(l)); });
        if (rest.length) groups.push({label: "other units", lines: rest});
        return groups;
      },

      // ---- items ----
      itemHead: function (it) {
        switch (it.kind) {
          // the researcher's own question when the record carries one; else the generic heading for its concern type
          case "concern": return it.question || concernHead(it);
          // the recheck date is bookkeeping for the next batch, not for the reviewer; it stays out of the page
          case "monitor": return it.headline || it.reason || it.item || "watch this plant";
          case "entity": return (it.entity_name || "entity") + (it.role ? " as " + it.role : "");
          default: return it.title || it.kind;
        }
      },
      itemWhere: function (it) { return it.gem_unit_id ? unitText(unitOf(plants()[it._p], it.gem_unit_id), it.gem_unit_id) : "plant"; },
      itemClass: function (it) { return it.kind === "monitor" ? " watch-" + (it.monitor_kind || "existing_plant") + (isLead(it) ? " lead" : "") : ""; },
      kindClass: function (it) { return it.kind === "monitor" ? "watch" : ""; },
      itemFacts: function (it) {
        if (it.kind !== "monitor") {
          var h = verrBox(it);
          var pv = it.kind === "concern" && (it.validation_errors || []).length ? Object.keys(it.proposed_value || {}).filter(function (k) { return String(it.proposed_value[k] || "").trim(); }) : [];
          if (pv.length) h += '<div class="facts">' + pv.map(function (k) { return chip((k === "value" ? "" : k + ": ") + it.proposed_value[k], "single", "the researcher suggested this value without a source for it, so it is a question, not an edit"); }).join(" ") + "</div>";
          return h;
        }
        var about = [it.capacity_mw && it.capacity_mw + " MW", it.status, it.tier && it.tier !== "untiered" && it.tier + " confidence"].filter(Boolean).join(" \u00b7 ");
        var facts = about ? ["<span>" + esc(about) + "</span>"] : [];
        if (it.duplicate_of) {
          var first = A.ITEM_BY_KEY[it.duplicate_of];
          facts.push(chip("also staged in " + A.dirLabel(first ? first.dir : it.duplicate_of.split("::")[0]), "oo", "the same candidate was staged twice (an update batch and a discovery batch): decide it once, on the first copy, and give this one the same call"));
        }
        return facts.length ? '<div class="facts">' + facts.join(" ") + "</div>" : "";
      },
      // a watch item's body: what else the note found, then why it is not an add yet (review_data.py WATCH_WHY, Baird 2026-12-10)
      body: {why: "not added yet"},
            itemNoteHint: function (it) { return it.kind === "monitor" ? " (needed to remove from the watchlist)" : ""; },
      // items grouped by checklist group, in the dataset's order
      itemGroup: {
        of: groupOf,
        order: function () { return (D().groups || []).map(function (g) { return String(g.id); }); },
        label: function (g) { return groupLabel(g); }        // the group's words
      },

      // ---- the card ----
      cardContext: function (p) {
        var k = cardKind(p);
        var dbId = !p.statewide && !untracked(p) && /^[A-Za-z]?(\d+)$/.exec(plantId(p));
        // the plant's other cards, as links: "plant edits", "2 proposed units", "watch"
        var links = siblings(p).map(function (s) {
          var c = s.card, text = s.kind === "plant" ? "plant edits" : s.kind === "check" ? "units to check" : s.kind === "watch" ? "watch list" :
            addCount(c, " and ", "proposed unit");
          return '<a href="#" data-card="' + s.index + '"' + tipAttrs(s.kind === "check" ? "open this plant's to check card: its units in development with nothing suggested" : "open this plant's " + SECTION[s.kind] + " card") + ">" + esc(text) + " &rarr;</a>";
        });
        return [dbId && '<a href="https://gem-project-db.herokuapp.com/projects/edit/' + dbId[1] + '" target="_blank" rel="noopener"' + tipAttrs("open this plant in the GEM project database") + ">project db ↗</a>",
                /^https?:\/\//.test(p.wiki || "") && '<a href="' + esc(p.wiki) + '" target="_blank" rel="noopener"' + tipAttrs("open this plant's page on the GEM wiki") + ">wiki ↗</a>",
                p.statewide && "<b>statewide notes, not one plant</b>", untracked(p) && !p.statewide && "<b>not in GEM yet: a candidate plant</b>",
                !untracked(p) && k === "addition" && "<b>new units proposed at this plant</b>", k === "watch" && "<b>watch list: nothing here changes a cell</b>",
                p.state && esc(p.state), k === "plant" && p.units.length && plural(p.units.length, "unit"),
                k === "plant" && unitStatusText(p), k === "plant" && unitCapacityText(p),
                noChanges(p) && (p.check_of ? "<b>units to check: nothing suggested for them</b>" : "<b>no suggested changes</b>"), p.to_check && !noChanges(p) && "<b>in development, not updated this cycle</b>",
                links.length && '<span class="xcards">' + links.join(" ") + "</span>",
                ];
      },
      // source tags beside every value (Dan O'Beirne 2026-12-18): one numbering per GEM plant across its edit, addition, watch and
      // to check cards; the names a reviewer knows for the publishers GOGPT cites most, keyed by host (or host suffix)
      sourceTags: true,
      thermalUnits: true,      // notes: MWth and its kin in bold red (review_core linkText)
      sourceGroup: function (p) { return plantId(p) || p.pid; },
      publisherNames: {
        "pleanala.ie": "abp", "epa.ie": "epa", "eirgrid.ie": "eirgrid", "eirgridgroup.com": "eirgrid", "sem-o.com": "semo", "cru.ie": "cru",
        "gov.ie": "govie", "irishstatutebook.ie": "statute",
        "bundesnetzagentur.de": "bnetza", "marktstammdatenregister.de": "mastr", "umweltbundesamt.de": "uba", "smard.de": "smard",
        "netzentwicklungsplan.de": "nep", "dehst.de": "dehst",
        "eia.gov": "eia", "epa.gov": "usepa", "ferc.gov": "ferc", "sec.gov": "sec", "regulations.gov": "regs",
        "publishing.service.gov.uk": "govuk", "company-information.service.gov.uk": "companieshouse", "openstreetmap.org": "osm", "gov.uk": "govuk", "neso.energy": "neso", "ofgem.gov.uk": "ofgem",
        "pse.pl": "pse", "terna.it": "terna", "elia.be": "elia", "rte-france.com": "rte",
        "drive.google.com": "gdrive", "docs.google.com": "gdocs", "maps.google.com": "gmaps", "google.com": "gmaps"
      },
      cardNote: function (p) { return cardKind(p) === "plant" ? [exceptionNote(p), bffNote(p)].filter(Boolean).join("<br>") : ""; },
      cardSub: function (p) {
        if (cardKind(p) !== "plant") return "";
        return !grouped(p) && p.units.length === 1 ? unitText(p.units[0]) : "";   // several units: the count is in the line below and each group heading names its unit
      },
      showPid: function (p) { return !(p.statewide || untracked(p)); },
      pidText: plantId,
      // an addition or watch card, or a plant with no suggested changes, has no tabs: its rows, then its items, on one page
      flatCard: function (p) { return cardKind(p) !== "plant" || noChanges(p); },
      collapseTabs: true,      // a plant card shows its major changes tab; + opens minor changes, items and everything
      tabFoldNotice: "NOTE: These minor and additional changes are not an expected part of the regular update, though some exceptions can apply when planned or actual status changes are found during research.",
      bulkButtons: chromeButton,     // no bulk accept: every change is decided one at a time; the one button copies the accepted changes for Claude in Chrome
      // c presses the card's copy for Chrome button (Baird 2026-12-22)
      keys: {d: dKey, b: dbKey, c: function () {
        var b = document.getElementById("card").querySelector("button[data-chrome]");
        if (b) b.click(); else A.toast("no copy for Chrome button on this card");
      }},
      help: function (rows) { return rows.concat([["c", "copy for Chrome: the same as the button on the open card"], ["d b", "open the plant's project database page (d, then b); for a new plant or with no card showing, the database's front page"]]); },
      cardPanel: function (name) { return name === "closeout" ? closeoutHtml() : ""; },
      onCardClick: function (e) {
        var cp = e.target.closest("button[data-copy]");
        if (cp) { var what = cp.getAttribute("data-copy"); A.copyText(closeoutCopy[what] || "", what === "draft" ? "draft copied" : "unit lists copied"); return true; }
        var ch = e.target.closest("button[data-chrome]");
        if (ch) {
          var card = A.cards()[S.pipe], text = card ? chromeText(card) : "";
          if (!text) A.toast("nothing on this card is accepted yet: accept the changes first");
          else A.copyText(text, "copied for Claude in Chrome: paste it into the side panel on the GEM web form");
          return true;
        }
        var xc = e.target.closest("a[data-card]");
        if (xc) { e.preventDefault(); A.selectPipe(+xc.getAttribute("data-card")); return true; }
        return false;
      },
      applyRecord: function (r) {
        if (!("flag" in r)) return false;
        applyFlagRecord(r);
        return true;
      },

      // ---- help, routing, boot ----
      info: info,
      expose: {chromeText: chromeText, chromeRun: chromeRun, chromeRunText: chromeRunText},      // window.ReviewApp.chromeText(card): the Claude in Chrome message, for tests
      // the saved filters (country, state, status...) and open card, per page: keyed on the page's reviewer, not on its list of states or quarters,
      // so adding a state or rebuilding the page keeps them (Baird 2026-12-15). A route saved under the older key (country|states|quarter) is read once and carried over.
      routeKey: function (data) { var c = (data && data.scope) || {}, cfg = window.REVIEW_STATIC || {}; return "review-page-route:gogpt|" + (c.country || "") + "|" + (cfg.reviewer_name || cfg.reviewer || ""); },
      legacyRouteKeys: function (data) {
        var c = (data && data.scope) || {}, pre = "review-route:" + (c.country || "") + "|";
        var out = [pre + [(c.states || []).join(","), c.quarter || ""].join("|")];
        try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(pre) === 0 && out.indexOf(k) < 0) out.push(k); } } catch (e) { /* storage blocked */ }
        return out;
      },
      // the filter state was made before this file registered its keys: start it again with them
      onInit: function () { A.FS = A.defaults(); },
      onBoot: function (data) {
        renderScope();
        setView("plants");        // no checklist tab on the left bar any more
        $("qtabs").addEventListener("click", onQtabClick);
        if ($("qsubs")) $("qsubs").addEventListener("click", onQsubClick);
        if ($("run-btn")) $("run-btn").addEventListener("click", showRun);
        // a tab opened or folded on the card changes which changes are in view: the header count follows (after the click or key has done its work)
        var later = function () { setTimeout(renderScope, 0); };
        document.addEventListener("click", later);       // the + asks first in a dialog, so the click that opens the tabs is not on the card
        document.addEventListener("keydown", later);
        $("dialog").addEventListener("click", onRunDialog);
        $("dialog").addEventListener("change", onRunPractice);
      },
      afterReload: function () { renderScope(); }
    };
  });
})();
