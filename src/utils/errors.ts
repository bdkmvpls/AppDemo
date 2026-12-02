type ErrorDetails = {
  code?: unknown;
  shortMessage?: unknown;
  reason?: unknown;
  message?: unknown;
  cause?: unknown;
};

function isErrorDetails(value: unknown): value is ErrorDetails {
  return typeof value === "object" && value !== null;
}

function errorChain(error: unknown) {
  const chain: ErrorDetails[] = [];
  const visited = new Set<object>();
  let current: unknown = error;

  while (isErrorDetails(current) && !visited.has(current)) {
    chain.push(current);
    visited.add(current);
    current = current.cause;
  }

  return chain;
}

function isUserRejection(error: unknown) {
  return errorChain(error).some(({ code, message, shortMessage, reason }) => {
    if (code === 4001 || code === "4001" || code === "ACTION_REJECTED") return true;
    return [message, shortMessage, reason].some(
      (value) =>
        typeof value === "string" &&
        /\b(user rejected|user denied|request rejected by user|user declined)\b/i.test(value),
    );
  });
}

export function readableError(error: unknown) {
  if (isUserRejection(error)) return "User rejected the request.";
  if (typeof error === "string" && error.trim()) return error.trim();

  const chain = errorChain(error);
  const reason = chain.find(({ reason }) => typeof reason === "string" && reason.trim())?.reason;
  if (typeof reason === "string") return reason.trim();

  const shortMessage = chain.find(
    ({ shortMessage }) => typeof shortMessage === "string" && shortMessage.trim(),
  )?.shortMessage;
  if (typeof shortMessage === "string") return shortMessage.trim();

  const message = chain.find(({ message }) => typeof message === "string" && message.trim())?.message;
  return typeof message === "string" ? message.trim() : "Something went wrong. Please try again.";
}
