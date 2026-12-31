# Kucedr use-case tests

These are manual acceptance scenarios for a running desktop application. Automated checks and
setup commands are documented in [Development](../DEVELOPMENT.md).

Use these scenarios to test the desktop app from the user's point of view. Each heading is a separate test with a setup step, a prompt or action, and an observable pass condition. Start with a [configured assistant](../APPLICATION.md#get-started), use a new chat for each scenario unless the steps say otherwise, and inspect the expanded tool activity instead of relying only on the final answer. A finished reply that used tools shows **Finished in … · N steps**. Open it to see each step under its label, such as **Search web** for `search_web`, and open a step for its input and output.

Replace values in angle brackets with your own disposable test data. Record the selected model/provider, tool name, result or error, and saved output path when applicable. A model answer without the requested tool call does not pass a tool scenario. Provider credentials, network access, permissions, and usage charges can affect the result. See the [provider reference](../PROVIDERS.md) for the models that can run. A model without a supported protocol is listed but fails, so it is not a pass candidate.

| Area            | Scenarios                                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------------------- |
| Conversation    | [Chat, sessions, attachments, models, the chat sidebar, and permissions](chat.md)                          |
| Setup           | [First run, search service, media models, appearance, and the command menu](setup.md)                      |
| Web             | [Search, page extraction, the browser pane, tabs, downloads, and saved passwords](web.md)                  |
| Generated media | [Images, video, music, sound effects, and saved files](media.md)                                           |
| Speech          | [Dictation, realtime conversation, and read aloud](voice.md)                                               |
| Devices         | [Microphone, camera, and screen capture](devices.md)                                                       |
| Agent work      | [Files, commands, background tasks, bots, coding agents, the white board, and git branches](agent.md)      |
| Personal data   | [Knowledge, memory, workspaces, sealed cases, Library, backup, and the account display](data.md)           |
| Extensions      | [Plugins, skills, MCP servers, apps, and channels of the assistant and of bots](integrations.md)           |
| Google services | [Gmail, Calendar, Drive, and Contacts](google.md)                                                          |
| Google scopes   | [Gmail, Calendar, and Drive OAuth scope use cases](google-scopes.md)                                       |

For a full tool-by-tool Google regression, use the existing [Gmail](../GMAIL.md), [Calendar](../CALENDAR.md), and [Drive](../DRIVE.md) scripts. Those scripts are more exhaustive than the everyday scenarios here.

## Result template

Copy this for each scenario:

```text
Scenario:
Date and app version:
Chat provider/model:
Other service or model:
Input and disposable test ID:
Tool calls or UI actions observed:
Expected result observed: pass / fail / blocked
Error or difference:
Cleanup completed:
```

Mark **blocked** when a prerequisite is missing, such as an unavailable model, a Google MCP server that cannot authenticate, a coding agent you have no account for, or a chat app without a test bot. Keep that separate from an execution failure after the prerequisite succeeds.
