# Harpoon privacy

Short version: Harpoon keeps your data in your own browser, only **reads** from HubSpot, and only posts to the Slack channel you choose. If you choose to link Claude, a scrambled copy of your board is kept online for it to read.

Last updated: 31 December 2026

## What Harpoon stores, and where

Everything is kept in your own Chrome (`chrome.storage`), on your own computer:

- your HubSpot sign-in (or your HubSpot key, if you pasted one)
- the link Slack gives Harpoon for posting in the channel you picked, plus the names of that channel and workspace
- your list of target companies
- in manual mode: the status, owner, deal value and stage you type in
- a copy of the latest data read from HubSpot, including the names of teammates working on your companies, their job titles, and the first name and last initial of contacts who were recently active, so the board opens quickly
- the reasons and notes you type in for deals won and lost, with the name you give. If Slack is connected, they're also posted in your channel
- your settings, including any names, work emails and job titles you type in for your crew
- if you link Claude: the key to that link, and any notes Claude leaves on your companies

There's no Harpoon account. The one thing kept online is a copy of your board for Claude, and only if you link it (see the table). It sits in the Harpoon maker's Cloudflare account, scrambled, without the key that opens it.

## Who Harpoon talks to

| Where | Why |
|---|---|
| api.hubapi.com (HubSpot) | Reads your target companies, their owners and deals, the emails, calls and meetings logged on them, and recent marketing activity by their contacts. It also looks up your teammates' job titles by their email address, to choose their picture on the board. Read-only: it never creates, changes or deletes anything. It counts emails but never reads what they say. |
| harpoon-signin.georgepohl2.workers.dev (Harpoon's sign-in helper) | Only when you connect HubSpot, and when that sign-in is renewed. HubSpot requires a secret that can't safely live inside a Chrome extension, so this small helper adds it and passes HubSpot's answer back to you. Your sign-in passes through it, but it doesn't store or log it, and it never sees your companies or deals. |
| harpoon-claude.georgepohl2.workers.dev (Harpoon's link to Claude) | Only if you link Claude. Claude can't see into your Chrome, so a copy of your board is kept here for it to read: your companies, who's working on them, deals, activity (with contacts' first name and last initial) and the reasons and notes for deals won and lost. Never your sign-ins, emails or Slack details. The copy is scrambled, and the key to it isn't kept with it. It's deleted when you press Disconnect, or after 30 days without use. When you ask Claude something, Anthropic handles your chat under its own terms. |
| claude.ai (Anthropic) | Opens when you press Link Claude, so you can add Harpoon there. |
| hubspot-logos.com (HubSpot) | Loads the logos HubSpot has found for your companies, tidies them up and keeps a small copy in your Chrome, so they show beside the names. A logo you add yourself stays in your Chrome too. |
| hooks.slack.com (Slack) | Posts messages to the one channel you connected: when you press send, or for the automatic messages you leave switched on. |
| slack.com | Only when you press Add to Slack, to finish the sign-in. Harpoon can post in that one channel and can't read messages. If you also ask it to match your crew, it looks up teammates' work emails to find who to tag, and nothing else about them. |
| fonts.googleapis.com and fonts.gstatic.com (Google Fonts) | Loads the two typefaces Harpoon uses. |
| georgepohl2-design.github.io (Harpoon's website) | The page HubSpot and Slack send you back to after you approve, and the page behind "Open Harpoon" in Slack. Slack also loads the pictures in the messages from here. |

## No tracking

No analytics, no ads, no cookies, and no selling or sharing of data. Harpoon only uses this data to show your board, send your Slack messages and, if you link it, answer your questions in Claude. It follows the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements.

## Removing your data

- In Harpoon, open **Settings** and press **Disconnect** to delete the HubSpot sign-in (or key) and the saved HubSpot data.
- To unlink Claude, open **Settings**, then **Claude**, and press **Disconnect**. The online copy is deleted straight away. Then remove Harpoon from your connectors in Claude.
- Removing Harpoon from `chrome://extensions` deletes everything it stored in Chrome. If Claude is linked, disconnect it first; otherwise the online copy goes after 30 days without use.
- To cut it off at the source, uninstall Harpoon from your connected apps in HubSpot (or delete the key), or remove it in Slack.
