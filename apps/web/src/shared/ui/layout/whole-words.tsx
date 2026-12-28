import { Fragment, type JSX } from "react";

// Shorter words fit any column this interface has, so they stay plain text.
const LONG_WORD_LENGTH = 12;

/**
 * A title or a product name that moves to the next line word by word. Only a
 * word wider than its column is split inside, by syllables; a hyphenated word
 * stays together while it fits. Not for people's names: those are never split.
 */
export function WholeWords({ text }: { readonly text: string }): JSX.Element {
  // Chromium drops isolated whitespace nodes from a button's accessible name.
  // Keep adjacent plain words together, splitting only at a word that needs wrapping.
  const words = [...text.matchAll(/\S+/gu)].filter(
    ([word]) => word.length >= LONG_WORD_LENGTH || word.includes("-"),
  );
  const after = (word: RegExpMatchArray | undefined) =>
    word === undefined ? 0 : (word.index ?? 0) + word[0].length;
  return (
    <>
      {words.map(({ 0: word, index }, i) => (
        <Fragment key={index}>
          {text.slice(after(words[i - 1]), index)}
          <span className="whole-word">{word}</span>
        </Fragment>
      ))}
      {text.slice(after(words.at(-1)))}
    </>
  );
}
