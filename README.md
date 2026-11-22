# Mini Conversational AI Agent

## Objective

Your challenge is to build a small full-stack application for a tool-based AI agent.

The agent will search the web and schedule work for later in a durable way. It is a focused opportunity to demonstrate full-stack product thinking, reliable background execution, and thoughtful use of AI-assisted development.

This exercise is time-boxed and must be completed using AI coding tools throughout planning and implementation. We do not expect a production-complete platform: prioritize the requirements that best demonstrate your engineering judgment. You should still understand the submitted solution and be ready to explain its code, architecture, behavior, and trade-offs.

AI tools should accelerate your work, not replace engineering judgment. Review, test, and refine all AI-generated code before submission. The final code should be intentional, consistent, and something you would be comfortable maintaining.

The interviewer will provide the start time and deadline. Please obtain any API credentials required by the providers you choose.

## Functional requirements

### 1. Authentication

Keep authentication intentionally simple by providing join, login, and logout flows.

- A new user joins with an email address and password.
- No email verification, password reset, or social login is required.
- After joining, the user can immediately log in with the same credentials.
- A user must not be able to access another user's data, including conversations, messages, scheduled actions, or results.

### 2. Conversational agent

Create a familiar conversational experience in which an authenticated user can:

- Start a conversation.
- Send messages to the agent.
- Refresh or reopen the application and continue a conversation, including one in which the agent is still running.
- See the current state of an active agent run (for example running, scheduled, done, failed) and its eventual response.

After login, show a ChatGPT-like layout:

- A sidebar, lists the user's historical conversations, which their titles are AI generated, and a button to start a new chat.
- The remaining area contains the selected conversation and its message input.
- When no conversation is selected, the chat area shows a useful empty state from which the user can begin.

Conversation history must survive application restarts. Recovering an agent run that was interrupted by a restart is not required; if one is lost, the conversation must not be left showing it as running forever.

### 3. Agent tools

Give the agent at least these two tools:

#### Web search

Search the public web for current information and use the results in its response.

Example:

> Search for NVIDIA's current stock value.

The response should make it clear which information came from search results and identify its source.

#### Scheduled action

Schedule a one-time agent action for a future time.

Example:

> In one hour, search for information about NVIDIA stock and report the trend.

Scheduled work durability is required. Waiting for a schedule must not depend on one uninterrupted application process:

- The schedule and its eventual result survive application restarts.
- A schedule that came due while the application was down runs automatically after it starts again, without another user request.
- Each schedule produces one result in the original conversation, avoid duplicates.
- For review purposes, the application must support short schedules, such as one or two minutes.

The implementation does not need production deployment infrastructure, but its scheduling design must remain correct if multiple application or worker instances check for due work concurrently. Use durable shared state with an atomic claim, lock, queue guarantee, or equivalent idempotency mechanism so only one worker produces the result. A process-local timer may wake a poller, but it must not be the source of truth or the only coordination mechanism.

If a scheduled run fails, the failure must be visible in the original conversation. Recurring schedules and schedule management (list, cancel) are not required.

The agent loop must be bounded, and failures must end in a clear visible state rather than retrying forever.

## Technical constraints

- Use React for the frontend.
- Use Node.js and TypeScript for the backend.
- Choose the database, broker, job system, model provider, search provider, and supporting libraries that help you deliver a clear and reliable solution.
- Use mature, well-supported libraries for standard application concerns instead of rebuilding them. In particular, use an ORM or established data-access library with migrations for persistence, and established libraries for authentication and security primitives. Document any deliberate exception and its trade-offs.
- The complete application must run locally. Any supporting service (database, broker) must be started by the documented commands; prefer options that need no extra installation (for example SQLite or a Postgres-backed queue over a separate broker).
- Reviewers will supply their own model and search credentials through the documented environment variables.
- Do not commit secrets. Provide an `.env.example` or equivalent configuration template.
- Prefer the smallest architecture that satisfies the requirements reliably.

## Required documentation

Help reviewers understand and enjoy your solution by including a short, focused root `README.md` containing:

1. **How to run**
   - Prerequisites.
   - Required environment variables.
   - Setup steps.
   - One primary command: `npm start` or `pnpm start`.
   - One test command: `npm test` or `pnpm test`.
2. **Architecture**
   - A Mermaid diagram showing the main components and data flow.
   - A concise explanation of where state lives and how scheduled work survives a restart.
   - An explanation of how concurrent instances avoid claiming or completing the same scheduled action twice.
   - Important technical decisions and trade-offs.
3. **Further improvements**
   - Improvements you would make with more time, ordered by priority.
   - Meaningful shortcuts you took, stated openly.

A reviewer must be able to clone the repository on a clean machine, follow the README, and run the application and tests without undocumented setup steps or uncommitted files.

