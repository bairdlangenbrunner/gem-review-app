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
          (list(c.refs).map(function (u) { return '<div>' + A.shortLink(u) + " " + linkMark(u, l) + "</div>"; }).join("") || '<span class="sub">none</span>') + "</td></tr>";
      }).join("") + "</table>" + locationBlock(l);
    }

    // the link checks of the batch (url_verifier.py's log): which words were looked for on the page, and whether they were there
    function linkMark(u, l) {
      var c = (l.link_checks || {})[u];
      if (!c) return chip("no check on file", "", "The batch has no saved check for this link. Open it and look for the value.");
      var words = list(c.words).join(", ");
      return c.ok ? chip("\u2713", "ok", "Checked " + c.when + ". The page loads" + (words ? " and contains: " + words : "") + ".")
        : chip("\u2717 check failed", "bad", "Checked " + c.when + ". " + c.why + (words ? "\nLooked for: " + words : ""));
    }

    function changedNote(l) {
      var c = l.gem_changed || {}, ks = Object.keys(c);
      return ks.length ? '<div class="warnline">GEM changed after this was staged. It was ' + ks.map(function (k) { return esc(k) + " <b>" + esc(c[k] || "blank") + "</b>"; }).join(", ") + " then.</div>" : "";
    }
    function warnings(l) {
      return list(l.warnings).map(function (w) { return '<div class="warnline">' + esc(w) + "</div>"; }).join("") +
        (l.scope_note ? '<div class="warnline">' + esc(l.scope_note) + "</div>" : "");
    }

    function queueMeta(p) {
      if (p.watch && !p.lines.length) return "watch list";
      if (p.new) return "discovery candidate";
      if (!p.terminal_id) return "notes only";
      var bits = [p.facility_type], n = p.units.length;
      if (/^(true|yes|1)$/i.test(p.floating || "") || p.vessel) bits.push("floating");
      if (n > 1) bits.push(plural(n, unitWord(p)));
      bits.push(p.lines.length ? plural(p.lines.length, "change") : "notes only");
      return bits.filter(Boolean).join(" · ").toLowerCase();
    }

    function info(savedWhere) {
      return "<h3>how this works</h3>" +
        "<p>This page shows the <b>edits a research batch proposes</b> for the LNG terminals tracker. Nothing here is in the GEM database yet, and nothing on this page can write to it. Your job is to say yes or no to each edit.</p>" +
        "<h4>what you see</h4><ul>" +
        "<li><b>Left list:</b> one row per terminal. Terminals GEM does not have yet, watch list projects and general notes come last or are named as such.</li>" +
        "<li><b>Card:</b> the proposed changes for one terminal, grouped by unit or train. Each shows what GEM has <b>now</b>, the <b>proposed</b> value and the links that back it. A link that would be removed is struck through.</li>" +
        "<li><b>Major and minor:</b> a major change moves a value. A minor change only adds or repairs a link, confirms a value that stands, or is already in GEM.</li>" +
        "<li><b>Color:</b> green means a primary source or two independent ones. Yellow means one source that is not primary. Red means one weak source.</li>" +
        "<li><b>already in GEM:</b> the database already shows this change, so it needs no call and is not counted.</li>" +
        "<li><b>GEM changed since:</b> someone edited this cell after the research was staged. Check which value is right before you accept.</li>" +
        "<li><b>Status changes</b> show the unit's status timeline as GEM has it now.</li>" +
        "<li><b>Coordinates</b> show satellite pictures of the point GEM has and the proposed one. If the point was read off a figure in a document, the check pictures are there too.</li>" +
        "</ul><h4>your four calls on a change</h4><ul>" +
        "<li><b>accept:</b> yes, put it in the workbook.</li><li><b>hold:</b> not sure yet, leave it out for now.</li><li><b>reject:</b> no, do not apply it.</li>" +
        "<li><b>suggest:</b> something else is right. Type the value or a note, and the link if you have one. It is left out of the workbook until it has been looked at again.</li></ul>" +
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
        "<li>A person then enters the accepted changes in the GEM database by hand.</li></ol>" +
        "<p><b>Undo:</b> click the pressed button again, or press <kbd>u</kbd>. Nothing is deleted. The log records the undo.</p>";
    }

    return {
      name: "lng_terminals",
      cards_key: "terminals",
      words: {card: "terminal", cards: "terminals", line: "change", lines: "changes"},
      searchPlaceholder: "terminal, unit, country, vessel or ID",
      pidTip: "The GEM terminal ID. Click to copy.",
      references: true,
      line_kinds: TB.line_kinds || ["new_terminal", "new_unit", "status", "timeline", "location", "value", "captive", "sources"],
      item_kinds: TB.item_kinds || ["concern", "fsru", "captive", "entity", "wiki", "monitor"],
      item_calls: TB.item_calls || {concern: ["confirmed", "dismissed", "needs_research"], fsru: ["resolved", "needs_research"], captive: ["noted", "todo", "dismissed"],
                                    entity: ["create", "use_existing", "needs_research"], wiki: ["use", "skip", "needs_research"], monitor: ["noted", "todo", "dismissed"]},
      other_calls: TB.other_calls || ["noted", "todo", "dismissed"],
      note_required: TB.note_required || ["entity:use_existing"],
      kind_label: {new_terminal: "new terminal", new_unit: "new unit", status: "status", timeline: "timeline entry", location: "location", value: "value", captive: "captive power", sources: "sources only",
                   concern: "question", fsru: "FSRU check", entity: "new company", wiki: "wiki text", monitor: "watch list"},
      kind_tip: {concern: "Something in GEM the research could not settle.", fsru: "The vessel fields here and in the LNG carriers tracker disagree.", captive: "Gas power on site at the terminal.",
                 entity: "An owner or operator not found in GEM's company list.", wiki: "Background text for the terminal's wiki page.", monitor: "A project without enough information to add yet."},
      call_label: {confirmed: "confirmed", dismissed: "dismissed", needs_research: "needs research", resolved: "resolved", noted: "noted", todo: "to do", create: "create it", use_existing: "use an existing one", use: "use it", skip: "skip it"},
      call_help: {confirmed: "The question stands.", dismissed: "Close it.", needs_research: "Send it back for more research.", resolved: "The two trackers agree now.", noted: "Read, nothing to do.", todo: "Someone should act on it.",
                  create: "The company is new. Create it in GEM first.", use_existing: "GEM already has this company. Name it in the note.", use: "Put the text in the workbook.", skip: "Leave the text out."},
      call_hint: {use_existing: "name the company GEM already has"},
      sev_tip: {major: "This change moves a value or adds a row.", minor: "Only links change, the value stands, or GEM already has it."},
      tier_tip: {high: "A primary source, or two independent ones.", medium: "One source that is not primary, or an implied value.", low: "One weak source."},
      info: info,

      prepare: function (p) {
        p.units = p.units || [];
        p.lines = p.lines || [];
        p.items = p.items || [];
      },
      queueRow: function (p, i, x) {
        return '<div class="pname">' + esc(p.name) + '</div><div class="pmeta"><span>' + esc((multiCountry() && p.country ? p.country + " · " : "") + queueMeta(p)) +
          '</span><span class="grow"></span>' + x.badge + "</div>" + (x.dots ? '<div class="dots">' + x.dots + "</div>" : "");
      },
      showPid: function (p) { return !!p.terminal_id; },
      pidText: function (p) { return p.terminal_id; },
      cardContext: function (p) {
        var about = [[p.area, p.country].filter(Boolean).join(", "), (p.facility_type || "").toLowerCase(), p.units.length ? plural(p.units.length, unitWord(p)) : "", p.owner ? "owner: " + p.owner : "", p.vessel ? "vessel: " + p.vessel : ""]
          .filter(Boolean).map(esc).join(" &middot; ") + (/^https?:/.test(p.wiki || "") ? ' &middot; <a href="' + esc(p.wiki) + '" target="_blank" rel="noopener">wiki page</a>' : "");
        var out = [about, A.tierSummary(p)];
        if (p.batch) out.push(esc(p.batch + (p.tier_word ? " · " + p.tier_word + " tier" : "")));
        return out.filter(Boolean);
      },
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
        if (l.kind === "new_terminal") return "New terminal: " + l.proposed;
        if (l.kind === "new_unit") return "New unit" + (l.unit_text ? ": " + l.unit_text : "");
        if (l.kind === "location" && (l.columns || []).length > 1) return "Coordinates";
        if (l.kind === "timeline") return "Add to the status timeline";
        return l.delete ? "Clear " + l.column : (l.columns || []).length > 1 ? l.columns.join(", ") : l.column;
      },
      lineWhere: function (l) { return l.unit_text || ""; },
      lineChips: function (l, base) {
        var out = base.slice();
        if (l.in_gem) out.unshift(chip("already in GEM", "ingem", "The export of the database already shows this change. It needs no call."));
        else if (l.value_in_gem) out.push(chip("value in GEM, links are not", "", "The value is already in the database. The links proposed here are not all there."));
        if (l.gem_changed) out.push(chip("GEM changed since", "warn", "Someone edited this cell after the change was staged."));
        if (l.rechecked && !l.in_gem) out.push(chip("checked, value stands", "", "The research confirmed the value GEM has. Only links may change."));
        if ((l.missing_units || []).length) out.push(chip(plural(l.missing_units.length, "unit") + " not in GEM now", "warn", l.missing_units.join(", ")));
        if ((l.not_in_export || []).length) out.push(chip("not in GEM now: " + (l.not_in_export.length > 2 ? l.not_in_export.length + " fields" : l.not_in_export.join(", ")), "warn", "The database export no longer has: " + l.not_in_export.join(", ") + ". The workbook leaves such a field out."));
        return out;
      },
      counted: function (o) { return !o.in_gem; },
      dimmed: function (l) { return !!l.in_gem || l.decision === "reject" || l.decision === "hold"; },
      lineBody: function (l) {
        if (isRow(l)) return newRowBody(l);
        return A.pairTable(A.valueRows(l) + A.refRow(l)) + changedNote(l) + warnings(l) + (l.kind === "captive" ? captiveBlock(l) : "") + locationBlock(l) + timelineBlock(l);
      },
      lineActions: function (l) { return isRow(l) ? {buttons: [["accept", "accept", "Put this row in the workbook."], ["hold", "hold", "Not sure yet. Leave it out for now."], ["reject", "reject", "Do not add it."]], suggest: true} : null; },

      itemChips: function (it) {
        return (it.level ? chip(it.level + " priority", it.level === "high" ? "warn" : "") : "") + (it.check ? chip(it.check.replace(/[\[\]]/g, "").replace(/_/g, " ").toLowerCase(), "") : "");
      },

      vmark: linkMark,
      selectFilters: ["country"],
      QK: {decision: "d", kind: "k", country: "c", tier: "t", dir: "dir", column: "col", q: "q", by: "by"},
      activeChips: function (add, at) { if (at === "before" && A.FS.country) add("country", "country: " + A.FS.country); },
      defaults: function () { return {country: ""}; },
      match: function (o, p, fs, skip) { return skip === "country" || !fs.country || p.country === fs.country; },
      slots: {filters: '<label data-before="f-decision" id="f-country-label">country <select id="f-country"></select></label>'},
      fillFilters: function () {
        var el = $("f-country"), cs = A.D.countries || [];
        if (!el) return;
        el.innerHTML = '<option value="">any</option>' + cs.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + "</option>"; }).join("");
        el.value = A.FS.country || "";
        el.parentNode.hidden = cs.length < 2;
      }
    };

    function multiCountry() { return ((A.D && A.D.countries) || []).length > 1; }
  });
})();
