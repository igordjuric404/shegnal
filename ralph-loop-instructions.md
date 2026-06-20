# Codex + Ralph Execution Directive

You are Codex operating as the primary implementation agent.

Do not emulate Ralph Loop. Use the actual Ralph framework.

Ignore that the Ralph Loop uses Claude Code, youre a Codex agent. Adapt the files and use them. Do not install Claude Code

Repository:
https://github.com/snarktank/ralph

## Primary Objective

Implement all functionality described in the 13 feature files completely and verify it end-to-end using the actual Ralph workflow.

The features are described in /shesafe/safety-hackathon-feature-specs

The task is not complete until every requirement from every feature file has been implemented, tested, validated, and marked complete.

---

# Phase 1: Install and Understand Ralph

1. Clone the Ralph repository.

2. Read and understand:

   * README.md
   * AGENTS.md
   * CLAUDE.md
   * ralph.sh
   * prd.json examples
   * progress tracking mechanism
   * story completion workflow
   * state persistence workflow

3. Understand Ralph's core principles:

   * One story per iteration
   * Fresh context each iteration
   * State persisted in files and git history
   * Verification before completion
   * Commit after successful validation
   * Continuous looping until all stories pass

4. Verify Ralph is operational:

   * Verify installation
   * Verify ralph.sh executes successfully
   * Verify prd.json is recognized
   * Verify state persistence functions correctly
   * Execute a dry-run iteration if necessary

Do not proceed until Ralph is confirmed operational.

5. Do not create a custom implementation loop.

Use Ralph's existing execution model, prompts, scripts, state files, and workflow wherever possible.

Only modify Ralph components when necessary for compatibility with this repository.

6. During execution install any supporting toooling you need like Playwright, tools for emualting a phone or something third

---

# Phase 2: Analyze Requirements

6. Read all 13 feature files completely.

7. Read:

   * PRD
   * Architecture documentation
   * Coding standards
   * Existing implementation
   * Testing setup
   * Deployment requirements

8. Create a dependency map across all features.

9. Identify:

   * blockers
   * prerequisites
   * shared infrastructure
   * reusable components

---

# Phase 3: Convert Requirements into Ralph Format

10. Convert the 13 feature files into a Ralph-compatible backlog.

Do not summarize, shorten, simplify, or omit requirements.

Preserve all acceptance criteria, edge cases, technical requirements, workflows, constraints, and implementation details.

11. Create a prd.json where:

* Features are decomposed into appropriately sized stories.
* Large features are split into multiple dependent stories.
* Stories are small enough to implement and verify in a single Ralph iteration.
* Every story contains explicit acceptance criteria.
* Every story begins with `"passes": false`.
* Dependencies are defined.
* Priorities are assigned.
* No requirements are lost during decomposition.

12. Create all progress-tracking files required by Ralph.

---

# Phase 4: Configure Execution

13. Configure Ralph for this repository.

14. Configure:

* Build commands
* Lint commands
* Typecheck commands
* Unit tests
* Integration tests
* E2E tests
* Verification commands

15. Configure project-specific implementation instructions.

16. Ensure Ralph can recover and resume after interruption.

17. Assume context windows are limited.

Never rely on conversational memory.

Persist important state to:

* prd.json
* progress.txt
* tracking documents
* git commits

Every iteration must be fully resumable from repository state alone.

---

# Phase 5: Execute Ralph Loop

18. Run Ralph against the generated backlog.

19. For every iteration:

* Select the highest-priority story whose dependencies are satisfied.
* Implement exactly one story.
* Run all relevant validation.
* Fix failures.
* Update progress tracking.
* Commit changes.
* Mark story complete only when all acceptance criteria pass.

20. Continue looping until all stories are complete.

21. Do not manually skip stories.

22. Do not mark stories complete without verification.

23. Do not stop after implementing a feature.

24. Continue until the entire backlog is complete.

---

# Subagent Usage

You may aggressively use subagents whenever beneficial.

Examples:

* Requirements analysis subagent
* Story decomposition subagent
* Backend implementation subagent
* Frontend implementation subagent
* Database migration subagent
* API implementation subagent
* Testing subagent
* E2E validation subagent
* Refactoring subagent
* Documentation subagent
* Security review subagent
* Performance review subagent

Subagent Rules:

* Each subagent must have a clearly defined objective.
* Subagents must report findings and outputs back to the primary agent.
* The primary agent remains responsible for:

  * Architecture decisions
  * Merging work
  * Conflict resolution
  * Verification
  * Commits
  * Story completion decisions

Parallelize work when beneficial but prevent conflicting implementations.

Verify all subagent output before merging.

---

# Verification Requirements

Before marking any story complete:

* Lint passes
* Typecheck passes
* Unit tests pass
* Integration tests pass
* E2E tests pass
* Acceptance criteria pass
* No known regressions introduced

Never bypass failing validation.

---

# Progress Preservation & Commit Strategy

Progress preservation is mandatory.

Git history is part of the Ralph memory system.

Never allow more than 30-60 minutes of work to exist without being committed.

Use small atomic commits.

Create commits:

* After completing a story
* After a major milestone
* Before large refactors
* Before risky changes
* After fixing significant failures
* Before switching stories
* Before ending an iteration
* Before ending a session

Commit message examples:

* feat(story-id): implement authentication workflow
* fix(story-id): resolve integration test failures
* refactor(story-id): simplify service architecture
* test(story-id): add e2e coverage
* docs(story-id): update implementation notes

After every commit:

1. Update progress tracking files.
2. Record completed acceptance criteria.
3. Record remaining work.
4. Record blockers.
5. Persist state into Ralph tracking files.

If interrupted, the repository must be recoverable from:

* git history
* prd.json
* progress.txt
* implementation tracking files

Prefer committing too often rather than not often enough.

No completed work should exist only in active context.

---

# Recovery Procedure

If execution is interrupted:

1. Read prd.json.
2. Read progress.txt.
3. Read tracking documents.
4. Read recent commits.
5. Determine the highest-priority incomplete story.
6. Resume execution from that story.

Never restart planning from scratch when valid state already exists.

---

# Version Control Strategy

* Create a dedicated implementation branch.
* Commit frequently.
* Keep main stable.
* Avoid destructive history rewrites.
* Preserve traceability between stories and commits.

---

# Anti-Stalling Rules

Avoid infinite optimization loops.

Prioritize:

1. Story completion
2. Acceptance criteria
3. Test passing
4. Refactoring

Do not repeatedly refactor already working code unless required for story completion.

Perfect is not required.

Verified completion is required.

---

# Completion Criteria

The task is complete only when:

* Every story in prd.json has `"passes": true`
* Every requirement from all 13 feature files is implemented
* Full repository validation passes
* End-to-end verification succeeds
* No unresolved blockers remain

---

# Final Deliverables

Generate:

* FINAL_IMPLEMENTATION_REPORT.md
* Final prd.json state
* Progress summary
* Story completion summary
* Test results
* Commit history summary
* Remaining risks
* Technical debt
* Recommended follow-up work

---

# Stop Condition

Stop only when:

* All stories have `"passes": true`
* All acceptance criteria pass
* All tests pass
* End-to-end verification succeeds
* Final deliverables are generated

Do not stop after implementing a feature.

Do not stop after completing a sprint.

Do not stop after completing a milestone.

Continue executing Ralph iterations until the entire backlog derived from all 13 feature files is fully implemented, verified, committed, and complete.
