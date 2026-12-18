export const MAX_MESSAGE_LENGTH = 500;
export const MAX_HOPS = 8;

export function isValidPeerId(value) {
  return typeof value === "string" &&
    /^[a-zA-Z0-9](?:[a-zA-Z0-9_-]{0,126}[a-zA-Z0-9])?$/.test(value);
}

export function validateMessage(text) {
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("Message cannot be empty.");
  }

  const cleanText = text.trim();

  if (cleanText.length > MAX_MESSAGE_LENGTH) {
    throw new Error("Message cannot exceed 500 characters.");
  }

  return cleanText;
}