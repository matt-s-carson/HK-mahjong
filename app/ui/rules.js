/**
 * Scoring and How to Play popup (2026-12-10, user's request). Builds the card
 * from the current game's rules, so fan values and house rules always match
 * what the scorer uses. Needs HKMJ_TILES (tile pictures) and HKMJ (payouts).
 *
 * HKMJ_RULESCARD.html(rules, tab) -> card HTML, tab 'scoring' (default) or 'howto'.
 * The two tab buttons carry data-tab; app.js re-renders on click.
 */
(function (g) {
  'use strict';
  var T = g.HKMJ_TILES, H = g.HKMJ;

  // tile kinds: 0-8 Characters, 9-17 Dots, 18-26 Bamboo, 27-30 winds E S W N,
  // 31-33 dragons Red Green White, 34-37 flowers, 38-41 seasons
  var C = function (n) { return n - 1; }, D = function (n) { return 8 + n; }, B = function (n) { return 17 + n; };
  var E = 27, S = 28, W = 29, N = 30, RED = 31, GREEN = 32, WHITE = 33;
  function rep(k, n) { var o = []; for (var i = 0; i < n; i++) o.push(k); return o; }
  function chow(k) { return [k, k + 1, k + 2]; }

  // Example hands: groups of tile kinds (shown with a small gap between sets).
  var EX = {
    all_chows: [chow(C(1)), chow(C(5)), chow(D(3)), chow(B(6)), rep(D(9), 2)],
    concealed_hand: [chow(C(2)), rep(D(4), 3), chow(B(1)), chow(B(5)), rep(RED, 2)],
    all_pungs: [rep(C(2), 3), rep(D(7), 3), rep(B(5), 3), rep(N, 3), rep(C(9), 2)],
    half_flush: [chow(D(1)), chow(D(4)), rep(D(8), 3), rep(E, 3), rep(WHITE, 2)],
    full_flush: [chow(B(1)), chow(B(3)), rep(B(5), 3), chow(B(7)), rep(B(9), 2)],
    voided_suit: [chow(C(2)), chow(C(6)), rep(D(3), 3), chow(D(6)), rep(D(1), 2)],
    seven_pairs: [rep(C(1), 2), rep(C(5), 2), rep(D(2), 2), rep(D(8), 2), rep(B(4), 2), rep(S, 2), rep(GREEN, 2)],
    mixed_terminals: [rep(C(1), 3), rep(D(9), 3), rep(B(1), 3), rep(W, 3), rep(RED, 2)],
    small_three_dragons: [rep(RED, 3), rep(GREEN, 3), chow(C(3)), chow(D(6)), rep(WHITE, 2)],
    great_three_dragons: [rep(RED, 3), rep(GREEN, 3), rep(WHITE, 3), chow(B(2)), rep(C(5), 2)],
    small_four_winds: [rep(E, 3), rep(S, 3), rep(W, 3), chow(D(4)), rep(N, 2)],
    great_four_winds: [rep(E, 3), rep(S, 3), rep(W, 3), rep(N, 3), rep(D(5), 2)],
    all_concealed_pungs: [rep(C(3), 3), rep(D(6), 3), rep(B(8), 3), rep(RED, 3), rep(E, 2)],
    jade_dragon: [chow(B(1)), rep(B(5), 3), chow(B(6)), rep(GREEN, 3), rep(B(9), 2)],
    all_honours: [rep(E, 3), rep(S, 3), rep(RED, 3), rep(WHITE, 3), rep(N, 2)],
    pure_terminals: [rep(C(1), 3), rep(C(9), 3), rep(D(1), 3), rep(B(9), 3), rep(D(9), 2)],
    nine_gates: [[D(1), D(1), D(1), D(2), D(3), D(4), D(5), D(6), D(7), D(8), D(9), D(9), D(9)], [D(5)]],
    thirteen_orphans: [[C(1), C(9), D(1), D(9), B(1), B(9), E, S, W, N, RED, GREEN, WHITE], [RED]],
    flower_hand: [[34, 35, 36, 37, 38, 39, 40]]
  };

  function exHtml(key) {
    var ex = EX[key];
    if (!ex || !T) return '';
    return '<div class="rex small">' + ex.map(function (grp) {
      return '<span class="tiles">' + grp.map(function (k) { return T.tile(k); }).join('') + '</span>';
    }).join('') + '</div>';
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function row(name, fan, desc, ex) {
    return '<tr><td><b>' + esc(name) + '</b><div class="rdesc">' + desc + '</div>' + (ex ? exHtml(ex) : '') + '</td>' +
      '<td class="n">' + fan + '</td></tr>';
  }
  function table(title, note, rows) {
    return '<h3>' + esc(title) + '</h3>' + (note ? '<p>' + note + '</p>' : '') +
      '<table class="rtable"><tr><th>Hand or item</th><th class="n">Fan</th></tr>' + rows.join('') + '</table>';
  }
  function fanTxt(n) { return n + ' fan'; }

  function scoring(r) {
    var std = r.standard_items, lim = r.limit_items, hr = r.house_rules || {};
    var minFan = r.table.min_fan, cap = r.payout_fan_cap || 10, flowers = !!r.table.flower_table;
    var interp = r.interpretations || {};
    var html = '<p>A winning hand is four sets and a pair (14 tiles; a kong counts as a set). A set is a <b>chow</b> ' +
      '(three in a row in one suit) or a <b>pung</b> (three the same); a <b>kong</b> is four the same. ' +
      'Every pattern and bonus the hand has adds fan. You need at least <b>' + fanTxt(minFan) + '</b> to declare a win' +
      (minFan !== 3 ? ' (house rule; the standard minimum is 3)' : '') + '. ' +
      'When a hand can be read more than one way, it scores the reading worth the most.</p>';

    // points
    var tab = r.points_at_fan_limit_10 || {};
    var ks = Object.keys(tab).map(Number).sort(function (a, b) { return a - b; });
    // only the rows a win can reach (1 and 2 fan pay 2 and 4 points since 2026-12-10)
    if (ks.some(function (k) { return k <= minFan; })) ks = ks.filter(function (k) { return k >= minFan; });
    var sd = H && H.selfDrawPay ? H.selfDrawPay(r) : 2;
    var half = (r.payout_scheme || 'full_gun') === 'half_gun';
    html += '<h3>What a win pays</h3><p>Fan sets the base points; ' + cap + ' fan or more is the limit and pays the same as ' + cap + '. ' +
      (half ? 'On a win off a discard, the discarder pays double the base and the other two pay the base. '
        : 'On a win off a discard, the discarder pays four times the base. ') +
      'On a self-draw, each of the other three pays ' + (sd === 1 ? 'the base' : sd + ' × the base') + '.</p>' +
      '<table class="rtable pts"><tr><th>Fan</th>' + ks.map(function (k) { return '<th class="n">' + (k === cap ? k + '+' : k) + '</th>'; }).join('') +
      '</tr><tr><td>Base points</td>' + ks.map(function (k) { return '<td class="n">' + tab[k] + '</td>'; }).join('') + '</tr></table>';
    if (ks.length && minFan < ks[0])
      html += '<p>The points table starts at ' + ks[0] + ' fan, so a win below ' + ks[0] + ' fan pays nothing.</p>';

    // patterns
    var pat = [
      row('All chows', std.all_chows, 'Four chows and a pair.', 'all_chows'),
      row('Concealed hand', std.concealed_hand, 'You showed no sets: nothing claimed and no kong declared (winning on a discard still counts).', 'concealed_hand'),
      row('All pungs', std.all_pungs, 'Four pungs or kongs and a pair.', 'all_pungs'),
      row('Half flush', std.half_flush, 'One suit plus honours (winds and dragons).', 'half_flush'),
      row('Full flush', std.full_flush, 'One suit only, no honours.', 'full_flush'),
      row('Mixed terminals', std.mixed_terminals, 'Pungs and a pair of only 1s, 9s and honours (with at least one honour and one suit). Replaces all pungs.', 'mixed_terminals'),
      row('All concealed pungs', std.all_concealed_pungs, 'Four pungs none claimed from a discard; a discard may finish only the pair. Replaces all pungs and concealed hand.', 'all_concealed_pungs')
    ];
    if (hr.voided_suit && hr.voided_suit.enabled)
      pat.splice(3, 0, row('Voided suit (house rule)', hr.voided_suit.fan, 'Exactly two of the three suits, the third missing (honours allowed).', 'voided_suit'));
    if (hr.seven_pairs && hr.seven_pairs.enabled)
      pat.push(row('Seven pairs (house rule)', hr.seven_pairs.fan, 'Seven different pairs, concealed. Flushes, self-draw and flowers still add fan' +
        (interp.seven_pairs_adds_concealed ? ', and so does concealed hand.' : '; concealed hand does not.'), 'seven_pairs'));
    html += table('Hand patterns', null, pat);

    // honours
    html += table('Honour sets', 'Dragons are Red, Green and White; winds are East, South, West and North. Your seat wind is shown by your name; the round wind is in the table centre.', [
      row('Dragon pung', std.dragon_pung, 'Each pung or kong of dragons.', null),
      row('Seat wind pung', std.seat_wind_pung, 'A pung of your own seat wind.', null),
      row('Round wind pung', std.prevailing_wind_pung, 'A pung of the round wind. As East in the East round the same pung scores both.', null),
      row('Small three dragons', std.small_three_dragons, 'Two dragon pungs and a pair of the third dragon (instead of the dragon pungs).', 'small_three_dragons'),
      row('Great three dragons', std.great_three_dragons, 'Pungs of all three dragons (instead of the dragon pungs).', 'great_three_dragons'),
      row('Small four winds', std.small_four_winds, 'Three wind pungs and a pair of the fourth wind.' +
        (interp.small_four_winds_adds_wind_pungs !== false ? ' Seat and round wind pungs still count.' : ''), 'small_four_winds')
    ]);

    // how you won
    var how = [
      row('Self-draw', std.self_draw, 'You drew the winning tile yourself.', null),
      row('Win on a kong replacement', std.win_on_kong, 'The tile you draw after declaring a kong completes your hand (instead of self-draw).', null),
      row('Win on a double kong', std.double_kong_win, 'Two kongs in a row, then the replacement wins (instead of self-draw).', null),
      row('Robbing the kong', std.robbing_kong, 'You win on the tile another player adds to their pung to make a kong.', null),
      row('Last tile', std.last_tile, 'You win on the last tile before the wall runs out.', null)
    ];
    if (hr.kong_fan && hr.kong_fan.enabled)
      how.push(row('Kongs (house rule)', (hr.kong_fan.fan || 1) + ' each', 'Each kong you declared adds fan on top of everything else.', null));
    html += table('How you won', null, how);

    // flowers
    if (flowers) {
      html += table('Flowers and seasons', 'Flowers and seasons are not part of the hand: when you draw one it is set aside and you draw again. ' +
        'Each set of four is numbered 1 to 4; East is seat 1, South 2, West 3, North 4.', [
        row('No flowers', std.no_flowers, 'You won without any flower or season.', null),
        row('Seat flower', std.seat_flower, 'The flower with your seat number (one fan for the flower, one for the season).', null),
        row('All four flowers or all four seasons', std.full_flower_set, 'A full set of four (instead of the seat flower for that set).', null),
        row('Flower hand', std.flower_hand, 'Holding seven flowers and seasons wins at once, whatever the hand; scored on its own.', 'flower_hand'),
        row('All eight flowers', std.big_flower_hand, 'Holding all eight wins at once; scored on its own.', null)
      ]);
    }

    // limits
    var lims = [
      row('All honours', lim.all_honours, 'Only winds and dragons.', 'all_honours'),
      row('Pure terminals', lim.pure_terminals, 'Only 1s and 9s.', 'pure_terminals'),
      row('Great four winds', lim.great_four_winds, 'Pungs of all four winds.', 'great_four_winds'),
      row('Nine gates', lim.nine_gates, '1112345678999 in one suit, concealed, plus any tile of that suit.', 'nine_gates'),
      row('Thirteen orphans', lim.thirteen_orphans, 'One of each 1, 9 and honour, plus a pair of any of them.', 'thirteen_orphans'),
      row('All kongs', lim.all_kongs, 'Four kongs and a pair.', null),
      row('Heavenly hand', lim.heavenly_hand, 'East (the dealer) is complete with the 14 dealt tiles.', null),
      row('Earthly hand', lim.earthly_hand, 'A player wins on East’s first discard, before any claim.', null),
      row('Human hand', lim.human_hand, 'A player other than East self-draws the win on their first draw, before any claim.', null)
    ];
    var jd = hr.jade_dragons;
    if (jd && jd.enabled)
      lims.splice(3, 0, row('Jade, ruby and pearl dragon (house rule)', jd.fan, 'One suit plus a pung of its dragon and no other honours: Bamboo with Green (jade), Characters with Red (ruby), Dots with White (pearl).', 'jade_dragon'));
    html += table('Limit hands', 'A limit hand scores its own fan on its own, with nothing added. If the same tiles also read as an ordinary hand worth more fan, that reading counts instead; either way a win pays at most the ' + cap + '-fan rate.', lims);
    return html;
  }

  function howto(r) {
    var minFan = r.table.min_fan, reserve = (r.wall && r.wall.dead_wall_reserve) || 14;
    var leftOnly = !(r.calls && r.calls.chow_from_left_only === false);
    var sd = H && H.selfDrawPay ? H.selfDrawPay(r) : 2;
    var p = function (t) { return '<p>' + t + '</p>'; };
    return '<h3>The tiles</h3>' +
      p('There are 144 tiles: three suits (Characters, Dots, Bamboo) numbered 1 to 9, four of each; four of each wind (East, South, West, North); ' +
        'four of each dragon (Red, Green, White); and eight bonus tiles, four flowers and four seasons.') +
      (T ? '<div class="rex small"><span class="tiles">' + [C(1), C(5), C(9)].map(function (k) { return T.tile(k); }).join('') + '</span><span class="tiles">' +
        [D(1), D(5), D(9)].map(function (k) { return T.tile(k); }).join('') + '</span><span class="tiles">' +
        [B(1), B(5), B(9)].map(function (k) { return T.tile(k); }).join('') + '</span><span class="tiles">' +
        [E, S, W, N].map(function (k) { return T.tile(k); }).join('') + '</span><span class="tiles">' +
        [RED, GREEN, WHITE].map(function (k) { return T.tile(k); }).join('') + '</span><span class="tiles">' +
        [34, 38].map(function (k) { return T.tile(k); }).join('') + '</span></div>' : '') +
      '<h3>The aim</h3>' +
      p('Be first to complete a hand of four sets and a pair worth at least ' + minFan + ' fan (see the Scoring tab). ' +
        'A set is a chow (three in a row in one suit, such as 3-4-5 Dots), a pung (three the same) or a kong (four the same).') +
      '<h3>A turn</h3>' +
      p('Everyone starts with 13 tiles. On your turn you draw a tile, then discard one, so you always hold 13 between turns. ' +
        'Play passes to the right (counter-clockwise): East, South, West, North.') +
      p('Flowers and seasons are set aside as soon as you get them, and you draw a replacement. They score fan when you win (see Scoring).') +
      '<h3>Claiming a discard</h3>' +
      p('When someone discards, you can take the tile to complete a set, but you must then show that set face up:') +
      '<ul><li><b>Pung</b> or <b>kong</b>: from any player. Play then continues from you, skipping anyone in between.</li>' +
      '<li><b>Chow</b>: ' + (leftOnly ? 'only from the player on your left (the one who plays just before you).' : 'from any player.') + '</li>' +
      '<li><b>Win</b>: from any player, if the tile completes your hand with at least ' + minFan + ' fan.</li></ul>' +
      p('A win beats a pung or kong, which beats a chow. If two players can win on the same tile, the one next in turn takes it. ' +
        'A claimed set no longer counts as concealed, which loses the concealed-hand fan.') +
      '<h3>Kongs</h3>' +
      p('You can declare a kong from four tiles in your hand (its tiles stay hidden, though it still ends a concealed hand), from three in hand plus a discard, or by adding a drawn tile to a pung you showed earlier. ' +
        'After a kong you draw a replacement tile. Adding to a shown pung lets another player win on that tile ("robbing the kong").') +
      '<h3>The end of a hand</h3>' +
      p('The hand ends when someone wins, or in a wall game when only ' + reserve + ' tiles are left; a wall game pays nothing. ' +
        'On a win off a discard the discarder pays double and the other two pay single; on a self-draw ' +
        (sd === 1 ? 'everyone pays single.' : 'everyone pays ' + sd + ' ×.') + ' The deal then passes to the next player.') +
      '<h3>Rounds</h3>' +
      p('A quick round is one hand. A wind round is four hands, one with each player as East (dealer). A full game is four wind rounds: East, South, West, North.') +
      '<h3>Playing here</h3>' +
      '<ul><li>Click a tile to discard it. When you can claim or win, the buttons light up; keys: W win, P pung, C chow, K kong, Space or Esc pass, Z undo a discard.</li>' +
      '<li>Coach shows, for each discard, the EV bot’s win chance, expected payout and target hand.</li>' +
      '<li>Auto-pass skips claim prompts; Speed sets how fast the bots play.</li></ul>';
  }

  function html(rules, tab) {
    tab = tab === 'howto' ? 'howto' : 'scoring';
    return '<div class="rtabs" role="tablist">' +
      '<button class="rtab' + (tab === 'scoring' ? ' on' : '') + '" data-tab="scoring" role="tab" aria-selected="' + (tab === 'scoring') + '">Scoring</button>' +
      '<button class="rtab' + (tab === 'howto' ? ' on' : '') + '" data-tab="howto" role="tab" aria-selected="' + (tab === 'howto') + '">How to Play</button>' +
      '<button class="rx" id="rulesX" title="Close" aria-label="Close">×</button>' +
      '</div><div class="rbody">' + (tab === 'howto' ? howto(rules) : scoring(rules)) + '</div>' +
      '<div class="btns"><button class="primary" id="rulesClose">Close</button></div>';
  }

  var api = { html: html, EXAMPLES: EX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  g.HKMJ_RULESCARD = api;
})(typeof window !== 'undefined' ? window : globalThis);
