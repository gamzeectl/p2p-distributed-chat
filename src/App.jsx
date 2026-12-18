
import { useState, useRef, useEffect } from "react";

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

import { createPeerManager } from "./network/peerManager.js";

import {
  sendDirectMessage,
  receiveChatMessage,
} from "./messaging/directMessaging.js";

import "./App.css";

function App() {

  // =========================
  // STATE MANAGEMENT
  // =========================

  const [username, setUsername] = useState("");
  const [joined, setJoined] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const [peerId, setPeerId] = useState("");
  const [peers, setPeers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [activities, setActivities] = useState([]);
  const [selectedPeerId, setSelectedPeerId] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [targetPeerId, setTargetPeerId] = useState("");

  const networkRef = useRef(null);
  const copyTimerRef = useRef(null);

  const selectedPeer =
    peers.find((peer) => peer.id === selectedPeerId) || null;

  useEffect(() => {
    return () => {
      networkRef.current?.destroy();
      clearTimeout(copyTimerRef.current);
    };
  }, []);

  // =========================
  // NETWORK ACTIVITY
  // =========================

  function addActivity(description, type = "info") {

    const activity = {
      id: crypto.randomUUID(),
      description,
      type,
      timestamp: Date.now(),
    };

    setActivities((previous) =>
      [activity, ...previous].slice(0, 100)
    );
  }

  // =========================
  // JOIN WORKSPACE
  // =========================

  function handleJoin(event) {

    event.preventDefault();

    const name = username.trim();

    if (name.length < 2 || name.length > 24) {
      setError(
        "Please enter a name between 2 and 24 characters."
      );
      return;
    }

    setUsername(name);
    setError("");

    const receivedIds = new Set();

    try {

      networkRef.current = createPeerManager({

        username: name,

        onReady: (id) => {
          setPeerId(id);
          addActivity("Your Peer ID has been assigned.");
        },

        onStatus: setIsConnected,

        onPeersChanged: (updatedPeers) => {

          setPeers(updatedPeers);

          setSelectedPeerId((currentId) =>
            updatedPeers.some(
              (peer) => peer.id === currentId
            )
              ? currentId
              : updatedPeers[0]?.id || null
          );
        },

        onPacket: (packet, fromPeerId, localPeerId) => {

          try {

            const message = receiveChatMessage(
              packet,
              localPeerId,
              fromPeerId
            );

            if (receivedIds.has(message.id)) {
              return;
            }

            receivedIds.add(message.id);

            setMessages((previous) => [
              ...previous,
              message,
            ]);

            addActivity(
              `${
                message.route === "direct"
                  ? "Direct"
                  : "Relay"
              } message received.`,
              "received"
            );

          } catch (error) {

            setError(error.message);
            addActivity(error.message, "error");

          }
        },

        onActivity: addActivity,

        onError: setError,

      });

      setJoined(true);

    } catch (error) {

      setError(error.message);

    }
  }

  // =========================
  // COPY PEER ID
  // =========================

  async function copyPeerId() {

    if (!peerId) return;

    try {

      await navigator.clipboard.writeText(peerId);

      setCopied(true);

      clearTimeout(copyTimerRef.current);

      copyTimerRef.current = setTimeout(() => {
        setCopied(false);
      }, 2000);

    } catch {

      setError("Unable to copy Peer ID.");

    }
  }

  // =========================
  // CONNECT TO PEER
  // =========================

  function handleConnect(event) {

    event.preventDefault();

    try {

      setError("");

      if (!networkRef.current) {
        throw new Error("Network is not ready.");
      }

      networkRef.current.connect(targetPeerId.trim());

      setTargetPeerId("");

    } catch (error) {

      setError(error.message);
      addActivity(error.message, "error");

    }
  }

  // =========================
  // DIRECT MESSAGING
  // =========================

  async function handleSend(text) {

    const network = networkRef.current;

    try {

      if (!selectedPeer || !network) {
        throw new Error("Please select a connected peer.");
      }

      const message = await sendDirectMessage(
        peerId,
        selectedPeer.id,
        text,
        network.sendToPeer
      );

      if (networkRef.current !== network) return;

      setMessages((previous) => [
        ...previous,
        message,
      ]);

      addActivity(
        `Direct message sent to ${selectedPeer.username}.`,
        "sent"
      );

    } catch (error) {

      if (networkRef.current === network) {
        addActivity(error.message, "error");
      }

      throw error;

    }
  }

  // =========================
  // LOGOUT
  // =========================

  function handleLogout() {

    networkRef.current?.destroy();
    networkRef.current = null;

    clearTimeout(copyTimerRef.current);

    setJoined(false);
    setPeerId("");
    setIsConnected(false);
    setPeers([]);
    setMessages([]);
    setActivities([]);
    setSelectedPeerId(null);
    setTargetPeerId("");
    setCopied(false);
    setError("");

  }

  // =========================
  // WELCOME PAGE
  // =========================

  if (!joined) {

    return (

      <main className="welcome-page">

        {/* WELCOME HEADER */}

        <header className="welcome-header">

          <div className="brand">

            <Network
              size={25}
              strokeWidth={1.4}
            />

            <span>NEXUS.</span>

          </div>

          <span className="edition">
            THE CONNECTION EDITION — 2026
          </span>

        </header>

        <div className="welcome-layout">

          {/* HERO SECTION */}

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

            {/* NETWORK ILLUSTRATION */}

            <div
              className="network-art"
              aria-hidden="true"
            >

              <div className="orbit orbit-one" />

              <div className="orbit orbit-two" />

              <div className="orbit orbit-three" />

              <div className="orbit-center">

                <Network
                  size={38}
                  strokeWidth={1}
                />

              </div>

              <span className="orbit-dot dot-one" />

              <span className="orbit-dot dot-two" />

              <span className="orbit-dot dot-three" />

            </div>

          </section>

          {/* WELCOME CARD */}

          <section className="welcome-card">

            <div className="card-icon">

              <Network
                size={27}
                strokeWidth={1.4}
              />

            </div>

            <span className="eyebrow">
              YOUR PERSONAL WORKSPACE
            </span>

            <h2>Welcome to Nexus.</h2>

            <p>
              Every meaningful connection begins somewhere.
            </p>

            <form
              onSubmit={handleJoin}
              className="join-form"
            >

              <label htmlFor="username">
                Your name
              </label>

              <input
                id="username"
                type="text"
                value={username}
                placeholder="Enter your username"
                autoComplete="nickname"
                onChange={(event) => {
                  setUsername(event.target.value);
                  setError("");
                }}
              />

              {error && (

                <p
                  className="error-message"
                  role="alert"
                >
                  {error}
                </p>

              )}

              <button
                type="submit"
                className="primary-button"
              >

                Enter workspace

                <ArrowUpRight
                  size={19}
                  strokeWidth={1.6}
                />

              </button>

            </form>

            <div className="welcome-note">

              <Globe2
                size={16}
                strokeWidth={1.5}
              />

              Peer-to-peer communication

            </div>

          </section>

        </div>

        {/* WELCOME FOOTER */}

        <footer className="welcome-footer">

          <span>
            DESIGNED FOR CONNECTION.
          </span>

          <span>
            SENG315 / SENG451 — GROUP 08
          </span>

        </footer>

      </main>

    );
  }

  // =========================
  // CHAT WORKSPACE
  // =========================

  return (

    <main className="workspace">

      {/* WORKSPACE HEADER */}

      <header className="workspace-header">

        <div>

          <div className="brand">

            <Network
              size={24}
              strokeWidth={1.4}
            />

            <span>NEXUS.</span>

          </div>

          <p className="brand-caption">
            Connected by design.
          </p>

        </div>

        <div className="header-actions">

          {/* NETWORK STATUS */}

          <div className="network-status">

            <span
              className={`status-dot ${
                isConnected ? "connected" : ""
              }`}
            />

            {isConnected
              ? "Network online"
              : "Network offline"}

          </div>

          {/* LOGOUT BUTTON */}

          <button
            className="icon-button"
            onClick={handleLogout}
            title="Leave workspace"
            aria-label="Leave workspace"
          >

            <LogOut
              size={19}
              strokeWidth={1.5}
            />

          </button>

        </div>

      </header>

      {/* WORKSPACE INTRODUCTION */}

      <section className="workspace-intro">

        <div>

          <span className="eyebrow">
            YOUR WORKSPACE
          </span>

          <h1>
            Good to see you, {username}.
          </h1>

          <p>
            Meaningful connections. Without the complexity.
          </p>

        </div>

        <div className="workspace-label">

          <Globe2
            size={18}
            strokeWidth={1.4}
          />

          Distributed network

        </div>

      </section>

      {/* GLOBAL ERROR NOTIFICATION */}

      {error && (

        <div
          className="error-message workspace-error"
          role="alert"
        >

          <span>{error}</span>

          <button
            type="button"
            className="dismiss-error"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            ×
          </button>

        </div>

      )}

      {/* =========================
          DASHBOARD
      ========================= */}

      <div className="dashboard">

        {/* SIDEBAR */}

        <aside className="sidebar">

          <UserProfile
            username={username}
            peerId={peerId}
            isConnected={isConnected}
          />

          {/* COPY PEER ID */}

          <button
            className="secondary-button"
            onClick={copyPeerId}
            disabled={!peerId}
          >

            {copied
              ? <Check size={16} />
              : <Copy size={16} />}

            {copied
              ? "Copied"
              : "Copy Peer ID"}

          </button>

          <div className="section-divider" />

          {/* CONNECTED PEERS */}

          <PeerList
            peers={peers}
            selectedPeer={selectedPeer}
            onSelectPeer={(peer) =>
              setSelectedPeerId(peer.id)
            }
          />

          <div className="section-divider" />

          {/* CONNECT TO PEER */}

          <form
            className="connect-form"
            onSubmit={handleConnect}
          >

            <label htmlFor="target-peer">
              Connect to a peer
            </label>

            <input
              id="target-peer"
              type="text"
              placeholder="Enter Peer ID"
              value={targetPeerId}
              autoComplete="off"
              onChange={(event) => {
                setTargetPeerId(event.target.value);
                setError("");
              }}
            />

            <button
              type="submit"
              className="secondary-button connect-button"
              disabled={!isConnected}
            >

              <Plus size={16} />

              Connect to peer

            </button>

          </form>

        </aside>

        {/* =========================
            CONVERSATION PANEL
        ========================= */}

        <section className="conversation-panel">

          <div className="panel-label">

            <span>CONVERSATIONS</span>

            <Radio
              size={17}
              strokeWidth={1.4}
            />

          </div>

          <ChatWindow
            messages={messages}
            selectedPeer={selectedPeer}
            currentPeerId={peerId}
          />

          <MessageInput
            key={selectedPeer?.id || "no-peer"}
            selectedPeer={selectedPeer}
            onSend={handleSend}
          />

        </section>

        {/* =========================
            NETWORK PANEL
        ========================= */}

        <aside className="network-panel">

          <div className="panel-label">

            <span>NETWORK</span>

            <Network
              size={17}
              strokeWidth={1.4}
            />

          </div>

          {/* ACTIVE CONNECTIONS */}

          <div className="network-summary">

            <span className="eyebrow">
              ACTIVE CONNECTIONS
            </span>

            <strong>

              {String(peers.length).padStart(2, "0")}

            </strong>

            <p>Connected peers</p>

          </div>

          <div className="section-divider" />

          {/* MESSAGE ROUTES */}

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

          {/* NETWORK ACTIVITY */}

          <NetworkActivity
            activities={activities}
          />

        </aside>

      </div>

      {/* =========================
          WORKSPACE FOOTER
      ========================= */}

      <footer className="workspace-footer">

        <span>NEXUS. © 2026</span>

        <span>PEER-TO-PEER ARCHITECTURE</span>

        <span>GROUP 08</span>

      </footer>

    </main>

  );
}

export default App;
