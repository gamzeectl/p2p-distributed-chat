// Minimal IPv4 STUN Binding response for machines with only a loopback interface.
// It returns the browser's own UDP endpoint and never relays DataChannel traffic.
import { createSocket } from "node:dgram";
import { Buffer } from "node:buffer";
import { once } from "node:events";

export async function startLoopbackStun() {
  const socket = createSocket("udp4");
  const cookie = 0x2112a442;
  socket.on("message", (request, client) => {
    if (request.length < 20 || request.readUInt16BE(0) !== 1 ||
        request.readUInt32BE(4) !== cookie || client.address !== "127.0.0.1") return;
    const response = Buffer.alloc(32);
    response.writeUInt16BE(0x0101, 0); // Binding success
    response.writeUInt16BE(12, 2);
    request.copy(response, 4, 4, 20); // Cookie and transaction ID
    response.writeUInt16BE(0x0020, 20); // XOR-MAPPED-ADDRESS
    response.writeUInt16BE(8, 22);
    response.writeUInt16BE(1, 24);
    response.writeUInt16BE(client.port ^ (cookie >>> 16), 26);
    response.writeUInt32BE(0x7f000001 ^ cookie, 28);
    socket.send(response, client.port, client.address);
  });
  socket.bind(0, "127.0.0.1");
  await once(socket, "listening");
  return socket;
}
