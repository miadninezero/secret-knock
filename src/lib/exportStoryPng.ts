import {
  ACCENT_BY_ID,
  AVATAR_SIZE,
  PALETTE_HEX_MAP,
  STICKER_SPRITES,
  sanitizeAvatarBg,
  sanitizeAvatarGrid,
  type StickerId,
} from './pixelAvatar';
import type { CapsuleNote } from './notes';
import type { PromptAnswer } from './prompts';
import { formatDateOnly } from './sealTime';

/**
 * Story export for the reader inbox.
 *
 * Renders a single note as a 1080×1920 PNG (Instagram / WhatsApp / TikTok story canvas):
 * avatar, sender, recipient, message and any question answers, framed in the same pixel-zine style
 * as the site. Long messages shrink automatically and fall back to an ellipsis, so the
 * image always stays inside the story safe area.
 */

const STORY_W = 1080;
const STORY_H = 1920;
const FONT_STACK = '"Inter Tight", "Helvetica Neue", Helvetica, Arial, sans-serif';

// Card geometry — everything important stays inside the central 1080×1400 story safe area.
const CARD_X = 56;
const CARD_Y = 248;
const CARD_W = 968;
const CARD_H = 1372;
const PAD = 46;
const BAND_H = 84;
const FOOTER_H = 76;
const AVATAR_SIZE_PX = 204;
const HEADER_TOP = CARD_Y + BAND_H + 34;
const DIVIDER_Y = HEADER_TOP + AVATAR_SIZE_PX + 32;
const REGION_TOP = DIVIDER_Y + 28;
const REGION_BOTTOM = CARD_Y + CARD_H - FOOTER_H - 26;
const REGION_H = REGION_BOTTOM - REGION_TOP;
const INNER_X = CARD_X + PAD;
const INNER_W = CARD_W - PAD * 2;
const GAP = 22;
const MIN_MESSAGE_BOX_H = 280;
const BODY_SIZES = [56, 52, 48, 44, 40, 36, 33, 30, 27, 25, 23, 22] as const;

export type StoryStyle = 'pink' | 'clean' | 'dark';

export const STORY_STYLES: readonly { id: StoryStyle; label: string }[] = [
  { id: 'pink', label: 'Pink' },
  { id: 'clean', label: 'Clean' },
  { id: 'dark', label: 'Dark' },
] as const;

interface StoryTheme {
  background: string;
  confetti: string[];
  card: string;
  ink: string;
  soft: string;
  shade: string;
  messageBg: string;
  answerBg: string;
  footerBg: string;
  footerBrand: string;
  footerMeta: string;
}

const STORY_THEMES: Record<StoryStyle, StoryTheme> = {
  pink: {
    background: '#F3ACF0',
    confetti: ['#0A0A0A', '#FFFFFF', '#FFE17D', '#2370E8', '#A98BF7', '#22C98A'],
    card: '#FFFFFF',
    ink: '#0A0A0A',
    soft: 'rgba(10,10,10,0.6)',
    shade: '#0A0A0A',
    messageBg: '#FFFFFF',
    answerBg: '#F4F4F5',
    footerBg: '#0A0A0A',
    footerBrand: '#F3ACF0',
    footerMeta: '#F3ACF0',
  },
  clean: {
    background: '#F1EEE6',
    confetti: ['#0A0A0A', '#2370E8', '#FFE17D', '#FFFFFF', '#A98BF7'],
    card: '#FFFFFF',
    ink: '#0A0A0A',
    soft: 'rgba(10,10,10,0.6)',
    shade: '#0A0A0A',
    messageBg: '#FAF8F3',
    answerBg: '#FAF8F3',
    footerBg: '#0A0A0A',
    footerBrand: '#FFFFFF',
    footerMeta: '#FFFFFF',
  },
  dark: {
    background: '#0B0B0E',
    confetti: ['#F3ACF0', '#FFE17D', '#2370E8', '#FFFFFF', '#22C98A'],
    card: '#17171B',
    ink: '#F5F5F7',
    soft: 'rgba(245,245,247,0.62)',
    shade: '#000000',
    messageBg: '#1F1F24',
    answerBg: '#1F1F24',
    footerBg: '#F3ACF0',
    footerBrand: '#0A0A0A',
    footerMeta: '#0A0A0A',
  },
};

