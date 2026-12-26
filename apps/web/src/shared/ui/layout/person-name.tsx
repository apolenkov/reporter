import type { JSX } from "react";

/**
 * A person's name that moves to the next line word by word. A hyphenated word,
 * a double surname above all, keeps its hyphen unbroken: the whole word moves
 * to the next line. A name is never split by syllables; only a word wider than
 * its column is broken, where the plain text break of its container applies.
 * The string comes back unchanged, so labels, search and comparisons are intact.
 */
export function PersonName({ name }: { readonly name: string }): JSX.Element {
  return (
    <>
      {[...name.matchAll(/\S+|\s+/gu)].map(({ 0: token, index }) =>
        token.includes("-") ? (
          <span key={index} className="name-whole">
            {token}
          </span>
        ) : (
          token
        ),
      )}
    </>
  );
}
