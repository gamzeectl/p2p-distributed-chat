import * as peerjs from "peerjs";
const Peer = peerjs.Peer ?? peerjs.default.Peer;
import { isValidPeerId } from "../utils/validation.js";

export function createPeerManager({
  username,
  onReady,
  onStatus,
  onPeersChanged,
  onPacket,
  onActivity,
  onError,
}, peer = new Peer()) {

  const inbound = new WeakSet();
  const connections = new Set();
  const opened = new Set();
  const usernames = new Map();
  const timers = new Map();

  let localId;
  let retryTimer;
  let attempts = 0;
  let disposed = false;

  function publishPeers() {
    if (disposed) return;

    const uniquePeers = new Map();

    for (const connection of opened) {
      if (connection.open) {
        uniquePeers.set(connection.peer, {
          id: connection.peer,
          username:
            usernames.get(connection.peer) || connection.peer,
        });
      }
    }

    onPeersChanged([...uniquePeers.values()]);
  }

  function reportError(error) {
    if (disposed) return;

    const message = error.message || "Network error.";

    onError(message);
    onActivity(message, "error");
  }

  function clearConnectionTimer(connection) {
    clearTimeout(timers.get(connection));
    timers.delete(connection);
  }

  function removeConnection(connection) {
    clearConnectionTimer(connection);

    const wasOpen = opened.delete(connection);
    connections.delete(connection);

    if (disposed) return;

    const stillConnected = [...opened].some(
      (item) => item.peer === connection.peer && item.open
    );

    if (wasOpen && !stillConnected) {
      usernames.delete(connection.peer);

      onActivity(
        `Peer disconnected: ${connection.peer}`,
        "disconnect"
      );
    }

    publishPeers();
  }

  function drop(connection) {
    if (!connections.has(connection)) return;
    removeConnection(connection);
    connection.close();
  }

  function registerConnection(connection, incoming = false) {
    if (!connection) throw new Error("Could not start connection.");
    if (disposed || !isValidPeerId(connection.peer) || connection.peer === localId) {
      connection.close();
      return;
    }

    // In a simultaneous dial, both sides keep the smaller ID's outgoing link.
    const existing = [...connections].find(item => item.peer === connection.peer);
    if (existing) {
      if (!incoming || existing.open || localId < connection.peer || inbound.has(existing)) {
        connection.close();
        return;
      }
      drop(existing);
    }
    if (incoming) inbound.add(connection);
    connections.add(connection);

    const timer = setTimeout(() => {
      if (!connection.open && connections.has(connection)) {
        drop(connection);

        reportError(new Error("Connection timed out: " + connection.peer + "."));
      }
    }, 15000);

    timers.set(connection, timer);

    connection.on("open", async () => {
      if (disposed || !connections.has(connection)) return;

      clearConnectionTimer(connection);

      opened.add(connection);
      publishPeers();

      onActivity(
        `Connected to peer: ${connection.peer}`,
        "connection"
      );

      try {
        await connection.send({
          type: "hello",
          username,
        });
      } catch (error) {
        reportError(error);
      }
    });

    connection.on("data", (packet) => {
      if (disposed || !opened.has(connection) || !connection.open) return;

      if (packet?.type === "hello") {
        if (typeof packet.username === "string") {
          const name = packet.username.trim();

          if (name.length >= 2 && name.length <= 24) {
            usernames.set(connection.peer, name);
            publishPeers();
          }
        }

        return;
      }

      Promise.resolve().then(() => {
        if (!disposed && opened.has(connection)) {
          return onPacket(packet, connection.peer, localId);
        }
      }).catch(reportError);
    });

    connection.on("close", () => {
      removeConnection(connection);
    });

    connection.on("error", (error) => {
      if (!connections.has(connection)) return;
      drop(connection);
      reportError(error);
    });
  }

  peer.on("open", (id) => {
    if (disposed) return;

    clearTimeout(retryTimer);
    retryTimer = undefined;
    attempts = 0;
    localId = id;
    onReady(id);
    onStatus(true);

    onActivity(
      "Connected to the signaling server.",
      "connection"
    );
  });

  peer.on("connection", connection => registerConnection(connection, true));

  // Existing WebRTC channels can survive a signaling outage.
  function scheduleReconnect() {
    if (disposed || peer.destroyed || !localId || retryTimer || !peer.disconnected) return;
    if (attempts >= 4) {
      reportError(new Error("Signaling unavailable. Leave and rejoin the workspace."));
      return;
    }
    retryTimer = setTimeout(() => {
      retryTimer = undefined;
      if (disposed || peer.destroyed || !peer.disconnected) return;
      try {
        peer.reconnect();
      } catch (error) {
        reportError(error);
        scheduleReconnect();
      }
    }, 1000 * 2 ** attempts++);
  }

  peer.on("disconnected", () => {
    if (disposed) return;

    onStatus(false);
    scheduleReconnect();

    onActivity(
      "Disconnected from the signaling server.",
      "disconnect"
    );
  });

  peer.on("close", () => {
    if (disposed) return;

    onStatus(false);
    destroy();
    onPeersChanged([]);
  });

  peer.on("error", error => {
    // PeerJS 1.5 reports the unavailable ID in the message only.
    if (error.type === "peer-unavailable") {
      for (const link of connections) {
        if (!link.open && !inbound.has(link) &&
            error.message === `Could not connect to peer ${link.peer}`) {
          drop(link);
        }
      }
    }
    reportError(error);
  });

  function connect(targetId) {
    if (!isValidPeerId(targetId)) {
      throw new Error("Invalid Peer ID.");
    }

    if (targetId === peer.id) {
      throw new Error("You cannot connect to yourself.");
    }

    if (disposed || !peer.open || peer.destroyed || peer.disconnected) {
      throw new Error("Network is not ready.");
    }

    const existing = [...connections].some(
      (connection) => connection.peer === targetId
    );

    if (existing) {
      throw new Error(
        "This peer is already connected or connecting."
      );
    }

    onActivity(
      `Connecting to peer: ${targetId}`,
      "connection"
    );

    const connection = peer.connect(targetId, {
      reliable: true,
      serialization: "json",
    });

    registerConnection(connection);
  }

  async function sendToPeer(targetId, packet) {
    const connection = [...opened].find(
      (item) => item.peer === targetId && item.open
    );

    if (!connection || disposed) {
      throw new Error("Peer is not connected.");
    }

    await connection.send(packet);
  }

  function destroy() {
    if (disposed) return;
    disposed = true;
    clearTimeout(retryTimer);
    for (const link of [...connections]) drop(link);

    for (const timer of timers.values()) {
      clearTimeout(timer);
    }

    timers.clear();
    connections.clear();
    opened.clear();
    usernames.clear();

    if (!peer.destroyed) peer.destroy();
  }

  return {
    connect,
    sendToPeer,
    destroy,
  };
}