export interface StoryImageOptions {
  note: CapsuleNote;
  body: string;
  answers: PromptAnswer[];
  recipientName: string;
  style?: StoryStyle;
}

function drawSticker(
  ctx: CanvasRenderingContext2D,
  id: StickerId,
  x: number,
  y: number,
  size: number
): void {
  const sprite = STICKER_SPRITES[id];
  if (!sprite) return;
  const border = 4;
  const shadow = 6;
  // White badge so the sticker reads on both the pink and the dark layouts.
  ctx.fillStyle = '#0A0A0A';
  ctx.fillRect(x + shadow, y + shadow, size, size);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(x, y, size, size);
  ctx.strokeStyle = '#0A0A0A';
  ctx.lineWidth = border;
  ctx.strokeRect(x, y, size, size);
  const inner = size - border * 2 - 12;
  const cell = inner / 7;
  const startX = x + border + 6;
  const startY = y + border + 6;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = sprite.color;
  sprite.rows.forEach((row, ry) => {
    row.split('').forEach((value, rx) => {
      if (value !== '1') return;
      ctx.fillRect(
        Math.floor(startX + rx * cell),
        Math.floor(startY + ry * cell),
        Math.ceil(cell),
        Math.ceil(cell)
      );
    });
  });
  ctx.restore();
}

function drawPixelAvatar(
  ctx: CanvasRenderingContext2D,
  grid: string,
  bg: string,
  x: number,
  y: number,
  size: number
): void {
  const safeGrid = sanitizeAvatarGrid(grid);
  const safeBg = sanitizeAvatarBg(bg);
  const cell = size / AVATAR_SIZE;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = safeBg;
  ctx.fillRect(x, y, size, size);
  for (let i = 0; i < safeGrid.length; i++) {
    const hex = PALETTE_HEX_MAP[safeGrid[i]];
    if (!hex) continue;
    const col = i % AVATAR_SIZE;
    const row = Math.floor(i / AVATAR_SIZE);
    ctx.fillStyle = hex;
    ctx.fillRect(
      Math.floor(x + col * cell),
      Math.floor(y + row * cell),
      Math.ceil(cell),
      Math.ceil(cell)
    );
  }
  ctx.restore();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      if (lines.length > 0) lines.push('');
      continue;
    }
    const words = para.trim().split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = '';
        for (const ch of Array.from(word)) {
          if (ctx.measureText(chunk + ch).width <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  weight: number
): number {
  for (let size = startSize; size >= minSize; size -= 2) {
    ctx.font = `${weight} ${size}px ${FONT_STACK}`;
    if (ctx.measureText(text).width <= maxWidth) return size;
  }
  return minSize;
}

function sanitizeFilenamePart(value: string): string {
  const cleaned = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  return cleaned || 'note';
}

function storyDate(note: CapsuleNote): string {
  return formatDateOnly(note.createdAt?.getTime() ?? Date.now());
}

export function storyFilename(options: StoryImageOptions): string {
  const who = options.note.isAnonymous ? 'anonymous' : sanitizeFilenamePart(options.note.displayName);
  const date = sanitizeFilenamePart(storyDate(options.note));
  return `secret-knock-story-${who}-${date}.png`;
}

function drawBackground(ctx: CanvasRenderingContext2D, theme: StoryTheme): void {
  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, STORY_W, STORY_H);

  const confetti: [number, number, number][] = [
    // top strip
    [34, 54, 24],
    [72, 92, 14],
    [940, 54, 28],
    [994, 106, 16],
    [1028, 46, 14],
    [70, 156, 14],
    [982, 176, 16],
    [902, 132, 12],
    [178, 82, 12],
    // side strips
    [18, 468, 14],
    [28, 760, 10],
    [20, 1250, 16],
    [1044, 560, 14],
    [1034, 980, 12],
    [1040, 1380, 16],
    // bottom strip
    [30, 1724, 26],
    [78, 1782, 14],
    [1000, 1704, 28],
    [958, 1766, 14],
    [1040, 1808, 16],
    [52, 1846, 16],
    [1022, 1870, 14],
    [150, 1768, 12],
    [900, 1858, 12],
  ];
  const colors = theme.confetti;
  confetti.forEach(([x, y, size], index) => {
    ctx.fillStyle = colors[index % colors.length];
    ctx.fillRect(x, y, size, size);
  });
}

