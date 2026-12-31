import fs from 'node:fs';
import { Config } from '@remotion/cli/config';

Config.setVideoImageFormat('jpeg');
Config.setOverwriteOutput(true);
// Media (nhạc, giọng đọc, ảnh) nằm trong input/
Config.setPublicDir('input');

// Dùng Chrome hệ thống để tránh lỗi "Target closed" của headless shell trên macOS
const chromePaths = [
  process.env.REMOTION_CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean) as string[];
const chrome = chromePaths.find((p) => fs.existsSync(p));
if (chrome) {
  Config.setBrowserExecutable(chrome);
}
