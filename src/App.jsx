import { useState } from "react";
import {
  Network,
  ArrowUpRight,
  Radio,
  Globe2,
  Plus,
  Copy,
  Check,
  LogOut,
} from "lucide-react";

import UserProfile from "./components/UserProfile";
import PeerList from "./components/PeerList";
import ChatWindow from "./components/ChatWindow";
import MessageInput from "./components/MessageInput";
import NetworkActivity from "./components/NetworkActivity";

import "./App.css";

function App() {
  const [username, setUsername] = useState("");
  const [joined, setJoined] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  // Network integration will supply the real peer ID.
  const peerId = "";

  // These values will be supplied by Network and Routing.
  const [peers] = useState([]);
  const [messages] = useState([]);
  const [activities] = useState([]);
  const [selectedPeer, setSelectedPeer] = useState(null);

  const isConnected = false;

  function handleJoin(event) {
    event.preventDefault();

    const name = username.trim();

    if (name.length < 2 || name.length > 24) {
      setError("Please enter a name between 2 and 24 characters.");
      return;
    }

    setUsername(name);
    setError("");
    setJoined(true);
  }

  async function copyPeerId() {
    if (!peerId) return;

    try {
      await navigator.clipboard.writeText(peerId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Unable to copy Peer ID.");
    }
  }

  async function handleSend() {
    // Direct Messaging integration will be implemented next.
    throw new Error("Network is not connected.");
  }

  function handleLogout() {
    setJoined(false);
    setSelectedPeer(null);
    setError("");
  }

  if (!joined) {
    return (
      <main className="welcome-page">
        <header className="welcome-header">
          <div className="brand">
            <Network size={25} strokeWidth={1.4} />
            <span>NEXUS.</span>
          </div>

          <span className="edition">
            THE CONNECTION EDITION — 2026
          </span>
        </header>

        <div className="welcome-layout">
          <section className="welcome-hero">
            <div className="eyebrow">
              <span className="small-line" />
              A NEW WAY TO CONNECT
            </div>

            <h1>
              Connection,
              <br />
              <em>reimagined.</em>
            </h1>

            <p>
              A refined space for decentralized communication.
              Connect directly, communicate effortlessly.
            </p>

            <div className="network-art">
              <div className="orbit orbit-one" />
              <div className="orbit orbit-two" />
              <div className="orbit orbit-three" />

              <div className="orbit-center">
                <Network size={38} strokeWidth={1} />
              </div>

              <span className="orbit-dot dot-one" />
              <span className="orbit-dot dot-two" />
              <span className="orbit-dot dot-three" />
            </div>
          </section>

          <section className="welcome-card">
            <div className="card-icon">
              <Network size={27} strokeWidth={1.4} />
            </div>

            <span className="eyebrow">YOUR PERSONAL WORKSPACE</span>

            <h2>Welcome to Nexus.</h2>

            <p>
              Every meaningful connection begins somewhere.
            </p>

            <form onSubmit={handleJoin} className="join-form">
              <label htmlFor="username">Your name</label>

              <input
                id="username"
                value={username}
                placeholder="Enter your username"
                autoComplete="nickname"
                onChange={(event) => {
                  setUsername(event.target.value);
                  setError("");
                }}
              />

              {error && (
                <p className="error-message" role="alert">
                  {error}
                </p>
              )}

              <button type="submit" className="primary-button">
                Enter workspace
                <ArrowUpRight size={19} strokeWidth={1.6} />
              </button>
            </form>

            <div className="welcome-note">
              <Globe2 size={16} strokeWidth={1.5} />
              Peer-to-peer communication
            </div>
          </section>
        </div>

        <footer className="welcome-footer">
          <span>DESIGNED FOR CONNECTION.</span>
          <span>SENG315 / SENG451 — GROUP 08</span>
        </footer>
      </main>
    );
  }

  return (
    <main className="workspace">
      <header className="workspace-header">
        <div>
          <div className="brand">
            <Network size={24} strokeWidth={1.4} />
            <span>NEXUS.</span>
          </div>
          <p className="brand-caption">Connected by design.</p>
        </div>

        <div className="header-actions">
          <div className="network-status">
            <span className={`status-dot ${isConnected ? "connected" : ""}`} />
            {isConnected ? "Network online" : "Network offline"}
          </div>

          <button
            className="icon-button"
            onClick={handleLogout}
            title="Leave workspace"
            aria-label="Leave workspace"
          >
            <LogOut size={19} strokeWidth={1.5} />
          </button>
        </div>
      </header>

      <section className="workspace-intro">
        <div>
          <span className="eyebrow">YOUR WORKSPACE / 01</span>
          <h1>Good to see you, {username}.</h1>
          <p>Meaningful connections. Without the complexity.</p>
        </div>

        <div className="workspace-label">
          <Globe2 size={18} strokeWidth={1.4} />
          Distributed network
        </div>
      </section>

      <div className="dashboard">
        <aside className="sidebar">
          <UserProfile
            username={username}
            peerId={peerId}
            isConnected={isConnected}
          />

          <button
            className="secondary-button"
            onClick={copyPeerId}
            disabled={!peerId}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? "Copied" : "Copy Peer ID"}
          </button>

          <div className="section-divider" />

          <PeerList
            peers={peers}
            selectedPeer={selectedPeer}
            onSelectPeer={setSelectedPeer}
          />

          <button
            className="secondary-button connect-button"
            disabled
          >
            <Plus size={17} />
            Connect to peer
          </button>
        </aside>

        <section className="conversation-panel">
          <div className="panel-label">
            <span>01 / CONVERSATIONS</span>
            <Radio size={17} strokeWidth={1.4} />
          </div>

          <ChatWindow
            messages={messages}
            selectedPeer={selectedPeer}
            currentPeerId={peerId}
          />

          <MessageInput
            selectedPeer={selectedPeer}
            onSend={handleSend}
          />
        </section>

        <aside className="network-panel">
          <div className="panel-label">
            <span>02 / NETWORK</span>
            <Network size={17} strokeWidth={1.4} />
          </div>

          <div className="network-summary">
            <span className="eyebrow">ACTIVE CONNECTIONS</span>
            <strong>{String(peers.length).padStart(2, "0")}</strong>
            <p>Connected peers</p>
          </div>

          <div className="section-divider" />

          <div className="route-legend">
            <h3>Message routes</h3>

            <div>
              <span className="legend-dot direct-dot" />
              Direct
            </div>

            <div>
              <span className="legend-dot relay-dot" />
              Relay
            </div>
          </div>

          <div className="section-divider" />

          <NetworkActivity activities={activities} />
        </aside>
      </div>

      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}

      <footer className="workspace-footer">
        <span>NEXUS. © 2026</span>
        <span>PEER-TO-PEER ARCHITECTURE</span>
        <span>GROUP 08</span>
      </footer>
    </main>
  );
}

export default App;