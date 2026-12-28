export type AccentColor = 'pink' | 'green' | 'lavender' | 'blue' | 'coral' | 'mint';

export interface AccentMeta {
  id: AccentColor;
  label: string;
  bg: string;
  fg: string;
}

export const ACCENT_COLORS: readonly AccentMeta[] = [
  { id: 'pink', label: 'Pink', bg: '#D873B3', fg: '#0A0A0A' },
  { id: 'green', label: 'Green', bg: '#2BA676', fg: '#0A0A0A' },
  { id: 'lavender', label: 'Lavender', bg: '#A98BF7', fg: '#0A0A0A' },
  { id: 'blue', label: 'Blue', bg: '#2370E8', fg: '#FFFFFF' },
  { id: 'coral', label: 'Coral', bg: '#FF5A5A', fg: '#0A0A0A' },
  { id: 'mint', label: 'Mint', bg: '#22C98A', fg: '#0A0A0A' },
] as const;

export const ACCENT_BY_ID: Record<AccentColor, AccentMeta> = {
  pink: ACCENT_COLORS[0],
  green: ACCENT_COLORS[1],
  lavender: ACCENT_COLORS[2],
  blue: ACCENT_COLORS[3],
  coral: ACCENT_COLORS[4],
  mint: ACCENT_COLORS[5],
};

export const AVATAR_SIZE = 10;
export const AVATAR_CELLS = AVATAR_SIZE * AVATAR_SIZE;
export const AVATAR_GRID_REGEX = /^[0-9a-f]{100}$/;

export interface PaletteColor {
  code: string;
  label: string;
  hex: string | null; // null = transparent (shows avatarBg)
}

export const AVATAR_PALETTE: readonly PaletteColor[] = [
  { code: '0', label: 'Eraser', hex: null },
  { code: '1', label: 'Ink', hex: '#0A0A0A' },
  { code: '2', label: 'Paper', hex: '#FFFFFF' },
  { code: '3', label: 'Sodium', hex: '#F3ACF0' },
  { code: '4', label: 'Blue', hex: '#2370E8' },
  { code: '5', label: 'Pink', hex: '#D873B3' },
  { code: '6', label: 'Green', hex: '#2BA676' },
  { code: '7', label: 'Lavender', hex: '#A98BF7' },
  { code: '8', label: 'Coral', hex: '#FF5A5A' },
  { code: '9', label: 'Mint', hex: '#22C98A' },
  { code: 'a', label: 'Butter', hex: '#FFE17D' },
  { code: 'b', label: 'Peach', hex: '#FFC7A2' },
  { code: 'c', label: 'Brown', hex: '#8B5A3C' },
  { code: 'd', label: 'Slate', hex: '#52525B' },
  { code: 'e', label: 'Sky', hex: '#7CC7FF' },
  { code: 'f', label: 'Rose', hex: '#FF8FC4' },
] as const;

/** Optional pixel stickers the writer can put on an envelope. */
export const STICKER_IDS = ['heart', 'star', 'sparkle'] as const;
export type StickerId = (typeof STICKER_IDS)[number];

export function sanitizeSticker(raw: unknown): StickerId | null {
  const value = String(raw ?? '');
  return (STICKER_IDS as readonly string[]).includes(value) ? (value as StickerId) : null;
}

export const STICKER_SPRITES: Record<StickerId, { rows: string[]; color: string; label: string }> = {
  heart: {
    label: 'Heart',
    color: '#FF5A5A',
    rows: ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000', '0000000'],
  },
  star: {
    label: 'Star',
    color: '#FFE17D',
    rows: ['0001000', '0001000', '1111111', '0111110', '0011100', '0110110', '0000000'],
  },
  sparkle: {
    label: 'Sparkle',
    color: '#7CC7FF',
    rows: ['0001000', '0011100', '0111110', '1111111', '0111110', '0011100', '0001000'],
  },
};

export const PALETTE_HEX_MAP: Record<string, string | null> = Object.fromEntries(
  AVATAR_PALETTE.map((c) => [c.code, c.hex])
);

