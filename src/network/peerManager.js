import { Peer } from "peerjs";
import { isValidPeerId } from "../utils/validation.js";

export function createPeerManager({
  username,
  onReady,
  onStatus,
  onPeersChanged,
  onPacket,
  onActivity,
  onError,
}) {
  const peer = new Peer();

  const connections = new Set();
  const opened = new Set();
  const usernames = new Map();
  const timers = new Map();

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

  function registerConnection(connection) {
    if (disposed) {
      connection.close();
      return;
    }

    connections.add(connection);

    const timer = setTimeout(() => {
      if (!connection.open && connections.has(connection)) {
        removeConnection(connection);
        connection.close();

        reportError(new Error("Connection timed out."));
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
      if (disposed || !connections.has(connection)) return;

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

      onPacket(packet, connection.peer, peer.id);
    });

    connection.on("close", () => {
      removeConnection(connection);
    });

    connection.on("error", (error) => {
      removeConnection(connection);
      connection.close();
      reportError(error);
    });
  }

  peer.on("open", (id) => {
    if (disposed) return;

    onReady(id);
    onStatus(true);

    onActivity(
      "Connected to the signaling server.",
      "connection"
    );
  });

  peer.on("connection", registerConnection);

  peer.on("disconnected", () => {
    if (disposed) return;

    onStatus(false);

    onActivity(
      "Disconnected from the signaling server.",
      "disconnect"
    );
  });

  peer.on("close", () => {
    if (disposed) return;

    onStatus(false);
    onPeersChanged([]);
  });

  peer.on("error", reportError);

  function connect(targetId) {
    if (!isValidPeerId(targetId)) {
      throw new Error("Invalid Peer ID.");
    }

    if (targetId === peer.id) {
      throw new Error("You cannot connect to yourself.");
    }

    if (!peer.open || peer.destroyed || peer.disconnected) {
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
    disposed = true;

    for (const timer of timers.values()) {
      clearTimeout(timer);
    }

    timers.clear();
    connections.clear();
    opened.clear();
    usernames.clear();

    peer.destroy();
  }

  return {
    connect,
    sendToPeer,
    destroy,
  };
}