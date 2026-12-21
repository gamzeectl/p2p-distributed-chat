
# NEXUS.

### Connected by design.

A distributed peer-to-peer messaging application
developed for SENG315 & SENG451 — Homework III.

**Group 08 | Fall 2026**

## Project Overview

NEXUS demonstrates the Peer-to-Peer architectural
pattern through a distributed chat system.

Users establish connections and exchange messages
using PeerJS and WebRTC without a central chat
message database.

The project is designed to support users acting
as both clients and message relays.

## Technologies

- React
- JavaScript
- Vite
- CSS
- Lucide React
- PeerJS
- WebRTC
- Node.js Test Runner

## Implemented Features

- Responsive Quiet Luxury user interface
- Username validation
- Automatic Peer ID generation
- Peer ID clipboard functionality
- Peer-to-peer connections
- Real-time direct messaging
- Connected peer management
- Network activity monitoring
- Input validation and error handling

## Planned Features

- Multi-hop routing
- Relay messaging
- Reachable peer discovery
- End-to-end integration testing
- Public deployment

## Installation

Clone the repository:

    git clone https://github.com/gamzeectl/p2p-distributed-chat.git

Navigate to the project directory:

    cd p2p-distributed-chat

Install dependencies:

    npm ci

Start the development server:

    npm run dev

Open the local URL displayed in the terminal.

## Testing

Run the Direct Messaging unit tests:

    node --test src/tests/directMessagingTests.js

Run ESLint:

    npm run lint

Create a production build:

    npm run build

Direct messaging has been manually tested
between two browser tabs.

## Project Structure

    src/
    ├── components/
    ├── messaging/
    │   └── directMessaging.js
    ├── network/
    │   └── peerManager.js
    ├── routing/
    ├── utils/
    │   └── validation.js
    ├── tests/
    │   └── directMessagingTests.js
    ├── App.jsx
    ├── App.css
    ├── index.css
    └── main.jsx

## Development Workflow

The main branch contains the integrated application.

Each group member develops features in an
individual feature branch.

Completed features are integrated into main
through pull requests.

## Contributors

Group 08 — SENG315 & SENG451

## References

- https://react.dev/
- https://vite.dev/
- https://peerjs.com/
- https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API
