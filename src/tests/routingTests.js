import { test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate as settle } from "node:timers/promises";
import { createChatPacket } from "../messaging/directMessaging.js";
import { createMessageRouter } from "../routing/messageRouter.js";
import { shortestPaths, createTopology } from "../routing/topology.js";

// Each router only knows its own neighbors. Queue packets like DataChannel events.
async function mesh(t, edges, intercept = () => {}, timeoutMs = 500, ids = edges.join("")) {
  const nodes = {};
  const wire = [];
  for (const id of new Set(ids)) {
    const state = { links: new Set(), messages: [], errors: [], activity: [] };
    const router = createMessageRouter({
      localId: id, username: "User-" + id, timeoutMs,
      onMessage: message => state.messages.push(message),
      onPeersChanged: peers => { state.peers = peers; },
      onActivity: text => state.activity.push(text),
      onError: error => state.errors.push(error),
      sendToPeer(to, packet) {
        const item = { from: id, to, packet: structuredClone(packet) };
        wire.push(item);
        if (intercept(item) === "drop") return;
        if (!state.links.has(to)) throw new Error("Missing connection");
        queueMicrotask(() => nodes[to].onPacket(item.packet, id));
      },
    });
    nodes[id] = Object.assign(state, router);
    t.after(router.destroy);
  }

  async function link([a, b], connected = true) {
    for (const [id, other] of [[a, b], [b, a]]) {
      const node = nodes[id];
      if (connected) node.links.add(other);
      else node.links.delete(other);
      node.setPeers([...node.links].map(id => ({ id, username: "User-" + id })));
    }
    await settle();
  }
  for (const edge of edges) await link(edge);
  const chats = () => wire.filter(item => item.packet.type === "chat");
  return { ...nodes, link, wire, chats };
}

test("BFS finds the shortest path, skipping visited peers and honoring the limit", () => {
  const graph = new Map([["A", ["B", "C"]], ["B", ["A", "D"]], ["D", ["E"]], ["C", ["E"]]]);
  assert.deepEqual(shortestPaths(graph, "A").get("E"), ["A", "C", "E"]);
  assert.deepEqual(shortestPaths(graph, "A", ["C"]).get("E"), ["A", "B", "D", "E"]);
  assert.equal(shortestPaths(graph, "A", [], 1).has("E"), false);
  assert.equal(shortestPaths(graph, "A").has("A"), false);
});

test("a triangle prioritizes direct delivery and stops flooding updates", async t => {
  const { A, B, C, chats, wire } = await mesh(t, ["AB", "BC", "AC"]);
  const sent = await A.sendMessage("C", "Hello");
  assert.equal(sent.route, "direct");
  assert.deepEqual(chats().map(p => p.to), ["C"]);
  assert.equal(C.messages[0].id, sent.id);
  assert.equal(B.messages.length, 0);
  assert.ok(wire.length < 50);
});

test("new peer learns existing graph, relay keeps payload out of its inbox", async t => {
  const { A, B, C, D, chats, wire } = await mesh(t, ["CD", "BC", "AB"]);
  assert.deepEqual(A.peers.find(p => p.id === "D"), {
    id: "D", username: "User-D", route: "relay", hops: 3,
  });
  const sent = await A.sendMessage("D", "  Günaydın 👋  ");
  assert.equal(sent.route, "relay");
  assert.deepEqual(chats().map(p => p.packet.path), [["A"], ["A","B"], ["A","B","C"]]);
  assert.deepEqual(wire.filter(p => p.packet.type === "receipt").map(p => p.to), ["C","B","A"]);
  assert.equal(D.messages[0].text, "Günaydın 👋");
  assert.equal(D.messages[0].id, sent.id);
  assert.equal(B.messages.length + C.messages.length, 0);
  assert.match(B.activity[0], /Relayed message/);
  await D.sendMessage("A", "Reply");
  assert.equal(A.messages[0].senderId, "D");
});

test("cycle reroutes on loss, then removes unreachable peer and recovers", async t => {
  const { A, D, link, chats } = await mesh(t, ["AB", "BD", "AC", "CD"]);
  await A.sendMessage("D", "First");
  assert.deepEqual(chats().map(p => p.to), ["B", "D"]);
  await link("BD", false);
  await A.sendMessage("D", "Second");
  assert.deepEqual(chats().slice(2).map(p => p.to), ["C", "D"]);
  await link("CD", false);
  assert.ok(!A.peers.some(p => p.id === "D"));
  await assert.rejects(A.sendMessage("D", "Lost"), /No route/);
  await link("CD");
  await A.sendMessage("D", "Back");
  assert.equal(D.messages.length, 3);
});

