# Prompts to use, in order

For the owner. Run `/clear` before each prompt. To see where the project stands, open the progress table in `PLAN.md`.

1. Stage prompt for Stages 1, 2, 3, 4 and 5
2. Checkpoint review prompt
3. Stage prompt for Stages 6 and 7
4. Final review prompt

## Stage prompt

Replace `[N]` with the stage number.

```text
Read SPEC.md and PLAN.md. Implement Stage [N] only.

First, give me a short plan and the files you'll touch, then wait for
my OK. After that, build it with tests.

Before calling it done, run the tests, linter and build, then run the
app and check the real user flow. Show me the actual output.

Finish by updating PLAN.md and committing, then tell me:
- how to try it myself
- the key decisions, and one alternative you rejected
- anything incomplete or risky
- 3 interview questions about this stage, without answers

Then stop.
```

## Checkpoint review prompt

```text
Read SPEC.md, PLAN.md and CLAUDE.md. Do the "Checkpoint review" section
only. Show me the ranked findings, then stop. Don't fix anything yet.
```

## Final review prompt

```text
Read SPEC.md, PLAN.md and CLAUDE.md. Do the "Final review and release" section.

Part 1: Use a subagent to review the whole project against SPEC.md as a
strict senior engineer who didn't write it. It must run the tests,
simulator and app itself. Cover missing requirements, bugs, security,
performance, accessibility, weak tests and inconsistent UI.
Give each finding a severity, file and line, evidence and suggested fix.
Show me the ranked list, then stop. Don't fix anything yet.

Part 2, only after I approve: fix the approved findings with tests, then
complete the rest of the section, including CI, deployment, health check,
logging and README. Show me the actual output, then stop.
```

## If a stage was interrupted

```text
Read SPEC.md and PLAN.md, then check the git log and any uncommitted
changes. Tell me what is finished and what is left in the current stage,
then wait for my OK before continuing.
```
