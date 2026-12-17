# Hoard

A self-hosted tracker for anything you collect: movies, theater visits, comics, novels, pins, ornaments.
Each collection has its own fields and one of three styles:

- **Owned**: things you have, with a count.
- **Checklist**: a full list, each entry marked have, want or missing.
- **Log**: dated events, like theater visits.

Built with SvelteKit and SQLite. Runs as one Docker container with one data folder.

## Run it

On Unraid with SWAG and Cloudflare, follow [deploy/UNRAID.md](deploy/UNRAID.md). Plain Docker:

```sh
docker run -d --name hoard \
  -p 3000:3000 \
  -v /mnt/user/appdata/hoard:/data \
  -e ORIGIN=https://hoard.example.com \
  -e TZ=America/Chicago \
  ghcr.io/alexsinha/hoard:latest
```

On first start the log prints a one-time setup code:

```
[hoard] No account yet. Open /setup and enter this setup code: ...
```

Open `/setup`, enter the code, choose a username and a password (12+ characters), then scan the QR code with an
authenticator app. Two-factor is required; there is no public sign-up.

The appdata folder must be writable by user 99, group 100 (`nobody:users`, the Unraid default).

## Security

- Passwords hashed with Argon2id. Two-factor (TOTP) required, with ten one-time recovery codes.
- After 5 wrong tries for a username, or 20 from one IP, sign-in pauses for 15 minutes.
- Sessions: random tokens stored only as hashes, HTTP-only cookies, signed out after 7 days unused and always after 30.
  Settings lists signed-in devices and can sign them out.
- Cross-site form posts are rejected, a strict Content Security Policy is sent, and uploads are checked by content.
- `/health` is the only page that works without signing in, apart from sign-in itself.

## Data

Everything lives in the data folder: `hoard.db` (SQLite), `uploads/` (photos), `backups/` (a copy of the database
every day, newest 14 kept; "Back up now" in Settings). Any collection can be exported as CSV.

## Importing spreadsheets

Each collection has an Import page for `.xlsx` and `.csv` files. You choose the sheets (tabs with the same columns
can be combined), say where each column goes, preview, then import. Values that don't fit a field are kept in the
item's notes. "Update items that match on…" fills in existing items instead of adding duplicates. An import can be
undone right after.

## Develop

```sh
npm install
npm run dev      # http://localhost:5173, data in ./data
npm test         # unit tests
npm run check    # type check
```
