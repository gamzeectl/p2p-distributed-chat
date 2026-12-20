# NEXUS • Group 8 • Routing

## Run the integrated application

Use Node.js 24 and npm. Run `npm ci`, then `npm run dev`. Open the local URL in three tabs. All participants need the same routing-enabled build. An older direct-only tab cannot return delivery receipts.

1. Enter as Gamze, Azat and Ege. Copy Azat's Peer ID and connect Gamze to Azat. Connect Azat to Ege. Leave Gamze and Ege without a direct connection.
2. In Gamze's **Reachable Peers** list, Ege should show **Relay · 2 hops**. The direct connection count should be **01**.
3. Send a message from Gamze to Ege. Select Gamze in Ege's list to read it and reply. Check **Network Activity** on Azat's tab. Only the relay event belongs there. Conversation text belongs to the endpoints.
4. Leave Azat's workspace. The route disappears. Sign back in, copy the new ID and rebuild the two links. Then connect Gamze directly to Ege. The same conversation now uses **Direct**.
5. Try sending blank text. The form rejects it before transmission.

## Code map

| File | Responsibility |
| --- | --- |
| `src/routing/routedPeerManager.js` | Adapts the existing PeerJS callbacks to one router per workspace. |
| `src/routing/topology.js` | Shares neighbor lists, rejects old updates, computes shortest paths and publishes reachable peers. |
| `src/routing/messageRouter.js` | Selects direct or relay, validates paths, suppresses duplicates and tracks receipts. |
| `src/App.jsx` and `src/components/PeerList.jsx` | Show direct counts and route labels. Only endpoint messages go into conversation history. |

### Interface with the network and frontend

The network calls `onReady(id)`, `onPeersChanged([{ id, username }])` for open connections and `onPacket(packet, fromPeerId, localPeerId)`. The adapter binds the local ID at startup and uses the connection's actual remote ID as the previous hop. Keep `sendToPeer(nextHop, packet)` limited to one open connection. PeerJS owns signaling and the existing `hello` exchange.

The frontend calls `connect(peerId)`, `await sendMessage(receiverId, text)` and `destroy()`. The peer list includes `id`, `username`, `route` and `hops`. A destination receives `onMessage(message)`. The sender adds a bubble only after a positive receipt. An error appears in the form or activity log. The application stores state in memory.

| Packet type | Fields beside type | Handling |
| --- | --- | --- |
| `topology` | `origin, username, seq, neighbors` | Each peer publishes its own active links. Newer records propagate to other neighbors. |
| `chat` | `id, senderId, receiverId, text, timestamp, path` | Reuses the direct chat format. Each relay appends itself. The receiver is outside the path. |
| `receipt` | `id, senderId, receiverId, status` | Carries the original IDs and either `delivered` or `failed`. Only the expected downstream neighbor can resolve a pending send. |

For Gamze → Azat → Ege the first packet path is [Gamze], then [Gamze, Azat]. These names stand for Peer IDs. Ege returns a receipt via Azat. A relay never broadcasts chat text. The route label is derived locally.

## Limits and failure behavior

- Local open connections take priority. BFS uses mutually announced remote links, excludes the visited path and stays within eight links. Later sends use updated paths after a link change. There is no automatic retry of an uncertain delivery.
- A new neighbor receives a second topology snapshot after 500 ms in case the initial announcement arrived before the router was ready. Only reachable records are shared. A topology username can replace a missing hello. Chat packets are never resent by this timer.
- Each origin has an increasing sequence number for its Peer ID. Refresh runs every 20 seconds and drops records at least 90 seconds old on its next pass. The small prototype allows up to 256 remote records.
- The duplicate cache uses sender ID plus message ID for two minutes, up to 4,096 recent entries per session. A ten-second timeout means delivery is unconfirmed. An acknowledgement can itself be lost.
- PeerServer helps establish connections. Chat and routing traffic use WebRTC DataChannels. There is no central message database. Relays process plaintext and routing updates rely on cooperative peers. This prototype does not provide end-to-end encryption or authenticated usernames.

## Verification

Run in the project root.

```sh
npm test
npm run lint
npm run build
```

The automated network simulation exercises all 1,024 undirected graphs on five peers. It compares 20,480 ordered source and destination cases against Floyd-Warshall distances, including disconnected components.

The optional browser suite requires installed Google Chrome or a Chromium executable supplied via `CHROME_PATH`. Its dependencies stay under `tests/e2e`.

```sh
npm --prefix tests/e2e ci
npm --prefix tests/e2e test
```

The suite starts local Vite, PeerServer and a loopback STUN responder. Only the test server supplies local PeerJS settings. The suite uses real WebRTC connections across three browser contexts and closes them on exit. It does not verify public hosting or cross-network NAT traversal.
