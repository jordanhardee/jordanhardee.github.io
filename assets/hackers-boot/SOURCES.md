# Optional Hackers-inspired boot videos

Place the two fan-made videos here, with the following names (MP4 or WebM):

* `cereal-killer.mp4` or `cereal-killer.webm` — Joey/Cereal Killer's boot animation, before Libreboot.
* `crash-override.mp4` or `crash-override.webm` — Crash Override, after Trisquel's password.

The creator u/murphs33 (YouTube: PeabnutBubber) shared the series of fan recreations in [this thread](https://www.reddit.com/r/SteamDeck/comments/x2ovk2/i_made_crash_overrides_boot_logo_from_the_movie/) and [this playlist](https://www.youtube.com/playlist?list=PLUWtDgXOcS87QDX7fY9yjP8RbFotTJdUF). The creator also shared [Crash Override (24 fps, WebM)](https://drive.google.com/file/d/1xw0bK6S23Zvr8BOaYJMEyUFp3mdUrSUu/view). Both downloaded MP4 files contain H.264 video and AAC audio. The website still retains its original boot path if either file fails to load. The movie and fan recreation have their respective rights holders; attribution does not grant a license.

`python3 scripts/fetch-hackers-boot.py` selects both videos by title from the creator's playlist (requires `yt-dlp` and FFmpeg). Exact URLs can be supplied with `--cereal-url` and `--crash-url` if the playlist changes.
