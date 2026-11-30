# Übersetzen (translation workshop) lessons

One JSON file per lesson: `t01.json` … `t08.json`. Each lesson first teaches 10 nouns, 5 verbs and 1–2 grammar
points, then the learner translates short Farsi passages (2–3 lines) into German. Answers are checked **offline**:
the learner's line is compared word by word with every accepted German answer of that line, and the closest one is
used. So the list of accepted answers decides what counts as right. A correct translation that is not listed is
marked wrong (the learner can still say "my answer is also correct", but that should be rare).

`npm run validate:data` checks the structure and the ids.

## Shape

```json
{
  "id": "t01",
  "order": 1,
  "title": { "en": "...", "fa": "...", "de": "..." },
  "words": ["vater", "..."],          // exactly 10 noun ids from data/vocab/a1/*.json (not adjectives/adverbs/phrases/prepositions)
  "verbs": ["sein", "..."],           // exactly 5 verb ids from data/verbs/a1.json
  "grammar": [                         // 1 or 2 grammar lesson ids from data/grammar/lessons*.json
    {
      "id": "pronouns",
      "tip": { "en": "...", "fa": "..." },               // the one rule to keep in mind for this lesson, 1–2 sentences
      "example": { "de": "...", "en": "...", "fa": "..." }
    }
  ],
  "passages": [
    {
      "id": "t01-p01",                 // <lesson id>-p<2 digits>, unique
      "reserve": false,                // 6 main passages (false), then 4 reserve passages (true)
      "lines": [                       // 2 or 3 lines
        {
          "fa": "...",                 // the Farsi sentence the learner sees
          "en": "...",                 // English meaning (shown in the English UI)
          "de": ["Model answer.", "Other correct answer.", "..."]   // first = model answer; all must be correct German
        }
      ]
    }
  ]
}
```

Reserve passages are used when the learner keeps making the same kind of mistake: the app picks a reserve passage
that uses the word or verb they got wrong. So reserve passages should, between them, cover the lesson's words and
verbs again.

## Writing rules

- **Level A1.** Short everyday sentences, 3–10 words each. The lines of a passage belong together (a tiny story or
  conversation), so a passage reads like 2–3 lines of a text.
- **Use the lesson.** Every passage uses at least two of the lesson's words or verbs, and the main passages together
  use all 10 words and all 5 verbs. Every passage practises the lesson's grammar point(s). Earlier lessons' grammar may
  appear; later lessons' grammar should not (lesson order = grammar order: pronouns, nom-akk, possessives, negation,
  plural, dative, wechsel, questions, imperative, modal, word-order, perfekt, separable, time-prepositions,
  conjunctions, es-gibt). Other common A1 words are fine.
- **Unambiguous Farsi.** The Farsi must point to one German meaning:
  - `تو` = du. For Sie write `شما` and add `(رسمی)` the first time in a line; for ihr write `شما (جمع)` or `شماها`.
  - Avoid `او` unless the person is clear from the same passage (a name or "پدرم" right before). Prefer names.
  - Names are written in Latin letters inside the Farsi, as they are in German: `اسم من Anna است.`
  - Farsi past tense → German Perfekt. For sein, haben and modal verbs the Präteritum (`war`, `hatte`, `konnte`)
    is the model answer, as Germans say it, with the Perfekt as a variant.
  - Numbers: small numbers as words in German answers (`zwei`, not `2`). No digits anywhere in `de`.
  - Say singular/plural clearly when it matters (Farsi often leaves it open: `سیب‌ها` vs `یک سیب`).
- **Accepted answers (`de`).** List every natural correct translation a learner might give, usually 2–6:
  - Word-order variants with a fronted time/place word (`Heute gehe ich ins Kino.` / `Ich gehe heute ins Kino.`).
  - Both forms of contractions where both are correct (`ins` / `in das` only if natural; `zum` is required where a
    German speaker would always say it — do not list unnatural forms).
  - Common synonyms the Farsi allows (`Mein Name ist …` / `Ich heiße …`; `nicht` vs `kein` only where both are right).
  - du/Sie: only the one the Farsi asks for.
  - Standard German spelling (ß, umlauts, capital nouns). End each answer with `.`, `?` or `!`.
  - Never list a wrong or doubtful sentence: every variant is shown to the learner as a correct model.
- **Farsi** is natural, fluent Persian with correct half-spaces (ZWNJ, e.g. `می‌روم`, `خانه‌ام`).
- **English** (`en`) is a plain translation of the Farsi line.
