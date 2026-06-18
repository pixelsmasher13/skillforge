# PRD Writer

Turn a rough feature brief into a crisp Product Requirements Document. Use when
the user says "write a PRD", "spec this out", "draft requirements", or hands you
a loose feature idea that needs structure.

## Before writing

Extract or ask for the essentials. If fewer than three are known, ask targeted
questions first — do not invent them:

- **Problem**: what user pain or business need does this address?
- **User**: who specifically experiences it?
- **Outcome**: what changes when this ships? How is success measured?
- **Constraints**: deadline, platform, compliance, dependencies.

## Document structure

Produce the PRD in this order. Keep it tight — a good PRD is skimmable.

### 1. Summary
Two or three sentences: what we're building and why now.

### 2. Problem statement
The user pain, with evidence (data, quotes, support tickets) when available.
State the cost of doing nothing.

### 3. Goals & non-goals
- **Goals**: 2–4 outcomes, each measurable.
- **Non-goals**: explicitly out of scope, to prevent creep.

### 4. Success metrics
Name the primary metric and its target (e.g. "activation rate +5pp in 60 days").
Add guardrail metrics that must not regress.

### 5. User stories
```
As a <persona>, I want <capability>, so that <benefit>.
```
Order by priority. Tag each P0 / P1 / P2.

### 6. Requirements
- **Functional**: numbered, testable statements ("The system must …").
- **Non-functional**: performance, accessibility, security, privacy.

### 7. UX notes
Key flows, edge cases, empty/error states. Link mockups if they exist.

### 8. Acceptance criteria
Per requirement, a checkable condition. These become QA's test basis.

### 9. Risks & open questions
Known unknowns, dependencies, and assumptions that need validation.

### 10. Rollout
Phasing, feature-flag plan, metrics to watch, rollback trigger.

## Writing rules

- **Specific over vague.** "Loads in under 200ms at p95", not "is fast".
- **Testable requirements.** If QA can't verify it, rewrite it.
- **One source of truth.** Don't restate the same requirement three ways.
- **Decisions, not options.** Record the choice and the reason; park alternatives
  in an appendix.
- **Right altitude.** Describe *what* and *why*; leave *how* to engineering unless
  it's a hard constraint.

## Checklist

- [ ] Problem, user, and measurable outcome are explicit.
- [ ] Goals and non-goals both present.
- [ ] Every requirement is testable and has acceptance criteria.
- [ ] Success metric has a number and a timeframe.
- [ ] Risks and open questions captured, with owners where possible.
