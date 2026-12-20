# Trisquel splash screen

The last stage of the boot screen (`js/libreboot-boot.js`, see
[`assets/libreboot/SOURCES.md`](../libreboot/SOURCES.md)) is the splash that
Trisquel GNU/Linux 7.0 "Belenos" shows when an encrypted disk is unlocked:
Plymouth's passphrase box, then the triskelion breathing over Trisquel's
background until the desktop starts.

It is recreated from Trisquel's own packaging, not from screenshots:

- **Trisquel package-helpers**, branch `belenos`, commit `55f662b`
  (github.com/trisquelgnulinux/package-helpers):
  - `helpers/make-plymouth` turns Ubuntu's Plymouth into Trisquel's: it
    replaces Ubuntu's logo theme with `trisquel-logo`, a copy of Plymouth's
    script theme carrying Trisquel's `script.script`, `background.png` and
    `trisquel_logo.png` (the image `special://logo` loads).
  - `helpers/DATA/plymouth/script.script`: what the site follows. The
    background is scaled to the whole screen; the logo is centred
    horizontally at two thirds of the screen's height; on each of Plymouth's
    50 refreshes a second the logo's angle grows by `((2 * 3.14) / 50) * 0.25`
    and its opacity is `(cos(angle) + 1) / 2` scaled into 0.3–1 (a 4-second
    breath), except while a password is being asked; the password box, padlock,
    entry and one bullet per key are laid out as the script lays them out, and
    the logo returns to full opacity when Plymouth quits.
  - `helpers/make-grub2`: GRUB's entries say "with Linux-Libre", and the
    menu keeps Ubuntu's colours (white entries, black on light gray when
    highlighted). `helpers/make-ubiquity`: the installed kernel flavour is
    `lowlatency`.
- **Plymouth 0.8.8** (tag `0.8.8`, the version Trisquel 7 built), script theme:
  the password box images and the 50 Hz refresh (`src/plugins/splash/script`).

## Files and licences

| File | Source | Licence |
| --- | --- | --- |
| `background.webp` | Trisquel's `helpers/DATA/plymouth/background.png` (1366 × 768), re-encoded as lossless WebP; every pixel is identical | GPL-3.0, the licence of Trisquel's package-helpers; see [COPYING](COPYING) |
| `trisquel_logo.png` | `helpers/DATA/plymouth/trisquel_logo.png`, byte for byte | GPL-3.0; Trisquel credits its logo images to Rubén Rodríguez |
| `box.png`, `lock.png`, `entry.png`, `bullet.png` | Plymouth 0.8.8 `themes/script/`, byte for byte | GPL-2.0-or-later; see [`assets/doom/COPYING`](../doom/COPYING) for the licence text |

Trisquel, its name and the triskelion are the Trisquel project's; the site
uses them only to show what the real system's boot looks like.
