# Harpoon

![Harpoon: a free Chrome extension for sales and marketing teams to help close their most important companies (whales). Built for teams using HubSpot, Slack and Claude](docs/cover.png)

### All hands on deck! 🐋

**A free Chrome extension for sales and marketing teams to help close their most important companies (whales). Built for teams using HubSpot, Slack and Claude.**

**Your top accounts on one board. A Slack nudge that gets sales on them.**

- **See every hunt at a glance:** your whales ranked from #1, the most important, green for won, amber for being contacted, red for nobody's on it.
- **Brief the crew in Slack:** a daily hunt on weekday mornings, a regular crew status, and a celebration when a deal is won.
- **Put it on the office TV,** so the whole team can see it all day.

**Free.** A Chrome extension that reads from HubSpot (or works with no CRM at all), for a whole sales team or for one rep hunting their own whales. **[Try the demo in your browser →](https://georgepohl2-design.github.io/harpoon-for-hubspot-sales/board.html)** (made-up companies, nothing to install).

🚀 **Coming soon to the Chrome Web Store.** Until then, [install it yourself in about 5 minutes](#install-it-no-coding-needed-about-5-minutes).

---

## The problem

In B2B, you already know your prey. It's the short list of companies you most want to win: your whales. Grab your harpoon.

(The fancy name is **account-based marketing**, or ABM: pick the accounts first, then aim sales and marketing at them together. ITSMA, a B2B services marketing association, coined the term in 2003–04, and big consulting firms such as Accenture were early adopters. Marketers who use it consistently rank it among the best-returning things they do.)

The trouble is keeping the hunt going. The target list lives in a spreadsheet or a HubSpot view nobody opens. Accounts sit untouched for months because nobody owns them. Others go cold after one email. Leaders only find out at the quarterly review.

I've built this by hand in past jobs: target-account visit alerts, red/amber/green follow-up rules, Slack lead cards. **Harpoon puts it in one place.** It shows every target account on one board, marks which ones nobody is working, and keeps the team posted in Slack.

**The job it does:** alert the commercial team, mostly sales, so they get on it.

## Why it's so simple

There are plenty of complicated ABM tools out there. The way I see it, you only need a very simple board that tells you:

- **Which company matters most** right now
- **Who's responsible** for each one
- **What stage the deal is in**
- **Which ones are going 🔥 hot, and which are going 🥶 cold**

Ideally it's linked to your CRM, so nobody has to keep it up to date by hand. Then you need just two more things:

1. **Slack updates,** so the commercial team stays in the loop.
2. **The big screen,** so you see it every morning as you walk into the office.

That's Harpoon. Nothing more.

## Who it's for

**Teams.** Founders, CROs, sales leaders, heads of marketing, commercial directors: anyone who runs a commercial team and needs to know, without opening ten HubSpot reports, whether the team is working the accounts that matter.

**Just you.** SDRs, BDRs, account executives and BD people working their own list of target accounts. Pick **Just me** when you set up, and Harpoon becomes your own board and your own weekly Slack recap: your whales, who you've contacted, your open pipeline and what you've won. Send the recap to yourself or to a channel your sales manager or CRO reads, copy it into an email, or bring the board up in your 1:1 or pipeline meeting. It shows, in one look, that you're on top of your accounts.

Simple enough that someone new to ABM gets it in a minute.

**It's free.** No account to sign up for.

## What it does

### 🐋 The board

Click the whale in Chrome's toolbar and the board opens in its own full-size tab: five tiles across on a 13-inch laptop, more on a bigger screen.

| Colour | Means |
|---|---|
| 🟢 **Won** | The company is a customer, or has a closed-won deal. |
| 🟠 **Being contacted** | Someone owns it and has logged at least one email, call or meeting. |
| 🔴 **Not contacted** | 😱 Nobody owns it, or 😳 someone owns it but nothing is logged yet. |
| 🌊 **Lost** | Its last deal was lost, and nobody has gone back to it yet. |
| ⚪ **Not linked** | You typed it in but it isn't matched to a HubSpot company yet. |

On each tile: ✉️ emails, 📞 calls and 🤝 meetings logged, the deal stage, and who's working it. **🔥 Hot** means lots of recent contact; **🥶 Getting cold** means no touch for weeks. You choose the numbers in Settings.

- **Hover a tile** for the detail: emails, calls, meetings, last touch, owner, deal value, lifecycle stage, a deal-stage progress strip, and the latest touches from HubSpot.
- **Click a tile** to open that company in HubSpot.
- **🧭 Ship's log:** the newest emails, calls and meetings across all your target accounts.
- **Ranked by priority:** every whale has a number, and #1 is the one you want most. You can see the ranking without reading a number: #1 gets the biggest tile and a 🐋 Moby Dick badge (your Moby Dick: the one you most want to land), the top row is a touch bigger than the second, and the second a touch bigger than the rest. Drag a tile to re-rank, or type a new number in list view. Or sort A–Z.
- Stats across the top: how many whales you're hunting, won and contacted percentages, open pipeline, won revenue. Hover any of them to see which whales are in it, and click for the full list. Hover a colour on the whales bar to count them: 🎯 harpooned (won), 🔭 being hunted (being contacted), 👀 not spotted yet (not contacted), 🌊 got away (lost) and 🗺️ off the map (not linked to HubSpot).
- Filter by colour, 🔥 or 🥶, search, or switch to a list view.
- **What changed:** the red number on the toolbar whale is how many whales have changed since you last looked. Each one gets a tag on its tile: **🏆 Deal won!**, **🌊 Got away**, **👋 First contact**, **🔥 Heating up**, **🥶 Getting cold** or **Moved to Proposal** (whatever the new deal stage is). The hover card says what it was before. A won deal gets the full celebration: a harpoon strikes the tile and the confetti flies. Hover the tile and it's marked as seen, or press **Mark all seen**. Harpoon checks HubSpot once an hour while Chrome is open, and doesn't count whales you've just added.

![What changed: tiles tagged Deal won, Heating up, Got away, Getting cold and Moved to Negotiation](docs/alerts.png)

### 🌊 Wins and losses

Press **Won** or **Lost** at the top of the board to see every closed deal on your whales, and why each one went the way it did: your win rate, the most common reasons, and the full log.

- **Harpoon looks in HubSpot first,** in the **Closed Won Reason** and **Closed Lost Reason** fields.
- **If they're empty, it asks the deal's owner.** The Slack message asks them, and so does Harpoon the next time they open the board. It takes one click, plus a few words if they like. It only asks about deals closed in the last 30 days.
- **The whole crew sees the answer in Slack.** To put it on everyone's boards too, press **Copy to HubSpot** and paste it into the deal. Harpoon can't do that part for you, because it never changes anything in HubSpot.
- **Anyone can add to a reason.** Press **+ Add to this** in the log. Your name goes next to what you added.
- **Hover a won or lost whale** to read the reason.

**100 whales is the max, but we recommend starting with 20.** Need more than 100? That's trawling, not harpooning. (Try adding number 101.)

**Hover the Harpoon logo** at the top of the board and watch what happens. Keep an eye on the waves along the top, too.

### 🏴‍☠️ Meet the crew

Everyone working a whale gets a small face beside their name, so you can scan the board and see who's on what. It names the people actually logging the emails, calls and meetings, not just the account owner.

![The Harpoon crew: six faces each for Captain, First Mate, Navigator, Crewmate and Lookout](docs/crew.png)

- **The job title picks the pirate, automatically.** Harpoon looks for the person's title on their HubSpot contact record and dresses them to match: a head of sales gets the captain's hat, an SDR gets the lookout's headband.
- **No title in HubSpot?** You'll see their initials. Type a title in **⚙️ Settings**, under **Your crew**, and they get their face. You can change anyone's title there too. It only changes on your board, never in HubSpot.
- **Want a different face?** Click the picture in Settings and choose. The outfit always follows the title, and Harpoon never guesses what someone looks like from their name.

### 🎯 Adding your target accounts

Paste company names or websites (most important first), upload a CSV (a `Company name` column and an optional `Domain` column), or pull in every company already ticked "Target account" in HubSpot. Harpoon finds each one in HubSpot (website first, then name) and asks you to pick when two companies look alike.

### 🔔 Slack messages

There are four, and you choose which ones go out:

- **Daily hunt:** every weekday, the hot whales, the ones in pursuit and the ones getting away, with who's on each. If nothing's going on, nothing is sent.
- **Crew status:** the whole list in numbers, weekly, every two weeks or monthly.
- **Deal won:** a celebration within a minute or two, naming the people who landed it and what won it.
- **Deal lost:** which whale got away, what it was worth and why, within a minute or two.

![The daily hunt in Slack: hot whales, whales in pursuit and whales getting away, with who's on each](docs/slack.png)

Press **Share** to switch each one on or off, see what it looks like and change when it goes out. Or press **Send to Slack now**. In **Just me** mode they're written for one person, with no names or @-mentions.

### 💬 Link your Claude (if you want to)

Ask about your whales in your own Claude chat: who's going cold, what your wins have in common. Claude can also add whales and leave notes on them, when you ask it to. It can't change anything in HubSpot or post in Slack.

Press **Link Claude** in the welcome steps or in Settings, then **Add**, **Connect** and **Allow** in Claude. While it's linked, a scrambled copy of your board is kept online for Claude to read. Press **Disconnect** and it's deleted. On a company Claude plan, an owner may need to add Harpoon first.

### 📸 Snapshot image

Under **Share**, then **Crew status**: one tidy picture of the hunt, with your whales, how many you've contacted, what you've won, your open pipeline and your top five. Copy it or download it for your 1:1, your sales manager or CRO, or a LinkedIn post. Tick **Hide company names** before posting in public, and your top five become Whale #1 to #5.

![The snapshot image: whales to hunt, contacted, won, open pipeline and the top five](docs/snapshot.png)

### ✏️ No CRM? Go manual

No HubSpot, or not allowed to connect it? Click **No CRM? Do it manually** when you set up (or pick **Manual, no CRM** in Settings). Add your whales as usual, then **click any whale** to set its:

- **Status:** 🎯 Won, 🔥 Hot (you're talking to them a lot), 🔭 Being contacted, 🥶 Getting cold (you've been in touch, but they've gone quiet), 👀 Not contacted or 🌊 Lost
- **Owner:** the person responsible for it (leave it blank if nobody is)
- **Deal value:** it adds up into Open pipeline, and into Won revenue once it's won
- **Deal stage:** these start as HubSpot's default sales pipeline (Appointment scheduled, Qualified to buy, Presentation scheduled, Decision maker bought-in, Contract sent), so your board lines up if you connect HubSpot later. Change them in Settings to match how your team sells.

Everything else works the same: the colours, ranking, Share, the snapshot, the Slack notification and the TV mode. Mark a whale 🎯 Won and you still get the confetti. Mark one 🌊 Lost and Harpoon asks you why. Without a CRM there are no emails, calls or meetings to read, so there's no ship's log: you say what's 🔥 hot and 🥶 getting cold yourself. Switch back to HubSpot any time: each side keeps its own list.

### 🍾 Help and feedback

At the bottom of the board, and in Settings under **Help and feedback**: tell us what you think, or report a leak in the hull. Both open a short form on GitHub, so you can see the reply.

### 📺 Big screen

Press **📺 Big screen** for TV mode: full screen, big text, no buttons, refreshing itself every 10 minutes. Then cast the tab to the office TV. Steps below.

## Install it (no coding needed, about 5 minutes)

🚀 **Coming soon to the Chrome Web Store.** Until then, you load it yourself. It's easier than it sounds.

1. **Download it.** On this page, click the green **Code** button, then **Download ZIP**.
2. **Unzip it.** Double-click the downloaded file. You'll get a folder called `harpoon-for-hubspot-sales-main`.
3. **Open Chrome's extensions page.** Type `chrome://extensions` in the address bar and press Enter.
4. **Turn on Developer mode** with the switch in the top-right corner.
5. **Click "Load unpacked"** (top left) and choose the `harpoon-for-hubspot-sales-main` folder.
6. **Pin the whale.** Click the puzzle-piece icon next to the address bar, then the pin next to **Harpoon**.
7. **Click the whale.** The board opens in demo mode with 8 made-up whales, Whale A to Whale H, plus four welcome steps to get you set up: connect HubSpot, set up Slack, link Claude if you use it, and add your whales. Have a play.

To update later, download the ZIP again, replace the folder, and press ↻ on the Harpoon card in `chrome://extensions`.

## Connect HubSpot (read-only, a few clicks)

Harpoon only ever **reads** from HubSpot. It never creates, changes or deletes anything, and it never reads what an email says.

1. Press **Connect HubSpot** in the welcome steps (or in **⚙️ Settings**, under **Connections**).
2. Pick your HubSpot account, check what Harpoon can read, and approve it.
3. You come straight back to your board. Press **+ Add accounts** and load your whales.

**Seeing a warning about an unverified app?** HubSpot shows it for apps it hasn't reviewed yet, and Harpoon is new. The [set-up guide](https://georgepohl2-design.github.io/harpoon-for-hubspot-sales/guide/) lists exactly what it reads. If HubSpot says you can't connect apps, ask your HubSpot admin.

<details>
<summary>Rather use a key? (about 5 minutes, needs a HubSpot Super Admin)</summary>

1. In HubSpot, open **Settings** (the cog) → **Integrations** → **Service Keys**. Not there? Try **Development** → **Keys** → **Service keys**.
2. Press **Create service key** and call it **Harpoon**.
3. Press **Add new scope** and tick these five, all **Read**:
   - `crm.objects.companies.read`
   - `crm.objects.deals.read`
   - `crm.objects.owners.read`
   - `crm.objects.contacts.read` (calls, meetings, marketing activity and job titles)
   - `sales-email-read` (when emails were sent, never what they say)
4. Press **Create** and copy the key.
5. In Harpoon, open **⚙️ Settings**, then **Connections** and **HubSpot**. Press **Use a key instead**, paste it and press **Test & connect**.

</details>

## Connect Slack (a few clicks)

1. Press **Add to Slack** in the welcome steps (or in **⚙️ Settings**, under **Connections**).
2. Slack opens. Pick the channel and press **Allow**.
3. Done. Harpoon says ahoy in the channel. Untick any messages you don't want, or change them later under **Share**.

Harpoon can only post in the channel you pick. It can't read your messages. If your company only lets admins add Slack apps, Slack will offer to send them a request.

<details>
<summary>Button not working? Use a webhook link instead (about 3 minutes)</summary>

1. Go to **api.slack.com/apps**, click **Create an App** (or **Create New App**) and choose **Pick features**. Call it **Harpoon** and pick your workspace.
2. Skip the next two steps with **Continue**, then click **Create** and **Create Anyway**. Harpoon needs no extra permissions.
3. Open **Incoming Webhooks**, switch it on, and click **Add New Webhook**.
4. Pick the channel (for example `#target-accounts`) and click **Allow**.
5. Copy the webhook link (it starts with `https://hooks.slack.com/`).
6. In Harpoon, open **⚙️ Settings**, then **Connections** and **Slack**. Open **Button not working?**, paste it and press **Save & send test message**.

</details>

**To really @-mention people:** in Slack, click a person's name → **⋮** → **Copy member ID**, and paste it next to their name in Settings, under **Your crew**. Without it, Harpoon just writes their name.

**Good to know:** the schedule runs inside Chrome, so it only goes out while Chrome is open on that computer. If Chrome was closed at the scheduled time, it goes out as soon as Chrome next opens.

## Put it on the office TV

1. Press **📺 Big screen**, then **Start TV mode**.
2. In Chrome, click the **⋮** menu (top right) → **Cast, save and share** → **Cast…**, and pick your TV. This works with TVs that have Chromecast or Google TV built in, or with a Chromecast plugged in.
3. Or skip casting: plug a spare laptop or a mini PC into the TV with an HDMI cable, install Harpoon there, and start TV mode.

Casting streams from the computer you cast from, so that computer has to stay on, awake and online, with Chrome open. For a screen that's always on, use a spare laptop or a mini PC that lives by the TV, and set it never to sleep. Press **Esc** to leave TV mode.

## How it works

```mermaid
flowchart LR
    A[Your HubSpot<br>companies, owners, deals,<br>emails, calls, meetings,<br>job titles] -->|read-only| B[Harpoon in your Chrome]
    L[Your list of<br>target accounts] --> B
    B --> C[The board<br>green / amber / red]
    B -->|daily hunt, crew status, wins,<br>or when you press Share| D[Your team's Slack channel]
    C -->|Cast or HDMI| E[The office TV]
    D -->|Open Harpoon| C
    B <-->|only if you link it| F[Your Claude chat]
```

- Your board runs in your own Chrome, with no Harpoon account to sign up for. A small helper is used only to sign in to HubSpot. It doesn't store your sign-in or see your companies.
- Your HubSpot sign-in, your Slack link and your list stay on your computer. If you link Claude, a scrambled copy of your board is kept online for it to read (see [PRIVACY.md](PRIVACY.md)).
- Tile colours follow four simple rules (the table above). Deal stage names come from your own HubSpot pipeline.

## Roadmap

- Notifications that go out even when your laptop is shut (needs a small server).
- A **"why now?"** line per account, written by AI from its recent activity.
- The Chrome Web Store, for one-click installs.

## Licence

© 2026 georgepohl2-design. **All rights reserved.** You're welcome to read the code and install Harpoon for your own use, but please don't copy, modify or republish it. See [LICENSE](LICENSE).

All companies and people in the demo are made up.

---

Harpoon is an independent project. It is not made or endorsed by HubSpot, Slack or Anthropic.
