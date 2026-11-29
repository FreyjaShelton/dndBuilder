# Lessons and Guidelines

Rules and lessons for working on this project. Claude should follow these in every session. Add a new entry whenever a lesson is learned or a preference is stated, and say why when it isn't obvious.

## Context

- **Read the project's other important documents at the start of a session.** Besides this file, read the README and any other docs that explain how the project works (for example docs or notes files in the repo root) before making changes. Why: they hold context on what the project is and how it fits together that isn't obvious from the code, and working without it leads to changes that don't fit.

## Scope

- **Ignore anything related to the 2024 rules until Freyja says otherwise.** Build for the 2014 rules only, and don't ask about, plan for, or mention 2024 behavior in questions, summaries or code. Why: 2024 support is a work in progress that she will pick up herself later, and raising it just adds noise. Leave existing 2024 code and data as it is.

## Testing

- **Start the dev server when we start working on new changes.** Freyja tests in her own browser, so have the dev server running (via `preview_start`, never a Bash command) as soon as we begin work on a new change, such as an improvement to the sheet. Why: the server is there for her to test in herself, so she can see each change as it lands without having to start it. Starting the server is not the same as testing, and the next lesson (no browser testing) applies only to Claude, not to her use of the server.
- **Use your own tab in the built-in browser; never navigate Freyja's.** When a task needs the built-in browser (for example reading a reference page such as 5e.tools), open a new tab with `tabs_create` and work in that one, then close it when done. Why: the tab opened by `preview_start` is her localhost session, and navigating it away from the app disrupts her testing.
- **Don't test in the browser unless asked.** Freyja does the in-browser testing herself, and driving the app through clicks and screenshots is slow and uses a lot of tokens. Keep the dev server running for her, but don't use the browser tools (clicks, screenshots, page reads) to check a change unless she asks for it in that message. A passing build is enough to hand a change back.
- **Do keep writing unit tests.** Add unit tests for new logic, especially calculations and anything that cleans or converts data, and run them before handing the work back. Note: `src/setupTests.js` imports `@testing-library/jest-dom`, which isn't installed, so run Jest with that setup file bypassed (an empty file passed through `--setupFilesAfterEnv`) or install the package.

## Tooling

- **A stale lint cache can fake build errors.** If `react-scripts build` reports an unused variable or import that is clearly not there, delete `node_modules/.cache/.eslintcache` and `node_modules/.cache/eslint-webpack-plugin` and build again.

## Workflow

- **Never ask about committing or pushing.** Freyja handles git commits and pushes herself. Don't offer to commit, don't ask whether to commit, and don't suggest a commit as the next step, including in wrap-up questions or buttons. Only run git commands that change history or the remote if she explicitly asks for them in that message.
