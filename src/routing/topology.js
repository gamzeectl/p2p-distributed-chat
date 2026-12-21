import { isValidPeerId, MAX_HOPS } from "../utils/validation.js";

const MAX_RECORDS = 256;
const MAX_AGE = 90_000;

// The first time BFS reaches a peer it has found a shortest path.
export function shortestPaths(graph, start, blocked = [], limit = MAX_HOPS) {
  const visited = new Set([...blocked, start]);
  const paths = new Map();
  const queue = [[start]];

  for (let index = 0; index < queue.length; index++) {
    const path = queue[index];
    if (path.length - 1 >= limit) continue;

    for (const next of graph.get(path.at(-1)) || []) {
      if (visited.has(next)) continue;
      visited.add(next);
      const route = [...path, next];
      paths.set(next, route);
      queue.push(route);
    }
  }
  return paths;
}

function validateRecord({ origin, username, seq, neighbors }) {
  if (
    !isValidPeerId(origin) ||
    typeof username !== "string" ||
    username.trim().length < 2 || username.length > 24 ||
    !Number.isSafeInteger(seq) || seq < 1 ||
    !Array.isArray(neighbors) || neighbors.length > MAX_RECORDS ||
    !neighbors.every(isValidPeerId) || neighbors.includes(origin) ||
    new Set(neighbors).size !== neighbors.length
  ) {
    throw new Error("Invalid routing update.");
  }
}

export function createTopology({ localId, username, sendUpdate, onPeersChanged }) {
  const records = new Map();
  const withdrawn = new Map();
  let direct = new Map();
  let seq = 0;
  let lastView = "";
  let reachable = new Set();

  // Trust local DataConnections first. For distant links require both
  // endpoints to advertise the edge so one withdrawal removes it.
  function routes(blocked = []) {
    const graph = new Map([[localId, direct.keys()]]);
    for (const [id, { packet }] of records) {
      graph.set(id, packet.neighbors.filter((other) =>
        records.get(other)?.packet.neighbors.includes(id)
      ));
    }
    return shortestPaths(graph, localId, blocked, MAX_HOPS - blocked.length);
  }

  // The network uses the ID as a placeholder until its hello arrives.
  function name(id) {
    const label = direct.get(id);
    if (label && label !== id) return label;
    return records.get(id)?.packet.username || id;
  }

  function publish() {
    const paths = routes();
    // Drop previously reachable components as they leave. Unseen routes
    // can still be assembled from announcements arriving out of order.
    for (const id of reachable) {
      if (paths.has(id) || !records.has(id)) continue;
      // Retain a bounded sequence floor so an older delayed update
      // cannot bring a withdrawn link back.
      withdrawn.set(id, records.get(id).packet.seq);
      records.delete(id);
      if (withdrawn.size > MAX_RECORDS) withdrawn.delete(withdrawn.keys().next().value);
    }
    reachable = new Set(paths.keys());
    const peers = Array.from(paths, ([id, path]) => ({
      id,
      username: name(id),
      route: direct.has(id) ? "direct" : "relay",
      hops: path.length - 1,
    }));
    const view = JSON.stringify(peers);
    if (view !== lastView) {
      lastView = view;
      onPeersChanged(peers);
    }
  }

  function broadcast(packet, except) {
    for (const id of direct.keys()) {
      if (id !== except) sendUpdate(id, packet);
    }
  }

  function localRecord() {
    return {
      type: "topology", origin: localId, username,
      seq, neighbors: [...direct.keys()],
    };
  }

  // Never reintroduce a disconnected component or send a neighbor
  // routes that are known only through that same neighbor.
  function sync(id, includeLocal = true) {
    if (!direct.has(id)) return;
    if (includeLocal) sendUpdate(id, localRecord());
    for (const [origin, path] of routes()) {
      const record = records.get(origin);
      if (record && !path.includes(id)) sendUpdate(id, record.packet);
    }
  }

  function refresh() {
    const now = Date.now();
    for (const [id, record] of records) {
      if (now - record.receivedAt >= MAX_AGE) records.delete(id);
    }
    seq++;
    broadcast(localRecord());
    publish();
  }

  function setPeers(peers) {
    const previous = direct;
    direct = new Map(peers.map(({ id, username }) => [id, username]));
    const added = [...direct.keys()].filter((id) => !previous.has(id));
    if (!added.length && previous.size === direct.size) {
      publish(); // A hello packet may have changed a username.
      return;
    }

    if (!direct.size) {
      records.clear();
      withdrawn.clear();
    }
    refresh();
    for (const id of added) sync(id, false);
  }

  function receive(packet, from) {
    validateRecord(packet);
    const { origin, username, seq, neighbors } = packet;
    if (origin === localId || (records.get(origin)?.packet.seq ?? 0) >= seq) return;
    if (seq < (withdrawn.get(origin) ?? 0)) return;
    withdrawn.delete(origin);
    if (!records.has(origin) && records.size >= MAX_RECORDS) {
      throw new Error("Routing table is full.");
    }
    const update = { type: "topology", origin, username, seq, neighbors: [...neighbors] };
    records.set(origin, { packet: update, receivedAt: Date.now() });
    broadcast(update, from);
    publish();
  }

  return {
    setPeers, receive, refresh, sync, name,
    isDirect: (id) => direct.has(id),
    nextHop: (id, blocked) => routes(blocked).get(id)?.[1],
  };
}
