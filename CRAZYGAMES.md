# Publishing MiniWar on CrazyGames

The CrazyGames SDK (v3) is built in (`src/platform/crazy.js`). Off CrazyGames it does nothing,
so the same code still works on your own server, on LAN and offline.

## What's integrated
- **Loading / gameplay events:** `loadingStart/Stop`, plus `gameplayStart/Stop` on match start, pause, resume, scoreboard and quit.
- **Midgame video ads:** between matches, on "Play again" or when deploying again from the menu. CrazyGames decides how often they actually show.
- **Rewarded ad:** an optional "📺 Watch ad: +XP" button on the scoreboard that doubles that match's XP. If no ad is available, it gives nothing and asks the player to try later.
- **Audio:** the game mutes while an ad plays and respects CrazyGames' `muteAudio` setting.
- **Accounts:** a logged-in player's CrazyGames username is used as their in-game name.
- **Saves:** profile, stats/XP and settings are saved to the player's CrazyGames account through the Data module, so they sync across devices.
- **Multiplayer:**
  - The room code is shared with CrazyGames (`updateRoom`), so friends can **Join / Invite** from the CrazyGames UI.
  - Opening the game from an invite joins that room automatically.
  - Opening it from their multiplayer page ("instant multiplayer") creates a room right away.
- **Chat:** hidden when CrazyGames' `disableChat` is on, and runs through a profanity filter.
- **Other:** `happytime()` fires on level-up. There is no custom fullscreen on CrazyGames, which is their rule.

## Steps
1. **Host the multiplayer server publicly.** CrazyGames only hosts the game files, not `server.js`.
   - Deploy the project to a Node host (Render, Railway, Fly.io…) with the start command `node server.js`. It reads the `PORT` env var.
   - Put its address in `src/config.js`, e.g. `export const SERVER_URL = 'https://miniwar-server.onrender.com';`
   - Single-player works without this step.
2. **Build the upload zip:** `python tools/package_crazygames.py`. This creates `dist/miniwar-crazygames.zip`, which contains only the game files.
3. Sign up at https://developer.crazygames.com, **Submit a game**, and upload the zip as an HTML5 game.
   - Orientation: landscape. Mark it as mobile-friendly. Lobby size: 8.
4. Test it in their **Preview** tool. Real ads only run there and on the live site; on localhost you see "An ad would appear here".
5. New games usually start with a **Basic Launch**, which has no ads. If the game does well, CrazyGames moves it to a Full Launch, and ad revenue sharing starts then.

## Before you submit
- Make a cover image (they ask for specific sizes; see "Game covers" in their docs) and a short gameplay video.
- Original name and art only. Don't mention other games.
- Test on Chrome, Edge, Safari and phones.
