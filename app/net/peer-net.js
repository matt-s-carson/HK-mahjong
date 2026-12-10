/*
 * HK mahjong online multiplayer: connections between browsers (2026-12-09).
 *
 * Uses PeerJS (WebRTC). Browsers talk to each other directly; the free
 * PeerJS broker (0.peerjs.com) only introduces them, using the room's id.
 * The library is loaded from a CDN the first time it is needed, so single
 * player never touches the network.
 *
 * Exposes window.HKMJ_PEERNET = {load(), net} where net has the shape
 * room.js expects: host(id, {onConnect}) and join(id).
 */
(function (root) {
  'use strict';
  var SRC = 'https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js';
  var loading = null;

  function load() {
    if (root.Peer || (root.peerjs && root.peerjs.Peer)) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = SRC;
      s.onload = function () { res(); };
      s.onerror = function () { loading = null; rej(new Error('could not load the connection library (are you online?)')); };
      document.head.appendChild(s);
    });
    return loading;
  }
  function PeerCls() { return root.Peer || root.peerjs.Peer; }

  /** Wrap a PeerJS DataConnection in the small interface room.js uses. */
  function wrap(dc) {
    var onMsg = null, onClose = null, closed = false, queue = [];
    dc.on('data', function (d) {
      var m = d;
      if (typeof d === 'string') { try { m = JSON.parse(d); } catch (e) { return; } }
      if (onMsg) onMsg(m); else queue.push(m);
    });
    function gone() { if (closed) return; closed = true; if (onClose) onClose(); }
    dc.on('close', gone);
    dc.on('error', gone);
    return {
      send: function (m) { if (!closed && dc.open) dc.send(JSON.stringify(m)); },
      close: function () { try { dc.close(); } catch (e) { /* already closed */ } gone(); },
      onMessage: function (fn) { onMsg = fn; while (queue.length) fn(queue.shift()); },
      onClose: function (fn) { onClose = fn; if (closed) fn(); }
    };
  }

  function openPeer(id) {
    return new Promise(function (res, rej) {
      var P = PeerCls(), peer = id ? new P(id, { debug: 1 }) : new P({ debug: 1 }), done = false;
      peer.on('open', function () { if (!done) { done = true; res(peer); } });
      peer.on('error', function (e) { if (!done) { done = true; try { peer.destroy(); } catch (x) { /* */ } rej(e); } });
    });
  }

  var net = {
    host: function (id, h) {
      return load().then(function () { return openPeer(id); }).then(function (peer) {
        peer.on('connection', function (dc) {
          dc.on('open', function () { h.onConnect(wrap(dc)); });
        });
        // lost touch with the broker (friends already connected keep playing): try again
        // (keeps trying every few seconds until it is back, so friends who drop
        // can always find the table again)
        var retry = null;
        function again() {
          if (retry || peer.destroyed || !peer.disconnected) return;
          retry = setTimeout(function () { retry = null; try { peer.reconnect(); } catch (e) { /* */ } setTimeout(again, 5000); }, 2000);
        }
        peer.on('disconnected', again);
        peer.on('error', function (e) { console.warn('peer error', e && e.type, e); });
        return { close: function () { try { peer.destroy(); } catch (e) { /* */ } } };
      });
    },
    join: function (id) {
      return load().then(function () { return openPeer(null); }).then(function (peer) {
        return new Promise(function (res, rej) {
          var dc = peer.connect(id, { reliable: true, serialization: 'raw' }), done = false;
          var timer = setTimeout(function () { fail(new Error('the host did not answer')); }, 15000);
          function fail(e) { if (done) return; done = true; clearTimeout(timer); try { peer.destroy(); } catch (x) { /* */ } rej(e); }
          peer.on('error', function (e) { fail(e && e.type === 'peer-unavailable' ? Object.assign(new Error('no table with that code is open'), { type: e.type }) : e); });
          dc.on('open', function () {
            if (done) return;
            done = true; clearTimeout(timer);
            var c = wrap(dc), close = c.close;
            c.close = function () { close(); try { peer.destroy(); } catch (e) { /* */ } };
            res(c);
          });
        });
      });
    }
  };

  root.HKMJ_PEERNET = { load: load, net: net };
})(typeof window !== 'undefined' ? window : this);
