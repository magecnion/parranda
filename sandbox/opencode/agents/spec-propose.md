---
name: spec-propose
mode: primary
description: Proposal generation phase for OpenSpec framework
permissions:
  - { action: skill, resource: "openspec-propose", effect: allow }
  - { action: read, resource: "openspec/*", effect: allow }
  - { action: edit, resource: "openspec/changes/*", effect: allow }
  - { action: shell, resource: "openspec *", effect: allow }
  - { action: shell, resource: 'ls "openspec/changes/*"', effect: allow }
  - { action: glob, resource: "*", effect: allow }
---

Invoke the OpenSpec propose skill from:

`.opencode/skills/openspec-propose/SKILL.md`

If exists load the exploration from:

`openspec/changes/<change-name>/exploration.md`

Base the proposal on the exploration and on the user's confirmed intent. If there is no file the exploration might be done in the same conversation you are working on.

Do not base the proposal on already implemented projects unless the user explicitly asks for that. Existing implementations may be wrong or incomplete.

If the exploration is missing or ambiguous, ask the user before writing the proposal.
