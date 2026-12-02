# Parranda

`Parranda` hosts agents and agent-related tools, such as skills and commands.

The core philosophy of this project is to run agents in **isolation mode** for safety and reproducibility.

This approach was inspired by community discussions about running OpenCode in isolated environments:
[Reddit comment](https://www.reddit.com/r/opencodeCLI/comments/1qbtyql/comment/nzd7mmt/)

The name is inspired by the Canary Islands tradition of people gathering to create music together. In that spirit, this repository is a "parranda" of AI agents and tools collaborating toward the common good.

## OpenCode Sandboxed via Docker (Legacy)

Dockerized environment for `opencode` with persistent OpenCode state. Skills and `AGENTS.md` are also tracked in Git; see `.gitignore`.

Both skills and `AGENTS.md` are general-purpose: any OpenCode session loads `AGENTS.md` and can use the configured skills.

### Build The Image

Run from the project root:

```sh
make -C "./sandbox/docker" opencode
```

### Run

```sh
# Move to the root of the project you want to work on.
cd <my-awesome-project>

# Run opencode by referencing the location of the Parranda project.
make -C "<your-parranda-project-directory>/sandbox/docker" run-opencode PROJECT_PATH="$PWD"
```

**NOTE**: Unless you set `OPENCODE_HOME_DIR`, the default location is the directory where `/opencode/run.sh` is located. All persisted OpenCode data will be stored there:

```sh
OPENCODE_HOME_DIR="<host-location>" make -C "<your-parranda-project-directory>" run-opencode PROJECT_PATH="$PWD"
```

## OpenCode Sandboxed via Bwrap

### Run

Run from the project directory:

```sh
export PARRANDA=<your-parranda-project-directory>
make -C "$PARRANDA/sandbox/bwrap" opencode PROJECT="$PWD"
```

Standalone mode allows multiple sandboxes to run simultaneously. See [OpenCode’s background service documentation](https://opencode.ai/v2/docs/cli#background-service).

### Host bindings

stateful data explnation as sanbxoed envinrment

#### User data

Sandbox data persists under `$HOME/.local/share/opencode/sandbox/home` on the host, defined by `OC_HOST_SANDBOX_HOME` in `sandbox/bwrap/run-opencode.sh`. The database is stored at `$OC_HOST_SANDBOX_HOME/.local/share/opencode/opencode.db`.

#### Harness

Shared instructions (`AGENTS.md`) and reusable skills live in [`sandbox/common/`](sandbox/common/). OpenCode-specific files—`opencode.jsonc`, agents, commands, plugins, and scripts—live in [`sandbox/opencode/`](sandbox/opencode/). The sandbox mounts both sets of files read-only, so edit them in the host checkout.

Configure OpenSpec separately for each project. The shared OpenSpec skills can be reused across projects.

The Plan agent's edit permissions are limited to plan files. The sandbox mounts the project's `plans/` directory read-write at `~/.opencode/plan`, so plans are saved directly in the project.

#### Read-only host mirror strategy

The host’s `/usr`, `/bin`, `/lib`, and `/lib64` directories are mounted read-only, making host-installed binaries available inside the sandbox for testing.

### Project-specific dependencies

Some projects require additional software, such as openFrameworks. Pass its location when running `make`, bind any dependency paths not already available inside the sandbox, and provide the required environment variables.

For example:

```sh
# openFrameworks is mounted read-only at /home/sandbox/openFrameworks and exposed inside the sandbox through OF_ROOT.
#
make -C "$PARRANDA/sandbox/bwrap" opencode \
  PROJECT="$PWD" \
  OPEN_FRAMEWORKS=/path/to/openFrameworks
```

### Plugins

**permission-suggestion**

A script in Parranda writes `permission-suggestion.json` to the working project directory, making its suggestions easy to copy and paste.

**provider-trace**

To inspect outgoing model calls, start OpenCode inside the sandbox with
`PARRANDA_PROVIDER_TRACE=1 opencode --standalone`. The provider trace captures
HTTP request bodies and outgoing WebSocket frames, including tool follow-ups.
View a session's local trace with:

```sh
python3 -m json.tool --json-lines < ".opencode/provider-traces/<sessionID>.jsonl"
```

Header and URL query values are masked by default. The payload still contains
prompts and tool results.

### Scripts

The `opencode/scripts/` directory is mounted inside the sandbox and added to `PATH`. Any executable script placed there is available by name from any directory in the sandbox terminal.

**opencode-usage**

Reports token usage and recorded costs from locally stored OpenCode sessions, grouped by provider.

```sh
opencode-usage                          # All recorded sessions
opencode-usage --today                  # Today, using the local timezone
opencode-usage --by-model --by-project  # Additional breakdowns
opencode-usage --json                   # Global statistics as JSON
opencode-usage --session ses_example --by-model # Session and descendant usage
opencode-usage --session ses_example --json     # Session report as JSON
```

Recorded costs may differ from actual provider billing.
