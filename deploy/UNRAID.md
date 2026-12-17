# Installing Hoard on Unraid (with SWAG and Cloudflare)

About 15 minutes. You need: the Unraid web UI, a terminal on Unraid (the `>_` icon at the top right),
SWAG already running, and your domain on Cloudflare. Below, `example.com` stands for your domain.

## 1. Let Unraid download the image

Hoard's image is built by GitHub on every change and stored at `ghcr.io/alexsinha/hoard`. GitHub makes
it private, so Unraid can't download it yet. Pick one:

**A. Make the image public (simplest).** On GitHub, open your profile, then **Packages**, then **hoard**,
then **Package settings**. Under "Danger Zone" choose **Change visibility**, then **Public**. The image holds
Hoard's code only: no data, passwords or keys. The repository itself stays private.

**B. Keep it private.** Create a GitHub token (Settings, Developer settings, Personal access tokens,
Tokens (classic)) with only the `read:packages` scope. Then in the Unraid terminal:

```sh
echo YOUR_TOKEN | docker login ghcr.io -u alexsinha --password-stdin
```

Unraid forgets this login when it restarts, so updates fail after a reboot until you run it again.

## 2. Make the data folder

In the Unraid terminal:

```sh
mkdir -p /mnt/user/appdata/hoard && chown 99:100 /mnt/user/appdata/hoard
```

## 3. Add the container

1. Copy `deploy/my-hoard.xml` from the repository to `/boot/config/plugins/dockerMan/templates-user/my-hoard.xml`
   on the flash drive. The easiest way is the `flash` share over SMB: `\\tower\flash\config\plugins\dockerMan\templates-user\`.
2. In Unraid, go to **Docker**, then **Add Container**, then choose **hoard** under Template.
3. Set **Network Type** to the same custom network SWAG uses (often `proxynet`). Then SWAG can reach
   Hoard by its name.
4. Set **ORIGIN** to `https://hoard.example.com`, exactly as you'll type it in the browser.
5. Change **Web port** if 3000 is already taken on your server. SWAG talks to the container directly,
   so this only matters for opening Hoard on your LAN.
6. Click **Apply**.

## 4. Point a subdomain at it

**Cloudflare:** under DNS, add a `CNAME` record named `hoard` that points to your main domain,
with the proxy (orange cloud) on. You can skip this if you already have a `*` wildcard record.
Under SSL/TLS, use **Full (strict)**.

**SWAG:**

1. If SWAG's `SUBDOMAINS` setting lists subdomains one by one (not `wildcard`), add `hoard` to it.
2. Copy `deploy/hoard.subdomain.conf` to `/mnt/user/appdata/swag/nginx/proxy-confs/hoard.subdomain.conf`.
3. Restart SWAG.

If Hoard isn't on SWAG's network, edit the file and change `hoard` in `set $upstream_app hoard;` to your
server's LAN IP. If you changed the web port, change `$upstream_port` too.

## 5. Create your account

1. In the Docker tab, click the Hoard icon, then **Logs**. Look for:
   `[hoard] No account yet. Open /setup and enter this setup code: ...`
2. Open `https://hoard.example.com/setup`. Enter the code, then pick a username and a password of
   12 characters or more.
3. Scan the QR code with your authenticator app, enter the 6-digit code, and save the recovery codes
   somewhere safe (a password manager is ideal).

Nobody else can sign up: setup only works while there is no account.

## 6. Fill it up

1. **Settings, then Lookup keys:** add your free keys:
   - **TMDB:** themoviedb.org, then Settings, then API. Use the "API Read Access Token".
   - **Metron:** metron.cloud account. Enter `username:password`.
   - **Hardcover:** hardcover.app, then Settings, then API.
2. **New collection:** add the seven templates (theater visits, movies, Star Wars comics, Hellboy,
   Star Wars novels, Hard Rock pins, Swarovski snowflakes).
3. **Import:** each collection's Import page takes your spreadsheets. The page has tips for each of your files.
4. **New releases, then Check now**, to see what's coming for the series you watch.

## Updates

GitHub builds a new image each time the code changes. In the Docker tab, **Check for Updates**,
then **apply update** on Hoard. Your data is untouched; database changes run by themselves on start.

## Backups

- Hoard saves a copy of its database every night in `/mnt/user/appdata/hoard/backups` (newest 14), and
  Settings has **Back up now**.
- The **Appdata Backup** plugin also covers `/mnt/user/appdata/hoard` if you use it. That includes photos.
- To restore: stop Hoard, replace `hoard.db` with a backup file (renamed to `hoard.db`), and start it again.

## Security notes

- Sign-in needs your password and a two-factor code. After 5 wrong tries for your username, or 20 from one
  address, sign-in pauses for 15 minutes.
- Hoard reads the visitor's real address from Cloudflare's `CF-Connecting-IP` header, then SWAG's `X-Real-IP`.
  Someone who reaches SWAG without going through Cloudflare could fake that header and get around the
  per-address limit (the per-username limit still holds). To close that gap, allow port 443 on your router
  from Cloudflare's addresses only, or use a Cloudflare Tunnel.
- The container runs as `nobody` with no Linux capabilities and can't gain new privileges.
- Lost your phone? Sign in with a recovery code, then set up two-factor again under Settings.
- Lost your recovery codes too, or forgot your password? In the Unraid terminal run
  `docker exec -it hoard node scripts/reset-account.mjs` to turn off two-factor (add `--password` to also
  set a new password). It signs out every device, and you set up two-factor again at the next sign-in.
  Only someone with access to your Unraid server can do this.
