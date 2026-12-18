function PeerList({ peers = [], selectedPeer, onSelectPeer }) {
  return (
    <section className="peer-list">
      <h2>Connected Peers ({peers.length})</h2>

      {peers.length === 0 ? (
        <p className="empty-state">No connected peers.</p>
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
            </div>

            <span className="online">●</span>
          </button>
        ))
      )}
    </section>
  );
}

export default PeerList;