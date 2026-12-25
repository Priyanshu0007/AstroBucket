/** The few things AstroBucket needs from HTTP: JSON both ways, files, and progress. */

export interface HttpRequest {
  method: 'GET' | 'POST' | 'PATCH' | 'PUT';
  url: string;
  headers: Record<string, string>;
  params: Record<string, string | number | undefined>;
  body?: unknown;
  /** Gives the answer back as a file instead of reading it as JSON. */
  asFile?: boolean;
  /** Called with a number from 0 to 1, when the total is known. */
  onSent?: (fraction: number) => void;
  onReceived?: (fraction: number) => void;
}

export interface HttpResponse<T = unknown> {
  status: number;
  /** Names are in lower case. */
  headers: Record<string, string>;
  data: T;
}

/** A request that failed. Without a response, the other side was never reached. */
export class HttpError extends Error {
  readonly response?: HttpResponse;
  constructor(message: string, response?: HttpResponse) {
    super(message);
    this.name = 'HttpError';
    this.response = response;
  }
}

export type Transport = (request: HttpRequest) => Promise<HttpResponse>;

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

const readHeaders = (raw: string) =>
  Object.fromEntries(raw.trim().split(/[\r\n]+/).filter(Boolean).map((line) => {
    const colon = line.indexOf(':');
    return [line.slice(0, colon).toLowerCase(), line.slice(colon + 1).trim()];
  }));

const report = (tell?: (fraction: number) => void) => (event: ProgressEvent) => {
  if (tell && event.lengthComputable && event.total) tell(event.loaded / event.total);
};

const addressOf = ({ url, params }: HttpRequest) => {
  const query = new URLSearchParams(Object.entries(params).flatMap(([name, value]) => (value === undefined ? [] : [[name, String(value)]])));
  return query.size ? `${url}?${query}` : url;
};

/** Uses XMLHttpRequest because fetch can't report how much of an upload has been sent. */
export const overNetwork: Transport = (request) =>
  new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(request.method, addressOf(request));
    for (const [name, value] of Object.entries(request.headers)) xhr.setRequestHeader(name, value);
    if (request.body !== undefined) xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.responseType = 'blob';
    // Listening for upload progress makes browsers ask GitHub for permission first, so only do it when wanted.
    if (request.onSent) xhr.upload.onprogress = report(request.onSent);
    if (request.onReceived) xhr.onprogress = report(request.onReceived);
    xhr.onerror = xhr.onabort = xhr.ontimeout = () => reject(new HttpError('Network Error'));
    xhr.onload = async () => {
      const file = xhr.response as Blob;
      const worked = xhr.status >= 200 && xhr.status < 300;
      const response = { status: xhr.status, headers: readHeaders(xhr.getAllResponseHeaders()), data: worked && request.asFile ? file : parse(await file.text()) };
      if (worked) resolve(response);
      else reject(new HttpError(`Request failed with status code ${xhr.status}`, response));
    };
    xhr.send(request.body === undefined ? null : JSON.stringify(request.body));
  });

/** What the other side said about a failure, if it said anything. */
export const messageIn = (error: HttpError): string => (error.response?.data as { message?: string } | null | undefined)?.message ?? '';
