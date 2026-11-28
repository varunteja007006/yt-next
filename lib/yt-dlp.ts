import { spawn } from "node:child_process";

export function spawnYtDlp(args: string[]) {
  const executable = process.env.YTDLP_BIN?.trim() || "yt-dlp";
  const browser = process.env.YTDLP_COOKIES_FROM_BROWSER?.trim();
  const cookieArgs = browser ? ["--cookies-from-browser", browser] : [];
  return spawn(executable, [...cookieArgs, ...args], {
    stdio: ["ignore", "pipe", "pipe"],
  });
}