export const AVATAR_BG_OPTIONS = [
  { hex: '#F3ACF0', label: 'Sodium' },
  { hex: '#FFFFFF', label: 'Paper' },
  { hex: '#0A0A0A', label: 'Ink' },
  { hex: '#2370E8', label: 'Blue' },
  { hex: '#D873B3', label: 'Pink' },
  { hex: '#2BA676', label: 'Green' },
  { hex: '#A98BF7', label: 'Lavender' },
  { hex: '#FF5A5A', label: 'Coral' },
  { hex: '#22C98A', label: 'Mint' },
] as const;

export type AvatarBgHex = (typeof AVATAR_BG_OPTIONS)[number]['hex'];

export const ALLOWED_BG_SET = new Set<string>(AVATAR_BG_OPTIONS.map((o) => o.hex));

export type AvatarCategory = 'all' | 'female' | 'male' | 'aesthetic' | 'cute' | 'animals' | 'food';

export const AVATAR_CATEGORIES: readonly { id: AvatarCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'female', label: 'Female' },
  { id: 'male', label: 'Male' },
  { id: 'aesthetic', label: 'Aesthetic' },
  { id: 'cute', label: 'Cute' },
  { id: 'animals', label: 'Animals' },
  { id: 'food', label: 'Food' },
] as const;

export interface AvatarPreset {
  id: string;
  label: string;
  category: Exclude<AvatarCategory, 'all'>;
  bg: AvatarBgHex;
  grid: string;
}

const rowsToGrid = (rows: string[]): string => {
  const joined = rows.join('');
  return AVATAR_GRID_REGEX.test(joined) ? joined : '0'.repeat(AVATAR_CELLS);
};

