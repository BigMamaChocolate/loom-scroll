<p align="center"><img src="https://raw.githubusercontent.com/BigMamaChocolate/loom-scroll-media/main/logo.png" alt="Loom-Scroll" width="120"></p>

# Loom-Scroll

A Home page for your vault: find a note or park a thought from one box, then scroll a feed of moments, pictures and clips from your own notes. Everything stays as plain Markdown files, on desktop and on your phone.

<video controls muted playsinline src="https://raw.githubusercontent.com/BigMamaChocolate/loom-scroll-media/main/loom-scroll.mp4"></video>

## What you get

### The Hero

Home opens on the time, a greeting and one box. Type to find a note, or park a thought: it is saved first, and nothing is asked of you until after.

![The Hero: clock, greeting and the one box](https://raw.githubusercontent.com/BigMamaChocolate/loom-scroll-media/main/hero.png)

### Headlines

One row for what matters most right now: your next event, your next task, and the thought you left open.

![The Headlines row](https://raw.githubusercontent.com/BigMamaChocolate/loom-scroll-media/main/headlines.png)

### Media cards

Screenshots, photos, clips, voice notes, links and YouTube likes from your phone become cards with their picture, ready for a thought.

![Media cards with pictures](https://raw.githubusercontent.com/BigMamaChocolate/loom-scroll-media/main/media-cards.png)

### A feed that keeps scrolling

Under the headlines, row after row of cards surfaces moments from your own notes: things you left open, notes that went quiet, questions, quotes, people and more.

![The scrolling feed](https://raw.githubusercontent.com/BigMamaChocolate/loom-scroll-media/main/feed.png)

### On your phone

The same Home, built for one hand: capture on the go and scroll the same feed.

<p>
<img src="https://raw.githubusercontent.com/BigMamaChocolate/loom-scroll-media/main/phone-hero.png" alt="Home on a phone" width="24%">
<img src="https://raw.githubusercontent.com/BigMamaChocolate/loom-scroll-media/main/phone-headlines.png" alt="Headlines on a phone" width="24%">
<img src="https://raw.githubusercontent.com/BigMamaChocolate/loom-scroll-media/main/phone-media.png" alt="A media card on a phone" width="24%">
<img src="https://raw.githubusercontent.com/BigMamaChocolate/loom-scroll-media/main/phone-feed.png" alt="The feed on a phone" width="24%">
</p>

### Ten looks

Six dark and four light, from oxblood on black to graphite on pale marble. Pick one, or let it follow Obsidian's light and dark mode.

![Five of the ten looks](https://raw.githubusercontent.com/BigMamaChocolate/loom-scroll-media/main/looks.jpg)

This is a plugin for Obsidian. It needs Obsidian 1.6.5 or newer and works on desktop and on phones.

## Getting started

1. Install the plugin and turn it on under Settings, Community plugins.
2. Run the command "Open Home". Home opens in a tab.
3. Type or paste a thought into the box. It is saved first; nothing is asked of you until after.

Everything else is optional. Settings, Loom, lets you change the cards Home shows, its look, tags, calendars, pictures and the AI.

Commands the plugin adds include: Open Home, Refresh calendar, Review new likes, Import old likes (Takeout), Bring in screenshots now, Sort old screenshots, Sorting check, Tag notes by topic, New Scratch note, Bullets (into Scratch), Show the start card, and several "Undo last ..." commands.

## AI is optional

A fresh vault starts with the AI **Off**. Nothing is sent to any AI while it is Off. A vault that already had Loom data when this version first ran starts on **On this PC (Ollama)** on a computer; a phone always starts Off.

Pick the AI in Loom's settings (the AI section). The choices are:

- **Off**: no AI. Home, Scratch, capture and everything that needs no AI keep working.
- **On this PC (Ollama)**: uses Ollama running on your own computer at `http://127.0.0.1:11434`. Notes never leave the computer. Not listed on phones, because Ollama cannot run there.
- **Anthropic**: uses your own Anthropic API key. Note text is sent to Anthropic while this is chosen.
- **Other**: any service that speaks the same chat protocol as OpenAI's API. You type its address, a key and a model name. Note text is sent to that address while this is chosen.

What an AI is used for: answering questions about your notes, filing notes from the inbox folder into separate idea notes, guessing what a screenshot is (the screenshot picture is sent too), suggesting topics and card labels, and summarising web clippings. Search by meaning (embeddings) always runs through Ollama on your computer when the AI is not Off, whichever choice you made; where Ollama is not available, notes are matched by their words instead.

## Every network call this plugin can make

The plugin makes no call to anything until you turn on the feature that needs it. Desktop and phone differ only where noted.

| To                                                                                                 | What is sent                                                                                          | When                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Your own computer, `127.0.0.1:11434` (Ollama)                                                      | Note text to chat or embed, model list and status questions                                           | Only when the AI is On this PC, or (embeddings) when the AI is anything but Off. Computer only.                                                                                                                            |
| `https://api.anthropic.com`                                                                        | Your API key, the question, the note text and screenshots the feature needs; and a model-list request | Only when the AI is Anthropic (and when you press Test or open the model list)                                                                                                                                             |
| The address you type under Other                                                                   | Your key (if you typed one), the question and note text; a model-list request                         | Only when the AI is Other                                                                                                                                                                                                  |
| The Apple calendar link you paste (a host ending in `.icloud.com`; other hosts are refused)        | A plain download of your calendar feed; nothing about your notes                                      | Only after you paste a link in settings: when Obsidian opens, every 30 minutes, when the window returns after 10 minutes away, and when you run "Refresh calendar". Never more than once per 5 minutes.                    |
| `https://www.youtube.com/oembed` and `https://www.reddit.com/oembed`                               | The shared link, to get its title, author and picture                                                 | When a link you shared from your phone ("Loom link") is filed (computer only), and once per video when you import old likes from a Google Takeout file (to get each video's title and channel; the video address is sent). |
| The web page of a link you shared (any site), plus its own oEmbed address and picture              | A plain page request                                                                                  | Same moment as above. Computer only.                                                                                                                                                                                       |
| `https://i.ytimg.com`                                                                              | Video id, to download a thumbnail into your vault                                                     | When a YouTube link or liked video is filed                                                                                                                                                                                |
| `https://www.youtube.com/feeds/videos.xml?playlist_id=<id>`                                        | Only the playlist id (a public or unlisted playlist's feed, the first 15 videos)                      | Only if you set a YouTube playlist in settings: on the regular check every 10 minutes while Obsidian is open, and when "Review new likes" runs                                                                             |
| `https://www.pinterest.com` (a board's `.rss` feed)                                                | A plain request for the board you added                                                               | Only for Pinterest boards you add for card pictures, at most once a day per board when Home opens                                                                                                                          |
| The picture hosts named inside a Pinterest feed (for example Pinterest's image servers)            | The browser loads the picture when a card shows it                                                    | Only for those boards. These are loaded straight from the web and not saved into the vault.                                                                                                                                |
| `https://www.youtube-nocookie.com/embed/`                                                          | Embedded YouTube player in the card                                                                   | Only when you tap a liked video's picture to play it                                                                                                                                                                       |
| `http://127.0.0.1:<port>` (an older separate local helper, if you set a folder for it in settings) | One status question: whether it is running                                                            | Computer only, and only when that helper's folder is set in settings; the plugin does not start it (it reads `zk-api.json` in that folder for the port and key)                                                            |

Links you click (for example "Get Ollama" or "Get a key" in settings) open in your normal browser as any link would. Plugin updates are handled by Obsidian, not by this plugin.

## What is stored, and where

In your vault, as ordinary files you can read, move and delete. The folder names below are today's defaults: each folder name is a setting (Settings, Loom, Folder names) and you can change it.

- `Scratch.md`, and `Scratch/Let go` (thoughts untouched for 14 days move there). Each thought can carry a hidden Obsidian comment (a stamp) with when it was written and a little context, such as the calendar event on at the time, the title of the last note you opened, and the previous thought if it came within two minutes.
- `_phone-inbox` is fixed: the phone Shortcuts write there (captures typed or sent on a phone, with `done` inside it once handled). If a folder named `_hub` already sits beside your vault folder, captures go there instead of Scratch (see "Outside the vault" below); the plugin does not create it.
- `Screenshots`, `Screenshots/Let go`, `Attachments/Screenshots`, `Voice`, `Photos`, `Attachments/Photos`, `Clips`, `Attachments/Clips`, `Links` (with `Links/YouTube` and one folder per site) and `Attachments/Links`: notes and pictures made when you bring in those kinds of captures or file links and YouTube likes.
- `Start here`: tutorial notes, which you can delete.
- With the AI on and filing turned on: `Inbox/Raw` is the inbox it reads; it writes idea notes into `Zettels` and source notes into `Sources` (both names can be changed in settings), and a filed inbox note goes to Obsidian's trash, where you can take it back.
- Web clippings in `Clippings` can gain a short "Summary" section when the AI is on.

In the plugin's own folder, inside your vault's `.obsidian/plugins/loom-personal`:

- `data.json`: your settings, including any calendar link you pasted (so anyone who can read this file can read that link).
- `calendar-cache.ics` and `calendar-cache-time.txt`: the last good copy of each calendar, so it still works offline.
- `atomic-index` and `atomic-filer`: the search index and filing progress, when filing is on.
- `picture-cache-<device>`: small copies of card pictures so Home scrolls smoothly.
- `youtube-likes-<device>.json`: the YouTube videos waiting for your review on that device (from your playlist or a Takeout file), and the ones you let go, so they do not come back. One file a device, so a sync service never overwrites one device with another.

In this device's Obsidian local storage for the vault (not your notes, and not synced by this plugin): the AI choice and any API keys you typed, device-only state such as the undo log and last-visit time, and the board picture links.

Outside the vault, on a computer only (a phone never reads or writes these):

- Hub folder (a setting; empty = off): on a computer, a folder named `_hub` beside your vault folder is taken as the Hub folder once, when the Hub folder setting was never set (the plugin never creates it). It is a shared folder of small Markdown files that your own other tools use to pass thoughts and cards between each other. The plugin writes there when you park a thought in the Home box, and when thoughts parked on your phone (`_phone-inbox`) are carried over, into `_hub/inbox`; it can delete a thought it put there when you take it back or add a topic to it. It reads cards, slips and sends in `_hub` that are addressed to this vault, and updates a card there when you act on one on Home. Without the folder, none of this happens and Scratch is used instead.
- Phone screenshots folder (a setting; it defaults to the iCloud Shortcuts folder named after the vault; a phone never uses it, nor the Hub folder): the iPhone Shortcuts folder in your iCloud Drive (`_phone-inbox/shots` inside the Shortcuts folder `iCloud~is~workflow~my~workflows` under `iCloudDrive` in your user folder), where your phone drops screenshots before they reach the vault. It is read when you run "Bring in screenshots now" or "Sort old screenshots", and to show or count the screenshots waiting there. A screenshot you file is copied into your vault, and its original is moved to a `done/shots` folder beside it, never deleted; "Undo last ..." moves it back. Nothing is read there if the folder does not exist.
- The older local helper's folder, only if you set one in settings: the plugin reads the `zk-api.json` file in it (the helper's local port and key) to ask it one status question and, once per vault, to copy its filing settings. The plugin does not start the helper, stop it, or open its files, and does not write there.

The plugin does not collect analytics and has no account of its own.

## Phones and tablets

The plugin is not desktop-only. On a phone:

- Home, Scratch, capture, tags, calendars and filing all work, using the AI you pick.
- **On this PC (Ollama)** is not offered. Pick Anthropic or Other to use an AI on a phone. Search by meaning needs Ollama, so a phone matches by words instead.
- Shared links ("Loom link") are only turned into notes on a computer; on a phone they wait in `_phone-inbox` for the computer.
- The phone does not move `_phone-inbox` into Scratch itself; a computer with the plugin does that every five minutes.
- Anything that needs files outside the vault (the older local helper) is not used. The YouTube waiting list works the same on a phone: it follows a public or unlisted playlist and needs no sign-in.

## Licence and source

MIT. See `LICENSE`. The source code is not published; the released files are built from it and checked by Obsidian's community directory.
