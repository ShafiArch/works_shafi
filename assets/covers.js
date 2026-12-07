/* Drawn book covers: small line animations in the manner of the Grasshopper
   Workflow Collection cards. Black ink, one orange live element, a slow orbit.
   A project picks its drawing with "art" in the shelf part of project.json:
     lego, flyover, healing, homestead, interior, graph  (made for these projects)
     web, repo, tower, plan                              (general, for new entries)
     target2plan, kybele, fabrication, simulation        (thick wall axonometrics, contents cards)
     handloom, roofing, gallery, loft, sentience, residence, renovation, hotel,
     courtyard, office, restaurant, transport, award     (portfolio projects added November 2026)
     book                                                (the Flipbook, the portfolio as a book)
     drape, bubbles, section, screen, cap, compass,
     glasshouse, lattice                                 (made for the timeline circles, December 2026)
   The same drawings appear on the book covers, the contents cards and the timeline
   circles; each place sets its own colours with --cover-ink, --cover-accent and
   --cover-paper on the canvas. Add a new drawing by adding an entry to ART below. */
(function () {
  "use strict";

  var TAU = Math.PI * 2;
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function frac(x) { return x - Math.floor(x); }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* drawing items: lines and dots in 3D, z up */
  function L(pts, o) { var it = { kind: "line", pts: pts }; for (var k in o) it[k] = o[k]; return it; }
  function D(p, o) { var it = { kind: "dot", p: p }; for (var k in o) it[k] = o[k]; return it; }
  function box(c, s, o) {
    var x0 = c[0] - s[0] / 2, x1 = c[0] + s[0] / 2, y0 = c[1] - s[1] / 2, y1 = c[1] + s[1] / 2, z0 = c[2], z1 = c[2] + s[2];
    var oc = Object.assign({ closed: true }, o);
    return [
      L([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], oc),
      L([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], oc),
      L([[x0, y0, z0], [x0, y0, z1]], o), L([[x1, y0, z0], [x1, y0, z1]], o),
      L([[x1, y1, z0], [x1, y1, z1]], o), L([[x0, y1, z0], [x0, y1, z1]], o)
    ];
  }
  function circle(c, r, n) {
    var pts = [];
    for (var k = 0; k < n; k++) { var a = k / n * TAU; pts.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2]]); }
    return pts;
  }

  var ART = {};

  /* solid geometry for the thick wall axonometric drawings */
  function F(pts, o) { var it = { kind: "face", pts: pts }; for (var k in o) it[k] = o[k]; return it; }
  function solid(c, s, o) {   // a box with faces: c = centre of the base, s = size
    o = o || {};
    var x0 = c[0] - s[0] / 2, x1 = c[0] + s[0] / 2, y0 = c[1] - s[1] / 2, y1 = c[1] + s[1] / 2, z0 = c[2], z1 = c[2] + s[2];
    function face(p, n) { return F(p, Object.assign({ nrm: n }, o)); }
    return [
      face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]),
      face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]),
      face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0]),
      face([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]),
      face([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], [-1, 0, 0])
    ];
  }
  /* a straight wall from (x0, y0) to (x1, y1), axis aligned, with optional gaps [from, to] along it */
  function wall(x0, y0, x1, y1, h, t, gaps, o) {
    var out = [], horiz = Math.abs(y1 - y0) < 1e-6, a = horiz ? Math.min(x0, x1) : Math.min(y0, y1), b = horiz ? Math.max(x0, x1) : Math.max(y0, y1);
    var cuts = [[a, b]];
    (gaps || []).forEach(function (g) {
      var next = [];
      cuts.forEach(function (c) { if (g[1] <= c[0] || g[0] >= c[1]) next.push(c); else { if (g[0] > c[0]) next.push([c[0], g[0]]); if (g[1] < c[1]) next.push([g[1], c[1]]); } });
      cuts = next;
    });
    cuts.forEach(function (c) {
      var m = (c[0] + c[1]) / 2, len = c[1] - c[0] + (c[0] === a ? t / 2 : 0) + (c[1] === b ? t / 2 : 0);
      var mid = m + ((c[1] === b ? t / 4 : 0) - (c[0] === a ? t / 4 : 0));
      out.push.apply(out, solid(horiz ? [mid, y0, 0] : [x0, mid, 0], horiz ? [len, t, h] : [t, len, h], o));
    });
    return out;
  }

  /* Lego City: modules stack on stilts over moving water, the newest one live */
  ART.lego = {
    view: { el: 0.5, spin: 0.08, zoom: 0.42, yc: 0.66 },
    init: function (s) {
      var R = rng(7), cells = [];
      for (var i = -1; i <= 1; i++) for (var j = -1; j <= 1; j++) {
        var h = 1 + Math.floor(R() * 3);
        for (var k = 0; k < h; k++) cells.push([i, j, k, R()]);
      }
      cells.sort(function (a, b) { return a[2] - b[2] || a[3] - b[3]; });
      s.cells = cells;
    },
    step: function (t, s) {
      var out = [], m = 0.36, base = 0.16, cyc = 9, n = s.cells.length;
      var shown = Math.floor(smooth(frac(t / cyc) * 1.25) * n);
      for (var i = -2; i <= 2; i++) {                      // water
        var pts = [];
        for (var x = -1.3; x <= 1.3; x += 0.05) pts.push([x, i * 0.28, 0.015 * Math.sin(x * 9 + t * 1.6 + i)]);
        out.push(L(pts, { a: 0.28 }));
      }
      [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].forEach(function (p) {   // stilts
        out.push(L([[p[0] * m * 1.5, p[1] * m * 1.5, 0], [p[0] * m * 1.5, p[1] * m * 1.5, base]], { a: 0.6 }));
      });
      out.push.apply(out, box([0, 0, base - 0.01], [m * 3.2, m * 3.2, 0.01], { a: 0.5 }));   // deck
      for (var c = 0; c < shown; c++) {
        var q = s.cells[c], live = c === shown - 1;
        var drop = live ? (1 - smooth(frac(frac(t / cyc) * 1.25 * n))) * 0.25 : 0;
        out.push.apply(out, box([q[0] * m, q[1] * m, base + q[2] * m * 0.8 + drop], [m * 0.92, m * 0.92, m * 0.78],
          live ? { c: "accent", w: 1.4 } : { w: 1 }));
      }
      return out;
    }
  };

  /* Space Under Flyover: an elevated deck on piers; people walk the route beneath */
  ART.flyover = {
    view: { el: 0.42, spin: 0.07, zoom: 0.34, yc: 0.6 },
    step: function (t) {
      var out = [], z = 0.62, w = 0.24, len = 1.35;
      out.push(L([[-len, -w, z], [len, -w, z]], { w: 1.4 })); out.push(L([[-len, w, z], [len, w, z]], { w: 1.4 }));
      out.push(L([[-len, -w, z + 0.07], [len, -w, z + 0.07]], { a: 0.5 })); out.push(L([[-len, w, z + 0.07], [len, w, z + 0.07]], { a: 0.5 }));
      for (var x = -1.2; x <= 1.21; x += 0.4) {
        out.push(L([[x, 0, 0], [x, 0, z]], { w: 1.2 }));
        out.push(L([[x, -w, z], [x, w, z]], { a: 0.6 }));
      }
      for (var g = -1; g <= 1; g += 2) out.push(L([[-len, g * 0.5, 0], [len, g * 0.5, 0]], { a: 0.25 }));
      out.push(L([[-len, 0.12, 0], [len, 0.12, 0]], { a: 0.4, dash: [0.03, 0.03] }));
      out.push(L([[-len, -0.12, 0], [len, -0.12, 0]], { a: 0.4, dash: [0.03, 0.03] }));
      for (var p = -1; p <= 1.01; p += 0.8) out.push.apply(out, box([p, -0.36, 0], [0.22, 0.1, 0.07], { a: 0.55 }));  // planters
      for (var i = 0; i < 9; i++) {                                                             // people
        var u = frac(i / 9 + t * (i % 2 ? 0.035 : -0.03)), xx = lerp(-1.25, 1.25, u), yy = i % 2 ? 0.06 : -0.06;
        out.push(D([xx, yy, 0.0], { c: "accent", r: 2.2 }));
        out.push(L([[xx, yy, 0], [xx, yy, 0.09]], { c: "accent", w: 1.2 }));
      }
      return out;
    }
  };

  /* Natural Healing: a steel frame with planted walls; creepers grow and sway */
  ART.healing = {
    view: { el: 0.32, spin: 0.09, zoom: 0.34, yc: 0.86 },
    step: function (t) {
      var out = [], s = 0.42, H = 1.5;
      out.push.apply(out, box([0, 0, 0], [s * 2, s * 2, H], { w: 1.2 }));
      [0.55, 1.05].forEach(function (z) { out.push.apply(out, box([0, 0, z], [s * 2, s * 2, 0.001], { a: 0.5 })); });
      for (var i = 1; i < 8; i++) {                                     // vertical plantation trays
        var zz = i * H / 8;
        out.push(L([[-s, s, zz], [s, s, zz]], { a: 0.55 }));
      }
      for (var k = -3; k <= 3; k++) out.push(L([[k * s / 3.5, s, 0], [k * s / 3.5, s, H]], { a: 0.18 }));
      for (var c = 0; c < 9; c++) {                                     // creepers from the roof mesh
        var x = lerp(-s * 0.85, s * 0.85, c / 8), grow = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 0.5 + c * 1.3));
        var pts = [];
        for (var j = 0; j <= 12; j++) {
          var f = j / 12, zj = H - f * grow * H;
          pts.push([x + 0.03 * Math.sin(f * 6 + t * 1.2 + c), -s + 0.02 + 0.02 * f, zj]);
        }
        out.push(L(pts, { c: "accent", w: 1.1, a: 0.85 }));
        out.push(D(pts[pts.length - 1], { c: "accent", r: 1.8 }));
      }
      out.push(L([[-s * 1.6, -s * 1.6, 0], [s * 1.6, -s * 1.6, 0], [s * 1.6, s * 1.6, 0], [-s * 1.6, s * 1.6, 0]], { closed: true, a: 0.15 }));
      return out;
    }
  };

  /* Sundar Bari: round thatched huts on a mound; a cyclone wind sweeps past */
  ART.homestead = {
    view: { el: 0.4, spin: 0.06, zoom: 0.4, yc: 0.64 },
    step: function (t) {
      var out = [];
      [[-0.62, -0.25, 0.28], [0.42, -0.5, 0.32], [0.3, 0.55, 0.24]].forEach(function (h) {
        var c = [h[0], h[1], 0], r = h[2], wall = r * 0.75, eave = r * 1.3, apex = r * 2.0;
        out.push(L(circle(c, r, 40), { closed: true, w: 1.1 }));
        out.push(L(circle([c[0], c[1], wall], r, 40), { closed: true, a: 0.6 }));
        out.push(L(circle([c[0], c[1], wall], eave, 48), { closed: true, w: 1.2 }));
        for (var k = 0; k < 16; k++) {
          var a = k / 16 * TAU;
          out.push(L([[c[0] + Math.cos(a) * eave, c[1] + Math.sin(a) * eave, wall], [c[0], c[1], apex]], { a: 0.75 }));
          if (k % 2 === 0) out.push(L([[c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, 0], [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, wall]], { a: 0.35 }));
        }
      });
      var px = -0.55, py = 0.62, trunk = [];                                 // palm
      for (var i = 0; i <= 10; i++) { var f = i / 10; trunk.push([px + 0.12 * f * f, py, f * 1.15]); }
      out.push(L(trunk, { w: 1.2 }));
      var top = trunk[10];
      for (var fr = 0; fr < 7; fr++) {
        var ang = fr / 7 * TAU + 0.15 * Math.sin(t * 1.4 + fr), pts = [];
        for (var j = 0; j <= 8; j++) { var g = j / 8; pts.push([top[0] + Math.cos(ang) * 0.38 * g, top[1] + Math.sin(ang) * 0.38 * g, top[2] + 0.12 * g - 0.3 * g * g]); }
        out.push(L(pts, { a: 0.85 }));
      }
      for (var wv = 0; wv < 4; wv++) {                                       // wind
        var ph = frac(t * 0.12 + wv / 4), pts2 = [], rad = 1.1 - wv * 0.12;
        for (var q = 0; q <= 22; q++) { var u = q / 22, an = (ph * TAU) + u * 1.6; pts2.push([Math.cos(an) * rad, Math.sin(an) * rad, 0.5 + 0.25 * wv / 4 + 0.05 * Math.sin(u * 6)]); }
        out.push(L(pts2, { c: "accent", w: 1.2, a: 0.25 + 0.6 * Math.sin(Math.PI * ph) }));
      }
      out.push(L(circle([0, 0, 0], 1.2, 64), { closed: true, a: 0.15 }));
      return out;
    }
  };

  /* IDA Interior: a double height room; the sun patch moves across the floor */
  ART.interior = {
    view: { el: 0.34, spin: 0, zoom: 0.38, yc: 0.8, az: -0.55 },
    step: function (t) {
      var out = [], W = 1.1, Dp = 0.9, H = 1.5, az = -0.55 + 0.25 * Math.sin(t * 0.25);
      out.push(L([[-W, Dp, 0], [-W, -Dp, 0], [W, -Dp, 0]], { w: 1.2 }));            // floor edges
      out.push(L([[-W, Dp, 0], [-W, Dp, H]], { w: 1.2 })); out.push(L([[-W, -Dp, 0], [-W, -Dp, H]], { w: 1.2 }));
      out.push(L([[W, -Dp, 0], [W, -Dp, H]], { w: 1.2 }));
      out.push(L([[-W, Dp, H], [-W, -Dp, H], [W, -Dp, H]], { a: 0.5 }));
      out.push.apply(out, box([0.35, -Dp + 0.18, 0.78], [1.5, 0.36, 0.0001], { a: 0.6 })); // mezzanine
      var wx0 = -0.55, wx1 = 0.45;                                                       // tall window
      out.push(L([[wx0, -Dp, 0.05], [wx1, -Dp, 0.05], [wx1, -Dp, H - 0.08], [wx0, -Dp, H - 0.08]], { closed: true, w: 1.2 }));
      for (var m = 1; m < 4; m++) { var x = lerp(wx0, wx1, m / 4); out.push(L([[x, -Dp, 0.05], [x, -Dp, H - 0.08]], { a: 0.5 })); }
      for (var r = 1; r < 5; r++) { var z = lerp(0.05, H - 0.08, r / 5); out.push(L([[wx0, -Dp, z], [wx1, -Dp, z]], { a: 0.35 })); }
      out.push.apply(out, box([0.25, 0.15, 0], [0.6, 0.35, 0.36], { a: 0.55 }));            // table
      var sx = 0.25 * Math.sin(t * 0.35), dy = 0.55;                                    // sun patch
      var patch = [[wx0 + sx, -Dp + 0.05, 0.002], [wx1 + sx, -Dp + 0.05, 0.002], [wx1 + sx + 0.35, -Dp + dy + 0.6, 0.002], [wx0 + sx + 0.35, -Dp + dy + 0.6, 0.002]];
      out.push(L(patch, { closed: true, c: "accent", w: 1.3 }));
      for (var k = 0; k < 4; k++) {
        var u = (k + 0.5) / 4, a = [lerp(wx0, wx1, u), -Dp, H - 0.08], b = [lerp(patch[3][0], patch[2][0], u), patch[3][1], 0];
        out.push(L([a, b], { c: "accent", a: 0.35, dash: [0.03, 0.04], dashOff: -t * 0.06 }));
      }
      return { items: out, az: az - (-0.55) };
    }
  };

  /* Grasshopper Collection: components and wires in plan; data pulses along */
  ART.graph = {
    view: { el: Math.PI / 2, spin: 0, zoom: 0.4, yc: 0.5, az: 0 },
    init: function (s) {
      s.nodes = [[-0.95, 0.55], [-0.95, 0], [-0.95, -0.55], [-0.2, 0.3], [-0.2, -0.4], [0.5, 0.05], [0.5, -0.65], [1.05, -0.2]];
      s.wires = [[0, 3], [1, 3], [1, 4], [2, 4], [3, 5], [4, 5], [4, 6], [5, 7], [6, 7]];
    },
    step: function (t, s) {
      var out = [], nw = 0.34, nh = 0.2;
      function port(i, side) { var n = s.nodes[i]; return [n[0] + side * nw / 2, n[1]]; }
      function curve(a, b) {
        var pts = [], dx = Math.max(0.15, (b[0] - a[0]) * 0.5);
        for (var k = 0; k <= 24; k++) {
          var u = k / 24, mt = 1 - u;
          var x = mt * mt * mt * a[0] + 3 * mt * mt * u * (a[0] + dx) + 3 * mt * u * u * (b[0] - dx) + u * u * u * b[0];
          var y = mt * mt * mt * a[1] + 3 * mt * mt * u * a[1] + 3 * mt * u * u * b[1] + u * u * u * b[1];
          pts.push([x, y, 0]);
        }
        return pts;
      }
      s.nodes.forEach(function (n, i) {
        var hot = Math.floor(t * 0.6) % s.nodes.length === i;
        out.push(L([[n[0] - nw / 2, n[1] - nh / 2, 0], [n[0] + nw / 2, n[1] - nh / 2, 0], [n[0] + nw / 2, n[1] + nh / 2, 0], [n[0] - nw / 2, n[1] + nh / 2, 0]],
          { closed: true, w: hot ? 1.4 : 1.1, c: hot ? "accent" : undefined }));
        out.push(L([[n[0] - nw / 2 + 0.06, n[1] - nh / 2, 0], [n[0] - nw / 2 + 0.06, n[1] + nh / 2, 0]], { a: 0.35 }));
        out.push(L([[n[0] + nw / 2 - 0.06, n[1] - nh / 2, 0], [n[0] + nw / 2 - 0.06, n[1] + nh / 2, 0]], { a: 0.35 }));
      });
      s.wires.forEach(function (w, i) {
        var pts = curve(port(w[0], 1), port(w[1], -1));
        out.push(L(pts, { a: 0.7 }));
        var u = frac(t * 0.35 + i * 0.23), p = pts[Math.round(u * 24)];
        out.push(D(p, { c: "accent", r: 2.1 }));
      });
      return out;
    }
  };


  /* ---------- general drawings for new entries ---------- */

  /* A website: a browser window whose page scrolls, with a pointer */
  ART.web = {
    view: { el: Math.PI / 2, spin: 0, zoom: 0.42, az: 0 },
    step: function (t) {
      var out = [], W = 1.2, H = 0.9;
      out.push(L([[-W, -H, 0], [W, -H, 0], [W, H, 0], [-W, H, 0]], { closed: true, w: 1.3 }));
      out.push(L([[-W, H - 0.18, 0], [W, H - 0.18, 0]], { a: 0.7 }));
      [0, 1, 2].forEach(function (k) { out.push(L(circle([-W + 0.12 + k * 0.1, H - 0.09, 0], 0.03, 12), { closed: true, a: 0.6 })); });
      out.push(L([[-W + 0.45, H - 0.13, 0], [W - 0.15, H - 0.13, 0], [W - 0.15, H - 0.05, 0], [-W + 0.45, H - 0.05, 0]], { closed: true, a: 0.35 }));
      var top = H - 0.26, bot = -H + 0.06, scroll = frac(t * 0.06) * 2.4;
      for (var r = 0; r < 8; r++) {                                   // rows of cards moving up
        var y = top - frac((r * 0.34 + scroll) / 2.72) * 2.72;
        if (y < bot + 0.24 || y > top) continue;
        for (var c = 0; c < 3; c++) {
          var x0 = -W + 0.12 + c * 0.77, x1 = x0 + 0.65;
          out.push(L([[x0, y, 0], [x1, y, 0], [x1, y - 0.22, 0], [x0, y - 0.22, 0]], { closed: true, a: 0.75 }));
        }
      }
      var px = 0.5 * Math.sin(t * 0.7), py = -0.1 + 0.35 * Math.sin(t * 0.45);  // pointer
      out.push(L([[px, py, 0], [px, py - 0.18, 0], [px + 0.05, py - 0.13, 0], [px + 0.12, py - 0.12, 0]], { closed: true, c: "accent", w: 1.4 }));
      return out;
    }
  };

  /* A repository: a branch line with commits and a merge, files beside it */
  ART.repo = {
    view: { el: Math.PI / 2, spin: 0, zoom: 0.42, az: 0 },
    step: function (t) {
      var out = [], x0 = -1.05, x1 = 1.05;
      out.push(L([[x0, 0, 0], [x1, 0, 0]], { w: 1.3 }));
      var br = [];
      for (var k = 0; k <= 30; k++) {
        var u = k / 30, x = lerp(-0.55, 0.6, u), y = 0.45 * Math.sin(Math.PI * smooth(u));
        br.push([x, y, 0]);
      }
      out.push(L(br, { a: 0.8 }));
      for (var c = 0; c < 7; c++) out.push(L(circle([lerp(x0 + 0.1, x1 - 0.1, c / 6), 0, 0], 0.045, 14), { closed: true, w: 1.2 }));
      [0.25, 0.5, 0.75].forEach(function (u) { var p = br[Math.round(u * 30)]; out.push(L(circle(p, 0.04, 14), { closed: true })); });
      var head = frac(t * 0.12), hx = lerp(x0, x1, head);
      out.push(D([hx, 0, 0], { c: "accent", r: 3 }));
      for (var f = 0; f < 5; f++) {                                   // file list
        var y = -0.35 - f * 0.13, len = 0.6 + 0.35 * ((f * 37) % 10) / 10, hot = Math.floor(t * 0.5) % 5 === f;
        out.push(L([[-0.95, y, 0], [-0.88, y, 0]], { a: 0.6 }));
        out.push(L([[-0.8, y, 0], [-0.8 + len, y, 0]], hot ? { c: "accent", w: 1.2 } : { a: 0.55 }));
      }
      return out;
    }
  };

  /* A building: floor plates rise around a core, the newest live */
  ART.tower = {
    view: { el: 0.42, spin: 0.1, zoom: 0.34, yc: 0.86 },
    step: function (t) {
      var out = [], n = 9, s = 0.55, shown = 1 + Math.floor(smooth(frac(t / 10) * 1.2) * (n - 1));
      out.push.apply(out, box([0, 0, 0], [0.32, 0.32, n * 0.17], { a: 0.4 }));
      for (var i = 0; i < shown; i++) {
        var tw = i * 0.06, ca = Math.cos(tw), sa = Math.sin(tw), z = i * 0.17, live = i === shown - 1;
        var pts = [[-s, -s], [s, -s], [s, s], [-s, s]].map(function (p) { return [p[0] * ca - p[1] * sa, p[0] * sa + p[1] * ca, z]; });
        out.push(L(pts, live ? { closed: true, c: "accent", w: 1.4 } : { closed: true, w: 1 }));
        if (i) out.push(L([pts[0], [pts[0][0], pts[0][1], z - 0.17]], { a: 0.4 }));
      }
      out.push(L([[-1.1, -1.1, 0], [1.1, -1.1, 0], [1.1, 1.1, 0], [-1.1, 1.1, 0]], { closed: true, a: 0.15 }));
      return out;
    }
  };

  /* A site plan: blocks on a grid, a route traced through them */
  ART.plan = {
    view: { el: 0.9, spin: 0.05, zoom: 0.42, yc: 0.55 },
    init: function (s) {
      var R = rng(11); s.blocks = [];
      for (var i = -2; i <= 2; i++) for (var j = -2; j <= 2; j++) if (R() > 0.25) s.blocks.push([i * 0.42, j * 0.42, 0.06 + R() * 0.3]);
    },
    step: function (t, s) {
      var out = [];
      s.blocks.forEach(function (b) { out.push.apply(out, box([b[0], b[1], 0], [0.3, 0.3, b[2]], { a: 0.8 })); });
      var route = [[-1.05, -0.21], [-0.21, -0.21], [-0.21, 0.63], [0.63, 0.63], [0.63, -0.63], [1.05, -0.63]], pts = [];
      route.forEach(function (p) { pts.push([p[0], p[1], 0]); });
      out.push(L(pts, { c: "accent", w: 1.2, dash: [0.05, 0.04], dashOff: -t * 0.08 }));
      out.push(L([[-1.1, -1.1, 0], [1.1, -1.1, 0], [1.1, 1.1, 0], [-1.1, 1.1, 0]], { closed: true, a: 0.2 }));
      return out;
    }
  };

  /* Target2Plan: thick walled rooms cut open, the zone graph floating above, zones assigned in turn */
  ART.target2plan = {
    view: { el: 0.62, spin: 0, zoom: 0.4, yc: 0.62 },
    step: function (t) {
      var out = [], h = 0.32, w = 0.07;
      out.push.apply(out, solid([0, 0, -0.06], [2.14, 1.54, 0.06], { layer: 2, a: 0.5 }));
      var rooms = [[-0.6, 0.38, 0.75, 0.6], [-0.6, -0.33, 0.75, 0.68], [0.4, 0.28, 1.15, 0.78], [0.4, -0.45, 1.15, 0.45]];
      var on = Math.floor(t / 2.2) % rooms.length;
      var r = rooms[on];
      out.push(F([[r[0] - r[2] / 2, r[1] - r[3] / 2, 0.002], [r[0] + r[2] / 2, r[1] - r[3] / 2, 0.002], [r[0] + r[2] / 2, r[1] + r[3] / 2, 0.002], [r[0] - r[2] / 2, r[1] + r[3] / 2, 0.002]], { layer: 1, fill: "accent", stroke: false }));
      out.push.apply(out, wall(-1, -0.7, 1, -0.7, h, w, [[-0.75, -0.45], [0.55, 0.85]]));
      out.push.apply(out, wall(-1, 0.7, 1, 0.7, h, w, [[0.1, 0.4]]));
      out.push.apply(out, wall(-1, -0.7, -1, 0.7, h, w, [[-0.2, 0.15]]));
      out.push.apply(out, wall(1, -0.7, 1, 0.7, h, w, [[-0.05, 0.3]]));
      out.push.apply(out, wall(-0.2, -0.7, -0.2, 0.7, h, w, [[0.2, 0.45]]));
      out.push.apply(out, wall(-1, 0.05, -0.2, 0.05, h, w, [[-0.7, -0.45]]));
      out.push.apply(out, wall(-0.2, -0.2, 1, -0.2, h, w, [[0.15, 0.4]]));
      var zc = 0.62, pts = rooms.map(function (q) { return [q[0], q[1], zc]; });
      [[0, 1], [0, 2], [1, 3], [2, 3], [1, 2]].forEach(function (e, k) {
        out.push(L([pts[e[0]], pts[e[1]]], { c: "accent", w: 1.1, a: 0.85, dash: [0.04, 0.03], dashOff: -t * 0.05 - k * 0.02 }));
      });
      pts.forEach(function (p, k) {
        out.push(L([p, [p[0], p[1], h + 0.02]], { a: 0.3, dash: [0.02, 0.02] }));
        out.push(D(p, { c: k === on ? "accent" : undefined, r: k === on ? 3 : 2 }));
      });
      return { items: out, az: 0.22 * Math.sin(t * 0.25) };
    }
  };

  /* Kybele: a greenhouse on a thick base wall, tomato vines growing, daylight coming in */
  ART.kybele = {
    view: { el: 0.42, spin: 0, zoom: 0.4, yc: 0.7 },
    step: function (t) {
      var out = [], X = 0.9, Y = 0.55, hb = 0.16, w = 0.08, ze = 0.72, zr = 1.1;
      out.push.apply(out, solid([0, 0, -0.05], [2.1, 1.4, 0.05], { layer: 2, a: 0.45 }));
      out.push.apply(out, wall(-X, -Y, X, -Y, hb, w, [[-0.15, 0.15]]));
      out.push.apply(out, wall(-X, Y, X, Y, hb, w));
      out.push.apply(out, wall(-X, -Y, -X, Y, hb, w));
      out.push.apply(out, wall(X, -Y, X, Y, hb, w));
      for (var i = 0; i <= 6; i++) {                                    // gable frames
        var x = -X + i * (2 * X / 6);
        out.push(L([[x, -Y, hb], [x, -Y, ze], [x, 0, zr], [x, Y, ze], [x, Y, hb]], { w: 0.9, a: 0.7 }));
      }
      out.push(L([[-X, 0, zr], [X, 0, zr]], { w: 1 }));
      out.push(L([[-X, -Y, ze], [X, -Y, ze]], { w: 0.8, a: 0.6 })); out.push(L([[-X, Y, ze], [X, Y, ze]], { w: 0.8, a: 0.6 }));
      [-0.25, 0.25].forEach(function (y, row) {                         // tomato vines
        for (var k = 0; k < 5; k++) {
          var x = -0.6 + k * 0.3, grow = 0.35 + 0.25 * (0.5 + 0.5 * Math.sin(t * 0.45 + k + row * 2)), pts = [];
          for (var j = 0; j <= 10; j++) { var f = j / 10; pts.push([x + 0.03 * Math.sin(f * 7 + k), y, f * grow]); }
          out.push(L(pts, { w: 0.9, a: 0.75 }));
          [0.45, 0.7, 0.95].forEach(function (f, m) { var p = pts[Math.round(f * 10)]; if (p) out.push(D([p[0] + 0.04 * (m % 2 ? 1 : -1), p[1], p[2]], { c: "accent", r: 2.2 })); });
        }
      });
      for (var s = 0; s < 4; s++) {                                     // daylight
        var x0 = -1.4 + s * 0.35, sh = frac(t * 0.12 + s * 0.25);
        out.push(L([[x0, -1.2, 1.8], [x0 + 0.7, -0.2, 0.35]], { c: "accent", w: 0.8, a: 0.35 + 0.4 * Math.sin(sh * Math.PI), dash: [0.06, 0.05], dashOff: -t * 0.12 }));
      }
      return { items: out, az: 0.25 * Math.sin(t * 0.22) };
    }
  };

  /* Fabrication: a triangulated screen, CNC bones and disc joints, laser cut panels, on a plinth */
  ART.fabrication = {
    view: { el: 0.32, spin: 0, zoom: 0.38, yc: 0.82 },
    init: function (s) {
      var R = rng(5), nodes = [], cols = 4, rows = 6;
      for (var j = 0; j <= rows; j++) for (var i = 0; i <= cols; i++) {
        var u = i / cols, v = j / rows;
        nodes.push([lerp(-0.55, 0.55, u) + (i && i < cols ? (R() - 0.5) * 0.12 : 0) + (j % 2 ? 0.07 : 0), 0, 0.12 + v * 1.55 + (j && j < rows ? (R() - 0.5) * 0.1 : 0)]);
      }
      var tris = [];
      for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) {
        var a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
        if ((i + j) % 2) { tris.push([a, b, d]); tris.push([a, d, c]); } else { tris.push([a, b, c]); tris.push([b, d, c]); }
      }
      s.nodes = nodes; s.tris = tris;
    },
    step: function (t, s) {
      var out = [];
      out.push.apply(out, solid([0, 0, 0], [0.9, 0.5, 0.1], { layer: 1 }));
      var bend = function (p) { return [p[0], 0.16 * Math.sin(p[0] * 2.6 + p[2] * 1.4), p[2]]; };
      var N = s.nodes.map(bend), live = Math.floor(t / 1.4) % s.tris.length;
      s.tris.forEach(function (tr, k) {
        var a = N[tr[0]], b = N[tr[1]], c = N[tr[2]], m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
        var shrink = function (p) { return [lerp(p[0], m[0], 0.32), lerp(p[1], m[1], 0.32), lerp(p[2], m[2], 0.32)]; };
        out.push(F([shrink(a), shrink(b), shrink(c)], k === live ? { fill: "accent", c: "accent", w: 0.8 } : { shade: 0.05, w: 0.6, a: 0.6 }));
        out.push(L([a, b, c], { closed: true, w: 1.5 }));
      });
      N.forEach(function (p) { out.push(D(p, { r: 2.6 })); });
      return { items: out, az: 0.35 * Math.sin(t * 0.25) };
    }
  };

  /* Simulation: the handloom dwelling, thick mud walls cut open, airflow streaming through */
  ART.simulation = {
    view: { el: 0.55, spin: 0, zoom: 0.4, yc: 0.66 },
    step: function (t) {
      var out = [], h = 0.3, w = 0.08;
      out.push.apply(out, solid([0, 0.15, -0.06], [2.2, 1.6, 0.06], { layer: 2, a: 0.45 }));
      // long room and the loom wing
      out.push.apply(out, wall(-1, -0.35, 0.6, -0.35, h, w, [[-0.7, -0.45], [-0.1, 0.15]]));
      out.push.apply(out, wall(-1, 0.25, 0.3, 0.25, h, w, [[-0.55, -0.3]]));
      out.push.apply(out, wall(-1, -0.35, -1, 0.25, h, w));
      out.push.apply(out, wall(0.6, -0.35, 0.6, 0.9, h, w, [[0.35, 0.6]]));
      out.push.apply(out, wall(0.3, 0.25, 0.3, 0.9, h, w, [[0.45, 0.65]]));
      out.push.apply(out, wall(0.3, 0.9, 0.6, 0.9, h, w));
      out.push.apply(out, wall(-0.35, -0.35, -0.35, 0.25, h, w, [[-0.15, 0.1]]));
      // pressure field on the floor of the long room, a few cells breathing
      for (var i = 0; i < 6; i++) for (var j = 0; j < 2; j++) {
        var x0 = -0.95 + i * 0.25, y0 = -0.3 + j * 0.25, v = 0.5 + 0.5 * Math.sin(t * 0.6 + i * 0.7 + j);
        if (v > 0.7) out.push(F([[x0, y0, 0.002], [x0 + 0.22, y0, 0.002], [x0 + 0.22, y0 + 0.22, 0.002], [x0, y0 + 0.22, 0.002]], { layer: 1, fill: "accent", stroke: false }));
      }
      for (var s = 0; s < 6; s++) {                                     // streamlines through the openings
        var x = -0.62 + s * 0.17, pts = [];
        for (var k = 0; k <= 20; k++) {
          var f = k / 20;
          pts.push([x + 0.08 * Math.sin(f * 6 + s), lerp(-0.9, 0.85, f), 0.12 + 0.05 * Math.sin(f * 4 + s * 0.6)]);
        }
        out.push(L(pts, { c: "accent", w: s % 2 ? 0.8 : 1.2, a: 0.9, dash: [0.08, 0.05], dashOff: -t * 0.22 - s * 0.03 }));
      }
      return { items: out, az: 0.2 * Math.sin(t * 0.22) };
    }
  };

  /* ---------- drawings for the portfolio projects added in November 2026 ---------- */

  /* Handloom workers' dwelling: bamboo portal frames under a louvred roof, a loom inside, the shuttle live */
  ART.handloom = {
    view: { el: 0.42, spin: 0.06, zoom: 0.4, yc: 0.72 },
    step: function (t) {
      var out = [], X = 1.1, Y = 0.42, zf = 0.62, zb = 0.86;
      out.push(L([[-X - 0.25, -Y - 0.35, 0], [X + 0.25, -Y - 0.35, 0], [X + 0.25, Y + 0.3, 0], [-X - 0.25, Y + 0.3, 0]], { closed: true, a: 0.15 }));
      for (var i = 0; i <= 4; i++) {                                    // bamboo columns, each a bundle
        var x = -X + i * X / 2;
        [[-Y, zf], [Y, zb]].forEach(function (c) {
          out.push(L([[x - 0.018, c[0], 0], [x - 0.018, c[0], c[1]]], { w: 1.1 }));
          out.push(L([[x + 0.018, c[0], 0], [x + 0.018, c[0], c[1]]], { a: 0.6 }));
        });
        out.push(L([[x, -Y - 0.12, zf - 0.03], [x, Y + 0.08, zb + 0.02]], { a: 0.7 }));   // rafter
      }
      out.push(L([[-X, -Y, zf], [X, -Y, zf]], { w: 1.1 })); out.push(L([[-X, Y, zb], [X, Y, zb]], { w: 1.1 }));
      for (var k = 0; k <= 9; k++) {                                    // roof slats
        var f = k / 9, y = lerp(-Y - 0.12, Y + 0.08, f), z = lerp(zf - 0.03, zb + 0.02, f) + 0.025;
        out.push(L([[-X - 0.16, y, z], [X + 0.16, y, z]], { a: k % 3 ? 0.4 : 0.75 }));
      }
      for (var lv = 0; lv < 7; lv++) {                                  // louvre panel on one front bay
        var zl = 0.14 + lv * 0.065;
        out.push(L([[X / 2 + 0.04, -Y - 0.02, zl], [X - 0.04, -Y - 0.02, zl + 0.03]], { a: 0.55 }));
      }
      var lx = -0.15, ly = 0, lw = 0.56, ld = 0.36, lh = 0.3;               // the loom
      out.push.apply(out, box([lx, ly, 0], [lw, ld, lh], { a: 0.75 }));
      for (var w = 0; w <= 10; w++) { var xw = lx - lw / 2 + 0.05 + w * (lw - 0.1) / 10; out.push(L([[xw, ly - ld / 2, lh * 0.72], [xw, ly + ld / 2, lh * 0.72]], { a: 0.35 })); }
      var u = 0.5 + 0.5 * Math.sin(t * 1.3), sx = lx - lw / 2 + 0.05 + u * (lw - 0.1), woven = 3 + Math.floor(frac(t / 14) * 9);
      for (var r = 0; r < woven; r++) { var yr = ly + ld / 2 - 0.03 - r * 0.026; out.push(L([[lx - lw / 2 + 0.05, yr, lh * 0.72], [lx + lw / 2 - 0.05, yr, lh * 0.72]], { c: "accent", a: 0.5, w: 0.8 })); }
      var ys = ly + ld / 2 - 0.03 - woven * 0.026;
      out.push(L([[sx - 0.07, ys, lh * 0.72], [sx + 0.07, ys, lh * 0.72]], { c: "accent", w: 2 }));
      out.push(D([sx, ys, lh * 0.72], { c: "accent", r: 2.2 }));
      return out;
    }
  };

  /* Metal roofing in a garment factory: a sawtooth roof over rows of machines, north light falling in */
  ART.roofing = {
    view: { el: 0.5, spin: 0, zoom: 0.4, yc: 0.62, az: -0.75 },
    step: function (t) {
      var out = [], X = 1.05, Y = 0.55, h = 0.45, a = 0.28, n = 4, tw = 2 * X / n;
      out.push.apply(out, box([0, 0, 0], [2 * X, 2 * Y, h], { w: 1.1 }));
      [-Y, Y].forEach(function (y) {                                    // sawtooth profile at both ends
        var pts = [[-X, y, h]];
        for (var i = 0; i < n; i++) { var x0 = -X + i * tw; pts.push([x0 + tw, y, h + a]); pts.push([x0 + tw, y, h]); }
        out.push(L(pts, { w: y < 0 ? 1.2 : 0.8, a: y < 0 ? 0.92 : 0.55 }));
      });
      for (var i = 0; i < n; i++) {
        var xr = -X + (i + 1) * tw;
        out.push(L([[xr, -Y, h + a], [xr, Y, h + a]], { w: 1 }));                 // ridge
        for (var m = 1; m < 6; m++) { var ym = lerp(-Y, Y, m / 6); out.push(L([[xr, ym, h], [xr, ym, h + a]], { a: 0.35 })); }   // glazing mullions
        for (var s = 1; s < 4; s++) { var xs = xr - tw + s * tw / 4; out.push(L([[xs, -Y, h + a * s / 4], [xs, Y, h + a * s / 4]], { a: 0.18 })); }   // corrugations
      }
      for (var r = 0; r < 3; r++) for (var c = 0; c < 5; c++) out.push.apply(out, box([-0.8 + c * 0.4, -0.3 + r * 0.3, 0], [0.22, 0.12, 0.1], { a: 0.45 }));   // machines
      for (var k = 0; k < n; k++) {                                     // diffuse north light through the glazing
        var xg = -X + (k + 1) * tw, ph = frac(t * 0.1 + k * 0.27);
        out.push(L([[xg + 0.32, 0.1, h + a + 0.22], [xg, 0.05, h + a * 0.5], [xg - 0.28, 0, 0.05]], { c: "accent", w: 1, a: 0.3 + 0.55 * Math.sin(Math.PI * ph), dash: [0.05, 0.04], dashOff: -t * 0.1 }));
      }
      return out;
    }
  };

  /* Architect's Center: a gallery under a Voronoi barrel shell; sunlight through the cells moves on the floor */
  ART.gallery = {
    view: { el: 0.38, spin: 0.05, zoom: 0.4, yc: 0.72 },
    init: function (s) {
      var R = rng(19), cells = [], nx = 9, na = 6;
      for (var i = 0; i < nx; i++) for (var j = 0; j < na; j++) {
        cells.push([-1.0 + (i + (j % 2) * 0.5 + (R() - 0.5) * 0.35) * (2.0 / nx), (j + 0.5 + (R() - 0.5) * 0.4) / na * Math.PI, 0.55 + R() * 0.3]);
      }
      s.cells = cells;
    },
    step: function (t, s) {
      var out = [], Rr = 0.62, X = 1.05;
      function P(x, ang, rr) { rr = rr || Rr; return [x, Math.cos(ang) * rr, Math.sin(ang) * rr]; }
      out.push(L([[-X, -Rr, 0], [X, -Rr, 0], [X, Rr, 0], [-X, Rr, 0]], { closed: true, w: 1.1 }));
      [-X, X].forEach(function (x) { var pts = []; for (var k = 0; k <= 24; k++) pts.push(P(x, k / 24 * Math.PI)); out.push(L(pts, { w: 1.2 })); });
      out.push(L([P(-X, Math.PI / 2), P(X, Math.PI / 2)], { a: 0.5 }));
      s.cells.forEach(function (c) {                                    // cells on the vault surface
        var pts = [], dx = 0.085 * c[2], da = 0.2 * c[2];
        for (var k = 0; k < 6; k++) { var q = k / 6 * TAU + 0.3; pts.push(P(clamp(c[0] + Math.cos(q) * dx, -X, X), clamp(c[1] + Math.sin(q) * da, 0.05, Math.PI - 0.05))); }
        out.push(L(pts, { closed: true, a: 0.55, w: 0.9 }));
      });
      out.push.apply(out, box([0.25, 0, 0.36], [0.9, 0.7, 0.001], { a: 0.55 }));   // mezzanine
      var st = [];                                                      // stair
      for (var k = 0; k <= 6; k++) { st.push([-0.45 + k * 0.08, -0.15, k * 0.06]); st.push([-0.45 + (k + 1) * 0.08, -0.15, k * 0.06]); }
      out.push(L(st, { a: 0.75 }));
      for (var p = 0; p < 5; p++) {                                     // light patches through the shell
        var u = frac(t * 0.03 + p * 0.21), x = lerp(-0.9, 0.9, u), y = -0.35 + p * 0.17 + 0.05 * Math.sin(t * 0.4 + p), r = 0.07 + 0.02 * (p % 2);
        var pts = [];
        for (var k = 0; k < 6; k++) { var q = k / 6 * TAU; pts.push([x + Math.cos(q) * r, y + Math.sin(q) * r * 0.8, 0.003]); }
        out.push(L(pts, { closed: true, c: "accent", w: 1.1, a: 0.85 * Math.sin(Math.PI * u) }));
      }
      return out;
    }
  };

  /* Workshop sessions: a lofted form that bends and twists; the section being cut is live */
  ART.loft = {
    view: { el: 0.36, spin: 0.09, zoom: 0.38, yc: 0.86 },
    step: function (t) {
      var out = [], n = 14, H = 1.7, m = 28, secs = [];
      for (var i = 0; i <= n; i++) {
        var f = i / n, tw = f * 1.4 + 0.2 * Math.sin(t * 0.3), sc = 0.55 - 0.22 * Math.sin(f * Math.PI) + 0.08 * f;
        var ox = 0.18 * Math.sin(f * Math.PI * 1.1 + t * 0.25), pts = [];
        for (var k = 0; k < m; k++) {
          var q = k / m * TAU, c = Math.cos(q), sq = Math.sin(q);
          var rr = sc / Math.pow(Math.pow(Math.abs(c), 4) + Math.pow(Math.abs(sq), 4), 0.25);   // rounded square
          var x = c * rr, y = sq * rr;
          pts.push([ox + x * Math.cos(tw) - y * Math.sin(tw), x * Math.sin(tw) + y * Math.cos(tw), f * H]);
        }
        secs.push(pts);
      }
      var cut = Math.floor(frac(t / 9) * (n + 1));
      secs.forEach(function (pts, i) { out.push(L(pts, i === cut ? { closed: true, c: "accent", w: 1.6 } : { closed: true, a: i % 2 ? 0.4 : 0.8 })); });
      for (var k = 0; k < m; k += 7) out.push(L(secs.map(function (p) { return p[k]; }), { a: 0.55 }));
      out.push(L([[-0.9, -0.9, 0], [0.9, -0.9, 0], [0.9, 0.9, 0], [-0.9, 0.9, 0]], { closed: true, a: 0.15 }));
      return out;
    }
  };

  /* Sentience: an eye in a Voronoi shell on triangulated legs; the iris looks around */
  ART.sentience = {
    view: { el: 0.22, spin: 0.04, zoom: 0.4, yc: 0.82, az: -0.3 },
    step: function (t) {
      var out = [], cz = 1.3, R = 0.42, zb = 0.82;
      for (var la = -2; la <= 3; la++) {                                // latitude rings
        var phi = la * 0.42, z = cz + Math.sin(phi) * R, rr = Math.cos(phi) * R;
        out.push(L(circle([0, 0, z], rr, 40), { closed: true, a: la === 0 ? 0.8 : 0.45 }));
      }
      for (var mo = 0; mo < 8; mo++) {                                  // meridians
        var th = mo / 8 * TAU, pts = [];
        for (var k = 0; k <= 16; k++) { var ph = -Math.PI / 2 + k / 16 * Math.PI; pts.push([Math.cos(th) * Math.cos(ph) * R, Math.sin(th) * Math.cos(ph) * R, cz + Math.sin(ph) * R]); }
        out.push(L(pts, { a: 0.4 }));
      }
      var look = -0.9 + 0.55 * Math.sin(t * 0.5), tilt = 0.15 * Math.sin(t * 0.33);   // the eye
      var d = [Math.cos(look) * Math.cos(tilt), Math.sin(look) * Math.cos(tilt), Math.sin(tilt)];
      var e1 = [-Math.sin(look), Math.cos(look), 0], e2 = [-Math.cos(look) * Math.sin(tilt), -Math.sin(look) * Math.sin(tilt), Math.cos(tilt)];
      function onS(a, rad, out_) { var c = Math.cos(rad), sr = Math.sin(rad); return [(d[0] * c + (e1[0] * Math.cos(a) + e2[0] * Math.sin(a)) * sr) * R * out_, (d[1] * c + (e1[1] * Math.cos(a) + e2[1] * Math.sin(a)) * sr) * R * out_, cz + (d[2] * c + (e1[2] * Math.cos(a) + e2[2] * Math.sin(a)) * sr) * R * out_]; }
      var iris = [], rim = [];
      for (var k = 0; k < 28; k++) { var q = k / 28 * TAU; iris.push(onS(q, 0.38, 1.01)); rim.push(onS(q, 0.62, 1.0)); }
      out.push(L(rim, { closed: true, w: 1.2 }));
      out.push(L(iris, { closed: true, c: "accent", w: 1.5 }));
      out.push(D(onS(0, 0, 1.02), { c: "accent", r: 3.4 }));
      out.push(L(circle([0, 0, zb], 0.3, 32), { closed: true, w: 1.2 })); out.push(L(circle([0, 0, zb - 0.06], 0.3, 32), { closed: true, a: 0.5 }));
      for (var g = 0; g < 6; g++) {                                     // triangulated legs
        var a0 = g / 6 * TAU + 0.2, sw = 0.03 * Math.sin(t * 0.8 + g), pts2 = [];
        for (var j = 0; j <= 5; j++) {
          var zz = zb - 0.06 - j * 0.15, rr2 = 0.22 + 0.05 * (j % 2) + j * 0.025, aa = a0 + (j % 2 ? 0.22 : -0.22);
          pts2.push([Math.cos(aa) * rr2 + sw * j * 0.3, Math.sin(aa) * rr2, zz]);
        }
        out.push(L(pts2, { a: 0.75 }));
      }
      return out;
    }
  };

  /* Shakharia Residence: two storeys of extended slabs on a raised plinth; the south wind passes through */
  ART.residence = {
    view: { el: 0.4, spin: 0.05, zoom: 0.38, yc: 0.7, az: -0.5 },
    step: function (t) {
      var out = [];
      out.push.apply(out, box([0, 0, 0], [1.7, 1.1, 0.16], { a: 0.7 }));          // raised plinth
      for (var s = 0; s < 4; s++) out.push.apply(out, box([-0.35, -0.6 - s * 0.07, 0], [0.6, 0.07, 0.16 - s * 0.04], { a: 0.45 }));   // steps
      out.push.apply(out, box([0, 0.02, 0.16], [1.85, 1.2, 0.04], { w: 1.1 }));    // ground slab
      out.push.apply(out, box([-0.3, 0.12, 0.2], [0.9, 0.8, 0.42], { a: 0.85 }));  // ground floor volume
      out.push.apply(out, box([0.1, 0, 0.62], [2.1, 1.3, 0.05], { w: 1.2 }));      // first floor slab, extended to the south
      out.push.apply(out, box([0.35, 0.1, 0.67], [1.0, 0.8, 0.4], { a: 0.85 }));   // first floor volume
      out.push.apply(out, box([0.2, 0.05, 1.07], [1.6, 1.05, 0.04], { w: 1.1 }));  // roof slab
      for (var g = 1; g < 5; g++) { var x = -0.75 + g * 0.18; out.push(L([[x, -0.28, 0.2], [x, -0.28, 0.62]], { a: 0.35 })); }      // glazing
      for (var g2 = 1; g2 < 6; g2++) { var x2 = -0.15 + g2 * 0.17; out.push(L([[x2, -0.3, 0.67], [x2, -0.3, 1.07]], { a: 0.35 })); }
      for (var w = 0; w < 4; w++) {                                     // the wind from the south
        var z = w < 2 ? 0.34 + w * 0.12 : 0.8 + (w - 2) * 0.12, pts = [];
        for (var k = 0; k <= 20; k++) { var f = k / 20; pts.push([-0.2 + w * 0.15 + 0.06 * Math.sin(f * 5 + w), lerp(-1.1, 1.1, f), z + 0.03 * Math.sin(f * 7 + t)]); }
        out.push(L(pts, { c: "accent", w: 1.1, a: 0.85, dash: [0.07, 0.05], dashOff: -t * 0.18 - w * 0.04 }));
      }
      return out;
    }
  };

  /* Mazharul Residence: the existing ground floor and columns; the new upper floor and its tall north glazing draw in */
  ART.renovation = {
    view: { el: 0.4, spin: 0.06, zoom: 0.38, yc: 0.82 },
    step: function (t) {
      var out = [], X = 0.75, Y = 0.5, h1 = 0.5, h2 = 1.05, g = smooth(frac(t / 10) * 1.3);
      out.push.apply(out, box([0, 0, 0], [2 * X, 2 * Y, h1], { w: 1.1 }));
      for (var i = 1; i < 4; i++) { var y = lerp(-Y, Y, i / 4); out.push(L([[X, y, 0.05], [X, y, h1 - 0.05]], { a: 0.35 })); }
      [[-X, -Y], [X, -Y], [X, Y], [-X, Y], [0, -Y], [0, Y]].forEach(function (c) { out.push(L([[c[0], c[1], h1], [c[0], c[1], h2]], { w: 1.1 })); });   // columns in place
      var corners = [[-X, -Y], [X, -Y], [X, Y], [-X, Y], [-X, -Y]], top = [];
      for (var k = 0; k < 4; k++) {                                     // the new floor, edge by edge
        var a = corners[k], b = corners[k + 1], f = clamp(g * 4 - k, 0, 1);
        if (f > 0) top.push(L([[a[0], a[1], h2], [lerp(a[0], b[0], f), lerp(a[1], b[1], f), h2]], { c: "accent", w: 1.4 }));
      }
      out.push.apply(out, top);
      var gl = clamp(g * 1.6 - 0.4, 0, 1);                              // double height north glazing
      for (var m = 0; m <= 4; m++) { var x = lerp(-0.45, 0.35, m / 4); out.push(L([[x, Y, 0.05], [x, Y, 0.05 + (h2 - 0.1) * gl]], { c: "accent", a: 0.75, w: 1 })); }
      out.push(L([[-0.45, Y, 0.05], [0.35, Y, 0.05]], { c: "accent", a: 0.75 }));
      if (gl > 0.98) out.push(L([[-0.45, Y, h2 - 0.05], [0.35, Y, h2 - 0.05]], { c: "accent", a: 0.75 }));
      for (var r = 0; r < 5; r++) { var pts = []; for (var q = 0; q <= 16; q++) pts.push([lerp(-1.1, 1.1, q / 16), Y + 0.35 + r * 0.12, 0.01 * Math.sin(q + t + r)]); out.push(L(pts, { a: 0.22 })); }   // marshland
      return out;
    }
  };

  /* Golf Hotel at Patenga: a slab of rooms under a floating roof; a section plane sweeps through the model */
  ART.hotel = {
    view: { el: 0.36, spin: 0, zoom: 0.36, yc: 0.82, az: -0.9 },
    step: function (t) {
      var out = [], X = 1.0, Y = 0.28, f = 7, fh = 0.17, H = f * fh;
      out.push.apply(out, box([0, 0, 0], [2 * X, 2 * Y, H], { w: 1.1 }));
      for (var i = 1; i < f; i++) out.push(L([[-X, -Y, i * fh], [X, -Y, i * fh], [X, Y, i * fh]], { a: 0.55 }));
      for (var b = 1; b < 10; b++) { var x = -X + b * 0.2; out.push(L([[x, -Y, fh], [x, -Y, H]], { a: b % 3 ? 0.25 : 0.6 })); }   // bays and recessed balconies
      for (var j = 1; j < f; j++) for (var c = 0; c < 10; c++) { var x0 = -X + c * 0.2 + 0.03; out.push(L([[x0, -Y - 0.04, j * fh + 0.05], [x0 + 0.14, -Y - 0.04, j * fh + 0.05]], { a: 0.3 })); }
      out.push.apply(out, box([0, 0, H + 0.04], [2 * X + 0.3, 2 * Y + 0.3, 0.025], { w: 1.2 }));   // the floating roof
      out.push(L([[-X + 0.1, -Y, H], [-X + 0.1, -Y, H + 0.04]], { a: 0.5 })); out.push(L([[X - 0.1, -Y, H], [X - 0.1, -Y, H + 0.04]], { a: 0.5 }));
      var sx = lerp(-X + 0.05, X - 0.05, 0.5 + 0.5 * Math.sin(t * 0.35));   // section plane
      out.push(L([[sx, -Y - 0.18, -0.02], [sx, Y + 0.18, -0.02], [sx, Y + 0.18, H + 0.12], [sx, -Y - 0.18, H + 0.12]], { closed: true, c: "accent", w: 1.3 }));
      for (var k = 1; k < f; k++) out.push(L([[sx, -Y, k * fh], [sx, Y, k * fh]], { c: "accent", a: 0.5, w: 0.9 }));
      out.push(L([[-X - 0.4, -Y - 0.5, 0], [X + 0.4, -Y - 0.5, 0], [X + 0.4, Y + 0.4, 0], [-X - 0.4, Y + 0.4, 0]], { closed: true, a: 0.15 }));
      return out;
    }
  };

  /* Hasan Residence: thick brick walls around two courts and their trees; one court catches the light */
  ART.courtyard = {
    view: { el: 0.66, spin: 0, zoom: 0.4, yc: 0.62 },
    step: function (t) {
      var out = [], h = 0.2, w = 0.07;
      out.push.apply(out, solid([0, 0, -0.05], [2.3, 1.5, 0.05], { layer: 2, a: 0.45 }));
      var court = Math.floor(t / 4) % 2, cs = [[-0.75, 0.05, 0.5, 0.95], [0.82, 0.18, 0.42, 0.7]], c = cs[court];
      out.push(F([[c[0] - c[2] / 2, c[1] - c[3] / 2, 0.002], [c[0] + c[2] / 2, c[1] - c[3] / 2, 0.002], [c[0] + c[2] / 2, c[1] + c[3] / 2, 0.002], [c[0] - c[2] / 2, c[1] + c[3] / 2, 0.002]], { layer: 1, fill: "accent", stroke: false }));
      out.push.apply(out, wall(-1.05, -0.55, 1.05, -0.55, h, w, [[-0.2, 0.05], [0.4, 0.6]]));
      out.push.apply(out, wall(-1.05, 0.6, 1.05, 0.6, h, w, [[-0.35, -0.15]]));
      out.push.apply(out, wall(-1.05, -0.55, -1.05, 0.6, h, w));
      out.push.apply(out, wall(1.05, -0.55, 1.05, 0.6, h, w));
      out.push.apply(out, wall(-0.45, -0.55, -0.45, 0.6, h, w, [[-0.15, 0.1]]));
      out.push.apply(out, wall(0.55, -0.2, 0.55, 0.6, h, w, [[0.2, 0.4]]));
      out.push.apply(out, wall(-0.45, -0.2, 1.05, -0.2, h, w, [[0.1, 0.3]]));
      [[-0.75, 0.25, 0.22], [0.82, 0.3, 0.18]].forEach(function (tr, k) {   // trees in the courts
        out.push(L([[tr[0], tr[1], 0], [tr[0], tr[1], 0.42]], { w: 1.1 }));
        var pts = [], sw = 0.02 * Math.sin(t * 0.7 + k);
        for (var q = 0; q < 20; q++) { var a = q / 20 * TAU, rr = tr[2] * (0.85 + 0.15 * Math.sin(a * 5 + k)); pts.push([tr[0] + Math.cos(a) * rr + sw, tr[1] + Math.sin(a) * rr, 0.5]); }
        out.push(L(pts, { closed: true, w: 1 }));
        out.push(L(circle([tr[0] + sw, tr[1], 0.56], tr[2] * 0.55, 16), { closed: true, a: 0.5 }));
      });
      return out;
    }
  };

  /* ARI Office: a daylit room of long desks; the linear lights come on in turn */
  ART.office = {
    view: { el: 0.5, spin: 0, zoom: 0.4, yc: 0.7, az: -0.6 },
    step: function (t) {
      var out = [], X = 1.1, Y = 0.7, H = 0.75;
      out.push(L([[-X, Y, 0], [-X, -Y, 0], [X, -Y, 0]], { w: 1.2 }));
      out.push(L([[-X, Y, 0], [X, Y, 0], [X, -Y, 0]], { a: 0.3 }));
      out.push(L([[-X, Y, 0], [-X, Y, H]], { w: 1.1 })); out.push(L([[-X, -Y, 0], [-X, -Y, H]], { w: 1.1 })); out.push(L([[X, -Y, 0], [X, -Y, H]], { w: 1.1 }));
      out.push(L([[-X, Y, H], [-X, -Y, H], [X, -Y, H]], { a: 0.5 }));
      for (var wv = 0; wv < 4; wv++) {                                  // windows on the long wall
        var x0 = -0.95 + wv * 0.5;
        out.push(L([[x0, -Y, 0.18], [x0 + 0.4, -Y, 0.18], [x0 + 0.4, -Y, 0.66], [x0, -Y, 0.66]], { closed: true, a: 0.75 }));
        out.push(L([[x0 + 0.2, -Y, 0.18], [x0 + 0.2, -Y, 0.66]], { a: 0.35 }));
      }
      [[-0.4, -0.1, 1.1], [0.55, 0.15, 0.7], [-0.55, 0.42, 0.7]].forEach(function (d, k) {   // desks and chairs
        out.push.apply(out, box([d[0], d[1], 0.2], [d[2], 0.2, 0.012], { w: 1 }));
        for (var c = 0; c < Math.round(d[2] / 0.3); c++) {
          var cx = d[0] - d[2] / 2 + 0.15 + c * 0.3;
          out.push.apply(out, box([cx, d[1] + 0.18, 0], [0.09, 0.09, 0.12], { a: 0.5 }));
          out.push.apply(out, box([cx, d[1] - 0.18, 0], [0.09, 0.09, 0.12], { a: 0.5 }));
        }
        var on = Math.floor(t / 1.6) % 3 === k;                        // linear light above
        out.push(L([[d[0] - d[2] * 0.4, d[1], H - 0.18], [d[0] + d[2] * 0.4, d[1], H - 0.18]], on ? { c: "accent", w: 2.2 } : { w: 1.2, a: 0.6 }));
        out.push(L([[d[0] - d[2] * 0.3, d[1], H - 0.18], [d[0] - d[2] * 0.3, d[1], H]], { a: 0.3 })); out.push(L([[d[0] + d[2] * 0.3, d[1], H - 0.18], [d[0] + d[2] * 0.3, d[1], H]], { a: 0.3 }));
      });
      return out;
    }
  };

  /* Gulshan-1 Restaurant: booths under candle lights, the walls covered in doodles */
  ART.restaurant = {
    view: { el: 0.42, spin: 0, zoom: 0.4, yc: 0.7, az: -0.55 },
    init: function (s) {
      var R = rng(23); s.doodles = [];
      for (var i = 0; i < 16; i++) s.doodles.push([R(), R(), 0.04 + R() * 0.05, Math.floor(R() * 3), R() * TAU]);
    },
    step: function (t, s) {
      var out = [], X = 1.1, Y = 0.65, H = 0.8;
      out.push(L([[-X, Y, 0], [-X, -Y, 0], [X, -Y, 0]], { w: 1.2 }));
      out.push(L([[-X, Y, 0], [-X, Y, H]], { w: 1.1 })); out.push(L([[-X, -Y, 0], [-X, -Y, H]], { w: 1.1 })); out.push(L([[X, -Y, 0], [X, -Y, H]], { w: 1.1 }));
      out.push(L([[-X, Y, H], [-X, -Y, H], [X, -Y, H]], { a: 0.5 }));
      s.doodles.forEach(function (d, i) {                               // doodles on the two walls
        var onBack = i % 2, u = lerp(0.1, 0.9, d[0]), v = lerp(0.35, 0.92, d[1]) * H, r = d[2], pts = [];
        function at(du, dv) { return onBack ? [lerp(-X, X, u) + du, -Y + 0.002, v + dv] : [-X + 0.002, lerp(-Y, Y, u) + du, v + dv]; }
        if (d[3] === 0) { for (var k = 0; k <= 18; k++) { var a = k / 18 * TAU * 1.6 + d[4], rr = r * k / 18; pts.push(at(Math.cos(a) * rr, Math.sin(a) * rr)); } out.push(L(pts, { a: 0.6 })); }
        else if (d[3] === 1) { for (var k2 = 0; k2 < 10; k2++) { var a2 = k2 / 10 * TAU, rr2 = r * (k2 % 2 ? 0.5 : 1); pts.push(at(Math.cos(a2) * rr2, Math.sin(a2) * rr2)); } out.push(L(pts, { closed: true, a: 0.55 })); }
        else { for (var k3 = 0; k3 <= 8; k3++) pts.push(at(-r + k3 * r / 4, 0.025 * Math.sin(k3 * 1.7 + d[4]))); out.push(L(pts, { a: 0.55 })); }
      });
      out.push.apply(out, box([-0.3, -Y + 0.12, 0], [1.4, 0.22, 0.2], { w: 1 }));      // booth along the wall
      out.push.apply(out, box([-0.3, -Y + 0.03, 0.2], [1.4, 0.05, 0.16], { a: 0.6 }));
      for (var tb = 0; tb < 3; tb++) {                                  // tables and candle lights
        var tx = -0.75 + tb * 0.45, ty = -Y + 0.45;
        out.push.apply(out, box([tx, ty, 0.2], [0.26, 0.2, 0.01], { w: 1 }));
        out.push(L([[tx, ty, 0], [tx, ty, 0.2]], { a: 0.5 }));
        var fl = 0.55 + 0.45 * Math.abs(Math.sin(t * (1.7 + tb * 0.4) + tb));
        out.push(L([[tx, ty, H], [tx, ty, 0.5]], { a: 0.3 }));
        out.push(D([tx, ty, 0.48], { c: "accent", r: 3.2 * fl }));
        out.push(D([tx, ty, 0.215], { c: "accent", r: 1.6 }));
      }
      return out;
    }
  };

  /* Transport Visualization: an expressway over a road, a loop ramp between them, cars running */
  ART.transport = {
    view: { el: 0.6, spin: 0.04, zoom: 0.4, yc: 0.6 },
    step: function (t) {
      var out = [], L1 = 1.25, z = 0.28, w = 0.12;
      [-w, w].forEach(function (y) { out.push(L([[-L1, y, z], [L1, y, z]], { w: 1.2 })); });       // the expressway deck
      out.push(L([[-L1, 0, z], [L1, 0, z]], { a: 0.35, dash: [0.04, 0.04] }));
      for (var x = -1.1; x <= 1.11; x += 0.44) out.push(L([[x, 0, 0], [x, 0, z]], { a: 0.7 }));    // piers
      [-w, w].forEach(function (x) { out.push(L([[x, -L1, 0], [x, L1, 0]], { a: 0.75 })); });       // the road below
      var loop = [], ramp = [];
      for (var k = 0; k <= 40; k++) {                                    // loop ramp, rising to the deck
        var a = -Math.PI / 2 + k / 40 * Math.PI * 1.5;
        loop.push([0.48 + Math.cos(a) * 0.32, -0.48 + Math.sin(a) * 0.32, z * k / 40]);
      }
      out.push(L(loop, { w: 1 }));
      for (var r = 0; r <= 10; r++) ramp.push([0.48 + r * 0.06, -w - (10 - r) * 0.01, z * r / 10]);
      out.push(L(ramp, { a: 0.6 }));
      for (var c = 0; c < 6; c++) {                                      // cars
        var u = frac(t * (c % 2 ? 0.06 : -0.05) + c / 6), xx = lerp(-L1, L1, u), yy = c % 2 ? -w / 2 : w / 2;
        out.push(L([[xx - 0.05, yy, z + 0.01], [xx + 0.05, yy, z + 0.01]], { c: "accent", w: 2.2 }));
      }
      var uc = frac(t * 0.07), p = loop[Math.min(40, Math.round(uc * 40))];
      out.push(D([p[0], p[1], p[2] + 0.01], { c: "accent", r: 2.6 }));
      for (var d = 0; d < 3; d++) { var v = frac(t * 0.05 + d / 3), yv = lerp(-L1, L1, v); out.push(L([[w / 2 * (d % 2 ? 1 : -1), yv - 0.05, 0.005], [w / 2 * (d % 2 ? 1 : -1), yv + 0.05, 0.005]], { c: "accent", w: 2 })); }
      return out;
    }
  };

  /* A milestone or award: a medal on its ribbon, turning slowly */
  ART.award = {
    view: { el: 0.12, spin: 0.35, zoom: 0.4, yc: 0.7 },
    step: function (t) {
      var out = [], cz = 0.55, R = 0.42;
      function ring(r, y) { var pts = []; for (var k = 0; k < 40; k++) { var a = k / 40 * TAU; pts.push([Math.cos(a) * r, y, cz + Math.sin(a) * r]); } return pts; }
      out.push(L(ring(R, 0.03), { closed: true, w: 1.3 }));
      out.push(L(ring(R, -0.03), { closed: true, a: 0.5 }));
      out.push(L(ring(R * 0.72, 0.035), { closed: true, a: 0.6 }));
      var star = [];
      for (var s = 0; s < 10; s++) { var a = -Math.PI / 2 + s / 10 * TAU, rr = s % 2 ? R * 0.22 : R * 0.5; star.push([Math.cos(a) * rr, 0.04, cz - Math.sin(a) * rr]); }
      out.push(L(star, { closed: true, c: "accent", w: 1.4 }));
      out.push(L([[-0.08, 0, cz + R], [-0.3, 0, cz + R + 0.75], [-0.12, 0, cz + R + 0.75], [0.04, 0, cz + R + 0.1]], { a: 0.8 }));
      out.push(L([[0.08, 0, cz + R], [0.3, 0, cz + R + 0.75], [0.12, 0, cz + R + 0.75], [-0.04, 0, cz + R + 0.1]], { a: 0.8 }));
      return out;
    }
  };

  /* Flipbook: an open book; a page lifts from the right, turns over and settles on the left */
  ART.book = {
    view: { el: 0.66, spin: 0, zoom: 0.4, yc: 0.62, az: -0.32 },
    step: function (t) {
      var out = [], W = 0.82, H = 0.6, N = 16, h = H / 2;
      function lift(u) { return 0.12 * Math.sin(Math.min(1, u * 1.6) * Math.PI / 2) * (1 - 0.35 * u); }   // the page rises from the gutter
      [-1, 1].forEach(function (side) {
        [-h, h].forEach(function (y) {                                  // head and foot of the open pages
          var pts = [];
          for (var k = 0; k <= N; k++) { var u = k / N; pts.push([side * W * u, y, lift(u)]); }
          out.push(L(pts, { w: 1.1 }));
        });
        out.push(L([[side * W, -h, lift(1)], [side * W, h, lift(1)]], { w: 1.1 }));          // fore edge
        for (var s = 1; s <= 2; s++) out.push(L([[side * (W + 0.012 * s), -h, lift(1) - 0.03 * s], [side * (W + 0.012 * s), h, lift(1) - 0.03 * s]], { a: 0.45 }));
        out.push(L([[0, -h - 0.03, -0.06], [side * (W + 0.05), -h - 0.03, -0.06], [side * (W + 0.05), h + 0.03, -0.06], [0, h + 0.03, -0.06]], { a: 0.55 }));   // the cover
        for (var r = 0; r < 5; r++) {                                   // lines of text
          var yy = -h + 0.12 + r * (H - 0.24) / 4, ln = [];
          for (var q = 0; q <= 8; q++) { var uu = 0.16 + q / 8 * (r === 4 ? 0.4 : 0.66); ln.push([side * W * uu, yy, lift(uu) + 0.004]); }
          out.push(L(ln, { a: 0.3 }));
        }
      });
      out.push(L([[0, -h, 0], [0, h, 0]], { a: 0.8 }));                 // the gutter
      // the turning page: it bends as it goes, the free edge lagging behind
      var p = frac(t / 5.5), th = Math.PI * smooth((p - 0.18) / 0.56);
      var fade = smooth(p / 0.1) * (1 - smooth((p - 0.84) / 0.12));
      if (fade > 0.01) {
        var sec = [[0, 0.02]], x = 0, z = 0.02;
        for (var k2 = 1; k2 <= N; k2++) {
          var phi = th - 0.6 * Math.sin(th) * (k2 / N);
          x += Math.cos(phi) * W / N; z += Math.sin(phi) * W / N; sec.push([x, z]);
        }
        [-h, h].forEach(function (y) { out.push(L(sec.map(function (c) { return [c[0], y, c[1]]; }), { c: "accent", w: 1.4, a: 0.95 * fade })); });
        var e = sec[N];
        out.push(L([[e[0], -h, e[1]], [e[0], h, e[1]]], { c: "accent", w: 1.4, a: 0.95 * fade }));
      }
      return out;
    }
  };

  /* ---------- drawings made for the timeline circles (December 2026) ---------- */

  /* the first part of a polyline, by length: f = 0 nothing, 1 all of it */
  function part(pts, f, closed) {
    var p = closed ? pts.concat([pts[0]]) : pts, len = [0], k;
    for (k = 1; k < p.length; k++) len.push(len[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1], p[k][2] - p[k - 1][2]));
    var want = clamp(f, 0, 1) * len[len.length - 1], out = [p[0]];
    for (k = 1; k < p.length; k++) {
      if (len[k] <= want) { out.push(p[k]); continue; }
      var u = (want - len[k - 1]) / ((len[k] - len[k - 1]) || 1);
      if (u > 0) out.push([lerp(p[k - 1][0], p[k][0], u), lerp(p[k - 1][1], p[k][1], u), lerp(p[k - 1][2], p[k][2], u)]);
      break;
    }
    return out;
  }
  /* a spring mesh under gravity (Verlet), as in the Grasshopper collection's Kangaroo previews */
  function makeCloth(n, m, place) {
    var P = [], C = [], i, j;
    for (i = 0; i < n; i++) for (j = 0; j < m; j++) { var p = place(i, j); P.push({ p: p.slice(), q: p.slice(), o: p.slice() }); }
    function id(a, b) { return a * m + b; }
    function add(a, b) { C.push([a, b, Math.hypot(P[a].p[0] - P[b].p[0], P[a].p[1] - P[b].p[1], P[a].p[2] - P[b].p[2])]); }
    for (i = 0; i < n; i++) for (j = 0; j < m; j++) {
      if (i < n - 1) add(id(i, j), id(i + 1, j));
      if (j < m - 1) add(id(i, j), id(i, j + 1));
      if (i < n - 1 && j < m - 1) { add(id(i, j), id(i + 1, j + 1)); add(id(i + 1, j), id(i, j + 1)); }
    }
    return { n: n, m: m, P: P, C: C, id: id };
  }
  function stepCloth(c, dt, g, iters, damp, collide) {
    var P = c.P, i, k;
    for (i = 0; i < P.length; i++) {
      var a = P[i], vx = (a.p[0] - a.q[0]) * damp, vy = (a.p[1] - a.q[1]) * damp, vz = (a.p[2] - a.q[2]) * damp;
      a.q = a.p.slice(); a.p[0] += vx; a.p[1] += vy; a.p[2] += vz + g * dt * dt;
    }
    for (k = 0; k < iters; k++) {
      for (i = 0; i < c.C.length; i++) {
        var e = c.C[i], p = P[e[0]].p, q = P[e[1]].p, dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2];
        var len = Math.hypot(dx, dy, dz) || 1e-6, d = (len - e[2]) / len / 2;
        p[0] += dx * d; p[1] += dy * d; p[2] += dz * d; q[0] -= dx * d; q[1] -= dy * d; q[2] -= dz * d;
      }
      for (i = 0; i < P.length; i++) collide(P[i].p);
    }
  }

  /* Grasshopper collection: a Kangaroo mesh drops and drapes over a sphere, again and again */
  ART.drape = {
    view: { el: 0.38, spin: 0.1 }, fit: { z: 0, r: 0.95 },
    init: function (s) { s.c = makeCloth(15, 15, function (i, j) { return [lerp(-0.72, 0.72, i / 14) + 0.001 * i, lerp(-0.72, 0.72, j / 14), 0.44]; }); },
    step: function (t, s) {
      var c = s.c, C = [0, 0, -0.07], r = 0.48, ground = -0.56, dt = 1 / 60, out = [], i, j, k;
      if (s.cycle === undefined) { s.cycle = t; s.sim = t; }
      if (t - s.cycle > 8) { c.P.forEach(function (a) { a.p = a.o.slice(); a.q = a.o.slice(); }); s.cycle = t; s.sim = t; }
      var n = Math.min(4, Math.floor((t - s.sim) / dt));
      for (k = 0; k < n; k++) stepCloth(c, dt, -1.8, 4, 0.98, function (p) {
        var dx = p[0] - C[0], dy = p[1] - C[1], dz = p[2] - C[2], d = Math.hypot(dx, dy, dz);
        if (d < r + 0.015) { var f = (r + 0.015) / d; p[0] = C[0] + dx * f; p[1] = C[1] + dy * f; p[2] = C[2] + dz * f; }
        if (p[2] < ground) p[2] = ground;
      });
      if (n > 0) { s.sim += n * dt; if (t - s.sim > dt * 4) s.sim = t; }
      var fade = smooth((t - s.cycle) / 0.9);
      for (i = 0; i < c.n; i++) { var row = []; for (j = 0; j < c.m; j++) row.push(c.P[c.id(i, j)].p); out.push(L(row, { w: 0.9, a: 0.92 * fade })); }
      for (j = 0; j < c.m; j++) { var col = []; for (i = 0; i < c.n; i++) col.push(c.P[c.id(i, j)].p); out.push(L(col, { w: 0.9, a: 0.92 * fade })); }
      for (k = -2; k <= 2; k++) { var z = C[2] + k * 0.18; out.push(L(circle([0, 0, z], Math.sqrt(Math.max(0, r * r - (z - C[2]) * (z - C[2]))), 40), { closed: true, a: 0.22, dash: [0.02, 0.02] })); }
      out.push(L(circle([0, 0, ground], 0.86, 56), { closed: true, a: 0.2 }));
      return out;
    }
  };

  /* Target2Plan: a bubble diagram of rooms squares up, packs into a plan, and gets its
     walls, windows and door (after the tool's own animation). Flat, seen from above. */
  ART.bubbles = {
    view: { az: 0, el: 0, spin: 0 },
    init: function (s) {
      // rooms: the bubble [x, z, r] and the room it becomes [x0, z0, x1, z1]
      s.rooms = [
        { b: [-1.08, 0.3, 0.42], r: [-1.45, -0.25, -0.5, 0.65] }, { b: [-0.3, 0.98, 0.36], r: [-0.5, 0.4, 0.3, 1.15] },
        { b: [0.56, 0.98, 0.36], r: [0.3, 0.4, 1.1, 1.15] }, { b: [1.16, 0.94, 0.22], r: [1.1, 0.45, 1.45, 1.2] },
        { b: [-0.2, -0.26, 0.54], r: [-0.5, -0.72, 0.85, 0.4] }, { b: [0.42, -0.36, 0.26], r: [0.85, -0.15, 1.45, 0.4] }
      ];
      s.links = [[0, 4], [1, 4], [2, 4], [5, 4], [1, 2], [2, 3]];
      var w = [[-1.45, -0.25], [-1.45, 0.65], [-0.5, 0.65], [-0.5, 1.15], [1.1, 1.15], [1.1, 0.4], [1.45, 0.4], [1.45, -0.15], [0.85, -0.15], [0.85, -0.72], [-0.5, -0.72], [-0.5, -0.25]];
      var T = 0.07, n = w.length;
      s.inner = w.map(function (p) { return [p[0], 0, p[1]]; });
      s.outer = w.map(function (p, k) {            // the wall's outer face: each corner moved out along both walls
        var a = w[(k + n - 1) % n], b = w[(k + 1) % n], ox = 0, oz = 0;
        [[a, p], [p, b]].forEach(function (e) { var dx = e[1][0] - e[0][0], dz = e[1][1] - e[0][1], l = Math.hypot(dx, dz); ox += -dz / l * T; oz += dx / l * T; });
        return [p[0] + ox, 0, p[1] + oz];
      });
      s.T = T;
    },
    step: function (t, s) {
      var out = [], cyc = 14, u = frac(t / cyc) * cyc, T = s.T;
      var fade = smooth(u / 0.6) * (1 - smooth((u - 12.9) / 1.0));
      var m = smooth((u - 2.2) / 2.4), walls = smooth((u - 4.7) / 2.0), open = smooth((u - 6.8) / 1.3);
      var cs = s.rooms.map(function (rm, k) {
        var fl = 1 - m, bx = rm.b[0] + 0.035 * Math.sin(t * 0.9 + k * 2.1) * fl, bz = rm.b[1] + 0.035 * Math.cos(t * 0.8 + k * 1.3) * fl;
        var cx = (rm.r[0] + rm.r[2]) / 2, cz = (rm.r[1] + rm.r[3]) / 2, hw = (rm.r[2] - rm.r[0]) / 2, hh = (rm.r[3] - rm.r[1]) / 2, pts = [];
        if (m >= 1) pts = [[rm.r[0], 0, rm.r[1]], [rm.r[2], 0, rm.r[1]], [rm.r[2], 0, rm.r[3]], [rm.r[0], 0, rm.r[3]]];
        else for (var i = 0; i < 64; i++) {
          var a = i / 64 * TAU, ca = Math.cos(a), sa = Math.sin(a), q = Math.min(hw / (Math.abs(ca) || 1e-6), hh / (Math.abs(sa) || 1e-6));
          pts.push([lerp(bx + rm.b[2] * ca, cx + q * ca, m), 0, lerp(bz + rm.b[2] * sa, cz + q * sa, m)]);
        }
        out.push(L(pts, { closed: true, w: 1, a: lerp(0.92, 0.5, walls) * fade }));
        return [lerp(bx, cx, m), 0, lerp(bz, cz, m)];
      });
      if (m < 1) s.links.forEach(function (e) { out.push(L([cs[e[0]], cs[e[1]]], { a: 0.4 * (1 - m) * fade, dash: [0.04, 0.04] })); });
      if (walls > 0) {
        out.push(L(part(s.inner, walls, true), { w: 1.1, a: 0.92 * fade }));
        out.push(L(part(s.outer, walls, true), { w: 1.7, a: 0.92 * fade }));
      }
      if (open > 0) {
        // windows: a pane line inside the wall, with its two jambs; [along from, to, at, wall: h or v, outward sign]
        [[-0.32, 0.12, 1.15, "h", 1], [0.5, 0.9, 1.15, "h", 1], [-0.02, 0.42, -1.45, "v", -1], [0.02, 0.62, -0.72, "h", -1], [-0.04, 0.29, 1.45, "v", 1]].forEach(function (wd) {
          var mid = (wd[0] + wd[1]) / 2, half = (wd[1] - wd[0]) / 2 * open, c = wd[2] + wd[4] * T / 2, e = wd[2] + wd[4] * T;
          function P(al, ac) { return wd[3] === "h" ? [al, 0, ac] : [ac, 0, al]; }
          out.push(L([P(mid - half, c), P(mid + half, c)], { w: 0.8, a: 0.9 * fade }));
          [mid - half, mid + half].forEach(function (al) { out.push(L([P(al, wd[2]), P(al, e)], { w: 1.2, a: 0.9 * fade })); });
        });
        // the entrance: a door leaf swinging in, its arc, and the entry mark outside
        var hx = -0.36, hz = -0.72, len = 0.3, phi = open * Math.PI / 2, arc = [];
        for (var k = 0; k <= 12; k++) { var a2 = phi * k / 12; arc.push([hx + len * Math.cos(a2), 0, hz + len * Math.sin(a2)]); }
        out.push(L([[hx, 0, hz], arc[arc.length - 1]], { w: 1.3, a: 0.92 * fade }));
        out.push(L(arc, { a: 0.5 * fade }));
        out.push(L([[hx + 0.15, 0, hz - T - 0.05], [hx + 0.07, 0, hz - T - 0.19], [hx + 0.23, 0, hz - T - 0.19]], { closed: true, c: "accent", w: 1.2, a: 0.92 * open * fade }));
        // inner doors
        [[0.3, 0.4, 1], [-0.5, 0.05, 1], [0.85, 0.02, -1]].forEach(function (d, k) {
          var l2 = 0.2, ph = open * Math.PI / 2, pts = [];
          for (var i = 0; i <= 8; i++) { var a3 = ph * i / 8; pts.push(k === 0 ? [d[0] + l2 * Math.cos(a3), 0, d[1] - l2 * Math.sin(a3)] : [d[0] - d[2] * l2 * Math.sin(a3), 0, d[1] + l2 * Math.cos(a3)]); }
          out.push(L([[d[0], 0, d[1]], pts[pts.length - 1]], { a: 0.8 * fade })); out.push(L(pts, { a: 0.4 * fade }));
        });
      }
      return out;
    }
  };

  /* Space Under Flyover: the section. A deck on a hammerhead pier, traffic above,
     and the reclaimed ground below: a stall, a swing, people crossing. Flat, seen in section. */
  ART.section = {
    view: { az: 0, el: 0, spin: 0 },
    step: function (t) {
      var out = [], k;
      function P(x, z) { return [x, 0, z]; }
      function rr(x, z, w, h, r, o) {               // a rounded box, centre of its base at x, z
        var pts = [], cs = [[x + w / 2 - r, z + r, -0.25], [x + w / 2 - r, z + h - r, 0], [x - w / 2 + r, z + h - r, 0.25], [x - w / 2 + r, z + r, 0.5]];
        cs.forEach(function (c) { for (var i = 0; i <= 4; i++) { var a = (c[2] + i / 16) * TAU; pts.push(P(c[0] + r * Math.cos(a), c[1] + r * Math.sin(a))); } });
        out.push(L(pts, Object.assign({ closed: true }, o)));
      }
      // ground, with the hatch of cut earth
      out.push(L([P(-1.34, 0), P(1.34, 0)], { w: 1.5 }));
      for (k = -12; k <= 12; k++) out.push(L([P(k * 0.105 + 0.03, 0), P(k * 0.105 - 0.03, -0.07)], { a: 0.35 }));
      // pier and its hammerhead
      out.push(L([P(-0.11, 0), P(-0.11, 0.72), P(-0.56, 0.86), P(-0.56, 0.93), P(0.56, 0.93), P(0.56, 0.86), P(0.11, 0.72), P(0.11, 0)], { w: 1.3 }));
      out.push(L([P(-0.2, 0), P(-0.2, 0.05), P(0.2, 0.05), P(0.2, 0)], { a: 0.6 }));
      // deck: two box girders under one slab, parapets and a median
      [-1, 1].forEach(function (g) {
        out.push(L([P(g * 0.14, 1.1), P(g * 0.2, 0.93), P(g * 0.52, 0.93), P(g * 0.66, 1.1)], { w: 1.1 }));
        out.push(L([P(g * 0.27, 1.07), P(g * 0.29, 0.98), P(g * 0.47, 0.98), P(g * 0.55, 1.07)], { closed: true, a: 0.5 }));
        out.push(L([P(g * 1.22, 1.17), P(g * 1.22, 1.33), P(g * 1.17, 1.33), P(g * 1.17, 1.17)], { w: 1.1 }));
      });
      out.push(L([P(-1.24, 1.17), P(1.24, 1.17), P(1.24, 1.13), P(0.66, 1.1), P(-0.66, 1.1), P(-1.24, 1.13)], { closed: true, w: 1.3 }));
      out.push(L([P(-0.03, 1.17), P(-0.03, 1.27), P(0.03, 1.27), P(0.03, 1.17)], { a: 0.7 }));
      // traffic passing through the section, seen head on: [x, width, height, period, offset]
      [[-0.86, 0.3, 0.2, 5.5, 0], [-0.4, 0.3, 0.34, 8, 0.4], [0.42, 0.3, 0.2, 6.5, 0.7], [0.88, 0.26, 0.19, 5, 0.25]].forEach(function (c) {
        var u = frac(t / c[3] + c[4]), a = smooth(u / 0.12) * (1 - smooth((u - 0.62) / 0.14)), z = 1.2 + 0.006 * Math.sin(t * 9 + c[0] * 7);
        if (a <= 0.01) return;
        rr(c[0], z, c[1], c[2], 0.045, { w: 1, a: 0.92 * a });
        out.push(L([P(c[0] - c[1] / 2 + 0.035, z + c[2] * 0.56), P(c[0] + c[1] / 2 - 0.035, z + c[2] * 0.56)], { a: 0.6 * a }));
        [-1, 1].forEach(function (g) { out.push(L([P(c[0] + g * (c[1] / 2 - 0.05), z), P(c[0] + g * (c[1] / 2 - 0.05), 1.17)], { w: 2, a: 0.9 * a })); });
      });
      // a stall with its awning, left bay
      out.push(L([P(-1.02, 0), P(-1.02, 0.24), P(-0.62, 0.24), P(-0.62, 0)], { w: 1 }));
      out.push(L([P(-1.0, 0.24), P(-1.0, 0.5)], { a: 0.7 })); out.push(L([P(-0.64, 0.24), P(-0.64, 0.5)], { a: 0.7 }));
      out.push(L([P(-1.1, 0.46), P(-1.02, 0.56), P(-0.62, 0.56), P(-0.54, 0.46)], { w: 1 }));
      for (k = 0; k < 4; k++) out.push(L([P(-1.1 + k * 0.187, 0.46), P(-1.1 + (k + 0.5) * 0.187, 0.42), P(-1.1 + (k + 1) * 0.187 - 0.001, 0.46)], { a: 0.7 }));
      // a swing hung from the deck, right bay
      var sw = 0.3 * Math.sin(t * 2.2), sx = 0.86, top = 1.11, rope = 0.72;
      [-0.07, 0.07].forEach(function (d) { out.push(L([P(sx + d, top), P(sx + d + rope * Math.sin(sw), top - rope * Math.cos(sw))], { a: 0.75 })); });
      out.push(L([P(sx - 0.1 + rope * Math.sin(sw), top - rope * Math.cos(sw)), P(sx + 0.1 + rope * Math.sin(sw), top - rope * Math.cos(sw))], { c: "accent", w: 1.8 }));
      // people crossing under the deck
      [[-0.5, -0.14, 0.05, 0], [0.2, 0.62, 0.043, 0.5], [-1.26, -1.08, 0.03, 0.2], [1.02, 1.28, 0.034, 0.7]].forEach(function (p, i) {
        var u = frac(t * p[2] * 2 + p[3]), go = u < 0.5 ? u * 2 : 2 - u * 2, x = lerp(p[0], p[1], smooth(go)), st = Math.sin(t * 6 + i) * 0.045, h = i > 1 ? 0.3 : 0.36;
        out.push(L(circle([x, 0, h], 0.04, 12).map(function (q, n) { var a = n / 12 * TAU; return P(x + 0.04 * Math.cos(a), h + 0.04 * Math.sin(a)); }), { closed: true, w: 1 }));
        out.push(L([P(x, h - 0.04), P(x, h * 0.42)], { w: 1.1 }));
        out.push(L([P(x - st, 0), P(x, h * 0.42), P(x + st, 0)], { w: 1 }));
        out.push(L([P(x - st * 0.8, h * 0.52), P(x, h * 0.78), P(x + st * 0.8, h * 0.52)], { a: 0.8 }));
      });
      return out;
    }
  };

  /* Parametric Screening: a window frame filled with square panels that turn in a passing wave */
  ART.screen = {
    view: { el: 0.3, spin: 0.06, az: -0.5 },
    step: function (t) {
      var out = [], nx = 5, nz = 6, c = 0.26, W = nx * c, H = nz * c, i, j;
      out.push(L([[-W / 2, 0, 0], [W / 2, 0, 0], [W / 2, 0, H], [-W / 2, 0, H]], { closed: true, w: 1.5 }));
      out.push(L([[-W / 2 - 0.07, 0, -0.07], [W / 2 + 0.07, 0, -0.07], [W / 2 + 0.07, 0, H + 0.07], [-W / 2 - 0.07, 0, H + 0.07]], { closed: true, w: 1.1 }));
      out.push(L([[-W / 2 - 0.2, 0.3, -0.07], [W / 2 + 0.2, 0.3, -0.07], [W / 2 + 0.2, -0.3, -0.07], [-W / 2 - 0.2, -0.3, -0.07]], { closed: true, a: 0.3 }));
      for (i = 0; i < nx; i++) for (j = 0; j < nz; j++) {
        var x = -W / 2 + (i + 0.5) * c, z = (j + 0.5) * c, d = Math.hypot(i - 2 - 2.2 * Math.sin(t * 0.35), j - 2.5 - 2.6 * Math.cos(t * 0.27));
        var a = clamp(1.25 - d * 0.36, 0, 1) * Math.PI / 2, h = c * 0.43, ca = Math.cos(a) * h, sa = Math.sin(a) * h;
        out.push(L([[x - ca, -sa, z - h], [x + ca, sa, z - h], [x + ca, sa, z + h], [x - ca, -sa, z + h]], { closed: true, w: a > 0.9 ? 1.3 : 0.9, c: a > 1.2 ? "accent" : undefined }));
        out.push(L([[x, 0, z - h], [x, 0, z + h]], { a: 0.3 }));
      }
      return out;
    }
  };

  /* Graduate Studies: a mortarboard, its tassel swinging */
  ART.cap = {
    view: { el: 0.42, spin: 0.12 },
    step: function (t) {
      var out = [], b = 0.86, z1 = 0.46, z0 = 0.4, k;
      var top = [[b, 0, z1], [0, b, z1], [-b, 0, z1], [0, -b, z1]];
      out.push(L(top, { closed: true, w: 1.4 }));
      out.push(L(top.map(function (p) { return [p[0], p[1], z0]; }), { closed: true, w: 1 }));
      top.forEach(function (p) { out.push(L([p, [p[0], p[1], z0]], { w: 1 })); });
      for (k = 1; k <= 2; k++) out.push(L(top.map(function (p) { return [p[0] * k / 3, p[1] * k / 3, z1]; }), { closed: true, a: 0.22 }));
      // the cap under the board
      out.push(L(circle([0, 0, z0], 0.44, 40), { closed: true, w: 1 }));
      out.push(L(circle([0, 0, -0.06], 0.47, 40), { closed: true, w: 1.3 }));
      out.push(L(circle([0, 0, 0.04], 0.468, 40), { closed: true, a: 0.45 }));
      for (k = 0; k < 12; k++) { var a = k / 12 * TAU; out.push(L([[0.44 * Math.cos(a), 0.44 * Math.sin(a), z0], [0.47 * Math.cos(a), 0.47 * Math.sin(a), -0.06]], { a: 0.5 })); }
      // button, cord and tassel
      out.push(L(circle([0, 0, z1 + 0.012], 0.07, 16), { closed: true, w: 1.2 })); out.push(D([0, 0, z1 + 0.012], { r: 1.8 }));
      var e = [0.48, 0.38, z1 + 0.005], sw = 0.3 * Math.sin(t * 1.7) + 0.08 * Math.sin(t * 2.9), len = 0.52;
      var tx = -0.62, ty = 0.78, end = [e[0] + tx * Math.sin(sw) * len, e[1] + ty * Math.sin(sw) * len, e[2] - Math.cos(sw) * len];
      out.push(L([[0, 0, z1 + 0.012], e, end], { c: "accent", w: 1.2 }));
      out.push(D(end, { c: "accent", r: 2.4 }));
      for (k = -2; k <= 2; k++) out.push(L([end, [end[0] + tx * (Math.sin(sw) * 0.2 + k * 0.022), end[1] + ty * (Math.sin(sw) * 0.2 + k * 0.022), end[2] - 0.2]], { c: "accent", w: 0.9 }));
      return out;
    }
  };

  /* Undergraduate Studies: a pair of compasses draws a circle on a sheet, a set square beside it */
  ART.compass = {
    view: { el: 0.5, spin: 0.07, az: -0.5 },
    step: function (t) {
      var out = [], cyc = 9, u = frac(t / cyc), th = smooth(u / 0.72) * TAU, fade = 1 - smooth((u - 0.88) / 0.1), R = 0.6, H = 1.1, k;
      var cx = -0.14, cy = 0.04;
      out.push(L([[-0.9, -0.74, 0], [0.9, -0.74, 0], [0.9, 0.74, 0], [-0.9, 0.74, 0]], { closed: true, a: 0.45 }));
      out.push(L([[cx - R - 0.12, cy, 0], [cx + R + 0.12, cy, 0]], { a: 0.3, dash: [0.05, 0.03] }));
      out.push(L([[cx, cy - R - 0.12, 0], [cx, cy + R + 0.12, 0]], { a: 0.3, dash: [0.05, 0.03] }));
      // set square
      out.push(L([[0.52, -0.66, 0], [0.82, -0.66, 0], [0.82, -0.14, 0]], { closed: true, w: 1 }));
      out.push(L([[0.66, -0.59, 0], [0.76, -0.59, 0], [0.76, -0.42, 0]], { closed: true, a: 0.5 }));
      // the circle so far
      var arc = [], n = Math.max(1, Math.round(th / TAU * 72));
      for (k = 0; k <= n; k++) { var a = th * k / n; arc.push([cx + R * Math.cos(a), cy + R * Math.sin(a), 0]); }
      out.push(L(arc, { c: "accent", w: 1.5, a: 0.92 * fade }));
      // the compasses: needle leg at the centre, pencil leg at the end of the arc
      var tip = [cx + R * Math.cos(th), cy + R * Math.sin(th), 0], apex = [cx + R * 0.5 * Math.cos(th), cy + R * 0.5 * Math.sin(th), H];
      function along(p, q, f) { return [lerp(p[0], q[0], f), lerp(p[1], q[1], f), lerp(p[2], q[2], f)]; }
      [[cx, cy, 0], tip].forEach(function (foot, i) {
        var sh = along(apex, foot, 0.82), nx = -Math.sin(th) * 0.028, ny = Math.cos(th) * 0.028;
        out.push(L([[apex[0] + nx, apex[1] + ny, apex[2]], [sh[0] + nx, sh[1] + ny, sh[2]], foot, [sh[0] - nx, sh[1] - ny, sh[2]], [apex[0] - nx, apex[1] - ny, apex[2]]], { w: 1.2 }));
        if (i) out.push(D(foot, { c: "accent", r: 2 }));
      });
      out.push(L(circle(apex, 0.06, 14).map(function (p, i) { var a = i / 14 * TAU; return [apex[0] + 0.06 * Math.cos(a) * Math.cos(th), apex[1] + 0.06 * Math.cos(a) * Math.sin(th), apex[2] + 0.06 * Math.sin(a)]; }), { closed: true, w: 1.1 }));
      out.push(L([[apex[0], apex[1], apex[2] + 0.06], [apex[0], apex[1], apex[2] + 0.22]], { w: 2 }));
      var m1 = along(apex, [cx, cy, 0], 0.4), m2 = along(apex, tip, 0.4);
      out.push(L([m1, m2], { a: 0.7 }));
      out.push(D([cx, cy, 0], { r: 1.6 }));
      return out;
    }
  };

  /* Kybele, kept minimal for the small circles: a glasshouse frame, three plants, and
     daylight coming down through the roof */
  ART.glasshouse = {
    view: { el: 0.36, spin: 0.09, az: -0.6 },
    step: function (t) {
      var out = [], w = 0.62, len = 0.95, e = 0.62, r = 1.0, k;
      [-len, 0, len].forEach(function (y, i) {
        out.push(L([[-w, y, 0], [-w, y, e], [0, y, r], [w, y, e], [w, y, 0]], { w: i === 1 ? 0.9 : 1.3, a: i === 1 ? 0.55 : 0.92 }));
      });
      [[-w, 0], [w, 0], [-w, e], [w, e], [0, r]].forEach(function (p, i) { out.push(L([[p[0], -len, p[1]], [p[0], len, p[1]]], { w: i < 2 ? 1.3 : 1 })); });
      out.push(L([[-w, -len, 0], [w, -len, 0]], { w: 1.3 })); out.push(L([[-w, len, 0], [w, len, 0]], { w: 1.3 }));
      for (k = -1; k <= 1; k++) {                       // plants: a stem and two leaves, swaying a little
        var y = k * 0.6, sw = 0.03 * Math.sin(t * 1.3 + k * 2), h = 0.34 + 0.03 * Math.sin(t * 0.7 + k);
        out.push(L([[0, y, 0], [sw, y, h]], { w: 1.2 }));
        out.push(L([[sw * 0.5, y, h * 0.5], [-0.16, y, h * 0.78]], { w: 1 })); out.push(L([[sw * 0.6, y, h * 0.62], [0.16, y, h * 0.92]], { w: 1 }));
      }
      for (k = -1; k <= 1; k++) {                       // light through the roof
        var y2 = k * 0.6 + 0.06, ph = frac(t * 0.12 + k * 0.33);
        out.push(L([[0.36, y2, 1.12], [0.1, y2, 0.48]], { c: "accent", w: 0.9, a: 0.25 + 0.55 * Math.sin(Math.PI * ph), dash: [0.07, 0.06], dashOff: -t * 0.14 }));
      }
      return out;
    }
  };

  /* Fabrication Works, kept light for the small circles: the triangulated screen as a few
     folded panels in single lines, one panel at a time marked as it is cut */
  ART.lattice = {
    view: { el: 0.3, spin: 0, az: -0.55 },
    init: function (s) {
      var R = rng(5), nodes = [], cols = 2, rows = 3, edges = {}, tris = [];
      for (var j = 0; j <= rows; j++) for (var i = 0; i <= cols; i++)
        nodes.push([lerp(-0.5, 0.5, i / cols) + (i && i < cols ? (R() - 0.5) * 0.16 : 0) + (j % 2 ? 0.08 : 0), 0, 0.14 + j / rows * 1.4 + (j && j < rows ? (R() - 0.5) * 0.1 : 0)]);
      for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) {
        var a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
        if ((i + j) % 2) { tris.push([a, b, d]); tris.push([a, d, c]); } else { tris.push([a, b, c]); tris.push([b, d, c]); }
      }
      tris.forEach(function (tr) { for (var k = 0; k < 3; k++) { var p = tr[k], q = tr[(k + 1) % 3]; edges[Math.min(p, q) + "-" + Math.max(p, q)] = [p, q]; } });
      s.nodes = nodes; s.tris = tris; s.edges = Object.keys(edges).map(function (k) { return edges[k]; });
    },
    step: function (t, s) {
      var out = [];
      var N = s.nodes.map(function (p) { return [p[0], 0.2 * Math.sin(p[0] * 2.6 + p[2] * 1.5), p[2]]; });
      out.push(L([[-0.62, -0.26, 0], [0.62, -0.26, 0], [0.62, 0.26, 0], [-0.62, 0.26, 0]], { closed: true, a: 0.45 }));
      s.edges.forEach(function (e) { out.push(L([N[e[0]], N[e[1]]], { w: 1 })); });
      var u = t / 1.6, tr = s.tris[Math.floor(u) % s.tris.length], f = frac(u);
      var a = N[tr[0]], b = N[tr[1]], c = N[tr[2]], m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
      function sh(p) { return [lerp(p[0], m[0], 0.3), lerp(p[1], m[1], 0.3), lerp(p[2], m[2], 0.3)]; }
      out.push(L(part([sh(a), sh(b), sh(c)], smooth(f / 0.6), true), { c: "accent", w: 1, a: 0.92 * (1 - smooth((f - 0.82) / 0.18)) }));
      return { items: out, az: 0.35 * Math.sin(t * 0.25) };
    }
  };

  var DEF = { az: -0.65, el: 0.5, spin: 0.08, zoom: 0.4, yc: 0.55 };
  var sketches = [], raf = null;

  /* Style for one drawing, from the cover animation editor (covers.html):
     speed (1 = normal, 0 = still), and per ink a weight (line thickness) and an
     opacity, both 1 = as drawn. Size and position are set on the canvas in CSS. */
  var STYLE = { speed: 1, ink: { weight: 1, opacity: 1 }, accent: { weight: 1, opacity: 1 } };
  function styleOf(st) {
    st = st || {};
    function ink(k) { var o = st[k] || {}; return { weight: num(o.weight, 1, 0.2, 4), opacity: num(o.opacity, 1, 0, 1) }; }
    return { speed: num(st.speed, 1, 0, 4), ink: ink("ink"), accent: ink("accent") };
  }
  function num(v, d, lo, hi) { v = parseFloat(v); return isNaN(v) ? d : clamp(v, lo, hi); }

  function Sketch(canvas, type, i, style) {
    this.canvas = canvas; this.ctx = canvas.getContext("2d");
    this.gen = ART[type] || ART.graph; this.state = {};
    if (this.gen.init) this.gen.init(this.state);
    this.phase = i * 1.7; this.t0 = performance.now(); this.active = false;
    this.style = styleOf(style); this.clock = this.phase; this.last = null;
    this.readColors(); this.resize();
  }
  Sketch.prototype.readColors = function () {
    var cs = getComputedStyle(this.canvas);
    this.ink = cs.getPropertyValue("--cover-ink").trim() || "#111";
    this.accent = cs.getPropertyValue("--cover-accent").trim() || "#c4512f";
    this.paper = cs.getPropertyValue("--cover-paper").trim() || cs.getPropertyValue("--cover-bg").trim() || "#fff";
    this.size = parseFloat(cs.getPropertyValue("--cover-art-scale")) || 0.5;
    // --cover-center: 1 centres the drawing in its box (timeline circles); otherwise it sits bottom left
    this.center = cs.getPropertyValue("--cover-center").trim() === "1";
    // --cover-line: 1 draws outlines only, with fine lines even when small (timeline circles):
    // solid faces still hide what is behind them, but take no shading
    this.line = cs.getPropertyValue("--cover-line").trim() === "1";
    // --cover-round: 1 fits the drawing to the circle of its box instead of the square
    // (timeline circles): it fills the circle and keeps a small margin from the ring
    this.round = cs.getPropertyValue("--cover-round").trim() === "1";
  };
  Sketch.prototype.resize = function () {
    // offset sizes ignore the 3D turn of the book, so a closed book still measures true
    var w = this.canvas.offsetWidth || 1, h = this.canvas.offsetHeight || 1, real = window.devicePixelRatio || 1;
    // sharpness: a whole number of canvas pixels per screen pixel. On a screen scaled to 125% or 150%
    // (or a zoomed page) the canvas is drawn at the next whole step up, so the browser never has to
    // stretch it by a fraction, which blurs fine lines.
    var dpr = Math.min(3, Math.ceil(real - 0.01));
    if (this.round) this.snap(real);
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
  };
  /* A circle's canvas can land on half a screen pixel (the timeline is centred in the page), which
     smears every line. Nudge it onto the pixel grid. */
  Sketch.prototype.snap = function (real) {
    var c = this.canvas;
    c.style.translate = "";
    var r = c.getBoundingClientRect();
    var dx = Math.round(r.left * real) / real - r.left, dy = Math.round((r.top + window.scrollY) * real) / real - (r.top + window.scrollY);
    if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) c.style.translate = dx.toFixed(3) + "px " + dy.toFixed(3) + "px";
  };
  /* Items for time t, projected in drawing units (origin at 0,0, before zoom). */
  Sketch.prototype.frameItems = function (t) {
    var v = Object.assign({}, DEF, this.gen.view);
    var res = this.gen.step(t, this.state), items = res, extra = 0;
    if (res && !Array.isArray(res)) { items = res.items; extra = res.az || 0; }
    var az = v.az + v.spin * t + extra, ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(v.el), se = Math.sin(v.el);
    return { items: items, v: v, az: az, pr: function (p) { var x1 = p[0] * ca - p[1] * sa, y1 = p[0] * sa + p[1] * ca; return [x1, -(p[2] * ce + y1 * se)]; } };
  };
  /* Sample the animation once to find how far the drawing reaches left and down,
     so it can sit flush in the bottom left corner without jumping. */
  Sketch.prototype.measure = function () {
    var minX = Infinity, maxY = -Infinity, maxX = -Infinity, minY = Infinity, all = [];
    /* a drawing may give its own bounds, "fit": { z, r }, a sphere of radius r centred at
       height z on the axis (needed when it runs on physics and cannot be sampled ahead) */
    var fit = this.gen.fit;
    if (fit) {
      var v = Object.assign({}, DEF, this.gen.view), cy0 = -fit.z * Math.cos(v.el);
      this.minX = -fit.r; this.maxY = cy0 + fit.r; this.spanX = this.spanY = 2 * fit.r;
      this.cx = 0; this.cy = cy0; this.rad = fit.r;
      return;
    }
    for (var k = 0; k < 36; k++) {
      var f = this.frameItems(this.phase + k * 1.3);
      f.items.forEach(function (it) {
        (it.kind === "dot" ? [it.p] : it.pts || []).forEach(function (p) {
          var q = f.pr(p); all.push(q);
          if (q[0] < minX) minX = q[0]; if (q[0] > maxX) maxX = q[0];
          if (q[1] < minY) minY = q[1]; if (q[1] > maxY) maxY = q[1];
        });
      });
    }
    this.minX = minX; this.maxY = maxY; this.spanX = maxX - minX || 1; this.spanY = maxY - minY || 1;
    // the circle around it all, for round boxes
    var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, r = 0;
    all.forEach(function (q) { var d = Math.hypot(q[0] - cx, q[1] - cy); if (d > r) r = d; });
    this.cx = cx; this.cy = cy; this.rad = r || 1;
  };
  Sketch.prototype.draw = function (now) {
    // time runs at the drawing's own speed and never jumps when the speed changes
    // (a frame's timestamp can be a little older than the last draw, so never step back)
    if (this.last != null) this.clock += Math.max(0, Math.min(0.1, (now - this.last) / 1000)) * this.style.speed;
    this.last = now;
    var t = this.clock, f = this.frameItems(t), items = f.items, v = f.v, sty = this.style;
    if (this.minX === undefined) this.measure();
    var w = this.w, h = this.h, ctx = this.ctx, pad = 3;
    // fit the whole motion inside the box, then anchor it bottom left
    var zoom = Math.min((w - 2 * pad) / this.spanX, (h - 2 * pad) / this.spanY) * this.size;
    var ox = pad - this.minX * zoom, oy = h - pad - this.maxY * zoom;
    if (this.center) { ox = (w - this.spanX * zoom) / 2 - this.minX * zoom; oy = (h + this.spanY * zoom) / 2 - this.maxY * zoom; }
    if (this.round) {   // fill the circle, less a margin of 7% of its width all round
      var d = Math.min(w, h); zoom = d * 0.43 / this.rad * this.size;
      ox = w / 2 - this.cx * zoom; oy = h / 2 - this.cy * zoom;
    }
    function pr(p) { var q = f.pr(p); return [ox + q[0] * zoom, oy + q[1] * zoom]; }
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    var scale = clamp(w / 260, 0.8, 1.6), flat = this.line;
    // in the timeline circles lines keep close to a full pixel, as on the Grasshopper collection:
    // thinner than that and they turn grey and soft
    if (this.round) scale = clamp(w / 110, 0.85, 1.1);
    /* solid faces first, farthest first (painter's order), ground layers before the rest */
    var faces = items.filter(function (it) { return it.kind === "face"; });
    if (faces.length) {
      var az = f.az, ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(v.el), se = Math.sin(v.el);
      faces.forEach(function (it) {
        var cx = 0, cy = 0, cz = 0, n = it.pts.length;
        it.pts.forEach(function (p) { cx += p[0]; cy += p[1]; cz += p[2]; });
        cx /= n; cy /= n; cz /= n;
        it._d = (cx * sa + cy * ca) * ce - cz * se + (it.layer || 0) * 100;
        // light from the upper left of the screen: tops lightest, faces turned right darkest
        if (it.nrm) { var sx = it.nrm[0] * ca - it.nrm[1] * sa; it._shade = it.nrm[2] > 0.5 ? 0 : sx < 0 ? 0.08 : 0.17; }
      });
      faces.sort(function (a, b) { return b._d - a._d; });
      for (var fi = 0; fi < faces.length; fi++) {
        var fc = faces[fi], fink = fc.c === "accent" ? sty.accent : sty.ink;
        ctx.beginPath(); var f0 = pr(fc.pts[0]); ctx.moveTo(f0[0], f0[1]);
        for (var fk = 1; fk < fc.pts.length; fk++) { var fp = pr(fc.pts[fk]); ctx.lineTo(fp[0], fp[1]); }
        ctx.closePath();
        ctx.globalAlpha = 1;
        ctx.fillStyle = fc.fill === "accent" && !flat ? this.accent : this.paper; ctx.fill();
        var sh = fc.fill === "accent" || flat ? 0 : (fc.shade !== undefined ? fc.shade : fc._shade || 0);
        if (sh) { ctx.globalAlpha = sh; ctx.fillStyle = this.ink; ctx.fill(); }
        if (fc.fa !== undefined && fc.fill === "accent") { /* translucent accent fill */ }
        if (fc.stroke !== false) {
          ctx.globalAlpha = (fc.a === undefined ? 0.92 : fc.a) * fink.opacity;
          ctx.setLineDash([]); ctx.strokeStyle = fc.c === "accent" ? this.accent : this.ink; ctx.lineWidth = (fc.w || 1) * scale * fink.weight; ctx.stroke();
        }
      }
    }
    for (var i = 0; i < items.length; i++) {
      var it = items[i], col = it.c === "accent" ? this.accent : this.ink;
      if (it.kind === "face") continue;
      var ink = it.c === "accent" ? sty.accent : sty.ink;
      ctx.globalAlpha = (it.a === undefined ? 0.92 : it.a) * ink.opacity;
      if (!ctx.globalAlpha) continue;
      if (it.kind === "dot") {
        var q = pr(it.p); ctx.beginPath(); ctx.arc(q[0], q[1], (it.r || 2) * scale * Math.sqrt(ink.weight) * (flat ? 0.75 : 1), 0, TAU); ctx.fillStyle = col; ctx.fill(); continue;
      }
      var pts = it.pts; if (!pts || pts.length < 2) continue;
      ctx.beginPath(); var p0 = pr(pts[0]); ctx.moveTo(p0[0], p0[1]);
      for (var k = 1; k < pts.length; k++) { var pk = pr(pts[k]); ctx.lineTo(pk[0], pk[1]); }
      if (it.closed) ctx.closePath();
      ctx.strokeStyle = col; ctx.lineWidth = (it.w || 1) * scale * ink.weight;
      if (it.dash) { ctx.setLineDash(it.dash.map(function (d) { return d * zoom; })); ctx.lineDashOffset = (it.dashOff || 0) * zoom; } else ctx.setLineDash([]);
      ctx.stroke();
    }
    ctx.setLineDash([]); ctx.globalAlpha = 1;
  };

  /* One frame of a drawing as a standalone SVG, the starting point for a logo
     (the logos folder): outlines only, with the solid faces of the thick wall
     drawings hiding the outlines behind them, as on a canvas in line mode.
     opts: t (the moment; default the fullest of a few), size (viewBox, 100),
     margin (6), stroke (line width at weight 1, 1.3), color ("#111"), id (named in a comment). */
  function toSVG(type, opts) {
    opts = opts || {};
    var gen = ART[type] || ART.graph, state = {}, S = opts.size || 100, M = opts.margin == null ? 6 : opts.margin;
    var SW = opts.stroke || 1.3, COL = opts.color || "#111";
    if (gen.init) gen.init(state);
    var v = Object.assign({}, DEF, gen.view);
    function frame(t) {
      var res = gen.step(t, state), items = res, extra = 0;
      if (res && !Array.isArray(res)) { items = res.items; extra = res.az || 0; }
      var az = v.az + v.spin * t + extra, ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(v.el), se = Math.sin(v.el);
      return { items: items, ca: ca, sa: sa, ce: ce, se: se, pr: function (p) { var x1 = p[0] * ca - p[1] * sa, y1 = p[0] * sa + p[1] * ca; return [x1, -(p[2] * ce + y1 * se)]; } };
    }
    function ink(f) {
      var n = 0;
      f.items.forEach(function (it) {
        var pts = it.kind === "dot" ? [] : it.pts || [];
        for (var k = 1; k < pts.length; k++) { var a = f.pr(pts[k - 1]), b = f.pr(pts[k]); n += Math.hypot(b[0] - a[0], b[1] - a[1]) * (it.a === undefined ? 0.92 : it.a); }
      });
      return n;
    }
    var f = null, best = -1;
    if (opts.t != null) f = frame(opts.t);
    else for (var s = 0; s < 24; s++) { var g = frame(s * 1.25), n = ink(g); if (n > best * 1.0001) { best = n; f = g; } }
    // fit the frame in the square
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    f.items.forEach(function (it) { (it.kind === "dot" ? [it.p] : it.pts || []).forEach(function (p) { var q = f.pr(p); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }); });
    var k = (S - 2 * M) / Math.max(x1 - x0, y1 - y0, 1e-6), ox = (S - (x1 - x0) * k) / 2 - x0 * k, oy = (S - (y1 - y0) * k) / 2 - y0 * k;
    function P(p) { var q = f.pr(p); return [ox + q[0] * k, oy + q[1] * k]; }
    function r2(x) { return Math.round(x * 100) / 100; }
    function pt(p) { return r2(p[0]) + " " + r2(p[1]); }
    /* the part of segment a-b inside a convex polygon, as [t0, t1], or null */
    function inside(a, b, poly) {
      var area = 0, n = poly.length, t0 = 0, t1 = 1, eps = 0.05;
      for (var i = 0; i < n; i++) { var p = poly[i], q = poly[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }
      if (Math.abs(area) < 1e-3) return null;                       // seen edge on: hides nothing
      var sg = area > 0 ? 1 : -1;
      for (var j = 0; j < n; j++) {
        var c = poly[j], d = poly[(j + 1) % n], ex = d[0] - c[0], ey = d[1] - c[1], len = Math.hypot(ex, ey) || 1;
        var nx = -ey * sg / len, ny = ex * sg / len;                   // points into the polygon
        var num = nx * (a[0] - c[0]) + ny * (a[1] - c[1]), den = nx * (b[0] - a[0]) + ny * (b[1] - a[1]);
        if (Math.abs(den) < 1e-9) { if (num < eps) return null; continue; }
        var t = (eps - num) / den;
        if (den > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
        if (t0 >= t1) return null;
      }
      return [t0, t1];
    }
    function cut(parts, a, b, poly) {
      var h = inside(a, b, poly); if (!h) return parts;
      var out = [];
      parts.forEach(function (p) {
        if (h[1] <= p[0] || h[0] >= p[1]) { out.push(p); return; }
        if (h[0] > p[0]) out.push([p[0], h[0]]);
        if (h[1] < p[1]) out.push([h[1], p[1]]);
      });
      return out;
    }
    var groups = {}, order = [], dots = [];
    function add(key, d) { if (!groups[key]) { groups[key] = []; order.push(key); } groups[key].push(d); }
    // faces in painter's order; each outline loses what the later faces cover
    var faces = f.items.filter(function (it) { return it.kind === "face"; });
    faces.forEach(function (it) {
      var cx = 0, cy = 0, cz = 0, n = it.pts.length;
      it.pts.forEach(function (p) { cx += p[0]; cy += p[1]; cz += p[2]; });
      cx /= n; cy /= n; cz /= n;
      it._d = (cx * f.sa + cy * f.ca) * f.ce - cz * f.se + (it.layer || 0) * 100;
      it._poly = it.pts.map(P);
    });
    faces.sort(function (a, b) { return b._d - a._d; });
    faces.forEach(function (fc, i) {
      if (fc.stroke === false) return;
      var poly = fc._poly, key = (fc.w || 1) + "|" + (fc.a === undefined ? 0.92 : fc.a) + "|";
      for (var e = 0; e < poly.length; e++) {
        var a = poly[e], b = poly[(e + 1) % poly.length], parts = [[0, 1]];
        for (var j = i + 1; j < faces.length && parts.length; j++) parts = cut(parts, a, b, faces[j]._poly);
        parts.forEach(function (p) {
          if (p[1] - p[0] < 1e-3) return;
          add(key, "M" + pt([a[0] + (b[0] - a[0]) * p[0], a[1] + (b[1] - a[1]) * p[0]]) + "L" + pt([a[0] + (b[0] - a[0]) * p[1], a[1] + (b[1] - a[1]) * p[1]]));
        });
      }
    });
    // lines and dots draw over everything, as on the canvas
    f.items.forEach(function (it) {
      var op = it.a === undefined ? 0.92 : it.a;
      if (!op) return;
      if (it.kind === "dot") { var c = P(it.p); dots.push('<circle cx="' + r2(c[0]) + '" cy="' + r2(c[1]) + '" r="' + r2((it.r || 2) * 0.9) + '"' + (op < 0.999 ? ' fill-opacity="' + r2(op) + '"' : "") + "/>"); return; }
      if (it.kind !== "line" || !it.pts || it.pts.length < 2) return;
      var pts = it.pts.map(P);
      add((it.w || 1) + "|" + op + "|" + (it.dash ? it.dash.map(function (d) { return r2(d * k); }).join(" ") : ""), "M" + pts.map(pt).join("L") + (it.closed ? "Z" : ""));
    });
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + S + " " + S + '" width="' + S + '" height="' + S + '">\n' +
      "<!-- " + (opts.id ? opts.id + ": " : "") + "made by the site from the " + (ART[type] ? type : "graph") + " line drawing. Replace this file with your own logo of the same name. -->\n" +
      '<g fill="none" stroke="' + COL + '" stroke-linecap="round" stroke-linejoin="round">\n' +
      order.map(function (key) {
        var p = key.split("|");
        return '<path d="' + groups[key].join("") + '" stroke-width="' + r2(p[0] * SW) + '"' + (+p[1] < 0.999 ? ' stroke-opacity="' + r2(+p[1]) + '"' : "") + (p[2] ? ' stroke-dasharray="' + p[2] + '"' : "") + "/>";
      }).join("\n") + "\n</g>\n" +
      (dots.length ? '<g fill="' + COL + '" stroke="none">\n' + dots.join("\n") + "\n</g>\n" : "") + "</svg>\n";
  }

  function loop(now) {
    raf = null;
    if (document.hidden) return;
    var any = false;
    sketches.forEach(function (s) { if (s.active) { any = true; s.draw(now); } });
    if (any) raf = requestAnimationFrame(loop);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(loop); }

  window.Covers = {
    has: function (type) { return !!ART[type]; },
    list: function () { return Object.keys(ART); },
    /* change a mounted drawing's style live */
    setStyle: function (canvas, style) {
      sketches.forEach(function (s) { if (s.canvas === canvas) { s.style = styleOf(style); s.resize(); s.draw(performance.now()); } });
      kick();
    },
    styleOf: styleOf,
    unmount: function (canvas) { sketches = sketches.filter(function (s) { return s.canvas !== canvas; }); },
    /* animate several at once (used by the site manager preview) */
    activate: function (canvas) { sketches.forEach(function (s) { if (s.canvas === canvas) s.active = true; }); kick(); },
    /* stop one drawing (it keeps its last frame), for example when it scrolls out of view */
    deactivate: function (canvas) { sketches.forEach(function (s) { if (s.canvas === canvas) s.active = false; }); },
    mount: function (canvas, type, i, style) {
      var s = new Sketch(canvas, type, i || 0, style);
      sketches.push(s); s.draw(performance.now());
      return s;
    },
    /* only the open book animates; the rest keep their last frame */
    setActive: function (canvas) {
      sketches.forEach(function (s) { s.active = s.canvas === canvas; });
      kick();
    },
    refresh: function () {
      var now = performance.now();
      sketches.forEach(function (s) { s.readColors(); s.resize(); s.draw(now); });
      kick();
    },
    ART: ART,
    /* one frame as an SVG logo (see toSVG above) */
    svg: toSVG,
    /* names the tools show for each drawing */
    LABELS: {
      lego: "Modules on water (Lego City)", flyover: "Deck on piers (Space Under Flyover)",
      healing: "Planted frame (Natural Healing)", homestead: "Round huts (Sundar Bari)",
      interior: "Double height room (IDA Interior)", graph: "Node graph (Grasshopper)",
      web: "Browser window", repo: "Branch and files", tower: "Rising floor plates", plan: "Site plan with route",
      target2plan: "Rooms and zone graph (Target2Plan)", kybele: "Greenhouse with vines (Kybele)",
      fabrication: "Triangulated screen (Fabrication)", simulation: "Mud wall dwelling with airflow (Simulation)",
      handloom: "Bamboo frame and loom (Handloom Workers)", roofing: "Sawtooth roof with north light (Metal Roofing)",
      gallery: "Voronoi barrel shell (Architect's Center)", loft: "Twisted loft (Workshop Sessions)",
      sentience: "Eye on legs (Sentience)", residence: "Extended slabs and south wind (Shakharia)",
      renovation: "New floor on old columns (Mazharul)", hotel: "Slab block with a section plane (Golf Hotel)",
      courtyard: "Brick walls around courts (Hasan Residence)", office: "Desks under linear lights (ARI Office)",
      restaurant: "Booths and doodle walls (Gulshan-1)", transport: "Expressway and loop ramp (Transport)",
      award: "Medal on a ribbon (milestone)", book: "Open book turning a page (Flipbook)",
      drape: "Mesh draped over a sphere (Grasshopper collection)", bubbles: "Bubble diagram to plan (Target2Plan)",
      section: "Flyover in section (Space Under Flyover)", screen: "Turning screen panels (Parametric Screening)",
      glasshouse: "Glasshouse, minimal (Kybele)", lattice: "Folded panels, light (Fabrication Works)", cap: "Mortarboard (Graduate Studies)", compass: "Compasses on a sheet (Undergraduate Studies)"
    }
  };
  document.addEventListener("visibilitychange", kick);
})();
