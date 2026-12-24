# Web use cases

These are three different tools. **Search** returns result metadata from a search service such as Brave or Tavily; **fetch** extracts text from a known public URL; **browser** interacts with a page in the browser pane beside the chat. See [built-in tools](../FEATURES.md#built-in-tools).

## Search with a configured search engine

1. Install the Brave or Tavily plugin in **Settings → Plugins** and save its **API key** in **Settings → Services**. The assistant has no search tool until a service is **Configured**.
2. Send: “Use web search to find the official documentation for the latest stable release of `<PUBLIC_PROJECT>`. Return the result titles and URLs, then tell me which is the official source.”

**Pass:** Tool activity shows `search_web` as **Search web** and results with titles, URLs, and descriptions. A chat model's unaided answer does not pass this test.

## Extract a known page (basic scraping)

1. Choose a public, static HTML or JSON URL that you control or can reuse for testing.
2. Send: “Fetch `<PUBLIC_URL>` with `fetch_web_page`. Extract its page title or one known field, quote a short matching fragment, and report the final URL. Do not use search results as the page content.”

**Pass:** Tool activity shows `fetch_web_page` as **Fetch web page**; the returned URL, status, and extracted text support the answer. This fetcher strips HTML tags and truncates long text. It does not execute page JavaScript or crawl a site.

## Navigate an interactive page

1. Choose a public test page with a harmless button, search field, or navigation link.
2. Send: “Use the web browser to open `<PUBLIC_URL>`, take a page snapshot, click `<HARMLESS_CONTROL>`, and tell me what changed. Do not submit personal data.”

**Pass:** Tool activity shows `use_web_browser` as **Use web browser** with open or navigation, a snapshot, and an interaction. The page is visible in the browser pane, and the answer describes the observed state after the action. Close the test tab afterward.

## Ask about the page beside the chat

1. Type `/` in the composer, choose **Browser**, and open `<PUBLIC_URL>` in the pane.
2. Send: “Summarize the page open in the browser in two sentences and quote one short fragment.”

**Pass:** Tool activity shows a **Use web browser** snapshot without a new tab, and the quoted fragment is on the page. Close the test tab afterward.
