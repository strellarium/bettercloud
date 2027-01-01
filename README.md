![BetterCloud shown as a track on the 2018 SoundCloud player](screenshots/banner.png)

# BetterCloud

Makes SoundCloud look like 2018 again and adds the things it should have had: shuffle that covers all your likes, speed and effects, an EQ, and a switch that hides AI music.

It's a browser extension that works on the real soundcloud.com with your own account.

**[Download the latest version](https://github.com/strellarium/bettercloud/releases/latest/download/BetterCloud.zip)** · [How to install](#how-to-install) · [What it does](#what-it-does) · [Questions](#questions)

## Before and after

![The same track page, split: SoundCloud now on the left, with BetterCloud on the right](screenshots/before-after.png)

Same page, same day. It was matched against real screenshots from June 2020, when the site still had this design: the words on the buttons, the notched play arrow, "Stream" instead of "Feed", and the spacing of the track header.

Full pages, click one to see it bigger:

| SoundCloud now | With BetterCloud |
|:---:|:---:|
| **A track** | |
| ![SoundCloud track page today](screenshots/track-now.png) | ![Track page with the 2018 look](screenshots/track-new.png) |
| **An artist, in dark mode** | |
| ![SoundCloud artist page today](screenshots/artist-now.png) | ![Artist page with the 2018 look](screenshots/artist-new.png) |

## How to install

You need a computer with Brave, Chrome, Edge or another Chromium browser. It takes about a minute.

1. **Download** [BetterCloud.zip](https://github.com/strellarium/bettercloud/releases/latest/download/BetterCloud.zip) and unzip it. Put the folder somewhere it can stay, like Documents, because the browser reads it from there.
2. **Open your extensions page.** Copy the address for your browser into the address bar and press Enter:

   | Browser | Address |
   |---|---|
   | Brave | `brave://extensions` |
   | Chrome | `chrome://extensions` |
   | Edge | `edge://extensions` |

3. **Turn on Developer mode.**
4. **Click Load unpacked** and pick the `BetterCloud` folder. It's the one with `manifest.json` inside.
5. **Refresh SoundCloud.** Done.

**Updating:** download the new zip and replace the old folder with the new one, in the same place. It reloads itself the next time you open SoundCloud. If it doesn't, click the reload arrow on its card.

**Removing:** click Remove on its card. That also deletes everything it saved.

If the browser says the manifest file is missing, you picked the wrong folder. Some unzip tools put a folder inside a folder, so go one level deeper.

## What it does

### Likes

Shuffle Play on your Likes page shuffles all of them, not just the few the page has loaded. **Customize** lets you pick artists, genre, length and when you liked something, then choose from 14 orders.

![Customize panel on a Likes page with two artists picked](screenshots/5-likes.png)

It works by filling a private playlist on your account called "BetterCloud · Likes mix" and playing that. SoundCloud playlists stop at 500 tracks, so that's the most you get in one go.

### Sound

Click the sliders icon in the player.

![The Speed, Effects and EQ tabs](screenshots/4-sound.png)

### Hide AI music, and fake badges

Both are in the "…" menu at the top right. Hidden tracks leave a small line behind, so you can still show them.

![AI tracks hidden in search results, with the menu open](screenshots/6-hide-ai.png)

It goes by what the uploader wrote in the title, tags, genre and description. It can't hear AI, so if somebody doesn't admit it, open the "…" on their track and choose **Hide artist as AI**.

The badges are a joke. They only show on your own profile, in your own browser.

### Everything else

| | |
|---|---|
| Key and BPM | Play a track for about 20 seconds and its key, Camelot number, BPM and tuning show up next to the queue button. It's an estimate, and sometimes it gets half or double the tempo. |
| Account switcher | The people icon in the header. Sign in to each account once, then switch without logging out. |
| Downloads | Only for tracks where the artist turned on SoundCloud's own download. It won't download anything else. |
| Exporter | Put speed, effects and EQ on audio files from your computer and save them as WAV. |
| Lite mode | Less animation. Also hides ad slots, promoted tracks, comment faces on waveforms, "Related tracks" and "Who to follow". |
| Dark and light | Switch in the "…" menu. |

The 2018 look and Lite mode are on to begin with. Both switches are at the bottom of the Sound panel, so you can keep the features and turn the look off.

## Questions

**Is this made by SoundCloud?**
No. It's an unofficial fan project, not made by, endorsed by or connected to SoundCloud. It also has nothing to do with the software company called BetterCloud.

**Does it collect anything?**
No. It only talks to SoundCloud, and your settings stay in your browser. All the code is here to read.

**Why does it ask for cookies, downloads and tabs?**
Cookies are for the account switcher and the dark/light switch. Downloads are for artist-approved downloads. Tabs are for opening the exporter and refreshing SoundCloud after an update.

**Where does the account switcher keep my logins?**
In the extension's own storage on your computer, as the same login cookies your browser already has. It never sees your passwords. Anyone who can use your browser profile could switch to those accounts, so don't use it on a shared computer.

**Which browsers has it been tested in?**
Brave on Windows. Chrome and Edge run the same kind of extension, so it should work there, but I haven't tested them. Firefox and phones aren't supported.

**Something looks broken.**
SoundCloud changes its site often, and that can break things. [Open an issue](https://github.com/strellarium/bettercloud/issues) with a screenshot and the page's address. Cover anything private first.

## Credits

- Made by [strellarium](https://github.com/strellarium) with [Claude](https://claude.com/claude-code), Anthropic's AI, which wrote the code
- [Overpass](https://github.com/RedHatOfficial/Overpass) by Red Hat and Delve Fonts, the free lookalike of SoundCloud's old font (SIL Open Font License)

The code is licensed under [GPL-3.0](LICENSE). SoundCloud's name and logo belong to SoundCloud. Artist names, pictures and artwork in the screenshots belong to their owners.
