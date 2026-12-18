import {
  isValidPeerId,
  validateMessage,
  MAX_HOPS,
} from "../utils/validation.js";

export function createChatPacket(senderId, receiverId, text) {
  if (!isValidPeerId(senderId) || !isValidPeerId(receiverId)) {
    throw new Error("Invalid Peer ID.");
  }

  if (senderId === receiverId) {
    throw new Error("You cannot message yourself.");
  }

  return {
    type: "chat",
    id: crypto.randomUUID(),
    senderId,
    receiverId,
    text: validateMessage(text),
    timestamp: Date.now(),
    path: [senderId],
  };
}

export async function sendDirectMessage(
  senderId, receiverId, text, sendToPeer
) {
  const packet = createChatPacket(senderId, receiverId, text);

  await sendToPeer(receiverId, packet);

  return { ...packet, route: "direct" };
}

export function validateIncomingPacket(packet, fromPeerId) {
  if (
    !packet ||
    packet.type !== "chat" ||
    typeof packet.id !== "string" ||
    !packet.id ||
    !isValidPeerId(packet.senderId) ||
    !isValidPeerId(packet.receiverId) ||
    packet.senderId === packet.receiverId ||
    !Number.isFinite(packet.timestamp) ||
    !Array.isArray(packet.path) ||
    packet.path.length < 1 ||
    packet.path.length > MAX_HOPS ||
    !packet.path.every(isValidPeerId) ||
    new Set(packet.path).size !== packet.path.length ||
    packet.path[0] !== packet.senderId ||
    packet.path.at(-1) !== fromPeerId ||
    packet.path.includes(packet.receiverId)
  ) {
    throw new Error("Invalid incoming message packet.");
  }

  validateMessage(packet.text);
}

export function receiveChatMessage(
  packet, localPeerId, fromPeerId
) {
  validateIncomingPacket(packet, fromPeerId);

  if (packet.receiverId !== localPeerId) {
    throw new Error("Message is not addressed to this peer.");
  }

  return {
    ...packet,
    route: packet.path.length === 1 ? "direct" : "relay",
  };
}