test("concurrent and late duplicates are ignored at relay and destination", async t => {
  const { B, C, chats } = await mesh(t, ["AB", "BC"]);
  const packet = createChatPacket("A", "C", "Only once");
  await Promise.all([B.onPacket(packet, "A"), B.onPacket(packet, "A")]);
  await B.onPacket(packet, "A");
  await C.onPacket(chats()[0].packet, "B");
  assert.equal(chats().length, 1);
  assert.equal(C.messages.length, 1);
  assert.deepEqual(packet.path, ["A"]);
});

test("same ID from a different sender does not suppress a valid message", async t => {
  const { B } = await mesh(t, ["AB", "BC"]);
  for (const id of ["A", "C"]) {
    await B.onPacket({ ...createChatPacket(id, "B", "Hi"), id: "same" }, id);
  }
  assert.equal(B.messages.length, 2);
});

test("invalid packets, previous hop mismatch and loops never get forwarded", async t => {
  const { B, chats } = await mesh(t, ["AB", "BC"]);
  const packet = createChatPacket("A", "C", "Hi");
  for (const invalid of [null, { type: "other" }, { ...packet, id: " " },
    { ...packet, text: "" }, { ...packet, path: ["A", "D"] },
    { ...packet, path: ["A", "B", "D", "A"] },
    { ...packet, senderId: "D", path: ["D", "B", "A"] }]) {
    await B.onPacket(invalid, "A");
  }
  assert.equal(B.errors.length, 7);
  assert.equal(chats().length, 0);
  await B.onPacket(packet, "A");
  assert.equal(chats().length, 1);
});

test("eight links are allowed, nine are rejected", async t => {
  const { A, I, J } = await mesh(t, ["AB","BC","CD","DE","EF","FG","GH","HI","IJ"]);
  await A.sendMessage("I", "Eighth");
  assert.equal(I.messages[0].path.length, 8);
  await assert.rejects(A.sendMessage("J", "Ninth"), /No route/);
  await I.onPacket({ ...createChatPacket("A", "J", "Too far"), path: [..."ABCDEFGH"] }, "H");
  assert.match(I.errors.at(-1), /Hop limit/);
  assert.equal(J.messages.length, 0);
});

test("routing errors return to the sender across multiple relays", async t => {
  const { A, C, D } = await mesh(t, ["AB", "BC", "CD"], ({ from, packet }) => {
    if (packet.type === "chat" && from === "C") throw new Error("DataChannel closed");
  });
  await assert.rejects(A.sendMessage("D", "Hi"), /relay/);
  assert.match(C.errors[0], /DataChannel closed/);
  assert.equal(D.messages.length, 0);
});

test("wrong neighbor and wrong recipient cannot acknowledge delivery", async t => {
  const { A, chats } = await mesh(t, ["AB", "AC"], ({ packet }) => {
    if (packet.type === "chat") return "drop";
  }, 35);
  const result = A.sendMessage("B", "Hi");
  const receipt = { ...chats()[0].packet, type: "receipt", status: "delivered" };
  await A.onPacket(receipt, "C");
  await A.onPacket({ ...receipt, receiverId: "C" }, "B");
  await assert.rejects(result, /timed out/);
});

test("disconnect and logout reject pending sends and block later sends", async t => {
  const { A } = await mesh(t, ["AB", "AC"], () => "drop");
  const first = A.sendMessage("B", "One");
  A.setPeers([{ id: "C", username: "User-C" }]);
  await assert.rejects(first, /Connection lost/);
  const second = A.sendMessage("C", "Two");
  A.destroy();
  await assert.rejects(second, /closed/);
  await assert.rejects(A.sendMessage("C", "Three"), /closed/);
});

test("invalid and stale topology announcements cannot restore withdrawn links", () => {
  let peers;
  const graph = createTopology({
    localId: "A", username: "Alice", sendUpdate() {},
    onPeersChanged: value => { peers = value; },
  });
  graph.setPeers([{ id: "B", username: "Bob" }]);
  const update = { type: "topology", origin: "B", username: "Bob", seq: 2, neighbors: ["A","C"] };
  graph.receive(update, "B");
  assert.equal(peers.length, 1);
  graph.receive({ ...update, origin: "C", username: "Carol", neighbors: ["B"] }, "B");
  assert.equal(peers.length, 2);
  graph.receive({ ...update, seq: 3, neighbors: ["A"] }, "B");
  graph.receive(update, "B");
  assert.equal(peers.length, 1);
  assert.throws(() => graph.receive({ ...update, neighbors: ["B"] }, "B"), /Invalid/);
  assert.throws(() => graph.receive({ ...update, seq: -1 }, "B"), /Invalid/);
});

