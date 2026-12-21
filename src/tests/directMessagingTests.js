import { test } from "node:test";
import assert from "node:assert/strict";

import {
  createChatPacket,
  sendDirectMessage,
  receiveChatMessage,
} from "../messaging/directMessaging.js";

test("Direct message is passed to the intended peer", async () => {
  const result = await sendDirectMessage(
    "gamze-1",
    "azat-2",
    "Hello!",
    (peerId, packet) => {
      assert.equal(peerId, "azat-2");
      assert.equal(packet.text, "Hello!");
      assert.deepEqual(packet.path, ["gamze-1"]);
    }
  );

  assert.equal(result.route, "direct");
});

test("Invalid messages are rejected", () => {
  assert.throws(() => createChatPacket("a", "b", "   "));
  assert.throws(() => createChatPacket("a", "a", "Hi"));
  assert.throws(() => createChatPacket("a", "b", "x".repeat(501)));
});

test("Relay message is classified correctly", () => {
  const packet = createChatPacket("a", "c", "Hello!");

  packet.path.push("b");

  const message = receiveChatMessage(packet, "c", "b");

  assert.equal(message.route, "relay");
});

test("Incorrect previous hop and receiver are rejected", () => {
  const packet = createChatPacket("a", "b", "Hello!");

  assert.throws(() => receiveChatMessage(packet, "b", "c"));
  assert.throws(() => receiveChatMessage(packet, "c", "a"));
});

test("Failed send is not returned as successful", async () => {
  await assert.rejects(
    sendDirectMessage("a", "b", "Hello!", () => {
      throw new Error("No connection");
    }),
    /No connection/
  );
});
test("Message with exactly 500 characters is accepted", () => {
  const text = "a".repeat(500);

  const packet = createChatPacket("peer-a", "peer-b", text);

  assert.equal(packet.text.length, 500);
});

test("Message with 501 characters is rejected", () => {
  assert.throws(
    () => createChatPacket("peer-a", "peer-b", "a".repeat(501)),
    /Message cannot exceed 500 characters/
  );
});

test("Invalid Peer ID is rejected", () => {
  assert.throws(
    () => createChatPacket("", "peer-b", "Hello"),
    /Invalid Peer ID/
  );
});

test("Leading and trailing whitespace is removed", () => {
  const packet = createChatPacket(
    "peer-a",
    "peer-b",
    "   Hello Nexus!   "
  );

  assert.equal(packet.text, "Hello Nexus!");
});

test("Repeated peers in a message path are rejected", () => {
  const packet = createChatPacket("a", "c", "Hello!");

  packet.path = ["a", "b", "a"];

  assert.throws(
    () => receiveChatMessage(packet, "c", "a"),
    /Invalid incoming message packet/
  );
});

test("Messages exceeding the maximum hop limit are rejected", () => {
  const packet = createChatPacket("a", "z", "Hello!");

  packet.path = [
    "a", "p1", "p2", "p3", "p4",
    "p5", "p6", "p7", "p8",
  ];

  assert.throws(
    () => receiveChatMessage(packet, "z", "p8"),
    /Invalid incoming message packet/
  );
});