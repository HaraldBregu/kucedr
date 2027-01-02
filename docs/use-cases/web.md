# Web use cases

These are three different tools. **Search** (`search_web`) returns result metadata from a search service such as Brave or Tavily; **fetch** (`fetch_web_page`) extracts text from a known public URL; **browser** (`use_web_browser`) works in the browser beside the chat, in the same tabs you see. The assistant loads the browser tool when it needs it, and that loading step is not shown in tool activity. See [Tools](../TOOLS.md) and [Browser](../BROWSER.md).

## Search with a configured search engine

1. Install a search plugin such as Brave or Tavily in **Settings › Plugins** and save its **API key** in **Settings › Services**. The assistant has no search tool until a service is **Configured**.
2. Send: “Use web search to find the official documentation for the latest stable release of `<PUBLIC_PROJECT>`. Return the result titles and URLs, then tell me which is the official source.”

**Pass:** Tool activity shows `search_web` as **Search web** and results with titles, URLs, and descriptions: five unless the request asks for another number, at most 20. A chat model's unaided answer does not pass this test.

## Extract a known page (basic scraping)

1. Choose a public, static HTML or JSON URL that you control or can reuse for testing.
2. Send: “Fetch `<PUBLIC_URL>` with `fetch_web_page`. Extract its page title or one known field, quote a short matching fragment, and report the final URL. Do not use search results as the page content.”

**Pass:** Tool activity shows `fetch_web_page` as **Fetch web page**; the returned URL, status, and extracted text support the answer. This fetcher strips HTML tags and cuts the text at 20,000 characters unless the request asks for another length. It follows at most three redirects, reads at most 1,000,000 bytes, gives up after 30 seconds, takes only text types such as HTML, JSON and XML, and refuses local network and onion addresses. It does not execute page JavaScript or crawl a site, and it goes over the normal network even when the workspace's browser tabs use Tor, a proxy or a VPN.

## Navigate an interactive page

1. Choose a public test page with a harmless button, search field, or navigation link.
2. Send: “Use the web browser to open `<PUBLIC_URL>`, take a page snapshot, click `<HARMLESS_CONTROL>`, and tell me what changed. Do not submit personal data.”
3. Repeat the request and choose **Stop the assistant** in the browser toolbar while it works.

**Pass:** Tool activity shows `use_web_browser` as **Use web browser** with open or navigation, a snapshot, and an interaction. The page is visible in the browser beside the chat, with a frame around it while the assistant acts in the tab, and the answer describes the observed state after the action. **Stop the assistant** ends the reply and leaves the page as it is. Close the test tab afterward.

## Ask about the page beside the chat

1. Type `/` in the prompt, choose **Browser** under **Apps**, and open `<PUBLIC_URL>` from **Search or enter an address**.
2. Send: “Summarize the page open in the browser in two sentences and quote one short fragment.”

**Pass:** Tool activity shows a **Use web browser** snapshot without a new tab, and the quoted fragment is on the page. Close the test tab afterward.

## Work with tabs

1. Open the browser as above with one public page, choose **New tab** (+), and open a second public page.
2. Right-click the first tab and choose **Duplicate tab**, then choose **Pin tab** on the duplicate.
3. Close the second tab, then right-click a tab and choose **Reopen closed tab**.
4. Choose **New private, Tor or proxy tab**, then **New private tab**.
5. Choose **Hide browser**, then **Show browser** at the top right of the chat.

**Pass:** Each page has its own tab. The pinned tab comes first, shows only its icon, and has no close button; **Unpin tab** restores it. The closed tab comes back at its place. The empty private tab says that no logins, history, or cookies are kept. **Hide browser** keeps the tabs, and **Show browser** brings them back. Closing the last tab closes the browser.

## Download a file

1. In a normal tab, open a public page that offers a small harmless file and click its download link.
2. Choose **Download** in the bar under the toolbar.
3. Choose **Show in folder**, then open **Downloads** in the toolbar.

**Pass:** The bar asks **Download … from …?**, and nothing reaches your Downloads folder before you agree. After **Download** the bar shows the progress and then **Saved … to Downloads.** **Show in folder** shows the file in the file manager, and the **Downloads** button lists it. **Cancel download**, the X in the bar, in place of **Download** cancels it. The assistant cannot agree to a download for you. Delete the file afterward.

## Move the browser into a window of its own

1. With a tab open beside the chat, choose **Open in a new window** in the browser toolbar.
2. In the main window, choose **Show browser** at the top right of the chat.
3. In the browser window, choose **Move back beside the chat**, or close that window.

**Pass:** The browser leaves the chat page and its tabs show in a window of their own. **Show browser** brings that window to the front. After step 3 the same tabs are beside the chat again with their pages as they were. A workspace has one such window.

## Let the assistant sign in with a saved password

1. In **Settings › Browser**, open **Passwords** (`/settings/browser/passwords`), choose **Add password**, and save the **Site**, **Username**, and **Password** of a disposable test account on an `https` site.
2. Open the sign-in page of that site in a normal tab beside the chat.
3. Send: “Sign in on the page open in the browser with my saved login.” Choose **Deny** on the permission card.
4. Send the request again and choose **Allow once**.

**Pass:** Tool activity shows **Use web browser** with the action `sign_in`. The card names the site and the user name before anything is filled, and this call asks every time. After **Deny** the form stays empty. After **Allow once** Kucedr puts the user name and the password into the page; the step's output holds the user name only, never the password. The assistant can then submit the form. In a private, Tor, proxy or VPN tab the call is refused. When a primary password locks the saved passwords, the browser asks you for it before it fills. Delete the saved password afterward.