test("silent route is withdrawn on refresh, direct neighbor stays available", t => {
  t.mock.timers.enable({ apis: ["Date"], now: 1000 });
  let peers;
  const graph = createTopology({
    localId: "A", username: "Alice", sendUpdate() {},
    onPeersChanged: value => { peers = value; },
  });
  graph.setPeers([{ id: "B", username: "Bob" }]);
  graph.receive({ origin: "B", username: "Bob", seq: 1, neighbors: ["A", "C"] }, "B");
  graph.receive({ origin: "C", username: "Carol", seq: 1, neighbors: ["B"] }, "B");
  assert.equal(peers.length, 2);
  t.mock.timers.tick(90_001);
  graph.refresh();
  assert.deepEqual(peers.map(peer => peer.id), ["B"]);
});

test("relay never sends a chat back through its previous hop", async t => {
  const { B, chats, wire } = await mesh(t, ["AB", "AC"]);
  await B.onPacket(createChatPacket("A", "C", "Wrong way"), "A");
  assert.equal(chats().length, 0);
  assert.equal(wire.at(-1).packet.status, "failed");
  assert.match(B.errors[0], /No route/);
});

test("missing receipt is not a delivery confirmation even if the receiver got it", async t => {
  const { A, B } = await mesh(t, ["AB"], ({ packet }) => {
    if (packet.type === "receipt") return "drop";
  }, 30);
  await assert.rejects(A.sendMessage("B", "Please confirm"), /unconfirmed/);
  assert.equal(B.messages.length, 1);
});

test("asynchronous transport failure is returned without waiting for timeout", async t => {
  const router = createMessageRouter({
    localId: "A", username: "Alice",
    async sendToPeer(id, packet) {
      if (packet.type === "chat") throw new Error("Write failed");
    },
    onPeersChanged() {}, onMessage() {}, onActivity() {}, onError() {},
  });
  t.after(router.destroy);
  router.setPeers([{ id: "B", username: "Bob" }]);
  await assert.rejects(router.sendMessage("B", "Hi"), /Write failed/);
});

test("connection startup recovers a lost topology and missing name without resending chat", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const updates = [];
  let peers;
  const a = createMessageRouter({
    localId: "A", username: "Alice", sendToPeer: (id, p) => updates.push(p),
    onPeersChanged() {}, onMessage() {}, onActivity() {}, onError: assert.fail,
  });
  const b = createMessageRouter({
    localId: "B", username: "Bob", sendToPeer() {},
    onPeersChanged(list) { peers = list; },
    onMessage() {}, onActivity() {}, onError: assert.fail,
  });
  t.after(a.destroy);
  t.after(b.destroy);
  a.setPeers([{ id: "B", username: "B" }]);
  updates.length = 0; // The far end was not yet ready.
  b.setPeers([{ id: "A", username: "A" }]);
  t.mock.timers.tick(501);
  assert.deepEqual(updates.map(p => p.type), ["topology"]);
  b.onPacket(updates[0], "A");
  assert.equal(peers[0].username, "Alice");
});

test("a new ID cannot inherit another session's disconnected routing table", async t => {
  const { A, B, C, D, link, wire } = await mesh(t, ["AB", "BC", "AD"]);
  await link("AD", false);
  await link("AB", false);
  await link("BC", false);
  wire.length = 0;
  await link("AD");
  await link("CD");
  assert.deepEqual(D.peers.map(p => p.id).sort(), ["A", "C"]);
  assert.deepEqual(B.peers, []);
  assert.ok(!wire.some(({ packet }) => packet.origin === "B"));
  await A.sendMessage("C", "New relay");
  assert.deepEqual(C.messages[0].path, ["A", "D"]);
});

