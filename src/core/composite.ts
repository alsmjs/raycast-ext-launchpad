import { PNG } from "pngjs";
import { MAX_ICON_CELLS } from "./iconCache";

/**
 * The 3×3 folder-icon compositor.
 *
 * Lives in `core` because it is pure pixel arithmetic; `services/folderIcon.ts`
 * decides where the cell images come from.
 */

/** Pixels per app icon; larger reads as denser in the grid cell. */
export const CELL = 64;
/** Gap between cells. */
export const GAP = 2;
export const COLS = 3;

/**
 * Transparent margin around the 3×3 block.
 *
 * The grids render with `Grid.Inset.Zero`, which is what lines an app's icon up
 * with its title — but it also means a folder's composite fills the cell edge to
 * edge. Next to app icons that occupy only ~80% of their cell (macOS icon assets
 * carry that much internal padding of their own) a full-bleed composite reads as
 * oversized and heavy.
 *
 * `inset` is a grid-wide prop, so it can't be applied per item. Baking the
 * margin into the PNG gets the same proportions for folders while leaving the
 * apps aligned.
 */
export const PAD = 24;
export const CANVAS = COLS * CELL + (COLS - 1) * GAP + 2 * PAD;

/**
 * Average an icon down to CELL pixels wide, in whole-pixel blocks. Weighted by
 * alpha, so whatever colour hides in transparent pixels can't tint the edges.
 */
function shrink(src: PNG): PNG {
  const k = Math.floor(src.width / CELL);
  if (k <= 1) return src;

  const out = new PNG({ width: Math.floor(src.width / k), height: Math.floor(src.height / k) });
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let alpha = 0;
      for (let j = 0; j < k; j++) {
        for (let i = 0; i < k; i++) {
          const from = ((y * k + j) * src.width + x * k + i) * 4;
          const a = src.data[from + 3];
          r += src.data[from] * a;
          g += src.data[from + 1] * a;
          b += src.data[from + 2] * a;
          alpha += a;
        }
      }
      if (alpha === 0) continue;
      const to = (y * out.width + x) * 4;
      out.data[to] = Math.round(r / alpha);
      out.data[to + 1] = Math.round(g / alpha);
      out.data[to + 2] = Math.round(b / alpha);
      out.data[to + 3] = Math.round(alpha / (k * k));
    }
  }
  return out;
}

/**
 * `cells` is up to nine PNG buffers in reading order; anything larger than
 * CELL×CELL is shrunk to fit. A null entry (the app has no icon to extract)
 * leaves its slot transparent.
 *
 * The canvas is never filled: a fresh PNG buffer is zeroed, i.e. fully
 * transparent, so the Raycast cell background shows through the margin, the gaps
 * and any transparency in the icons themselves.
 */
export function compositeCells(cells: (Buffer | null)[]): Buffer {
  const out = new PNG({ width: CANVAS, height: CANVAS });

  cells.slice(0, MAX_ICON_CELLS).forEach((buffer, i) => {
    if (!buffer) return;

    let src: PNG;
    try {
      src = shrink(PNG.sync.read(buffer));
    } catch {
      return; // not a PNG we can read — leave the slot empty
    }

    const ox = PAD + (i % COLS) * (CELL + GAP);
    const oy = PAD + Math.floor(i / COLS) * (CELL + GAP);
    const w = Math.min(src.width, CELL);
    const h = Math.min(src.height, CELL);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const from = (y * src.width + x) * 4;
        const to = ((oy + y) * CANVAS + (ox + x)) * 4;
        out.data[to] = src.data[from];
        out.data[to + 1] = src.data[from + 1];
        out.data[to + 2] = src.data[from + 2];
        out.data[to + 3] = src.data[from + 3];
      }
    }
  });

  return PNG.sync.write(out);
}