export const AVATAR_PRESETS: readonly AvatarPreset[] = [
  // ---- Female (8) ----
  {
    id: 'fem_luna',
    label: 'Luna',
    category: 'female',
    bg: '#F3ACF0',
    grid: rowsToGrid([
      '0011111100',
      '0111111110',
      '011bbbb110',
      '01b1bb1b10',
      '01bfbbfb10',
      '011b22b110',
      '0111bb1110',
      '0055555500',
      '0555225550',
      '0555555550',
    ]),
  },
  {
    id: 'fem_mina',
    label: 'Mina',
    category: 'female',
    bg: '#FFFFFF',
    grid: rowsToGrid([
      '0cc0000cc0',
      '0cc1111cc0',
      '01cccccc10',
      '01cbbbbc10',
      '01b1bb1b10',
      '01bfbbfb10',
      '001bbbb100',
      '0077227700',
      '0777777770',
      '0777777770',
    ]),
  },
  {
    id: 'fem_chloe',
    label: 'Chloe',
    category: 'female',
    bg: '#22C98A',
    grid: rowsToGrid([
      '0011881100',
      '01cccccc10',
      '01cbbbbc10',
      '01b1bb1b10',
      '01bfbbfb10',
      '01cbbbb110',
      '01ccbbcc10',
      '01c2222c10',
      '01c2ff2c10',
      '0002222000',
    ]),
  },
  {
    id: 'fem_sora',
    label: 'Sora',
    category: 'female',
    bg: '#A98BF7',
    grid: rowsToGrid([
      '0055555500',
      '05f5ff5f50',
      '0fbbbbbbf0',
      '0111bb1110',
      '01e1bb1e10',
      '0111bb1110',
      '00fbffbf00',
      '0099229900',
      '0999229990',
      '0999999990',
    ]),
  },
  {
    id: 'fem_aria',
    label: 'Aria',
    category: 'female',
    bg: '#0A0A0A',
    grid: rowsToGrid([
      '00a0aa0a00',
      '00aaaaaa00',
      '01aaaaaa10',
      '01abbbba10',
      '01b1bb1b10',
      '01bfbbfb10',
      '01abbbba10',
      '0a888888a0',
      '0888aa8880',
      '0888888880',
    ]),
  },
  {
    id: 'fem_kira',
    label: 'Kira',
    category: 'female',
    bg: '#D873B3',
    grid: rowsToGrid([
      '0001111000',
      '0011111120',
      '0111111122',
      '011bbbb110',
      '01b1bb1b10',
      '01bfbbfb10',
      '001bbbb100',
      '0044224400',
      '0444ee4440',
      '0444444440',
    ]),
  },

  {
    id: 'fem_noor',
    label: 'Noor',
    category: 'female',
    bg: '#22C98A',
    grid: rowsToGrid([
      '0077777700',
      '0777777770',
      '0777777770',
      '07bbbbbb70',
      '07b1bb1b70',
      '07bb88bb70',
      '0777777770',
      '0777777770',
      '0722222270',
      '0777777770',
    ]),
  },
  {
    id: 'fem_juno',
    label: 'Juno',
    category: 'female',
    bg: '#F3ACF0',
    grid: rowsToGrid([
      '0044444400',
      '0444444440',
      '0444444440',
      '0444444440',
      '04b1bb1b40',
      '04bb88bb40',
      '0400000040',
      '0033bb3300',
      '0033333300',
      '0033333300',
    ]),
  },

  // ---- Male (8) ----
  {
    id: 'male_leo',
    label: 'Leo',
    category: 'male',
    bg: '#22C98A',
    grid: rowsToGrid([
      '001c1c1100',
      '01cccccc10',
      '01cbbbbc10',
      '01b1bb1b10',
      '01bbbbbb10',
      '001bbbb100',
      '0044444400',
      '0442442440',
      '0442442440',
      '0444444440',
    ]),
  },
  {
    id: 'male_max',
    label: 'Max',
    category: 'male',
    bg: '#FFFFFF',
    grid: rowsToGrid([
      '0088888800',
      '0888828880',
      '8888888880',
      '01cbbbbc10',
      '01b1bb1b10',
      '01bb11bb10',
      '001bbbb100',
      '0011111100',
      '0111221110',
      '0111111110',
    ]),
  },
  {
    id: 'male_kai',
    label: 'Kai',
    category: 'male',
    bg: '#F3ACF0',
    grid: rowsToGrid([
      '0011111100',
      '01111d1110',
      '011bbbb110',
      '0111bb1110',
      '01e1bb1e10',
      '0111bb1110',
      '001bbbb100',
      '0066666600',
      '0662662660',
      '0666666660',
    ]),
  },
  {
    id: 'male_nico',
    label: 'Nico',
    category: 'male',
    bg: '#0A0A0A',
    grid: rowsToGrid([
      '0007777000',
      '0077777700',
      '0333333330',
      '01cbbbbc10',
      '01b1bb1b10',
      '01b2222b10',
      '001bbbb100',
      '00dddddd00',
      '0dd2dd2dd0',
      '0dddddddd0',
    ]),
  },
  {
    id: 'male_zane',
    label: 'Zane',
    category: 'male',
    bg: '#A98BF7',
    grid: rowsToGrid([
      '0a0aa0a0a0',
      '0aaaaaaaa0',
      '01abbbba10',
      '0111111110',
      '0112111210',
      '01b1111b10',
      '001bbbb100',
      '0011881100',
      '0111881110',
      '0111881110',
    ]),
  },
  {
    id: 'male_buddy',
    label: 'Buddy',
    category: 'male',
    bg: '#2370E8',
    grid: rowsToGrid([
      '0011111100',
      '01cccccc10',
      '01cbbbbc10',
      '01b1bb1b10',
      '01bbbbbb10',
      '001b88b100',
      '0001111000',
      '0022222200',
      '0222aa2220',
      '0222222220',
    ]),
  },

  {
    id: 'male_theo',
    label: 'Theo',
    category: 'male',
    bg: '#F3ACF0',
    grid: rowsToGrid([
      '00cc00cc00',
      '0cccccccc0',
      '0cccccccc0',
      '0cbbbbbbc0',
      '0cb1bb1bc0',
      '00bb88bb00',
      '0000000000',
      '0022442200',
      '0022222200',
      '0022222200',
    ]),
  },
  {
    id: 'male_omar',
    label: 'Omar',
    category: 'male',
    bg: '#2370E8',
    grid: rowsToGrid([
      '0008888000',
      '0088888800',
      '08bbbbbb80',
      '00bbbbbb00',
      '00b1bb1b00',
      '00bbbbbb00',
      '001bbbb100',
      '0011bb1100',
      '0011221100',
      '0011111100',
    ]),
  },

  // ---- Aesthetic (8) ----
  {
    id: 'aes_moon',
    label: 'Moon',
    category: 'aesthetic',
    bg: '#0A0A0A',
    grid: rowsToGrid([
      '0000000200',
      '000aaa0000',
      '00aa200000',
      '00aa0000a0',
      '00aa000000',
      '00aa000e00',
      '00aaa00000',
      '000aaa0000',
      '0200000000',
      '0000002000',
    ]),
  },
  {
    id: 'aes_cloud',
    label: 'Cloud',
    category: 'aesthetic',
    bg: '#2370E8',
    grid: rowsToGrid([
      '0000000000',
      '0000220000',
      '0002222000',
      '0022222200',
      '0221221220',
      '022f22f220',
      '0222222220',
      '0022222200',
      '0000000000',
      '00000e00e0',
    ]),
  },
  {
    id: 'aes_sakura',
    label: 'Sakura',
    category: 'aesthetic',
    bg: '#F3ACF0',
    grid: rowsToGrid([
      '0000220000',
      '0002ff2000',
      '0222ff2220',
      '02ff88ff20',
      '0028aa8200',
      '0008aa8000',
      '002f88f200',
      '02ff22ff20',
      '0220000220',
      '0000000000',
    ]),
  },
  {
    id: 'aes_matcha',
    label: 'Matcha',
    category: 'aesthetic',
    bg: '#FFFFFF',
    grid: rowsToGrid([
      '000e00e000',
      '0000e00e00',
      '0000000000',
      '0111111100',
      '0199999110',
      '0122222101',
      '0122922110',
      '0122222100',
      '0011111000',
      '0000000000',
    ]),
  },
  {
    id: 'aes_planet',
    label: 'Saturn',
    category: 'aesthetic',
    bg: '#0A0A0A',
    grid: rowsToGrid([
      '0000000200',
      '0000aa0000',
      '000aaaa00e',
      '0033333300',
      '0eee337eee',
      '0ee37773e0',
      '0007777000',
      '0000770000',
      '0200000000',
      '0000000a00',
    ]),
  },
  {
    id: 'aes_butterfly',
    label: 'Wing',
    category: 'aesthetic',
    bg: '#A98BF7',
    grid: rowsToGrid([
      '0000000000',
      '02f0110f20',
      '0fff11fff0',
      '0f3f11f3f0',
      '00ff11ff00',
      '0055115500',
      '0053113500',
      '0055115500',
      '0000110000',
      '0000000000',
    ]),
  },

  {
    id: 'aes_candle',
    label: 'Candle',
    category: 'aesthetic',
    bg: '#0A0A0A',
    grid: rowsToGrid([
      '0000200000',
      '0000aa0000',
      '0e00880000',
      '00000a0000',
      '000ffff0e0',
      '0002f22000',
      '0e02f22000',
      '0002222000',
      '00022220f0',
      '0002222000',
    ]),
  },
  {
    id: 'aes_rainbow',
    label: 'Rainbow',
    category: 'aesthetic',
    bg: '#0A0A0A',
    grid: rowsToGrid([
      '0000000000',
      '008aaaa800',
      '08a9999a80',
      '08aeeeea80',
      '0229ee9220',
      '2220000222',
      '2220000222',
      '0000000000',
      '0000000000',
      '0000000000',
    ]),
  },

  // ---- Cute (8) ----
  {
    id: 'cat',
    label: 'Cat',
    category: 'cute',
    bg: '#A98BF7',
    grid: rowsToGrid([
      '0000000000',
      '0110000110',
      '0151111510',
      '0122222210',
      '0121221210',
      '0122882210',
      '0121221210',
      '0011221100',
      '0001111000',
      '0000000000',
    ]),
  },
  {
    id: 'smile',
    label: 'Smile',
    category: 'cute',
    bg: '#2370E8',
    grid: rowsToGrid([
      '0000000000',
      '0011111100',
      '01aaaaaa10',
      '01a1aa1a10',
      '01aaaaaa10',
      '01a8aa8a10',
      '01aa11aa10',
      '0011111100',
      '0000000000',
      '0000000000',
    ]),
  },
  {
    id: 'ghost',
    label: 'Ghost',
    category: 'cute',
    bg: '#0A0A0A',
    grid: rowsToGrid([
      '0000000000',
      '0002222000',
      '0022222200',
      '0021221200',
      '0022222200',
      '0025225200',
      '0022222200',
      '0022222200',
      '0020220200',
      '0000000000',
    ]),
  },
  {
    id: 'bot',
    label: 'Robot',
    category: 'cute',
    bg: '#22C98A',
    grid: rowsToGrid([
      '0000880000',
      '0000110000',
      '0111111110',
      '0122222210',
      '0124224210',
      '0122222210',
      '0121111210',
      '0111111110',
      '0001001000',
      '0000000000',
    ]),
  },
  {
    id: 'heart',
    label: 'Heart',
    category: 'cute',
    bg: '#F3ACF0',
    grid: rowsToGrid([
      '0000000000',
      '0011001100',
      '0188118810',
      '0182888810',
      '0188888810',
      '0018888100',
      '0001881000',
      '0000110000',
      '0000000000',
      '0000000000',
    ]),
  },
  {
    id: 'duck',
    label: 'Duck',
    category: 'cute',
    bg: '#D873B3',
    grid: rowsToGrid([
      '0000000000',
      '000aaaa000',
      '00aaaaaa00',
      '00a1aaaa00',
      '088aaaaa00',
      '000aa2aa00',
      '00aaaaaa20',
      '000aaaa000',
      '0008008000',
      '0000000000',
    ]),
  },
  {
    id: 'cute_star',
    label: 'Star',
    category: 'cute',
    bg: '#2370E8',
    grid: rowsToGrid([
      '0000aa0000',
      '0000aa0000',
      '000aaaa000',
      '000aaaa000',
      '0aa1aa1aa0',
      '0afaaaafa0',
      '00aa11aa00',
      '00aaaaaa00',
      '00aa00aa00',
      '00aa00aa00',
    ]),
  },
  {
    id: 'cute_mushroom',
    label: 'Mushroom',
    category: 'cute',
    bg: '#22C98A',
    grid: rowsToGrid([
      '0088888800',
      '0888828880',
      '0828888880',
      '0882888280',
      '0888888880',
      '0002222000',
      '0002112000',
      '0002bb2000',
      '0002222000',
      '0000000000',
    ]),
  },

  // ---- Animals (8) ----
  {
    id: 'dog',
    label: 'Dog',
    category: 'animals',
    bg: '#2370E8',
    grid: rowsToGrid([
      '0000000000',
      '00cccccc00',
      'ccbbbbbbcc',
      'ccb1bb1bcc',
      'ccbbbbbbcc',
      'cc221122cc',
      'cc221122cc',
      '0022822200',
      '00cccccc00',
      '00cccccc00',
    ]),
  },
  {
    id: 'panda',
    label: 'Panda',
    category: 'animals',
    bg: '#22C98A',
    grid: rowsToGrid([
      '0110000110',
      '0110000110',
      '0222222220',
      '0211221120',
      '0221221220',
      '0222112220',
      '0222112220',
      '1122222211',
      '1122222211',
      '1122222211',
    ]),
  },
  {
    id: 'fox',
    label: 'Fox',
    category: 'animals',
    bg: '#A98BF7',
    grid: rowsToGrid([
      '0f800008f0',
      '0888888880',
      '0881881880',
      '0888888880',
      '0222112220',
      '0222112220',
      '0000000000',
      '0088228800',
      '0088228800',
      '0000000000',
    ]),
  },
  {
    id: 'frog',
    label: 'Frog',
    category: 'animals',
    bg: '#F3ACF0',
    grid: rowsToGrid([
      '0000000000',
      '0220000220',
      '0610000160',
      '0666666660',
      '0f666666f0',
      '0661111660',
      '0099999900',
      '0096666900',
      '0099999900',
      '0000000000',
    ]),
  },
  {
    id: 'penguin',
    label: 'Penguin',
    category: 'animals',
    bg: '#2370E8',
    grid: rowsToGrid([
      '0011111100',
      '0111111110',
      '0121221210',
      '0122882210',
      '0122882210',
      '0122222210',
      '0112222110',
      '0112222110',
      '0012222100',
      '0088228800',
    ]),
  },
  {
    id: 'bear',
    label: 'Bear',
    category: 'animals',
    bg: '#D873B3',
    grid: rowsToGrid([
      '0bc0000cb0',
      '0cc0000cc0',
      '0cccccccc0',
      '0c1cccc1c0',
      '0ccb11bcc0',
      '0ccbbbbcc0',
      '0ccc11ccc0',
      '00cccccc00',
      '00cbbbbc00',
      '00cccccc00',
    ]),
  },
  {
    id: 'bunny',
    label: 'Bunny',
    category: 'animals',
    bg: '#A98BF7',
    grid: rowsToGrid([
      '0022002200',
      '00f2002f00',
      '00f2002f00',
      '0222222220',
      '0212222120',
      '0222ff2220',
      '0222112220',
      '0222222220',
      '0022ff2200',
      '0022ff2200',
    ]),
  },
  {
    id: 'bee',
    label: 'Bee',
    category: 'animals',
    bg: '#F3ACF0',
    grid: rowsToGrid([
      '0100000100',
      '00aaaaaa00',
      '00a1aa1a00',
      '22aaaaaa22',
      '2211111122',
      '22aaaaaa22',
      '0111111110',
      '0aaaaaaaa0',
      '0000110000',
      '0000110000',
    ]),
  },

  // ---- Food (8) ----
  {
    id: 'boba',
    label: 'Boba',
    category: 'food',
    bg: '#F3ACF0',
    grid: rowsToGrid([
      '0000008800',
      '0000008800',
      '0222222220',
      '0111111110',
      '00b2bb2b00',
      '00b2bb2b00',
      '00b1b12b00',
      '00b21b1b00',
      '00b1b12b00',
      '0000000000',
    ]),
  },
  {
    id: 'pizza',
    label: 'Pizza',
    category: 'food',
    bg: '#FFFFFF',
    grid: rowsToGrid([
      '0000000000',
      '00cccccc00',
      '00a8aa8a00',
      '00aa2aaa00',
      '00aa8a2a00',
      '000aaaa000',
      '000aa8a000',
      '0000aa0000',
      '0000aa0000',
      '0000000000',
    ]),
  },
  {
    id: 'donut',
    label: 'Donut',
    category: 'food',
    bg: '#22C98A',
    grid: rowsToGrid([
      '0000000000',
      '00cccccc00',
      '0f2faf9ff0',
      '0ff1ff2ff0',
      '0fff00faf0',
      '0cfc00cfc0',
      '0c2ccc1cc0',
      '00cccccc00',
      '0000000000',
      '0000000000',
    ]),
  },
  {
    id: 'strawberry',
    label: 'Strawberry',
    category: 'food',
    bg: '#FFFFFF',
    grid: rowsToGrid([
      '0000660000',
      '0009669000',
      '0888888880',
      '08a88a8880',
      '0882888a80',
      '0888a88880',
      '08a888a880',
      '0088888800',
      '0008888000',
      '0000000000',
    ]),
  },
  {
    id: 'ramen',
    label: 'Ramen',
    category: 'food',
    bg: '#2370E8',
    grid: rowsToGrid([
      '0020200cc0',
      '00202000cc',
      '00aaaaa00c',
      '0022aa2200',
      '00aaaaa200',
      '0111111110',
      '0222222220',
      '0288888820',
      '0022222200',
      '0011111100',
    ]),
  },
  {
    id: 'coffee',
    label: 'Coffee',
    category: 'food',
    bg: '#A98BF7',
    grid: rowsToGrid([
      '0020020000',
      '0020020000',
      '0111111000',
      '02cccc2110',
      '0222222100',
      '0222222110',
      '0111111000',
      '0000000000',
      '0000000000',
      '0000000000',
    ]),
  },
  {
    id: 'avocado',
    label: 'Avocado',
    category: 'food',
    bg: '#FFFFFF',
    grid: rowsToGrid([
      '0000cc0000',
      '0006666000',
      '0009669000',
      '0069999600',
      '0069999600',
      '0069bc9600',
      '0069cc9600',
      '0069999600',
      '0006666000',
      '0000000000',
    ]),
  },
  {
    id: 'cupcake',
    label: 'Cupcake',
    category: 'food',
    bg: '#2370E8',
    grid: rowsToGrid([
      '0000880000',
      '00ffffff00',
      '0f2ff8fff0',
      '0ff7fffaf0',
      '00ffffff00',
      '0032323300',
      '0032323300',
      '0032323300',
      '0032323300',
      '0000000000',
    ]),
  },
];

