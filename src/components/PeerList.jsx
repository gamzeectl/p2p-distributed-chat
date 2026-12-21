function PeerList({ peers = [], selectedPeer, onSelectPeer }) {
  return (
    <section className="peer-list">
      <h2>Reachable Peers ({peers.length})</h2>

      {peers.length === 0 ? (
        <p className="empty-state">No reachable peers.</p>
      ) : (
        peers.map((peer) => (
          <button
            key={peer.id}
            type="button"
            className={`peer-item ${
              selectedPeer?.id === peer.id ? "active" : ""
            }`}
            onClick={() => onSelectPeer(peer)}
          >
            <div className="peer-avatar">
              {peer.username.charAt(0).toUpperCase()}
            </div>

            <div className="peer-info">
              <strong>{peer.username}</strong>
              <small>{peer.id}</small>
              <small className={`route-label ${peer.route}`}>
                {peer.route === "relay" ? `Relay · ${peer.hops} hops` : "Direct"}
              </small>
            </div>

            <span className="online">●</span>
          </button>
        ))
      )}
    </section>
  );
}

export default PeerList;