## Testing expectations

Use meaningful automated tests to demonstrate confidence in the most important user flows and failure scenarios. Favor a small number of gray-box tests over broad but shallow coverage. All tests must run with `npm test` or `pnpm test` without real provider credentials.

At minimum, demonstrate:

- Join, login, invalid credentials, and isolation between two users.
- A conversation that invokes web search and records its result.
- A scheduled action that executes and reports back to the correct conversation.
- Recovery of scheduled work after an application restart, including one that came due while down, without duplicate results.
- Concurrent attempts to claim the same due action produce only one result.

External model and search providers should be replaced with controlled test doubles in automated tests.

## Scope guidance

The scope is intentionally focused. Prioritize correctness, security, and maintainability over additional features.

You do not need to build email verification, password recovery, social login, a polished design system, mobile apps, production cloud infrastructure, or more agent tools than the required two.

Document meaningful shortcuts rather than hiding them.

## Submission

When your solution is ready:

1. Before you start, open the [`ai-work-hiring/fullstack-home-task`](https://github.com/ai-work-hiring/fullstack-home-task) starter repository, choose **Use this template**, and create a **private** repository named `ai-agent-home-task` in your account:

   `https://github.com/<your-username>/ai-agent-home-task`

2. Invite these GitHub users as collaborators on the private repository so they can clone it:
   - `Ronenvish`
   - `shlomisas`
3. Ensure the repository can be cloned and run using the README instructions.
4. Ensure the final commit is made within the home-task time window provided by the interviewer.
5. Reply-all to the original email sent to you with the repository URL.

## Definition of done

Use this checklist to confirm that your submission is ready:

- A new user can join, log in, chat with the agent, log out, and log back in.
- After login, the user sees a conversation sidebar and a chat area with an empty state or selected conversation.
- The agent can perform a web search and provide a sourced response.
- The agent can schedule future work and post the result to the original conversation.
- Conversations and schedules survive application restarts, and scheduled actions still run.
- Users cannot access each other's data.
- The important flows have automated tests.
- AI-generated code has been reviewed, tested, and refined rather than accepted as-is.
- `npm start` or `pnpm start` runs the application as documented.
- A working `.env.local` has been emailed separately to the submission recipients so reviewers can run the application without creating their own API keys. It must not be committed and should use temporary, limited-scope credentials that can be revoked after the review.
- The README includes the required Mermaid architecture diagram, restart explanation for scheduled work, trade-offs, and prioritized improvements.

## Evaluation

There is no single expected architecture or technology choice. We are interested in the decisions you make, how well the solution works, and how clearly you can explain it.

The submission will be reviewed with AI-assisted and manual checks across the following areas:

### Correctness and product behavior

- Required flows work end to end.
- The UI clearly communicates when work is running, scheduled, or failed instead of hanging or failing silently.
- Scheduled work meets the documented guarantees, including after a restart.

### Code quality

- Code is readable, cohesive, and appropriately typed.
- Files and folders are organized into clear, logical modules.
- Components have clear responsibilities and ownership boundaries.
- Abstractions solve current needs without unnecessary complexity.
- Errors and important states are represented consistently.
- AI-generated code has been reviewed and refined so it fits the surrounding design and quality standards.
- Standard concerns use appropriate, maintained libraries; custom infrastructure is limited and justified.
- Persistence has a coherent data-access layer, schema, and migration strategy rather than scattered ad hoc queries.

### Tests

- Tests cover the high-value happy paths and failure boundaries.
- Tests verify observable behavior rather than implementation trivia.
- External dependencies are controlled enough for tests to be repeatable.

### Scheduling, complexity, and performance

- Schedule state and due-work pickup are designed coherently.
- Scheduled runs are not lost or duplicated.
- Waiting schedules do not require keeping one process or request alive.
- Concurrent application or worker instances coordinate through durable shared state rather than relying on process-local timers.
- The solution is proportionate to the scope and avoids obvious bottlenecks.

### Security

- Passwords are stored using a suitable password hash.
- Authentication and sessions are implemented safely.
- Every relevant read and write enforces user ownership server-side.
- Inputs and model/tool outputs are treated as untrusted.
- SQL injection, cross-site scripting, cross-tenant data leaks, and secret exposure are considered.
- Error responses do not leak credentials or sensitive internals.

### Developer experience and evolvability

- A reviewer can run the project from a fresh clone with the documented command.
- Configuration and local dependencies are straightforward.
- The architecture makes it reasonably easy to add a tool, agent behavior, or background job without a large refactor.
- The README accurately describes the implemented system and its trade-offs.

During the follow-up discussion, we will explore code generated with AI, failure scenarios (including how you would make in-flight agent runs survive an application restart), security boundaries, design choices, and what you would change for production. We look forward to seeing what you build.
