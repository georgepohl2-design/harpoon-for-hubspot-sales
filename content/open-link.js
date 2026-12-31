// Runs only on Harpoon's own "open" page. Three ways to get here:
// 1. the link in a Slack message: open your board and close this tab.
// 2. back from "Add to Slack" or 3. "Connect HubSpot": hand the one-off answer to Harpoon, which finishes connecting.
const q = new URLSearchParams(location.search);
if (q.has('state') && (q.has('code') || q.has('error'))) {
  history.replaceState(null, '', location.pathname); // don't leave the answer in the address bar
  chrome.runtime.sendMessage({ type: q.get('state').startsWith('hs-') ? 'hubspot-answer' : 'slack-answer', code: q.get('code'), state: q.get('state'), error: q.get('error') });
} else {
  chrome.runtime.sendMessage({ type: 'open-board' });
}
