# The MVP brief

Sections: Template · Example

The brief is the plan the user approves and the source every bot reads. Write it to `mvp/<name>/BRIEF.md`; keep it current as tasks are done and requirements change.

## Template

```markdown
# <Product name>: MVP brief

**MVP:** <the statement the user confirmed in step 2>
**Problem:** <who, and what hurts today>
**Core flow:** <1. ... 2. ... 3. ...>
**Done when:** <the check that proves it works>

## Must have
- <part the core flow needs>

## Later
- <what is left out, and why it can wait>

## Product
- **Type and form:** <software, content, service, physical product, event, market test...; the form and tools, with the reason in one line>
- **Lives in:** `mvp/<name>/`; **used by:** <a command, a page, a file, or how the audience gets it>

## Tasks
| # | Task | Output | Check | Bot | Status |
|---|---|---|---|---|---|
| 1 | <task> | <file or folder> | <how it is proven done> | <bot, or "you" for work only a person can do> | todo |

## Team
| Bot | New or existing | Role | Runs on | Gets work by | Why its own bot |
|---|---|---|---|---|---|

**Needs your approval for:** <installs, sites reached, permissions a coding agent will ask for, sign-ins>

## Assumptions
- <a default chosen for the user, which they can change>

## Sources
- <a finding from research, with its link>
```

## Example

From "I want to build an MVP for my yoga studio", after the rounds of questions and the user's "Yes, this is it" to the statement: software, students, book a class, a website on the phone, bookings kept by the app, done when a student books and sees it, built with Claude Code.

```markdown
# Yoga booking: MVP brief

**MVP:** a booking website for yoga students who book by message today. They pick a class from the timetable on their phone and book it. It is done when a student books and sees the confirmation.
**Problem:** students book classes by message today, and the studio loses track of who comes.
**Core flow:** 1. Open the timetable on the phone. 2. Pick a class. 3. Enter name and mail. 4. See "You're booked".
**Done when:** a student books a class on a phone-sized page and sees the confirmation, and the booking is in the list at /admin.

## Must have
- Timetable of this week's classes, from a file the studio edits.
- Booking form: name, mail.
- Confirmation page, and a bookings list at /admin.

## Later
- Payments and passes: the core flow works without them.
- Place limits, cancelling, reminder mails, accounts.

## Product
- **Type and form:** software, a Node web app with Express and plain HTML, because it runs anywhere with one command.
- **Lives in:** `mvp/yoga-booking/`; **used by:** `npm start`, then http://localhost:3000.

## Tasks
| # | Task | Output | Check | Bot | Status |
|---|---|---|---|---|---|
| 1 | Write the page texts and six sample classes | `content/texts.md`, `classes.json` | Every page of the core flow has its text | Quill | todo |
| 2 | Timetable page from `classes.json` | the app, `npm start` | The page lists the six classes | Forge | todo |
| 3 | Booking form and confirmation, saved to `bookings.json` | the app | A test booking appears in the file | Forge | todo |
| 4 | /admin bookings list | the app | The booking shows there | Forge | todo |
| 5 | Test the core flow on a phone-sized page | `tests/<date>.md` | Pass on every step of the core flow | Probe | todo |

## Team
| Bot | New or existing | Role | Runs on | Gets work by | Why its own bot |
|---|---|---|---|---|---|
| Forge | new | Developer | code tasks on Claude Code, in `mvp/yoga-booking/` | you hand each code task | Kind of work: code, on a coding agent |
| Quill | new | Writer | its model | you hand the content task | Kind of work: texts need no coding agent |
| Probe | new | Tester | its model, in `mvp/yoga-booking/` | event: each time Forge finishes | Independent check, with the browser pane |

**Needs your approval for:** Forge's `npm install` and commands, which Claude Code asks for; Probe opening http://localhost:3000 in the browser pane.

## Assumptions
- No sign-in for /admin yet: it runs only on this computer.
- Classes are entered by hand in `classes.json`.
```

Why three bots and not four: one developer owns every code task, and there is no research task, since the studio knows its own classes.
