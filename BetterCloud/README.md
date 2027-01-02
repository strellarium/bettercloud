# BetterCloud

A Brave / Chrome extension that makes SoundCloud nicer to use.

## Install (2 minutes)
1. Unzip this file. Keep the **BetterCloud** folder somewhere it won't get deleted (for example Documents).
2. Open `brave://extensions` (or `chrome://extensions`).
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the **BetterCloud** folder.
5. Refresh any open SoundCloud tabs.

To update later, replace the folder with the new one and click the reload ↻ button on BetterCloud.

## What it does
- **Sound button in the player bar** (the sliders icon next to shuffle/repeat) opens a panel with three tabs. **Speed**: 0.5×–2× with presets (Sped up, Nightcore, Slowed), keep-pitch option, ±10 s skip and a sleep timer. **Effects**: bass boost, reverb, volume boost, 8D audio. **EQ**: 7-band equaliser (60 Hz to 15 kHz, ±12 dB) with presets Flat, Bass, Vocal, Treble, Loud and Lo-fi. A dot on a tab means something there is switched on. Shortcuts: `[` `]` change speed, `\` back to normal.
- **Shuffle Play on Likes shuffles ALL your likes**, not just the ~10 loaded on the page. BetterCloud reads your whole Likes list from SoundCloud, puts it in a random order into a private playlist of yours called "BetterCloud · Shuffled likes", and plays it — SoundCloud then queues the whole thing. **Play in order…** is separate: it uses its own private playlist, "BetterCloud · Sorted likes", so the two never overwrite each other. It does the same with a sort: recently liked, first liked, most liked, most played, least played, newest/oldest uploads, title A–Z, artist A–Z. Each one reuses its own playlist every time (no pile-up). SoundCloud playlists hold at most 500 tracks, so with more likes than that you get a random 500 each press (or the first 500 of a sort).
- **All your likes at once**: a Likes page loads the whole list by itself, so there is no scrolling down to load more. With thousands of likes, the first 1000 or so are drawn and the rest appears as you scroll. Rows far off screen are taken out of the page until you get near them, so scrolling stays smooth, and loading pauses while a song starts.
- **SoundCloud's own shuffle button plays the whole list** on Likes pages and playlists. By itself it only mixes the next 100 songs and skips everything above the one you started on.
- **Only load my likes**: a switch in the toolbar popup (click the BetterCloud icon next to the address bar) that turns everything else off. SoundCloud looks normal, and Likes pages still load and shuffle the whole list.
- **No more empty pages**: SoundCloud sometimes shows just the header and player for 10 seconds or more, because it waits for subscription prices and shop info before drawing the page. BetterCloud stops waiting after 2.5 seconds. If a page still stays empty, it reloads it once.
- **Customize your Likes** (button next to Shuffle Play on a Likes page): shuffle only the artists you pick, or filter by genre, track length and when you liked it. Choose how many tracks and the order: shuffle, shuffle with artists spread out, or 12 sorts (recently liked, most played, longest, A-Z and more). It fills one private playlist, "BetterCloud · Likes mix", and remembers your choices.
- **Shuffle Play** on playlists, albums and artist pages: starts the list from a random track and switches on SoundCloud's own shuffle.
- **2018 look** (on by default): charcoal header with the orange logo block, one content column on a grey page, orange play buttons and progress, square artwork, small outlined buttons, black name boxes on banners, artist above title, words on the buttons ("Like", "Repost", "Share"), the notched play arrow, "Stream" instead of "Feed", small icons on sidebar headings, no divider lines, and Overpass, a free lookalike of SoundCloud's old font (bundled, licence in `fonts/`). Light mode is the closest to the real 2018 site. Turn it off in the Sound popover.
- **Hide AI music** (on by default; switch in SoundCloud's "…" menu, top right): hides tracks whose uploader says they're AI-made in the title, tags, genre or description (Suno, Udio, "AI cover"…), and skips them if they come up while playing. Lists show a slim line with **Show** and **Not AI**. If an artist doesn't admit it, open the "…" on one of their tracks and choose **Hide artist as AI**. It can't hear AI, so unlabelled AI tracks get through until you mark the artist.
- **Fake badges** (same "…" menu): Verified, Artist Pro, Go+, SoundCloud Staff, GOAT and more, or type your own, each with its own icon. Shown on your own profile in this browser only. Nobody else sees them.
- **Key, BPM and tuning**: play a track for about 20 seconds and "A min · 8A · 128 BPM · 432 Hz" (key, Camelot number, tempo, and what A is tuned to) shows in the player bar just right of the queue button, and next to the upload date on the track page and in lists. BetterCloud works it out by listening while the track plays (at any speed — it corrects for sped up / slowed), and remembers it. It is an estimate: it can occasionally pick the relative major/minor or half/double the tempo.
- **Dark / Light**: switch at the top of SoundCloud's "…" menu.
- **Any color instead of orange** ("Color" under Dark / Light): pick it on a wheel, set the brightness or type a code like `#8b3dff`. Logo block, buttons, links, progress bar and waveforms all follow, and text stays readable on light or very dark colors. **Reset** brings the orange back.
- **Lite mode** (on by default): fewer animations, lighter long lists, hides waveform comment avatars, ad slots, promoted tracks, and the "Related tracks" and "Who to follow" boxes. Turn it off in the Sound popover to get those back.
- **Account switcher**: people icon in the header. Sign in to each of your accounts once, then switch between them from the menu. Logins are stored only in your own browser.
- **Downloads (artist-approved only)**: a Download button on tracks and albums where the artist has turned on SoundCloud's own download option. Save the original, or a WAV with your speed and effects applied. Needs you to be signed in.
- **Exporter** (toolbar popup → Open exporter): apply speed, effects and EQ to audio files on your computer and save as WAV.
