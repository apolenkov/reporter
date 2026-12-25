# WeeklyReport: the stand for testers

Your own application on your own computer: Kubernetes, your own sign-in
through Keycloak, mail in Mailpit, PDF. The images build on your machine with
one command; you do not need an image registry.

## What you need

- **OrbStack** or **Docker Desktop** with Kubernetes enabled.
- **6 GB of RAM** free for the cluster and **25 GB** on disk (with the images
  and the build cache), and internet access for the first build.
- `kubectl`, `helm`, `openssl`, `envsubst`, `curl`, and also Node 26 and
  `pnpm` (you need them to load the demo data).
- A copy of the repository: `git clone https://github.com/apolenkov/reporter.git`.
- `docker` (OrbStack and Docker Desktop both have it).
- Free ports `8080`, `8081`, `8026`. If another stand already runs on the
  machine, stop it — or start a second one next to it on other ports and in
  another namespace:

  ```bash
  NS=wr-tester-2 STATE_DIR=~/.local/state/wr-tester-2 \
    APP_PORT=9080 KC_PORT=9081 MAIL_PORT=9026 deploy/tester-kit/start.ts
  ```

## Starting

```bash
cd weeklyreport
deploy/tester-kit/build-images.ts          # builds wr/{api,migrate,web,backup}; the tag = the commit of your copy (10–15 minutes)
deploy/tester-kit/start.ts                 # raises the stand on the freshest built images
deploy/tester-kit/start.ts --tag <sha>     # images of another commit (first build-images.ts --tag <sha>)
deploy/tester-kit/start.ts --registry <prefix>   # images from your own registry instead of local ones
```

The first start takes several minutes. At the end the script prints the
addresses and the passwords. It is safe to run again: it re-establishes page
access if that was lost.

## Addresses and users

| What     | Address                                                              |
| -------- | -------------------------------------------------------------------- |
| Stand    | http://localhost:8080 (the **Sign in** button, sign-in through SAML) |
| Mail     | http://localhost:8026 (Mailpit, every letter of the stand)           |
| Keycloak | http://localhost:8081 (`admin`, the password is in `secrets.env`)    |

Users: `lead1@weeklyreport.local` (a lead), `head@weeklyreport.local` (the
head), `viewer@weeklyreport.local` (a viewer), `admin@weeklyreport.local` (an
admin). The passwords are printed by `start.ts` and saved in the file
`~/.local/state/wr-tester/secrets.env`.

## Sign-in with a role button

On the Keycloak sign-in page, above the form, there are four buttons:
**Lead**, **Head**, **Viewer**, **Admin**. A button puts the role's login and
password into the form and submits it, that is the sign-in goes through
ordinary SAML, and you do not need to type a password. The theme
`weeklyreport-test` lies in `keycloak-theme/`; `setup.ts` substitutes the
passwords from `secrets.env` into it and puts it into Kubernetes as the
ConfigMap `keycloak-theme`, so the passwords never reach Git. The theme works
only on this local stand. If you need another user, type the login and the
password by hand into the form below the buttons.

Frequent sign-ins one after another from one address hit the application limit
(`rate_limit_exceeded`, wait a minute).

## Reset and stop

- `deploy/tester-kit/reset.ts` erases the stand's database and loads the demo
  data again (it will ask for "yes"). Before a reset it suspends the CronJob
  `backup` and waits up to 10 minutes for a running backup to finish; if the
  backup has not finished, the reset refuses before touching the database. On
  exit the CronJob returns to its previous state.
- `deploy/tester-kit/stop.ts` removes the stand together with its data. The
  passwords stay in `~/.local/state/wr-tester`.
- After the product rename the stand uses the role and the database
  `weeklyreport`. Recreate the old stand (`stop.ts` removes the namespace) or
  create the role `weeklyreport` on the existing database by hand
  (`CREATE ROLE weeklyreport …`).

## Interface walk

Moved to [Interface walk](ui-crawl.md#interface-walk).

## Full run with database and handler analysis (`full-run.ts`)

Moved to [Full run with database and handler analysis (`full-run.ts`)](full-run.md#full-run-with-database-and-handler-analysis-full-runts).

## Why the stand has no e2e

e2e (`pnpm test:e2e`) is incompatible with this stand. It works only with the
application started from sources (`pnpm dev`) in the dev sign-in mode on the
`weeklyreport_e2e` database. `E2E_BASE_URL` sets the application address, but
e2e still signs in through `/auth/dev-login`, calls `dev.runtimeTarget` and
resets the database itself. On the stand the sign-in goes through SAML, there
is no dev mode, so e2e will not run here.

The browser checks on the stand are `walk.ts` (the interface walk) and
`full-run.ts` (the full run with database analysis). The `e2e` step in
`full-run.ts` is always skipped with this explanation; the `--no-e2e` flag
removes only the record itself.

## When something does not work

| Symptom                        | What to do                                                                                     |
| ------------------------------ | ---------------------------------------------------------------------------------------------- |
| "Kubernetes context is …"      | Turn on Kubernetes in OrbStack or Docker Desktop and choose its context.                       |
| "Image wr/… is missing"        | Run `build-images.ts` (with the same `--tag` as `start.ts`).                                   |
| The stand fails on a migration | Rebuild the images with `build-images.ts`: it checks the Prisma engine in `wr/migrate` itself. |
| "Port … is busy"               | Free the port and run `start.ts` again.                                                        |
| The page does not open         | Run `start.ts` once more.                                                                      |
| "Too many requests" on sign-in | Wait a minute: requests to `/auth` are rate limited.                                           |

## How to report a problem

Attach to your report: what you did, expected and got, a screenshot and the
output of the commands:

```bash
kubectl -n wr-tester get pods
kubectl -n wr-tester logs deploy/api --tail=100
```

## Load

`deploy/tester-kit/load/read-pages.ts` — a k6 scenario that reads pages (the
lead and the head, 20 users, 3 minutes):
`LEAD_PW=… HEAD_PW=… k6 run deploy/tester-kit/load/read-pages.ts` (the
passwords are `PW_LEAD1` and `PW_HEAD` from `secrets.env`).
