# Skill contributions (`skills/`)

Each `skills/<skill-id>/` folder is an agent skill in the standard format: a `SKILL.md` with frontmatter (name, description, optional allowed tools) plus any reference files and scripts it uses. Plugin skills follow the same rules as user skills in `~/.kucedr/skills`.

## Loading

`createSkillRegistrySnapshot()` (`src/main/agent/skills/skills_registry.ts`) reads skills from, in order:

1. `~/.kucedr/skills` — source `user`
2. `<plugin>/skills` for each enabled plugin, bundled plugins first — source `plugin`
3. the folders of other harnesses, such as `~/.claude/skills`, and folders the user added, when switched on (`skills_sources.ts`)

Each folder goes through `validateSkill()`; invalid skills become `error` diagnostics. Names are compared case-insensitively, and a later user or plugin skill with the same name is shadowed by an earlier one with a `duplicate-name` warning. So user skills override plugin skills. A skill from the third source gets an id of its own, `<source>:<folder>`, and is never shadowed.

A `harnesses` list in the frontmatter limits where a skill loads: `all`, `kucedr`, or a coding agent's id. Without it the skill loads everywhere.

`list()` (`skills_list.ts`) is the **Settings › Skills** listing: the skills above plus the invalid ones with their errors, sorted by name, plugin skills tagged with `plugin`. `resolveSkillFolder(id)` finds a skill's folder in that list.

## Read-only

`deleteSkill(id)` (`skills_delete.ts`) refuses plugin skills: `This skill comes from the <plugin> plugin. Disable or remove the plugin instead.` To edit a plugin skill, copy it into `~/.kucedr/skills`; the copy shadows the plugin version.

## Bundled skills

`bootstrap` ships 32 skills and the `kucedr` plugin one, `google-search`, all under the MIT licence. Fifteen of the `bootstrap` skills and `google-search` load only in Kucedr's own agent (`harnesses: [kucedr]`); the others load everywhere. [bundled.md](bundled.md) lists them by name, and [../BOOTSTRAP_SKILLS.md](../BOOTSTRAP_SKILLS.md) says what each does. The general rules for skills are in [../SKILLS.md](../SKILLS.md).
