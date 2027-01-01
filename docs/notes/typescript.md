# Notes: the move to TypeScript

The game was plain JavaScript until version 1.47.0. It moved to strict TypeScript without a change to what players get.

## The build only erases types

- `stripTypes` in `tools/typescript/strip.ts` is a Vite plugin that uses the same eraser as Node.js itself (`stripTypeScriptTypes`), so tests and build run the same code. It blanks types out and leaves every other character where it was.
- In a build it also writes `0.5` as `.5`. esbuild hands out short names by counting the characters of the source, and Prettier's leading zeros alone gave hundreds of local variables another letter. With the plugin the minified files are byte for byte the ones from before.
- The worker in `adventure/aside.ts` is bundled on its own, so the plugin is listed under `worker.plugins` too.

## Checking that a change of types changed nothing

1. Build the commit before: `npm run build`, then keep its `dist` under another name.
2. Build your change.
3. `node tools/typescript/compare.ts <dist before> dist`. It replaces the hashes in file names and compares every byte of every file.

## Carrying an open branch over

A branch from the JavaScript days comes over in four steps. `convert.ts` turns the old and the new version of every file the branch touched into TypeScript the way `main` was converted, and `carry.ts` merges the difference into the file on `main`.

1. In the old branch, merge the last JavaScript commit of `main`, `aae0298`.
2. `git switch -c my-branch-ts origin/main`
3. `node tools/typescript/carry.ts my-branch aae0298`
4. Resolve what it lists as conflicts, then `npm run check` and commit.

Comments of the branch are dropped on the way. Move what they knew into `docs/notes/`.

`migrate.ts` is the script that converted `main` itself. It is kept because it shows exactly what was done.
