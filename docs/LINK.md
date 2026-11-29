# Linking two devices with a code: proposed design

**Status: L1 to L3 are done, with `linkOff: true`: nothing on the site leads to it. It can be tried at `/backup?link=try` (`linkPreview`), which is unlisted and is not a password. The new promise on the pages and switching it on wait for approval.**

## What it is

Two of a person's own devices, both open at the same time, bring each other up to date. A code joins them; the work passes between them encrypted, through a small relay that stores nothing. It is not an account, a sync service, or a backup.

1. **Link a device** on one shows six digits, good for five minutes.
2. The digits are typed on the other.
3. Both show the same second number. **Do they match?** Yes is pressed on each.
4. Each says what it would add, as Add from this file does now. **Add** is pressed on each.

## What it must not do

- **The relay must not be able to read what passes through it**, nor write any of it, or who used it, to disk.
- **A person must not be joined to a stranger**, by a wrong digit or on purpose.
- **A device sends nothing before the person at it has said the numbers match**, and nothing is changed before Add. (The relay could answer for the other device, so one wrong Yes is enough to send that device's work to somebody in between. Compare both screens before pressing on either.)
- **API keys and permissions are never sent.** What is sent is exactly a `.utenat` backup.
- **What arrives is trusted no more than a file from anyone.** It goes through the same checks.

## How the two become sure of each other

Six digits cannot be a secret: they can be guessed. So they are only a meeting place, and the second number is what proves there is nobody in between. This is the way Bluetooth pairing and encrypted calls do it, and needs only the browser's own cryptography (WebCrypto), so no library is added.

| Step | First device (A) | Second device (B) |
| --- | --- | --- |
| 1 | Makes a fresh P-256 key pair and 16 random bytes; sends SHA-256 of its public key and those bytes: a promise | |
| 2 | | Makes its own; sends its public key and 16 random bytes |
| 3 | Sends its public key and bytes | Checks them against the promise, and stops if they differ |
| 4 | Both work out the shared secret (ECDH), and from it and everything said so far (HKDF-SHA-256): a key for each direction, and the six-digit number shown | the same |

**Why the promise in step 1.** Without it, somebody in between could try keys until the two numbers happened to agree. With it they must commit before seeing anything, and have one chance in a million each time. They can learn the two numbers first and cut the link when they differ, and so try again whenever the person does; a link cut after something joined says so.

After both say Yes, each sends the backup in pieces, each sealed with AES-256-GCM under that direction's key. A piece carries its place in the order and whether it is the last, so none can be dropped, repeated, reordered, or cut off without its being noticed. A failure at any step ends the link; there is no "continue anyway". Keys are made anew for every link, cannot be exported, and go when the page does.

**What this does not protect against.** The relay and the site are on one server. Somebody who took the server over could change the page itself, and then no page's cryptography helps. That is true of every website, and the Security page will say so in those words.

## The relay

Two files, `relay/relay.ts` and `relay/server.ts`, on Node, with no packages. `relay/start.sh` starts it with Node's permissions: it may read its own files and the settings, and may write no file and start no program. It listens on 127.0.0.1 only, behind nginx, at `/link/`. Plain requests, not WebSockets: the content security policy stays as it is, and there is no protocol to implement.

| Request | Does |
| --- | --- |
| `POST /link/new` | Makes a link; answers with its code and A's token |
| `POST /link/join` | Takes the code, once; answers with B's token |
| `POST /link/send` | Hands a piece to the other side; waits if it has two not yet taken. Before the join, only A's promise (32 bytes) |
| `POST /link/take` | Takes the next piece, waiting up to 25 seconds |
| `POST /link/end` | Ends the link at once |

- **In memory only.** A link is gone when it ends, half an hour after it is joined, when either device has been quiet for 90 seconds, or when the program restarts. A piece is gone when it is taken.
- **A code works once.** If a stranger guesses it first, the person's own device is told it has been used, the numbers do not match, and nothing has been sent.
- **Tokens** are 32 random bytes, sent in a header, never in an address, and compared in constant time.
- **Limits,** all in `utenat.config.ts`: links open at once (50, and six from one address), requests one address may have waiting (30), pieces (256 KB, so that many links at once stay within its memory), everything held at once (64 MB), a link's total (300 MB each way), new links and wrong codes per address, and wrong codes altogether, past which no codes are accepted for a minute. With 50 links open and 100 wrong codes a minute, a guess at random finds somebody's link about once in three and a half hours, and then meets the second number.
- **Origin** must be utenat.com; only `POST` with the app's own content type is read, so another site cannot call it.
- **No logs of use.** The program logs its starting, stopping, and faults, with no address, code, or size. Addresses are counted in memory for the limits, and forgotten within the hour.

**nginx** must not write pieces to disk either, which it does by default: `access_log off; proxy_request_buffering off; proxy_buffering off; proxy_max_temp_file_size 0;` and a body limit. This is one of the things checked after it is installed, by watching the temp folders while a large link runs.

## Copyright

A person's own texts, which may be in copyright, pass through the server **encrypted, and are not stored**. The relay holds a few megabytes of them in memory, for seconds, without the key. That is as near to "not handling it" as anything that passes through a server can be. Passing it directly between devices (WebRTC) was considered: it needs a second server for about one network in six, reveals each device's address to the other, and is much more to secure. This is not legal advice.

## On the screens

- **Backup**, a new shelf above Open a backup: **Link a device**, with "Show a code" and "Type a code".
- The code is shown large, in two groups of three, and read out by a screen reader as digits. The box takes digits with a number pad, and paste.
- Time is never short without a way round it: a code can be renewed, and nothing is lost by its running out (WCAG 2.2.1).
- The second number: large, with **They do not match** and **They match**, neither chosen beforehand, and neither working for the first second and a half, so that a press meant for what was there before does nothing. Not matching ends the link and says plainly that nothing was sent.
- While sending: how much has gone, and **Stop**. The page asks the phone to stay awake; if the phone sleeps, the link ends and says so.
- Then the list of what would be added, and **Add**. Each device decides for itself.
- **It works in Safari and in the Home Screen app,** each of which is a device of its own here. The two on one phone can be linked too, by switching between them, if the phone keeps both open; that is to be tried on a real one.

The promise on the home, Security, and README pages changes from "nothing is ever sent" to: *nothing you make is sent anywhere, unless you link two of your devices; then it goes to the other one, encrypted, and is not kept.*

## Off switches

- `linkPreview: ''` takes the preview off at the next deploy.
- `linkOff: true` in `utenat.config.ts` takes it off the site at the next deploy. The relay does not read this: its daemon is stopped separately.
- Stopping the daemon in Forge ends it at once, for everyone. The screens then say that linking is not available, and everything else works as before. **The static site never depends on the relay.**

## Tests and review

- The cryptography, against a relay made hostile: one that swaps keys, drops, repeats, reorders, cuts off, or alters pieces, replays an old link, or answers with rubbish. Every one must end with nothing sent or nothing added.
- Two real browsers linked through the real relay, in Chrome's and Safari's engines, both ways round, with progress made on both.
- The relay: every limit, slow and silent clients, wrong tokens, restarts in the middle, memory under load.
- That no piece is written to disk.
- A red and blue team review **before** it is switched on, and the findings published, as for the rest. (The merge that this depends on had eight, found after it was released. This is not to be released in that order.)

## Installing it on the droplet

In this order. Each step can be undone by itself, and none of them can take the site down: Forge refuses an nginx file that does not pass its own test.

**1. Look first.** Over SSH, as `forge`:

```bash
cd ~/utenat.com
git log -1 --oneline
ls relay/start.sh
nproc; free -m; swapon --show
grep -E 'worker_(processes|connections)' /etc/nginx/nginx.conf
```

The relay accepts up to 250 connections, and each is two of nginx's: 500. `worker_connections` is for each worker, and is shared with every other site on the droplet. If it is under 2048, raise it (or lower the relay's number) before step 3. If there is swap, the system could write some of the relay's memory there, where it is encrypted as it is everywhere else in the relay.

