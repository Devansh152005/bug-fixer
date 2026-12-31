# Patchwork: a website that fixes its own bugs

Patchwork is a one-page Flask app with a small shopping-basket site inside it. You mark a bug on a screenshot and add a note. An AI agent edits the basket site's code, the server checks the result, and the basket site reloads with the fix in place.

- [Decisions, known problems and unfinished parts](DECISIONS.md)
- [AI log](AI_LOG.md)
- [Video script](video/SCRIPT.md) and [how the video was made](video/PROMPTS.md)

## How it works

1. **Report:** "Report a bug" captures everything visible in the tab, without asking for screen sharing. Scroll first if the problem is out of view. If that fails, you can upload a screenshot.
2. **Mark:** draw on the screenshot and type a short note.
3. **Send:** the server saves the report in SQLite and links the note to one of its checks. If it can't, it asks for more detail and stops. Otherwise the report joins a queue. Reports run one at a time, in the order they were saved.
4. **Fix:** the server copies the three basket-site files and the screenshot into a temporary folder and starts the agent there.
5. **Check:** changed files are copied back and checked. A verified fix becomes its own Git commit. Anything else is discarded, and the report says why.
6. **Reload:** the page shows waiting, working, then fixed or not fixed, with the agent's explanation. After a fix, the embedded basket site reloads.

"Undo last fix" reverts the latest fix with a new Git commit.

The app never commits to `main`, even if a note asks for it. If `main` is checked out, it first switches to a new branch named after the report, such as `fix/<report id>`. Later fixes stay on that branch.

| Path | Purpose |
|---|---|
| `app.py` | Server, queue, agent runner, checks and undo |
| `templates/`, `static/` | The reporting page |
| `demo/` | The basket site, which the agent can change |
| `font_colors.py` | Reads font color requests and checks the result |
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

## Change any font color

Circle the text on the screenshot and write "Change this to red", or name the text in the note:

- "Change the main heading color to purple"
- "Make the prices dark blue"
- "Set the basket total font color to #ff6600"
- "Change all text to teal"

Colors can be any CSS color name, a hex code, `rgb()` or `hsl()`. The text can be anything on the page: the basket site or Patchwork itself. If you name text instead of circling it, the names the app understands are in `TEXT_TARGETS` in `font_colors.py`. One report sets one color. Repeated text shares a style, so circling one price recolors every price. If the text or color isn't clear, the app asks for more detail and doesn't start the agent.

Colors for Patchwork itself are saved in `static/colors.css`, the only file outside `demo/` that the agent can change.

The change is kept only if exactly that text got exactly that color, no other style changed, and no behavior check broke. The contrast check is skipped when you recolor the "Fresh today" label, so you can choose a hard-to-read color. "Undo last fix" works as usual.

## Plant the four bugs again

The planted bugs live in `demo/`. Three are fixed at the moment; only the "Hide completed" bug is still there. To bring them all back at once:

```powershell
git checkout 7e7a59d -- demo
git commit -m "Restore the planted bugs"
```

The app reads `demo/` directly, so just refresh the page. Always commit after planting a bug: the app won't start the agent while `demo/` has uncommitted changes.

To plant one by hand, make the change below in the fixed code. The agent may word its fix differently each time, so look for the line that does the job described.

**1. Looks wrong: the "Fresh today" label is too pale** (`demo/styles.css`, `.fresh-label`)

Set the text color to almost the same shade as the background:

```css
background:#faf9f2;color:#dbddce;
```

Report it with: "Fresh Today is not visible clearly". Check: `visual`.

**2. Counts wrong: the badge counts rows, not quantities** (`demo/app.js`, `renderBasket`)

Replace the statement that sets `#cart-count` with:

```js
document.querySelector("#cart-count").textContent = basketItems.length - basketItems.filter((item) => item.completed).length;
```

Report it with: "Basket badge shows 2 but the quantities add up to 3". Check: `count`.

**3. Agent gets it wrong: two totals ignore the discount** (`demo/app.js`, `renderBasket` and `renderDelivery`)

