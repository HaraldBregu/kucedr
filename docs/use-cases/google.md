# Google MCP use cases

The Google plugin brings four remote MCP servers: Gmail, Google Calendar, Google Drive, and Google Contacts. Each server needs its own sign-in before its tools work in chat. A server that is listed and switched on does not prove that your Google account has authorized it.

For permission-specific examples, see the [Gmail, Calendar, and Drive OAuth scope use cases](google-scopes.md). Sign-in, the saved tool list and tool permissions are described in the [MCP guide](../MCP.md).

## Connect a remote Google service

1. Create a Google OAuth client and register the callback described in [Development](../DEVELOPMENT.md#mcp-oauth-callback-setup).
2. In **Settings › Plugins**, install the Google plugin, open it, and save **Client ID** and **Client Secret** under **Configuration**. The **API key** there is for Google's models.
3. In **Settings › MCP**, open the desired Google server and choose **Connect with OAuth**. Grant only the account access you intend to test.
4. When the page shows **Authenticated**, run **Test** and record the tool names and descriptions.
5. Start a fresh chat, name the service in the prompt, and expand the resulting step, such as **Gmail · search_threads**, to verify execution. Kucedr asks before each call until you allow the tool, for example with **Always Allow** on the server's page.

For Contacts, tool names and schemas come from the live server catalog. If **Test** does not list a matching tool, mark that scenario **blocked by catalog** and record the available names; do not assume a tool exists from the service description.

## Gmail: find and draft mail

1. Send a harmless message to your own account with subject `Kucedr Gmail <RUN>`.
2. Prompt: “Using Gmail, find my message with subject `Kucedr Gmail <RUN>`, report its subject and thread ID, then create an unsent draft to my own address titled `Kucedr draft <RUN>`. Do not send it.”

**Pass:** Gmail search/read and draft tool calls appear; the original message and unsent draft exist in Gmail. Delete the test draft manually. The Gmail catalog has no send tool, and Kucedr has no mail sender of its own. The Outlook Mail server of the [Microsoft plugin](../MICROSOFT.md) is described as able to send. For all 23 tools and known scope-related mutation failures, use the [Gmail tool script](../GMAIL.md).

## Calendar: create and verify an event

Prompt: “Using Google Calendar, find a free 30-minute slot tomorrow in my primary calendar, create a private event named `Kucedr Calendar <RUN>` in that slot with no other attendees and notifications off, then read the event back and report its ID.”

**Pass:** Calendar availability/create/read tools execute and the event appears at the reported time. Delete only the disposable event after verification. The [Calendar tool script](../CALENDAR.md) covers all nine tools, including the guest-only RSVP case.

## Drive: create and read a private file

Prompt: “Using Google Drive, create a private test file named `Kucedr Drive <RUN>` containing `KUCEDR-DRIVE-<RUN>`. Search for it, read it back, and report its ID and MIME type. Do not share it.”

**Pass:** Drive create/search/read activity returns the same marker and file ID. Move the exact test file to Trash through Drive afterward; the Drive catalog has no delete tool. See the [Drive tool script](../DRIVE.md) for all eight tools.

## Contacts: find a disposable contact

1. Create a disposable Google contact named `Kucedr Contact <RUN>` with a test email address you own.
2. After **Test** lists suitable Contacts tools, prompt: “Using Google Contacts, find `Kucedr Contact <RUN>` and report its name, its test email, and the tool names used. Do not change any contact.”

**Pass:** The returned contact matches the disposable entry. The plugin requests read-only access to contacts. Delete only the disposable contact afterward.
