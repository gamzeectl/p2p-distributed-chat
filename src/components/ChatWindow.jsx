
import { useEffect, useRef } from "react";

function ChatWindow({
  messages = [],
  selectedPeer,
  currentPeerId,
}) {
  const messagesRef = useRef(null);

  const selectedId = selectedPeer?.id;

  const conversation = messages.filter(
    (message) =>
      (message.senderId === currentPeerId &&
        message.receiverId === selectedId) ||
      (message.senderId === selectedId &&
        message.receiverId === currentPeerId)
  );

  const lastMessageId = conversation.at(-1)?.id;

  useEffect(() => {
    const container = messagesRef.current;

    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  }, [lastMessageId, selectedId]);

  return (
    <section className="chat-window">

      <header className="chat-header">
        <h2>
          {selectedPeer
            ? `Chat with ${selectedPeer.username}`
            : "Select a peer"}
        </h2>
      </header>

      <div
        ref={messagesRef}
        className="messages"
        role="log"
        aria-label="Conversation messages"
        aria-live="polite"
      >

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
                  {new Date(
                    message.timestamp
                  ).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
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