/** Finds the library preset matching a stored grid + background, if it is still one of ours. */
export function findAvatarPreset(grid: string, bg: string): AvatarPreset | null {
  return AVATAR_PRESETS.find((preset) => preset.grid === grid && preset.bg === bg) ?? null;
}

/** Random library look, for the "Surprise me" button. */
export function randomAvatarPreset(pool: readonly AvatarPreset[] = AVATAR_PRESETS): AvatarPreset {
  const list = pool.length > 0 ? pool : AVATAR_PRESETS;
  return list[Math.floor(Math.random() * list.length)];
}

export function sanitizeAvatarGrid(grid: string): string {
  const lower = grid.toLowerCase();
  if (AVATAR_GRID_REGEX.test(lower)) return lower;
  return AVATAR_PRESETS[0].grid;
}

export function sanitizeAvatarBg(bg: string): AvatarBgHex {
  if (ALLOWED_BG_SET.has(bg)) return bg as AvatarBgHex;
  return '#A98BF7';
}

export function createEmptyGrid(): string {
  return '0'.repeat(AVATAR_CELLS);
}

export function setGridPixel(grid: string, index: number, colorCode: string, mirrorX = false): string {
  if (index < 0 || index >= AVATAR_CELLS) return grid;
  const code = /^[0-9a-f]$/.test(colorCode) ? colorCode : '1';
  const chars = grid.split('');
  chars[index] = code;
  if (mirrorX) {
    const row = Math.floor(index / AVATAR_SIZE);
    const col = index % AVATAR_SIZE;
    const mirrorCol = AVATAR_SIZE - 1 - col;
    chars[row * AVATAR_SIZE + mirrorCol] = code;
  }
  return chars.join('');
}

