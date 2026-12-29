# Video script

Quoted lines are spoken. "On screen" describes what is recorded. All demo footage is a real recording of the project running with the real agent. Any sped-up waiting carries an on-screen label with the speed. In section 5, an on-screen note says that this is the second recording of that case.

## 1. What it does

On screen: the site, then a simple diagram: page, server and queue, agent in a temporary folder, checks, Git commit, reload.

> This is Patchwork, a small website that can fix its own bugs. This video was made by an AI agent, under my direction.
>
> The page holds a shopping basket with bugs I planted on purpose. When I report one, a Python server saves the report and puts it in a queue. It then starts GitHub Copilot's command line agent on a temporary copy of the basket's three files. The agent can view and edit files, but it can't run commands. When it finishes, the server runs its own checks. Only a fix that passes is saved to Git and shown on the page.

## 2. Counts wrong: the full loop

On screen: basket badge showing 2; click "Report a bug"; the captured screenshot; circle the badge; type the note; send; waiting and working; fixed; the basket reloads with badge 3; the agent's commit in Git.

Note typed: "Basket badge shows 2 but the quantities add up to 3"

> Here is the full loop for one bug. The basket badge says two, but there are two loaves and one tea still to buy. That should be three.
>
> I click Report a bug, and the page takes a screenshot. I circle the badge, type a short note, and send it.
>
> The report goes to working while the agent reads the code. This wait is sped up.
>
> Now it says fixed, with the agent's explanation. The basket has reloaded by itself, and the badge says three. In the code, the agent fixed the cause. The badge was counting rows, and now it adds up the quantities. The fix is its own Git commit, so the Undo button can reverse it.

## 3. Looks wrong

On screen: the faint "Fresh today" label; report it; sped-up wait; readable label after the reload.

Note typed: "Fresh Today is not visible clearly"

> Next, a visual bug. This Fresh Today label is almost invisible. I report it the same way. The server measures the contrast between the text and its background, and the page reloads with a label you can read.

## 4. Unclear report

On screen: circle the correct tea price; send the note; the "not fixed" reply asking for detail.

Note typed: "This looks wrong"

> Now I mark a price that is correct, and only write, this looks wrong. The project doesn't guess. It never starts the agent, and it asks which part is wrong and what I expected.

## 5. Agent gets it wrong

On screen: basket total $25.25 beside the 10% offer; first report; "not fixed" with the reason; second report; "fixed"; total $23.95 and "Add $1.05 for free delivery".

First note: "The basket total ignores the 10% multi-buy discount"

Second note: "The basket total ignores the 10% multi-buy discount, and the free delivery message also uses the undiscounted total"

> This is the case where the agent gets it wrong. My first attempt at a hard bug was too easy, so I planted another. The basket total ignores a ten percent discount, and the free delivery message makes the same mistake in a separate place.
>
> I report only the total. The agent says it has updated it. But the check finds that the delivery message is still wrong, so the change is thrown away, and the report says not fixed, and why.
>
> I send a clearer report that names both problems. This time both are right, and the check passes.

## 6. One decision

On screen: the `judge_fix` function in `app.py`.

> One decision mattered most. A fix counts only if the check for that bug failed before and passes now, and nothing else broke. The option I turned down was trusting the agent's own answer. As you just saw, it can report success after half a fix. The cost is that a new kind of bug needs a new check first.

## 7. What I would improve

On screen: the known problems and next steps in `DECISIONS.md`.

> With more time, I would improve three things.
>
> First, a second try. You saw me send a clearer report after the check failed. The agent should see that failure and try again by itself, with a limit on the number of tries.
>
> Second, new kinds of bugs. Today, the project can only confirm four. I would have the agent turn a report into a failing test first, and a person would approve that test before any code changes.
>
> Third, restarts. If the server stops during a fix, that report gets stuck. It should be picked up again when the server starts.
>
> The goal is to fix more bugs, without ever saying fixed when it isn't. Thanks for watching.