interface AnswerFontConfig {
  qFont: string;
  aFont: string;
  qSize: number;
  aSize: number;
  qLH: number;
  aLH: number;
  pad: number;
  gap: number;
  labelH: number;
}

const ANSWER_NORMAL: AnswerFontConfig = {
  qSize: 24,
  aSize: 31,
  qLH: 32,
  aLH: 42,
  pad: 20,
  gap: 14,
  labelH: 46,
  qFont: `600 24px ${FONT_STACK}`,
  aFont: `700 31px ${FONT_STACK}`,
};

const ANSWER_COMPACT: AnswerFontConfig = {
  qSize: 21,
  aSize: 27,
  qLH: 28,
  aLH: 36,
  pad: 16,
  gap: 12,
  labelH: 42,
  qFont: `600 21px ${FONT_STACK}`,
  aFont: `600 27px ${FONT_STACK}`,
};

interface LaidOutAnswer {
  answer: PromptAnswer;
  qLines: string[];
  aLines: string[];
  height: number;
}

interface AnswersLayout {
  cfg: AnswerFontConfig;
  items: LaidOutAnswer[];
  hidden: number;
  height: number;
}

function buildAnswerItems(
  ctx: CanvasRenderingContext2D,
  answers: PromptAnswer[],
  cfg: AnswerFontConfig
): LaidOutAnswer[] {
  const textW = INNER_W - cfg.pad * 2;
  return answers.map((answer) => {
    ctx.font = cfg.qFont;
    const qLines = wrapText(ctx, answer.question, textW);
    ctx.font = cfg.aFont;
    const aLines = wrapText(ctx, answer.answer, textW);
    const height = cfg.pad * 2 + qLines.length * cfg.qLH + 8 + aLines.length * cfg.aLH;
    return { answer, qLines, aLines, height };
  });
}

function layoutAnswers(
  ctx: CanvasRenderingContext2D,
  answers: PromptAnswer[],
  maxHeight: number
): AnswersLayout | null {
  if (answers.length === 0) return null;

  const normalItems = buildAnswerItems(ctx, answers, ANSWER_NORMAL);
  const normalHeight =
    ANSWER_NORMAL.labelH +
    normalItems.reduce((sum, item) => sum + item.height, 0) +
    ANSWER_NORMAL.gap * Math.max(0, normalItems.length - 1);
  if (normalHeight <= maxHeight) {
    return { cfg: ANSWER_NORMAL, items: normalItems, hidden: 0, height: normalHeight };
  }

  const compactItems = buildAnswerItems(ctx, answers, ANSWER_COMPACT);
  const compactFullHeight =
    ANSWER_COMPACT.labelH +
    compactItems.reduce((sum, item) => sum + item.height, 0) +
    ANSWER_COMPACT.gap * Math.max(0, compactItems.length - 1);
  if (compactFullHeight <= maxHeight) {
    return { cfg: ANSWER_COMPACT, items: compactItems, hidden: 0, height: compactFullHeight };
  }

  // Still too tall: keep as many answers as fit and add a "+N more" line.
  const moreLineH = 36;
  const capForItems = maxHeight - ANSWER_COMPACT.labelH - moreLineH;
  const kept: LaidOutAnswer[] = [];
  let used = 0;
  for (const item of compactItems) {
    const extra = item.height + (kept.length > 0 ? ANSWER_COMPACT.gap : 0);
    if (kept.length > 0 && used + extra > capForItems) break;
    kept.push(item);
    used += extra;
  }
  const hidden = answers.length - kept.length;
  const height =
    ANSWER_COMPACT.labelH + used + (hidden > 0 ? moreLineH : 0);
  return { cfg: ANSWER_COMPACT, items: kept, hidden, height };
}

