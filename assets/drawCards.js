// Draws the grid's cards: icon and name in one picture, once for each theme.
// Run by src/services/cards.ts with `osascript -l JavaScript`. The arguments are
// Node's `process.arch` and a JSON array of { kind, title, detail, icons, light,
// dark }, the last two being the files to write. Each is written whole or not at all.
ObjC.import("AppKit");

// Points. 2:3 like the grid's cells, which are about this wide.
const WIDTH = 82.5;
const HEIGHT = 123.75;
const SCALE = 4;

const ICON = 66;
const ICON_TOP = 11;
const FOLDER_RADIUS = 15;
const FOLDER_PADDING = 6;
const FOLDER_ICON = 16;
const FOLDER_STEP = 19;

const TEXT_TOP = 83;
const TEXT_WIDTH = 77;
const FONT_SIZE = 12;
const LINE = 14;
// `$.NSTextAlignmentCenter` holds the Intel value, which means "right" on Apple silicon.
let alignCentre;

function run([arch, json]) {
  alignCentre = arch === "x64" ? 2 : 1;
  for (const card of JSON.parse(json)) {
    // Asking macOS for an icon is the slow part, so once for both themes.
    const size = card.kind === "app" ? ICON : FOLDER_ICON;
    const icons = card.icons.map((path) => loadIcon(path, size));
    for (const [file, white] of [
      [card.light, 0],
      [card.dark, 1],
    ]) {
      const canvas = newCanvas(WIDTH, HEIGHT);
      drawPicture(card.kind, icons, white);
      drawText(card.title, TEXT_TOP, card.detail ? 1 : 2, white, 1);
      if (card.detail) drawText(card.detail, TEXT_TOP + LINE, 1, white, 0.6);
      canvas.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $()).writeToFileAtomically(file, true);
    }
  }
}

/** A bitmap that everything after this is drawn into. */
function newCanvas(width, height) {
  const canvas =
    $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(
      null,
      Math.round(width * SCALE),
      Math.round(height * SCALE),
      8,
      4,
      true,
      false,
      $.NSDeviceRGBColorSpace,
      0,
      0,
    );
  canvas.size = $.NSMakeSize(width, height);
  $.NSGraphicsContext.setCurrentContext($.NSGraphicsContext.graphicsContextWithBitmapImageRep(canvas));
  return canvas;
}

/** macOS leaves 25 of 256 pixels free around every icon. `size` is what's left. */
const marginOf = (size) => (size * 25) / 206;

function loadIcon(path, size) {
  const side = size + 2 * marginOf(size);
  const canvas = newCanvas(side, side);
  draw($.NSWorkspace.sharedWorkspace.iconForFile(path), $.NSMakeRect(0, 0, side, side));
  const image = $.NSImage.alloc.initWithSize(canvas.size);
  image.addRepresentation(canvas);
  return image;
}

function draw(image, rect) {
  image.drawInRectFromRectOperationFraction(rect, $.NSZeroRect, $.NSCompositingOperationSourceOver, 1);
}

/** `top` counts from the top of the card; AppKit counts from the bottom. */
function drawIcon(icon, left, top, size) {
  const margin = marginOf(size);
  const side = size + 2 * margin;
  draw(icon, $.NSMakeRect(left - margin, HEIGHT - top - size - margin, side, side));
}

function drawPicture(kind, icons, white) {
  const left = (WIDTH - ICON) / 2;
  if (kind === "app") {
    drawIcon(icons[0], left, ICON_TOP, ICON);
  } else if (kind === "folder") {
    $.NSColor.colorWithWhiteAlpha(white, white ? 0.14 : 0.1).setFill;
    const shape = $.NSMakeRect(left, HEIGHT - ICON_TOP - ICON, ICON, ICON);
    $.NSBezierPath.bezierPathWithRoundedRectXRadiusYRadius(shape, FOLDER_RADIUS, FOLDER_RADIUS).fill;
    icons.forEach((icon, i) => {
      const x = left + FOLDER_PADDING + (i % 3) * FOLDER_STEP;
      const y = ICON_TOP + FOLDER_PADDING + Math.floor(i / 3) * FOLDER_STEP;
      drawIcon(icon, x, y, FOLDER_ICON);
    });
  } else {
    const grey = $.NSColor.colorWithWhiteAlpha(white, 0.6);
    const style = $.NSImageSymbolConfiguration.configurationWithPointSizeWeight(30, 0);
    const colour = $.NSImageSymbolConfiguration.configurationWithPaletteColors($([grey]));
    const eye = $.NSImage.imageWithSystemSymbolNameAccessibilityDescription("eye", $()).imageWithSymbolConfiguration(
      style.configurationByApplyingConfiguration(colour),
    );
    const { width, height } = eye.size;
    draw(eye, $.NSMakeRect((WIDTH - width) / 2, HEIGHT - ICON_TOP - (ICON + height) / 2, width, height));
  }
}

function drawText(text, top, lines, white, alpha) {
  const paragraph = $.NSMutableParagraphStyle.alloc.init;
  paragraph.alignment = alignCentre;
  paragraph.minimumLineHeight = LINE;
  paragraph.maximumLineHeight = LINE;
  const attributes = $({
    NSFont: $.NSFont.systemFontOfSize(FONT_SIZE),
    NSColor: $.NSColor.colorWithWhiteAlpha(white, alpha),
    NSParagraphStyle: paragraph,
  });

  const width = lines === 2 ? balancedWidth(text, attributes) : TEXT_WIDTH;
  const rect = $.NSMakeRect((WIDTH - width) / 2, HEIGHT - top - lines * LINE, width, lines * LINE);
  const options = $.NSStringDrawingUsesLineFragmentOrigin | $.NSStringDrawingTruncatesLastVisibleLine;
  $(text).drawWithRectOptionsAttributesContext(rect, options, attributes, $());
}

/**
 * The narrowest width that still fits a long name in two lines without breaking a
 * word: "色彩同步 / 实用工具" rather than "色彩同步实用 / 工具".
 */
function balancedWidth(text, attributes) {
  const measure = (string, width) =>
    $(string).boundingRectWithSizeOptionsAttributesContext(
      $.NSMakeSize(width, 1000),
      $.NSStringDrawingUsesLineFragmentOrigin,
      attributes,
      $(),
    ).size;

  if (measure(text, 1000).width <= TEXT_WIDTH) return TEXT_WIDTH;
  // Runs of Latin text stay whole; Chinese may break after any character.
  const words = text.match(/[!-\u2e7f]+|[^ -\u2e7f]/g) ?? [];
  const widest = Math.ceil(Math.max(...words.map((word) => measure(word, 1000).width)));
  for (let width = widest; width < TEXT_WIDTH; width++) {
    if (measure(text, width).height <= 2 * LINE + 1) return width;
  }
  return TEXT_WIDTH;
}
