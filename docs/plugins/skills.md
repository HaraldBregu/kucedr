# Skill contributions (`skills/`)

Each `skills/<skill-id>/` folder is an agent skill in the standard format: a `SKILL.md` with frontmatter (name, description, optional allowed tools) plus any reference files and scripts it uses. Plugin skills follow the same rules as user skills in `~/.kucedr/skills`.

## Loading

`createSkillRegistrySnapshot()` (`src/main/agent/skills/skills_registry.ts`) reads skills from, in order:

1. `~/.kucedr/skills` — source `user`
2. `<plugin>/skills` for each enabled plugin — source `plugin`
3. the folders of other harnesses, such as `~/.claude/skills`, and folders the user added, when switched on (`skills_sources.ts`)

Each folder goes through `validateSkill()`; invalid skills become `error` diagnostics. Names are compared case-insensitively, and a later user or plugin skill with the same name is shadowed by an earlier one with a `duplicate-name` warning. So user skills override plugin skills. A skill from the third source gets an id of its own, `<source>:<folder>`, and is never shadowed.

A `harnesses` list in the frontmatter limits where a skill loads: `all`, `kucedr`, or a coding agent's id. Without it the skill loads everywhere.

`list()` (`skills_list.ts`) is the **Settings › Skills** listing: the skills above plus the invalid ones with their errors, sorted by name, plugin skills tagged with `plugin`. `resolveSkillFolder(id)` finds a skill's folder in that list.

## Read-only

`deleteSkill(id)` (`skills_delete.ts`) refuses plugin skills: `This skill comes from the <plugin> plugin. Disable or remove the plugin instead.` To edit a plugin skill, copy it into `~/.kucedr/skills`; the copy shadows the plugin version.

## Bundled skills

`bootstrap` ships 32 skills, all under the MIT licence: `bot-creator`, `briefing`, `calendar-planning`, `code-review`, `data`, `debug`, `deep-research`, `delegate`, `develop`, `doc-coauthoring`, `docx`, `explore-code`, `frontend-design`, `inbox-triage`, `kucedr`, `mcp-builder`, `media`, `meeting`, `mvp-creator`, `pdf`, `plugin-creator`, `pptx`, `processes`, `redact`, `refactor`, `ship`, `skill-creator`, `tidy`, `watch`, `webapp-testing`, `weekly-review` and `xlsx`. All but `kucedr`, which has helper scripts, are instructions only. The `kucedr` plugin adds `google-search`.