function drawAnswers(
  ctx: CanvasRenderingContext2D,
  layout: AnswersLayout,
  x: number,
  top: number,
  accentBg: string,
  accentFg: string,
  theme: StoryTheme
): void {
  const cfg = layout.cfg;
  let y = top;

  // Label chip
  ctx.font = `700 22px ${FONT_STACK}`;
  const label = 'THEY ANSWERED';
  const labelW = ctx.measureText(label).width + 34;
  ctx.fillStyle = accentBg;
  ctx.fillRect(x, y, labelW, 40);
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, labelW, 40);
  ctx.fillStyle = accentFg;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(label, x + 17, y + 28);
  y += cfg.labelH;

  layout.items.forEach((item, index) => {
    if (index > 0) y += cfg.gap;
    ctx.fillStyle = theme.answerBg;
    ctx.fillRect(x, y, INNER_W, item.height);
    ctx.strokeStyle = theme.ink;
    ctx.lineWidth = 3;
    ctx.strokeRect(x, y, INNER_W, item.height);

    let ty = y + cfg.pad;
    ctx.font = cfg.qFont;
    ctx.fillStyle = theme.soft;
    for (const line of item.qLines) {
      ctx.fillText(line, x + cfg.pad, ty + cfg.qSize * 0.82);
      ty += cfg.qLH;
    }
    ty += 8;
    ctx.font = cfg.aFont;
    ctx.fillStyle = theme.ink;
    for (const line of item.aLines) {
      ctx.fillText(line, x + cfg.pad, ty + cfg.aSize * 0.82);
      ty += cfg.aLH;
    }
    y += item.height;
  });

  if (layout.hidden > 0) {
    y += 10;
    ctx.font = `600 23px ${FONT_STACK}`;
    ctx.fillStyle = theme.soft;
    ctx.fillText(
      `+ ${layout.hidden} more answer${layout.hidden === 1 ? '' : 's'} in the inbox`,
      x,
      y + 24
    );
  }
}

