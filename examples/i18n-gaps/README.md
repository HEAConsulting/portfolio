# i18n-gaps

**Finds text that was never translated, in your language files and in the pages people see.**

A site in four languages rarely breaks loudly. A button stays in the wrong language, a new section ships only in English, a `{n}` becomes `{num}` and the number disappears. Key checkers miss most of it, because the key exists: only the sentence inside is wrong, or it was written straight in the code.

Two checks, no dependencies:

1. **Files.** Compares each language with the source: missing, extra, empty, wrong type, same sentence, changed placeholders.
2. **Pages.** Compares the saved HTML of a page with the same page in the source language, and lists sentences that did not change. This finds text that never reached the language files.

## Who it is for

Teams that keep a site or app in two or more languages and want a check that can stop a release.

## Try it

```bash
npm run example
```

The example is an invented bakery with mistakes planted in it:

```
fr: 5 to review
  same         hero.title  "Fresh bread, baked every morning"
  placeholders cart.count  "You have {n} loaves in your basket"
  missing      cart.empty  "Your basket is empty"
  missing      steps[2]  "Come and get it"
  on page      index.html  "We never bake for more than one day."
it: 1 to review
  on page      index.html  "A loaf on a wooden table"
```

It exits with 1 when it finds something, so it works in CI. Exit code 2 means wrong use, so a typo in a path never looks like a clean result.

## Use it on your project

```bash
node src/cli.js path/to/locales --source en
node src/cli.js path/to/locales --source en --pages saved-pages --allow same-on-purpose.json
```

Or inside a test:

```js
import { compare, leaks, visibleText } from "i18n-gaps";

assert.deepEqual(compare(en, fr), []);
assert.deepEqual(leaks(frenchHtml, visibleText(englishHtml)), []);
```

Run `npm test` for the tests.

## Limits

- It does not judge quality. A bad translation passes.
- Texts under four words are allowed to be equal, so a short button left in English is missed. Lower `--min-words` to see them, with more noise.
- A sentence that changed a little from the source is not reported.
- The page reader is light, not a full HTML parser, and does not run JavaScript: save the page after it renders.
- Not published to npm. Copy the folder or install it from a local path.

MIT License. See [LICENSE](LICENSE).
