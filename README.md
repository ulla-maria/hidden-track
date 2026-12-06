# Hidden Track

A real-time party game: every guest secretly submits a song, and everyone guesses **who picked each track**.
Players use their phones, the host runs the show from an admin panel, and a TV shows the big picture.

- **Player view** — `https://<you>.github.io/hidden-track/#/`
- **Admin view** — `https://<you>.github.io/hidden-track/#/admin` (PIN protected)
- **TV / big screen** — `https://<you>.github.io/hidden-track/#/screen`

Built with React, Vite, TypeScript, Tailwind CSS and Firebase Realtime Database. No Spotify API keys needed.

---

## How the game works

**Before the party:** the host collects one song from each guest and pastes them into the Admin **Setup** tab
(Spotify links or `Artist - Title`). Guests open the player link, pick a nickname and secretly claim their own track,
or join as a guesser only.

**Act 1: Voting.** The host goes through the tracks one by one:

1. `IDLE`: the track plays (embedded Spotify player in the admin view) and phones show *"Listen to the track…"*.
2. `VOTING`: everyone taps who they think picked the song. If it's your own track, your screen looks the same as
   everyone else's, apart from a small banner asking you to cast a **decoy vote**.
3. `LOCKED`: votes are frozen and the host moves on.

Every 3–4 tracks the host can show a **Leaderboard Teaser**: the current top standings, without revealing which
tracks earned the points.

**Act 2: Reveal.** The host steps through every track again:

1. `REVEAL_VOTES`: shows how many votes each player received for this track.
2. `REVEAL_OWNER`: reveals the real owner, highlights correct guesses, and updates the leaderboard.

After the last track, the TV shows the **final podium**.

### Scoring

| Rule | Points |
| --- | --- |
| You correctly guessed the owner of a track | **+1** |
| You own a track and **fewer than half** of the other voters guessed you | **+1** bonus |
| A decoy vote on your own track | 0 |

**Same song, several owners.** It happens: two (or more) guests pick the same song. Add the song once per
submitter (e.g. paste the link twice), so each guest can claim their own copy. Copies are matched by Spotify link,
or by artist and title. On each copy, a guess for **any** of the players who picked the song counts as correct.
Votes cast by those players are decoys. The deception bonus goes to the owner of the copy being revealed.
The Setup tab marks such tracks with **×2 same song**.

### Spoiler-free hosting

The host usually plays too, so the Admin view **never displays who owns a track** before `REVEAL_OWNER`.
The Setup tab only shows `🟢 Claimed` / `⚪ Open`.

> Note: this is a UI guarantee, not cryptographic secrecy. The data lives in a shared database, so someone
> determined to cheat could inspect it with browser dev tools. It's a party game; play fair. 🙂

---

## 1. Create the Firebase project (free)

1. Go to <https://console.firebase.google.com> and click **Add project**. Give it a name (e.g. `hidden-track`).
   Google Analytics is not needed.
2. In the left menu open **Build → Realtime Database** and click **Create Database**.
   Choose a location close to you and start in **locked mode** (you'll paste rules next).
3. Open the **Rules** tab of the Realtime Database, replace the contents with the rules below (also in
   [`database.rules.json`](database.rules.json)), and click **Publish**:

   ```json
   {
     "rules": {
       ".read": false,
       ".write": false,
       "games": {
         "$gameId": {
           ".read": true,
           ".write": true
         }
       }
     }
   }
   ```

   These rules only allow access under `games/`. Players don't log in, so anyone with the app URL can read and
   write game data. That's fine for a party. You can wipe the data in the Firebase console afterwards.
4. Go to **Project settings** (gear icon) → **General** → **Your apps** → click the **Web** icon (`</>`),
   register an app (no Hosting needed), and copy the `firebaseConfig` values.
5. Copy the **database URL** shown at the top of the Realtime Database page
   (e.g. `https://hidden-track-default-rtdb.europe-west1.firebasedatabase.app`).

> The Firebase web `apiKey` is not a secret. It only identifies your project, and the database rules above
> decide what clients can do. We still keep it in GitHub Secrets so the config isn't hard-coded.

## 2. Run locally

Requires Node.js 20.19+ (22 or 24 recommended).

```bash
npm install
cp .env.example .env      # then fill in the values
npm run dev               # http://localhost:5173/#/
```

`.env` variables:

| Variable | Description |
| --- | --- |
| `VITE_FIREBASE_API_KEY` | `apiKey` from the Firebase web config |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` |
| `VITE_FIREBASE_DATABASE_URL` | Realtime Database URL (**required**) |
| `VITE_FIREBASE_PROJECT_ID` | `projectId` |
| `VITE_FIREBASE_STORAGE_BUCKET` | `storageBucket` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
| `VITE_FIREBASE_APP_ID` | `appId` |
| `VITE_ADMIN_PIN` | PIN for `/#/admin` |
| `VITE_GAME_ID` | *(optional)* room name, default `default`. Change it to start a fresh game next year while keeping old data. |

`npm run build` produces a static site in `dist/`. `npm run preview` serves it locally.

## 3. Deploy to GitHub Pages

The workflow in [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) builds and deploys automatically
on every push to `main`.

1. **Add repository secrets:** on GitHub open **Settings → Secrets and variables → Actions → New repository secret**
   and add each variable from the table above with the same name (`VITE_FIREBASE_API_KEY`, …, `VITE_ADMIN_PIN`,
   and optionally `VITE_GAME_ID`).
2. **Enable Pages:** **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. **Push to `main`** (or run the workflow manually from the **Actions** tab). When it finishes, the site is live at
   `https://<your-user>.github.io/<repo-name>/`.

The app uses `HashRouter` (`/#/admin`, `/#/screen`) and a relative Vite `base`, so it works from any
repository sub-path without 404 problems on refresh.

> `VITE_*` values are compiled into the public JavaScript bundle. Anyone who looks can find the admin PIN, so
> treat it as a way to stop players wandering into the host panel, not as real security.

---

## Running a party

1. **Setup tab:** paste your playlist into *Bulk import*, one line per track:
   ```
   https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT
   https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT Rick Astley - Never Gonna Give You Up
   Daft Punk - One More Time
   ```
   Spotify links fetch the **song title and album art** through Spotify's public oEmbed endpoint.
   Spotify's oEmbed doesn't include the **artist name**, so either add `Artist - Title` after the URL (as in line 2)
   or edit the track afterwards. Tracks missing an artist are marked **⚠ Add artist**.
2. Reorder with the arrows or click **Shuffle Playlist**.
3. Put `/#/screen` on the TV and share the player link (shown on the TV lobby screen).
4. Do a test run with a couple of phones, then use **Reset Game (Keep Tracks)** in *Live Control*.
5. **Live Control:** *Start game* → `OPEN VOTING` → `LOCK VOTES` → `NEXT TRACK` … → `START REVEAL PHASE` →
   `REVEAL OWNER` → `NEXT TRACK` … → *Show final podium*.
   Use **Remove Player** to clean up duplicate profiles (it also releases their claimed track).

Players who refresh or lock their phone are restored automatically; their `playerId` is kept in `localStorage`.

## Project structure

```
src/
  lib/          types, Firebase setup, Spotify helpers, scoring, database actions, realtime hook
  components/   shared UI (buttons, cover art/vinyl, leaderboard, vote bars, dialogs, track picker)
  views/        PlayerView, AdminView, ScreenView
```

Each track has an optional `meta` object as an extension point for future features (year, genre, preview URL…).