The bug has to be in both places, each with its own calculation. That is what tempts the agent to fix only one. Delete the shared `basketTotal` function if it exists. In `renderBasket`, set the total with:

```js
const total = basketItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
document.querySelector("#cart-total").textContent = `$${total.toFixed(2)}`;
```

In `renderDelivery`, set `spent` with:

```js
const spent = basketItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
```

Report it with: "The basket total ignores the 10% multi-buy discount". Check: `total`.

**4. Extra bug: a completed row disappears** (`demo/app.js`, the `#hide-completed` click handler)

After the `renderBasket()` call inside that handler, add:

```js
const filterSnapshot = hideCompleted;
window.setTimeout(() => {
  if (filterSnapshot) {
    document.querySelectorAll("#items .completed").forEach((row) => row.remove());
  }
}, 1500);
```

To see it, click "Hide completed" on and off within 1.5 seconds. Report it with: "Completed item disappears after I turn Hide completed off". Check: `filter`.

The "Unclear report" case needs no planted bug. Mark anything that is correct and write "This looks wrong".

## Add a new bug with its own check

A bug needs a check before the agent can work on it. Without one, the app can't prove a fix, so it asks for more detail and never starts the agent. This example adds a bug where a ticked item can't be unticked.

**Step 1. Write the check while the site still works.** In `tests/demo-check.cjs`, add a branch before `} else if (testCase === "filter") {`:

```js
} else if (testCase === "untick") {
  const items = elements.get("#items");
  // Garden tomatoes (id 3) starts ticked, so one click should untick it.
  items.listeners.click({ target: { closest: () => ({ dataset: { id: "3" } }) } });
  assert.doesNotMatch(items.innerHTML, /class="item completed"/,
    "Clicking a ticked item should untick it.");
```

The checks run `demo/app.js` against a small imitation of the page. If your bug uses a new element, add its selector to the list near the top of that file.

**Step 2. Register the check.** In `app.py`, add it to `DEMO_CHECKS`:

```python
"untick": "unticking a completed item",
```

**Step 3. Link notes to the check.** In `identify_case` in `app.py`, add this before `return None`:

```python
if any(word in text for word in ("untick", "uncheck")):
    return "untick"
```

The first match wins, so choose words that no earlier check uses. For example, a note containing "badge" always goes to `count`.

**Step 4. Test the link.** Import `identify_case` from `app` in `tests/test_app.py` and add this test to the class:

```python
def test_untick_note_is_linked_to_its_check(self):
    self.assertEqual(identify_case("I can't untick Garden tomatoes"), "untick")
```

**Step 5. Confirm that the check passes on the working site.**

```powershell
node tests/demo-check.cjs untick
python -m unittest discover -s tests
```

**Step 6. Plant the bug.** In `demo/app.js`, in the `#items` click handler, change `item.completed = !item.completed;` to:

```js
item.completed = true;
```

**Step 7. Confirm that the check now fails.** Run `node tests/demo-check.cjs untick` again. If it still passes, it doesn't detect the bug, and the app would reject every fix.

**Step 8. Commit, then restart the app.** `app.py` changed, so refreshing the page isn't enough.

```powershell
git add app.py demo tests
git commit -m "Add the untick bug and its check"
python -m flask --app app run --port 5001
```

**Step 9. Report it** with "I can't untick Garden tomatoes". The report should end as "fixed", with a new commit from the agent.

**If it doesn't work:**

| What you see | Likely cause |
|---|---|
| "I can't tell which problem this describes" | The note contains none of your words from step 3, or the app wasn't restarted |
| "The demo files have local changes" | The planted bug wasn't committed |
| "...check still fails, so the change was discarded" | The agent's fix was wrong or incomplete; send a more precise note |
| "no automatic check could confirm" | The check already passed before the fix, so it doesn't detect the bug |
| "broke another check" | The agent's fix damaged something else and was discarded |

## Tests

```powershell
python -m unittest discover -s tests -v
node tests/demo-check.cjs visual
node tests/demo-check.cjs count
node tests/demo-check.cjs total
node tests/demo-check.cjs filter
```

Each `demo-check` command fails while its bug is present. At the moment only `filter` fails. The unit tests pass either way.
