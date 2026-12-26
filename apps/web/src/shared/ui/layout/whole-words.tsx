import type { JSX } from "react";

// Shorter words fit any column this interface has, so they stay plain text.
const LONG_WORD_LENGTH = 12;

/**
 * A title or a product name that moves to the next line word by word. Only a
 * word wider than its column is split inside, by syllables; a hyphenated word
 * stays together while it fits. Not for people's names: those are never split.
 */
export function WholeWords({ text }: { readonly text: string }): JSX.Element {
  return (
    <>
      {[...text.matchAll(/\S+|\s+/gu)].map(({ 0: token, index }) =>
        token.length >= LONG_WORD_LENGTH || token.includes("-") ? (
          <span key={index} className="whole-word">
            {token}
          </span>
        ) : (
          token
        ),
      )}
    </>
  );
}
