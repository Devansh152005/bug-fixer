# Decisions, known problems and unfinished parts

## Decisions

| Decision | Option turned down | Why |
|---|---|---|
| A fix counts only if a check that failed before now passes, and no other check breaks | Trusting the agent's reply, or only checking that the JavaScript parses | The agent can say it is done when it isn't. In the basket total case it reported success after half a fix. |
| If no check can confirm a change, discard it and show "not fixed" | Keeping the change and hoping it is right | "Fixed" should mean something was tested. The cost is that a new kind of bug needs a new check first. |
| The agent works on a temporary copy of the three basket-site files | Running it directly in the repository | Only those three files are copied back, so other edits never reach the project. The one exception is `static/colors.css`, which holds only font colors for the Patchwork page and is included when a report asks for one. |
| The agent gets only file viewing and editing tools | Allowing shell commands | A fix here doesn't need commands, and a hostile note could try to misuse them.|
| The note is described to the agent as untrusted, and hard limits back that up | Relying on the prompt alone | A prompt can be ignored; limited tools, copied files and checks don't depend on the agent obeying. |
| A single queue stored in SQLite | One thread per report, competing for a lock | A lock allows one run at a time but doesn't guarantee the order. |
| A note must be linked to a known check before the agent starts; otherwise the app asks for more detail | A fixed list of vague phrases, or letting the agent decide | The list missed reworded notes. Without a link, the agent could repair something unrelated and the app would call it fixed. |
| Reload only the embedded basket site | Reloading the whole page | The user keeps their place and any report they are writing. |
| Flask, SQLite and plain JavaScript | React, TypeScript and Express | The task is about the repair loop, so the rest stays simple. |

## Known problems

- **Notes are matched to checks by keyword.** A clear note with unusual wording can be sent back for more detail, and a vague note that happens to contain a keyword still starts the agent.
- **Only four behaviors have checks.** Reports about anything else are sent back, and the agent is never started.
- **The visual check measures color contrast only.** It doesn't check text size or compare screenshots.
- **The model isn't pinned.** Copilot chooses it, and one test run used `mai-code-2-flash` instead of `gpt-6-luna`.
- **Undo covers only the latest commit.** Any newer commit blocks it, including the revert from an earlier undo.
- **Restarting the server interrupts the queue.** A running report stays on "working", and waiting reports resume only when a new one is sent.
- **The checks run the agent's JavaScript in Node's `vm` module**, which is not a security sandbox.
- **There is no login.** The app is meant to run only on your own computer.

## Unfinished: what I would do next

1. Give the agent the failed check's message and let it try again by itself, with a limit on the number of tries.
2. Support new kinds of bugs: the agent turns a report into a failing test, and a person approves that test before any code changes. This would also replace keyword matching.
3. Resume or close interrupted reports when the server starts.
4. Pin the model so results are repeatable.
5. Allow older fixes to be undone.
