# Network and deployment — Group 8

Based on feature/message-routing at fdc9e04. The existing PeerJS manager assigns an ID via signaling, exchanges names through hello packets and publishes direct neighbors. Share one ID manually to bootstrap. The router discovers reachable indirect peers through topology updates. There is no global user directory. PeerJS signaling establishes connections. Chat data travels over WebRTC channels, with application relays handled by the existing router. Names are self-reported.

## Network changes

The manager keeps the same connect, sendToPeer and destroy API. For simultaneous pending dials it keeps the smaller ID's outgoing connection. Failed targets can retry immediately when PeerJS identifies the missing peer, with a 15-second timeout as fallback. Signaling disconnects preserve open links and trigger up to four reconnect attempts at 1, 2, 4 and 8 second delays. Rejoin manually after exhaustion. Leaving cancels timers and closes channels.

## Verification

Use Node 24. Run npm ci, npm test, npm run lint and npm run build. All 38 tests passed, including four new transport tests for identity, channel lifecycle, timeouts, collisions and signaling recovery. Lint and production build passed.

For browser tests run npm ci --prefix tests/e2e then npm test --prefix tests/e2e with Chrome installed or CHROME_PATH set to Chromium. Three independent Chromium sessions used local signaling and STUN. All six checks passed including direct delivery, two-way relay without exposing messages in the relay conversation, invalid input, relay departure and rejoin, preference for a direct shortcut and remaining links after departure. Public signaling and cross-network NAT traversal were not tested.

## Deployment

Import the integrated Git branch in Netlify. netlify.toml sets Node 24, the test/build command and dist output. Alternatively extract the deployment ZIP and drop the folder containing index.html into Netlify Drop. Record the assigned HTTPS URL in the report and keep it live for at least one week after the presentation. Verify on separate devices by connecting A to B and B to C, sending A to C, then removing B. Record actual public results separately.
