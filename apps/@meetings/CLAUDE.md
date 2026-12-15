# Reviewing Meetings code

When asked to review Meetings changes, including with `/code-review`, first read the Meetings section of the root `REVIEW.md` and the `REVIEW.md` files in `apps/@meetings/` and `libs/@meetings/`. Apply them over the review tool's defaults: at most three findings, only ones the author has to fix before merging, each with a `file:line` citation, and no Nits.

# Code style

These apply to all Meetings code, app and server.

## Using ts-pattern

Use `match` from `ts-pattern` mainly when it does one of these:

- It makes a TSX template much easier to read, for example in place of nested ternaries or a chain of `&&` conditions that choose what to render.
- Ending the match with `.exhaustive()` would fail the build when someone adds a case to the type, such as a new member of a union or enum, that the code doesn't handle yet.

When neither applies, as with a single condition or a simple two-way branch, plain `if`/`else` or `switch` is fine (see the ternary guidance below).

## Ternaries

Prefer `if`/`else`, because it is easier to follow. Use a ternary only where it saves a lot of space. Avoid nested ternaries unless the nesting itself makes the logic clearer to the reader.

## Editing existing comments

When you change an existing comment or docstring that is already more than three lines long, consider rewriting it as a whole instead of adding to the end of it. Comments that only ever grow by additions tend to repeat themselves and bury the main point. This is a judgment call: if the new text fits naturally where it goes, adding it is fine.

# Frontend / React Native

## Refs, useCallback, and useMemo

Don't add `useRef`, `useCallback`, or `useMemo` unless the code needs one to work correctly. Each one adds code to read and dependencies to keep right, and a wrong dependency list causes bugs that are hard to spot. Reach for one when:

- `useRef`: a value must change immediately without a re-render, such as a guard against a second call while the first is still running, or it holds a native handle or timer.
- `useCallback` or `useMemo`: a value's identity must stay the same across renders, for example because it is a dependency of a `useEffect` or is passed to a child wrapped in `memo`, or the calculation is expensive enough to measure.

Otherwise, use a plain function or value declared in the component.

## Use the shared UI components

Build Meetings UI from the components in `apps/@meetings/app/src/shared/ui/`, such as `Modal`, `Sheet`, `Button`, `Typography`, `TextInput`, and `Dropdown`, instead of custom React Native components styled with Tailwind classes. This covers modal bodies, buttons, text, and similar building blocks. Check that folder before writing a new component. If a shared component is missing something you need, extend it rather than building a one-off. For a need so specific that no other screen is likely to share it, you don't have to extend the component; passing Tailwind classes through the component's own `className` prop is an acceptable shortcut.
