/* Maps for the review page (docs/plan.md, "Geo"). Sets window.ReviewGeo: the basemaps, tile math, the page-wide basemap choice, a lazy Leaflet loader and route maps drawn into slots the tracker's line bodies return as HTML strings.
   Cards render as strings, so a map is a slot (mapSlot) plus a registry entry under the slot's id; an observer draws it the first time it scrolls into view, and a re-render of the same id keeps the last view. Leaflet comes from cdnjs on first use; its stylesheet is inlined in the page (leaflet.css), since the artifact page loads stylesheets only from Google Fonts. */
(function () {
  "use strict";
  var LEAFLET_JS = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js";
  var LEAFLET_SRI = "sha512-BwHfrr4c9kmRkLw6iXFdzcdWV/PGkVgiIyIWLLlTSXzWQzxuSg4DiQUCpauz/EWjgk5TYQqX/kvn9pG1NpYfqg==";
  var LOAD_MS = 15000;
  var PREF_KEY = "review-basemap";
  // all from Esri, keyless; OpenStreetMap's own tiles are not used (their usage policy excludes this kind of app) and CARTO's now want an API key (2026-10-21).
  // overlays are label layers drawn over the base: hybrid puts boundaries, places and roads on the imagery, gray puts its own labels on a muted base so the route stands out
  var ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/";
  function esri(s) { return ESRI + s + "/MapServer/tile/{z}/{y}/{x}"; }
  var ESRI_ROADS = "Esri, HERE, Garmin, USGS, Intermap, NGA, EPA, USDA, NPS, OpenStreetMap contributors";
  var BASEMAPS = {
    map: {label: "map", url: esri("World_Street_Map"), subdomains: "", maxZoom: 19, attribution: "Map: " + ESRI_ROADS},
    satellite: {label: "satellite", url: esri("World_Imagery"), subdomains: "", maxZoom: 19,
                attribution: "Imagery: Esri, Maxar, Earthstar Geographics, and the GIS User Community"},
    hybrid: {label: "hybrid", url: esri("World_Imagery"), subdomains: "", maxZoom: 19,
             overlays: [esri("Reference/World_Boundaries_and_Places"), esri("Reference/World_Transportation")],
             attribution: "Imagery: Esri, Maxar, Earthstar Geographics, and the GIS User Community. Labels: " + ESRI_ROADS},
    gray: {label: "gray", url: esri("Canvas/World_Light_Gray_Base"), subdomains: "", maxZoom: 19, maxNativeZoom: 16,
           overlays: [esri("Canvas/World_Light_Gray_Reference")], attribution: "Map: " + ESRI_ROADS}
  };
  // the artifact page may load images only from itself, so live tiles never reach it: there each route shows the gray
  // picture the build made for it (geo.basemap, review_core/basemap.py) and the page offers no basemap choice
  function isStatic() { return !!window.REVIEW_STATIC; }
  // the artifact page's background when a route has no picture: country shapes, state or province outlines, large lakes
  // and place names from Natural Earth, drawn as vectors inside the page (land.js, made by review_core/make_land.py).
  // Two looks, after Mapbox's light and dark styles; the page's theme picks one and a theme change redraws it.
  var LAND = null;
  var LAND_STYLES = {
    light: {water: "#cad2d3", land: "#f6f6f4", border: "#a9adb0", state: "#d0d3d4", halo: "#ffffff",
            country: "#5b6165", stateName: "#8b9195", city: "#4a4f53"},
    dark: {water: "#191a1a", land: "#2c2c2b", border: "#6a6a68", state: "#444443", halo: "#1b1b1b",
           country: "#b4b4b1", stateName: "#7d7d7a", city: "#c9c9c5"}
  };
  function isDark() {
    var t = "";
    try { t = document.documentElement.getAttribute("data-theme") || ""; } catch (e) { t = ""; }
    if (t) return /dark$/.test(t);
    try { return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches); } catch (e2) { return false; }
  }
  function landStyle() { return LAND_STYLES[isDark() ? "dark" : "light"]; }
  // {layers, apply(), labels()} or null. `layers` go on the map land first; apply() recolors for the theme; labels() places the names for the view.
  function landBase(L, map, el) {
    var d = window.REVIEW_LAND;
    if (!d || !Array.isArray(d.countries) || !d.countries.length) return null;
    function feat(type, coords) { return Array.isArray(coords) && coords.length ? {type: "Feature", properties: {}, geometry: {type: type, coordinates: coords}} : null; }
    if (!LAND) LAND = {countries: feat("MultiPolygon", d.countries), states: feat("MultiLineString", d.states), lakes: feat("MultiPolygon", d.lakes)};
    var o = {interactive: false, attribution: "Background: Natural Earth"}, namePane = null;
    if (typeof map.createPane === "function" && typeof L.canvas === "function") {
      var pane = map.createPane("land");
      pane.style.zIndex = 250;                // over the tile pane, under the routes
      pane.style.pointerEvents = "none";
      o.pane = "land";
      o.renderer = L.canvas({pane: "land", padding: 0.5});
      namePane = map.createPane("landNames");
      namePane.style.zIndex = 450;            // over the routes, as a street map has them; each name has a halo in the land color
      namePane.style.pointerEvents = "none";
    }
    function mk(fc) { var x = {style: {}}; for (var k in o) x[k] = o[k]; return L.geoJSON(fc, x); }
    var land = mk(LAND.countries), states = LAND.states ? mk(LAND.states) : null, lakes = LAND.lakes ? mk(LAND.lakes) : null;
    function apply() {
      var c = landStyle();
      if (el && el.style) el.style.background = c.water;
      if (land.setStyle) land.setStyle({stroke: true, color: c.border, weight: 1, fill: true, fillColor: c.land, fillOpacity: 1});
      if (states && states.setStyle) states.setStyle({color: c.state, weight: 1, fill: false});
      if (lakes && lakes.setStyle) lakes.setStyle({stroke: true, color: c.state, weight: 1, fill: true, fillColor: c.water, fillOpacity: 1});
      labels();
    }
    // names for the view: Natural Earth's own zoom for each, the more important first, none over another
    function labels() {
      if (!namePane || !Array.isArray(d.labels) || typeof map.latLngToLayerPoint !== "function") return;
      var c = landStyle(), z = map.getZoom(), bounds = map.getBounds(), taken = [], html = "", n = 0;
      if (typeof z !== "number" || !bounds) return;
      for (var i = 0; i < d.labels.length && n < 40; i++) {
        var l = d.labels[i], kind = l[4];
        if (l[3] > z + 0.5) break;                                  // sorted by zoom
        if (kind === 0 && z > 6.5) continue;                          // a country's name is noise once the view is inside it
        if (kind === 1 && z > 9.5) continue;
        if (!bounds.contains([l[1], l[0]])) continue;
        var pt = map.latLngToLayerPoint([l[1], l[0]]), size = kind === 2 ? 12 : 11;
        var w = l[2].length * size * (kind === 2 ? 0.58 : 0.78) + 8, h = size + 8, box = [pt.x - w / 2, pt.y - h / 2, pt.x + w / 2, pt.y + h / 2], hit = false;
        for (var j = 0; j < taken.length; j++) {
          var t = taken[j];
          if (box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1]) { hit = true; break; }
        }
        if (hit) continue;
        taken.push(box); n++;
        html += '<div class="rmap-name rmap-name-' + kind + '" style="left:' + Math.round(pt.x) + "px;top:" + Math.round(pt.y) + "px;color:" +
          (kind === 0 ? c.country : kind === 1 ? c.stateName : c.city) + ";text-shadow:0 0 2px " + c.halo + ",0 0 2px " + c.halo + ",0 0 3px " + c.halo + '">' + esc(l[2]) + "</div>";
      }
      namePane.innerHTML = html;
    }
    return {layers: [land].concat(states ? [states] : [], lakes ? [lakes] : []), apply: apply, labels: labels};
  }
  // a theme change recolors every drawn land background and its route
  function retheme() {
    Object.keys(REG).forEach(function (k) {
      var r = REG[k];
      if (!r || !r.map || !r.land) return;
      try { r.land.apply(); if (r.recolor) r.recolor(); } catch (e) { /* its container is gone */ }
    });
  }
  function watchTheme() {
    if (watchTheme.on || !isStatic()) return;
    watchTheme.on = true;
    try {
      if (typeof MutationObserver === "function" && document.documentElement) new MutationObserver(retheme).observe(document.documentElement, {attributes: true, attributeFilter: ["data-theme"]});
      var mq = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)");
      if (mq && mq.addEventListener) mq.addEventListener("change", retheme);
    } catch (e) { /* no theme watching here */ }
  }
  var REG = {};          // id -> {geo, opts, map, base, el, view}
  var PAIRS = {};        // id -> the id its view follows (syncMaps)
  var LOADING = null, IO = null, MO = null;

  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  // Web Mercator tile coordinates of a point, the same math as scripts/geo.py tile_xy
  function tileXY(lat, lon, z) {
    var n = Math.pow(2, z), r = Math.max(-85.05112878, Math.min(85.05112878, lat)) * Math.PI / 180;
    return {x: (lon + 180) / 360 * n, y: (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n};
  }

  // ---- the page-wide basemap ----
  function basemap() {
    var v = null;
    try { v = window.localStorage.getItem(PREF_KEY); } catch (e) { v = null; }
    return BASEMAPS[v] ? v : "map";
  }
  function tileLayer(name) {
    var b = BASEMAPS[name], o = {maxZoom: b.maxZoom, attribution: b.attribution};
    if (b.subdomains) o.subdomains = b.subdomains;
    if (b.maxNativeZoom) o.maxNativeZoom = b.maxNativeZoom;
    var base = window.L.tileLayer(b.url, o);
    if (!b.overlays) return base;
    var lo = {maxZoom: b.maxZoom};
    if (b.maxNativeZoom) lo.maxNativeZoom = b.maxNativeZoom;
    return window.L.layerGroup([base].concat(b.overlays.map(function (u) { return window.L.tileLayer(u, lo); })));
  }
  function setBasemap(name) {
    if (!BASEMAPS[name]) return;
    try { window.localStorage.setItem(PREF_KEY, name); } catch (e) { /* the choice lasts for this page only */ }
    Object.keys(REG).forEach(function (id) {
      var r = REG[id];
      if (!r.map || !r.base || r.baseName === name) return;
      r.map.removeLayer(r.base);
      r.base = tileLayer(name).addTo(r.map);
      r.baseName = name;
    });
    var bs = document.querySelectorAll("[data-basemap]");
    for (var i = 0; i < bs.length; i++) bs[i].setAttribute("aria-pressed", bs[i].getAttribute("data-basemap") === name ? "true" : "false");
  }

  // ---- Leaflet, once per page ----
  function loadLeaflet() {
    if (window.L && window.L.map) return Promise.resolve(window.L);
    if (LOADING) return LOADING;
    LOADING = new Promise(function (ok, fail) {
      var s = document.createElement("script"), done = false;
      function end(err) {
        if (done) return;
        done = true;
        if (err || !(window.L && window.L.map)) { LOADING = null; fail(err || new Error("leaflet did not load")); }
        else ok(window.L);
      }
      s.src = LEAFLET_JS;
      s.integrity = LEAFLET_SRI;
      s.crossOrigin = "anonymous";
      s.referrerPolicy = "no-referrer";
      s.onload = function () { end(null); };
      s.onerror = function () { end(new Error("leaflet did not load")); };
      setTimeout(function () { end(new Error("leaflet took too long to load")); }, LOAD_MS);
      document.head.appendChild(s);
    });
    return LOADING;
  }

  // ---- geometry ----
  function lines(fc) {
    var out = [];
    ((fc && fc.features) || []).forEach(function (f) {
      var g = f && f.geometry;
      if (!g) return;
      if (g.type === "LineString") out.push(g.coordinates);
      else if (g.type === "MultiLineString") g.coordinates.forEach(function (c) { out.push(c); });
    });
    return out;
  }
  function ends(geo) {
    var ls = lines(geo && geo.candidate);
    if (!ls.length) return null;
    var last = ls[ls.length - 1];
    return {start: ls[0][0], end: last[last.length - 1]};
  }
  function accent() {
    var v = "";
    try { v = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim(); } catch (e) { v = ""; }
    return v || "#2458c6";
  }

  // ---- slots ----
  function mapSlot(id, geo, opts) {
    var r = REG[id];
    if (!r || r.geo !== geo) REG[id] = r = {geo: geo, opts: opts || {}, view: r && r.geo === geo ? r.view : null};
    else r.opts = opts || {};
    var cur = basemap();
    var btns = (isStatic() ? [] : Object.keys(BASEMAPS)).map(function (k) {
      return '<button type="button" class="ghost" data-basemap="' + k + '" aria-pressed="' + (k === cur ? "true" : "false") + '">' + esc(BASEMAPS[k].label) + "</button>";
    }).join("");
    var lab = r.opts.label ? '<span class="rmap-label">' + esc(r.opts.label) + "</span>" : "";
    watch();
    return '<div class="rmap-wrap"><div class="rmap-bar">' + lab + '<span class="rmap-base">' + btns + "</span></div>" +
      '<div class="rmap" data-rmap="' + esc(id) + '"><div class="rmap-msg">map loads when it scrolls into view</div></div></div>';
  }
  function watch() {
    if (!IO && typeof IntersectionObserver === "function") {
      IO = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { IO.unobserve(e.target); draw(e.target); } });
      }, {rootMargin: "200px"});
    }
    if (!MO && typeof MutationObserver === "function" && document.body) {
      MO = new MutationObserver(scan);
      MO.observe(document.body, {childList: true, subtree: true});
    }
    setTimeout(scan, 0);
  }
  function scan() {
    var els = document.querySelectorAll(".rmap[data-rmap]:not([data-drawn])");
    for (var i = 0; i < els.length; i++) {
      els[i].setAttribute("data-drawn", "pending");
      if (IO) IO.observe(els[i]); else draw(els[i]);
    }
  }
  function draw(el) {
    var id = el.getAttribute("data-rmap"), r = REG[id];
    if (!r) { el.innerHTML = '<div class="rmap-msg">no geometry for this map</div>'; return; }
    loadLeaflet().then(function (L) {
      if (!el.isConnected) return;
      if (r.map) { try { r.map.remove(); } catch (e) { /* its container is gone */ } r.map = null; }
      el.innerHTML = "";
      el.setAttribute("data-drawn", "yes");
      var g = r.geo || {}, pic = isStatic() ? g.basemap : null, mo = {keyboard: false, scrollWheelZoom: false, worldCopyJump: true, attributionControl: true};
      if (pic && typeof pic.zoom === "number") mo.maxZoom = pic.zoom + 3;     // past that the picture is only blur
      var map = L.map(el, mo);
      map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
      r.map = map; r.el = el;
      if (!isStatic()) { r.baseName = basemap(); r.base = tileLayer(r.baseName).addTo(map); }
      else if (pic && pic.url && Array.isArray(pic.bounds)) {
        r.baseName = "gray";
        r.base = L.imageOverlay(pic.url, pic.bounds, {pane: "tilePane", interactive: false, attribution: BASEMAPS.gray.attribution}).addTo(map);
      } else { r.baseName = null; r.base = null; }
      // the view is set before any vector layer goes on: Leaflet clips a path against the view and fails without one
      var show = r.opts.show || "both", col = accent(), drawn = [], layers = [];
      r.land = isStatic() && !r.base ? landBase(L, map, el) : null;
      if (r.land) {
        layers = r.land.layers.slice();
        r.baseName = "land";
        if (map.options && !map.options.maxZoom) map.options.maxZoom = 15;
        watchTheme();
      }
      function route(fc, style, halo) {
        if (!fc || !lines(fc).length) return;
        if (halo) layers.push(L.geoJSON(fc, {style: {color: "#ffffff", weight: style.weight + 4, opacity: 0.75}, interactive: false}));
        var gl = L.geoJSON(fc, {style: style, interactive: false});
        layers.push(gl); drawn.push(gl);
      }
      if (show !== "candidate") route(g.current, {color: "#7a7a74", weight: 3, opacity: 0.95, dashArray: show === "both" ? "6 5" : null}, true);
      var nBefore = drawn.length;
      if (show !== "current") route(g.candidate, {color: col, weight: 3, opacity: 1}, true);
      var cand = drawn.length > nBefore ? drawn[drawn.length - 1] : null, dots = [];
      var e = show === "current" ? null : ends(g);
      if (e) {
        [[e.start, g.start_name, "start"], [e.end, g.end_name, "end"]].forEach(function (p) {
          var dot = L.circleMarker([p[0][1], p[0][0]], {radius: 5, color: "#ffffff", weight: 2, fillColor: col, fillOpacity: 1})
            .bindTooltip(esc(p[1] ? p[2] + ": " + p[1] : p[2]), {direction: "top"});
          dots.push(dot); layers.push(dot);
        });
      }
      if (r.view) map.setView(r.view.center, r.view.zoom, {animate: false});
      else fit(map, g, drawn);
      layers.forEach(function (x) { x.addTo(map); });
      if (r.land) {
        r.recolor = function () {
          var c = accent();
          if (cand && cand.setStyle) cand.setStyle({color: c});
          dots.forEach(function (x) { if (x.setStyle) x.setStyle({fillColor: c}); });
        };
        r.land.apply();
        if (typeof map.on === "function") map.on("zoomend moveend viewreset", r.land.labels);
      }
      map.on("click", function () { map.scrollWheelZoom.enable(); });
      map.on("mouseout", function () { map.scrollWheelZoom.disable(); });
      map.on("moveend", function () {
        r.view = {center: map.getCenter(), zoom: map.getZoom()};
        follow(id);
      });
    }).catch(function (err) {
      if (window.console) console.warn("route map " + id + ": " + ((err && err.message) || err));
      el.setAttribute("data-drawn", "failed");
      el.innerHTML = '<div class="rmap-msg">map did not load</div>';
    });
  }
  function fit(map, g, drawn) {
    var b = g.bbox;
    if (Array.isArray(b) && b.length === 4 && b.every(function (x) { return typeof x === "number"; })) {
      if (b[0] === b[2] && b[1] === b[3]) map.setView([b[1], b[0]], 12);
      else map.fitBounds([[b[1], b[0]], [b[3], b[2]]], {padding: [18, 18]});
      return;
    }
    if (drawn.length) { map.fitBounds(drawn[0].getBounds(), {padding: [18, 18]}); return; }
    map.setView([20, 0], 2);
  }

  // ---- two maps that move together (a route and its replacement side by side) ----
  var SYNCING = false;
  function syncMaps(a, b) { PAIRS[a] = b; PAIRS[b] = a; }
  function follow(id) {
    var other = PAIRS[id], r = REG[id], o = other && REG[other];
    if (SYNCING || !o || !o.map || !r.map) return;
    SYNCING = true;
    try { o.map.setView(r.map.getCenter(), r.map.getZoom(), {animate: false}); } finally { SYNCING = false; }
  }

  // ---- a route and its replacement: two synchronized panes, or one map with both (step 3) ----
  var MODES = {};        // pair id -> "split" | "overlay", kept across re-renders
  function pairSlot(id, geo, opts) {
    var o = opts || {}, mode = MODES[id] || "split", a = id + "#now", b = id + "#new";
    syncMaps(a, b);
    var btn = function (m, lab) {
      return '<button type="button" class="ghost" data-rpair-mode="' + m + '" aria-pressed="' + (m === mode ? "true" : "false") + '">' + lab + "</button>";
    };
    return '<div class="rpair" data-rpair="' + esc(id) + '" data-mode="' + mode + '"><div class="rpair-bar">' +
      btn("split", "side by side") + btn("overlay", "overlay") + "</div>" +
      '<div class="rpair-split">' + mapSlot(a, geo, {show: "current", label: o.currentLabel || "now"}) +
      mapSlot(b, geo, {show: "candidate", label: o.candidateLabel || "proposed"}) + "</div>" +
      '<div class="rpair-over">' + mapSlot(id + "#both", geo, {show: "both", label: o.bothLabel || "now (gray, dashed) and proposed"}) + "</div></div>";
  }
  function setPairMode(wrap, mode) {
    var id = wrap.getAttribute("data-rpair");
    MODES[id] = mode;
    wrap.setAttribute("data-mode", mode);
    var bs = wrap.querySelectorAll("[data-rpair-mode]");
    for (var i = 0; i < bs.length; i++) bs[i].setAttribute("aria-pressed", bs[i].getAttribute("data-rpair-mode") === mode ? "true" : "false");
    // a map drawn while its pane was hidden has the wrong size until told
    [id + "#now", id + "#new", id + "#both"].forEach(function (k) {
      var r = REG[k];
      if (r && r.map) { try { r.map.invalidateSize(false); } catch (e) { /* its container is gone */ } }
    });
  }

  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("[data-basemap]") : null;
    if (b) { e.preventDefault(); setBasemap(b.getAttribute("data-basemap")); return; }
    var m = e.target && e.target.closest ? e.target.closest("[data-rpair-mode]") : null;
    var w = m && m.closest(".rpair[data-rpair]");
    if (w) { e.preventDefault(); setPairMode(w, m.getAttribute("data-rpair-mode")); }
  });

  // ---- provenance pictures: the map and overlay a route was traced from, and the control points that placed the map ----
  function safeUrl(u) { return /^https?:\/\//i.test(String(u || "")) ? String(u) : ""; }
  // where an image loads from: the loopback server's /asset/ folder, or on the artifact page the url the upload gave it ("" when it has none)
  function imageSrc(img) {
    img = img || {};
    if (window.REVIEW_STATIC) return img.url || "";
    return img.asset ? "/asset/" + img.asset : "";
  }
  function imageBlock(images) {
    var all = (images || []).filter(function (i) { return i; });
    if (!all.length) return "";
    var order = {map: 0, overlay: 1};
    var list = all.map(function (img, n) { return {img: img, n: n, r: order[img.role] == null ? 2 : order[img.role]}; })
      .sort(function (a, b) { return a.r - b.r || a.n - b.n; });
    return '<div class="rimgs">' + list.map(function (x) {
      var img = x.img, src = imageSrc(img), cap = esc(img.caption || img.role || "");
      var link = safeUrl(img.source_url) ? ' <a href="' + esc(safeUrl(img.source_url)) + '" target="_blank" rel="noopener">source</a>' : "";
      var dims = (img.width ? ' width="' + esc(Math.round(img.width)) + '"' : "") + (img.height ? ' height="' + esc(Math.round(img.height)) + '"' : "");
      var pic = src ? '<img loading="lazy" src="' + esc(src) + '" alt="' + cap + '"' + dims + ' data-rzoom="1" title="click for full size">'
        : '<div class="rimg-none">image not uploaded</div>';
      return '<figure class="rimg">' + pic + "<figcaption>" + cap + link + "</figcaption></figure>";
    }).join("") + "</div>";
  }
  function fixed(v, n) { return typeof v === "number" && isFinite(v) ? v.toFixed(n) : ""; }
  function controlPointTable(points) {
    var pts = (points || []).filter(function (p) { return p; });
    if (!pts.length) return "";
    var rows = pts.map(function (p) {
      var px = p.px || [], ref = String(p.ref == null ? "" : p.ref);
      return "<tr><td>" + esc(p.name) + "</td><td>" + (px.length >= 2 ? Math.round(px[0]) + ", " + Math.round(px[1]) : "") + "</td><td>" + fixed(p.lon, 5) +
        "</td><td>" + fixed(p.lat, 5) + "</td><td>" + fixed(p.residual_km, 2) + "</td><td>" +
        (safeUrl(ref) ? '<a href="' + esc(safeUrl(ref)) + '" target="_blank" rel="noopener">link</a>' : esc(ref)) + "</td></tr>";
    });
    return '<table class="rcpts"><caption>Control points used to place the map</caption><thead><tr><th>point</th><th>pixel</th><th>lon</th><th>lat</th>' +
      "<th>error km</th><th>source</th></tr></thead><tbody>" + rows.join("") + "</tbody></table>";
  }
  // one page-wide lightbox, made the first time a picture is opened; Esc is taken in the capture phase while it is open so the page's own keys stay quiet
  var BOX = null, BOX_IMG = null;
  function lightbox() {
    if (!BOX) {
      BOX = document.createElement("div");
      BOX.className = "rlightbox";
      BOX.setAttribute("role", "dialog");
      BOX.setAttribute("aria-label", "full size image, click or press Esc to close");
      BOX.hidden = true;
      BOX_IMG = document.createElement("img");
      BOX_IMG.setAttribute("alt", "");
      BOX.appendChild(BOX_IMG);
      document.body.appendChild(BOX);
    }
    return BOX;
  }
  function openImage(src, alt) {
    var box = lightbox();
    BOX_IMG.setAttribute("src", src);
    BOX_IMG.setAttribute("alt", alt || "");
    box.hidden = false;
  }
  function closeImage() {
    if (!BOX) return;
    BOX.hidden = true;
    BOX_IMG.removeAttribute("src");
  }
  function imageOpen() { return !!BOX && !BOX.hidden; }
  document.addEventListener("keydown", function (e) {
    if (!imageOpen() || e.key !== "Escape") return;
    e.stopPropagation();
    e.preventDefault();
    closeImage();
  }, true);
  document.addEventListener("click", function (e) {
    if (imageOpen()) { e.preventDefault(); closeImage(); return; }
    var im = e.target && e.target.closest ? e.target.closest("img[data-rzoom]") : null;
    if (im) { e.preventDefault(); openImage(im.getAttribute("src"), im.getAttribute("alt")); }
  });

  window.ReviewGeo = {BASEMAPS: BASEMAPS, LEAFLET_JS: LEAFLET_JS, tileXY: tileXY, basemap: basemap, setBasemap: setBasemap,
                      loadLeaflet: loadLeaflet, mapSlot: mapSlot, pairSlot: pairSlot, syncMaps: syncMaps, lines: lines, scan: scan, imageSrc: imageSrc, imageBlock: imageBlock, controlPointTable: controlPointTable,
                      _reg: REG};
})();
