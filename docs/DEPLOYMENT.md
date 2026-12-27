# Putting the website online

Everything runs on one Linux server with Docker: the web server (Caddy), the backend and MySQL. The setup in this guide was tested on 27 December 2026 on a local computer, including a backup and full restore. These parts could not be tested without a real server: the public HTTPS certificate, and sending through a real email provider.

## Before you open it to the public

- **Legal advice.** The site holds personal details of living people, including children. Most duties under India's data protection rules (DPDP Act) are reported to start in mid-May 2027. Ask a lawyer about consent, children's photos, a privacy notice and how to handle removal requests. The site has no privacy notice yet, because its wording needs that advice.
- **Hindi.** A native speaker should check `frontend/src/app/i18n/hi.json`, the district names in `V3__districts.sql`, and the emails in `EmailCodeSender.java`.
- **People.** Decide who will be the admin, who will moderate each district, and who answers removal requests. The site does not send alerts, so they need to look regularly.

## What you need

- A server with Ubuntu 24.04 or similar, 2 processors, 4 GB of memory and 40 GB of disk. This is an estimate: in the test, one 500-person tree was no strain, but many people at once were not tested.
- A domain name, with an A record pointing to the server.
- An account with an email provider that gives you SMTP details. Set up SPF and DKIM for your domain as the provider describes, or codes may land in spam.
- Docker Engine with the Compose plugin: <https://docs.docker.com/engine/install/ubuntu/>
- Only ports 22, 80 and 443 open to the internet.

## First start

On the server, get the code and make the settings file:

```bash
git clone <your repository> vanshavali
cd vanshavali
cp .env.production.example .env.production
chmod 600 .env.production
nano .env.production
```

Make a different value for each password and for `CODE_SECRET` with `openssl rand -hex 32`. Put your own email address in `ADMIN_EMAIL`. The database passwords are set at the first start, and changing them in the file later does not change them in MySQL.

Then start everything:

```bash
bash scripts/prod.sh up -d --build --wait
```

The first build takes several minutes. Caddy gets the HTTPS certificate by itself once the domain points to the server. Do not run `scripts/seed.mjs` here: it is only for development.

Check it:

1. Open `https://your-domain`. The padlock should show.
2. Register with the address in `ADMIN_EMAIL` and enter the code from the email. **Admin** appears in the menu.
3. Register a second account from a phone, start a tree and add a photo.
4. As admin, make someone a moderator for that district, and take the tree through a review.

## Backups

Family photos cannot be replaced, so set this up before anyone adds a real family.

```bash
bash scripts/backup.sh /var/backups/vanshavali
```

This saves the database and all photos into a new folder while the site keeps running. Run it every night with `sudo crontab -e`:

```
30 20 * * * cd /home/you/vanshavali && bash scripts/backup.sh /var/backups/vanshavali >> /var/log/vanshavali-backup.log 2>&1
```

- **Copy each backup off the server**, to encrypted storage. A backup on the same disk is lost with the disk. Backups contain everyone's personal details, so protect them like the site itself.
- **Delete old backups**, for example after 30 days. People who delete their account expect to be gone, and they stay in backups until those are deleted.
- **Keep a copy of `.env.production`** somewhere safe and separate, such as a password manager.
- **Look at the log** now and then. A folder ending in `.unfinished` means that a backup failed.

### Restore

This replaces everything now on the site with the backup. It checks the files first and asks you to confirm.

```bash
bash scripts/restore.sh /var/backups/vanshavali/vanshavali-20270101-203000
```

After a restore, accounts and trees deleted since that backup are back. Delete them again if their owners had asked for it.

Practise this once on a spare server before launch, then every few months. On a new server, follow "First start" and then restore.

## Updating

```bash
bash scripts/backup.sh /var/backups/vanshavali
git pull
bash scripts/prod.sh up -d --build --wait
```

The site is unavailable for about half a minute. Changes to the database happen by themselves at start-up and cannot be undone by going back to older code, so to go back, check out the old version and restore the backup.

Every month, also install the server's own updates, and refresh the base images with `bash scripts/prod.sh build --pull`, then start again as above.

## When something is wrong

| Problem | Look at |
|---|---|
| Is everything running? | `bash scripts/prod.sh ps` |
| Errors in the site | `bash scripts/prod.sh logs --tail 100 backend` |
| No padlock | `bash scripts/prod.sh logs web`. Usually the domain does not point here yet, or port 80 is closed |
| Codes do not arrive | The backend log, then the email provider's own log and the spam folder |
| Disk is full | `df -h`, then `docker image prune` and old backups |

Logs hold no names, dates or other family details. Never run `prod.sh down -v`: the `-v` deletes the database and all photos.

## Known limits

- One server means that the site is down while that server is.
- Limits on attempts are counted in memory, so they start again after a restart, and they would need shared storage if you ever run several backends.
- Photos are on the server's disk. `PhotoStorage` is the place to add S3 or similar later.
