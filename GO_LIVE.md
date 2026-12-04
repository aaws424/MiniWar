# Going live (all free)

You do these steps yourself, in this order. Each step is clicks in a browser, plus one line of code that you can ask Claude to change.

---

## 1. Put the code on GitHub (Render deploys from there)
1. Make a free account at https://github.com and click **New repository**.
   - Name: `miniwar`. Choose **Public** (Render's free plan is easiest with public repos).
   - Don't add a README. Click **Create repository**.
2. GitHub then shows a URL like `https://github.com/YOURNAME/miniwar.git`.
3. Tell Claude: *"push to https://github.com/YOURNAME/miniwar.git"*. Claude will push the code for you.
   - Or run it yourself in this folder:
     ```
     git remote add origin https://github.com/YOURNAME/miniwar.git
     git push -u origin main
     ```

## 2. Run the server on Render (free)
1. Go to https://render.com and sign up with your GitHub account (no card needed).
2. Click **New → Blueprint** and pick the `miniwar` repo.
   - Render reads `render.yaml` and creates **miniwar-server** on the **Free** plan. Click **Apply**.
   - If you'd rather use **New → Web Service**: pick the repo, set Runtime to **Node**, Build command to `echo ok`, Start command to `node server.js`, and Instance type to **Free**.
3. Wait for "Live". Your address looks like `https://miniwar-server.onrender.com`.
4. Check it works: open `https://miniwar-server.onrender.com/health`. It should say **ok**.
   - You can also open the address itself: the game is playable right there.

**Note:** this server was created from the public repo URL, so Render does **not** redeploy by itself. After pushing server changes, open the service on Render and click **Manual Deploy → Deploy latest commit**. Changes to the game files only need a new CrazyGames zip.

## 3. Keep it awake (free)
Free Render servers sleep after about 15 minutes without visitors. The first player after that would wait about a minute.
1. Make a free account at https://uptimerobot.com.
2. Click **Add New Monitor**:
   - Type: **HTTP(s)**
   - URL: `https://miniwar-server.onrender.com/health`
   - Interval: **5 minutes**
3. Save. It now pings the server around the clock, so it never sleeps. It also emails you if the server goes down.

## 4. Point the game at your server
1. Tell Claude: *"set SERVER_URL to https://miniwar-server.onrender.com"*.
   - Or edit `src/config.js` yourself: `export const SERVER_URL = 'https://miniwar-server.onrender.com';`
2. Push again so Render has the same code (step 1.3).

## 5. Submit to CrazyGames
1. Build the zip: `python tools/package_crazygames.py`. This creates `dist/miniwar-crazygames.zip`.
2. Go to https://developer.crazygames.com, then **Games → Submit a game**.
3. Fill in the form:
   - **Engine / type:** HTML5. **Upload** the zip.
   - **Orientation:** landscape. **Mobile friendly:** yes.
   - **Multiplayer:** yes, lobby size **8**.
   - **Name:** MiniWar. **Category:** Shooting / Action.
   - **Description:** write in your own words. The controls are in the in-game hint line.
   - **Cover images:** the portal tells you the sizes. A screenshot of a big fight with explosions works well.
4. Open the **Preview** link it gives you and play a bit. Check that ads show "an ad would appear" or real ads, and that **Online** connects.
5. Submit. Their QA team reviews it, often within days to a couple of weeks.

---

## Limits to know about
- **Free Render data: about 100 GB a month.** After the bandwidth reduction, an 8-player room uses roughly **0.4 GB per hour** (measured about 15 KB/s per player). That covers around **250 full-room hours a month**. Watch **Render dashboard → Metrics → Bandwidth**.
- **Players in many countries:** the server is in one region, so far-away players have more lag. This is normal for free hosting.
- **When it grows:** Render's paid plan (around $7 a month) removes the sleep and gives more bandwidth. Switch once the ads pay for it.
- **Updating the game later:** change the code, push to GitHub (Render redeploys by itself), rebuild the zip, and upload the new version in the CrazyGames portal.
