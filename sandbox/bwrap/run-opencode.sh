#!/usr/bin/env bash
set -euo pipefail

PROJECT=$(realpath "$1")
SANDBOX_HOME="/home/sandbox"

# OpenCode
OC_HOST_HOME="$HOME/.opencode"
OC_HOST_SANDBOX_HOME="$HOME/.local/share/opencode/sandbox/home"
OC_HOST_USER_DATA="$OC_HOST_SANDBOX_HOME/.local/share/opencode"
CLAUDE_HOST_CONFIG="$OC_HOST_SANDBOX_HOME/.claude"
OC_PLAN=$PROJECT/plans
OC_SKILLS=$PARRANDA/sandbox/common/skills
OC_AGENTS=$PARRANDA/sandbox/opencode/agents
OC_PLUGINS=$PARRANDA/sandbox/opencode/plugins
OC_COMMANDS=$PARRANDA/sandbox/opencode/commands

# projects specific: openFrameworks
OPEN_FRAMEWORKS=${2:-}
OPEN_FRAMEWORKS_ARGS=()

if [[ -n "$OPEN_FRAMEWORKS" ]]; then
  OPEN_FRAMEWORKS_ARGS=(
    --ro-bind "$OPEN_FRAMEWORKS" "$SANDBOX_HOME/openFrameworks"
  )
fi

# node
PNPM_HOME="$HOME/.local/share/pnpm"
NODE_HOME=$(dirname "$(dirname "$(readlink -f "$(command -v node)")")")
NPX_HOME="$NODE_HOME/bin/npx"

# rust
CARGO_HOME="$HOME/.cargo"
RUSTUP_HOME="$HOME/.rustup"

# claude
CLAUDE_HOME="$HOME/.local/bin/claude"

mkdir -p "$OC_HOST_USER_DATA"
mkdir -p "$CLAUDE_HOST_CONFIG"
mkdir -p "$OC_PLAN"

exec bwrap \
  --unshare-all \
  --share-net \
  --die-with-parent \
  \
  --ro-bind /usr /usr \
  --ro-bind /bin /bin \
  --ro-bind /lib /lib \
  --ro-bind /lib64 /lib64 \
  --ro-bind /opt /opt \
  \
  --ro-bind /etc/ssl /etc/ssl \
  --ro-bind /etc/ca-certificates /etc/ca-certificates \
  --ro-bind /etc/resolv.conf /etc/resolv.conf \
  --ro-bind /etc/hosts /etc/hosts \
  --ro-bind /etc/nsswitch.conf /etc/nsswitch.conf \
  --ro-bind /etc/alternatives /etc/alternatives \
  \
  --proc /proc \
  --dev /dev \
  --tmpfs /tmp \
  --tmpfs /run \
  \
  --bind "$PROJECT" "$PROJECT" \
  --ro-bind "$PARRANDA/sandbox/opencode/scripts" "$SANDBOX_HOME/scripts" \
  \
  --bind "$OC_HOST_USER_DATA" "$SANDBOX_HOME/.local/share/opencode" \
  --bind "$CLAUDE_HOST_CONFIG" "$SANDBOX_HOME/.claude" \
  --ro-bind "$OC_HOST_HOME/bin" "$SANDBOX_HOME/.opencode/bin" \
  \
  --ro-bind "$PARRANDA/sandbox/common/AGENTS.md" "$SANDBOX_HOME/.config/opencode/AGENTS.md" \
  --ro-bind "$PARRANDA/sandbox/opencode/opencode.jsonc" "$SANDBOX_HOME/.config/opencode/opencode.jsonc" \
  --ro-bind "$OC_SKILLS" "$SANDBOX_HOME/.config/opencode/skills" \
  --ro-bind "$OC_PLUGINS" "$SANDBOX_HOME/.config/opencode/plugins" \
  --ro-bind "$OC_AGENTS" "$SANDBOX_HOME/.config/opencode/agents" \
  --ro-bind "$OC_COMMANDS" "$SANDBOX_HOME/.config/opencode/commands" \
  --bind "$OC_PLAN" "$SANDBOX_HOME/.opencode/plan" \
  \
  --ro-bind "$CARGO_HOME" "$SANDBOX_HOME/.cargo" \
  --ro-bind "$RUSTUP_HOME" "$SANDBOX_HOME/.rustup" \
  --ro-bind "$PNPM_HOME" "$SANDBOX_HOME/.local/share/pnpm" \
  --ro-bind "$NODE_HOME" "$SANDBOX_HOME/.local/node" \
  \
  --ro-bind "$CLAUDE_HOME" "$SANDBOX_HOME/.local/bin/claude" \
  \
  "${OPEN_FRAMEWORKS_ARGS[@]}" \
  \
  --chdir "$PROJECT" \
  --setenv PROJECT_ROOT "$PROJECT" \
  --setenv HOME "$SANDBOX_HOME" \
  --setenv USER sandbox \
  --setenv OF_ROOT "${OPEN_FRAMEWORKS:+$SANDBOX_HOME/openFrameworks}" \
  --setenv PATH /usr/local/bin:/usr/bin:/bin:/home/sandbox/.cargo/bin:/home/sandbox/.local/node/bin:/home/sandbox/.local/share/pnpm:/home/sandbox/.local/share/pnpm/bin:/home/sandbox/.opencode/bin:/home/sandbox/scripts:/home/sandbox/.local/bin \
  \
  --setenv CLAUDE_CONFIG_DIR "$SANDBOX_HOME/.claude" \
  --setenv DISABLE_AUTOUPDATER 1 \
  \
  --setenv TERM "$TERM" \
  --setenv COLORTERM "$COLORTERM" \
  --setenv SHELL /bin/bash \
  /bin/bash -c 'opencode service set disabled true && exec /bin/bash'
