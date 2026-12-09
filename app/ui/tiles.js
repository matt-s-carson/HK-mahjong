/*
 * Original mahjong tiles drawn as inline SVG (milestone 4, second pass).
 *
 * Everything is drawn here: no Unicode mahjong glyphs, no CJK fonts, no
 * images, nothing copied from another game. The Chinese numerals, winds and
 * dragons are hand-placed strokes (GLYPHS) rendered as tapered brush strokes;
 * dots are shaded medallions; bamboo sticks have nodes; 1 bamboo is a bird on
 * a branch; flowers are plum, orchid, chrysanthemum and bamboo; seasons are
 * spring, summer, autumn and winter. Every tile also carries a small Latin
 * index in the corner. The carved two-tone tile body is CSS (.tile).
 *
 * Shared gradients live in one hidden <svg> that the page gets on first use.
 *
 * Kinds as in the engine: 0-8 characters, 9-17 dots, 18-26 bamboo,
 * 27-30 winds E S W N, 31-33 dragons Red Green White, 34-37 flowers, 38-41 seasons.
 */
(function (root) {
  'use strict';
  var W = 40, Hh = 56;
  var INK = '#18223a', RED = '#b8281c', GREEN = '#17734a', BLUE = '#1d4c9a', GOLD = '#d9a21b';
  var WIND_CJK = ['東', '南', '西', '北'], WIND_LAT = ['E', 'S', 'W', 'N'];
  var WIND_NAMES = ['East', 'South', 'West', 'North'];

  function f2(x) { return (Math.round(x * 100) / 100).toString(); }

  // ---------------------------------------------------------------- shared gradients
  var DEFS = '<svg id="hkt-defs" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true"><defs>' +
    radial('hkt-dr', '#f07a5e', '#b8281c', '#7c140c') + radial('hkt-dg', '#5fcf93', '#17734a', '#0b4a2e') +
    radial('hkt-db', '#6f9ee8', '#1d4c9a', '#0f2c63') + radial('hkt-dy', '#ffe08a', '#d9a21b', '#9c6c06') +
    stick('hkt-bg', '#0c4f31', '#3db27a', '#a6e8c4') + stick('hkt-br', '#7c140c', '#d6452f', '#f7a08f') +
    stick('hkt-bb', '#0f2c63', '#3a6fc4', '#a9c6f2') +
    '<linearGradient id="hkt-wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8a5a32"/><stop offset="1" stop-color="#4e301a"/></linearGradient>' +
    '<radialGradient id="hkt-sun" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff2b0"/><stop offset=".55" stop-color="#f5a623"/><stop offset="1" stop-color="#d2611a"/></radialGradient>' +
    '<linearGradient id="hkt-leaf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f2a33a"/><stop offset="1" stop-color="#b8281c"/></linearGradient>' +
    '</defs></svg>';
  function radial(id, a, b, c) {
    return '<radialGradient id="' + id + '" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="' + a + '"/><stop offset=".6" stop-color="' + b +
      '"/><stop offset="1" stop-color="' + c + '"/></radialGradient>';
  }
  function stick(id, dark, mid, light) {
    return '<linearGradient id="' + id + '" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="' + dark + '"/><stop offset=".35" stop-color="' + light +
      '"/><stop offset=".6" stop-color="' + mid + '"/><stop offset="1" stop-color="' + dark + '"/></linearGradient>';
  }
  var defsDone = false;
  function ensureDefs() {
    if (defsDone || typeof document === 'undefined' || !document.body) return;
    if (!document.getElementById('hkt-defs')) document.body.insertAdjacentHTML('afterbegin', DEFS);
    defsDone = true;
  }

  // ---------------------------------------------------------------- brush glyphs
  // Each glyph is a list of strokes in a 20 x 20 box.
  var GLYPHS = {
    1: [[[2, 10.6], [18, 9.4]]],
    2: [[[5, 6], [15, 5.4]], [[2, 14.6], [18, 13.8]]],
    3: [[[5, 3.5], [15, 3]], [[6, 9.6], [14, 9.2]], [[2, 16.4], [18, 15.6]]],
    4: [[[3, 4], [3, 17]], [[3, 4], [17, 4], [17, 17]], [[3, 16], [17, 16]], [[8, 4], [8, 9], [5.5, 12]], [[12, 4], [12, 11], [14.5, 11]]],
    5: [[[4, 3], [16, 3]], [[9.5, 3], [8, 16.5]], [[4, 9.5], [14.5, 9.5], [14, 16.5]], [[2, 16.5], [18, 16.5]]],
    6: [[[9, 1.5], [11, 4.5]], [[2.5, 7], [17.5, 7]], [[7.5, 10], [3.5, 17]], [[12.5, 10], [16.5, 16.5]]],
    7: [[[2.5, 9.5], [17.5, 7]], [[8.5, 2], [8.5, 14.5], [10.5, 17], [17.5, 17], [18, 14]]],
    8: [[[8, 3.5], [7.5, 10], [2.5, 17]], [[12, 3.5], [13, 10.5], [18, 16.5]]],
    9: [[[9, 1.5], [8.5, 9], [3, 17.5]], [[3.5, 7], [13, 7], [13, 15], [15, 17.5], [18, 17.5], [18.3, 14.5]]],
    wan: [[[2, 3.5], [18, 3.5]], [[7, 1], [7, 6]], [[13, 1], [13, 6]], [[5, 7], [5, 12]], [[5, 7], [15, 7], [15, 12]], [[5, 12], [15, 12]],
      [[10, 7], [10, 12]], [[5, 9.5], [15, 9.5]], [[3, 19], [3, 14], [17, 14], [17, 18.5], [15, 19]], [[10, 12], [10, 15.5]], [[7.5, 18], [11, 15.5], [13, 18]]],
    E: [[[3, 4], [17, 4]], [[5, 6.5], [5, 13]], [[5, 6.5], [15, 6.5], [15, 13]], [[5, 9.8], [15, 9.8]], [[5, 13], [15, 13]], [[10, 1], [10, 19]],
      [[9, 13.5], [3, 18.5]], [[11, 13.5], [17, 18.5]]],
    S: [[[3, 3.5], [17, 3.5]], [[10, 0.8], [10, 6.5]], [[4, 6.5], [4, 19]], [[4, 6.5], [16, 6.5], [16, 18], [14, 19]], [[7.5, 8.5], [8.5, 10.5]],
      [[12.5, 8.5], [11.5, 10.5]], [[6.5, 12], [13.5, 12]], [[6.5, 15], [13.5, 15]], [[10, 12], [10, 18.5]]],
    W: [[[2, 3], [18, 3]], [[4, 7], [4, 18]], [[4, 7], [16, 7], [16, 18]], [[4, 17], [16, 17]], [[8, 3], [8, 10.5], [5.5, 13]], [[12, 3], [12, 12], [15.5, 12]]],
    N: [[[7, 2], [7, 17.5]], [[2.5, 8], [7, 8]], [[2, 15.5], [7, 13]], [[13, 2], [13, 16], [15, 18], [18, 18], [18.3, 15]], [[13, 9.5], [18, 7]]],
    zhong: [[[3, 6], [3, 14.5]], [[3, 6], [17, 6], [17, 14.5]], [[3, 14], [17, 14]], [[10, 1], [10, 19.5]]],
    fa: [[[2, 2.5], [7.5, 2.5], [4, 7]], [[5, 5], [7.5, 6.5]], [[12.5, 1], [11.5, 3]], [[11, 3.5], [17, 3.5]], [[14, 3.5], [18, 7]], [[12.5, 6], [15.5, 4.8]],
      [[3, 8.5], [8, 8.5], [8, 11.5], [3.5, 11.5], [3, 14.5], [8.5, 14.5], [8.5, 18.5], [6.5, 19.5]],
      [[12, 8.5], [11, 12]], [[12, 8.5], [16, 8.5], [16, 11], [18, 12]], [[11, 13.5], [17, 13.5], [11.5, 19.5]], [[12.5, 15.5], [18.5, 19.5]]]
  };

  /** Width of a brush stroke along its length (t from 0 to 1): a pressed
   *  start, an even body and a lifted, tapering end. */
  function brushWidth(w, t) {
    if (t < 0.12) return w * (1.16 - 0.11 * t / 0.12);
    return w * (1.05 - 0.45 * (t - 0.12) / 0.88);
  }

  /** One stroke as a filled outline plus round blobs at its start, joints and end. */
  function brushStroke(pts, w) {
    var segs = [], L = 0, i;
    for (i = 1; i < pts.length; i++) {
      var dx = pts[i][0] - pts[i - 1][0], dy = pts[i][1] - pts[i - 1][1], l = Math.sqrt(dx * dx + dy * dy);
      if (l > 0) { segs.push({ a: pts[i - 1], b: pts[i], l: l, at: L }); L += l; }
    }
    if (!segs.length) return '';
    var left = [], right = [], blobs = '';
    segs.forEach(function (s, si) {
      var nx = -(s.b[1] - s.a[1]) / s.l, ny = (s.b[0] - s.a[0]) / s.l, n = Math.max(2, Math.ceil(s.l / 1.2));
      for (var k = 0; k <= n; k++) {
        var t = (s.at + s.l * k / n) / L, hw = brushWidth(w, t) / 2;
        var x = s.a[0] + (s.b[0] - s.a[0]) * k / n, y = s.a[1] + (s.b[1] - s.a[1]) * k / n;
        left.push(f2(x + nx * hw) + ' ' + f2(y + ny * hw));
        right.push(f2(x - nx * hw) + ' ' + f2(y - ny * hw));
      }
      if (si > 0) blobs += '<circle cx="' + s.a[0] + '" cy="' + s.a[1] + '" r="' + f2(brushWidth(w, s.at / L) / 2) + '"/>';
    });
    var first = segs[0].a, last = segs[segs.length - 1].b;
    blobs += '<circle cx="' + first[0] + '" cy="' + first[1] + '" r="' + f2(brushWidth(w, 0) / 2) + '"/>' +
      '<circle cx="' + last[0] + '" cy="' + last[1] + '" r="' + f2(brushWidth(w, 1) / 2) + '"/>';
    return '<path d="M' + left.join('L') + 'L' + right.reverse().join('L') + 'Z"/>' + blobs;
  }

  var glyphCache = {};
  /** A brush glyph centred on (cx, cy), `size` units tall. w: stroke width in glyph units. */
  function glyph(name, cx, cy, size, col, w) {
    var key = name + '|' + (w || 2);
    var body = glyphCache[key] || (glyphCache[key] = GLYPHS[name].map(function (st) { return brushStroke(st, w || 2); }).join(''));
    return '<g fill="' + col + '" transform="translate(' + f2(cx - size / 2) + ' ' + f2(cy - size / 2) + ') scale(' + f2(size / 20) + ')">' + body + '</g>';
  }
  var WIND_GLYPH = ['E', 'S', 'W', 'N'];

  function text(x, y, s, size, fill, o) {
    o = o || {};
    return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" fill="' + fill + '" text-anchor="' + (o.anchor || 'middle') +
      '" font-family="system-ui,sans-serif" font-weight="' + (o.weight || 700) + '"' + (o.ls ? ' letter-spacing="' + o.ls + '"' : '') + '>' + s + '</text>';
  }
  function index(n, fill) { return text(3.6, 8.6, n, 7, fill || INK, { anchor: 'start', weight: 800 }); }
  function caption(s, fill) { return text(20, 53.2, s, 4.6, fill, { ls: 0.4 }); }

  // ---------------------------------------------------------------- dots
  var DOTS = {
    2: [[20, 16], [20, 41]], 3: [[11, 13], [20, 28.5], [29, 44]],
    4: [[12.5, 16], [27.5, 16], [12.5, 40], [27.5, 40]], 5: [[11.5, 14], [28.5, 14], [20, 28], [11.5, 42], [28.5, 42]],
    6: [[13, 12], [27, 12], [13, 28], [27, 28], [13, 44], [27, 44]],
    7: [[9.5, 10], [20, 15], [30.5, 20], [13, 33], [27, 33], [13, 45], [27, 45]],
    8: [[13, 9.5], [27, 9.5], [13, 21.5], [27, 21.5], [13, 33.5], [27, 33.5], [13, 45.5], [27, 45.5]],
    9: [[9.8, 12], [20, 12], [30.2, 12], [9.8, 28], [20, 28], [30.2, 28], [9.8, 44], [20, 44], [30.2, 44]]
  };
  var GRAD = { r: 'url(#hkt-dr)', g: 'url(#hkt-dg)', b: 'url(#hkt-db)' }, SOLID = { r: RED, g: GREEN, b: BLUE };
  function medallion(x, y, r, c) {
    return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + GRAD[c] + '"/>' +
      '<circle cx="' + x + '" cy="' + y + '" r="' + f2(r * 0.74) + '" fill="#fbf6e6"/>' +
      '<circle cx="' + x + '" cy="' + y + '" r="' + f2(r * 0.55) + '" fill="none" stroke="' + SOLID[c] + '" stroke-width="' + f2(r * 0.16) +
      '" stroke-dasharray="' + f2(r * 0.22) + ' ' + f2(r * 0.17) + '"/>' +
      '<circle cx="' + x + '" cy="' + y + '" r="' + f2(r * 0.3) + '" fill="' + GRAD[c] + '"/>' +
      '<circle cx="' + f2(x - r * 0.35) + '" cy="' + f2(y - r * 0.42) + '" r="' + f2(r * 0.16) + '" fill="#fff" opacity=".55"/>';
  }
  function oneDot() {
    var s = '';
    for (var a = 0; a < 16; a++) {
      var ang = a * 22.5, rad = ang * Math.PI / 180, x = 20 + 13.2 * Math.sin(rad), y = 28.5 - 13.2 * Math.cos(rad);
      s += '<ellipse cx="' + f2(x) + '" cy="' + f2(y) + '" rx="1.6" ry="3" transform="rotate(' + ang + ' ' + f2(x) + ' ' + f2(y) + ')" fill="' + (a % 2 ? GREEN : '#2a9a63') + '"/>';
    }
    return s + '<circle cx="20" cy="28.5" r="10.6" fill="url(#hkt-db)"/><circle cx="20" cy="28.5" r="8.4" fill="#fbf6e6"/>' +
      '<circle cx="20" cy="28.5" r="6.8" fill="none" stroke="' + RED + '" stroke-width="1.4" stroke-dasharray="1.8 1.3"/>' +
      '<circle cx="20" cy="28.5" r="4.4" fill="url(#hkt-dr)"/><circle cx="20" cy="28.5" r="1.6" fill="#fbf6e6"/>' +
      '<circle cx="17" cy="24.6" r="1.3" fill="#fff" opacity=".5"/>' + index(1, BLUE);
  }
  function dotsSvg(n) {
    if (n === 1) return oneDot();
    var r = n === 2 ? 8 : n === 3 ? 6.8 : n <= 5 ? 6.6 : n === 6 ? 6 : n === 7 ? 5.4 : n === 8 ? 5.4 : 5.2;
    return DOTS[n].map(function (p, i) {
      var c = (n === 5 || n === 9) && i === Math.floor(n / 2) ? 'r' : n === 7 && i < 3 ? 'g' : n === 7 ? 'r' :
        n === 3 ? ['b', 'r', 'g'][i] : n === 9 ? ['b', 'b', 'b', 'r', 'r', 'r', 'g', 'g', 'g'][i] : n === 6 ? (i < 2 ? 'g' : 'r') :
        n === 8 ? 'b' : i % 2 ? 'g' : 'b';
      return medallion(p[0], p[1], r, c);
    }).join('') + index(n, BLUE);
  }

  // ---------------------------------------------------------------- bamboo
  var BAM = {
    2: [[20, 16.5], [20, 40.5]], 3: [[20, 16.5], [13, 40.5], [27, 40.5]],
    4: [[13, 16.5], [27, 16.5], [13, 40.5], [27, 40.5]], 5: [[10.5, 16.5], [29.5, 16.5], [20, 28.5], [10.5, 40.5], [29.5, 40.5]],
    6: [[10, 16.5], [20, 16.5], [30, 16.5], [10, 40.5], [20, 40.5], [30, 40.5]],
    7: [[20, 11], [10, 28.5], [20, 28.5], [30, 28.5], [10, 45.5], [20, 45.5], [30, 45.5]],
    8: [[8.5, 16.5], [16.5, 16.5], [23.5, 16.5], [31.5, 16.5], [8.5, 40.5], [16.5, 40.5], [23.5, 40.5], [31.5, 40.5]],
    9: [[10, 11], [20, 11], [30, 11], [10, 28.5], [20, 28.5], [30, 28.5], [10, 45.5], [20, 45.5], [30, 45.5]]
  };
  var BAMG = { g: 'url(#hkt-bg)', r: 'url(#hkt-br)', b: 'url(#hkt-bb)' }, BAMD = { g: '#0c4f31', r: '#7c140c', b: '#0f2c63' };
  function stickSvg(x, y, h, c, w) {
    w = w || 5.4;
    var x0 = f2(x - w / 2), y0 = y - h / 2, d = BAMD[c];
    return '<rect x="' + x0 + '" y="' + f2(y0) + '" width="' + w + '" height="' + f2(h) + '" rx="' + f2(w * 0.45) + '" fill="' + BAMG[c] + '"/>' +
      // a node in the middle and a cap at each end
      '<rect x="' + f2(x - w / 2 - 0.5) + '" y="' + f2(y - 0.9) + '" width="' + f2(w + 1) + '" height="1.8" rx=".9" fill="' + d + '"/>' +
      '<rect x="' + f2(x - w / 2 + 0.6) + '" y="' + f2(y - 0.25) + '" width="' + f2(w - 1.2) + '" height=".5" fill="#fff" opacity=".45"/>' +
      '<path d="M' + f2(x - w / 2 + 0.9) + ' ' + f2(y0 + 1.6) + 'h' + f2(w - 1.8) + 'M' + f2(x - w / 2 + 0.9) + ' ' + f2(y0 + h - 1.6) + 'h' + f2(w - 1.8) +
      '" stroke="' + d + '" stroke-width=".7" opacity=".8"/>';
  }
  /** 1 bamboo: an original songbird perched on a bamboo branch. */
  function birdSvg() {
    return '<path d="M5 47 C 14 44 24 43 35 45" stroke="url(#hkt-wood)" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
      '<path d="M27 44 l4 -5 M12 45.5 l-3 4" stroke="' + GREEN + '" stroke-width="1.3" stroke-linecap="round"/>' +
      '<path d="M31 39 q 3 -2 5 -1 q -2 2 -5 1Z M9 49.5 q -3 1 -4 3 q 3 0 4 -3Z" fill="' + GREEN + '"/>' +
      // tail feathers
      '<path d="M14 33 C 9 38 6 43 4 50 C 9 46 12 42 16 36Z" fill="url(#hkt-db)"/>' +
      '<path d="M15 34 C 12 40 11 45 11 52 C 14 47 16 42 18 36Z" fill="url(#hkt-dr)"/>' +
      '<path d="M17 35 C 16 41 17 46 19 51 C 20 46 20 41 20 36Z" fill="url(#hkt-dg)"/>' +
      '<circle cx="6.6" cy="46" r="1.1" fill="' + GOLD + '"/><circle cx="12" cy="48" r="1.1" fill="' + GOLD + '"/><circle cx="18.6" cy="47" r="1.1" fill="' + GOLD + '"/>' +
      // body, breast, wing
      '<path d="M13 32 C 12 23 18 18 25 19 C 31 20 32 27 29 33 C 26 38 17 39 13 32Z" fill="url(#hkt-dg)"/>' +
      '<path d="M26 22 C 31 25 30 32 26 36 C 28 30 28 26 26 22Z" fill="' + GOLD + '" opacity=".85"/>' +
      '<path d="M15 27 C 19 24 24 26 25 30 C 21 31 17 31 14 33Z" fill="url(#hkt-db)"/>' +
      '<path d="M17 28.5 q 3 -1 6 1 M16.5 30.5 q 3 -.6 6 .8" stroke="#a9c6f2" stroke-width=".5" fill="none"/>' +
      // head, crest, eye, beak
      '<circle cx="26.5" cy="16.5" r="5" fill="url(#hkt-dg)"/>' +
      '<path d="M24 12.5 C 23 9 25 7 27 6.5 C 26 8.5 27 10 28.5 11.8Z" fill="url(#hkt-dr)"/>' +
      '<circle cx="28" cy="15.6" r="1.5" fill="#fbf6e6"/><circle cx="28.4" cy="15.6" r=".8" fill="' + INK + '"/>' +
      '<path d="M31 16.2 L36 17.8 L31 19Z" fill="' + GOLD + '"/>' +
      '<path d="M22 37.5 l-.5 6 M25 37 l.5 6.5" stroke="#8a5a32" stroke-width=".9" stroke-linecap="round"/>' + index(1, GREEN);
  }
  function bambooSvg(n) {
    if (n === 1) return birdSvg();
    var h = n <= 6 || n === 8 ? 19 : 13.5, w = n === 8 ? 4.6 : 5.4;
    return BAM[n].map(function (p, i) {
      var c = (n === 5 && i === 2) || (n === 7 && i === 0) || (n === 9 && i % 3 === 1) ? 'r' : n === 9 && i < 3 ? 'b' : n === 8 && (i === 1 || i === 6) ? 'r' : 'g';
      return stickSvg(p[0], p[1], h, c, w);
    }).join('') + index(n, GREEN);
  }

  // ---------------------------------------------------------------- characters, winds, dragons
  function charSvg(n) {
    return glyph(n, 20.5, 17.5, 16.5, INK, 2.3) + glyph('wan', 20, 39.5, 21, RED, 1.75) + index(n, INK);
  }
  function windSvg(i) {
    return glyph(WIND_GLYPH[i], 20, 28.5, 26, INK, 2.1) + caption(WIND_NAMES[i].toUpperCase(), BLUE) + index(WIND_LAT[i], BLUE);
  }
  function dragonSvg(i) {
    if (i === 0) return glyph('zhong', 20, 27.5, 28, RED, 2.6) + caption('RED', RED) + index('R', RED);
    if (i === 1) return glyph('fa', 20, 27.5, 27, GREEN, 1.85) + caption('GREEN', GREEN) + index('G', GREEN);
    // white dragon: a double frame with corner blocks
    var c = '';
    [[10, 12], [30, 12], [10, 46], [30, 46]].forEach(function (p) {
      c += '<rect x="' + (p[0] - 1.8) + '" y="' + (p[1] - 1.8) + '" width="3.6" height="3.6" fill="' + BLUE + '"/>';
    });
    return '<rect x="10" y="12" width="20" height="34" rx="1" fill="none" stroke="' + BLUE + '" stroke-width="2"/>' +
      '<rect x="13.2" y="15.2" width="13.6" height="27.6" rx=".6" fill="none" stroke="' + BLUE + '" stroke-width=".9" stroke-dasharray="2.2 1.2"/>' +
      c + caption('WHITE', BLUE) + index('Wh', BLUE);
  }

  // ---------------------------------------------------------------- flowers (plum, orchid, chrysanthemum, bamboo) and seasons
  function blossom(x, y, r, col) {
    var s = '';
    for (var a = 0; a < 5; a++) {
      var rad = (a * 72 - 90) * Math.PI / 180;
      s += '<circle cx="' + f2(x + r * Math.cos(rad)) + '" cy="' + f2(y + r * Math.sin(rad)) + '" r="' + f2(r * 0.85) + '" fill="' + col + '"/>';
    }
    return s + '<circle cx="' + x + '" cy="' + y + '" r="' + f2(r * 0.55) + '" fill="' + GOLD + '"/><circle cx="' + x + '" cy="' + y + '" r="' + f2(r * 0.22) + '" fill="#b8281c"/>';
  }
  function leaf(x, y, len, wid, ang, fill) {
    return '<path d="M0 0 C ' + f2(len * 0.3) + ' ' + f2(-wid) + ' ' + f2(len * 0.7) + ' ' + f2(-wid) + ' ' + len + ' 0 C ' + f2(len * 0.7) + ' ' + f2(wid) + ' ' +
      f2(len * 0.3) + ' ' + f2(wid) + ' 0 0Z" fill="' + fill + '" transform="translate(' + x + ' ' + y + ') rotate(' + ang + ')"/>';
  }
  var FLOWER_ART = [
    function plum() {
      return '<path d="M7 50 C 12 42 16 38 22 33 C 28 28 31 22 30 13 M22 33 C 18 30 13 27 10 20" stroke="url(#hkt-wood)" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
        blossom(29.5, 13, 3.4, '#e86a8f') + blossom(22.5, 32.5, 3.6, '#d94a78') + blossom(10.5, 20, 3, '#f08aa8') +
        '<circle cx="15" cy="43" r="1.7" fill="#e86a8f"/><circle cx="33" cy="23" r="1.5" fill="#f08aa8"/>';
    },
    function orchid() {
      var p = '';
      [0, 120, 240].forEach(function (a) { p += '<ellipse cx="23" cy="13.5" rx="2.6" ry="5.2" fill="#8e44ad" transform="rotate(' + a + ' 23 18)"/>'; });
      return '<path d="M20 50 C 14 40 9 32 5 23 M20 50 C 22 38 27 30 35 25 M20 50 C 18 40 17 32 18 24" stroke="' + GREEN + '" stroke-width="1.6" fill="none" stroke-linecap="round"/>' +
        '<path d="M18 24 C 19 21 21 19 23 18" stroke="' + GREEN + '" stroke-width="1" fill="none"/>' + p +
        '<circle cx="23" cy="18" r="1.8" fill="' + GOLD + '"/><path d="M21.5 19.5 q 1.5 2.5 3 0" stroke="#5b2a72" stroke-width=".8" fill="none"/>' +
        '<circle cx="10" cy="34" r="1.6" fill="#b06ccf"/>';
    },
    function chrysanthemum() {
      var s = '<path d="M20 50 C 20 44 21 38 20 32" stroke="' + GREEN + '" stroke-width="1.6" fill="none"/>' + leaf(20, 44, 9, 2.6, -35, GREEN) + leaf(20, 40, 8, 2.4, 205, '#2a9a63');
      for (var a = 0; a < 18; a++) s += '<ellipse cx="20" cy="13.5" rx="1.5" ry="6" fill="#e09a12" transform="rotate(' + (a * 20) + ' 20 21)"/>';
      for (a = 0; a < 12; a++) s += '<ellipse cx="20" cy="16.5" rx="1.2" ry="4" fill="#f5c542" transform="rotate(' + (a * 30 + 15) + ' 20 21)"/>';
      return s + '<circle cx="20" cy="21" r="2.6" fill="#b8661a"/>';
    },
    function bamboo() {
      return stickSvg(15, 30, 38, 'g', 3.6) + stickSvg(25, 33, 30, 'g', 3) +
        leaf(16, 18, 11, 2.4, -25, GREEN) + leaf(16, 22, 10, 2.2, 15, '#2a9a63') + leaf(25, 24, 10, 2.2, 200, GREEN) + leaf(26, 30, 9, 2, -10, '#2a9a63');
    }
  ];
  var SEASON_ART = [
    function spring() {
      return '<ellipse cx="20" cy="46" rx="12" ry="3.4" fill="#8a5a32"/>' +
        '<path d="M20 45 C 20 38 19 31 20 24" stroke="' + GREEN + '" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
        leaf(20, 30, 11, 3.4, -150, '#2a9a63') + leaf(20, 25, 11, 3.4, -30, GREEN) +
        '<circle cx="20" cy="22" r="2.6" fill="#e86a8f"/>' +
        '<path d="M9 9 q 1 3 0 4 q -1 -1 0 -4Z M30 7 q 1 3 0 4 q -1 -1 0 -4Z M33 15 q 1 3 0 4 q -1 -1 0 -4Z" fill="#6f9ee8"/>';
    },
    function summer() {
      var s = '';
      for (var a = 0; a < 12; a++) s += '<path d="M20 9 L22 15 L18 15Z" fill="#f5a623" transform="rotate(' + (a * 30) + ' 20 27)"/>';
      return s + '<circle cx="20" cy="27" r="9" fill="url(#hkt-sun)"/>' +
        '<path d="M6 46 q 4 -3 8 0 t 8 0 t 8 0 t 8 0" stroke="#3a6fc4" stroke-width="1.5" fill="none"/>';
    },
    function autumn() {
      var pts = [], i;
      for (i = 0; i < 10; i++) {
        var a = (-90 + i * 36) * Math.PI / 180, r = i % 2 ? 6 : (i === 4 || i === 6 ? 10 : 14);
        pts.push(f2(20 + r * Math.cos(a)) + ' ' + f2(26 + r * Math.sin(a)));
      }
      return '<path d="M' + pts.join('L') + 'Z" fill="url(#hkt-leaf)" stroke="#8c1d12" stroke-width=".6" stroke-linejoin="round"/>' +
        '<path d="M20 26 L20 46 M20 26 L20 13 M20 26 L33 21.5 M20 26 L7 21.5 M20 26 L28 37 M20 26 L12 37" stroke="#8c1d12" stroke-width=".7"/>' +
        '<path d="M20 40 q 1 5 -1 9" stroke="#8c1d12" stroke-width="1.4" fill="none" stroke-linecap="round"/>';
    },
    function winter() {
      var s = '';
      for (var a = 0; a < 6; a++) {
        s += '<g transform="rotate(' + (a * 60) + ' 20 27)"><path d="M20 27 L20 13 M20 18 L16.5 14.5 M20 18 L23.5 14.5 M20 22.5 L17.5 20 M20 22.5 L22.5 20" stroke="#2f6fb8" stroke-width="1.5" stroke-linecap="round" fill="none"/></g>';
      }
      return s + '<circle cx="20" cy="27" r="2.4" fill="#6f9ee8"/>';
    }
  ];
  function flowerSvg(k) {
    var season = k >= 38, n = (k - 34) % 4;
    var col = season ? '#1d6fa3' : '#b03a72';
    return (season ? SEASON_ART : FLOWER_ART)[n]() + index(n + 1, col) +
      caption(season ? ['SPRING', 'SUMMER', 'AUTUMN', 'WINTER'][n] : ['PLUM', 'ORCHID', 'CHRYSANTH.', 'BAMBOO'][n], col);
  }

  var cache = {};
  /** Inner SVG for a tile face. */
  function faceSvg(k) {
    if (cache[k]) return cache[k];
    var body;
    if (k < 9) body = charSvg(k + 1);
    else if (k < 18) body = dotsSvg(k - 8);
    else if (k < 27) body = bambooSvg(k - 17);
    else if (k < 31) body = windSvg(k - 27);
    else if (k < 34) body = dragonSvg(k - 31);
    else body = flowerSvg(k);
    return (cache[k] = '<svg viewBox="0 0 ' + W + ' ' + Hh + '" aria-hidden="true">' + body + '</svg>');
  }

  /** Readable name: '5 Dots', 'East wind', 'Red dragon', 'Flower 2'. */
  function name(k) {
    if (k < 27) return (k % 9 + 1) + ' ' + ['Characters', 'Dots', 'Bamboo'][Math.floor(k / 9)];
    if (k < 31) return WIND_NAMES[k - 27] + ' wind';
    if (k < 34) return ['Red', 'Green', 'White'][k - 31] + ' dragon';
    return (k < 38 ? 'Flower ' : 'Season ') + ((k - 34) % 4 + 1);
  }

  /** HTML for one tile. o: {cls, data (tile index attribute), title} */
  function tile(k, o) {
    o = o || {};
    ensureDefs();
    return '<span class="tile' + (o.cls ? ' ' + o.cls : '') + '"' + (o.data !== undefined ? ' data-k="' + o.data + '"' : '') +
      ' title="' + name(k) + '" role="img" aria-label="' + name(k) + '">' + faceSvg(k) + '</span>';
  }
  function back(cls) { return '<span class="tile back' + (cls ? ' ' + cls : '') + '" aria-hidden="true"></span>'; }

  /** A prevailing-wind emblem for the table centre (a standalone SVG). */
  function windEmblem(i, col) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + glyph(WIND_GLYPH[i], 12, 12, 21, col || 'currentColor', 2) + '</svg>';
  }

  root.HKMJ_TILES = { faceSvg: faceSvg, tile: tile, back: back, name: name, windEmblem: windEmblem, WIND_NAMES: WIND_NAMES, WIND_CJK: WIND_CJK };
})(typeof globalThis !== 'undefined' ? globalThis : this);
