// The REST client of the React pages. Requests go through the shell's own `request`, so timeouts, retries,
// the notice for a failed request, the expired-session path and the server's Thai error text stay the ones
// every other screen uses. Only the shape of what is sent and received is typed here.

/** The shell's request function: rejects with an Error that carries the HTTP `status`. */
export type Transport = (url: string, body?: unknown) => Promise<unknown>;

export class ApiError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

let transport: Transport | null = null;
export const useTransport = (next: Transport): void => { transport = next; };

export const api = {
  post: async <Result = unknown>(path: string, body: unknown): Promise<Result> => {
    if (!transport) throw new Error('The shell has not given the page a way to send requests');
    try {
      return await transport(path, body) as Result;
    } catch (failure) {
      const error = failure as Error & { status?: number };
      throw new ApiError(error.message, error.status ?? 0);
    }
  },
  /** An image the person picked, sent as the other screens send files. */
  upload: async (file: File): Promise<{ id: string; mime: string }> => {
    const response = await fetch('/api/files', {
      method: 'POST', body: file, headers: {
        'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name), 'X-Upload-Key': crypto.randomUUID() },
    });
    const result = await response.json() as { id: string; mime: string; error?: string };
    if (!response.ok) throw new Error(result.error);
    return result;
  },
};
