# TableTalk backend

Plain Python (3.9 or newer), with no packages to install. It serves the menu, stores guest feedback, and runs the
console with a login for each cafe. The full list of addresses is at the top of `app.py`.

## Try it on this computer

```bash
node backend/export-menu.mjs > lorella.json
python3 -m backend.manage add-cafe lorella lorella.json
python3 -m backend.manage set-password lorella lorella
python3 -m backend.run
```

Menu: http://localhost:5190/?r=lorella&t=12 · Console: http://localhost:5190/console/

## Files

| File | What it does |
|---|---|
| `app.py` | Every address, the checks on what is sent, and who may do what |
| `menu.py` | Lays the console's changes over the original menu |
| `security.py` | Passwords and login tokens |
| `storage.py` | Where data is kept. `FileStorage` uses the folder `backend/data` |
| `wsgi.py` | Entry point for a production server; lists the settings |
| `manage.py` | Adds a cafe, sets a password |
| `run.py` | Menu, console and backend together, for trying out only |

## Putting it online

1. Run `backend.wsgi:application` with any WSGI server and set `TABLETALK_SECRET`. On Lambda, use a WSGI adapter.
2. **Storage:** `FileStorage` needs one server with a disk that is kept and backed up. Lambda, or several servers, needs a
   database: write a class with the methods of `Storage` and pass it to `create_app()` in `wsgi.py`. `save_edits` must be
   all-or-nothing, and `hit` must count in the shared database.
3. **Same address:** serve the menu files, `/console/` and `/api/` from one domain, over HTTPS. The backend sends no CORS headers.
4. In `index.html`, before `js/main.js`:
   `<script>window.__TABLETALK_CONFIG__ = { apiBaseUrl: "/api", useMocks: false };</script>`
5. Set `TABLETALK_TRUSTED_PROXIES` to the number of proxies or load balancers in front, or everyone shares one limit.
   API Gateway and CloudFront also cap request sizes: photos are sent as base64, a third larger than the file.
6. Never publish `backend/` with the menu files.

Not included: table ordering and guest phone login. The menu has both switched off.

## Tests

```bash
python3 -m unittest discover -s backend/tests -t .
```