test("a late older announcement cannot restore a route withdrawn by the far endpoint", () => {
  let peers;
  const graph = createTopology({
    localId: "A", username: "Alice", sendUpdate() {},
    onPeersChanged: list => { peers = list; },
  });
  graph.setPeers([{ id: "B", username: "Bob" }]);
  graph.receive({ origin: "B", username: "Bob", seq: 1, neighbors: ["A", "C"] }, "B");
  const old = { origin: "C", username: "Carol", seq: 1, neighbors: ["B"] };
  graph.receive(old, "B");
  assert.equal(peers.length, 2);
  graph.receive({ ...old, seq: 2, neighbors: [] }, "B");
  graph.receive(old, "B");
  assert.equal(peers.length, 1);
});

test("simultaneous duplicate arriving from different relays is displayed once", async t => {
  const { D } = await mesh(t, ["AB", "AC", "BD", "CD"]);
  const packet = createChatPacket("A", "D", "Only once");
  await Promise.all(["B", "C"].map(from =>
    D.onPacket({ ...packet, path: ["A", from] }, from)
  ));
  assert.equal(D.messages.length, 1);
});

test("invalid dates and overlong padded payloads do not reach the relay target", async t => {
  const { B, C, chats } = await mesh(t, ["AB", "BC"]);
  const packet = createChatPacket("A", "C", "Valid");
  await B.onPacket({ ...packet, timestamp: 9e15 }, "A");
  await B.onPacket({ ...packet, text: "x" + " ".repeat(500) }, "A");
  assert.equal(B.errors.length, 2);
  assert.equal(chats().length, 0);
  await B.onPacket(packet, "A");
  assert.equal(C.messages.length, 1);
});

test("a newly attached peer learns unchanged links when two network components reconnect", async t => {
  const { B, D, link } = await mesh(t, ["AE", "AC", "CD", "BC"]);
  await link("AC", false);
  await link("BC", false);
  await link("AB");
  await link("AC");
  await B.sendMessage("D", "Reconnected");
  assert.deepEqual(D.messages[0].path, ["B", "A", "C"]);
});

test("all 1,024 five-peer graphs agree with independent shortest distances", async t => {
  const ids = [..."ABCDE"];
  const pairs = ids.flatMap((a, i) => ids.slice(i + 1).map(b => [a, b]));
  const net = await mesh(t, [], undefined, 2000, ids);
  const totals = { direct: 0, relay: 0, unreachable: 0 };

  // Gray code changes a single link on each step, including joins and splits.
  for (let step = 0; step < 2 ** pairs.length; step++) {
    const mask = step ^ (step >> 1);
    for (const [index, [a, b]] of pairs.entries()) {
      const active = Boolean(mask & (1 << index));
      if (net[a].links.has(b) !== active) await net.link([a, b], active);
    }

    // Floyd-Warshall uses the actual links, independently of the router's BFS.
    const dist = {};
    for (const a of ids) {
      dist[a] = {};
      for (const b of ids) dist[a][b] = a === b ? 0 : net[a].links.has(b) ? 1 : Infinity;
    }
    for (const k of ids) {
      for (const a of ids) {
        for (const b of ids) dist[a][b] = Math.min(dist[a][b], dist[a][k] + dist[k][b]);
      }
    }

    const sends = [];
    for (const a of ids) {
      for (const b of ids) {
        if (a === b) continue;
        const hops = dist[a][b];
        const view = net[a].peers?.find(p => p.id === b);
        assert.equal(view?.hops ?? Infinity, hops, `graph ${mask}: ${a} to ${b}`);
        const text = `${a} to ${b}`;
        const sending = net[a].sendMessage(b, text);
        if (hops === Infinity) {
          totals.unreachable++;
          sends.push(assert.rejects(sending, /No route/));
          continue;
        }
        const mode = hops === 1 ? "direct" : "relay";
        totals[mode]++;
        assert.equal(view.route, mode);
        sends.push(sending.then(sent => {
          assert.equal(sent.route, mode);
          const received = net[b].messages.filter(p => p.id === sent.id);
          assert.equal(received.length, 1);
          assert.equal(received[0].text, text);
          assert.equal(received[0].path.length, hops);
          assert.equal(received[0].route, mode);
          assert.equal(net.chats().filter(p => p.packet.id === sent.id).length, hops);
        }));
      }
    }
    await Promise.all(sends);
    for (const id of ids) {
      assert.equal(net[id].errors.length, 0);
      assert.ok(net[id].messages.every(msg => msg.receiverId === id));
      net[id].messages.length = 0;
      net[id].activity.length = 0;
    }
    net.wire.length = 0;
  }
  assert.deepEqual(totals, { direct: 10240, relay: 7240, unreachable: 3000 });
});
