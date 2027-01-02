![BetterCloud](screenshots/banner.png)

# BetterCloud: Enhanced SoundCloud Experience

I got tired of the new SoundCloud, so I put the old one back.

It's a browser extension. It runs on the normal soundcloud.com, so you keep your account, likes and playlists.

[<img src="screenshots/download.png" height="44" alt="Download BetterCloud">](https://github.com/strellarium/bettercloud/releases/latest/download/BetterCloud.zip)

Free. Works in Brave, should work in Chrome and Edge. [How to install](#install)

Just want your likes to load without scrolling? [There's a switch for that](#just-the-likes-thing)

![SoundCloud now on the left, BetterCloud on the right](screenshots/before-after.png)

<details>
<summary><b>More before and after</b></summary>
<br>

| Now | BetterCloud |
|:---:|:---:|
| ![Track page now](screenshots/track-now.png) | ![Track page with BetterCloud](screenshots/track-new.png) |
| ![Artist page now](screenshots/artist-now.png) | ![Artist page with BetterCloud](screenshots/artist-new.png) |

</details>

## What you get

- The 2018 look, light or dark
- All your likes load by themselves. No more scrolling down forever
- Shuffle that plays all your likes, old ones too. SoundCloud's own shuffle button only mixes the next 100 songs, so that's fixed as well
- Speed, bass, reverb, 8D and an EQ
- A switch that hides AI music
- Key and BPM of the song you're on
- An account manager: stay logged in to all your accounts and switch in two clicks
- Lite mode: less lag, no ad slots or promoted tracks
- Fake badges. Verify yourself, nobody else can see it

### Shuffle only the artists you want

![Picking artists on a Likes page](screenshots/5-likes.png)

### Switch between your accounts

![Account menu with four accounts](screenshots/7-accounts.png)

Click the people icon at the top and pick one. To add another, hit **Add another account** and log in once.

### Mess with the sound

![Speed, Effects and EQ tabs](screenshots/4-sound.png)

### Get rid of AI music

![Hidden AI tracks and the menu](screenshots/6-hide-ai.png)

## Install

1. [Download the zip](https://github.com/strellarium/bettercloud/releases/latest/download/BetterCloud.zip) and unzip it somewhere it can stay.
2. Go to `brave://extensions` (or `chrome://extensions`, `edge://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and pick the `BetterCloud` folder.
5. Refresh SoundCloud.

To update, swap the old folder for the new one and open SoundCloud.

"Manifest file is missing"? Go one folder deeper.

## Just the likes thing

![Only load my likes switched on, 423 likes loaded](screenshots/8-likes-only.png)

Click the BetterCloud icon next to the address bar and tick **Only load my likes**. (No icon? It's under the puzzle piece.)

Everything else turns off and SoundCloud looks normal, but Likes pages still load all the songs by themselves, and shuffle goes through all of them. Untick it to get the rest back.

## Good to know

- Turn the old look or Lite mode off at the bottom of the Sound panel (sliders icon in the player).
- Got thousands of likes? The first 1000 or so show up by themselves, the rest as you scroll. Drawing all of them would freeze the page.
- Page empty except for the top bar and player? SoundCloud does that sometimes. Since 1.17.1 BetterCloud gets past it or reloads the page for you.
- Shuffling your likes makes a private playlist on your account. 500 songs max, that's SoundCloud's limit.
- AI hiding goes by what the uploader wrote, so it misses people who don't admit it. Use "…" on a track, then **Hide artist as AI**.
- Key and BPM take about 20 seconds to show up and can be wrong.
- Downloads only work if the artist turned them on. It doesn't rip songs.
- It only talks to SoundCloud and doesn't collect anything.
- It needs cookies for the account switcher and the dark/light switch. Your logins stay on your computer and it never sees your passwords. Don't use the switcher on a shared computer.
- No Firefox or phones.

Something broken? [Tell me here](https://github.com/strellarium/bettercloud/issues) and add a screenshot.

---

Fan project, not made by SoundCloud, and nothing to do with the company called BetterCloud. Code written with [Claude](https://claude.com/claude-code). Font is [Overpass](https://github.com/RedHatOfficial/Overpass). [GPL-3.0](LICENSE). Music, artwork and the SoundCloud logo belong to their owners.
