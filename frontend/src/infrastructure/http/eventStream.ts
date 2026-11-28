// Server-sent events over fetch: EventSource can't send the bearer token.
// Reconnects after a drop, waiting longer each time up to half a minute.
import { authorizedGet, signedIn } from './client';

export interface StreamEvent {
  event: string;
  data: string;
}

/** Reads the stream at path until the returned function is called. */
export function openEventStream(
  path: string,
  onEvent: (e: StreamEvent) => void,
  onOpen?: () => void,
): () => void {
  const abort = new AbortController();
  let wait = 1000;

  async function readOnce() {
    const res = await authorizedGet(path, abort.signal);
    if (!res.body) return;
    onOpen?.();
    wait = 1000;
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      buffer += value;
      let end: number;
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const e: StreamEvent = { event: 'message', data: '' };
        for (const line of block.split('\n')) {
          if (line.startsWith('event:')) e.event = line.slice(6).trim();
          else if (line.startsWith('data:')) e.data += line.slice(5).trimStart();
        }
        if (e.data) onEvent(e);
      }
    }
  }

  (async () => {
    while (!abort.signal.aborted && signedIn()) {
      try {
        await readOnce();
      } catch {
        /* dropped or refused: try again below */
      }
      if (abort.signal.aborted) return;
      await new Promise((r) => setTimeout(r, wait));
      wait = Math.min(wait * 2, 30_000);
    }
  })();
  return () => abort.abort();
}
