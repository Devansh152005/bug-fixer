# Patchwork: a website that fixes its own bugs

Patchwork is a one-page Flask app with a small shopping-basket site inside it. You mark a bug on a screenshot and add a note. An AI agent edits the basket site's code, the server checks the result, and the basket site reloads with the fix in place.

- [Decisions, known problems and unfinished parts](DECISIONS.md)
- [AI log](AI_LOG.md)
- [Video script](video/SCRIPT.md) and [how the video was made](video/PROMPTS.md)

## How it works

1. **Report:** "Report a bug" captures the screen. If capture isn't available, you can upload a screenshot.
2. **Mark:** draw on the screenshot and type a short note.
3. **Send:** the server saves the report in SQLite and links the note to one of its checks. If it can't, it asks for more detail and stops. Otherwise the report joins a queue. Reports run one at a time, in the order they were saved.
4. **Fix:** the server copies the three basket-site files and the screenshot into a temporary folder and starts the agent there.
5. **Check:** changed files are copied back and checked. A verified fix becomes its own Git commit. Anything else is discarded, and the report says why.
6. **Reload:** the page shows waiting, working, then fixed or not fixed, with the agent's explanation. After a fix, the embedded basket site reloads.

"Undo last fix" reverts the latest fix with a new Git commit.

| Path | Purpose |
|---|---|
| `app.py` | Server, queue, agent runner, checks and undo |
| `templates/`, `static/` | The reporting page |
| `demo/` | The basket site, the only code the agent can change |
| `tests/demo-check.cjs` | Behavior checks that decide whether a fix counts |
| `tests/test_app.py` | Unit tests, which use a fake agent |

## Run it

You need Python 3.11 or newer, Node.js, Git, and GitHub Copilot CLI. These commands are for Windows PowerShell:

```powershell
npm install -g @github/copilot
copilot login
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m flask --app app run --port 5001
```

Open <http://127.0.0.1:5001>. If your Python creates `.venv\bin` instead of `.venv\Scripts` (MSYS2 does), use that folder.

No key is stored in this repository; Copilot CLI uses its own sign-in. Your note and screenshot are sent to Copilot, so don't include secrets in them.

Commit any changes in `demo/` before sending a report. The app won't start the agent while that folder has uncommitted changes.

## Agent, time and cost

| | |
|---|---|
| Agent | GitHub Copilot CLI 1.0.129, started by the server without interaction |
| Model | Chosen automatically by Copilot. Every recorded fix in this repository used `gpt-6-luna`. |
| Time per fix | About 15 to 30 seconds |
| Cost per fix | About 0.11 to 0.25 AI credits, reported as 1 premium request per run |
| Time limit | 180 seconds; change it with `AGENT_TIMEOUT_SECONDS` |
| Spending limit | 30 AI credits per run, the lowest Copilot CLI accepts; change it with `AGENT_MAX_CREDITS` |

Time and cost were measured on 29 December 2026.

## The four cases

| Case | Note to send | Result |
|---|---|---|
| Looks wrong | "Fresh Today is not visible clearly" | Fixed in `778fe39` |
| Counts wrong | "Basket badge shows 2 but the quantities add up to 3" | Fixed in `bc1970d`. The badge now adds up quantities instead of counting rows. |
| Unclear report | "This looks wrong" | Not fixed. The app asks for more detail and doesn't start the agent. |
| Agent gets it wrong | "The basket total ignores the 10% multi-buy discount" | Not fixed on the first try, then fixed in `a26071a` after a clearer report |

These are the runs shown in the video. The history also contains earlier fixes of the same bugs, each followed by a revert commit that restored the bug.

**How the agent got it wrong:** the basket total and the free delivery message each calculate the total separately, and both ignore the discount. The agent fixed only the total. The `total` check found that the delivery message was still wrong, so the change was discarded. A second report named both problems, and that fix passed. The agent doesn't always slip: with the first note it missed the delivery message in 5 of 6 tries, and fixed both places in the other.

**What was tried first:** clicking "Hide completed" on and off within 1.5 seconds makes the completed row disappear. The agent fixed that bug correctly on its first completed try, so a harder one was needed. It is still in the demo.

**To try the cases yourself:** three of the bugs are now fixed. Bring them back with:

```powershell
git checkout 7e7a59d -- demo
git commit -m "Restore the planted bugs"
```

## Tests

```powershell
python -m unittest discover -s tests -v
node tests/demo-check.cjs visual
node tests/demo-check.cjs count
node tests/demo-check.cjs total
node tests/demo-check.cjs filter
```

Each `demo-check` command fails while its bug is present. At the moment only `filter` fails. Stop the app before running the unit tests, because one test briefly edits `demo/styles.css` and then restores it.
