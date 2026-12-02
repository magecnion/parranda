import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Plugin } from "@opencode/plugin";

type PermissionEffect = "allow" | "ask" | "deny";

interface PermissionRule {
  action: string;
  resource: string;
  effect: PermissionEffect;
}

interface SuggestionsFile {
  permissions?: PermissionRule[] | null;
  permission?: Record<
    string,
    PermissionEffect | Record<string, PermissionEffect>
  >;
  [key: string]: unknown;
}

const legacyActions = new Map([
  ["bash", "shell"],
  ["task", "subagent"],
  ["write", "edit"],
  ["patch", "edit"],
]);

export default Plugin.define({
  id: "permission-suggestions",
  async setup(ctx) {
    const logDirectory = join(
      process.env.PROJECT_ROOT ?? ctx.location.directory,
      ".opencode",
    );
    const logFile = join(logDirectory, "permission-suggestions.json");
    const controller = new AbortController();

    await mkdir(logDirectory, { recursive: true });

    async function updatePermissionFile(
      action: string,
      resources: readonly string[],
    ) {
      let suggestions: SuggestionsFile = { permissions: [] };

      try {
        suggestions = JSON.parse(
          await readFile(logFile, "utf8"),
        ) as SuggestionsFile;
      } catch (error) {
        if (!(
          error instanceof Error &&
          "code" in error &&
          error.code === "ENOENT"
        ))
          throw error;
      }

      const permissions = (suggestions.permissions ??= []);
      if (suggestions.permission) {
        const legacy: PermissionRule[] = [];
        for (const [name, value] of Object.entries(suggestions.permission)) {
          for (const [resource, effect] of Object.entries(
            typeof value === "string" ? { "*": value } : value,
          )) {
            legacy.push({
              action: legacyActions.get(name) ?? name,
              resource,
              effect,
            });
          }
        }
        permissions.unshift(...legacy);
        delete suggestions.permission;
      }

      for (const resource of resources.length === 0 ? ["*"] : resources) {
        if (
          !permissions.some(
            (rule) =>
              rule.action === action &&
              rule.resource === resource &&
              rule.effect === "allow",
          )
        ) {
          permissions.push({ action, resource, effect: "allow" });
        }
      }

      const fields = Object.entries(suggestions).map(
        ([entryKey, entryValue]) => {
          if (entryKey === "permissions") {
            const rules = permissions.map((rule) => {
              const entries = Object.entries(rule).map(
                ([fieldKey, fieldValue]) =>
                  `${JSON.stringify(fieldKey)}: ${JSON.stringify(fieldValue)}`,
              );
              return `    { ${entries.join(", ")} }`;
            });
            return `  "permissions": [\n${rules.join(",\n")}\n  ]`;
          }
          return `  ${JSON.stringify(entryKey)}: ${JSON.stringify(entryValue, null, 2).replaceAll("\n", "\n  ")}`;
        },
      );
      const output = `{\n${fields.join(",\n")}\n}`;

      await writeFile(logFile, `${output}\n`, "utf8");
    }

    const subscription = (async () => {
      for await (const event of ctx.event.subscribe({
        signal: controller.signal,
      })) {
        if (controller.signal.aborted) break;
        if (event.type !== "permission.asked") continue;

        const { action, resources } = event.data;
        try {
          await updatePermissionFile(action, resources);
        } catch (error) {
          console.error("Failed to update permission suggestions:", error);
        }
      }
    })().catch((error) => {
      if (!controller.signal.aborted) {
        console.error("Permission suggestions subscription failed:", error);
      }
    });

    return async () => {
      controller.abort();
      await subscription;
    };
  },
});
