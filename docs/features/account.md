# Account, usage, and backup

## Account, tokens, and credits

Guide: [Kucedr account](../CLOUD.md) · [Supabase back end](../SUPABASE.md)

A Kucedr account is optional. It gives a signed-in user a few models without an API key, paid from a monthly allowance of Kucedr tokens, and lets the user buy more tokens as credits. Signing in does not move chats, memory, files, settings or provider keys off the device; only what is sent to a Kucedr model goes through Kucedr's account service. The account is separate from the folder backup on **Settings › Cloud**, which needs no account.

### Sign-in and session

- **Create an account and sign in.** With email and password or with Google, on the sign-in step of the start window and from **Login** on **Settings › Account** (`/settings/account`), which opens the same form in a dialog. The form covers sign-in, sign-up, email confirmation (**Resend confirmation**) and password reset (**Forgot password?**, **Send recovery link**, **Update password**).
- **Google.** The sign-in page opens in the system browser and returns to the app through the link `kucedr://auth/callback`.
- **Without an account.** **Skip** on the sign-in step goes on with the app on this device only. The choice is remembered, and the account can be added later from **Settings › Account**.
- **Session.** A signed-in user stays signed in across restarts. The session is kept in `~/.kucedr/settings/account.json`, encrypted with the operating system's secure storage. Where the system offers none, the session lasts until the app closes and the form says "Your session will not persist after restart."
- **One account per profile.** The local data belongs to the first account that signed in. A session of another account is refused with "This local Kucedr profile belongs to another account. Use that account or a separate operating-system profile.", unless the user signs in on purpose. Signing out clears the tie.
- **Sign out.** **Sign out** under **Session** on the Account page, or in the account menu of the sidebar footer, after the dialog **Sign out?**. The saved session is removed from the device also when the server cannot be reached, and the app goes on working on this device.
- **A build without the account service.** The service address and key are compiled into the build (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`). Without them the form says "Kucedr account services are unavailable" and the app works on this device only. See [SUPABASE.md](../SUPABASE.md).

### Kucedr models and tokens

- **Models.** The built-in Kucedr plugin lists eight models that need no API key: the chat models GPT-5.4 Mini (the default), GPT-6 Luna, DeepSeek V4.1 Flash 1214 and Mistral 5 Nano, GPT-4o Mini Transcribe for dictation, TTS-1 HD for speech, GPT Image 2.6 Flare for pictures and GPT Realtime 2.1 Mini for voice conversations. They answer only for a signed-in account with a confirmed email. Their requests go through Kucedr's account service, which passes chat to OpenRouter and speech, transcription, pictures and voice to OpenAI. See [Providers](../PROVIDERS.md).
- **Tokens.** A Kucedr token is one millionth of a US dollar of model cost. It is not a model token. Each account has a monthly allowance that the server sets; the default in the checked-in database setup is 10,000,000 tokens. The month is the calendar month in UTC.
- **Reservation.** Before a call the service reserves up to 200,000 tokens, and it replaces the reservation with the real cost when the reply ends. A reservation still open after 10 minutes, for example after a call that broke off, is charged at most 30,000 tokens. Voice conversations reserve nothing.
- **Out of tokens.** The call is refused with "Not enough Kucedr tokens left. Buy credits in Settings > Account, or wait until <date>." When credits cannot be bought, the sentence only says to wait.
- **Voice conversations.** The app gets a key from the account service that is valid for 60 seconds and connects to OpenAI with it directly. See [Media](../MEDIA.md).

### Credits

- **What they are.** Kucedr tokens the user buys under **Credits** on **Settings › Account**. They are used only after the month's allowance and do not expire.
- **When the section shows.** Only when the server offers packs or the account has purchases.
- **Choosing a pack.** Under "Choose how many tokens to add" each pack shows its tokens, "{{price}} per million tokens" and its price; the pack with the lowest price per token is marked **Best value**. Below the packs: "Total {{price}}, one-time payment".
- **Paying.** **Continue to payment** opens Stripe's payment page in the system browser, and only when its address is on `https://checkout.stripe.com`. The account needs a confirmed email. Only Stripe's signed message to the server grants the tokens, not the app. The browser returns through the link `kucedr://credits`, and the app opens **Settings › Account**.
- **Waiting for the payment.** In place of the packs the section shows **Waiting for your payment**, then "{{tokens}} tokens added" with **Done** once the purchase arrives. When it has not arrived after 10 checks it shows **Payment not confirmed yet** with **Check again** and **Back to packs**.
- **Balance and purchases.** **Balance** shows the bought tokens that are left. **Past purchases**, a list that folds open, shows the last 100 purchases with their date and price, marked **Partly refunded** or **Refunded** when the payment was taken back. The section reads the balance and purchases again each time the window gets the focus.

| Pack     | Tokens     | Price, tax included |
| -------- | ---------- | ------------------- |
| `small`  | 3,000,000  | 5.00 EUR            |
| `medium` | 6,500,000  | 10.00 EUR           |
| `large`  | 14,000,000 | 20.00 EUR           |

### Settings › Account

Route `/settings/account`. Signed out, the page shows **Login** and **Activity** only. Signed in, the sections come in this order:

| Section          | Shows                                                                                                                                                                                                                                                             |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Plan & usage** | **Monthly tokens** with "Resets {{date}}", a bar of the share left and "{{remaining}} of {{total}} tokens left"; then **Used this month**, with the month's use split into **Chat**, **Voice**, **Transcription** and **Images** (kinds with no use are left out) |
| **Credits**      | **Balance**, the packs and **Continue to payment**, then **Past purchases**                                                                                                                                                                                       |
| **Activity**     | A calendar heatmap of events per day, counted on the device from the app's own log files, with the ranges **Until today**, **Current year** and **Last year**. It needs no account and sends nothing                                                              |
| **Identity**     | **Status**, **Email**, **Account ID**                                                                                                                                                                                                                             |
| **Session**      | **Sign out**                                                                                                                                                                                                                                                      |

- **Used this month** counts every token used, also those taken from credits. The tokens left are what is left of the monthly allowance alone.
- **Voice** is the month's use less chat, transcription and images, so it covers spoken replies and voice conversations together.

### Where the token figures show

- **Sidebar footer.** The button **Kucedr usage**, shown when signed in. Its tooltip gives the percentage left, the tokens left of the total, the tokens in credits when there are any, and the reset date; a click opens **Settings › Account**. The sidebar footer menu also leads to **Account** and **Usage**, and has **Sign out** when signed in.
- **Chats and tasks.** The usage line under the prompt of a chat, and of a bot's chat, shows "{{amount}} Kucedr tokens" when the chat used a Kucedr model. A background task shows the same in its spend text. These figures are worked out on the device from the cost of the calls, so they can differ slightly from what the server charged.

### Limits

| Limit                                                     | Value                                                   |
| --------------------------------------------------------- | ------------------------------------------------------- |
| Email                                                     | 254 characters                                          |
| Password                                                  | 8 to 1,024 characters                                   |
| Wait for the server when the session is restored at start | 3 seconds, then the saved session is used               |
| Wait for the server at sign-out                           | 5 seconds                                               |
| Reservation before a call                                 | 200,000 tokens                                          |
| Key for a voice conversation                              | Valid for 60 seconds                                    |
| Purchases listed                                          | 100                                                     |
| Checks for a purchase after **Continue to payment**       | Every 3 seconds, at most 10, while the window has focus |

### Not connected

- **Sync.** The account syncs nothing between devices. To carry folders to another computer, use the backup below.
- **Activity ranges.** Log files older than 30 days are removed when the app starts, so the heatmap covers about the last 30 days whatever range is chosen, and **Last year** is normally empty.

## Usage

Guide: [Settings pages](../ui/SETTINGS.md)

**Settings › Usage** (`/settings/usage`) shows what the models cost in the current workspace, in US dollars, for every provider. It is not the count of Kucedr tokens; that one is on **Settings › Account**.

- **Model spend.** The total, with the number of runs whose cost the provider reported and the number estimated from list prices.
- **Monthly summary.** A month to choose and **Export CSV**. For the chosen month it shows the total, one row per model and one row per chat, each with input and output tokens.
- **How a figure was obtained.** Each figure of the summary carries one label: **reported**, **gateway-reported**, **computed**, **your price**, **estimated**, **unknown** or **local model**. A figure also names the calls whose cost is unknown.
- **By month, By provider, By chat.** The cost of each month with its number of runs, and the cost and tokens of each provider and of each chat.
- **Coding agents.** They are billed outside Kucedr. They are listed apart as "{{harness}} (coding agent)" with **billed externally**, and are never added to the spend.
- **Where the figures come from.** The run logs of the workspace's chats, on the device. A cost comes from the provider when it reports one, otherwise from the list prices in the model's manifest or the user's own prices. Estimates leave out batch discounts, tool fees and cache storage.
- **CSV.** The default file name is `kucedr-usage.csv`. One row per month, model, chat and coding agent (`scope` is `month`, `model`, `chat` or `external`), with the columns `month`, `scope`, `name`, `calls`, `unknown_calls`, `input_tokens`, `output_tokens`, `cached_tokens`, `cache_write_tokens`, `reasoning_tokens`, `cost_usd` and `precision`. An unknown cost stays empty.
- **Refresh.** The page reads again when chats change, at most once in 10 seconds.

## Backup

Guide: [Backup](../BACKUP.md)

**Settings › Cloud** (`/settings/cloud`) backs up chosen folders, and every workspace folder when asked, to the user's own Amazon S3 or S3-compatible bucket, by hand or on a schedule, and restores them. It needs no Kucedr account, and nothing goes to Kucedr's servers. The bucket holds the latest copy of each file; there is no history.

### Folders and filters

- **Folders.** **Add folders** picks the folders, at most 32. A folder may not be the root of a drive, two folders may not have the same name, and the protected parts of the app data are refused with "Sensitive application data cannot be included in cloud backup." Removing a folder from the list leaves its backup in the bucket.
- **Include workspaces.** The switch also backs up the folder of every workspace, its excluded folders too, and workspaces added later. These folders do not count towards the 32.
- **Filters.** **Maximum file size (MB)**, where empty or 0 means no limit, and **Exclude patterns**: one regular expression per line, matched against each file's path inside its folder. A file the filters skip is also removed from the backup.
- **What a backup never contains.** Inside the app data folder: settings, provider keys, the account session, the storage connection, sign-ins, logs, terminal and browser data, the files coding agents keep for themselves, and everything of an app except its `data` folder. Symbolic links are skipped everywhere. A restore never writes to these places either.
- **What that means.** A backup of the app data folder carries chats, memory, the Library, skills, plugins and app data. Keys, sign-ins and settings have to be entered again on a new computer.

### Storage service and connection

- **Storage service.** The `STORAGE` script that does the work, chosen on the Cloud page. The bundled one is **Backup S3**. **Configure** opens the script's page, `/settings/scripts/backup-s3` for the bundled one.
- **Connection.** Entered on the script's page: **Name**, **Bucket**, **Region** (`us-east-1` when left as it is), **Endpoint URL** (optional for Amazon S3), **Access key ID**, **Secret access key**, **Backup passphrase** and **Use path-style addressing**. Saving a connection also selects it for the backup.
- **Secrets.** Saving needs the operating system's secure storage; without it: "Secure operating-system storage is unavailable. Storage credentials cannot be saved or opened." The secret key and the passphrase are stored encrypted, and the page never gets them back.

### How a backup runs

- **Buttons.** **Backup**, **Stop** and **Restore**. One operation runs at a time, and only a backup can be stopped. The folders, the filters and the connection cannot be changed while one runs, and the app keeps the computer from going to sleep.
- **What is uploaded.** New and changed files; an unchanged file is skipped. A file that changes while it uploads is uploaded again, up to 3 times.
- **Deletions.** After a complete run of a folder, files that are gone on the computer, or that the filters now skip, are deleted from the bucket. Nothing is deleted when a file of that folder failed, when the folder is empty on the computer, or for a folder under a shared name.
- **Places in the bucket.** Each folder gets a place of its own, `<folder name>~<8 hex characters>/`, so two folders or two computers with the same folder name do not overwrite each other. Folders backed up before that keep the bare `<folder name>/` and are listed under **Backups under a shared name**: they never delete from the bucket until the user chooses **Allow deleting**.
- **Result.** The page reports the counts, for example "Backed up {{count}} files; {{failed}} failed." and "{{count}} files skipped by your size limit or exclude patterns." The last backup that did not fully succeed is shown again after a restart.

### Encryption

- **Passphrase.** Optional, set on the script's page. With one, every file is encrypted on the computer before upload (AES-256-GCM, with a key derived from the passphrase by scrypt), and a stored file cannot be moved to another name in the bucket. File names and sizes stay visible. If the passphrase is lost, the backup cannot be restored.
- **Without a passphrase.** Files are stored readable for anyone who can open the bucket, and files that Kucedr encrypted on disk go up still encrypted, so they can be restored only with this device's keychain. The pages warn about this while no passphrase is saved.
- **Files Kucedr encrypted on disk.** With a passphrase, the bundled script opens them first and encrypts them with the passphrase, so the backup can be restored on another device. A storage script of another plugin gets them as they are on disk.
- **Removing the passphrase.** **Remove the saved passphrase**: later backups are uploaded without encryption. Backups made with the passphrase need it again to be restored.

### Schedule

- **Automatic backups.** **Backup interval** offers **Off**, **Every 15 minutes**, **Every 30 minutes**, **Every hour**, **Every 3 hours**, **Every 6 hours**, **Every 12 hours**, **Every day** (03:00, the default expression `0 3 * * *`), **Every 2 days**, **Every 7 days** and **Custom schedule** with a five-field cron expression in local time. **Next backup** shows the next time.
- **Rules.** Scheduled backups run only while Kucedr is open, and runs do not overlap. A schedule is active only when a service, a connection, at least one folder or **Include workspaces**, and an interval are all set. A time that passes while the computer sleeps or the app is busy starts one backup a minute later.

### Restore

- **Restore.** **Restore**, then the dialog **Restore from backup?** and **Restore files**. Every stored file of each chosen folder is downloaded; a local file of the same name is replaced, and other local files are kept. A restore cannot be stopped, and quitting the app waits for it.
- **Workspaces.** With **Include workspaces** on, the folders of all workspaces are restored, also one whose folder is gone.
- **Which copy.** A folder's own place in the bucket is used. When it is empty and exactly one other place has the folder's name, as on a new computer, that one is used. With several such places nothing is restored for the folder and the error names them.
- **Passphrase.** An encrypted backup with no passphrase saved stops the restore: "This backup is encrypted. Add the backup passphrase in the storage settings to restore it." With a passphrase saved, files that are not encrypted are not restored; to restore an older backup made without a passphrase, remove the saved passphrase first.
- **Plugins, MCP servers and skills.** They can run code, so a restore keeps them aside in `~/.kucedr/storage/restore-hold/`. When they differ from what is installed, a dialog asks, for example "The backup has different plugins.", with **Keep this computer's** (the default) and **Use restored**. A choice cut short by a crash or by quitting is finished at the next start.
- **Afterwards.** Restored files are encrypted on disk again when **Encrypt data on this device** is on, and the plugin list is read again.

### Limits

| Limit                                                                     | Value                                                                                                         |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Chosen folders                                                            | 32; workspace folders from the switch do not count                                                            |
| Exclude patterns                                                          | 100, each at most 500 characters                                                                              |
| Backup passphrase                                                         | 8 to 1,024 characters                                                                                         |
| Connection fields                                                         | Name 200, endpoint 2,048, region 128, bucket 255, access key ID 1,024 and secret access key 16,384 characters |
| Operations at a time                                                      | One                                                                                                           |
| Uploads of a file that keeps changing                                     | 3                                                                                                             |
| Upload parts                                                              | At least 8 MiB each, two at a time                                                                            |
| Deletions in the bucket                                                   | In batches of 1,000 files                                                                                     |
| Time to connect to the storage service, and to wait on an open connection | 10 seconds, 60 seconds                                                                                        |
| Delay of a missed scheduled backup                                        | 60 seconds                                                                                                    |

### Not connected

- **No sync and no history.** The Cloud page is a backup with restore. Files are not synchronised between devices, and older versions of a file are not kept. Code for file version sync through Kucedr's servers is in the repository but is not started; see [STORAGE_SYNC.md](../STORAGE_SYNC.md).
- **One connection.** The interface edits one saved connection, the selected one, and has no control to remove a saved connection.
- **Restore at first start.** The start window has no restore step. Restore is on **Settings › Cloud** only.
- **While Kucedr is closed.** Nothing is backed up, also not on a schedule.