export function generateRandomAvatar(): { grid: string; bg: AvatarBgHex } {
  const bgChoice = AVATAR_BG_OPTIONS[Math.floor(Math.random() * AVATAR_BG_OPTIONS.length)];
  const usableCodes = AVATAR_PALETTE.slice(1)
    .map((p) => p.code)
    .filter((code) => PALETTE_HEX_MAP[code] !== bgChoice.hex);

  const primary = usableCodes[Math.floor(Math.random() * usableCodes.length)];
  const secondary = usableCodes[Math.floor(Math.random() * usableCodes.length)];
  const eyeColor = bgChoice.hex === '#0A0A0A' ? '2' : '1';

  const cells = new Array<string>(AVATAR_CELLS).fill('0');
  for (let r = 1; r <= 8; r++) {
    for (let c = 1; c <= 4; c++) {
      const distFromCenter = Math.abs(r - 4.5) * 0.65 + (4.5 - c);
      if (distFromCenter < 3.4 && Math.random() > 0.25) {
        const chosen = Math.random() > 0.35 ? primary : secondary;
        cells[r * AVATAR_SIZE + c] = chosen;
        cells[r * AVATAR_SIZE + (AVATAR_SIZE - 1 - c)] = chosen;
      }
    }
  }
  cells[3 * AVATAR_SIZE + 3] = eyeColor;
  cells[3 * AVATAR_SIZE + 6] = eyeColor;
  cells[4 * AVATAR_SIZE + 3] = eyeColor;
  cells[4 * AVATAR_SIZE + 6] = eyeColor;

  cells[6 * AVATAR_SIZE + 3] = eyeColor;
  cells[6 * AVATAR_SIZE + 6] = eyeColor;
  cells[7 * AVATAR_SIZE + 4] = eyeColor;
  cells[7 * AVATAR_SIZE + 5] = eyeColor;

  return {
    grid: sanitizeAvatarGrid(cells.join('')),
    bg: bgChoice.hex,
  };
}
