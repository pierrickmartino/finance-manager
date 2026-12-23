const DIGITS = [...'0123456789'];

/**
 * An amount whose digits roll to their new value as the Period changes, each in its own place:
 * keyed from the right, so units stay units. Assistive technology reads the plain text. Under
 * reduced motion the digits change at once.
 */
export function RollingAmount({ text }: { text: string }) {
  const characters = [...text];
  return (
    <span className="inline-flex tabular-nums">
      <span className="sr-only">{text}</span>
      <span aria-hidden className="inline-flex select-none">
        {characters.map((character, index) => {
          const place = characters.length - index;
          const digit = DIGITS.indexOf(character);
          return digit === -1 ? (
            <span key={`mark-${place}`} className="whitespace-pre">
              {character}
            </span>
          ) : (
            <span key={place} className="relative inline-block overflow-hidden">
              <span className="invisible">0</span>
              <span
                className="absolute inset-x-0 top-0 flex flex-col duration-500 ease-(--motion-ease-nav) motion-safe:transition-transform"
                style={{ transform: `translateY(-${digit * 10}%)` }}
              >
                {DIGITS.map((each) => (
                  <span key={each}>{each}</span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
