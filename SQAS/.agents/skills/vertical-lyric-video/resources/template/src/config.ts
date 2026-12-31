// ====== CẤU HÌNH VIDEO (chỉ cần sửa file này) ======
// Bản mẫu: "Nơi Chân Trời Mới" 45s. Thay chữ, màu, mốc thời gian, âm thanh theo video mới.
import sync from './sync.json';

export const YELLOW = '#FFD400';
export const RED = '#FF3B3B';
export const WHITE = '#F5F7FA';
export const MUTED = '#9AA3B5';

export const FPS = 30;
export const TOTAL_SECONDS = 45;
export const SONG_START = 3; // giây nhạc bắt đầu (sau hook)
export const SONG_SECONDS = 25; // độ dài bài hát
export const BPM: number = sync.bpm;

export const TITLE: [string, string] = ['NƠI CHÂN TRỜI ', 'MỚI']; // [chữ trắng, chữ vàng]

// Tên file nằm trong thư mục input/
export const ASSETS = { portrait: 'portrait.jpg', song: 'song.mp3' };
export const VOICES = [
  { file: 'hook_vo.mp3', at: 0.1 },
  { file: 's4_vo.mp3', at: 29 },
  { file: 'cta_vo.mp3', at: 36.4 },
];

// ---------- Kiểu dữ liệu ----------
export type Tok = { t: string; c?: string; at: number };
export type Block = { size: number; ghost?: boolean; gapBefore?: number; tokens: Tok[] };
export type Scene = {
  range: [number, number]; // giây
  layout: 'hook' | 'card';
  top?: number; // vị trí khối chữ (layout card)
  chip?: { label: string; sub: string; at: number };
  blocks: Block[];
  button?: { label: string; at: number };
};

// ---------- Hàm trợ giúp tạo token ----------
/** Token theo từng từ của bài hát (index trong sync.json) + SONG_START. colors: {chỉ-số-từ: màu}. */
export const lyric = (from: number, to: number, colors: Record<number, string> = {}): Tok[] =>
  sync.words.slice(from, to + 1).map((w, k) => ({
    t: w.w,
    c: colors[from + k],
    at: w.s + SONG_START,
  }));

/** Token cho câu thường. times: mảng giây cho từng từ, hoặc {at, step}. colors: {từ-không-dấu-câu: màu}. */
export const seq = (
  text: string,
  times: number[] | { at: number; step: number },
  colors: Record<string, string> = {},
): Tok[] =>
  text.split(/\s+/).map((t, i) => ({
    t,
    c: colors[t.replace(/[.,!?…]/g, '')],
    at: Array.isArray(times) ? times[i] : times.at + i * times.step,
  }));

const W = sync.words.map((w) => ({ ...w, at: w.s + SONG_START }));

// ---------- Các cảnh ----------
export const SCENES: Scene[] = [
  {
    range: [0, 3],
    layout: 'hook',
    blocks: [
      {
        size: 108,
        tokens: [
          { t: 'Có', at: 0.25 },
          { t: 'những', at: 0.45 },
          { t: 'người…', at: 0.75 },
          { t: 'đi', c: RED, at: 1.35 },
          { t: 'qua', c: RED, at: 1.6 },
          { t: 'cả', c: YELLOW, at: 1.9 },
          { t: 'đời', c: YELLOW, at: 2.1 },
          { t: 'mình.', at: 2.3 },
        ],
      },
    ],
  },
  {
    range: [3, 13],
    layout: 'card',
    top: 1090,
    chip: { label: 'Ý 1 · NỖI NHỚ', sub: 'Có những nỗi nhớ không gọi tên', at: 3.2 },
    blocks: [
      { size: 78, ghost: true, gapBefore: 50, tokens: lyric(0, 13, { 0: YELLOW, 1: YELLOW, 10: RED, 11: RED }) },
    ],
  },
  {
    range: [13, 24.5],
    layout: 'card',
    top: 1090,
    chip: { label: 'Ý 2 · BƯỚC TIẾP', sub: 'Buông không phải là quên', at: 13.1 },
    blocks: [
      {
        size: 78,
        ghost: true,
        gapBefore: 50,
        tokens: lyric(14, 27, { 16: YELLOW, 17: YELLOW, 18: YELLOW, 25: RED, 26: RED, 27: RED }),
      },
    ],
  },
  {
    range: [24.5, 36],
    layout: 'card',
    top: 1090,
    chip: { label: 'Ý 3 · TRÂN TRỌNG', sub: 'Nhớ để biết trân trọng hôm nay', at: 24.7 },
    blocks: [
      {
        size: 84,
        ghost: true,
        gapBefore: 50,
        tokens: [
          { t: 'Ngày', at: W[28].at },
          { t: 'đó', at: W[29].at },
          { t: 'ta', at: W[30].at },
          { t: 'lầm', c: RED, at: W[31].at },
          { t: 'lỡ…', c: RED, at: W[32].at },
        ],
      },
      {
        size: 80,
        gapBefore: 40,
        tokens: seq('Nhớ để biết trân trọng hôm nay.', [29.0, 29.25, 29.45, 29.75, 30.0, 30.4, 30.65], {
          Nhớ: YELLOW,
          trân: RED,
          trọng: RED,
        }),
      },
    ],
  },
  {
    range: [36, 45],
    layout: 'card',
    top: 1050,
    button: { label: 'FOLLOW', at: 41.3 },
    blocks: [
      { size: 96, tokens: seq('Bạn đang nhớ ai?', [36.5, 36.75, 37.0, 37.35], { nhớ: RED, ai: RED }) },
      {
        size: 56,
        gapBefore: 34,
        tokens: seq('Bình luận tên bài hát bạn muốn nghe tiếp', [38.0, 38.3, 38.7, 38.9, 39.1, 39.4, 39.6, 39.9, 40.2], {
          Bình: YELLOW,
          luận: YELLOW,
        }),
      },
      {
        size: 56,
        gapBefore: 30,
        tokens: seq('Follow để không lỡ MV đầy đủ', [41.3, 41.7, 41.9, 42.1, 42.5, 42.8, 43.0], {
          Follow: YELLOW,
          MV: RED,
        }),
      },
    ],
  },
];
