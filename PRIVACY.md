# Harpoon privacy

Short version: Harpoon keeps everything on your computer, only **reads** from HubSpot, and only sends data to the Slack channel you choose.

## What Harpoon stores, and where

Everything is kept in your own Chrome (`chrome.storage`), on your own computer:

- your HubSpot service key (or private app access token)
- the link Slack gives Harpoon for posting in the channel you picked, plus that channel's and workspace's name
- your list of target accounts (company names and HubSpot IDs)
- in manual mode: the status, owner, deal value and deal stage you type in for each company
- a copy of the latest data it read from HubSpot (including the names of account owners), so the board opens quickly
- your settings (schedule, hot and cold rules, Slack member IDs, look)

There's no Harpoon server and no Harpoon account. Nothing is sent to the maker of Harpoon.

## Who Harpoon talks to

| Where | Why |
|---|---|
| `api.hubapi.com` (HubSpot) | Reads your target companies, their owners, deals, and the emails, calls and meetings logged on them. Read-only: it never creates, changes or deletes anything. It counts emails but never reads what they say. |
| `hooks.slack.com` (Slack) | Posts the notification to the one channel you connected, only when you press Share to Slack or on the schedule you set. |
| `slack.com` | Only when you press **Add to Slack**: opens Slack's own Allow page, then swaps Slack's one-off answer for your channel's link. Harpoon asks only for permission to post in that channel and can't read messages. |
| `fonts.googleapis.com` / `fonts.gstatic.com` (Google Fonts) | Loads the two typefaces the board uses (Fredoka and Inter). |
| `georgepohl2-design.github.io` | When someone clicks "Open the board in Harpoon" in Slack, and as the page Slack sends you back to after you press Allow. Slack also loads the small whale pictures in the message from here. |

## No tracking

No analytics, no ads, no cookies, no selling or sharing of data.

Harpoon only uses this data to show your board and send your Slack messages. Its use of information follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements.

## Removing your data

- In Harpoon, open **Settings → Disconnect** to delete the HubSpot key and the saved HubSpot data.
- Removing the extension from `chrome://extensions` deletes everything Harpoon stored.
- To cut Harpoon off from HubSpot or Slack at the source, delete the service key (or private app) in HubSpot or remove the Harpoon app in Slack.
