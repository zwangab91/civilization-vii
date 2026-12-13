import type { UnitKind } from '../catalog';

export interface UnitArtwork {
  model: string;
  count: number;
  /** Figures share a readable height; vehicles use their full footprint. */
  height?: number;
  width?: number;
  spacing: number;
}

const figures: Record<UnitKind, UnitArtwork> = {
  scout: { model: 'scout', count: 2, height: 0.34, spacing: 0.24 },
  warrior: { model: 'soldier', count: 4, height: 0.35, spacing: 0.24 },
  archer: { model: 'archer', count: 4, height: 0.35, spacing: 0.25 },
  cavalry: { model: 'cavalry', count: 3, height: 0.52, spacing: 0.38 },
  siege: { model: 'catapult', count: 1, width: 0.78, spacing: 0 },
  merchant: { model: 'merchant-cart', count: 1, width: 0.85, spacing: 0 },
  settler: { model: 'merchant-cart', count: 1, width: 0.85, spacing: 0 },
  builder: { model: 'scout', count: 2, height: 0.34, spacing: 0.24 },
  commander: { model: 'commander', count: 1, height: 0.48, spacing: 0 },
  galley: { model: 'galley', count: 1, width: 0.9, spacing: 0 },
  // These historical meshes remain substitutes until era-specific art is curated.
  frigate: { model: 'sailing-warship', count: 1, width: 1.2, spacing: 0 },
  infantry: { model: 'soldier', count: 6, height: 0.35, spacing: 0.24 },
  artillery: { model: 'catapult', count: 2, width: 0.55, spacing: 0.55 },
};

export function unitArtwork(kind: UnitKind, embarked = false): UnitArtwork {
  if (embarked && kind !== 'galley' && kind !== 'frigate')
    return { model: 'transport', count: 1, width: 0.95, spacing: 0 };
  return figures[kind];
}

/** Center every formation, including odd counts, inside the selected map hex. */
export function formation(count: number, spacing: number, rotation = 0): [number, number][] {
  const columns = count > 4 ? 3 : count === 3 ? 3 : Math.min(count, 2);
  const rows = Math.ceil(count / columns);
  return Array.from({ length: count }, (_, index) => {
    const row = Math.floor(index / columns);
    const inRow = Math.min(columns, count - row * columns);
    const x = ((index % columns) - (inRow - 1) / 2) * spacing;
    const z = (row - (rows - 1) / 2) * spacing;
    return [
      x * Math.cos(rotation) + z * Math.sin(rotation),
      -x * Math.sin(rotation) + z * Math.cos(rotation),
    ];
  });
}