**2. The daemon.** In Forge, on the server, Background processes (called Daemons before), New:

| Setting | Value |
| --- | --- |
| Command | `bash relay/start.sh` |
| Directory | `/home/forge/utenat.com` |
| User | `forge` |
| Processes | 1, and never more: a link lives in one process's memory |
| Start seconds | 1 |
| Stop seconds | 5 |
| Stop signal | SIGTERM |

Its log should say only "The relay has started." Then, over SSH:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST -d '' -H 'Origin: https://utenat.com' -H 'Content-Type: application/octet-stream' http://127.0.0.1:4190/link/new
ss -ltn | grep 4190
```

200, and an address of `127.0.0.1:4190`, not `0.0.0.0` or `*`.

**3. nginx.** In Forge, the site's Edit Nginx configuration: copy what is there somewhere safe, then replace all of it with `deploy/nginx/utenat.conf`. Then, from any machine, the same request to `https://utenat.com/link/new` answers 200.

**4. That nothing is written to disk.** In the `/link/` block only, for this test only, change `error_log /dev/null crit;` to `error_log /var/log/nginx/link-check.log warn;` and save. nginx warns there each time it puts a request or an answer in a temporary file. (Watching the temp folder is not enough: nginx removes each file too soon to be seen.) Run a large link, then:

```bash
sudo ls -l /var/log/nginx/link-check.log
sudo grep -c 'is buffered to a temporary file' /var/log/nginx/link-check.log
```

The file must exist, which shows that nginx was writing to it, and the count must be 0. Then put the line back, save, and `sudo rm /var/log/nginx/link-check.log`: it can hold your address.

**5. Try it** at `https://utenat.com/backup?link=try`, in a browser on each device. A Home Screen app has no address bar, so that can be tried only once it is switched on.

**After a change** to `relay/` or to `link` in the settings, restart the process in Forge: a deploy does not.

**To take it all off:** stop the process; or put back the nginx file copied in step 3.

## Order

| | |
| --- | --- |
| L1 | The relay and its tests, on your machine and mine only |
| L2 | The cryptography and the screens, with `linkOff: true` |
| L3 | The red and blue team review, and its fixes |
| L4 | The daemon and nginx; checked on the server; a try with your iPhone |
| L5 | Switched on; the promise on the pages changed the same day |

## Decisions asked for

1. **A relay on your droplet, that stores nothing**, rather than direct connections or accounts.
2. **Six digits, and a second number to compare.** (Leaving the second number out would be simpler, and would mean trusting the server.)
3. **Both devices add; neither replaces the other.** Starting fresh stays with the file.
4. **The promise on the pages**, in the words above.
5. **No login.** Nothing about anyone is stored.
