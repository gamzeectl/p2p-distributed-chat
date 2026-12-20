import { createPeerManager } from "../network/peerManager.js";
import { createMessageRouter } from "./messageRouter.js";

// One router per workspace. The transport owns only direct connections.
export function createRoutedPeerManager(options) {
  let router;
  let currentId;
  let neighbors = [];
  const network = createPeerManager({
    ...options,
    onReady(id) {
      if (id === currentId && router) {
        options.onReady(id);
        return;
      }
      router?.destroy();
      currentId = id;
      router = createMessageRouter({
        ...options,
        localId: id,
        sendToPeer: network.sendToPeer,
      });
      router.setPeers(neighbors);
      options.onReady(id);
    },
    onPeersChanged(peers) {
      neighbors = peers;
      router?.setPeers(peers);
    },
    onPacket(packet, from) {
      return router?.onPacket(packet, from);
    },
  });

  return {
    connect: network.connect,
    sendMessage(receiverId, text) {
      if (!router) throw new Error("Network is not ready.");
      return router.sendMessage(receiverId, text);
    },
    destroy() {
      router?.destroy();
      network.destroy();
    },
  };
}
