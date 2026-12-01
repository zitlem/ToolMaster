# Tool Master

Shop tool and job registry for a machine shop: tools, holders, job setups,
Mazatrol mill programs, setup photos and printed setup sheets. One computer runs
the server; every other computer opens it in a web browser.

Needs [Node.js](https://nodejs.org) 24 or newer and, for updates, git. There are
no packages to install and nothing to build. No internet is needed to run it.

## Install

    git clone https://github.com/zitlem/ToolMaster.git
    cd ToolMaster

| System  | Run                                      |
|---------|------------------------------------------|
| Linux   | `./start.sh`                             |
| macOS   | `./start.sh`, or double-click `start.command` |
| Windows | double-click `start.bat`                 |

It prints the address: normally `http://localhost:8420` on the server itself and
`http://<server address>:8420` from other computers.

On Linux, to have it start with the computer:

    sudo ./scripts/install-linux.sh

If other computers cannot connect, allow the port through the firewall
(Ubuntu: `sudo ufw allow 8420/tcp`).

## Update

    ./update.sh          # Windows: update.bat

Run it as the same user that runs the server, **without sudo**. It:

1. backs up the data,
2. downloads the new version,
3. tries it on a copy of the database,
4. restarts the running server and checks that it answers.

If the new version fails, the previous one is put back. Open browser tabs offer
a **Reload** button once the new version is running. If you keep the data
somewhere else, pass the same `--data` folder to `update.sh`.

## Bring in data from the single-file version

    node toolmaster.js import /path/to/old-data-folder

Point it at the old data folder (the one with `tools.json`). It can be run again:
records already imported are left as they are, so later changes made in the old
app to the same records do **not** come across.

## Data and backups

Everything is in `data/`, which updates never overwrite:

- `toolmaster.db` — tools, jobs, holders, machines and settings (SQLite)
- `files/` — photos and programs, named by a fingerprint of their contents
- `backups/` — a copy made daily while the server runs, and before each update;
  the newest 30 database copies are kept

Those backups are on the same disk. Copy them somewhere else too:

    node toolmaster.js backup /mnt/usb/toolmaster-backup

To restore: stop the server, copy a `toolmaster-*.db` over `data/toolmaster.db`,
delete `toolmaster.db-wal` and `toolmaster.db-shm` if present, copy the backup's
`files/` into `data/files/`, and start the server.

To get ordinary folders with readable file names:

    node toolmaster.js export /path/to/empty-folder

Options: `--data /some/folder` (or `TOOLMASTER_DATA`), `--port 9000`,
`--host 127.0.0.1`.

## Several people at once

Changes show up on other computers within about 5 seconds. If two people change
the same record, the second is asked which version to keep. If the server cannot
be reached, the page says so and saves when it is back — keep it open.

## Security

There are no logins: anyone who can reach the server can view and change
everything. Run it on a trusted shop network only, never open to the internet.

Never commit `data/` or machine programs to this repository.

## Limits

- Send and Receive to the machines are simulated, per browser.
- Each browser keeps all records in memory and searches them itself. Tried with
  5,000 tools and 5,000 jobs.
- Files belonging to deleted records stay in `data/files/`.

## Development

    npm test

The browser test is skipped unless `playwright-core` is present
(`npm install --no-save playwright-core`; it drives the installed Chrome).

    toolmaster.js   command line
    server/         db.js (storage), http.js (web server), transfer.js (import/export)
    static/         browser app: ui.js (screens), store.js (sync),
                    app.js (tools, jobs, drawings, printing), mach1.js (Mazatrol)
    scripts/        update.js, install-linux.sh

A change to the database layout goes in as a new entry at the end of
`MIGRATIONS` in `server/db.js`.

## License

GPL-3.0. `static/mach1.js` is from [MACH1](https://github.com/zitlem/MACH1),
also GPL-3.0.
