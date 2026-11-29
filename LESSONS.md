# Lessons and Guidelines

Rules and lessons for working on this project. Claude should follow these in every session. Add a new entry whenever a lesson is learned or a preference is stated, and say why when it isn't obvious.

## Context

- **Read the project's other important documents at the start of a session.** Besides this file, read the README and any other docs that explain how the project works (for example docs or notes files in the repo root) before making changes. Why: they hold context on what the project is and how it fits together that isn't obvious from the code, and working without it leads to changes that don't fit.

## Scope

- **Ignore anything related to the 2024 rules until Freyja says otherwise.** Build for the 2014 rules only, and don't ask about, plan for, or mention 2024 behavior in questions, summaries or code. Why: 2024 support is a work in progress that she will pick up herself later, and raising it just adds noise. Leave existing 2024 code and data as it is.

## PDF sheets

- **Nothing on a printed sheet may be cut off.** Don't let text run past its box, shrink it until it can't be read, trim it to "..." or drop rows. Fill the boxes through the helpers in `src/pages/finalize/sheetText.js`, which move what doesn't fit onto added pages. `sheetFill.test.js` checks every filled box. The finished PDF must be flattened (`flattenSheet`), with nothing editable. Why: it is all auto-filled so Freyja doesn't need to edit it, and a render of an editable PDF can look right while her viewer still cuts off the bottom lines.
- **The two-column pages are written in Markdown.** Build their content as Markdown (`pageMarkdown.js`) and let `columnPages.js` draw it; don't add another way of describing page content. Put typed text through `plainToMarkdown`. Why: Freyja wants Markdown underneath so features can hold real tables.
- **Never split a feature between two columns.** On the two-column pages (`columnPages.js`), a feature that doesn't fit what's left of a column moves to the next one whole. Only a feature taller than a full column is split: it starts at the top of a column and breaks between paragraphs. Why: Freyja likes this page layout and finds features cut in half hard to read.
- **On the PDF, a feature that offers a list of options shows only the ones the player chose**, such as Metamagic or an Elemental Bloodline's element. This covers option lists in text and in tables, so don't print a full list of options. Rules that apply whatever was chosen stay. A choice also trims tables in other features it settles, such as the element's row in an Elemental Bloodline's later features. See `src/utils/chosenOptions.js`. Background option tables aren't printed either, and sentences sending the reader to them are removed (`removeTablePointers`).
- **The PDF's equipment gets its own page with room to write.** Keep blank rows to the bottom of the equipment page, and always show every attunement slot, blank if unfilled.
- **Leave sources off the first page's feature lists.** No "(feat)", "(Homebrew)", "(Optional)", class, race or background name after a feature. Why: Freyja finds it unnecessary there. Numbers such as "(x2)" or "(d12)" are not sources and stay.

## Testing

- **Start the dev server when we start working on new changes.** Freyja tests in her own browser, so have the dev server running (via `preview_start`, never a Bash command) as soon as we begin work on a new change, such as an improvement to the sheet. Why: the server is there for her to test in herself, so she can see each change as it lands without having to start it. Starting the server is not the same as testing, and the next lesson (no browser testing) applies only to Claude, not to her use of the server.
- **Use your own tab in the built-in browser; never navigate Freyja's.** When a task needs the built-in browser (for example reading a reference page such as 5e.tools), open a new tab with `tabs_create` and work in that one, then close it when done. Why: the tab opened by `preview_start` is her localhost session, and navigating it away from the app disrupts her testing.
- **Don't test in the browser unless asked.** Freyja does the in-browser testing herself, and driving the app through clicks and screenshots is slow and uses a lot of tokens. Keep the dev server running for her, but don't use the browser tools (clicks, screenshots, page reads) to check a change unless she asks for it in that message. A passing build is enough to hand a change back.
- **Do keep writing unit tests.** Add unit tests for new logic, especially calculations and anything that cleans or converts data, and run them before handing the work back. Note: `src/setupTests.js` imports `@testing-library/jest-dom`, which isn't installed, so run Jest with that setup file bypassed (an empty file passed through `--setupFilesAfterEnv`) or install the package.

## Tooling

- **A stale lint cache can fake build errors.** If `react-scripts build` reports an unused variable or import that is clearly not there, delete `node_modules/.cache/.eslintcache` and `node_modules/.cache/eslint-webpack-plugin` and build again.

## Workflow

- **Never ask about committing or pushing.** Freyja handles git commits and pushes herself. Don't offer to commit, don't ask whether to commit, and don't suggest a commit as the next step, including in wrap-up questions or buttons. Only run git commands that change history or the remote if she explicitly asks for them in that message.
