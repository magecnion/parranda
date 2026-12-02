import { constants } from "node:fs";
import { lstat, mkdir, open } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import * as zlib from "node:zlib";
import { Plugin } from "@opencode/plugin";
import type { SessionHooks } from "@opencode/plugin/promise/session";

type TraceHook = "http.request" | "experimental.ws.handshake" | "experimental.ws.send";
type TraceContext = Pick<
  SessionHooks[TraceHook],
  "sessionID" | "agent" | "model" | "kind"
>;
type TraceFields = Record<string, unknown>;

const readableHeaders = new Set(["content-type", "content-encoding"]);
const gunzip = promisify(zlib.gunzip);
const decompressZstd = zlib.zstdDecompress && promisify(zlib.zstdDecompress);
const pendingWrites = new Map<string, Promise<void>>();

function redactHeaders(headers: HeadersInit) {
  return Object.fromEntries(
    Array.from(new Headers(headers), ([name, value]) => [
      name,
      readableHeaders.has(name) ? value : "REDACTED",
    ]),
  );
}

function redactURL(value: string) {
  const url = new URL(value);
  const queryNames = Array.from(url.searchParams.keys());
  url.username = "";
  url.password = "";
  url.hash = "";
  url.search = "";
  for (const name of queryNames) url.searchParams.append(name, "REDACTED");
  return url.href;
}

async function captureBody(request: Request) {
  if (request.body === null) return { body: null };

  const encoding = request.headers.get("content-encoding") || "identity";
  const unavailable = (reason: string) => ({ encoding, bodyUnavailable: reason });

  let bytes: Buffer;
  try {
    bytes = Buffer.from(await request.clone().arrayBuffer());
  } catch {
    return unavailable("could not read request body");
  }

  try {
    // Content encodings are removed in the reverse order they were applied.
    for (const coding of encoding.toLowerCase().split(",").reverse()) {
      switch (coding.trim()) {
        case "identity":
          break;
        case "gzip":
          bytes = await gunzip(bytes);
          break;
        case "zstd":
          if (!decompressZstd)
            return unavailable("zstd is unavailable in this runtime");
          bytes = await decompressZstd(bytes);
          break;
        default:
          return unavailable("unsupported content encoding");
      }
    }
  } catch {
    return unavailable("could not decompress request body");
  }

  try {
    const body: unknown = JSON.parse(bytes.toString("utf8"));
    return { body };
  } catch {
    return unavailable("request body is not valid JSON");
  }
}

function captureFrame(frame: string): unknown {
  try {
    return JSON.parse(frame);
  } catch {
    return frame;
  }
}

async function appendTrace(
  directory: string,
  filename: string,
  entry: TraceFields,
) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const destination = await lstat(directory);
  if (!destination.isDirectory() || (destination.mode & 0o077) !== 0) {
    console.warn(
      "[provider-trace] Trace directory must be a private directory.",
    );
    return;
  }

  const flags =
    constants.O_APPEND |
    constants.O_CREAT |
    constants.O_WRONLY |
    constants.O_NOFOLLOW |
    constants.O_NONBLOCK;
  const file = await open(filename, flags, 0o600);
  try {
    const target = await file.stat();
    if (!target.isFile() || target.nlink !== 1 || (target.mode & 0o077) !== 0) {
      console.warn(
        "[provider-trace] Trace file must be a private regular file.",
      );
      return;
    }

    // One append write also keeps rows together if multiple servers use this file.
    const line = Buffer.from(`${JSON.stringify(entry)}\n`);
    const { bytesWritten } = await file.write(line);
    if (bytesWritten !== line.length) {
      console.warn(
        "[provider-trace] Could not write the complete trace entry.",
      );
    }
  } finally {
    await file.close();
  }
}

export default Plugin.define({
  id: "provider-trace",
  async setup(ctx) {
    if (process.env.PARRANDA_PROVIDER_TRACE !== "1") return;

    const directory = join(
      ctx.location.directory,
      ".opencode",
      "provider-traces",
    );

    async function record(
      hook: TraceHook,
      { sessionID, agent, model, kind }: TraceContext,
      capture: () => TraceFields | Promise<TraceFields>,
    ) {
      try {
        const timestamp = new Date().toISOString();
        const filename = join(
          directory,
          `${encodeURIComponent(sessionID)}.jsonl`,
        );
        const previous =
          pendingWrites.get(filename)?.catch(() => {}) ?? Promise.resolve();
        const write = previous.then(async () => {
          await appendTrace(directory, filename, {
            timestamp,
            hook,
            sessionID,
            agent,
            model,
            kind,
            ...(await capture()),
          });
        });
        pendingWrites.set(filename, write);
        try {
          await write;
        } finally {
          if (pendingWrites.get(filename) === write)
            pendingWrites.delete(filename);
        }
      } catch (error) {
        const code = error instanceof Error && "code" in error
          ? error.code
          : undefined;
        const reason =
          typeof code === "string" && /^E[A-Z0-9_]+$/.test(code)
            ? ` (${code})`
            : "";
        console.warn(`[provider-trace] Could not record ${hook}${reason}.`);
      }
    }

    await ctx.session.hook("http.request", (event) =>
      record("http.request", event, async () => ({
        method: event.request.method,
        url: redactURL(event.request.url),
        headers: redactHeaders(event.request.headers),
        ...(await captureBody(event.request)),
      })),
    );

    await ctx.session.hook("experimental.ws.handshake", (event) =>
      record("experimental.ws.handshake", event, () => ({
        url: redactURL(event.url),
        headers: redactHeaders(event.headers),
      })),
    );

    await ctx.session.hook("experimental.ws.send", (event) =>
      record("experimental.ws.send", event, () => ({
        frame: captureFrame(event.frame),
      })),
    );
  },
});
