// Copyright (c) 2026 Henrik Juhl. All rights reserved.
import { describe, expect, it } from 'vitest';
import { liftNeeded } from './form-lift';

describe('redigeringsformularen holder sig inden for det synlige lærred', () => {
  it('løftes ikke, når den er inden for lærredet', () => {
    expect(liftNeeded({ natural: 500, limit: 700, scale: 1 })).toBe(0);
  });

  it('løftes netop så meget, at den slutter ved grænsen', () => {
    expect(liftNeeded({ natural: 760, limit: 700, scale: 1 })).toBe(60);
  });

  it('regner ud fra bunden uden løft, så et løft der allerede er sat giver samme resultat', () => {
    expect(liftNeeded({ natural: 760, limit: 700, scale: 1 })).toBe(60);
  });

  it('måler løftet i formularens egne pixels, også når lærredet er zoomet', () => {
    // Ved zoom 2 flytter et løft på 30 lokale px bunden 60 skærm-px, så der skal løftes 30 lokale px.
    expect(liftNeeded({ natural: 760, limit: 700, scale: 2 })).toBe(30);
  });
});
