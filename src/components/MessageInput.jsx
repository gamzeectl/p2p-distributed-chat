
import { useState } from "react";
import { ArrowUpRight, LoaderCircle } from "lucide-react";

import {
  validateMessage,
  MAX_MESSAGE_LENGTH,
} from "../utils/validation.js";

function MessageInput({ onSend, selectedPeer }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isSending, setIsSending] = useState(false);

  const characterCount = message.trim().length;

  async function handleSubmit(event) {
    event.preventDefault();

    if (isSending) return;

    if (!selectedPeer) {
      setError("Please select a peer first.");
      return;
    }

    try {
      const validMessage = validateMessage(message);

      setError("");
      setIsSending(true);

      await onSend(validMessage);

      setMessage("");

    } catch (error) {
      setError(
        error.message ||
        "Message could not be sent. Please try again."
      );

    } finally {
      setIsSending(false);
    }
  }

  return (
    <form
      className="message-form"
      onSubmit={handleSubmit}
    >

      <div className="message-input-container">

        <input
          type="text"
          placeholder={
            selectedPeer
              ? `Message ${selectedPeer.username}...`
              : "Select a peer to start messaging..."
          }
          aria-label="Message"
          value={message}
          disabled={isSending}
          onChange={(event) => {
            setMessage(event.target.value);
            setError("");
          }}
        />

        <button
          type="submit"
          className="send-button"
          disabled={isSending}
          aria-label="Send message"
        >

          {isSending ? (
            <LoaderCircle
              size={18}
              className="loading-spinner"
            />
          ) : (
            <ArrowUpRight
              size={19}
              strokeWidth={1.7}
            />
          )}

        </button>

      </div>

      <small
        className={`character-count ${
          characterCount > MAX_MESSAGE_LENGTH
            ? "limit-exceeded"
            : characterCount >= MAX_MESSAGE_LENGTH * 0.9
            ? "limit-warning"
            : ""
        }`}
      >

        {characterCount}/{MAX_MESSAGE_LENGTH} characters

      </small>

      {error && (
        <p
          className="error-message"
          role="alert"
        >
          {error}
        </p>
      )}

    </form>
  );
}

export default MessageInput;
