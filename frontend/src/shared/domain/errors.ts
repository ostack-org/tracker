/** A request the server refused, with the reason it gave. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
/** The server's reason, or the fallback (by default the error as text). */
export const errorMessage = (e: unknown, fallback?: string) =>
  e instanceof ApiError ? e.message : (fallback ?? String(e));
