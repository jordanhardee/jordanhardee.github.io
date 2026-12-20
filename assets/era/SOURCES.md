# XP interface and screen savers

The interface uses [web-xp at bc9528d](https://github.com/aduncandev/web-xp/tree/bc9528db08c3714e6dfd52be43e1dcb3fe4a216a), by Aaron Duncan, based on Shizuku Yang's winXP. See LICENSE-web-xp.txt. Microsoft retains its rights to Windows artwork, fonts and product names.

* The player uses the WMPLOC.DLL 8.00.00.4477 skin bitmaps in src/WinXP/apps/WindowsMediaPlayer/skin. The frame and control coordinates follow web-xp's chrome.js and Transport.jsx, based on MAINAPPSKIN.WMS. player-art.css bundles the PNG and GIF files as named data URLs. visualizations.js combines vizCore.js and visualizations.js, omitting the unrelated game scene. These are browser renderers, not the Microsoft visualization DLLs.
* luna-art.css bundles selected original bitmap states from src/assets/xp/luna. The XP icons and monitor come from src/assets/xp, with navigation buttons and the XP logo from src/assets/windowsIcons. The reference for the Screen Saver page was refkit/vm/luna-dp-screensaver.png.
* classic.js adapts src/components/ScreenSaver/{savers2d,engine3d,savers3d}. The WebGL pages come from public/screensavers and share Three.js r98 (LICENSE-three.txt). The 3D Flying Objects and 3D Text textures are from the XP screen saver resources.
* [3D Pipes](https://github.com/1j01/pipes) by Isaiah Odhner is the web-xp hosted variant. See pipes/LICENSE. XP and 98 share renderers for common savers. Screen savers run in the browser and do not execute .scr files.
