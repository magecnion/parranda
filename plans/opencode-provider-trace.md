# OpenCode provider request inspector

**Goal:** Inspect what OpenCode sends to a model for each native session call, including tool follow-ups, titles, compaction, and retries that send another request. Capture the provider-formatted payload with the existing HTTP or WebSocket transport. Calls made independently by an MCP server, an external process, or a sessionless generation API are outside these hooks.

## Implementation

1. **Load an opt-in server plugin.** Add `sandbox/opencode/plugins/provider-trace/index.js` using `Plugin.define` and the existing `@opencode/plugin` dependency. Parranda already mounts that directory’s parent under `~/.config/opencode/plugins/`, where OpenCode discovers it. Keep the existing permissions plugin entry. Return from setup before registering hooks or creating files unless `PARRANDA_PROVIDER_TRACE=1` is set on the OpenCode server. To enable it for one run inside the sandbox:

   ```sh
   PARRANDA_PROVIDER_TRACE=1 opencode --standalone
   ```

2. **Observe outgoing requests across providers.** Use the [native session hooks](https://opencode.ai/docs/build/plugins/server#native-http) available in OpenCode 2.4.3 and declared by `@opencode/plugin`:

   | Hook | Record |
   | --- | --- |
   | `http.request` | Method, sanitized URL and headers, and JSON body. Read a clone; decode `gzip` or `zstd` when indicated. If decoding fails, record the encoding and reason the payload is unavailable. |
   | `experimental.ws.handshake` | Sanitized endpoint and headers selected for the call. Label this separately: the connection may be reused. |
   | `experimental.ws.send` | The outgoing frame as sent. Parse JSON for inspection and preserve continuation fields such as `previous_response_id`; do not reconstruct history the provider was never sent on that frame. |

3. **Write a readable trace.** Append one JSON object per hook event to `~/.local/share/opencode/provider-traces/<sessionID>.jsonl`. Include timestamp, hook name, session ID, agent, model, and `kind` (`primary`, `title`, `compaction`, or `generate`). Preserve instructions, tool definitions, and tool results when present. Keep repeated attempts as separate entries and serialize appends per session so overlapping calls produce complete lines.

4. **Protect credentials and keep calls working.** Keep header and query names but mask values by default, allowing readable header values such as `content-type` and `content-encoding`. Strip URL userinfo. Create the directory and files with owner-only permissions (`0700`/`0600`); full payloads can still contain private prompts and file contents. A trace read, decode, or write failure must not change the request or stop the session. Report logging failures without printing the payload.

## Verification

- With tracing off, confirm no trace is created or appended to. With tracing on, ask OpenCode to read `README.md`: identify the first request offering the read tool and the follow-up carrying its result. Distinguish any title call by `kind`.
- Exercise HTTP, WebSocket continuation, and HTTP fallback using recorded or synthetic fixtures where needed. Check that the original HTTP body remains readable and the outgoing frame is unchanged. Include a compressed body, concurrent events, an unwritable destination, and dummy credentials in headers and URLs.
- Inspect a captured session inside the sandbox with `python3 -m json.tool --json-lines < "$HOME/.local/share/opencode/provider-traces/<sessionID>.jsonl"`. Confirm each line parses and the dummy credentials are absent.
