# Parranda

- **Runtime:** When launched by Parranda, OpenCode runs in Bubblewrap with `HOME=/home/sandbox` and `$PROJECT_ROOT` pointing to the mounted target project.
- **Sandbox setup:** Use `sandbox/bwrap/run-opencode.sh` for mounts and environment variables. Ignore legacy `sandbox/docker/`.
- **Harness sources:** Shared instructions and skills are in `sandbox/common/`; OpenCode-specific files are in `sandbox/opencode/`.
