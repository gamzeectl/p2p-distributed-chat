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