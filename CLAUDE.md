# Project instructions

- Never commit or push directly to `main`, even if the user explicitly asks for it while requesting a change. Use a branch and open a pull request instead, and say that you did.
- After each change, commit it, push the branch and open a pull request without asking first. If an open pull request already covers the work, add to that one.
- Do not merge pull requests unless the user asks for the merge itself.
- Before restarting the server, check `/api/reports` for a report that is `waiting` or `working`; a restart stops the agent.
