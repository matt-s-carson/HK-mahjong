/*
 * HK mahjong page (milestones 3 and 4): you against three bots, with an
 * optional coach, undo for a misclicked discard and lifetime stats.
 * Needs HKMJ, HKMJ_BOTS, HKMJ_RULES, HKMJ_SESSION, HKMJ_TILES, HKMJ_COACH and HKMJ_STATS.
 */
(function () {
  'use strict';
  var H = window.HKMJ, B = window.HKMJ_BOTS, SS = window.HKMJ_SESSION, T = window.HKMJ_TILES, BASE_RULES = window.HKMJ_RULES;
  var RULES = BASE_RULES;      // the current game's rules: the base rules with its house options (set when a game starts)
  var C = window.HKMJ_COACH, STATS = window.HKMJ_STATS;
  var REF = window.HKMJ_REFEREE, CL = window.HKMJ_CLIENT;     // online multiplayer (2026-12-09)
  var ROOM = window.HKMJ_ROOM, PN = window.HKMJ_PEERNET;
  var MP_KEY = 'hkmj.online.v1';         // {code, token, name, player}: lets a friend's page take its seat back
  var HALF_GUN = (RULES.payout_scheme || 'full_gun') === 'half_gun';
var RULES_FLOWERS = !!(RULES.table && RULES.table.flower_table);   // seat flowers and full sets score fan
  var SAVE_KEY = 'hkmj.save.v1', PREF_KEY = 'hkmj.prefs.v1', STATS_KEY = 'hkmj.stats.v1';
  var SPEEDS = { slow: 1100, normal: 650, fast: 260, instant: 0 };
  // how long a discard can be taken back before the next player acts
  var UNDO_MS = { slow: 1800, normal: 1400, fast: 1000, instant: 800 };
  var MODES = [
    ['quick', 'Quick round', 'One hand.'],
    ['wind_round', 'One wind round', 'An East round: at least 4 hands, about 8.'],
    ['full', 'Full game', 'Four wind rounds: at least 16 hands, about 30 (45–60 minutes).']];
  var MODE_NAME = { quick: 'Quick round', wind_round: 'One wind round', full: 'Full game' };
  var BOT_TYPES = [
    ['ev', 'EV', 'Balances win chance against hand value (the default).'],
    ['standard', 'Standard', 'Plays for the quickest legal win.'],
    ['gambler', 'Gambler', 'Chases big hands.']];
  var BOT_NAME = { ev: 'EV', standard: 'Standard', gambler: 'Gambler' };
  var REL = ['You', 'Right', 'Across', 'Left'];
  var WIND_LETTER = 'ESWN';

  var ITEM_NAMES = STATS.ITEM_NAMES;

  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function signed(n) { return n > 0 ? '+' + n : String(n); }
  function sameOpt(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  // ---------------------------------------------------------------- storage
  function store(key, val) { try { if (val === null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* storage off */ } }
  function load(key) { try { var s = localStorage.getItem(key); return s ? JSON.parse(s) : null; } catch (e) { return null; } }

  function defaultPrefs() {
    return { mode: 'full', speed: 'normal', autoPass: false, coach: false, house: SS.houseOf(BASE_RULES),
      bots:[{ type: 'ev', difficulty: B.DEFAULT_DIFFICULTY }, { type: 'ev', difficulty: B.DEFAULT_DIFFICULTY }, { type: 'ev', difficulty: B.DEFAULT_DIFFICULTY }] };
  }
  var prefs = Object.assign(defaultPrefs(), load(PREF_KEY) || {});
  // Every house rule starts ticked each time the page loads (user's request 2026-12-09); the
  // minimum fan keeps the last choice. Unticking still works for that visit and its saves.
  prefs.house = Object.assign({}, SS.normHouse(prefs.house, BASE_RULES), { kong_fan: true, voided_suit: true, seven_pairs: true, jade_dragons: true });
  // the host's table settings for online games (2026-12-09): claim window 10 s, no turn timer, coach off
  prefs.online = Object.assign({ claimMs: 10000, turnMs: 0, coach: false }, prefs.online || {});
  var CLAIM_CHOICES = [0, 5, 8, 10, 15, 20, 30], TURN_CHOICES = [0, 15, 20, 30, 45, 60, 90];
  function savePrefs() { store(PREF_KEY, prefs); }

  // ---------------------------------------------------------------- state
  // pending: a discard waiting out its undo window; coach: advice for the open prompt;
  // cursor: keyboard position in the hand
  var st = { ses: null, prompt: null, resolve: null, pick: null, queued: null, token: 0, pending: null, coach: null, cursor: -1 };

  function saveGame() { if (st.ses && !st.ses.remote && !st.ses.replaying) store(SAVE_KEY, st.ses.toSave()); }
  function clearSave() { store(SAVE_KEY, null); }

  // ---------------------------------------------------------------- lifetime stats
  function loadStats() { return STATS.normalise(load(STATS_KEY)); }
  function withStats(fn) { var s = loadStats(); if (fn(s)) store(STATS_KEY, s); }
  function statHand(rec, index) {
    var ses = st.ses;
    if (ses.remote) return;                  // lifetime stats count single-player games only
    withStats(function (s) { return STATS.handPlayed(s, ses.seed, index, rec, ses.human); });
  }
  function placeOf(scores, p) {
    var better = 0;
    for (var q = 0; q < 4; q++) if (scores[q] > scores[p]) better++;
    return better + 1;
  }

  function rel(p) { return (p - st.ses.human + 4) % 4; }
  function who(p) {
    // online, other people are shown by name
    if (st.ses.remote && p !== st.ses.human && st.ses.kinds[p] !== 'bot') return st.ses.names[p] || REL[rel(p)];
    return REL[rel(p)];
  }
  /** A player's name where there is one (people online, you if you set a name), else You / Right / Across / Left (user, 2026-12-10). */
  function playerLabel(p, r) {
    var ses = st.ses, nm = '';
    if (ses.remote && ses.kinds[p] !== 'bot') nm = ses.names[p] || '';
    else if (p === ses.human) nm = prefs.name || '';
    if (!nm) return REL[r];
    return esc(nm) + (p === ses.human ? ' <span style="color:var(--card-muted);font-size:12px">(you)</span>' : '');
  }

  function botLabel(p) {
    var sp = st.ses.botSpecs[p];
    if (st.ses.remote && !sp) return st.ses.kinds[p] === 'away' ? 'away · a bot is playing' : '';
    if (!sp) return '';
    var d = B.DIFFICULTY[sp.difficulty];
    return BOT_NAME[sp.type] + ' · ' + (d ? d.level + ' ' + d.name : sp.difficulty);
  }

  // ---------------------------------------------------------------- overlay helpers
  function showCard(html) { $('card').innerHTML = html; $('overlay').hidden = false; $('card').scrollTop = 0; }
  function hideCard() { $('overlay').hidden = true; $('card').innerHTML = ''; }

  // ---------------------------------------------------------------- setup
  function showSetup() {
    st.token++;                 // stops any running game loop
    dropPending();
    leaveOnline();
    st.resolve = null; st.prompt = null; st.coach = null;
    $('game').hidden = !st.ses;
    var save = load(SAVE_KEY), saveHtml = '';
    if (save && save.v === SS.SAVE_VERSION) {
      var hs = save.scores ? save.scores[save.human] : 0;
      saveHtml = '<div class="savebox"><span><b>Saved game:</b> ' + esc(MODE_NAME[save.mode] || save.mode) + ', hand ' + ((save.handNo || 0) + 1) +
        ', your score ' + signed(hs) + ', ' + esc(houseSummary(save.house)) + '. Saved ' + esc(new Date(save.savedAt).toLocaleString()) + '.</span>' +
        '<button class="primary" id="contBtn">Continue</button><button class="secondary" id="dropBtn">Discard it</button></div>';
    }
    var modes = MODES.map(function (m) {
      return '<label><input type="radio" name="mode" value="' + m[0] + '"' + (prefs.mode === m[0] ? ' checked' : '') + '> <span><b>' + m[1] + '</b><br><small>' + m[2] + '</small></span></label>';
    }).join('');
    var bots = [1, 2, 3].map(function (r) {
      var b = prefs.bots[r - 1];
      return '<div class="botrow"><b>' + REL[r] + '</b><select data-r="' + r + '" class="bt">' + BOT_TYPES.map(function (t) {
        return '<option value="' + t[0] + '"' + (b.type === t[0] ? ' selected' : '') + '>' + t[1] + '</option>';
      }).join('') + '</select><select data-r="' + r + '" class="bd">' + B.DIFFICULTY.map(function (d) {
        return '<option value="' + d.level + '"' + (b.difficulty === d.level ? ' selected' : '') + '>' + d.level + ' ' + d.name + '</option>';
      }).join('') + '</select></div>';
    }).join('');
    showCard('<h2>HK Mahjong</h2><p>Hong Kong rules, half-spicy payouts (' + (HALF_GUN ? 'a discarder pays double, the other two pay single; ' + (H.selfDrawPay(RULES) === 1 ? 'on a self-draw everyone pays single (the self-draw fan already raises the base)' : 'a self-draw costs everyone ' + (H.selfDrawPay(RULES) === 2 ? 'double' : H.selfDrawPay(RULES) + ' ×')) : 'full gun: a discarder pays for everyone') + '). You play one seat against three bots.</p>' +
      saveHtml +
      '<div class="savebox online"><span><b>Play online with friends:</b> host a table and send them the link, or join with a code. Your name <input type="text" id="myName" maxlength="20" value="' + esc(prefs.name || '') + '" placeholder="Your name"></span>' +
      '<button class="primary" id="hostBtn">Host a game</button><input type="text" id="joinCode" maxlength="12" placeholder="Code, e.g. JADE-42" size="14"><button class="secondary" id="joinBtn">Join</button></div>' +
      '<div class="setup-grid"><div class="field"><h3>Game</h3><div class="modes">' + modes + '</div></div>' +
      houseHtml() +
      '<div class="field"><h3>Opponents</h3><div class="bots">' + bots + '</div>' +
      '<p class="help">' + BOT_TYPES.map(function (t) { return '<b>' + t[1] + ':</b> ' + t[2]; }).join('<br>') + '</p>' +
      '<p class="help"><b>Difficulty</b> is judgement noise: 0 plays the exact simulator bot; 1–3 make it more human (looser estimates, about 3% of good claims missed). Bots never turn down a win.</p></div></div>' +
      '<div class="btns"><button class="secondary" id="rulesBtn2">Scoring and rules</button><button class="secondary" id="statsBtn2">Your stats</button>' +
      (st.ses && !st.ses.isDone() ? '<button class="secondary" id="backBtn">Back to the game</button>' : '') +
      '<button class="primary" id="startBtn">' + (save ? 'Start a new game' : 'Start') + '</button></div>');
    $('startBtn').onclick = function () {
      if (save && !confirm('Start a new game? The saved game will be replaced.')) return;
      readSetup();
      startNew();
    };
    if ($('contBtn')) $('contBtn').onclick = function () { readSetup(); continueSaved(save); };
    if ($('dropBtn')) $('dropBtn').onclick = function () { if (confirm('Discard the saved game?')) { clearSave(); if (st.ses) st.ses = null; showSetup(); } };
    if ($('backBtn')) $('backBtn').onclick = function () { hideCard(); runLoop(); };
    $('statsBtn2').onclick = function () { showStats(showSetup); };
    $('rulesBtn2').onclick = function () { readSetup(); showRules(SS.rulesWith(BASE_RULES, prefs.house), 'scoring', showSetup); };
    $('hostBtn').onclick = function () { readSetup(); hostOnline(); };
    $('joinBtn').onclick = function () {
      readSetup();
      var code = ROOM.normCode($('joinCode').value);
      if (!code) { alert('Type the code your host gave you, for example JADE-42.'); return; }
      joinOnline(code);
    };
    Array.prototype.forEach.call(document.querySelectorAll('.hchk, #hMin'), function (el) {
      el.onchange = function () { readHouse(); savePrefs(); $('hNote').innerHTML = houseNote(prefs.house); };
    });
  }

  // ---------------------------------------------------------------- house rules (2026-12-08)
  var HOUSE_CHECKS = [
    ['kong_fan', 'Kongs score +1 fan', 'Each kong adds 1 fan on top of normal scoring.'],
    ['voided_suit', 'Missing suit, 1 fan', 'Exactly two number suits, the third missing.'],
    ['seven_pairs', 'Seven pairs, 4 fan', 'Seven different pairs, concealed.'],
    ['jade_dragons', 'Jade, Ruby and Pearl dragons, 10 fan', 'One suit plus its matching dragon pung (Bamboo+Green, Characters+Red, Dots+White).']];
  function houseHtml() {
    var h = SS.normHouse(prefs.house, BASE_RULES);
    return '<div class="field house"><h3>House rules</h3>' +
      '<label class="hrow">Minimum fan to win <select id="hMin">' + [1, 2, 3].map(function (n) {
        return '<option value="' + n + '"' + (h.min_fan === n ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></label>' +
      HOUSE_CHECKS.map(function (c) {
        return '<label class="hrow" title="' + esc(c[2]) + '"><input type="checkbox" class="hchk" data-k="' + c[0] + '"' + (h[c[0]] ? ' checked' : '') + '> ' + esc(c[1]) + '</label>';
      }).join('') +
      '<p class="help" id="hNote">' + houseNote(h) + '</p></div>';
  }
  function houseNote(h) {
    if (SS.isBaseHouse(h, BASE_RULES)) return 'These are the rules the bots and the coach were tuned for.';
    // which fitted tables the bots would use (hkmj-bots.js pickTables)
    var pick = B.pickTables(SS.rulesWith(BASE_RULES, h));
    if (pick.exact) return 'The bots and the coach have tables tuned for these rules.';
    return '<b>Not fully tuned:</b> there are no tables fitted for this mix of rules, so the bots and the coach use the closest fitted set (' +
      ({ standard: 'the standard rules', minfan1: '1-fan minimum', minfan2: '2-fan minimum', kong3: 'kongs +1 fan' }[pick.name] || pick.name) +
      '). Their play and win chances are less accurate here.';
  }
  function readHouse() {
    var h = SS.normHouse(prefs.house, BASE_RULES), mn = $('hMin');
    if (mn) h.min_fan = +mn.value;
    Array.prototype.forEach.call(document.querySelectorAll('.hchk'), function (c) { h[c.dataset.k] = c.checked; });
    prefs.house = SS.normHouse(h, BASE_RULES);
  }
  function houseSummary(h) {
    h = SS.normHouse(h, BASE_RULES);
    if (SS.isBaseHouse(h, BASE_RULES)) return 'standard rules';
    var d = SS.houseOf(BASE_RULES), out = [];
    if (h.min_fan !== d.min_fan) out.push(h.min_fan + '-fan minimum');
    HOUSE_CHECKS.forEach(function (c) { if (h[c[0]] !== d[c[0]]) out.push((h[c[0]] ? '' : 'no ') + c[1].split(',')[0].toLowerCase()); });
    return out.join(', ');
  }

  function readSetup() {
    if ($('myName')) prefs.name = ROOM.cleanName($('myName').value, '');
    var m = document.querySelector('input[name=mode]:checked');
    if (m) prefs.mode = m.value;
    Array.prototype.forEach.call(document.querySelectorAll('.bt'), function (s) { prefs.bots[+s.dataset.r - 1].type = s.value; });
    Array.prototype.forEach.call(document.querySelectorAll('.bd'), function (s) { prefs.bots[+s.dataset.r - 1].difficulty = +s.value; });
    readHouse();
    savePrefs();
  }

  function startNew() {
    var human = Math.floor(Math.random() * 4);           // where you sit decides who deals first
    var bots = {};
    for (var r = 1; r <= 3; r++) bots[(human + r) % 4] = { type: prefs.bots[r - 1].type, difficulty: prefs.bots[r - 1].difficulty };
    var seed = 'g' + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36);
    st.ses = new SS.Session({ rules: BASE_RULES, house: prefs.house, mode: prefs.mode, seed: seed, human: human, bots: bots });
    RULES = st.ses.rules;
    st.queued = null;
    saveGame();
    withStats(function (s) { return STATS.gameStarted(s, seed, prefs.mode); });
    hideCard();
    $('game').hidden = false;
    runLoop();
  }

  function continueSaved(save) {
    var s;
    try { s = SS.beginRestore(save, BASE_RULES); } catch (e) { return showRestoreError(e); }
    showCard('<h2>Restoring your game…</h2><p>Replaying ' + save.answers.length + ' moves from the save.</p><div class="bar"><div id="rbar"></div></div>');
    var total = Math.max(1, save.answers.length), token = ++st.token;
    function chunk() {
      if (token !== st.token) return;
      var done;
      try { done = s.restoreStep(150); } catch (e) { return showRestoreError(e); }
      if (!done) {
        var bar = $('rbar');
        if (bar) bar.style.width = Math.min(100, 100 * s.answers.length / total).toFixed(0) + '%';
        return setTimeout(chunk, 0);
      }
      st.ses = s;
      RULES = s.rules;
      st.queued = null;
      hideCard();
      $('game').hidden = false;
      runLoop();
    }
    setTimeout(chunk, 30);
  }

  function showRestoreError(e) {
    showCard('<h2>This save cannot be restored</h2><p class="err">' + esc(e.message) + '</p>' +
      '<div class="btns"><button class="secondary" id="keepBtn">Keep it and go back</button><button class="primary" id="dropBtn2">Discard it</button></div>');
    $('keepBtn').onclick = function () { st.ses = null; showSetup(); };
    $('dropBtn2').onclick = function () { clearSave(); st.ses = null; showSetup(); };
  }

  // ---------------------------------------------------------------- the game loop
  async function runLoop() {
    var token = ++st.token, ses = st.ses;
    try {
      while (token === st.token) {
        var rec = ses.unackedHand();
        if (rec) {
          // the table stays on the last position shown; the next hand is already dealt behind it
          if (!$('table').innerHTML) render();
          await handEnd(rec);
          if (token !== st.token) return;
          statHand(rec, ses.acked);
          ses.ack();
          saveGame();
          continue;
        }
        if (ses.isDone()) { clearSave(); render(); showFinal(); return; }
        var req = ses.request();
        if (req.player === ses.human) {
          var auto = autoAnswer(req);
          if (auto) { ses.answerHuman(auto.value); saveGame(); continue; }
          render();
          var ans = await ask(req);
          if (token !== st.token) return;
          ses.answerHuman(ans);
          saveGame();
          render();
          continue;
        }
        var evs = ses.stepBot();
        if (ses.unackedHand()) saveGame();
        var shown = evs.some(function (e) { return e.type === 'discard' || e.type === 'claim' || e.type === 'kong'; });
        if (shown) {
          render();
          if (!ses.humanToAct() && !ses.unackedHand()) await sleep(SPEEDS[prefs.speed] || 0);
          else await sleep(0);
        } else {
          // bot draws and thinking: let the page breathe every so often
          if (Math.random() < 0.3) await sleep(0);
        }
      }
    } catch (e) {
      console.error(e);
      showCard('<h2>Something went wrong</h2><p class="err">' + esc(e && e.stack || e) + '</p>' +
        '<p>Your game is saved up to your last move.</p><div class="btns"><button class="primary" id="errBtn">Back to the start screen</button></div>');
      $('errBtn').onclick = function () { st.ses = null; showSetup(); };
    }
  }

  // ---------------------------------------------------------------- online play (2026-12-09)
  /*
   * Online, the referee runs the match (in the host's tab) and this page only
   * shows what it is sent and sends answers back. RemoteSession looks like
   * the single-player session, so drawing the table is the same code.
   * For now (piece 2) the host plays alone with bots through a referee in the
   * same tab: open the page with ?mp=local. Undo is off online.
   */
  function leaveOnline() {
    if (st.room) { st.room.close(); st.room = null; }
    if (st.guest) { var gr = st.guest; st.guest = null; gr.opts.onClose = null; gr.close(); }
    if (st.ref) { st.ref.stop(); st.ref = null; }
    if (st.ses && st.ses.remote) st.ses.onUpdate = null;
    st.deadline = null;
  }

  function startLocalOnline() {
    var seats = [{ kind: 'human', name: 'You' }];
    for (var r = 1; r <= 3; r++) seats.push({ kind: 'bot', type: prefs.bots[r - 1].type, difficulty: prefs.bots[r - 1].difficulty });
    var seed = 'm' + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36), deliver = null;
    var ref = new REF.Referee({ rules: BASE_RULES, house: prefs.house, mode: prefs.mode, seed: seed, seats: seats,
      claimMs: 10000, turnMs: 0, botDelayMs: SPEEDS[prefs.speed] || 0, coach: true,
      send: function (p, msg) { if (p === 0 && deliver) deliver(msg); } });
    var ses = new CL.RemoteSession({ rules: BASE_RULES, onUpdate: onRemote });
    deliver = CL.loopback(ref, 0, ses);
    hideCard();
    st.ses = ses; st.ref = ref; st.prompt = null; st.resolve = null; st.handCard = false; st.finalShown = false; st.answered = null;
    $('table').innerHTML = '';
    $('game').hidden = false;
    ref.connect(0);
    ref.run().catch(function (e) { console.error(e); });
  }

  /** Show an online game in this page (host or friend). */
  function beginRemote(ses) {
    hideCard();
    st.ses = ses; st.prompt = null; st.resolve = null; st.handCard = false; st.finalShown = false; st.answered = null;
    $('table').innerHTML = '';
    $('game').hidden = false;
  }

  function onlineError(title, e, back) {
    showCard('<h2>' + esc(title) + '</h2><p class="err">' + esc(e && e.message || e) + '</p><div class="btns"><button class="primary" id="errBtn">Back</button></div>');
    $('errBtn').onclick = function () { st.ses = null; (back || showSetup)(); };
  }

  function seatRows(lb, me, host) {
    return lb.seats.map(function (s, p) {
      var where = p === me ? 'You' : (lb.seats[0] && p === 0 ? 'Host' : ['', 'Host’s right', 'Across from the host', 'Host’s left'][p]);
      var who = s.kind === 'bot' && host && !lb.started ? '<span class="muted">Open: a bot plays</span> ' +
          '<select class="lbt" data-p="' + p + '">' + BOT_TYPES.map(function (t) { return '<option value="' + t[0] + '"' + (s.type === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select>' +
          '<select class="lbd" data-p="' + p + '">' + B.DIFFICULTY.map(function (d) { return '<option value="' + d.level + '"' + (s.difficulty === d.level ? ' selected' : '') + '>' + d.level + ' ' + d.name + '</option>'; }).join('') + '</select>'
        : s.kind === 'bot' ? '<span class="muted">Open: a bot plays (' + esc(BOT_NAME[s.type] || s.type) + ' · ' + esc(B.DIFFICULTY[s.difficulty] ? B.DIFFICULTY[s.difficulty].level + ' ' + B.DIFFICULTY[s.difficulty].name : s.difficulty) + ')</span>'
        : '<b>' + esc(s.name) + '</b>' + (s.connected === false ? ' <span class="muted">(away)</span>' : '');
      var btn = host && p > 0 && s.kind === 'guest' && !lb.started ? ' <button class="secondary small" data-kick="' + p + '">Remove</button>' : '';
      return '<tr><td>' + where + '</td><td>' + who + btn + '</td></tr>';
    }).join('');
  }
  function settingsLine(lb) {
    var st2 = lb.settings;
    return esc(MODE_NAME[st2.mode] || st2.mode) + ' · ' + esc(houseSummary(st2.house)) + ' · ' + (st2.claimMs ? 'claim window ' + Math.round(st2.claimMs / 1000) + ' s' : 'no claim timer') + ' · ' +
      (st2.turnMs ? 'turn timer ' + Math.round(st2.turnMs / 1000) + ' s' : 'no turn timer') + ' · coach ' + (st2.coach ? 'on' : 'off');
  }

  /** Host: open a table, show the lobby, start the referee on Start. */
  function hostOnline(existing) {
    st.token++;
    var ses = null, room;
    if (existing) {
      room = existing;
      room.opts.onChange = function () { if (!room.started && st.room === room) showLobby(); };
      room.opts.onLocal = function (m) { var c = JSON.parse(JSON.stringify(m)); setTimeout(function () { if (ses) ses.receive(c); }, 0); };
      st.room = room;
      $('game').hidden = true;
      showLobby();
      return;
    }
    showCard('<h2>Opening a table…</h2><p>Connecting to the free PeerJS broker that introduces the browsers.</p>');
    room = new ROOM.HostRoom({ net: PN.net, name: prefs.name || 'Host', rules: BASE_RULES,
      settings: { mode: prefs.mode, house: prefs.house, claimMs: prefs.online.claimMs, turnMs: prefs.online.turnMs, coach: !!prefs.online.coach,
        botDelayMs: SPEEDS[prefs.speed] || 0, bots: prefs.bots.map(function (b) { return { type: b.type, difficulty: b.difficulty }; }) },
      onLocal: function (m) { var c = JSON.parse(JSON.stringify(m)); setTimeout(function () { if (ses) ses.receive(c); }, 0); },
      onChange: function () { if (!room.started && st.room === room) showLobby(); } });
    st.room = room;
    room.open().then(showLobby, function (e) { st.room = null; onlineError('Could not open a table', e); });

    function showLobby() {
      var lb = room.lobby(), link = location.origin + location.pathname + '?room=' + lb.code;
      showCard('<h2>Your table: ' + esc(lb.code) + '</h2>' +
        '<p>Send your friends this link (or the code). They type a name and take a seat; seats nobody takes are played by bots.</p>' +
        '<div class="savebox"><input type="text" id="roomLink" readonly value="' + esc(link) + '" style="flex:1;min-width:240px"><button class="secondary" id="copyLink">Copy link</button></div>' +
        '<table><tbody>' + seatRows(lb, 0, true) + '</tbody></table>' +
        '<div class="setup-grid"><div class="field"><h3>Game</h3><div class="modes">' + MODES.map(function (m) {
          return '<label><input type="radio" name="lmode" value="' + m[0] + '"' + (lb.settings.mode === m[0] ? ' checked' : '') + '> <span><b>' + m[1] + '</b><br><small>' + m[2] + '</small></span></label>';
        }).join('') + '</div>' +
        '<h3>Timing and help</h3>' +
        '<label class="hrow">Claim window <select id="lClaim">' + CLAIM_CHOICES.map(function (n) { return '<option value="' + n * 1000 + '"' + (lb.settings.claimMs === n * 1000 ? ' selected' : '') + '>' + (n ? n + ' s' : 'Off (wait for everyone)') + '</option>'; }).join('') + '</select></label>' +
        '<label class="hrow">Turn timer <select id="lTurn">' + TURN_CHOICES.map(function (n) { return '<option value="' + n * 1000 + '"' + (lb.settings.turnMs === n * 1000 ? ' selected' : '') + '>' + (n ? n + ' s' : 'Off') + '</option>'; }).join('') + '</select></label>' +
        '<label class="hrow"><input type="checkbox" id="lCoach"' + (lb.settings.coach ? ' checked' : '') + '> Coach for everyone (each player sees it for their own hand only)</label>' +
        '<p class="help">The claim window is how long everyone gets to claim a discard; it ends early once all who can claim have answered. With a turn timer, a player who runs out of time has a bot make that move for them. Undo is off online.</p></div>' +
        houseHtml() + '</div>' +
        '<div class="btns"><button class="secondary" id="closeRoom">Close the table</button><button class="primary" id="startRoom">Start</button></div>');
      // any change goes to the room, which shows it to the friends waiting
      function push() {
        readHouse();
        var m = document.querySelector('input[name=lmode]:checked');
        if (m) prefs.mode = m.value;
        prefs.online = { claimMs: +$('lClaim').value, turnMs: +$('lTurn').value, coach: $('lCoach').checked };
        var bots = room.settings.bots.map(function (b) { return { type: b.type, difficulty: b.difficulty }; });
        Array.prototype.forEach.call(document.querySelectorAll('.lbt'), function (el) { bots[+el.dataset.p - 1].type = el.value; });
        Array.prototype.forEach.call(document.querySelectorAll('.lbd'), function (el) { bots[+el.dataset.p - 1].difficulty = +el.value; });
        bots.forEach(function (b, i) { prefs.bots[i] = { type: b.type, difficulty: b.difficulty }; });
        savePrefs();
        room.setSettings({ mode: prefs.mode, house: prefs.house, claimMs: prefs.online.claimMs, turnMs: prefs.online.turnMs, coach: prefs.online.coach,
          botDelayMs: SPEEDS[prefs.speed] || 0, bots: bots });
      }
      Array.prototype.forEach.call(document.querySelectorAll('#card select, #card input[type=radio], #card input[type=checkbox]'), function (el) { el.onchange = push; });
      $('copyLink').onclick = function () {
        var el = $('roomLink'); el.select();
        try { navigator.clipboard.writeText(el.value); } catch (e) { document.execCommand('copy'); }
        this.textContent = 'Copied';
      };
      Array.prototype.forEach.call(document.querySelectorAll('[data-kick]'), function (b) { b.onclick = function () { room.kick(+b.dataset.kick); }; });
      $('closeRoom').onclick = function () { room.close(); st.room = null; showSetup(); };
      $('startRoom').onclick = function () {
        ses = new CL.RemoteSession({ rules: BASE_RULES, onUpdate: onRemote, send: function (m) { var c = JSON.parse(JSON.stringify(m)); setTimeout(function () { room.local(c); }, 0); } });
        beginRemote(ses);
        var seed = 'o' + Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36);
        st.ref = room.start(seed);
        room.done.catch(function (e) { console.error(e); });
      };
    }
  }

  /** Friend: connect to a table by code, wait in the lobby, then play. */
  function joinOnline(code) {
    st.token++;
    var saved = load(MP_KEY), token = saved && saved.code === code ? saved.token : ROOM.newToken();
    var name = prefs.name || (saved && saved.name) || '';
    if (!name) {
      showCard('<h2>Join table ' + esc(code) + '</h2><p>What should the others call you?</p>' +
        '<div class="savebox"><input type="text" id="joinName" maxlength="20" placeholder="Your name" style="flex:1"><button class="primary" id="joinGo">Join</button></div>');
      $('joinName').focus();
      $('joinGo').onclick = function () {
        var n = ROOM.cleanName($('joinName').value, '');
        if (!n) return;
        prefs.name = n; savePrefs();
        joinOnline(code);
      };
      return;
    }
    showCard('<h2>Joining ' + esc(code) + '…</h2><p>Connecting to the host’s browser.</p>');
    store(MP_KEY, { code: code, token: token, name: name, player: null });
    st.guestCode = code;
    // the link stays in the address bar, so a refresh takes the seat back
    if (!/[?&]room=/.test(location.search)) history.replaceState(null, '', location.pathname + '?room=' + code);
    var ses = null, room = null, gotGame = false, left = false, tries = 0, token0 = st.token;
    function connect() {
      var r = new ROOM.GuestRoom({ net: PN.net, code: code, name: name, token: token,
        onWelcome: function (p, tok) {
          tries = 0;
          token = tok;
          store(MP_KEY, { code: code, token: tok, name: name, player: p });
          if ($('giveUp')) { if (ses && !ses.isDone()) hideCard(); else if (ses) showFinal(); }   // back after a drop
        },
        onLobby: function (lb) {
          // a new game at the same table: back to the waiting screen
          if (gotGame && !lb.started && ses && ses.isDone()) { gotGame = false; ses = null; st.ses = null; st.finalShown = false; }
          if (!gotGame) waitingCard(lb);
        },
        onGame: function (m) {
          if (!gotGame) {
            gotGame = true;
            ses = new CL.RemoteSession({ rules: BASE_RULES, onUpdate: onRemote, send: function (x) { room.send(x); } });
            beginRemote(ses);
          }
          ses.receive(m);
        },
        onPick: function (seats) { pickCard(seats); },
        onRefused: function (m) { left = true; if (ses && ses.isDone()) return; onlineError(gotGame ? 'The table has closed' : 'Could not join ' + code, m.msg); },
        onClose: function () {
          if (left || r !== room || token0 !== st.token) return;
          // dropped: keep trying for about two minutes; meanwhile a bot plays our seat
          st.handCard = false;      // an end-of-hand screen that was open is shown again afterwards
          if (tries++ >= 40) { onlineError('Lost the connection to the host', 'The host’s page may have closed. Open the link again to try once more.'); return; }
          showCard('<h2>Reconnecting…</h2><p>The connection to the host dropped. A bot is playing your seat until you are back.</p><div class="btns"><button class="secondary" id="giveUp">Stop trying</button></div>');
          $('giveUp').onclick = function () { left = true; st.ses = null; showSetup(); };
          setTimeout(function () { if (!left && token0 === st.token) connect(); }, 3000);
        } });
      room = r;
      st.guest = r;
      r.connect().catch(function (e) {
        if (gotGame || tries > 0) { if (r.opts.onClose) r.opts.onClose(); }
        else { left = true; onlineError('Could not join ' + code, e); }
      });
    }
    connect();

    /**
     * The game has started and bots play some seats: choose one to take over
     * (user's request 2026-12-11). Blinded on purpose: only where each seat is,
     * no scores, hands or names, until you sit down.
     */
    function pickCard(seats) {
      showCard('<h2>Table ' + esc(code) + ' is playing</h2><p>The game has already started. Bots are playing ' + (seats.length === 1 ? 'one seat' : 'these seats') +
        '; pick one to take over. You will see the table once you sit down.</p>' +
        '<div class="btns" style="justify-content:flex-start">' + seats.map(function (x) {
          return '<button class="primary" data-take="' + x.player + '">' + esc(x.where.charAt(0).toUpperCase() + x.where.slice(1)) + '</button>';
        }).join('') + '</div><div class="btns"><button class="secondary" id="leaveRoom">Leave</button></div>');
      Array.prototype.forEach.call(document.querySelectorAll('[data-take]'), function (b) {
        b.onclick = function () { showCard('<h2>Taking the seat…</h2>'); room.take(+b.dataset.take); };
      });
      $('leaveRoom').onclick = function () { left = true; room.close(); store(MP_KEY, null); st.guest = null; history.replaceState(null, '', location.pathname); showSetup(); };
    }

    function waitingCard(lb) {
      showCard('<h2>Table ' + esc(code) + '</h2><p>You have a seat. The game begins when the host presses Start.</p>' +
        '<table><tbody>' + seatRows(lb, room.player, false) + '</tbody></table><p class="help">' + settingsLine(lb) + '</p>' +
        '<div class="btns"><button class="secondary" id="leaveRoom">Leave</button></div>');
      $('leaveRoom').onclick = function () { left = true; room.close(); store(MP_KEY, null); st.guest = null; history.replaceState(null, '', location.pathname); showSetup(); };
    }
  }

  function onRemote(ses, msg) {
    if (st.ses !== ses) return;
    RULES = ses.rules;
    if (msg.t === 'error') {
      if (msg.fatal) {
        showCard('<h2>Something went wrong</h2><p class="err">' + esc(msg.msg) + '</p><div class="btns"><button class="primary" id="errBtn">Back to the start screen</button></div>');
        $('errBtn').onclick = function () { st.ses = null; showSetup(); };
      } else console.warn('referee: ' + msg.msg);
      return;
    }
    if (!ses.game()) return;
    var req = ses.request();
    if (req && !(st.prompt && st.prompt.id === req.id) && !(st.answered === req.id)) {
      // a new question for us
      st.deadline = req.msLeft !== undefined ? Date.now() + req.msLeft : null;
      if (req.type === 'call' && !req.win && prefs.autoPass) { st.answered = req.id; ses.answer(req, null); }
      else {
        st.prompt = req; st.pick = null; st.coach = null; st.cursor = -1;
        st.resolve = function (v) {
          if (ses.paused()) return;            // the referee takes no moves while paused
          st.answered = req.id; st.deadline = null; ses.answer(req, v);
        };
        render();
        if (prefs.coach && ses.coachAllowed) runCoach();
        nextRemoteHand();
        return;
      }
    } else if (req && st.prompt && st.prompt.id === req.id && req.msLeft !== undefined) {
      st.deadline = Date.now() + req.msLeft;       // the clock again after a pause
    } else if (!req && st.prompt) {
      // the question closed without us (out of time, or the claim window shut)
      st.prompt = null; st.resolve = null; st.pick = null; st.coach = null; st.deadline = null;
    }
    render();
    nextRemoteHand();
  }

  /** End-of-hand screens, one at a time; then the final scores. */
  function nextRemoteHand() {
    var ses = st.ses;
    if (st.handCard || !ses || !ses.remote) return;
    var rec = ses.unackedHand();
    if (rec) {
      st.handCard = true;
      handEnd(rec).then(function () {
        st.handCard = false;
        if (st.ses !== ses) return;
        ses.ack();
        nextRemoteHand();
      });
      return;
    }
    if (ses.isDone() && !st.finalShown) { st.finalShown = true; showFinal(); }
  }

  /** Answers the page gives for you without asking. */
  function autoAnswer(req) {
    if (st.queued !== null) {
      if (req.type === 'kong') return { value: null };
      if (req.type === 'discard') {
        var k = st.queued;
        st.queued = null;
        if (st.ses.game().players[req.seat].counts[k] > 0) return { value: k };
      } else st.queued = null;
    }
    if (req.type === 'call' && prefs.autoPass) return { value: null };
    return null;
  }

  function ask(req) {
    st.prompt = req;
    st.pick = null;
    st.coach = null;
    st.cursor = -1;
    renderMe();
    renderActions();
    if (prefs.coach) runCoach();
    return new Promise(function (res) { st.resolve = res; });
  }
  function answer(v) {
    if (!st.resolve) return;
    var r = st.resolve;
    st.resolve = null; st.prompt = null; st.pick = null; st.coach = null;
    renderMe();
    renderActions();
    r(v);
  }

  // ---------------------------------------------------------------- undo
  /**
   * A discard click is held for a moment before it reaches the game, so it
   * can be taken back until the next player acts. pre: the answer that first
   * declines a kong or self-draw offer (the click also declines it), or
   * undefined for a plain discard. Only discards can be undone.
   */
  function discardChoice(k, pre) {
    if (!st.resolve || st.pending) return;
    if (st.ses.remote) { answer(pre !== undefined ? { discard: k } : k); return; }
    st.pending = { k: k, pre: pre, req: st.prompt, timer: null };
    st.prompt = null; st.pick = null;
    renderTable();
    st.pending.timer = setTimeout(commitPending, UNDO_MS[prefs.speed] || 1000);
  }
  function commitPending() {
    var p = st.pending;
    if (!p) return;
    clearTimeout(p.timer);
    st.pending = null;
    if (p.pre !== undefined) { st.queued = p.k; answerNow(p.pre); } else answerNow(p.k);
  }
  function answerNow(v) {
    var r = st.resolve;
    if (!r) return;
    st.resolve = null; st.prompt = null; st.pick = null; st.coach = null;
    r(v);
  }
  function undo() {
    var p = st.pending;
    if (!p) return;
    clearTimeout(p.timer);
    st.pending = null;
    st.prompt = p.req;
    st.cursor = -1;
    renderTable();
  }
  function dropPending() { if (st.pending) { clearTimeout(st.pending.timer); st.pending = null; } }

  // ---------------------------------------------------------------- coach
  function runCoach() {
    var req = st.prompt, ses = st.ses, token = st.token;
    if (!req || !ses) return;
    if (ses.remote && !ses.coachAllowed) return;
    var mine = req.type === 'discard' || req.type === 'kong' || (req.type === 'win' && req.selfDraw);
    if (req.type === 'call' || (req.type === 'win' && !req.selfDraw)) {
      var advice;
      if (req.type === 'win') advice = { text: 'Take it: the EV bot always takes a legal win.' };
      else {
        var a = C.adviseCall(ses.game(), req.seat, req.tile, req.options, RULES);
        advice = { text: a === null ? 'The EV bot would <b>pass</b> here.' : 'The EV bot would claim: <b>' + optLabel(a) + '</b>.' };
      }
      st.coach = { req: req, advice: advice };
      renderCoach();
      return;
    }
    if (!mine) return;
    $('coach').innerHTML = '<div class="coach-head">Coach</div><div class="coach-note">Thinking…</div>';
    $('coach').hidden = false;
    setTimeout(function () {                  // let the page paint first
      if (st.prompt !== req || token !== st.token || !prefs.coach || st.ses !== ses) return;
      var rows = C.analyse(ses.game(), req.seat, RULES), extra = null;
      if (req.type === 'kong') {
        var k = C.adviseKong(ses.game(), req.seat, req.options, RULES);
        extra = k === null ? 'The EV bot would not declare the kong.' : 'The EV bot would declare: <b>' + optLabel(k) + '</b>.';
      } else if (req.type === 'win') extra = 'Win now: the EV bot always takes a legal win.';
      st.coach = { req: req, rows: rows, extra: extra };
      renderMe();
    }, 20);
  }

  function pct(x) { return x === null || x === undefined ? '–' : (100 * x < 1 && x > 0 ? '<1' : Math.round(100 * x)) + '%'; }
  function pctD(x) { return x === undefined || x === null ? '–' : x <= 0 ? '0%' : x < 0.1 ? (100 * x).toFixed(1) + '%' : Math.round(100 * x) + '%'; }
  function evText(ev) { return isFinite(ev) ? (ev >= 0.5 ? '+' : ev <= -0.5 ? '−' : '') + Math.abs(Math.round(ev)) + ' pts' : '–'; }
  function distText(d) { return d === 0 ? 'ready' : d >= 99 ? '–' : d + ' away'; }

  function renderCoach() {
    var box = $('coach'), co = st.coach;
    if (!prefs.coach || !co || co.req !== st.prompt) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    if (co.advice) { box.innerHTML = '<div class="coach-head">Coach</div><div class="coach-note">' + co.advice.text + '</div>'; return; }
    var rows = co.rows;
    box.innerHTML = '<div class="coach-head">Coach <span>EV bot’s view of each discard (it sees only what you see). Red: danger, the estimated chance the discard deals in; the bots ignore it.</span></div>' +
      (co.extra ? '<div class="coach-note">' + co.extra + '</div>' : '') +
      '<div class="coach-scroll"><table class="coach-t"><thead><tr><th>Discard</th><th class="n" title="Chance of winning this hand with any target, counting the backups this discard keeps (fitted from simulated games)">Win chance</th>' +
      '<th class="n" title="Chance of winning with the target shown in this row alone: the one with the best EV for this discard">Target alone</th>' +
      '<th class="n dng" title="Estimated chance this discard hands an opponent a win, from what you can see: unseen copies, their sets and discards, and how late it is">Danger</th>' +
      '<th class="n" title="Expected points if that target wins">Payout if won</th><th class="n" title="Win chance × payout − chance an opponent wins first × what a loser pays on average (fitted from simulated games)">EV</th>' +
      '<th>Target hand</th><th>Tiles to go</th></tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr data-k="' + r.tile + '"' + (r.best ? ' class="best"' : '') + '><td>' + T.tile(r.tile) + ' <span class="tn">' + esc(T.name(r.tile)) + '</span></td>' +
          '<td class="n">' + pct(r.pAny === undefined ? r.p : r.pAny) + '</td><td class="n tgt">' + pct(r.p) + '</td><td class="n dng">' + pctD(r.danger) + '</td><td class="n">' + (r.v ? Math.round(r.v) : '–') + '</td>' +
          '<td class="n">' + (isFinite(r.ev) ? r.ev.toFixed(1) : '–') + '</td><td>' + esc(r.target) + (r.whyText ? '<div class="why">' + esc(r.whyText) + '</div>' : '') + '</td><td>' + distText(r.dist) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  // ---------------------------------------------------------------- rendering
  function meldHtml(m, cls) {
    var t = m[0], k = m[1], out = '';
    if (t === 'chow') out = T.tile(k) + T.tile(k + 1) + T.tile(k + 2);
    else if (t === 'pung') out = T.tile(k) + T.tile(k) + T.tile(k);
    else if (m[2]) out = T.back() + T.tile(k) + T.tile(k) + T.back();      // concealed kong
    else out = T.tile(k) + T.tile(k) + T.tile(k) + T.tile(k);
    return '<span class="meld' + (cls ? ' ' + cls : '') + '" title="' + (t === 'kong' && m[2] ? 'Concealed kong' : t[0].toUpperCase() + t.slice(1)) + '">' + out + '</span>';
  }
  /** Flowers and seasons; with a seat, the ones that score are marked green:
   *  the seat's own flower and season (1 fan each), and a full set of four
   *  flowers or four seasons (2 fan, replacing that set's seat flower). */
  function flowersHtml(fl, seat) {
    if (!fl.length) return '';
    var sorted = fl.slice().sort(function (a, b) { return a - b; });
    var scores = seat !== undefined && RULES_FLOWERS;
    function one(f) {
      var own = scores && (f - 34) % 4 === seat;
      return T.tile(f, own ? { cls: 'fan' } : undefined);
    }
    var html = '';
    [[34, 'flowers'], [38, 'seasons']].forEach(function (g) {
      var set = sorted.filter(function (f) { return f >= g[0] && f < g[0] + 4; });
      if (!set.length) return;
      if (scores && set.length === 4) html += '<span class="fset" title="All four ' + g[1] + ': 2 fan">' + set.map(function (f) { return T.tile(f, { cls: 'fan' }); }).join('') + '</span>';
      else html += set.map(one).join('');
    });
    return '<span class="flowers" title="' + (scores ? 'Flowers and seasons (green: scores fan for this seat)' : 'Flowers and seasons') + '">' + html + '</span>';
  }
  /**
   * Fan from extras you already hold (user's request 2026-12-08): flowers and
   * seasons, and pungs or kongs of dragons, your seat wind and the round wind.
   * Sets you have exposed (and concealed kongs) are locked in; three of a kind
   * still in your hand count too, marked "in hand". No flowers counts only
   * while you have none. Hand patterns (flushes, all pungs, self-draw) are not
   * included: they depend on how the hand finishes.
   * Returns {total, parts: [[label, fan, note]]}.
   */
  function extrasFan(gp, game) {
    var std = RULES.standard_items, parts = [];
    if (RULES_FLOWERS) {
      var items = {};
      H.flowerItems({ flowers: gp.flowers, seat: gp.seat }, RULES, items);
      if (items.no_flowers) parts.push(['No flowers', items.no_flowers, 'so far']);
      [['Flowers', 0], ['Seasons', 1]].forEach(function (x) {
        if (items['full_flower_set_' + x[1]]) parts.push(['All four ' + x[0].toLowerCase(), items['full_flower_set_' + x[1]], '']);
        if (items['seat_flower_' + x[1]]) parts.push(['Seat ' + (x[1] ? 'season' : 'flower'), items['seat_flower_' + x[1]], '']);
      });
    }
    function honour(k, note, set) {
      if (k >= 31) parts.push([T.name(k) + ' ' + set, std.dragon_pung, note]);
      else if (k >= 27) {
        if (k === 27 + gp.seat) parts.push([T.name(k) + ' ' + set + ' (seat wind)', std.seat_wind_pung, note]);
        if (k === game.prevailing) parts.push([T.name(k) + ' ' + set + ' (round wind)', std.prevailing_wind_pung, note]);
      }
    }
    gp.melds.forEach(function (m) { if (m[0] !== 'chow') honour(m[1], '', m[0]); });
    // kong house rule: a flat +1 per kong on top of the rest (user's choice 2026-12-08)
    var kf = RULES.house_rules.kong_fan, nk = gp.melds.filter(function (m) { return m[0] === 'kong'; }).length;
    if (kf && kf.enabled && nk) parts.push([nk === 1 ? 'Kong' : nk + ' kongs', (kf.fan || 1) * nk, 'house rule']);
    for (var k = 27; k < 34; k++) if (gp.counts[k] >= 3) honour(k, 'in hand', 'pung');
    // fan the hand keeps if it wins as it stands (user's screenshot 2026-12-10:
    // the bar read 2 of 3 for a hand that wins at 3 with its missing suit)
    var suits = {}, nsuit = 0;
    for (var t = 0; t < 27; t++) if (gp.counts[t] > 0) suits[Math.floor(t / 9)] = 1;
    gp.melds.forEach(function (m) { if (m[1] < 27) suits[Math.floor(m[1] / 9)] = 1; });
    nsuit = Object.keys(suits).length;
    var vs = RULES.house_rules.voided_suit;
    if (vs && vs.enabled && nsuit === 2) parts.push(['Missing suit', vs.fan, 'if it stays']);
    if (!gp.melds.length) parts.push(['Concealed hand', std.concealed_hand, 'if no sets are claimed']);
    var total = parts.reduce(function (a, p) { return a + p[1]; }, 0);
    return { total: total, parts: parts };
  }
  function extrasHtml(gp, game) {
    var x = extrasFan(gp, game), mf = RULES.table.min_fan;
    return '<div class="fanbar" title="Fan you already have from extras: flowers and seasons, and pungs of dragons, your seat wind and the round wind (sets still in your hand marked). The missing-suit and concealed-hand fan are counted while the hand still qualifies. Other hand patterns such as flushes, all pungs or self-draw are not counted here. You need ' + mf + ' fan to win.">' +
      'Fan from extras: <b>' + x.total + '</b> of ' + mf + ' needed' +
      (x.parts.length ? ' · ' + x.parts.map(function (p) { return esc(p[0]) + ' +' + p[1] + (p[2] ? ' <i>(' + p[2] + ')</i>' : ''); }).join(' · ') : '') + '</div>';
  }
  function windBadge(seat) { return '<span class="wind" title="Seat wind: ' + T.WIND_NAMES[seat] + '">' + WIND_LETTER[seat] + '</span>'; }

  function playerSeat(p) {
    var g = st.ses.game();
    for (var s = 0; s < 4; s++) if (g.players[s].player === p) return g.players[s];
    return null;
  }

  function discardsHtml(gp, p) {
    var ld = st.ses.lastDiscard, n = gp.discards.length;
    var out = gp.discards.map(function (k, i) {
      return T.tile(k, { cls: ld && ld.player === p && i === n - 1 && !st.pending ? 'hl' : '' });
    }).join('');
    if (st.pending && p === st.ses.human) out += T.tile(st.pending.k, { cls: 'pending' });
    return out;
  }

  function infoHtml(p, gp) {
    var ses = st.ses, m = ses.match;
    return '<div class="pinfo">' + windBadge(gp.seat) + '<b>' + who(p) + '</b>' +
      (p === m.dealer ? '<span class="badge">Dealer</span>' : '') +
      (p !== ses.human ? '<span class="botlabel">' + esc(botLabel(p)) + '</span>' : '') +
      '<span class="pscore">' + signed(m.scores[p]) + '</span></div>';
  }

  function render() {
    var ses = st.ses, m = ses.match, g = ses.game();
    if (!g) return;
    var req = ses.request(), active = req ? req.player : -1;
    if (ses.remote && !req) active = ses.waiting().length === 1 ? ses.waiting()[0] : -1;
    // top bar
    $('roundInfo').textContent = MODE_NAME[ses.mode] + ' · ' + T.WIND_NAMES[g.prevailing - 27] + ' round · hand ' + (m.handNo + 1) +
      (SS.isBaseHouse(ses.house, BASE_RULES) ? '' : ' · ' + houseSummary(ses.house));
    // online: the table's code, and a link to invite someone to take over a bot (2026-12-11)
    var tcode = ses.remote ? (st.room ? st.room.code : st.guestCode) : null;
    if (tcode) {
      var base = $('roundInfo').textContent;
      $('roundInfo').innerHTML = esc(base) + ' · table <b>' + esc(tcode) + '</b>' + (ses.kinds.indexOf('bot') >= 0 ? ' <button class="secondary small" id="inviteBtn" title="Copy a link: whoever opens it can take over one of the bots">Invite</button>' : '');
      if ($('inviteBtn')) $('inviteBtn').onclick = function () {
        var link = location.origin + location.pathname + '?room=' + tcode;
        try { navigator.clipboard.writeText(link); this.textContent = 'Link copied'; } catch (e) { prompt('Invite link', link); }
      };
    }
    $('scores').innerHTML = [0, 1, 2, 3].map(function (r) {
      var p = (ses.human + r) % 4;
      return '<span class="chip' + (r === 0 ? ' me' : '') + '">' + REL[r] + ' ' + signed(m.scores[p]) + '</span>';
    }).join('');
    // opponents and the centre
    var html = '';
    [[2, 's-top'], [3, 's-left'], [1, 's-right']].forEach(function (x) {
      var p = (ses.human + x[0]) % 4, gp = playerSeat(p);
      html += '<section class="seat ' + x[1] + (active === p ? ' active' : '') + '">' + infoHtml(p, gp) +
        '<div class="tiles backs">' + new Array(gp.nTiles() + 1).join(T.back()) + '</div>' +
        '<div class="lbl">Sets &amp; flowers</div><div class="melds">' + gp.melds.map(function (mm) { return meldHtml(mm); }).join('') + flowersHtml(gp.flowers, gp.seat) + '</div>' +
        '<div class="lbl">Discards</div><div class="tiles discards">' + discardsHtml(gp, p) + '</div></section>';
    });
    var live = Math.max(0, g.wall.remaining() - g.wall.reserve), ld = ses.lastDiscard;
    var last = st.pending ? { player: ses.human, tile: st.pending.k } : ld;
    html += '<section class="center"><div class="bigwind">' + T.windEmblem(g.prevailing - 27) + '<small>' + T.WIND_NAMES[g.prevailing - 27] + ' round</small></div>' +
      '<div class="facts">Wall: <b>' + live + '</b> tiles to draw<div class="wallbar"><div style="width:' + Math.min(100, 100 * live / Math.max(1, 144 - 52 - g.wall.reserve)).toFixed(0) + '%"></div></div></div>' +
      '<div class="facts">Dealer: <b>' + who(m.dealer) + '</b>' + (m.mode !== 'quick' ? ' · deal ' + (m.passes + 1) + ' of 4' : '') + '</div>' +
      '<div class="facts">Your seat wind: <b>' + T.WIND_NAMES[ses.seatOf(ses.human)] + '</b></div>' +
      '<div class="lastd">' + (last ? '<span>' + who(last.player) + (st.pending ? ' (undo open)' : '') + '</span>' + T.tile(last.tile, { cls: st.pending ? 'pending' : '' }) : '') + '</div>' +
      '<div class="log">' + ses.log.slice(-8).reverse().map(function (e) { return '<div>' + esc(eventText(e)) + '</div>'; }).join('') + '</div></section>';
    var me = playerSeat(ses.human);
    html += '<section class="mydisc"><div class="lbl" style="margin-top:0">Your discards</div><div class="tiles discards">' + discardsHtml(me, ses.human) + '</div></section>';
    $('table').innerHTML = html;
    renderMe();
    renderActions();
  }

  function canDiscard(req) { return !!req && (req.type === 'discard' || req.type === 'kong' || (req.type === 'win' && req.selfDraw)); }

  /** Your hand as shown: [sorted tiles, drawn tile or null], minus a discard waiting out its undo window. */
  function shownHand() {
    var ses = st.ses, me = playerSeat(ses.human), counts = me.counts.slice(), drawn = null;
    if (ses.lastDraw !== null && counts[ses.lastDraw] > 0) { drawn = ses.lastDraw; counts[drawn]--; }
    if (st.pending) {
      if (drawn === st.pending.k) drawn = null;
      else if (counts[st.pending.k] > 0) counts[st.pending.k]--;
    }
    return [H.tilesOf(counts), drawn];
  }

  function renderMe() {
    var ses = st.ses, me = playerSeat(ses.human), req = st.prompt;
    var can = canDiscard(req);
    var sh = shownHand(), tiles = sh[0], drawn = sh[1];
    var co = prefs.coach && st.coach && st.coach.req === req && st.coach.rows ? st.coach : null, byTile = {};
    if (co) co.rows.forEach(function (r) { byTile[r.tile] = r; });
    var idx = 0;
    function cell(k, extra) {
      var r = byTile[k], i = idx++;
      return '<span class="tcell' + (r && r.best ? ' best' : '') + (i === st.cursor ? ' cur' : '') + (extra || '') + '" data-k="' + k + '" data-i="' + i + '">' +
        T.tile(k, { data: k }) + (r ? '<span class="clbl"><span title="Win chance after discarding this tile, with any target (the target alone: ' + pct(r.p) + '; see the Coach table)">' + pct(r.pAny === undefined ? r.p : r.pAny) + '</span>' +
          '<span class="evl" title="Expected points after this discard (win chance × payout, minus the cost of someone else winning first). The coach ranks discards by this, not by win chance.">' + evText(r.ev) + '</span>' +
          (r.why ? '<span class="why" title="' + esc(r.whyText) + '">' + esc(r.why) + '</span>' : '') +
          '<span class="dng" title="Danger: estimated chance this discard hands an opponent a win">' + pctD(r.danger) + '</span></span>' : '') + '</span>';
    }
    var hand = tiles.map(function (k) { return cell(k); }).join('');
    $('me').className = 'me' + (st.prompt || (ses.request() && ses.request().player === ses.human) ? ' active' : '') + (co ? ' coached' : '');
    $('mePanel').innerHTML = infoHtml(ses.human, me) + extrasHtml(me, ses.game()) +
      '<div class="melds">' + me.melds.map(function (mm) { return meldHtml(mm); }).join('') + flowersHtml(me.flowers, me.seat) + '</div>' +
      '<div class="handrow"><div class="hand' + (can ? ' can' : '') + '" id="hand">' + hand + '</div>' +
      (drawn !== null ? '<div class="drawn' + (can ? ' can' : '') + '" title="Your drawn tile">' + cell(drawn) + '</div>' : '') + '</div>';
    renderCoach();
  }

  function tileName(k) { return T.name(k); }

  function eventText(e) {
    var n = e.player !== undefined ? who(e.player) : '';
    switch (e.type) {
      case 'discard': return n + (n === 'You' ? ' discard ' : ' discards ') + tileName(e.tile);
      case 'claim': return n + (n === 'You' ? ' claim ' : ' claims ') + 'a ' + e.claim + ' of ' + tileName(e.tile) + ' from ' + who(e.from);
      case 'kong': return n + (n === 'You' ? ' declare ' : ' declares ') + (e.kind === 'concealed' ? 'a concealed kong' : 'a kong of ' + tileName(e.tile) + ' (added)');
      case 'flower': return n + (n === 'You' ? ' set aside ' : ' sets aside ') + tileName(e.tile);
      case 'win': return n + (n === 'You' ? ' win' : ' wins') + (e.selfDraw ? ' by self-draw' : ' off ' + who(e.from));
      case 'wall': return 'Wall game';
      case 'away': return n + (n === 'You' ? ' lost the connection: a bot plays for you' : ' dropped out: a bot plays for them until they are back');
      case 'back': return n + (n === 'You' ? ' are back' : ' is back');
      case 'joined': return n + (n === 'You' ? ' take over from a bot' : ' joins, taking over from a bot');
    }
    return e.type;
  }

  function optLabel(o) {
    if (o === 'pung') return 'Pung'; if (o === 'kong') return 'Kong';
    if (o[0] === 'chow') return 'Chow ' + (o[1] % 9 + 1) + '-' + (o[1] % 9 + 3);
    return (o[0] === 'concealed' ? 'Concealed kong of ' : 'Add to pung: kong of ') + tileName(o[1]);
  }

  function renderActions() {
    var req = st.prompt, ses = st.ses;
    var opts = req && req.type === 'call' ? req.options : [];
    var chows = opts.filter(function (o) { return Array.isArray(o) && o[0] === 'chow'; });
    $('bWin').disabled = !(req && (req.type === 'win' || (req.type === 'call' && req.win)));
    $('bPung').disabled = opts.indexOf('pung') < 0;
    $('bChow').disabled = !chows.length;
    $('bKong').disabled = !(opts.indexOf('kong') >= 0 || (req && req.type === 'kong'));
    $('bPass').disabled = !(req && req.type !== 'discard');
    $('bPass').textContent = req && req.type === 'win' && req.selfDraw ? 'Play on' : 'Pass';
    $('bUndo').hidden = !st.pending;
    var online = !!(ses && ses.remote);
    $('coachLbl').hidden = online && !ses.coachAllowed;
    $('autoPass').checked = !!prefs.autoPass;
    $('coachToggle').checked = !!prefs.coach;
    $('speed').value = prefs.speed;
    var p = '';
    if (!ses) p = '';
    else if (st.pending) {
      var pr = st.pending.req;
      p = 'You discard <b>' + tileName(st.pending.k) + '</b>' +
        (pr.type === 'win' ? ' and pass up the self-drawn win' : pr.type === 'kong' ? ' without declaring the kong' : '') +
        '. <span class="muted">Undo (Z) before the next player acts.</span>';
    } else if (!req && online) {
      var wt = ses.waiting();
      p = wt.length ? '<span style="color:var(--muted)">Waiting for ' + wt.map(function (q) { return who(q); }).join(', ') + '…</span>' : '';
    } else if (!req) {
      var r = ses.request();
      p = r ? '<span style="color:var(--muted)">' + who(r.player) + ' to play…</span>' : '';
    } else if (req.type === 'discard') {
      p = ses.lastDraw !== null ? 'You drew <b>' + tileName(ses.lastDraw) + '</b>. Tap a tile to discard.' : 'Your turn: tap a tile to discard.';
    } else if (req.type === 'call') {
      p = who(playerAtSeat(req.from)) + ' discarded <b>' + tileName(req.tile) + '</b>. ' + (req.win ? 'You can <b>win for ' + req.win + ' fan</b>, or claim it.' : 'Claim it?');
    } else if (req.type === 'win') {
      var fan = req.score ? req.score.fan : '?';
      if (req.selfDraw) p = 'You drew <b>' + tileName(req.tile) + '</b>: you can win by self-draw for <b>' + fan + ' fan</b>. Win, or tap a tile to discard and play on.';
      else if (req.robbing) p = who(playerAtSeat(req.from)) + ' is adding <b>' + tileName(req.tile) + '</b> to a pung. Rob the kong and win for <b>' + fan + ' fan</b>?';
      else p = who(playerAtSeat(req.from)) + ' discarded <b>' + tileName(req.tile) + '</b>: you can win for <b>' + fan + ' fan</b>!';
    } else if (req.type === 'kong') {
      p = 'You can declare a kong (' + req.options.map(optLabel).join(', ') + '). Press Kong, or tap a tile to discard.';
    }
    if (st.deadline && req) p += ' <span class="cd" id="cd"></span>';
    // online pause (games with a turn timer): the clocks stop until enough people press Play
    var pz = ses.remote ? ses.paused() : null;
    $('pauseBtn').hidden = !(ses.remote && ses.canPause() && !pz);
    if (pz) {
      var mine = pz.ready.indexOf(ses.human) >= 0;
      p = '<b>Paused</b> by ' + who(pz.by) + '. Play goes on when ' + pz.need + (pz.need === 1 ? ' person presses' : ' people press') + ' Play (' +
        (pz.ready.length ? pz.ready.map(who).join(', ') : 'none yet') + ' so far). ' +
        (mine ? '<span style="color:var(--muted)">Waiting for the others…</span>' : '<button class="primary" id="playBtn">Play</button>');
    }
    $('prompt').innerHTML = p;
    if ($('playBtn')) $('playBtn').onclick = function () { ses.play(); this.disabled = true; };
    tick();
    // sub-choices for several chows or kongs
    var ch = '';
    if (st.pick === 'chow') {
      ch = chows.map(function (o, i) {
        var t = '';
        for (var x = o[1]; x < o[1] + 3; x++) t += T.tile(x, { cls: x === req.tile ? 'hl' : '' });
        return '<button class="choice" data-i="' + i + '" title="' + optLabel(o) + '">' + t + '</button>';
      }).join('');
    } else if (st.pick === 'kong') {
      ch = req.options.map(function (o, i) {
        return '<button class="choice" data-i="' + i + '" title="' + optLabel(o) + '">' + T.tile(o[1]) + T.tile(o[1]) + T.tile(o[1]) + T.tile(o[1]) + '</button>';
      }).join('');
    }
    $('choices').innerHTML = ch;
    // the claimed tile, highlighted in the hand row of the claim
    if (req && (req.type === 'call' || (req.type === 'win' && !req.selfDraw)) && ses.lastDiscard) {
      /* the discard is already highlighted in its owner's discards */
    }
  }

  function playerAtSeat(seat) { return st.ses.game().players[seat].player; }

  /** Seconds left on an online question. */
  function tick() {
    var el = $('cd');
    if (!el || !st.deadline) return;
    var s = Math.max(0, Math.ceil((st.deadline - Date.now()) / 1000));
    el.textContent = s + ' s';
  }

  // ---------------------------------------------------------------- input
  function discardTile(k) {
    var req = st.prompt;
    if (!req) return;
    if (req.type === 'discard') discardChoice(k);
    else if (req.type === 'kong') discardChoice(k, null);           // declines the kong, then discards
    else if (req.type === 'win' && req.selfDraw) discardChoice(k, false);   // declines the win, then discards
  }

  function onHandClick(ev) {
    var el = ev.target.closest('[data-k]');
    if (!el || !st.prompt) return;
    discardTile(+el.dataset.k);
  }

  /** Arrow keys move a cursor along the hand; Enter or Up discards it. */
  function moveCursor(step) {
    var cells = document.querySelectorAll('#mePanel .tcell');
    if (!cells.length) return;
    st.cursor = st.cursor < 0 ? (step > 0 ? 0 : cells.length - 1) : (st.cursor + step + cells.length) % cells.length;
    Array.prototype.forEach.call(cells, function (c, i) { c.classList.toggle('cur', i === st.cursor); });
  }

  function wire() {
    $('mePanel').addEventListener('click', onHandClick);
    $('coach').addEventListener('click', function (ev) {
      var tr = ev.target.closest('tr[data-k]');
      if (tr && canDiscard(st.prompt)) discardTile(+tr.dataset.k);
    });
    $('bUndo').onclick = undo;
    $('coachToggle').onchange = function () {
      prefs.coach = this.checked; savePrefs();
      st.coach = null;
      if (prefs.coach && st.prompt) runCoach();
      else renderMe();
    };
    $('rulesBtn').onclick = function () {
      if (st.pending) commitPending();
      showRules(RULES, 'scoring', function () { hideCard(); });
    };
    $('pauseBtn').onclick = function () { if (st.ses && st.ses.remote) st.ses.pause(); };
    $('statsBtn').onclick = function () {
      if (st.pending) commitPending();
      showStats(function () { hideCard(); });
    };
    $('bWin').onclick = function () { if (st.prompt && (st.prompt.type === 'win' || st.prompt.win)) answer(true); };
    setInterval(tick, 250);
    $('bPung').onclick = function () { answer('pung'); };
    $('bKong').onclick = function () {
      var req = st.prompt;
      if (!req) return;
      if (req.type === 'call') answer('kong');
      else if (req.type === 'kong') {
        if (req.options.length === 1) answer(req.options[0]);
        else { st.pick = 'kong'; renderActions(); }
      }
    };
    $('bChow').onclick = function () {
      var req = st.prompt;
      if (!req || req.type !== 'call') return;
      var chows = req.options.filter(function (o) { return Array.isArray(o); });
      if (chows.length === 1) answer(chows[0]);
      else if (chows.length > 1) { st.pick = 'chow'; renderActions(); }
    };
    $('bPass').onclick = function () {
      var req = st.prompt;
      if (!req || req.type === 'discard') return;
      answer(req.type === 'win' ? false : null);
    };
    $('choices').addEventListener('click', function (ev) {
      var b = ev.target.closest('.choice');
      if (!b || !st.prompt) return;
      var req = st.prompt, i = +b.dataset.i;
      if (st.pick === 'chow') answer(req.options.filter(function (o) { return Array.isArray(o); })[i]);
      else if (st.pick === 'kong') answer(req.options[i]);
    });
    $('autoPass').onchange = function () {
      prefs.autoPass = this.checked; savePrefs();
      // a claim prompt already open is passed at once
      if (prefs.autoPass && st.prompt && st.prompt.type === 'call') answer(null);
    };
    $('speed').onchange = function () { prefs.speed = this.value; savePrefs(); if (st.ref) st.ref.botDelayMs = SPEEDS[prefs.speed] || 0; };
    $('newGameBtn').onclick = function () {
      if (st.ses && st.ses.remote && !st.ses.isDone() && !confirm(st.room ? 'Leave this online game? It ends the game for everyone at your table.' : 'Leave this online game? A bot will play your seat; open the link again to come back.')) return;
      showSetup();
    };
    document.addEventListener('keydown', function (ev) {
      if (ev.target.tagName === 'SELECT' || ev.target.tagName === 'INPUT' || !$('overlay').hidden) return;
      var key = ev.key.toLowerCase();
      if (st.pending && (key === 'z' || key === 'backspace')) { ev.preventDefault(); undo(); return; }
      if (!st.prompt) return;
      if (canDiscard(st.prompt)) {
        if (key === 'arrowright' || key === 'arrowleft') { ev.preventDefault(); moveCursor(key === 'arrowright' ? 1 : -1); return; }
        if ((key === 'enter' || key === 'arrowup') && st.cursor >= 0) {
          var cell = document.querySelector('#mePanel .tcell[data-i="' + st.cursor + '"]');
          if (cell) { ev.preventDefault(); discardTile(+cell.dataset.k); }
          return;
        }
      }
      var map = { w: 'bWin', p: 'bPung', c: 'bChow', k: 'bKong', escape: 'bPass', ' ': 'bPass' };
      if (map[key] && !$(map[key]).disabled) { ev.preventDefault(); $(map[key]).click(); }
    });
  }

  // ---------------------------------------------------------------- end of hand
  function handHtml(seatSnap, rec, small) {
    var tiles = seatSnap.tiles.slice(), win = null;
    if (rec && rec.outcome === 'win' && seatSnap.player === rec.winner && rec.result.winTile !== null && rec.result.winTile < 34) {
      win = rec.result.winTile;
      var i = tiles.indexOf(win);
      if (i >= 0 && rec.selfDraw) tiles.splice(i, 1);     // self-draw: the winning tile is already in the hand
    }
    var tail = seatSnap.melds.map(function (m) { return meldHtml(m); }).join('') + flowersHtml(seatSnap.flowers) + '</div>';
    var wg = win !== null ? SS.winGroups(tiles.concat([win]), win, rec) : null;
    if (wg) {
      return '<div class="row2' + (small ? ' small' : '') + '">' + wg.groups.map(function (grp, gi) {
        var hl = gi === wg.at ? grp.indexOf(win) : -1;
        return '<div class="tiles wgroup">' + grp.map(function (k, j) { return T.tile(k, j === hl ? { cls: 'hl' } : undefined); }).join('') + '</div>';
      }).join('') + tail;
    }
    // no split into sets (thirteen orphans, or no winning tile): sorted, with
    // the winning tile highlighted in its place
    var all = tiles.concat(win !== null ? [win] : []).sort(function (a, b) { return a - b; }), hlAt = win !== null ? all.lastIndexOf(win) : -1;
    return '<div class="row2' + (small ? ' small' : '') + '"><div class="tiles">' + all.map(function (k, j) { return T.tile(k, j === hlAt ? { cls: 'hl' } : undefined); }).join('') +
      '</div>' + tail;
  }

  function handEnd(rec) {
    var ses = st.ses, snap = ses.handEnd[rec.hand], m = ses.match, html = '';
    var dealerName = who(rec.dealer);
    if (rec.outcome === 'win') {
      var w = rec.winner, ws = snap.seats.filter(function (s) { return s.player === w; })[0];
      var whose = rec.loser === ses.human ? 'your' : who(rec.loser) + '’s';
      var how = rec.selfDraw ? 'by self-draw' : rec.items && rec.items.robbing_kong ? 'by robbing ' + whose + ' kong' : 'off ' + whose + ' discard';
      html += '<h2>' + (w === ses.human ? 'You win ' : who(w) + ' wins ') + how + '</h2>' +
        '<p>' + T.WIND_NAMES[snap.prevailing] + ' round, hand ' + (rec.hand + 1) + ' · dealer: ' + dealerName + '</p>' +
        '<h3>Winning hand</h3>' + handHtml(ws, rec);
      var keys = Object.keys(rec.items);
      html += '<h3>Fan</h3><table><tbody>' + keys.map(function (k) {
        var nm = ITEM_NAMES[k] || k.replace(/_/g, ' ');
        if (k === 'dragon_pung' && rec.items[k] > 1) nm += ' ×' + rec.items[k];
        return '<tr><td>' + esc(nm) + '</td><td class="n">' + rec.items[k] + '</td></tr>';
      }).join('') + '<tr class="total"><td>Total' + (rec.shape && rec.shape.indexOf('limit') === 0 ? ' (limit hand)' : '') + '</td><td class="n">' + rec.fan + ' fan</td></tr></tbody></table>';
      var cap = RULES.payout_fan_cap || 10, base = H.basePoints(rec.fan, RULES);
      html += '<h3>Payments</h3><p>' + (rec.fan > cap ? rec.fan + ' fan pays as ' + cap + ' fan (the payout cap). ' : '') + 'Base points: <b>' + base + '</b>. ' +
        (rec.selfDraw ? 'Self-draw: each other player pays ' + (H.selfDrawPay(RULES) === 1 ? base + '.' : H.selfDrawPay(RULES) + ' × ' + base + ' = ' + (H.selfDrawPay(RULES) * base) + '.') :
          (HALF_GUN ? who(rec.loser) + (rec.loser === ses.human ? ' pay' : ' pays') + ' 2 × ' + base + ' = ' + (2 * base) + ' for the discard; the other two pay ' + base + ' each.' :
            who(rec.loser) + (rec.loser === ses.human ? ' pay' : ' pays') + ' 4 × ' + base + ' = ' + (4 * base) + ' (full gun: the discarder pays for everyone).')) + '</p>';
    } else {
      html += '<h2>Wall game</h2><p>' + T.WIND_NAMES[snap.prevailing] + ' round, hand ' + (rec.hand + 1) + ' · nobody won before the wall ran down to the ' + RULES.wall.dead_wall_reserve + '-tile reserve. No payments.</p>';
    }
    html += '<table><thead><tr><th>Player</th><th class="n">This hand</th><th class="n">Total</th></tr></thead><tbody>' +
      [0, 1, 2, 3].map(function (r) {
        var p = (ses.human + r) % 4, d = rec.net[p];
        return '<tr><td>' + playerLabel(p, r) + (p !== ses.human ? ' <span style="color:var(--card-muted);font-size:12px">' + esc(botLabel(p)) + '</span>' : '') + '</td><td class="n ' + (d > 0 ? 'pos' : d < 0 ? 'neg' : '') + '">' + signed(d) +
          '</td><td class="n">' + signed(scoreAfter(rec.hand, p)) + '</td></tr>';
      }).join('') + '</tbody></table>';
    // what happens next
    var next;
    if ((RULES.deal_rotation || 'dealer_keeps') === 'every_hand') next = 'The deal passes to ' + who((rec.dealer + 1) % 4) + '.';
    else if (rec.outcome !== 'win') next = 'The dealer (' + dealerName + ') keeps the deal.';
    else if (rec.winner === rec.dealer) next = 'The dealer won and keeps the deal.';
    else next = 'The deal passes to ' + who((rec.dealer + 1) % 4) + '.';
    var after = m.hands[rec.hand + 1];
    if (ses.isDone() && rec.hand === m.hands.length - 1) next = m.endedBy === 'hand_cap' ? 'The game stopped at the ' + m.maxHands + '-hand safety cap.' : 'That was the last hand.';
    else {
      var nextPrev = after ? after.prevailing : 'ESWN'[m.prevailing];
      if (nextPrev !== rec.prevailing) next += ' The ' + T.WIND_NAMES['ESWN'.indexOf(nextPrev)] + ' round begins.';
    }
    html += '<p style="margin-top:10px">' + esc(next) + '</p>';
    html += '<details><summary>Show every hand</summary><div class="reveal">' + snap.seats.slice().sort(function (a, b) { return rel(a.player) - rel(b.player); }).map(function (s) {
      return '<b>' + who(s.player) + '</b>' + handHtml(s, rec, true);
    }).join('') + '</div></details>';
    var last = ses.isDone() && rec.hand === m.hands.length - 1;
    html += '<div class="btns"><button class="primary" id="nextBtn">' + (last ? 'See final scores' : 'Next hand') + '</button></div>';
    showCard(html);
    return new Promise(function (res) {
      $('nextBtn').onclick = function () { hideCard(); res(); };
      $('nextBtn').focus();
    });
  }

  function scoreAfter(handNo, p) {
    var t = 0, hs = st.ses.match.hands;
    for (var i = 0; i <= handNo && i < hs.length; i++) t += hs[i].net[p];
    return t;
  }

  function showFinal() {
    var ses = st.ses, m = ses.match;
    var order = [0, 1, 2, 3].map(function (r) { return (ses.human + r) % 4; }).sort(function (a, b) { return m.scores[b] - m.scores[a]; });
    var wins = [0, 0, 0, 0], selfDraws = [0, 0, 0, 0], dealIns = [0, 0, 0, 0], walls = 0;
    m.hands.forEach(function (h) {
      if (h.outcome !== 'win') { walls++; return; }
      wins[h.winner]++;
      if (h.selfDraw) selfDraws[h.winner]++;
      else if (h.loser !== null) dealIns[h.loser]++;
    });
    var place = order.indexOf(ses.human) + 1;
    if (!ses.remote) withStats(function (s) { return STATS.gameFinished(s, ses.seed, ses.mode, m.scores[ses.human], placeOf(m.scores, ses.human)); });
    var life = STATS.summary(loadStats());
    showCard('<h2>' + (place === 1 ? 'You finish first!' : 'You finish ' + ['first', 'second', 'third', 'fourth'][place - 1]) + '</h2>' +
      '<p>' + MODE_NAME[ses.mode] + ' · ' + m.hands.length + ' hand' + (m.hands.length === 1 ? '' : 's') + ' · ' + walls + ' wall game' + (walls === 1 ? '' : 's') +
      (m.endedBy === 'hand_cap' ? ' · stopped at the ' + m.maxHands + '-hand safety cap' : '') + '</p>' +
      '<table><thead><tr><th>#</th><th>Player</th><th class="n">Wins</th><th class="n">Self-draws</th><th class="n">Dealt in</th><th class="n">Score</th></tr></thead><tbody>' +
      order.map(function (p, i) {
        return '<tr><td>' + (i + 1) + '</td><td>' + who(p) + (p !== ses.human ? ' <span style="color:var(--card-muted);font-size:12px">' + esc(botLabel(p)) + '</span>' : '') + '</td><td class="n">' + wins[p] +
          '</td><td class="n">' + selfDraws[p] + '</td><td class="n">' + dealIns[p] + '</td><td class="n ' + (m.scores[p] > 0 ? 'pos' : m.scores[p] < 0 ? 'neg' : '') + '">' + signed(m.scores[p]) + '</td></tr>';
      }).join('') + '</tbody></table>' +
      '<p style="margin-top:12px">Lifetime: ' + life.gamesFinished + ' finished game' + (life.gamesFinished === 1 ? '' : 's') +
      ', win rate ' + pct(life.winRate) + ' of ' + life.hands + ' hands' +
      (life.pointsPerGame !== null ? ', ' + signed(Math.round(life.pointsPerGame)) + ' points per game' : '') + '.</p>' +
      '<div class="btns"><button class="secondary" id="statsBtn3">Your stats</button><button class="secondary" id="setupBtn">Change settings</button><button class="primary" id="againBtn">Play again</button></div>');
    $('statsBtn3').onclick = function () { showStats(showFinal); };
    $('againBtn').onclick = function () {
      if (!ses.remote) return startNew();
      if (st.room) { var room = st.room; st.ses = null; st.ref = null; room.newGame(); hostOnline(room); }
      else waitHostCard();
    };
    if (ses.remote && !st.room) $('againBtn').textContent = 'Stay at the table';
    if (ses.remote && st.room) $('againBtn').textContent = 'New game, same table';
    function waitHostCard() {
      showCard('<h2>Waiting for the host</h2><p>You keep your seat. When the host starts a new game at this table you will be taken there.</p><div class="btns"><button class="secondary" id="leaveT">Leave the table</button></div>');
      $('leaveT').onclick = function () { store(MP_KEY, null); history.replaceState(null, '', location.pathname); st.ses = null; showSetup(); };
    }
    $('setupBtn').onclick = function () { st.ses = null; showSetup(); };
  }

  // ---------------------------------------------------------------- scoring and how-to-play card
  /** Scoring (default) and How to Play tabs for these rules (ui/rules.js). */
  function showRules(rules, tab, back) {
    showCard(window.HKMJ_RULESCARD.html(rules, tab));
    $('card').querySelectorAll('.rtab').forEach(function (b) {
      b.onclick = function () { showRules(rules, b.getAttribute('data-tab'), back); };
    });
    $('rulesClose').onclick = function () { back(); };
    $('rulesX').onclick = function () { back(); };
  }

  // ---------------------------------------------------------------- lifetime stats card
  function showStats(back) {
    var s = STATS.summary(loadStats());
    function fig(label, val, sub) {
      return '<div class="fig"><div class="fv">' + val + '</div><div class="fl">' + label + '</div>' + (sub ? '<div class="fs">' + sub + '</div>' : '') + '</div>';
    }
    var n = function (x, d) { return x === null ? '–' : x.toFixed(d || 0); };
    var html = '<h2>Your stats</h2><p>Kept in this browser on this device since ' + esc(new Date(s.since).toLocaleDateString()) + '.</p>';
    if (!s.hands && !s.gamesStarted) html += '<p style="margin-top:12px">No hands played yet. Finish a hand and it will show up here.</p>';
    else {
      html += '<div class="figs">' +
        fig('Games', s.gamesFinished, s.gamesStarted > s.gamesFinished ? (s.gamesStarted - s.gamesFinished) + ' unfinished' : 'all finished') +
        fig('Hands', s.hands, s.wallGames + ' wall game' + (s.wallGames === 1 ? '' : 's')) +
        fig('Win rate', pct(s.winRate), s.wins + ' win' + (s.wins === 1 ? '' : 's') + (s.wins ? ', ' + pct(s.selfDrawShare) + ' self-drawn' : '')) +
        fig('Points per game', s.pointsPerGame === null ? '–' : signed(Math.round(s.pointsPerGame)), 'finished games; ' + (s.pointsPerHand === null ? '–' : signed(+s.pointsPerHand.toFixed(1))) + ' per hand') +
        fig('Deal-ins', s.dealIns, s.hands ? pct(s.dealInRate) + ' of hands' : '') +
        fig('Average win', s.avgWinFan === null ? '–' : n(s.avgWinFan, 1) + ' fan', s.avgWinPoints === null ? '' : signed(Math.round(s.avgWinPoints)) + ' points') +
        '</div>';
      if (s.gamesFinished) html += '<h3>Finishing places</h3><div class="places">' + ['1st', '2nd', '3rd', '4th'].map(function (l, i) {
        var w = s.gamesFinished ? 100 * s.places[i] / s.gamesFinished : 0;
        return '<div class="pl"><span>' + l + '</span><div class="plbar"><div style="width:' + w.toFixed(0) + '%"></div></div><b>' + s.places[i] + '</b></div>';
      }).join('') + '</div>';
      html += '<h3>Most common winning hands</h3>';
      if (!s.topHands.length) html += '<p>No wins yet.</p>';
      else html += '<table><tbody>' + s.topHands.slice(0, 6).map(function (t) {
        return '<tr><td>' + esc(t.label) + '</td><td class="n">' + t.n + '</td><td class="n">' + pct(t.n / s.wins) + '</td></tr>';
      }).join('') + '</tbody></table>';
      if (s.best) html += '<p style="margin-top:8px">Best hand: <b>' + esc(s.best.label) + '</b>, ' + s.best.fan + ' fan for ' + signed(s.best.points) + ' points (' + esc(new Date(s.best.at).toLocaleDateString()) + ').</p>';
      var modes = Object.keys(s.byMode).filter(function (k) { return s.byMode[k].started; });
      if (modes.length) html += '<h3>By game length</h3><table><thead><tr><th>Mode</th><th class="n">Started</th><th class="n">Finished</th><th class="n">Points per game</th></tr></thead><tbody>' +
        modes.map(function (k) {
          var b = s.byMode[k];
          return '<tr><td>' + esc(MODE_NAME[k] || k) + '</td><td class="n">' + b.started + '</td><td class="n">' + b.finished + '</td><td class="n">' + (b.finished ? signed(Math.round(b.points / b.finished)) : '–') + '</td></tr>';
        }).join('') + '</tbody></table>';
    }
    html += '<div class="btns"><button class="secondary danger" id="resetStats">Reset lifetime stats</button><button class="primary" id="statsBack">Back</button></div>';
    showCard(html);
    $('statsBack').onclick = function () { back(); };
    $('resetStats').onclick = function () {
      if (!confirm('Reset your lifetime stats? This cannot be undone.')) return;
      var fresh = STATS.empty();
      // keep the record of what was already counted, so the game in progress does not count old hands again
      fresh.seen = loadStats().seen;
      store(STATS_KEY, fresh);
      showStats(back);
    };
  }

  function renderTable() { render(); }

  // ---------------------------------------------------------------- start
  wire();
  var roomInUrl = (location.search.match(/[?&]room=([^&]+)/) || [])[1];
  if (/[?&]mp=local\b/.test(location.search)) startLocalOnline();
  else if (roomInUrl && ROOM.normCode(decodeURIComponent(roomInUrl))) joinOnline(ROOM.normCode(decodeURIComponent(roomInUrl)));
  else showSetup();
})();
