import { useState } from "react";

function MessageInput({ onSend, selectedPeer }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    if (!selectedPeer) {
      setError("Please select a peer first.");
      return;
    }

    if (!message.trim()) {
      setError("Message cannot be empty.");
      return;
    }

    if (message.trim().length > 500) {
      setError("Message cannot exceed 500 characters.");
      return;
    }

    setIsSending(true);

    try {
      await onSend(message.trim());
      setMessage("");
      setError("");
    } catch {
      setError("Message could not be sent. Please try again.");
    } finally {
      setIsSending(false);
    }
  }

  return (
    <form className="message-form" onSubmit={handleSubmit}>
      <div className="message-input-container">
        <input
          type="text"
          placeholder="Type your message..."
          value={message}
          disabled={isSending}
          onChange={(event) => {
            setMessage(event.target.value);
            setError("");
          }}
        />

        <button type="submit" disabled={isSending}>
          {isSending ? "Sending..." : "Send"}
        </button>
      </div>

      <small className="character-count">
        {message.length}/500 characters
      </small>

      {error && (
        <p className="error-message" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export default MessageInput;