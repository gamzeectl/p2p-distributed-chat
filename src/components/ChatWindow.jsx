function ChatWindow({ messages = [], selectedPeer, currentPeerId }) {
  const conversation = messages.filter(
    (message) =>
      (message.senderId === currentPeerId &&
        message.receiverId === selectedPeer?.id) ||
      (message.senderId === selectedPeer?.id &&
        message.receiverId === currentPeerId)
  );

  return (
    <section className="chat-window">
      <header className="chat-header">
        <h2>
          {selectedPeer
            ? `Chat with ${selectedPeer.username}`
            : "Select a peer"}
        </h2>
      </header>

      <div className="messages">
        {!selectedPeer ? (
          <p className="empty-state">
            Select a peer to start messaging.
          </p>
        ) : conversation.length === 0 ? (
          <p className="empty-state">
            No messages yet. Start a conversation!
          </p>
        ) : (
          conversation.map((message) => (
            <div
              key={message.id}
              className={`message ${
                message.senderId === currentPeerId
                  ? "sent"
                  : "received"
              }`}
            >
              <p>{message.text}</p>

              <div className="message-meta">
                <span>
                  {new Date(message.timestamp).toLocaleTimeString()}
                </span>

                <span
                  className={`route-label ${
                    message.route === "direct"
                      ? "direct"
                      : message.route === "relay"
                      ? "relay"
                      : "unknown"
                  }`}
                >
                  {message.route === "direct"
                    ? "Direct"
                    : message.route === "relay"
                    ? "Relay"
                    : "Unknown route"}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export default ChatWindow;