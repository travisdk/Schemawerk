// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import {
  ICON_FULL,
  ICON_SIMPLE,
  ICON_SMALL,
  LOGO_WIDTH,
  WORDMARK_SCHEMA,
  WORDMARK_WERK,
} from './brand-paths';

/** Fuld udgave fra 48 pixel; derunder forenklet, og i 16–24 pixel med de tykkeste streger. */
const iconAt = (size: number) => (size >= 48 ? ICON_FULL : size > 24 ? ICON_SIMPLE : ICON_SMALL);

/** Ikonet alene, i den udgave der passer til størrelsen. */
export function BrandIcon({ size }: { readonly size: number }) {
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className="dmx-logo"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: iconAt(size) }}
    />
  );
}

/** Ikonet efterfulgt af navnet som konturer; navnets farve følger temaet. */
export function BrandLogo({ height }: { readonly height: number }) {
  return (
    <svg
      viewBox={`0 0 ${LOGO_WIDTH} 100`}
      width={(height * LOGO_WIDTH) / 100}
      height={height}
      className="dmx-logo"
      aria-hidden="true"
    >
      <g dangerouslySetInnerHTML={{ __html: iconAt(height) }} />
      <g className="dmx-wordmark">
        <path d={WORDMARK_SCHEMA} />
        <path d={WORDMARK_WERK} />
      </g>
    </svg>
  );
}

const NAME = 'Schemawerk';

/** En tekst med navnet i; navnet skrives altid med fed «Schema» og almindelig «werk». */
export function BrandName({ text }: { readonly text: string }) {
  const [before, ...after] = text.split(NAME);
  if (after.length === 0) return text;
  return (
    <>
      {before}
      <span className="dmx-name">
        <b>Schema</b>werk
      </span>
      {after.join(NAME)}
    </>
  );
}
