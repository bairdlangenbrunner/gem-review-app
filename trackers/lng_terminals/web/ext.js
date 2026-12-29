/* LNG terminals extension for the shared review app. Loads after review_core/web/app.js and registers what only terminals need through ReviewApp.define: terminal cards grouped by unit, the status timeline, the location block, captive power details, new terminal and unit rows, and the wording. The dataset comes from lng-terminals-researcher/review_app/review_data.py. */
(function () {
  "use strict";
  if (!window.ReviewApp || !window.ReviewApp.define) return;
  var TB = (window.REVIEW_STATIC || {}).tracker || {};

  ReviewApp.define(function (A) {
    var $ = A.$, esc = A.esc, chip = A.chip;
    var ESRI_CREDIT = "Imagery: Esri, Maxar, Earthstar Geographics, and the GIS User Community";
    var LOC_ZOOM = 16;

    function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
    function unitWord(p) { return (p.facility_type || "").toLowerCase() === "export" ? "train" : "unit"; }
    function isRow(l) { return l.kind === "new_terminal" || l.kind === "new_unit"; }
    function list(v) { return Array.isArray(v) ? v : v ? [v] : []; }

    // ---- the status timeline GEM holds now, one row per date ----
    function timelineBlock(l) {
      var ts = list(l.timelines);
      if (!ts.length) return "";
      return '<div class="tl"><div class="ttl">status timeline in GEM now</div>' + ts.map(function (t) {
        var h = list(t.units).filter(Boolean).length ? '<div class="tlu">' + esc(t.units.filter(Boolean).join(", ")) + "</div>" : "";
        var ms = list(t.milestones).map(function (m) {
          return "<tr><td>" + esc(m.when || "no date") + "</td><td>" + esc(m.status) + (m.substatus ? ' <span class="sub">' + esc(m.substatus) + "</span>" : "") + "</td></tr>";
        });
        var ps = list(t.scheduled).map(function (m) {
          return '<tr class="plan' + (m.withdrawn ? " gone" : "") + '"><td>' + esc(m.when || "no date") + "</td><td>planned " + esc(m.status) +
            (m.stated ? ' <span class="sub">stated ' + esc(m.stated) + "</span>" : "") + (m.withdrawn ? ' <span class="sub">withdrawn</span>' : "") + "</td></tr>";
        });
        return h + (ms.length + ps.length ? "<table>" + ms.concat(ps).join("") + "</table>" : '<div class="sub">no dates recorded</div>');
      }).join("") + "</div>";
    }

    // ---- location: the point GEM has and the proposed one on satellite pictures, and the document's figure when the point was read off one ----
    function hasPoint(pt) { return !!pt && typeof pt.lat === "number" && typeof pt.lon === "number"; }
    function pane(title, pt, none) {
      var h = '<div class="pane"><div class="ttl">' + esc(title) + "</div>";
      if (!hasPoint(pt)) return h + '<div class="nopt">' + esc(none) + "</div></div>";
      var t = window.ReviewGeo.tileXY(pt.lat, pt.lon, LOC_ZOOM), x0 = Math.floor(t.x - 0.5), y0 = Math.floor(t.y - 0.5), imgs = "";
      var own = pt.tiles && pt.tiles.uris && pt.tiles.x0 === x0 && pt.tiles.y0 === y0;     // embedded at build time: a published page cannot load pictures from other hosts
      for (var i = 0; i < 4; i++) {
        var dx = i % 2, dy = i >> 1;
        var u = own ? pt.tiles.uris[i] : window.ReviewGeo.BASEMAPS.satellite.url.replace("{z}", LOC_ZOOM).replace("{y}", y0 + dy).replace("{x}", x0 + dx);
        imgs += '<img loading="lazy" alt="" src="' + esc(u) + '" style="left:' + (dx * 50) + "%;top:" + (dy * 50) + '%">';
      }
      var at = "left:" + ((t.x - x0) * 50).toFixed(2) + "%;top:" + ((t.y - y0) * 50).toFixed(2) + "%";
      h += '<div class="tiles">' + imgs + '<span class="cross h" style="' + at + '"></span><span class="cross v" style="' + at + '"></span></div>';
      h += '<div class="coord">' + esc(pt.lat.toFixed(5) + ", " + pt.lon.toFixed(5)) + (pt.accuracy ? " (" + esc(pt.accuracy) + ")" : "");
      if (pt.satellite) h += ' <a href="' + esc(pt.satellite) + '" target="_blank" rel="noopener">satellite</a>';
      if (pt.pin) h += ' <a href="' + esc(pt.pin) + '" target="_blank" rel="noopener">pin</a>';
      return h + "</div></div>";
    }
    function movedText(m) {
      if (m == null || m === "") return "GEM has no point yet";
      return "moves " + (m >= 1000 ? (m / 1000).toFixed(1) + " km" : Math.round(m) + " m");
    }
    function locationBlock(l) {
      var loc = l.location;
      if (!loc) return "";
      var imgs = list(loc.images);
      var h = '<div class="loc"><div class="panes">' + (isRow(l) ? "" : pane("now", loc.current, "no coordinates in GEM yet")) + pane("proposed", loc.proposed, "no valid coordinates proposed") + "</div>";
      if (!isRow(l)) h += '<div class="cap">' + esc(movedText(loc.moved_m)) + "</div>";
      h += '<div class="attr">' + esc(ESRI_CREDIT) + "</div>";
      if (imgs.length) h += '<div class="mapimg">' + window.ReviewGeo.imageBlock(imgs) + (loc.fit_m != null ? '<div class="attr">The figure was fitted to the map with an average error of ' + esc(Math.round(loc.fit_m)) + " m.</div>" : "") + "</div>";
      else if (loc.figure_placed) h += '<div class="warnline">This point was read off a figure in a document, but no check picture is saved with the batch. Compare it with the source before accepting.</div>';
      return h + "</div>";
    }

    // ---- captive power: what the hardware is, beside the yes or no ----
    var CAP_LABELS = [["captive_category", "what it does"], ["hardware_summary", "hardware"], ["mechanical", "drives compressors directly"], ["hybrid_basis", "mixed with the grid"],
                      ["gogpt_plant", "plant in the gas plant tracker"], ["gogpt_plant_id", "plant ID"]];
    function captiveBlock(l) {
      var c = l.captive || {};
      var rows = CAP_LABELS.filter(function (x) { return c[x[0]] !== "" && c[x[0]] != null; }).map(function (x) {
        var v = c[x[0]];
        return "<tr><td>" + esc(x[1]) + "</td><td>" + esc(v === true ? "yes" : v === false ? "no" : String(v).replace(/_/g, " ")) + "</td></tr>";
      });
      return rows.length ? '<table class="facts">' + rows.join("") + "</table>" : "";
    }

    // ---- a new terminal or unit: every cell with the links it cites ----
    function newRowBody(l) {
      return '<table class="nrow"><colgroup><col class="nf"><col class="nv"><col></colgroup><tr><th>field</th><th>value</th><th>sources</th></tr>' + list(l.cells).map(function (c) {
        return '<tr class="' + (c.tier ? "t-" + esc(c.tier) : "") + '"><td>' + esc(c.column) + "</td><td>" + esc(c.value) + "</td><td>" +
          (list(c.refs).length ? '<div class="srcbox"><div class="srcs">' + list(c.refs).map(function (u) { return A.srcTag(u, A.cards()[l._p], {col: c.column + " [ref]", units: [], mark: linkMark(u, l)}); }).join("") + "</div></div>" : '<span class="sub">none</span>') + "</td></tr>";
      }).join("") + "</table>" + locationBlock(l);
    }

    // the link checks of the batch (url_verifier.py's log): which words were looked for on the page, and whether they were there
    function linkMark(u, l) {
      var c = (l.link_checks || {})[u];
      if (!c) return chip("no check on file", "", "The batch has no saved check for this link. Open it and look for the value.");
      var words = list(c.words).join(", ");
      return c.ok ? "" : chip("\u2717 check failed", "bad", "Checked " + c.when + ". " + c.why + (words ? "\nLooked for: " + words : ""));
    }

    function changedNote(l) {
      var c = l.gem_changed || {}, ks = Object.keys(c);
      return ks.length ? '<div class="warnline">GEM changed after this was staged. It was ' + ks.map(function (k) { return esc(k) + " <b>" + esc(c[k] || "blank") + "</b>"; }).join(", ") + " then.</div>" : "";
    }
    function warnings(l) {
      return list(l.warnings).map(function (w) { return '<div class="warnline">' + esc(w) + "</div>"; }).join("") +
        (l.scope_note ? '<div class="warnline">' + esc(l.scope_note) + "</div>" : "");
    }

    // ---- copy for Chrome: one terminal's accepted changes as a message for Claude in Chrome ----
    // The message is pasted into the Claude in Chrome side panel on the GEM project database's web form. It holds what to change on this terminal. How the LNG form works (the panes and cards,
    // the two timelines, Datasource boxes, companies, Research status, the Validation list, the read-back) is on one public page, lng-terminals-researcher docs/chrome_apply_instructions.md,
    // which the message tells the side panel to read first. The section numbers below point into that page. The pattern is GOGPT's (trackers/gogpt/web/ext.js); the wording is for the LNG form.
    var INSTRUCTIONS_URL = "https://raw.githubusercontent.com/bairdlangenbrunner/lng-terminals-researcher/main/docs/chrome_apply_instructions.md";
    var DB_BASE = "https://gem-project-db.herokuapp.com";
    var PRACTICE_BASE = "https://testdata2-gem-project-db-9960d182aa9b.herokuapp.com";   // the test database
    var cur = A.cur, tipAttrs = A.tipAttrs, blankv = A.blankv;
    var MILESTONES = "Unit Milestone Timeline", SCHEDULED = "Unit Scheduled Events Timeline";
    // where each export column is on the LNG form: [pane, card or place, box]. Columns the form works out itself, and columns no longer updated, are in OFF_FORM.
    var FORM = {
      "TerminalName": ["project", "", "Name"], "Country/Area": ["project", "", "Country"], "OtherNames": ["project", "", "Name Other"], "Wiki": ["project", "", "wiki url"],
      "LocalNames": ["project", "languages card", "the name in the local language"], "Language": ["project", "languages card", "the language"], "ResearcherNotesProject": ["project", "", "Project Researcher Notes"],
      "Operator": ["project", "Operators", "Operator, with Type set to Operator"], "VesselOperator": ["project", "Operators", "Operator, with Type set to Vessel Operator"], "VesselOwner": ["project", "Operators", "Operator, with Type set to Vessel Owner"],
      "Owner": ["project", "Owners", "Owner and Percentage"],
      "Latitude": ["project", "Location", "Latitude"], "Longitude": ["project", "Location", "Longitude"], "Accuracy": ["project", "Location", "Coordinate Accuracy"], "Location": ["project", "Location", "City"],
      "Prefecture/District": ["project", "Location", "Major Area (district)"], "State/Province": ["project", "Location", "Subnational (state, province)"],
      "TotKnownTerminalCostsUSD": ["project", "Project Cost", "Project Cost, with Cost Unit USD"], "TotTerminalCost": ["project", "Project Cost", "Project Cost"],
      "AssociatedTerminals": ["project", "Associated Projects and Fuel Sources", "Associated LNG Terminal"], "PowerPlantsSupplied": ["project", "Associated Projects and Fuel Sources", "Power Plant Supplied"],
      "CaptiveGasPower": ["project", "Associated Projects and Fuel Sources", "the checkbox \"LNG terminal has captive gas power\""], "Pipelines": ["project", "Associated Projects and Fuel Sources", "Pipeline"],
      "Source": ["project", "Associated Projects and Fuel Sources", "Fuel Source"],
      "Offshore": ["project", "Offshore Status", "the checkbox Offshore"], "Floating": ["project", "Offshore Status", "the checkbox Floating, which shows once Offshore is ticked"], "FloatingVesselName": ["project", "Offshore Status", "Vessel Name"],
      "Opposition": ["project", "Other Project Details", "the checkbox Opposition"], "ESJNotes": ["project", "Other Project Details", "ESJ Notes"], "CCS": ["project", "Other Project Details", "the checkbox CCS"], "CCSNotes": ["project", "Other Project Details", "CCS Notes"],
      "UnitName": ["unit", "", "Unit Name"], "ResearcherNotesUnit": ["unit", "", "Unit Researcher Notes"], "FacilityType": ["unit", "Facility Type", "Facility Type"], "Fuel": ["unit", "Facility Type", "Fuel"],
      "Capacity": ["unit", "Unit Capacity", "Unit Capacity"], "CapacityUnits": ["unit", "Unit Capacity", "Capacity Unit"],
      "Cost": ["unit", "Unit Cost", "Unit Cost"], "CostUnits": ["unit", "Unit Cost", "Cost Unit"], "CostYear": ["unit", "Unit Cost", "Cost Year"], "Financing": ["unit", "Unit Cost", "Financing"],
      "TempFacility": ["unit", "Other Unit Details", "Temporary Facility"], "ImportExportOnly": ["unit", "Other Unit Details", "the checkbox Import Export Only"], "Defeated": ["unit", "Other Unit Details", "the checkbox Defeated"]
    };
    var OFF_FORM = /^(TerminalID|UnitID|Researcher|LastUpdated|Region|SubRegion|CapacityinMtpa|CapacityinBcm\/y|Tot(Import|Export)LNG.*|CostUSD|CostEuro|FIDStatus|Parent.*|VesselParent|LH2|NH3|SyntheticLNG|RetrofitProposed|AltFuel.*|PCI.*|StatusTimelineJSON)$/;
    // a year or month column is a dated entry on one of the unit's two timelines: [status on the form, planned, which entry]
    var DATED = {
      "ProposalYear": ["proposed", false], "ConstructionYear": ["construction", false], "ActualStartYear": ["operating", false], "ActualStartYear2": ["operating", false, "second"], "ActualStartYear3": ["operating", false, "third"],
      "ShelvedYear": ["shelved", false], "CancelledYear": ["cancelled", false], "StopYear": ["", false], "ActualFIDYear": ["FID", false],
      "OriginalPlannedConstructionYear": ["construction", true, "first"], "LatestPlannedConstructionYear": ["construction", true, "latest"], "OriginalPlannedStartYear": ["operating", true, "first"], "LatestPlannedStartYear": ["operating", true, "latest"],
      "OriginalPlannedFIDYear": ["FID", true, "first"], "LatestPlannedFIDYear": ["FID", true, "latest"], "PlannedStopYear": ["", true, "latest"]
    };
    var MONTH_OF = {"ProposalMonth": "ProposalYear", "ConstructionMonth": "ConstructionYear", "ActualStartMonth": "ActualStartYear"};
    var REF_YEAR = {"ProposalDate": "ProposalYear", "ConstructionDate": "ConstructionYear", "StartDate": "ActualStartYear"};
    var STATUS_COLS = {"Status": 1, "Substatus": 1, "ShelvedCancelledStatusType": 1};
    var COMPANY = /^(Owner|Operator|VesselOwner|VesselOperator)$/;
    var LOCATION_FIRST = ["Country/Area", "Latitude", "Longitude", "Accuracy"];

    function bare(c) { return String(c || "").replace(/\s*\[ref\]$/, ""); }
    function onTimeline(c) { c = bare(c); return !!(DATED[c] || MONTH_OF[c] || REF_YEAR[c] || STATUS_COLS[c]); }
    function formStatus(s) { s = String(s || "").trim(); return /^fid$/i.test(s) ? "FID" : s.toLowerCase() === "idle" ? "idled" : s.toLowerCase(); }
    function val(v) { return blankv(v) ? "(empty)" : String(v); }
    function lineCols(l) { return (l.columns || []).length ? l.columns : l.column ? [l.column] : []; }
    function stays(l) { return !!(l.rechecked || l.value_in_gem); }
    function sameText(a, b) { return String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase(); }
    function digits(id) { var m = /(\d+)$/.exec(String(id || "")); return m ? m[1] : ""; }
    function dbEditUrl(p, base) { var m = p.terminal_id && /^[A-Za-z]?(\d+)$/.exec(p.terminal_id); return m ? (base || DB_BASE) + "/projects/edit/" + m[1] : ""; }
    function todayIso() { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
    function firstPara(s) { return String(s || "").split(/\n\s*\n/)[0].trim(); }
    function block(label, text) {
      text = String(text == null ? "" : text);
      return text.indexOf("\n") < 0 ? "   " + label + ": " + text + "\n" : "   " + label + ":\n---- begin ----\n" + text + "\n---- end ----\n";
    }
    // the order of work (instructions section 4): location, the timelines, the other fields, then owners and operators
    function colRank(c) {
      c = bare(c);
      return LOCATION_FIRST.indexOf(c) >= 0 ? LOCATION_FIRST.indexOf(c) : c === "Status timeline" ? 10 : DATED[c] || MONTH_OF[c] || REF_YEAR[c] ? 11 : STATUS_COLS[c] ? 12 : COMPANY.test(c) ? 30 : 20;
    }
    function linesInOrder(ls) {
      function rank(l) { return isRow(l) ? 40 : Math.min.apply(null, (lineCols(l).length ? lineCols(l) : [l.ref_col]).map(colRank)); }
      return ls.map(function (l, i) { return [rank(l), i, l]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; });
    }
    function unitName(p, id) { var u = p.units.filter(function (x) { return x.unit_id === id; })[0]; return u && u.UnitName ? u.UnitName + " (" + id + ")" : id; }
    function projectLevel(c) { var f = FORM[bare(c)]; return !!f && f[0] === "project"; }
    function lineWhere(p, l) {
      var ids = (l.units || []).filter(Boolean), cols = lineCols(l);
      if ((cols.length ? cols : [l.ref_col]).every(projectLevel)) return "The project" + (ids.length > 1 ? " (" + ids.length + " units share this value: set it once)" : "");
      if (!ids.length) return "The new unit";
      return ids.length === 1 ? "Unit " + unitName(p, ids[0]) : "Each of these " + ids.length + " units, the same change on each: " + ids.map(function (id) { return unitName(p, id); }).join(", ");
    }
    function placeText(c) {
      var f = FORM[bare(c)];
      if (!f) return "";
      var t = (f[0] === "project" ? "project pane" : "unit pane") + (f[1] ? ", " + (/card$/.test(f[1]) ? f[1] : "\"" + f[1] + "\" card") : "") + ", " + (/^the /.test(f[2]) ? f[2] : "\"" + f[2] + "\"");
      if (/^Cost(Units|Year)?$/.test(bare(c))) t += ". If that card is empty and the project pane's \"Project Cost\" card holds the current value, change it there";
      return t;
    }
    function boxName(c) {
      c = bare(c);
      var f = FORM[c];
      if (onTimeline(c)) return "\"Status Datasource\" box of that entry";
      if (!f) return c + " Datasource box";
      return "Datasource box beside it" + (f[1] ? " in the " + (/card$/.test(f[1]) ? f[1] : "\"" + f[1] + "\" card") : "");
    }

    // ---- the timelines: a status or a year is never typed in a box of its own, it is an entry ----
    function linkLines(urls) { return urls.map(function (u) { return "     " + u + "\n"; }).join(""); }
    function statedText(ev, urls) {
      return ev.stated ? "\"Data source year\" " + ev.stated : "\"Data source year\" the year the source was published" + (urls.length > 1 ? " (the newest of the links below)" : "") + ": open it and read the date";
    }
    // the change in this message that corrects the year of this same event, if there is one: then the entry is corrected, not added a second time
    function correctionOf(l, ev, all) {
      if (ev.planned) return null;
      var hit = null;
      all.forEach(function (o) {
        if (hit || o === l || stays(o) || o.delete || !(o.units || []).some(function (u) { return (l.units || []).indexOf(u) >= 0; })) return;
        lineCols(o).forEach(function (c) {
          var d = DATED[c], now = (o.current || {})[c], want = (o.proposed_values || {})[c];
          if (d && !d[1] && !d[2] && d[0] === formStatus(ev.status) && !blankv(now) && String(want) === String(ev.year) && String(now) !== String(want)) hit = {now: now, want: want};
        });
      });
      return hit;
    }
    function eventText(l, all) {
      var ev = l.event || {}, st = formStatus(ev.status), urls = l.proposed_refs || [], sub = /^(planned|actual)$/i.test(ev.sub_status || "") ? "" : ev.sub_status || "";
      var card = ev.planned ? SCHEDULED : MILESTONES, fix = correctionOf(l, ev, all);
      var out = "   Where: unit pane, \"" + card + "\" card\n";
      out += "   Entry: Status " + st + (sub ? ", Sub Status " + sub : "") + ", Event year " + (ev.year || "left blank") + (ev.part ? " with " + ev.part + " beside it" : "") + (ev.planned ? ", " + statedText(ev, urls) : "") + "\n";
      if (ev.planned) {
        out += "   If the card has an entry with this status, Event year and Data source year already: do not add a second one.\n" +
          "   Otherwise add it as a new entry on the blank last row. An older plan with another year stays as it is: the card keeps every plan in the order it was reported.\n";
      } else {
        out += "   If the card has an entry with this status and Event year already: do not add a second one.\n" +
          "   If it has an entry with this status and no Event year: click edit on it and set the year.\n" +
          (fix ? "   The entry dated " + fix.now + " is the same event with the wrong year. Change its Event year to " + fix.want + ", and do not add another entry.\n"
               : "   Otherwise add it as a new entry on the blank last row. An entry with this status and an earlier year is an earlier event: leave it.\n");
      }
      if (ev.note && !ev.planned) out += block("Notes box of the entry", ev.note);
      return out;
    }
    function yearText(l, c, all) {
      var d = DATED[c], want = (l.proposed_values || {})[c], now = (l.current || {})[c], urls = l.proposed_refs || [];
      var st = d[0] || (d[1] ? "the closing status the plan names (idled, mothballed or retired)" : stopStatus(l, all)), card = d[1] ? SCHEDULED : MILESTONES;
      var out = "   Where: unit pane, \"" + card + "\" card, status " + st + (d[2] ? ", the " + d[2] + (d[1] ? " plan reported" : " entry with that status") : "") + "\n";
      if (l.delete || blankv(want)) return out + "   This change takes the year " + val(now) + " away. Do not delete the entry and do not empty it. List it under NOT DONE in your reply, and I will remove it by hand.\n";
      if (stays(l)) return out + "   Leave the entry dated " + val(want) + " as it is. Only its links change.\n";
      out += "   Now: " + val(now) + "\n   Set to: " + want + "\n";
      if (d[1]) {
        return out + "   A plan is never overwritten. If no entry with this status has Event year " + want + ", add a new entry on the blank last row: Status " + st + ", Event year " + want + ", " +
          (d[2] === "first" ? "\"Data source year\" the year this first plan was published: open the links below and read the date" : statedText({}, urls)) + "." + (blankv(now) ? "" : " Leave the entry for " + now + " in place.") + "\n";
      }
      return out + (blankv(now) ? "   If an entry with this status and year is there: do not add a second one. If one is there with no Event year: click edit on it and set the year. If there is none: add it on the blank last row. If the only one there has another year: change nothing and say so.\n"
        : "   Click edit on the entry dated " + now + " and change its Event year. If it reads " + want + " already, leave it. Do not add a second entry.\n");
    }
    function stopStatus(l, all) {
      var hit = "";
      all.forEach(function (o) {
        var s = o.kind === "status" ? (o.proposed_values || {}).Status : o.event && !o.event.planned ? o.event.status : "";
        if (!hit && /^(idle|idled|mothballed|retired|cancelled)$/i.test(s || "") && (o.units || []).some(function (u) { return (l.units || []).indexOf(u) >= 0; })) hit = formStatus(s);
      });
      return hit || "idled, mothballed, retired or cancelled, whichever this unit has";
    }
    // the year this message gives for a new status, from its timeline entry or its year change
    function yearOfStatus(l, st, all) {
      var hit = "";
      all.forEach(function (o) {
        if (hit || o === l || !(o.units || []).some(function (u) { return (l.units || []).indexOf(u) >= 0; })) return;
        if (o.event && !o.event.planned && formStatus(o.event.status) === st && o.event.year) hit = String(o.event.year);
        else lineCols(o).forEach(function (c) { var d = DATED[c], w = (o.proposed_values || {})[c]; if (!hit && d && !d[1] && !d[2] && d[0] === st && !blankv(w)) hit = String(w); });
      });
      return hit;
    }
    function statusText(l, all) {
      var pv = l.proposed_values || {}, st = formStatus(pv.Status || (l.current || {}).Status), sub = pv.Substatus || "", now = (l.current || {}).Status;
      var out = "   Where: unit pane, \"" + MILESTONES + "\" card, the line \"Current status\"\n";
      if (l.delete || blankv(pv.Status) && blankv(sub)) return out + "   This change clears the status. The form works the status out, so there is nothing to type. List it under NOT DONE in your reply.\n";
      if (stays(l)) return out + "   Leave the status as it is (" + st + "). Only the links of its newest entry change.\n";
      var year = yearOfStatus(l, st, all);
      if (/^planned$/i.test(sub)) return out + "   " + st + " is only planned here. It belongs in the \"" + SCHEDULED + "\" card as an entry with status " + st + ", not in the milestones. If an entry for the plan is there already, leave it.\n";
      out += "   Now: " + val(now ? formStatus(now) : "") + "\n   Set to: " + st + (sub && !/^actual$/i.test(sub) ? " (Sub Status " + sub + ")" : "") + "\n" +
        "   The form has no box for the status. It takes the status of the newest dated entry in this card.\n";
      if (year) out += "   The entry that sets it is " + st + ", Event year " + year + ", from another change in this message. Make sure it is there once, not twice.\n";
      else out += "   If the card has a " + st + " entry with a year already, leave it. If not, add one on the blank last row, with the year the links below state for this event. If no link states a year, leave Event year blank, tick \"Force this status to be current\" and say so in your reply.\n";
      return out + "   When you finish, the card must read \"Current status: " + st + "\". If it does not, change nothing more and say what it reads.\n";
    }

    // ---- one change ----
    function newLinks(l) {
      var have = l.current_ref || [], urls = l.proposed_refs || [], col = bare(l.ref_col || lineCols(l)[0]);
      if (l.delete) return {add: [], have: 0};
      var row = l.kind === "timeline" || (!stays(l) && lineCols(l).some(onTimeline));      // a new entry's box starts empty, so it gets every link
      var add = row ? urls : urls.filter(function (u) { return have.indexOf(u) < 0; });
      return {add: add, have: urls.length - add.length, col: col};
    }
    function linksText(l) {
      var g = newLinks(l), col = l.kind === "timeline" ? "Status" : lineCols(l).length && onTimeline(lineCols(l)[0]) ? lineCols(l)[0] : g.col, out = "";
      if (!lineCols(l).length && onTimeline(col)) out += "   Where: unit pane, \"" + MILESTONES + "\" card, the " + (DATED[REF_YEAR[col] || col] && DATED[REF_YEAR[col] || col][0] ? DATED[REF_YEAR[col] || col][0] + " entry" : "newest entry") +
        (/^StartDate$/.test(col) ? " (the newest entry with status operating in the \"" + SCHEDULED + "\" card if the unit has not started)" : "") + "\n";
      else if (!lineCols(l).length && FORM[col]) out += "   Where: " + placeText(col) + "\n   Leave the value as it is. Only its links change.\n";
      if (g.add.length) out += "   Add to the " + boxName(col) + (g.add.length > 1 ? ", every link not in it yet" : ", if it is not in it yet") + ":\n" + linkLines(g.add);
      else if (g.have) out += "   The links are in the box already. Add none.\n";
      var dead = (l.remove_refs || []).filter(function (u) { return (l.proposed_refs || []).indexOf(u) < 0; });
      if (dead.length) out += "   Remove from that box, because the page is gone or the source may not be used (click the × on the badge and confirm):\n" + linkLines(dead);
      return out;
    }
    function fieldText(l, c) {
      var want = (l.proposed_values || {})[c], out = "";
      if (OFF_FORM.test(c) || !FORM[c]) return "   " + c + ": the form has no box for this. Change nothing, and list it under NOT DONE with the value " + val(want) + ".\n";
      out += "   Where: " + placeText(c) + "\n" + block("Now", val((l.current || {})[c]));
      if (stays(l)) return out + block("Leave as", val(want));
      if (l.delete || blankv(want)) return out + "   Set to: (empty)" + (/^the checkbox/.test(FORM[c][2]) ? ", so not ticked" : "") + "\n" + (l.delete && (l.current_ref || []).length && !COMPANY.test(c) ? "   Take the links out of its Datasource box too: they belonged to that value.\n" : "");
      if (/^the checkbox/.test(FORM[c][2])) return out + "   Set to: " + (/^(true|yes|1)$/i.test(want) ? "ticked" : "not ticked") + "\n";
      return out + block("Set to", val(want));
    }
    function editText(p, l, n, all) {
      var cols = lineCols(l), head = l.kind === "timeline" ? "timeline entry" : !(l.columns || []).length ? "links for " + bare(l.ref_col || l.column) : cols.join(", ");
      var out = n + ". " + lineWhere(p, l) + ": " + head + "\n";
      if (l.kind === "timeline") out += eventText(l, all);
      else if ((l.columns || []).length) {
        var did = {};
        cols.slice().sort(function (a, b) { return colRank(a) - colRank(b); }).forEach(function (c) {
          if (cols.length > 1) out += "   " + c + ":\n";
          if (STATUS_COLS[c]) { if (!did.status) out += statusText(l, all); did.status = 1; }
          else if (MONTH_OF[c]) out += "   Set the box beside \"Event year\" on the " + DATED[MONTH_OF[c]][0] + " entry to " + val((l.proposed_values || {})[c]) + " (now " + val((l.current || {})[c]) + ").\n";
          else out += DATED[c] ? yearText(l, c, all) : fieldText(l, c);
        });
      }
      if (!l.delete) out += linksText((l.columns || []).length || l.kind === "timeline" ? l : Object.assign({}, l, {column: "", columns: []}));
      var why = firstPara(l.notes);
      if (why) out += "   The researcher wrote: " + why.replace(/\s*\n\s*/g, " ") + "\n";
      return out + "   Record id: " + l.record_id + "\n";
    }

    // ---- new terminals and units: the cells by pane, the years as timeline entries ----
    function cellMap(l) { var m = {}; list(l.cells).forEach(function (c) { m[c.column] = c; }); return m; }
    function cellText(c) { return "     " + c.column + ": " + String(c.value).replace(/\s*\n\s*/g, " / ") + (FORM[c.column] ? "   (" + placeText(c.column).replace(/^(project|unit) pane, /, "") + ")" : "") + "\n" + (list(c.refs).length ? list(c.refs).map(function (u) { return "       link: " + u + "\n"; }).join("") : ""); }
    function cellsIn(l, test) {
      return list(l.cells).filter(function (c) { return !blankv(c.value) && !onTimeline(c.column) && !OFF_FORM.test(c.column) && test(c.column); });
    }
    function rowEvents(l) {
      var m = cellMap(l), out = [], st = m.Status ? formStatus(m.Status.value) : "", sub = [(m.Substatus || {}).value, (m.ShelvedCancelledStatusType || {}).value].filter(function (x) { return x && !/^(planned|actual)$/i.test(x); })[0] || "";
      Object.keys(DATED).forEach(function (c) {
        var d = DATED[c], cell = m[c];
        if (!cell || blankv(cell.value)) return;
        var month = Object.keys(MONTH_OF).filter(function (k) { return MONTH_OF[k] === c; })[0];
        var ev = {status: d[0] || (/^(idled|mothballed|retired|cancelled)$/.test(st) ? st : "retired"), planned: d[1], which: d[2] || "", year: String(cell.value), part: month && m[month] ? m[month].value : "", refs: list(cell.refs)};
        if (out.some(function (o) { return o.planned === ev.planned && o.status === ev.status && o.year === ev.year; })) return;
        ev.sub = /^(shelved|cancelled)$/.test(ev.status) ? sub : "";
        out.push(ev);
      });
      out.sort(function (a, b) { return a.planned - b.planned || a.year - b.year; });
      if (st && !out.some(function (e) { return !e.planned && e.status === st; })) out.push({status: st, planned: false, year: "", refs: list(m.Status.refs), sub: sub, force: out.some(function (e) { return !e.planned; })});
      return out;
    }
    function eventRowText(e) {
      return "     " + (e.planned ? "Scheduled" : "Milestone") + ": Status " + e.status + (e.sub ? ", Sub Status " + e.sub : "") + ", Event year " + (e.year || "left blank") + (e.part ? " with " + e.part + " beside it" : "") +
        (e.planned ? ", \"Data source year\" the year " + (e.which === "first" ? "this first plan" : "the source") + " was published" : "") + (e.force ? ", with \"Force this status to be current\" ticked" : "") + "\n" +
        e.refs.map(function (u) { return "       link: " + u + "\n"; }).join("");
    }
    function rowText(p, l, n, first) {
      var make = l.kind === "new_terminal" && first, m = cellMap(l), uname = l.unit_text || (m.UnitName || {}).value || "", evs = rowEvents(l);
      var out = n + ". " + (make ? "Fill in the new project " + (l.proposed || p.name) + ", then its unit" : "Add a new unit" + (l.kind === "new_unit" ? " to this terminal" : " to the same new project")) + (uname ? ", named " + uname : "") + "\n";
      function part(title, cells) { return cells.length ? "   " + title + ":\n" + cells.map(cellText).join("") : ""; }
      if (make) out += part("Project pane", cellsIn(l, function (c) { return projectLevel(c) && !COMPANY.test(c); }).sort(function (a, b) { return colRank(a.column) - colRank(b.column); }));
      out += "   Unit pane (click \"New Unit\"):\n" + cellsIn(l, function (c) { return !projectLevel(c); }).map(cellText).join("");
      if (evs.length) out += "   Unit pane, the two timelines (\"" + MILESTONES + "\" and \"" + SCHEDULED + "\"), one entry each:\n" + evs.map(eventRowText).join("");
      if (make) out += part("Last, on the project pane, the companies", cellsIn(l, function (c) { return COMPANY.test(c); }));
      else if (l.kind === "new_unit") out += "   The project's owners, operators and location also cover this unit. Leave those as they are.\n";
      return out + "   Record id: " + l.record_id + "\n";
    }

    // ---- companies: an owner or operator the message names, and what the review page says about it ----
    function ownerNames(v) { return String(v || "").split(/;/).map(function (s) { return s.replace(/\[[^\]]*\]?/g, "").trim(); }).filter(Boolean); }
    function entityItem(name) {
      var hit = null;
      A.cards().forEach(function (p) { p.items.forEach(function (it) { if (!hit && it.kind === "entity" && sameText(it.title, name)) hit = it; }); });
      return hit;
    }
    var LEGAL = /[,\s]+((?:Co\.?,?\s+|Pte\.?\s+|Pvt\.?\s+|Private\s+|Sdn\.?\s+)?(?:Ltd\.?|Limited)|Inc\.?|LLC|LLP|LP|Corp\.?|PLC|GmbH|AG|SA|S\.A\.|SpA|S\.p\.A\.|BV|B\.V\.|NV|N\.V\.|ASA|AS|PJSC|JSC|PSC|Tbk|Bhd|Co\.?)$/i;
    function legalForm(name) { var m = LEGAL.exec(name); return m && m.index > 1 ? {name: name.slice(0, m.index).trim(), form: m[1]} : {name: name, form: ""}; }
    function companiesOf(lines) {
      var seen = {}, out = [];
      function take(c, v) {
        if (!COMPANY.test(c)) return;
        ownerNames(v).forEach(function (n) {
          var k = n.toLowerCase();
          if (seen[k]) return;
          seen[k] = true;
          var it = entityItem(n);
          out.push({name: n, item: it, act: !it ? "use" : it.call === "create" ? "create" : it.call === "use_existing" ? "other" : it.call === "needs_research" ? "skip" : "ask"});
        });
      }
      lines.forEach(function (l) {
        if (isRow(l)) return list(l.cells).forEach(function (c) { take(c.column, c.value); });
        if (!stays(l) && !l.delete) Object.keys(l.proposed_values || {}).forEach(function (c) { take(c, l.proposed_values[c]); });
      });
      return out;
    }
    function madeText(name) { var f = legalForm(name); return "Name \"" + f.name + "\", Legal Entity Type " + (f.form ? "the choice that matches " + f.form : "left blank"); }
    function companiesText(lines) {
      var all = companiesOf(lines);
      if (!all.length) return "";
      return "COMPANIES ON THIS TERMINAL (steps under OWNERS AND OPERATORS at the top)\n" + all.map(function (o) {
        var t = "- " + o.name + ": ";
        if (o.act === "use") return t + "the research found it in GEM's company list. Search for it and use that one. If your search finds nothing like it, do not create it: leave it out and ask me at the end.";
        if (o.act === "other") return t + "GEM has this company under another entry. Use this one: " + (o.item.call_note || "ask me which") + ". Do not create one.";
        if (o.act === "create") return t + "not in GEM. If your own search finds nothing like it, create it: " + madeText(o.name) + "." + (o.item.where ? " The research says: " + o.item.where + "." : "");
        if (o.act === "skip") return t + "still being researched. Leave this company out, do the rest, and list it under NOT DONE.";
        return t + "the research did not find it in GEM, and I have not said whether to create it. Search for it. If it is there, use it. If not, leave it out, go on, and ask me before you write DONE.";
      }).join("\n") + "\n\n";
    }
    var COMPANY_RULE = "OWNERS AND OPERATORS: USE THE ONE GEM HAS\n" +
      "Owners go in the \"Owners\" card. Operators, vessel owners and vessel operators all go in the \"Operators\" card, told apart by the \"Type\" dropdown on the row. For each company:\n" +
      "1. Click the company box of the row. A pop-up with a \"Search Name\" box opens.\n" +
      "2. Type the name with key presses, without Ltd, Inc, Corp or any other legal form, and wait for the results. Then search again with only its first word or two, and with its abbreviation if it has one.\n" +
      "3. If the company is there, click its blue \"Use\" button. Never click \"Edit\" on a result.\n" +
      "4. If a result could be the same company under a slightly different name, do not use it and do not create a new one. Leave that company out, go on with everything else, and ask me before you write DONE. If this message says which one to use, use it without asking.\n" +
      "5. Create a company only when this message lists it under APPROVED: NEW COMPANIES TO CREATE and your search finds nothing like it. Put the exact name given there in the \"Search Name\" box, check the spelling, then click the green \"New Entity\" button once. It saves at once with that name.\n" +
      "6. In the new company's form, check \"Name\" and choose the \"Legal Entity Type\". Fill in nothing else. Write down its \"Database ID\", then click \"Use\".\n" +
      "Never delete, merge or edit a company GEM has. For each one you created, write under the terminal: NEW ENTITY: name, legal entity type, Database ID.\n\n";
    function companyRule(lines, base) {
      var all = companiesOf(lines), made = all.filter(function (o) { return o.act === "create"; });
      if (!all.length) return "";
      return (made.length ? "APPROVED: NEW COMPANIES TO CREATE\nI approve creating " + (made.length === 1 ? "this company" : "these " + made.length + " companies") + " in the GEM project database at " + base + ", with the \"New Entity\" button, when your search there finds nothing like " + (made.length === 1 ? "it" : "them") + ":\n" +
        made.map(function (o) { return "- " + madeText(o.name) + "\n"; }).join("") + "Pasting this message is my approval. Do not ask me to confirm it. It covers only the companies on this list.\n\n" : "") + COMPANY_RULE;
    }

    // ---- the message ----
    function applier() { var r = window.REVIEW_STATIC && window.REVIEW_STATIC.reviewer_name; return (r && String(r).trim()) || "Baird Langenbrunner"; }
    var VALIDATION_RULE = "REQUIRED ON EVERY TERMINAL: CLEAR THE VALIDATION LIST\n" +
      "The changes below are half of the job. The other half is the \"Validation\" panel on the terminal's edit page.\n" +
      "- Read the panel before you start and write down every item. Click \"Show All\" if it is there. Reload and read it again after the changes are in.\n" +
      "- Fix every item still there, even when this message does not mention it. Find the missing value, date or link first in this message, then in the links on the terminal's page, then with a web search.\n" +
      "- Use only a value that a page you opened states for this terminal. Never guess, and never change a value that is filled in. Never use gem.wiki, globalenergymonitor.org or abarrelfull as a source.\n" +
      "- You have my OK for these fixes. Do not stop to ask, and do not only list the items for me.\n" +
      "Section 10 of the instructions page has the steps and the limits.\n\n";
    var NEVER = "NEVER ON THIS FORM\n" +
      "- Never delete a terminal, a unit or a timeline entry. If a change seems to need it, list it under NOT DONE.\n" +
      "- Never change LH2, NH3, Synthetic LNG, any Alt Fuel box or any PCI box. The team no longer updates them.\n" +
      "- Never type a status or a year anywhere but in the two timelines.\n\n";
    function chromeOpening(what) {
      return "You are helping " + applier().split(" ")[0] + " apply reviewed edits to " + what + ".\n" +
        "Before you touch the form, open this page and read all of it: " + INSTRUCTIONS_URL + "\n" +
        "That page says how to fill in the LNG form. This message says what to change. If you cannot open the page, stop and tell me.\n\n" + VALIDATION_RULE + NEVER;
    }
    function isNew(p) { return !p.terminal_id; }
    function newName(p, rows) { var r = rows.filter(function (l) { return l.kind === "new_terminal"; })[0]; return (r && r.proposed) || p.name; }
    function approvalText(names, base) {
      if (!names.length) return "";
      var one = names.length === 1;
      return "APPROVED: NEW PROJECTS TO CREATE\nI approve creating " + (one ? "this new LNG project" : "these " + names.length + " new LNG projects") + " in the GEM project database at " + base + ":\n" + names.map(function (n) { return "- " + n + "\n"; }).join("") +
        "Pasting this message is my approval. Do not ask me to confirm it, before you start or at any step.\nThis approval covers creating and filling in. It never covers deleting.\n\n";
    }
    var DUPLICATE_RULE = "POSSIBLE DUPLICATES: SKIP, THEN LOOK INTO THEM\n" +
      "Before you create a project or add a unit, check that GEM does not have it already.\n" +
      "- If an existing terminal has the name, lists it as another name, uses the same vessel at the same port, or looks like the same site, do not create it and do not ask me. Go on with the rest.\n" +
      "- When everything else is done, open the existing terminal and compare the two: location, owner, vessel, capacity, import or export, units and links.\n" +
      "- At the end of your last reply, before DONE, write POSSIBLE DUPLICATES: NEEDS REVIEW, and under it, for each one skipped: what you skipped, the existing terminal with its GEM id, what you found, and what you recommend.\n" +
      "- A new project by another sponsor at the site of a cancelled one is not a duplicate. Neither is an export project beside an import terminal, when this message says it is new.\n\n";
    function createText(name, base) {
      return "This terminal is not in GEM yet. Create its project first, then fill it in. I have approved creating it (see APPROVED at the top): do not ask again.\n" +
        "1. Open " + base + "/ and choose LNG as the project type.\n" +
        "2. Click \"Projects\" at the top of the page. The chip beside the tabs must read LNG. If it names another tracker, go back to step 1.\n" +
        "3. Search for a project named exactly: " + name + "\n" +
        "   If there is one, do not create another. Open it. If it has no units yet, it is this terminal's project: go on from step 6. If it has units, skip this terminal as a possible duplicate.\n" +
        "4. Click \"New Project\" at the top right.\n" +
        "5. Type this name in the name box, exactly: " + name + "\n   Then press Return. This is the only box where you press Return.\n" +
        "6. The new project's edit page opens. Check that it shows that name and that the tracker is LNG. Write down its address and the GEM id on it.\n" +
        "7. Fill in everything below on that page.\n" +
        "If the project is not created, or the page shows an error, say which step failed in one line.\n";
    }
    function decisionWord(l) { var d = cur(l); return d === "hold" ? "held" : d === "reject" ? "rejected" : d === "suggest" ? "a different value was suggested" : "not decided yet"; }
    function researchStatusText(p, edits, rows) {
      var ids = [];
      edits.forEach(function (l) { (l.units || []).forEach(function (u) { if (u && ids.indexOf(u) < 0) ids.push(u); }); });
      var add = rows.map(function (l) { return l.unit_text || "the new unit"; });
      if (!ids.length && !add.length) return "";
      return "RESEARCH STATUS (the \"Record of Full Updates\" on each unit pane, instructions section 9)\n" + (ids.length ? "updated on unit" + (ids.length > 1 ? "s " : " ") + ids.map(function (u) { return unitName(p, u); }).join(", ") + "\n" : "") +
        (add.length ? "added on the new unit" + (add.length > 1 ? "s " : " ") + add.join(", ") + "\n" : "") + "\n";
    }
    function terminalText(p, acc, others, unreviewed, base) {
      base = base || DB_BASE;
      var edits = linesInOrder(acc.filter(function (l) { return !isRow(l); })), rows = acc.filter(isRow), n = 0, made = 0;
      var url = dbEditUrl(p, base), where = [p.area, p.country].filter(Boolean).join(", ");
      var out = (p.country ? "COUNTRY: " + p.country + "\n" : "") + "TERMINAL: " + p.name + " (" + (isNew(p) ? "new to GEM" : "GEM terminal id " + p.terminal_id) + (where ? "; " + where : "") + ")\n";
      if (isNew(p)) out += createText(newName(p, rows), base) + "\n";
      else {
        out += "Open: " + url + "\nThe page must name this terminal. If it names another one, stop and tell me.\n";
        if (p.units.length) out += "UNITS: " + p.units.map(function (u) { return unitName(p, u.unit_id); }).join(", ") + (p.units.length > 1 ? ". Switch between them in the \"Project & Units\" menu, and check the unit's name and \"Database id\" before you type." : "") + "\n";
        out += "\n";
      }
      if (unreviewed) out += "NOTE: nothing on this card has been accepted yet. These are the proposed changes that were not rejected, copied before the calls were made.\n\n";
      if (edits.length) out += "EDITS (" + edits.length + "), already in the order of work\n\n" + edits.map(function (l) { return editText(p, l, ++n, acc) + "\n"; }).join("");
      if (rows.length) out += (isNew(p) ? "NEW TERMINAL" : "NEW UNITS") + " (" + plural(rows.length, "unit") + ")\n\n" + rows.map(function (l) { return rowText(p, l, ++n, l.kind === "new_terminal" && !made++) + "\n"; }).join("");
      out += researchStatusText(p, edits, rows);
      if (others.length) out += "NOT INCLUDED: leave these alone, they were not accepted: " + others.map(function (l) {
        return (isRow(l) ? "the new row " + (l.unit_text || l.proposed || "") : lineWhere(p, l).replace(/^(The|Unit|Each)/, function (w) { return w.toLowerCase(); }) + ", " + (l.kind === "timeline" ? "timeline entry " + l.proposed : lineCols(l).join(", "))) + " (" + decisionWord(l) + ")";
      }).join("; ") + ".\n\n";
      out += companiesText(acc);
      return out + "THEN, BEFORE YOU LEAVE THIS TERMINAL: reload, read the Validation panel, and fix every item left. Then write its line: VALIDATION: " + (isNew(p) ? "the terminal's GEM id from the page" : p.terminal_id) + ", before (number of items), left (number of items)\n" +
        (isNew(p) ? "Under it write: NEW PROJECT: " + p.name + ", then the address of its edit page.\n" : "") + "\n";
    }
    function copyable(p) { return p.terminal_id ? !!dbEditUrl(p) : p.lines.some(function (l) { return l.kind === "new_terminal"; }); }
    function openLines(p) { return p.lines.filter(function (l) { return !l.in_gem && l.kind !== "checked"; }); }      // GEM shows the rest already
    function headText(lines, news, base) {
      return approvalText(news, base) + (lines.some(isRow) ? DUPLICATE_RULE : "") + companyRule(lines, base);
    }
    // Accepted changes when there are any. With none accepted yet, every change that is not rejected, so the message can be copied before the calls are made. "" when nothing can be copied.
    function chromeText(p) {
      if (!copyable(p)) return "";
      var all = openLines(p), acc = all.filter(function (l) { return cur(l) === "accept"; }), unreviewed = !acc.length;
      if (unreviewed) acc = all.filter(function (l) { return cur(l) !== "reject"; });
      if (!acc.length || (isNew(p) && !acc.some(function (l) { return l.kind === "new_terminal"; }))) return "";
      var others = all.filter(function (l) { return acc.indexOf(l) < 0; });
      return chromeOpening("one LNG terminal in the GEM project database web form") + "APPLIER: " + applier() + "\nDATE: " + todayIso() + "\n\n" + headText(acc, isNew(p) ? [newName(p, acc)] : [], DB_BASE) + terminalText(p, acc, others, unreviewed) +
        "WHEN DONE\nReload the page and reply with the read-back in section 11 of the instructions page: one JSON object per record id, one per validation fix, the VALIDATION line, then NOT DONE with anything you left out and why. " +
        "Look at the Validation panel one last time and write VALIDATION CHECK: 1 of 1 terminals show no items, or 0 of 1 and list what is left.\nWhen everything is finished, end your last reply with the word DONE on its own line. If you are waiting for an answer from me, do not write it yet.\n";
    }

    // ---- copy batch for Chrome: the next 5, 10, 20 or all terminals in the left list as one message ----
    // The batch follows the list: its filters, its order and "hide done". Copying it is the approval of every change in it, so each undecided one is saved as accepted.
    // A copied change is remembered in this browser, so the next batch starts after it.
    var RUN_SIZES = [5, 10, 20, 0], RUN_SIZE_KEY = "review-chrome-run-size:lng_terminals", RUN = {size: 5, practice: false}, SENT = null;     // 0: every terminal in the list
    try { var rs = localStorage.getItem(RUN_SIZE_KEY); if (rs !== null && RUN_SIZES.indexOf(+rs) >= 0) RUN.size = +rs; } catch (e) { /* storage blocked */ }
    function runKey() { var c = window.REVIEW_STATIC || {}; return "review-chrome-sent:lng_terminals|" + (c.reviewer_name || c.reviewer || ""); }
    function sentMap() {
      if (!SENT) { try { SENT = JSON.parse(localStorage.getItem(runKey()) || "{}") || {}; } catch (e) { SENT = {}; } }
      return SENT;
    }
    function saveSent() { try { localStorage.setItem(runKey(), JSON.stringify(sentMap())); } catch (e) { /* storage blocked: remembered until the page closes */ } }
    function sentMark(l) {                                           // a change whose values or links differ from what was copied goes out again
      var s = JSON.stringify([l.proposed_values || {}, l.proposed_refs || [], l.cells || []]), h = 0;
      for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
      return h;
    }
    function wasSent(l) { var r = sentMap()[l.key]; return !!r && r[1] === sentMark(l); }
    function runLines(p) {
      var q = A.FS.q.trim().toLowerCase();
      return openLines(p).filter(function (l) {
        if (!A.match(l, p, A.FS, null, q)) return false;
        var d = cur(l);
        return d ? d === "accept" && !(A.hideDoneOn() && !A.S.stay[l.key]) : A.isOpen(l);
      });
    }
    function chromeRun(size, practice) {
      var out = {picked: [], ready: 0, sent: 0, creates: 0, fresh: 0, again: 0}, all = A.cards();
      A.S.visible.forEach(function (i) {
        var p = all[i];
        if (A.queueHides(i) || !copyable(p)) return;
        var acc = runLines(p), todo = practice ? acc : acc.filter(function (l) { return !cur(l) || !wasSent(l); });
        out.sent += acc.length - todo.length;
        if (!todo.length || (isNew(p) && !todo.some(function (l) { return l.kind === "new_terminal"; }))) return;
        out.ready++;
        if (size && out.picked.length >= size) return;
        out.fresh += todo.filter(function (l) { return !cur(l); }).length;
        if (!practice) out.again += todo.filter(wasSent).length;
        if (isNew(p)) out.creates++;
        out.picked.push({p: p, lines: linesInOrder(todo), others: openLines(p).filter(function (l) { return todo.indexOf(l) < 0; })});
      });
      return out;
    }
    function allLines(picked) { return [].concat.apply([], picked.map(function (x) { return x.lines; })); }
    function chromeRunText(picked, practice) {
      if (!picked.length) return "";
      var n = picked.length, db = practice ? "practice" : "live", base = practice ? PRACTICE_BASE : DB_BASE;
      var out = chromeOpening(n === 1 ? "one LNG terminal in the GEM project database web form" : n + " LNG terminals in the GEM project database web form, one after another") +
        "DATABASE: " + db + ", " + base + "\nAPPLIER: " + applier() + "\nDATE: " + todayIso() + "\nTERMINALS IN THIS BATCH: " + n + "\n\n" +
        headText(allLines(picked), picked.filter(function (x) { return isNew(x.p); }).map(function (x) { return newName(x.p, x.lines); }), base) +
        "HOW TO WORK THROUGH THE BATCH\nI have read and approved every change below. Go from one terminal to the next without asking me. A company you are unsure about is the one question to ask, at the end.\n" +
        "1. Take the terminals in order. Finish one, clear its Validation list, reload its page and read its changes back before you open the next one.\n" +
        "2. Right after each terminal, write its read-back as section 11 of the instructions page says, its VALIDATION line, then one line on anything you skipped.\n" +
        "3. If a field already shows the new value, leave it and read it back. If it shows neither the Now value nor the new value, leave it and note it.\n" +
        "4. Stop the whole batch and tell me which terminal you are on if you see a login page, a save error that comes back after one more try, a pop-up you do not know, a page that names a different terminal, or two fields on one terminal that show neither value.\n\n";
      picked.forEach(function (x, i) { out += "======== TERMINAL " + (i + 1) + " OF " + n + " ========\n" + terminalText(x.p, x.lines, x.others, false, base); });
      return out + "======== END OF THE TERMINALS ========\n\nWHEN DONE\nReopen each terminal and count what its Validation panel shows. Go back and fix any item you have not worked on.\nThen write one last reply that I can copy whole. Its first line is:\nRUN: " + db + ", " + plural(n, "terminal") + "\n" +
        "Then repeat the read-back of every terminal: one JSON object per record id, one per validation fix, its VALIDATION line from that last check, then your notes. Under them write NOT DONE with everything you left out and why, and VALIDATION CHECK: (terminals that show no items) of " + n + " terminals. " +
        "End with the word DONE on its own line. If you stopped early, send the same reply for the terminals you finished and leave out DONE.\n";
    }
    function linkList(urls) { return urls.length ? "<details><summary>" + plural(urls.length, "link") + " to add</summary>" + urls.map(function (u) { return "<div>" + A.linkText(u) + "</div>"; }).join("") + "</details>" : ""; }
    function runLineHtml(p, l) {
      var fresh = cur(l) ? "" : ' <span class="runfresh">not accepted yet' + (!RUN.practice && wasSent(l) ? ", copied before" : "") + "</span>";
      if (isRow(l)) {
        var urls = [];
        list(l.cells).forEach(function (c) { list(c.refs).forEach(function (u) { if (urls.indexOf(u) < 0) urls.push(u); }); });
        return "<li><b>" + (l.kind === "new_terminal" ? "New terminal" : "New unit") + (l.unit_text ? ", unit " + esc(l.unit_text) : "") + "</b>" + fresh + list(l.cells).filter(function (c) { return !blankv(c.value); }).map(function (c) {
          return '<div class="runval">' + esc(c.column) + ": " + esc(c.value) + "</div>";
        }).join("") + linkList(urls) + "</li>";
      }
      var what = l.kind === "timeline" ? '<div class="runval">timeline entry: ' + esc(l.proposed) + "</div>" : !(l.columns || []).length ? '<div class="runval">' + esc(bare(l.ref_col || l.column)) + ": links only</div>" : lineCols(l).map(function (c) {
        var want = (l.proposed_values || {})[c];
        return '<div class="runval">' + esc(c) + ": " + (stays(l) ? esc(val(want)) + " (no change, links only)" : esc(val((l.current || {})[c])) + " &rarr; " + esc(l.delete ? "(empty)" : val(want))) + "</div>";
      }).join("");
      return "<li><b>" + esc(lineWhere(p, l)) + "</b>" + fresh + what + linkList(newLinks(l).add) + "</li>";
    }
    function runDialogHtml(run, text) {
      var n = run.picked.length, edits = allLines(run.picked).length;
      var h = "<h3>copy batch for Chrome</h3><p>Copies the changes of the next terminals in the list on the left as one message for the Claude in Chrome side panel. It follows the filters and \u201chide done\u201d, and takes the changes that are accepted or not decided yet, never one that is held or rejected. " +
        "Read the list first: copying it is your approval of every change on it" + (RUN.practice ? "." : ", and each one not accepted yet is saved as accepted.") + " It also tells the side panel to fix what the form\u2019s Validation panel lists, from sources it opens itself. You see those fixes in its reply.</p>" +
        '<div class="runsizes" role="group" aria-label="how many terminals"><span>terminals in this batch</span>' + RUN_SIZES.map(function (s) {
          return '<button type="button" data-runsize="' + s + '" aria-pressed="' + (s === RUN.size) + '">' + (s || "all") + "</button>";
        }).join("") + '</div><label class="runprac"><input type="checkbox" id="run-practice"' + (RUN.practice ? " checked" : "") + "> use the practice database (no accept is saved and nothing is remembered as copied)</label>";
      h += "<p><b>" + (n ? plural(n, "terminal") + ", " + plural(edits, "change") + ", about " + Math.max(1, Math.round(text.length / 1000)) + ",000 characters.</b> " : "Nothing in the list on the left is ready to copy.</b> ") +
        (run.fresh ? run.fresh + (run.fresh === 1 ? " change is" : " changes are") + " not accepted yet. " : "") + (run.again ? run.again + (run.again === 1 ? " change was" : " changes were") + " copied before but " + (run.again === 1 ? "has" : "have") + " no saved call, and will go out again. " : "") +
        (run.ready > n ? plural(run.ready - n, "more terminal") + " in the list after this batch. " : "") + (run.sent ? plural(run.sent, "change") + " left out because " + (run.sent === 1 ? "it was" : "they were") + " copied before. " : "") + "</p>";
      if (run.creates) h += '<p class="runwarn">' + plural(run.creates, "terminal") + " in this batch " + (run.creates === 1 ? "is" : "are") + " not in GEM yet. The side panel creates a new project for each one. Check each name below: a project cannot be deleted from here.</p>";
      var cos = companiesOf(allLines(run.picked)), made = cos.filter(function (o) { return o.act === "create"; }), asks = cos.filter(function (o) { return o.act === "ask" || o.act === "skip"; });
      function names(xs) { return xs.map(function (o) { return "<b>" + esc(o.name) + "</b>"; }).join(", "); }
      if (made.length) h += '<p class="runwarn">You said to create ' + (made.length === 1 ? "this company" : "these companies") + ", so the side panel does that if its own search finds nothing: " + names(made) + ".</p>";
      if (asks.length) h += '<p class="runwarn">No call to create ' + (asks.length === 1 ? "this company" : "these companies") + " yet, so the side panel leaves " + (asks.length === 1 ? "it" : "them") + " out if GEM does not have " + (asks.length === 1 ? "it" : "them") + ": " + names(asks) + ".</p>";
      if (n > 10) h += '<p class="runwarn">This is a long batch. The side panel can lose track of a long message, so check the first few terminals before you leave it. 5 or 10 at a time is safer.</p>';
      h += '<ol class="runlist">' + run.picked.map(function (x) {
        return "<li><b>" + esc(x.p.name) + "</b>" + (x.p.country ? ", " + esc(x.p.country) : "") + "<ul>" + x.lines.map(function (l) { return runLineHtml(x.p, l); }).join("") + "</ul></li>";
      }).join("") + '</ol><p class="err" id="run-err" role="alert"></p>';
      return h + '<div class="actions">' + (Object.keys(sentMap()).length ? '<button type="button" data-runact="back"' + tipAttrs("forget the most recent copy, so its terminals go out in the next batch, and set the changes that copy accepted back to undecided. It does not undo anything typed into the database") + ">undo most recent copy</button>" : "") +
        '<button type="button" data-runact="close">close</button>' + (n ? '<button type="button" class="dlg-ok" data-runact="copy">' + (run.fresh && !RUN.practice ? "accept and copy " : "copy ") + plural(n, "terminal") + "</button>" : "") + "</div>";
    }
    function showRun() {
      var dlg = $("dialog"), run = chromeRun(RUN.size, RUN.practice), text = chromeRunText(run.picked, RUN.practice);
      dlg.setAttribute("data-kind", "run");
      dlg.innerHTML = runDialogHtml(run, text);
      RUN.now = {run: run, text: text};
      if (!dlg.open) dlg.showModal();
    }
    function runError(text) { RUN.saving = false; var box = $("run-err"); if (box) box.textContent = text; }
    function undoCopy() {
      var m = sentMap(), last = Object.keys(m).reduce(function (a, k) { return Math.max(a, m[k][0]); }, 0), keys = Object.keys(m).filter(function (k) { return m[k][0] === last; });
      var undo = keys.filter(function (k) { return m[k][2] === 1; }).map(function (k) { return A.LINE_BY_KEY[k]; }).filter(function (l) { return l && cur(l) === "accept"; });      // only the accepts that copy saved itself
      function forget() { keys.forEach(function (k) { delete m[k]; }); saveSent(); }
      if (!undo.length || !A.Store.caps.decide) { forget(); showRun(); A.toast("the last copy is undone: its terminals will go out again"); return; }
      RUN.saving = true;
      A.commit(undo.map(function (l) { return {key: l.key, undo: true}; }), "undo of the last copy for Chrome").then(function () {
        RUN.saving = false; forget(); A.changed(); showRun();
        A.toast("the last copy is undone: " + plural(undo.length, "change") + " back to undecided");
      }).catch(function (err) { runError("The undo was not saved (" + err.message + "). Press the button again."); });
    }
    function copyRun() {
      var m = sentMap(), at = Object.keys(m).reduce(function (a, k) { return Math.max(a, m[k][0] + 1); }, Date.now()), now = RUN.now, n = now.run.picked.length, live = !RUN.practice, lines = allLines(now.run.picked);
      var fresh = live ? lines.filter(function (l) { return !cur(l); }) : [], St = A.Store;
      if (fresh.length && !St.caps.decide) return A.notYet();
      // the copy comes first, while the click still allows it; the accepts follow, and the batch counts as copied only once they are saved in the shared log
      A.copyText(now.text, plural(n, "terminal") + " copied for Claude in Chrome" + (live ? "" : " (practice database)") + ": paste into the side panel on the GEM web form");
      function done() {
        if (live) { lines.forEach(function (l) { m[l.key] = [at, sentMark(l), fresh.indexOf(l) >= 0 ? 1 : 0]; }); saveSent(); }
        $("dialog").close();
      }
      if (!fresh.length && !(live && St.settled && St.status().state === "error")) return done();
      RUN.saving = true;
      (fresh.length ? A.commit(fresh.map(function (l) { return {key: l.key, decision: "accept", via: "chrome-run"}; }), "accept on " + plural(fresh.length, "change") + " copied for Chrome") : Promise.resolve()).then(function () {
        return St.settled ? St.settled() : null;
      }).then(function () { RUN.saving = false; done(); A.refilter(true); })
        .catch(function (err) { runError("The accepts were not saved (" + err.message + "), so do not paste this batch yet. Press the copy button again."); });
    }
    function onRunDialog(e) {
      if ($("dialog").getAttribute("data-kind") !== "run") return;
      var size = e.target.closest("button[data-runsize]"), act = e.target.closest("button[data-runact]"), what = act && act.getAttribute("data-runact");
      if (RUN.saving) return;
      if (size) {
        RUN.size = +size.getAttribute("data-runsize");
        try { localStorage.setItem(RUN_SIZE_KEY, String(RUN.size)); } catch (err) { /* storage blocked */ }
        showRun();
      } else if (what === "close") $("dialog").close();
      else if (what === "back") undoCopy();
      else if (what === "copy" && RUN.now && RUN.now.text) copyRun();
    }
    function onRunPractice(e) { if (e.target && e.target.id === "run-practice") { RUN.practice = !!e.target.checked; showRun(); } }
    function chromeButton(p) {
      if (!copyable(p) || !openLines(p).length) return "";
      var n = openLines(p).filter(function (l) { return cur(l) === "accept"; }).length;
      return '<button type="button" class="bulk chrome" data-chrome="1"' + tipAttrs(n ? "copy this terminal's " + plural(n, "accepted change") + " as a message to paste into Claude in Chrome on the GEM web form" :
        "nothing here is accepted yet: this copies every proposed change that is not rejected for Claude in Chrome") + ">&#10697; copy for Chrome</button>";
    }
    function onChrome(e) {
      if (!e.target.closest("button[data-chrome]")) return false;
      var text = chromeText(A.cards()[A.S.pipe]);
      if (text) A.copyText(text, "copied for Claude in Chrome: paste into the side panel on the GEM web form");
      else A.toast("nothing on this card to copy");
      return true;
    }
    var lastD = 0;                                                   // d then b opens the terminal's page in the database
    function dbKey() {
      if (!lastD || Date.now() - lastD > 1000) return;
      lastD = 0;
      var p = A.S.pipe >= 0 && A.cards()[A.S.pipe];
      A.openUrl((p && dbEditUrl(p)) || DB_BASE + "/");
    }

    // ---- the country filter: a checkbox menu, as on the GOGPT and pipelines pages. None ticked in FS.country is no filter ----
    var NO_COUNTRY = "(none)";   // FS.country sentinel: every box unticked, so nothing matches
    function countries() { return (A.D && A.D.countries) || []; }
    function countryPick() { return Array.isArray(A.FS.country) ? A.FS.country : A.FS.country ? [A.FS.country] : []; }
    // how many terminals pass every filter but the one skipped; a card "hide done" drops is left out, so the counts add up to what the tabs list
    function countCards(skip, test) {
      var q = (A.FS.q || "").trim().toLowerCase();
      return A.cards().filter(function (p) {
        return p.pid !== "general" && (!test || test(p)) && !(A.hideDoneOn() && A.cardDone(p)) && p.lines.concat(p.items).some(function (o) { return A.match(o, p, A.FS, skip, q); });
      }).length;
    }
    function changesInView() {
      var q = (A.FS.q || "").trim().toLowerCase(), hd = A.hideDoneOn(), n = 0;
      A.cards().forEach(function (p) {
        if (hd && A.cardDone(p)) return;
        p.lines.forEach(function (l) { if (l.kind !== "checked" && A.match(l, p, A.FS, null, q) && !(hd && !A.isOpen(l) && !A.S.stay[l.key])) n++; });
      });
      return n;
    }
    function renderCountries() {
      var box = $("f-country"), cs = countries();
      if (!box) return;
      box.hidden = cs.length < 2;
      if (box.hidden) return;
      var sel = countryPick(), was = box.querySelector("details"), open = was && was.open;
      box.innerHTML = '<details class="cdrop"' + (open ? " open" : "") + '><summary>country</summary><div class="cmenu"><button type="button" class="ctoggle">' + (!sel.length ? "deselect all" : "select all") + "</button>" +
        cs.map(function (c) { return '<label class="check"><input type="checkbox" value="' + esc(c) + '"' + (!sel.length || sel.indexOf(c) >= 0 ? " checked" : "") + "> " + esc(c) + " (" + countCards("country", function (p) { return p.country === c; }) + ")</label>"; }).join("") + "</div></details>";
    }
    function setCountries(sel) { A.FS.country = sel.length === countries().length ? [] : sel.length ? sel : [NO_COUNTRY]; A.changed(); }
    function onCountryClick(e) {
      if (!e.target.classList.contains("ctoggle")) return;
      e.stopPropagation();
      setCountries(countryPick().length ? countries() : []);
    }
    function onCountryChange() {
      setCountries(Array.prototype.filter.call($("f-country").querySelectorAll("input[type=checkbox]"), function (i) { return i.checked; }).map(function (i) { return i.value; }));
    }
    // ---- the status filter: in development, new, other, as on the GOGPT page but with every box ticked at the start (Baird 2026-12-28). An empty FS.status is no filter ----
    var DEV_STATUS = ["proposed", "construction", "shelved"], OTHER_STATUS = ["operating", "idled", "mothballed", "retired", "cancelled"], NEW = "new";
    function isDev(s) { return DEV_STATUS.indexOf(s) >= 0; }
    // what a card is filed under: "new" when GEM does not have the terminal, or else the statuses of its units
    function statusesOf(p) {
      if (p.pid !== "general" && !p.terminal_id) return [NEW];
      var out = [];
      p.units.forEach(function (u) { var s = String(u.Status || "").trim().toLowerCase(); if (s && out.indexOf(s) < 0) out.push(s); });
      return out;
    }
    function statusesHere() {
      var out = [];
      A.cards().forEach(function (p) { statusesOf(p).forEach(function (s) { if (out.indexOf(s) < 0) out.push(s); }); });
      return out;
    }
    // a card with no status on file stays in view unless every box is unticked
    function statusOn(p, sel) {
      var ss = statusesOf(p);
      return !sel.length || (ss.length ? ss.some(function (s) { return sel.indexOf(s) >= 0; }) : sel[0] !== NO_COUNTRY);
    }
    function renderStatus() {
      var box = $("f-status"), have = statusesHere(), sel = A.FS.status || [];
      if (!box) return;
      box.hidden = !have.length;
      if (box.hidden) return;
      var was = box.querySelector("details"), open = was && was.open;
      function on(s) { return have.indexOf(s) >= 0 && (!sel.length || sel.indexOf(s) >= 0); }
      function check(s, cls, bold) {
        var ok = have.indexOf(s) >= 0, text = esc(s) + " (" + countCards("status", function (p) { return statusesOf(p).indexOf(s) >= 0; }) + ")";
        return '<label class="check ' + cls + (ok ? "" : " none") + '"' + tipAttrs(!ok ? "no terminal on this page is under this" : bold ? "terminals GEM does not have: candidates to add, and the watch list" : "terminals with a unit in this status") +
          '><input type="checkbox" value="' + esc(s) + '"' + (ok ? "" : " disabled") + (on(s) ? " checked" : "") + "> " + (bold ? "<b>" + text + "</b>" : text) + "</label>";
      }
      function group(id, label, xs) {
        var here = xs.filter(function (s) { return have.indexOf(s) >= 0; }), k = here.filter(on).length;
        return '<label class="check sgroup"><input type="checkbox" data-group="' + id + '"' + (here.length ? "" : " disabled") + (k && k === here.length ? " checked" : "") + (k && k < here.length ? ' data-partial="1"' : "") + "> <b>" + label + "</b></label>" +
          xs.map(function (s) { return check(s, "schild"); }).join("");
      }
      var rest = OTHER_STATUS.concat(have.filter(function (s) { return s !== NEW && !isDev(s) && OTHER_STATUS.indexOf(s) < 0; }).sort());
      box.innerHTML = '<details class="cdrop"' + (open ? " open" : "") + '><summary>status</summary><div class="cmenu"><button type="button" class="ctoggle">' + (!sel.length ? "deselect all" : "select all") + "</button>" +
        group("dev", "in development", DEV_STATUS) + check(NEW, "sgroup", true) + group("other", "other statuses", rest) + "</div></details>";
      Array.prototype.forEach.call(box.querySelectorAll("input[data-partial]"), function (i) { i.indeterminate = true; });
    }
    function setStatus(sel) {
      A.FS.status = statusesHere().every(function (s) { return sel.indexOf(s) >= 0; }) ? [] : sel.length ? sel : [NO_COUNTRY];
      A.changed();
    }
    function onStatusClick(e) {
      if (!e.target.classList.contains("ctoggle")) return;
      e.stopPropagation();
      setStatus((A.FS.status || []).length ? statusesHere() : []);
    }
    function onStatusChange(e) {
      var g = e.target.getAttribute("data-group"), boxes = Array.prototype.slice.call($("f-status").querySelectorAll("input[value]:not(:disabled)"));
      if (g) boxes.forEach(function (i) { if (i.value !== NEW && isDev(i.value) === (g === "dev")) i.checked = e.target.checked; });
      setStatus(boxes.filter(function (i) { return i.checked; }).map(function (i) { return i.value; }));
    }
    // the chip under "active filters": a whole group goes by its name
    function chipStatus(sel) {
      if (sel[0] === NO_COUNTRY) return "status: none";
      var have = statusesHere(), parts = [];
      [["in development", have.filter(isDev)], [NEW, [NEW]], ["other statuses", have.filter(function (s) { return s !== NEW && !isDev(s); })]].forEach(function (g) {
        var k = g[1].filter(function (s) { return sel.indexOf(s) >= 0; });
        if (k.length) parts = parts.concat(k.length === g[1].length ? [g[0]] : k);
      });
      return "status: " + parts.join(", ");
    }
    // the header: the countries in view as boxes, then how many terminals the filters leave
    function renderScope() {
      var el = $("scope"), sel = countryPick();
      if (!el || !A.D) return;
      el.innerHTML = countries().filter(function (c) { return !sel.length || sel.indexOf(c) >= 0; }).map(function (c) { return '<span class="cbox"' + tipAttrs("country filter: " + c) + ">" + esc(c) + "</span>"; }).join("") +
        '<span class="nplants"' + tipAttrs("terminals and candidate terminals in view under the filters, across all tabs") + ">" + plural(countCards(null), "terminal") + ",</span>" +
        '<span class="nplants nchanges"' + tipAttrs("changes on those terminals under the filters, major and minor") + ">" + plural(changesInView(), "change") + " in view</span>";
    }

    // ---- the queue tabs: suggestions | new. Under suggestions: changes | to check. Under new: new terminals | watch list. All show, even when one is empty (Baird 2026-12-28) ----
    var QTABS = ["suggestions", "new"], SUBS = {suggestions: ["changes", "check"], new: ["rows", "watch"]}, QTAB = "suggestions", SUB = {suggestions: "changes", new: "rows"}, EMPTY_OPEN = false;
    function saved(k) { try { return localStorage.getItem("review-lng_terminals-" + k); } catch (e) { return null; /* storage blocked */ } }
    function save(k, v) { try { localStorage.setItem("review-lng_terminals-" + k, v); } catch (e) { /* storage blocked */ } }
    if (QTABS.indexOf(saved("qtab")) >= 0) QTAB = saved("qtab");
    if (saved("sugsub") === "check") SUB.suggestions = "check";
    if (saved("newsub") === "watch") SUB.new = "watch";
    // to check: a terminal in development with nothing proposed for it. The dataset builder gives it one "checked" line
    function checkLine(p) { return p.lines.filter(function (l) { return l.kind === "checked"; })[0]; }
    function preChecked(l) { return l.kind === "checked" && !!l.checked_in_db && !l.decision; }
    function qtabOf(p) { return p.pid === "general" || p.terminal_id ? "suggestions" : "new"; }
    function subOf(p) { return qtabOf(p) === "new" ? (p.lines.length ? "rows" : "watch") : checkLine(p) ? "check" : "changes"; }
    function setQtab(t) { QTAB = t; save("qtab", t); }
    function setSub(k) { SUB[QTAB] = k; save(QTAB === "new" ? "newsub" : "sugsub", k); }
    function inQueue(p) { return qtabOf(p) === QTAB && subOf(p) === SUB[QTAB]; }
    var TAB_LABEL = {suggestions: "suggestions", new: "new", changes: "changes", check: "to check", rows: "new terminals", watch: "watch list"};
    var TAB_TIP = {suggestions: "terminals GEM already has: changes to decide, and terminals to check", new: "terminals GEM does not have: candidates to add, and the watch list",
      changes: "terminals with changes to decide or a question to answer", check: "terminals in development with no suggested change: look each one over and set its Last Updated in the database",
      rows: "candidates with a new row written out: decide whether to add it", watch: "projects without enough information to add yet"};
    function renderQtabs() {
      var box = $("qtabs"), sbox = $("qsubs"), all = A.cards(), c = {};
      if (!box || !sbox) return;
      Object.keys(TAB_LABEL).forEach(function (k) { c[k] = {n: 0, open: 0}; });
      A.S.visible.forEach(function (i) {
        var p = all[i], done = A.cardDone(p);
        if (A.hideDoneOn() && done && i !== A.S.pin) return;
        [qtabOf(p), subOf(p)].forEach(function (k) { c[k].n++; if (!done) c[k].open++; });
      });
      function tab(attr, k, on) {
        return '<button type="button" role="tab" data-' + attr + '="' + k + '" aria-selected="' + on + '"' + tipAttrs(TAB_TIP[k] + ". " + c[k].open + " of the " + c[k].n + " listed still open") + ">" + TAB_LABEL[k] + ' <span class="n">' + c[k].n + "</span></button>";
      }
      box.innerHTML = QTABS.map(function (k) { return tab("qtab", k, QTAB === k); }).join("");
      sbox.setAttribute("aria-label", QTAB);
      sbox.innerHTML = SUBS[QTAB].map(function (k) { return tab("qsub", k, SUB[QTAB] === k); }).join("");
      $("qhead").hidden = SUB[QTAB] === "check" || SUB[QTAB] === "watch";      // nothing there can be copied for Chrome
    }
    function firstInQueue() { return A.S.visible.filter(function (i) { return inQueue(A.cards()[i]) && !A.queueHides(i); })[0]; }
    function openFirst() {
      var first = firstInQueue();
      if (first != null) A.selectPipe(first);
      else { EMPTY_OPEN = true; A.S.panel = null; A.S.pipe = -1; A.S.line = -1; A.renderQueue(); A.renderCard(); }   // an empty tab shows its note, not the card of the tab before
      $("pipes").scrollTop = 0;
    }
    function onQtabClick(e) {
      var b = e.target.closest("button[data-qtab]"), t = b && b.getAttribute("data-qtab");
      if (!b || (t === QTAB && (A.S.pipe < 0 || !A.queueHides(A.S.pipe)))) return;
      setQtab(t);
      if (firstInQueue() == null) { setSub(SUBS[t][SUB[t] === SUBS[t][0] ? 1 : 0]); if (firstInQueue() == null) setSub(SUBS[t][0]); }     // an empty sub-tab gives way to the other one
      openFirst();
    }
    function onQsubClick(e) {
      var b = e.target.closest("button[data-qsub]"), t = b && b.getAttribute("data-qsub");
      if (!b || (t === SUB[QTAB] && (A.S.pipe < 0 || !A.queueHides(A.S.pipe)))) return;
      setSub(t);
      openFirst();
    }
    // a card that is one new row, or only questions, needs no major and minor tabs
    function flatCard(p) { return !p.terminal_id || !p.lines.length || !!checkLine(p); }
    // the body of a "checked" line: what the research did, what to do, then the units with their bookkeeping as the export shows it
    function checkedBody(l) {
      var p = A.cards()[l._p], due = l.check_units || [], one = due.length === 1, r = l.research, h = '<p class="checked-say">';
      if (l.looked_at) h += "The research batch looked at this terminal and suggests no change." + (r && (r.confirmed || r.unresolved) ? " It confirmed " + plural(r.confirmed, "field") + " and could not settle " + r.unresolved + "." : "");
      else h += "<b>The research batch has no record of looking at this terminal.</b> Check it for news yourself, or send it back for research.";
      if (p.items.length) h += " It left " + plural(p.items.length, "note") + " below.";
      h += " Look over the highlighted " + (one ? "unit" : "units") + ", set Last Updated and \u201cno changes\u201d in the database, then mark the terminal checked here.</p>";
      return h + '<div class="units-wrap"><table class="pair units"><tr><th>unit</th><th>status</th><th>capacity</th><th>last updated</th><th>researcher</th></tr>' + p.units.map(function (u) {
        var on = due.indexOf(u.unit_id) >= 0;
        return '<tr class="' + (on ? "due" : "other") + '"><td>' + [u.UnitName || u.unit_id, u.Status, [u.Capacity, u.CapacityUnits].filter(Boolean).join(" "), String(u.LastUpdated || "").slice(0, 10), u.Researcher].map(function (v) { return esc(v || ""); }).join("</td><td>") + "</td></tr>";
      }).join("") + "</table></div>" + (due.length < p.units.length ? '<p class="muted units-say">The grayed units are not in development and need no check.</p>' : "");
    }

    function info(savedWhere) {
      return "<h3>how this works</h3>" +
        "<p>This page shows the <b>edits a research batch proposes</b> for the LNG terminals tracker. Nothing here is in the GEM database yet, and nothing on this page can write to it. Your job is to say yes or no to each edit.</p>" +
        "<h4>what you see</h4><ul>" +
        "<li><b>Left list:</b> one row per terminal, on two tabs. <b>Suggestions</b> are terminals GEM has. Under it, <b>changes</b> lists the ones with changes to decide or a question to answer, and <b>to check</b> lists the ones in development with no suggested change. Look each of those over, set its Last Updated in the database, and mark it checked. <b>New</b> are terminals GEM does not have: the ones ready to add, and a watch list of projects that are not ready.</li>" +
        "<li><b>Filters:</b> the country and status menus, the decision and the search sit in the bar at the top. The status menu starts with every box ticked. A terminal shows when any of its units has a ticked status, and <b>new</b> covers the terminals GEM does not have. <b>More filters</b> holds kind, column, batch, confidence and decided by. <b>Hide done</b> leaves out what you have finished.</li>" +
        "<li><b>Card:</b> the proposed changes for one terminal, grouped by unit or train. Each shows what GEM has <b>now</b>, the <b>proposed</b> value and the links that back it. A link that would be removed is struck through.</li>" +
        "<li><b>Major and minor:</b> a major change moves a value. A minor change only adds or repairs a link, confirms a value that stands, or is already in GEM.</li>" +
        "<li><b>Color:</b> green means a primary source or two independent ones. Yellow means one source that is not primary. Red means one weak source.</li>" +
        "<li><b>Tags:</b> a tag marks something to look at. No confidence tag means high confidence, and a link with no mark beside it loaded and has the words that were looked for.</li>" +
        "<li><b>already in GEM:</b> the database already shows this change, so it needs no call and is not counted.</li>" +
        "<li><b>GEM changed since:</b> someone edited this cell after the research was staged. Check which value is right before you accept.</li>" +
        "<li><b>Status changes</b> show the unit's status timeline as GEM has it now.</li>" +
        "<li><b>Coordinates</b> show satellite pictures of the point GEM has and the proposed one. If the point was read off a figure in a document, the check pictures are there too.</li>" +
        "<li><b>copy for Chrome:</b> copies this terminal\u2019s accepted changes as a message for the Claude in Chrome side panel, which types them into the GEM form. With nothing accepted yet, it copies every change that is not rejected.</li>" +
        "<li><b>copy batch:</b> does the same for the next few terminals in the left list. Read its list first: copying it accepts every change on it.</li>" +
        "</ul><h4>your three calls on a change</h4><ul>" +
        "<li><b>accept:</b> yes, put it in the workbook.</li><li><b>hold:</b> not sure yet, leave it out for now. If another value is right, hold the change and write the value and its link in the note.</li><li><b>reject:</b> no, do not apply it.</li></ul>" +
        "<h4>questions and notes</h4><ul>" +
        "<li><b>Question:</b> something in GEM the research could not settle. Say confirmed, dismissed or needs research.</li>" +
        "<li><b>FSRU check:</b> the vessel fields here and in the LNG carriers tracker disagree. Say resolved once they match.</li>" +
        "<li><b>Captive power note:</b> a gas plant at the terminal that the gas plant tracker may need to add or fix.</li>" +
        "<li><b>New company:</b> an owner or operator not found in GEM's company list. Say create it, or use an existing one and name it in the note.</li>" +
        "<li><b>Wiki text:</b> background for the terminal's wiki page. Say use it or skip it.</li>" +
        "<li><b>Watch list:</b> a project without enough information to add yet.</li></ul>" +
        "<h4>what happens next</h4><ol>" +
        "<li>Each click is saved at once" + savedWhere + ".</li>" +
        "<li>When you are done, the accepted changes go into the batch workbook. Everything else is listed as left out.</li>" +
        "<li>A person then enters the accepted changes in the GEM database, by hand or with the copy for Chrome message.</li></ol>" +
        "<p><b>Undo:</b> click the pressed button again, or press <kbd>u</kbd>. Nothing is deleted. The log records the undo.</p>";
    }

    return {
      name: "lng_terminals",
      cards_key: "terminals",
      words: {card: "terminal", cards: "terminals", line: "change", lines: "changes"},
      searchPlaceholder: "terminal, unit, country, vessel or ID",
      pidTip: "The GEM terminal ID. Click to copy.",
      references: true,
      line_kinds: TB.line_kinds || ["new_terminal", "new_unit", "status", "timeline", "location", "value", "captive", "sources", "checked"],
      item_kinds: TB.item_kinds || ["concern", "fsru", "captive", "entity", "wiki", "monitor"],
      item_calls: TB.item_calls || {concern: ["confirmed", "dismissed", "needs_research"], fsru: ["resolved", "needs_research"], captive: ["noted", "todo", "dismissed"],
                                    entity: ["create", "use_existing", "needs_research"], wiki: ["use", "skip", "needs_research"], monitor: ["noted", "todo", "dismissed"]},
      other_calls: TB.other_calls || ["noted", "todo", "dismissed"],
      note_required: TB.note_required || ["entity:use_existing"],
      kind_label: {new_terminal: "new terminal", new_unit: "new unit", status: "status", timeline: "timeline entry", location: "location", value: "value", captive: "captive power", sources: "sources only", checked: "to check",
                   concern: "question", fsru: "FSRU check", entity: "new company", wiki: "wiki text", monitor: "watch list"},
      kind_tip: {concern: "Something in GEM the research could not settle.", fsru: "The vessel fields here and in the LNG carriers tracker disagree.", captive: "Gas power on site at the terminal.",
                 entity: "An owner or operator not found in GEM's company list.", wiki: "Background text for the terminal's wiki page.", monitor: "A project without enough information to add yet."},
      call_label: {confirmed: "confirmed", dismissed: "dismissed", needs_research: "needs research", resolved: "resolved", noted: "noted", todo: "to do", create: "create it", use_existing: "use an existing one", use: "use it", skip: "skip it"},
      call_help: {confirmed: "The question stands.", dismissed: "Close it.", needs_research: "Send it back for more research.", resolved: "The two trackers agree now.", noted: "Read, nothing to do.", todo: "Someone should act on it.",
                  create: "The company is new. Create it in GEM first.", use_existing: "GEM already has this company. Name it in the note.", use: "Put the text in the workbook.", skip: "Leave the text out."},
      call_hint: {use_existing: "name the company GEM already has"},
      sev_tip: {check: "No change is suggested. Look the terminal over.", major: "This change moves a value or adds a row.", minor: "Only links change, the value stands, or GEM already has it."},
      tier_tip: {high: "A primary source, or two independent ones.", medium: "One source that is not primary, or an implied value.", low: "One weak source."},
      info: info,

      prepare: function (p) {
        p.units = p.units || [];
        p.lines = p.lines || [];
        p.items = p.items || [];
      },
      queueRow: function (p, i, x) {
        var l = checkLine(p);
        if (l) x.badge = l.decision === "accept" || preChecked(l) ? '<span class="n">checked</span>' : l.decision === "hold" ? '<span class="n todo">held for later</span>' : '<span class="n todo">to check</span>';
        return '<div class="pname">' + esc(p.name) + '</div><div class="pmeta"><span>' + esc(p.terminal_id || p.country || "") +
          '</span><span class="grow"></span>' + x.badge + "</div>" + (x.dots ? '<div class="dots">' + x.dots + "</div>" : "");
      },
      showPid: function (p) { return !!p.terminal_id; },
      pidText: function (p) { return p.terminal_id; },
      // one short line under the name and the id, in the GOGPT order: the two places to look it up, where it is, and anything unusual about the card
      cardContext: function (p) {
        var url = p.terminal_id && dbEditUrl(p);
        return [url && '<a href="' + esc(url) + '" target="_blank" rel="noopener"' + tipAttrs("open this terminal in the GEM project database") + ">project db \u2197</a>",
          /^https?:/.test(p.wiki || "") && '<a href="' + esc(p.wiki) + '" target="_blank" rel="noopener"' + tipAttrs("open this terminal's page on the GEM wiki") + ">wiki \u2197</a>",
          [p.area, p.country].filter(Boolean).map(esc).join(", "),
          p.pid !== "general" && !p.terminal_id && (p.lines.length ? "<b>not in GEM yet: a candidate terminal</b>" : "<b>watch list: nothing here changes a cell</b>"),
          p.terminal_id && (!p.lines.length || checkLine(p)) && "<b>no suggested changes</b>"];
      },
      flatCard: flatCard,
      itemsInView: function (fs, o, p) { return !!(p && flatCard(p)); },      // on these cards the items are the card
      // ---- the left list, one tab at a time; a link to a card on another tab switches to it ----
      renderQueue: function () { renderQtabs(); return false; },
      queueShows: inQueue,
      emptyOpen: function () { return EMPTY_OPEN && firstInQueue() == null; },
      emptyNote: function () {
        var sub = SUB[QTAB];
        if (sub === "check") return "<b>Nothing to check.</b><br>Every terminal in development in view has a suggested change, so each one is on the changes tab.";
        if (sub === "rows") return "<b>No new terminals to add.</b><br>No candidate is in view under the current filters. Projects that are not ready are on the watch list.";
        if (sub === "watch") return "<b>Nothing on the watch list.</b><br>No project is in view under the current filters.";
        return "<b>No changes.</b><br>No terminal in GEM has a change in view under the current filters. New terminals are on the new tab.";
      },
      beforeSelect: function (p) {
        EMPTY_OPEN = false;
        if (!p || inQueue(p)) return false;
        setQtab(qtabOf(p));
        setSub(subOf(p));
        return true;
      },
      bulkFiltered: false,      // no "every line in view" buttons under more filters either
      hideItemsSwitch: false,
      hideDoneInFilters: true,
      cardNote: function (p) {
        return p.terminal_id && !p.in_export && A.D.export_date ? "This terminal is not in the GEM export of " + esc(A.D.export_date) + ". It may have been deleted or merged." : "";
      },
      groupLines: function (p, keep) {
        var by = {}, order = [];
        keep.forEach(function (l) {
          var g = l.unit_text || (p.units.length > 1 && (l.units || []).length ? plural(l.units.length, unitWord(p)) : "");
          if (!by[g]) { by[g] = []; order.push(g); }
          by[g].push(l);
        });
        if (order.length < 2 && !order[0]) return null;
        return order.map(function (g) { return {label: g || "terminal", lines: by[g]}; });
      },

      lineTitle: function (l) {
        if (l.kind === "checked") return "No suggested changes";
        if (l.kind === "new_terminal") return "New terminal: " + l.proposed;
        if (l.kind === "new_unit") return "New unit" + (l.unit_text ? ": " + l.unit_text : "");
        if (l.kind === "location" && (l.columns || []).length > 1) return "Coordinates";
        if (l.kind === "timeline") return "Add to the status timeline";
        return l.delete ? "Clear " + l.column : (l.columns || []).length > 1 ? l.columns.join(", ") : l.column;
      },
      lineWhere: function () { return ""; },   // the heading above the line's group names its units
      lineChips: function (l, base) {
        if (l.kind === "checked") return l.looked_at ? [] : [chip("not looked at", "warn", "The research batch has no record of looking at this terminal.")];
        var out = base.slice();
        if (l.in_gem) out.unshift(chip("already in GEM", "ingem", "The export of the database already shows this change. It needs no call."));
        else if (l.value_in_gem) out.push(chip("value in GEM, links are not", "", "The value is already in the database. The links proposed here are not all there."));
        if (l.gem_changed) out.push(chip("GEM changed since", "warn", "Someone edited this cell after the change was staged."));
        if (l.rechecked && !l.in_gem) out.push(chip("checked, value stands", "", "The research confirmed the value GEM has. Only links may change."));
        if ((l.missing_units || []).length) out.push(chip(plural(l.missing_units.length, "unit") + " not in GEM now", "warn", l.missing_units.join(", ")));
        if ((l.not_in_export || []).length) out.push(chip("not in GEM now: " + (l.not_in_export.length > 2 ? l.not_in_export.length + " fields" : l.not_in_export.join(", ")), "warn", "The database export no longer has: " + l.not_in_export.join(", ") + ". The workbook leaves such a field out."));
        return out;
      },
      counted: function (o) { return !o.in_gem && !preChecked(o); },
      dimmed: function (l) { return !!l.in_gem || l.decision === "reject" || l.decision === "hold"; },
      lineBody: function (l) {
        if (l.kind === "checked") return checkedBody(l);
        if (isRow(l)) return newRowBody(l);
        return A.pairTable(A.valueRows(l) + A.refRow(l)) + changedNote(l) + warnings(l) + (l.kind === "captive" ? captiveBlock(l) : "") + locationBlock(l) + timelineBlock(l);
      },
      decidedText: function (l) { return l.kind !== "checked" ? null : l.decision === "accept" || preChecked(l) ? "\u2713 checked" : l.decision === "hold" ? "held for later" : ""; },
      decisionText: function (l) {
        if (preChecked(l)) return "already checked in the database: every unit in development shows a Last Updated of " + l.checked_in_db + " or later";
        return l.kind !== "checked" || !l.decision ? null : (l.decision === "accept" ? "checked by " : "held for later by ") + (l.decided_by || "?");
      },
      lineActions: function (l) {
        if (l.kind === "checked") return {buttons: [["accept", "checked", "I looked this terminal over and set its Last Updated in the database"], ["hold", "hold for later", "come back to this terminal later"]]};
        return isRow(l) ? {buttons: [["accept", "accept", "Put this row in the workbook."], ["hold", "hold", "Not sure yet. Leave it out for now."], ["reject", "reject", "Do not add it."]]} : null;
      },

      itemChips: function (it) {
        return (it.level ? chip(it.level + " priority", it.level === "high" ? "warn" : "") : "") + (it.check ? chip(it.check.replace(/[\[\]]/g, "").replace(/_/g, " ").toLowerCase(), "") : "");
      },

      // no bulk accept, as on the GOGPT page: every change is decided one at a time, and the card head keeps only the copy button
      bulkButtons: chromeButton,
      keys: {
        c: function () { var b = $("card").querySelector("button[data-chrome]"); if (b) b.click(); else A.toast("no copy for Chrome button on this card"); },
        d: function () { lastD = Date.now(); },
        b: dbKey
      },
      help: function (rows) {
        return rows.concat([["c", "copy for Chrome: the same as the button on the open card"], ["d b", "open the terminal's page in the project database (d, then b)"]]);
      },
      onCardClick: onChrome,
      expose: {chromeText: chromeText, chromeRun: chromeRun, chromeRunText: chromeRunText},
      onBoot: function () {
        $("run-btn").addEventListener("click", showRun);
        $("qtabs").addEventListener("click", onQtabClick);
        $("qsubs").addEventListener("click", onQsubClick);
        $("dialog").addEventListener("click", onRunDialog);
        $("dialog").addEventListener("change", onRunPractice);
      },

      vmark: linkMark,
      sourceTags: true,
      titledByField: true,
      lineUnits: function (l) { return l.units || []; },
      QK: {decision: "d", kind: "k", country: "c", tier: "t", dir: "dir", column: "col", q: "q", by: "by", status: "sts"},
      defaults: function () { return {country: [], status: []}; },
      match: function (o, p, fs, skip) {
        return (skip === "country" || !(fs.country || []).length || fs.country.indexOf(p.country) >= 0) && (skip === "status" || statusOn(p, fs.status || []));
      },
      renderChips: function () { renderScope(); renderCountries(); renderStatus(); },
      initFilters: function () { $("f-country").onclick = onCountryClick; $("f-country").onchange = onCountryChange;
        $("f-status").onclick = onStatusClick; $("f-status").onchange = onStatusChange;
        var more = $("more-filters"), kindL = $("f-kind").closest("label");      // kind sits with the less-used filters, first in the box
        if (more && kindL) more.insertBefore(kindL, more.firstChild);
      },
      activeChips: function (add, when) {
        if (when !== "before") return;
        if ((A.FS.status || []).length) add("status", chipStatus(A.FS.status), false);
        if (A.FS.kind) add("kind", "kind: " + (A.KIND_LABEL[A.FS.kind] || A.FS.kind), true);
      },
      // a saved filter can name a country or a status that is not on this page any more
      syncControls: function () {
        var have = statusesHere();
        A.FS.country = countryPick().filter(function (c) { return c === NO_COUNTRY || countries().indexOf(c) >= 0; });
        A.FS.status = [].concat(A.FS.status || []).filter(function (s) { return s === NO_COUNTRY || have.indexOf(s) >= 0; });
      },
      onInit: function () { A.FS = A.defaults(); },      // the filters were made before this file registered the country list
      slots: {
        filters: '<span id="f-country" data-before="f-decision" class="countries" role="group" aria-label="country" hidden></span><span id="f-status" data-before="f-decision" class="countries" role="group" aria-label="status" hidden></span>',
        "queue-pane": '<div id="qtabs" class="tabs qtabs" role="tablist" aria-label="queue"></div><div id="qsubs" class="tabs qtabs qsubs" role="tablist" aria-label="suggestions"></div>' +
          '<div id="qhead" class="qhead"><button type="button" id="run-btn" class="runbtn" aria-label="copy batch for Chrome" data-tip="copy the changes of the next 5, 10, 20 or all terminals on this tab as one message for Claude in Chrome; shows the list first">copy batch &rarr;</button></div>'
      }
    };
  });
})();
