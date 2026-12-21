import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createPeerManager } from "../network/peerManager.js";

function setup(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const links = [], errors = [], packets = [], lists = [];
  function link(id) {
    const channel = Object.assign(new EventEmitter(), {
      peer: id, open: false, sent: [],
      start() { this.open = true; this.emit("open"); },
      send(data) { this.sent.push(data); },
      close() { this.open = false; this.closed = true; this.emit("close"); },
    });
    links.push(channel);
    return channel;
  }
  const peer = Object.assign(new EventEmitter(), {
    id: "Bob", open: true, connect: link,
    reconnect: t.mock.fn(), destroy: t.mock.fn(),
  });
  const manager = createPeerManager({
    username: "Bob", onReady() {}, onActivity() {}, onStatus() {},
    onError: e => errors.push(e), onPeersChanged: list => lists.push(list),
    onPacket: (...args) => packets.push(args),
  }, peer);
  t.after(manager.destroy);
  peer.emit("open", peer.id);
  return { manager, peer, link, links, errors, lists, packets };
}

test("handshake, direct neighbors and packet identity", async t => {
  const { manager, links, lists, packets } = setup(t);
  assert.throws(() => manager.connect("Bob"), /yourself/);
  assert.throws(() => manager.connect("!"), /Invalid/);
  manager.connect("A");
  assert.throws(() => manager.connect("A"), /already/);
  const a = links[0];
  a.start();
  a.emit("data", { type: "hello", username: " Alice " });
  assert.deepEqual(lists.at(-1), [{ id: "A", username: "Alice" }]);
  a.emit("data", { type: "chat" });
  await manager.sendToPeer("A", { type: "reply" });
  assert.deepEqual(a.sent, [{ type: "hello", username: "Bob" }, { type: "reply" }]);
  assert.deepEqual(packets, [[{ type: "chat" }, "A", "Bob"]]);
  a.close();
  assert.deepEqual(lists.at(-1), []);
  await assert.rejects(manager.sendToPeer("A", {}), /not connected/);
});

test("unavailable target can retry while another dial stays pending", t => {
  const { manager, peer, links, errors } = setup(t);
  manager.connect("A");
  manager.connect("C");
  peer.emit("error", { type: "peer-unavailable", message: "Could not connect to peer A" });
  assert.ok(links[0].closed);
  manager.connect("A");
  links[2].start();
  t.mock.timers.tick(15000);
  assert.ok(links[1].closed);
  assert.equal(errors.length, 2);
  assert.match(errors[1], /timed out.*C/);
});

test("simultaneous dials keep the smaller ID's outgoing channel", t => {
  const { manager, link, peer, links } = setup(t);
  for (const id of ["A", "C"]) {
    manager.connect(id);
    peer.emit("connection", link(id));
  }
  assert.deepEqual(links.map(item => !!item.closed), [true, false, false, true]);
});

test("signaling loss preserves open links and cleanup cancels retries", async t => {
  const { manager, peer, links } = setup(t);
  manager.connect("A");
  links[0].start();
  peer.disconnected = true;
  peer.emit("disconnected");
  await manager.sendToPeer("A", {});
  t.mock.timers.tick(1000);
  assert.equal(peer.reconnect.mock.callCount(), 1);
  peer.emit("disconnected");
  manager.destroy();
  t.mock.timers.tick(5000);
  assert.ok(links[0].closed);
  assert.equal(peer.reconnect.mock.callCount(), 1);
});
