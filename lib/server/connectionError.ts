/** A dropped or refused connection, as opposed to an SQL error (those carry a 5-character SQLSTATE code). */
export function isConnectionError(e: unknown): boolean {
  const code = (e as { code?: unknown })?.code;
  // SQLSTATE 08xxx (connection exception) and 57P0x (server shutting the session, e.g. Neon suspending) are connection losses.
  if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) return /^(08|57P0)/.test(code);
  return /terminat|ECONNRESET|EPIPE|ETIMEDOUT|ECONNREFUSED|socket|closed|ended|timeout/i.test(`${code ?? ""} ${(e as Error)?.message ?? ""}`);
}
