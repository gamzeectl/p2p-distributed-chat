import {
  createChatPacket,
  receiveChatMessage,
  sendDirectMessage,
  validateIncomingPacket,
} from "../messaging/directMessaging.js";
import { MAX_HOPS, MAX_MESSAGE_LENGTH } from "../utils/validation.js";
import { createTopology } from "./topology.js";

const SEEN_LIMIT = 4096;
const SEEN_MS = 120_000;
const REFRESH_MS = 20_000;

function keyOf(packet) {
  return JSON.stringify([packet.senderId, packet.id]);
}

export function createMessageRouter({
  localId, username, sendToPeer, onPeersChanged, onMessage,
  onActivity, onError, timeoutMs = 10_000,
}) {
  const seen = new Map();
  const pending = new Map();
  const syncTimers = new Map();
  let disposed = false;

  function report(error) {
    if (disposed) return;
    onActivity(error.message, "error");
    onError(error.message);
  }

  async function sendControl(id, packet) {
    try {
      await sendToPeer(id, packet);
    } catch (error) {
      report(error);
    }
  }

  const topology = createTopology({
    localId, username, onPeersChanged, sendUpdate: sendControl,
  });
  const timer = setInterval(topology.refresh, REFRESH_MS);

  function remember(packet) {
    const key = keyOf(packet);
    const now = Date.now();
    for (const [old, expires] of seen) {
      if (expires > now) break;
      seen.delete(old);
    }
    if (seen.has(key) || pending.has(key)) return false;
    if (seen.size >= SEEN_LIMIT) seen.delete(seen.keys().next().value);
    seen.set(key, now + SEEN_MS);
    return true;
  }

  // Each hop waits for its downstream neighbor. Only the destination
  // starts a positive receipt, which travels back through the same relays.
  function transmit(next, packet) {
    const { receiverId } = packet;
    const key = keyOf(packet);
    return new Promise((resolve, reject) => {
      function finish(error) {
        if (pending.get(key)?.finish !== finish) return;
        pending.delete(key);
        clearTimeout(timeout);
        if (error) reject(error);
        else resolve(next);
      }
      const timeout = setTimeout(() => {
        finish(new Error("Delivery unconfirmed. The route timed out."));
      }, timeoutMs);
      pending.set(key, { next, receiverId, finish });
      const fail = error => finish(error || new Error("Message could not be sent."));
      try {
        Promise.resolve(sendToPeer(next, packet)).catch(fail);
      } catch (error) {
        fail(error);
      }
    });
  }

  function forward(packet) {
    const { receiverId, path } = packet;
    const next = topology.isDirect(receiverId)
      ? receiverId
      : topology.nextHop(receiverId, path.slice(0, -1));
    if (!next) throw new Error("No route to the selected peer.");
    return transmit(next, packet);
  }

  function receiveReceipt(packet, from) {
    const entry = pending.get(keyOf(packet));
    if (!entry || entry.next !== from || entry.receiverId !== packet.receiverId) return;

    if (packet.status === "delivered") entry.finish();
    if (packet.status === "failed") {
      entry.finish(new Error("Delivery unconfirmed. A relay could not complete the route."));
    }
  }

  function reply(from, { id, senderId, receiverId }, status) {
    return sendControl(from, { type: "receipt", id, senderId, receiverId, status });
  }

  async function sendMessage(receiverId, text) {
    if (disposed) throw new Error("Routing session closed.");
    if (topology.isDirect(receiverId)) {
      return sendDirectMessage(localId, receiverId, text, transmit);
    }
    const packet = createChatPacket(localId, receiverId, text);
    await forward(packet);
    return { ...packet, route: "relay" };
  }

  async function receiveChat(packet, from) {
    validateIncomingPacket(packet, from);
    if (packet.id.length > 128 || !packet.id.trim() || packet.path.includes(localId)) {
      throw new Error("Invalid message ID or routing loop.");
    }
    if (packet.text.length > MAX_MESSAGE_LENGTH ||
        !Number.isSafeInteger(packet.timestamp) || packet.timestamp < 0 ||
        Number.isNaN(new Date(packet.timestamp).getTime())) {
      throw new Error("Invalid chat content or timestamp.");
    }
    if (!remember(packet)) return;

    try {
      if (packet.receiverId === localId) {
        onMessage(receiveChatMessage(packet, localId, from));
      } else {
        if (packet.path.length >= MAX_HOPS) throw new Error("Hop limit reached.");
        const next = await forward({ ...packet, path: [...packet.path, localId] });
        if (disposed) return;
        onActivity(
          `Relayed message: ${topology.name(from)} → ${username} → ${topology.name(next)}.`,
          "sent"
        );
      }
      await reply(from, packet, "delivered");
    } catch (error) {
      if (!disposed) await reply(from, packet, "failed");
      throw error;
    }
  }

  async function onPacket(packet, from) {
    if (disposed || !topology.isDirect(from)) return;
    try {
      switch (packet?.type) {
        case "topology":
          topology.receive(packet, from);
          break;
        case "receipt":
          receiveReceipt(packet, from);
          break;
        case "chat":
          await receiveChat(packet, from);
          break;
        default:
          throw new Error("Unknown network packet.");
      }
    } catch (error) {
      report(error);
    }
  }

  function setPeers(peers) {
    if (disposed) return;
    // A new DataChannel can open on one side before the remote router
    // is listening. Repeat only its topology snapshot, never chat data.
    const added = peers.filter(({ id }) => !topology.isDirect(id));
    topology.setPeers(peers);
    for (const [id, handle] of syncTimers) {
      if (!topology.isDirect(id)) {
        clearTimeout(handle);
        syncTimers.delete(id);
      }
    }
    for (const { id } of added) {
      syncTimers.set(id, setTimeout(() => {
        syncTimers.delete(id);
        topology.sync(id);
      }, 500));
    }
    for (const { next, finish } of pending.values()) {
      if (!topology.isDirect(next)) {
        finish(new Error("Delivery unconfirmed. Connection lost."));
      }
    }
  }

  function destroy() {
    disposed = true;
    clearInterval(timer);
    for (const handle of syncTimers.values()) clearTimeout(handle);
    syncTimers.clear();
    for (const { finish } of pending.values()) {
      finish(new Error("Routing session closed."));
    }
    seen.clear();
  }

  return { setPeers, sendMessage, onPacket, destroy };
}