function drawMessage(
  ctx: CanvasRenderingContext2D,
  body: string,
  boxY: number,
  boxH: number,
  theme: StoryTheme
): void {
  const text = body.trim() || '…';
  const pad = 38;
  const textW = INNER_W - pad * 2;
  const textH = Math.max(40, boxH - pad * 2);

  let chosenSize: number = BODY_SIZES[BODY_SIZES.length - 1];
  let chosenLines: string[] | null = null;
  // BODY_SIZES runs largest → smallest, so binary-search for the biggest size that fits.
  let lo = 0;
  let hi = BODY_SIZES.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const size = BODY_SIZES[mid];
    const candidateLineH = Math.round(size * 1.34);
    ctx.font = `600 ${size}px ${FONT_STACK}`;
    const lines = wrapText(ctx, text, textW);
    if (lines.length * candidateLineH <= textH) {
      chosenSize = size;
      chosenLines = lines;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  const lineH = Math.round(chosenSize * 1.34);
  if (chosenLines === null) {
    // Even the smallest size overflows: truncate to the lines that fit.
    ctx.font = `600 ${chosenSize}px ${FONT_STACK}`;
    const allLines = wrapText(ctx, text, textW);
    const maxLines = Math.max(1, Math.floor(textH / lineH));
    chosenLines = allLines.slice(0, maxLines);
    let last = chosenLines[chosenLines.length - 1] ?? '';
    while (last.length > 0 && ctx.measureText(`${last}…`).width > textW) {
      last = last.slice(0, -1).trimEnd();
    }
    chosenLines[chosenLines.length - 1] = `${last}…`;
  }

  ctx.font = `600 ${chosenSize}px ${FONT_STACK}`;
  ctx.fillStyle = theme.ink;
  ctx.textBaseline = 'alphabetic';
  const totalH = chosenLines.length * lineH;
  const startTop = boxY + pad + Math.max(0, (textH - totalH) / 2);
  chosenLines.forEach((line, index) => {
    ctx.fillText(line, INNER_X + pad, startTop + index * lineH + chosenSize * 0.82);
  });
}

/**
 * Draws the story image onto a fresh canvas. Exported separately so it can be used for
 * previews or tests without triggering a download.
 */
export function renderStoryCanvas(options: StoryImageOptions): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = STORY_W;
  canvas.height = STORY_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const accent = ACCENT_BY_ID[options.note.accentColor] ?? ACCENT_BY_ID.pink;
  const theme = STORY_THEMES[options.style ?? 'pink'] ?? STORY_THEMES.pink;
  const recipient = options.recipientName.trim() || 'You';
  const dateLabel = storyDate(options.note).toUpperCase();
  const body = options.body.trim();

  drawBackground(ctx, theme);

  // Card shadow + surface
  ctx.fillStyle = theme.shade;
  ctx.fillRect(CARD_X + 14, CARD_Y + 14, CARD_W, CARD_H);
  ctx.fillStyle = theme.card;
  ctx.fillRect(CARD_X, CARD_Y, CARD_W, CARD_H);

  // Accent band at the top of the card
  ctx.fillStyle = accent.bg;
  ctx.fillRect(CARD_X, CARD_Y, CARD_W, BAND_H);
  ctx.fillStyle = theme.ink;
  ctx.fillRect(CARD_X, CARD_Y + BAND_H - 4, CARD_W, 4);

  ctx.fillStyle = accent.fg;
  ctx.font = `700 25px ${FONT_STACK}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(options.note.isAnonymous ? 'ANONYMOUS NOTE' : 'A NOTE', INNER_X, CARD_Y + 54);
  ctx.font = `600 25px ${FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.fillText(dateLabel, CARD_X + CARD_W - PAD, CARD_Y + 54);
  ctx.textAlign = 'left';

  // Avatar with a hard pixel shadow. An optional sticker badge sits at its top-right corner.
  const avatarX = INNER_X;
  const avatarY = HEADER_TOP;
  ctx.fillStyle = theme.shade;
  ctx.fillRect(avatarX + 8, avatarY + 8, AVATAR_SIZE_PX, AVATAR_SIZE_PX);
  drawPixelAvatar(ctx, options.note.avatarGrid, options.note.avatarBg, avatarX, avatarY, AVATAR_SIZE_PX);
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 5;
  ctx.strokeRect(avatarX, avatarY, AVATAR_SIZE_PX, AVATAR_SIZE_PX);
  if (options.note.sticker) {
    drawSticker(ctx, options.note.sticker, avatarX + AVATAR_SIZE_PX - 46, avatarY - 14, 58);
  }

  // Sender and recipient block. The avatar belongs to the sender, so "FROM Anonymous"
  // sits next to it; the reader's name goes in a separate TO chip underneath so it is
  // never mistaken for the anonymous writer's name.
  const metaX = avatarX + AVATAR_SIZE_PX + 32;
  const metaW = CARD_X + CARD_W - PAD - metaX;
  const senderLabel = options.note.isAnonymous ? 'Anonymous' : options.note.displayName;

  ctx.fillStyle = theme.soft;
  ctx.font = `700 25px ${FONT_STACK}`;
  ctx.fillText('FROM', metaX, avatarY + 28);

  const senderSize = fitFontSize(ctx, senderLabel, metaW, 62, 34, 700);
  ctx.fillStyle = theme.ink;
  ctx.font = `700 ${senderSize}px ${FONT_STACK}`;
  ctx.fillText(senderLabel, metaX, avatarY + 28 + senderSize + 14, metaW);

  const toText = `TO  ${recipient}`;
  const toSize = fitFontSize(ctx, toText, metaW - 36, 30, 20, 700);
  ctx.font = `700 ${toSize}px ${FONT_STACK}`;
  const chipW = Math.min(metaW, Math.ceil(ctx.measureText(toText).width) + 36);
  const chipH = 48;
  const chipY = avatarY + AVATAR_SIZE_PX - chipH - 8;
  ctx.fillStyle = accent.bg;
  ctx.fillRect(metaX, chipY, chipW, chipH);
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 4;
  ctx.strokeRect(metaX, chipY, chipW, chipH);
  ctx.fillStyle = accent.fg;
  ctx.fillText(toText, metaX + 18, chipY + chipH / 2 + toSize * 0.35, chipW - 36);

  // Divider
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(INNER_X, DIVIDER_Y);
  ctx.lineTo(INNER_X + INNER_W, DIVIDER_Y);
  ctx.stroke();

  // Answers block (measured first so the message box gets whatever is left)
  const answersMaxH = Math.max(0, REGION_H - MIN_MESSAGE_BOX_H - GAP);
  const answersLayout = layoutAnswers(ctx, options.answers, answersMaxH);
  const answersH = answersLayout?.height ?? 0;
  const messageH = Math.max(
    MIN_MESSAGE_BOX_H,
    REGION_H - (answersLayout ? answersH + GAP : 0)
  );

  // Message box
  ctx.fillStyle = theme.shade;
  ctx.fillRect(INNER_X + 8, REGION_TOP + 8, INNER_W, messageH);
  ctx.fillStyle = theme.messageBg;
  ctx.fillRect(INNER_X, REGION_TOP, INNER_W, messageH);
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 5;
  ctx.strokeRect(INNER_X, REGION_TOP, INNER_W, messageH);
  // Small accent corner block on the message box
  ctx.fillStyle = accent.bg;
  ctx.fillRect(INNER_X + 24, REGION_TOP - 9, 84, 18);
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 3;
  ctx.strokeRect(INNER_X + 24, REGION_TOP - 9, 84, 18);

  drawMessage(ctx, body, REGION_TOP, messageH, theme);

  if (answersLayout) {
    const answersTop = REGION_TOP + messageH + GAP;
    drawAnswers(ctx, answersLayout, INNER_X, answersTop, accent.bg, accent.fg, theme);
  }

  // Footer strip
  const footerY = CARD_Y + CARD_H - FOOTER_H;
  ctx.fillStyle = theme.footerBg;
  ctx.fillRect(CARD_X, footerY, CARD_W, FOOTER_H);
  ctx.fillStyle = theme.footerBrand;
  ctx.font = `700 24px ${FONT_STACK}`;
  ctx.fillText('SECRET KNOCK', INNER_X, footerY + 48);
  ctx.fillStyle = theme.footerMeta;
  ctx.font = `600 23px ${FONT_STACK}`;
  ctx.textAlign = 'right';
  ctx.fillText('secret-knock.web.app', CARD_X + CARD_W - PAD, footerY + 48);
  ctx.textAlign = 'left';

  // Card border on top of everything
  ctx.strokeStyle = theme.ink;
  ctx.lineWidth = 6;
  ctx.strokeRect(CARD_X, CARD_Y, CARD_W, CARD_H);

  return canvas;
}

let storyFontsPromise: Promise<void> | null = null;

function ensureStoryFonts(): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return Promise.resolve();
  if (!storyFontsPromise) {
    storyFontsPromise = Promise.all([
      document.fonts.load(`700 64px "Inter Tight"`),
      document.fonts.load(`600 52px "Inter Tight"`),
      document.fonts.load(`600 31px "Inter Tight"`),
    ])
      .then(() => document.fonts.ready)
      .then(() => undefined)
      .catch(() => {
        // The fallback stack renders fine if the web font cannot load.
      });
  }
  return storyFontsPromise;
}

/** Renders the note and resolves with a PNG blob + a suggested filename. */
export async function buildStoryImage(
  options: StoryImageOptions
): Promise<{ blob: Blob; filename: string }> {
  await ensureStoryFonts();
  const canvas = renderStoryCanvas(options);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error('Could not build the story image.'));
    }, 'image/png');
  });
  return { blob, filename: storyFilename(options) };
}

/** Triggers a normal browser download for the given PNG blob. */
export function downloadStoryImage(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
