// @ts-check

/** A request the server refused, with the reason it gave. */
export class ApiError extends Error {
  /**
   * @param {number} status
   * @param {string} message
   */
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * The server's reason, or the fallback (by default the error as text).
 * @param {unknown} e
 * @param {string} [fallback]
 */
export const errorMessage = (e, fallback) =>
  e instanceof ApiError ? e.message : (fallback ?? String(e));
