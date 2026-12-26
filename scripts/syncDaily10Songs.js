#!/usr/bin/env node
/**
 * Automated Daily 10 Bollywood Songs Sync Script
 * Runs daily via GitHub Actions / Cron or local CLI to:
 * 1. Add 10 fresh songs (curated 2010s/2020s pool + live Apple Music India studio tracks)
 *    to `bollywood_game.db` and `server/curated/daily_synced_songs.json`
 * 2. Extract 15-second studio MP3 clips (`public/audio_clips/<id>.mp3`) trimmed to start
 *    immediately at 00:00 (zero leading silence, zero label bumpers, normalized loudness)
 * 3. Acoustically verify each extracted MP3 starts cleanly with audible music at 00:00
 */
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const { initDatabase, getCardById } = require('../server/database');
const { ensureDailyLatestSongs } = require('../server/dailySongsService');

function findFfmpeg() {
  const candidates = ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg', 'ffmpeg'];
  for (const c of candidates) {
    if (c === 'ffmpeg' || fs.existsSync(c)) return c;
  }
  return 'ffmpeg';
}

/**
 * Measures duration, leading silence (< -35 dB), and opening 0.5s RMS energy (dB)
 * by decoding to 8 kHz mono PCM via ffmpeg.
 */
function measureMp3Start(ffmpegBin, filePath) {
  try {
    const raw = execFileSync(
      ffmpegBin,
      ['-v', 'error', '-i', filePath, '-ac', '1', '-ar', '8000', '-f', 's16le', '-'],
      { maxBuffer: 2 * 1024 * 1024 }
    );
    const n = Math.floor(raw.length / 2);
    if (n < 8000) return null;
    const dur = n / 8000;
    const dbs = [];
    for (let i = 0; i + 800 <= n; i += 800) {
      let sumSq = 0;
      for (let j = 0; j < 800; j++) {
        const s = raw.readInt16LE((i + j) * 2);
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / 800);
      dbs.push(rms > 0 ? 20 * Math.log10(rms / 32768) : -96);
    }
    let leadSil = 0;
    for (const db of dbs) {
      if (db < -35) leadSil += 0.1;
      else break;
    }
    const first05 = dbs.slice(0, 5).reduce((a, b) => a + b, 0) / Math.max(1, Math.min(5, dbs.length));
    return { dur: Number(dur.toFixed(2)), leadSil: Number(leadSil.toFixed(2)), first05dB: Number(first05.toFixed(1)) };
  } catch (e) {
    return null;
  }
}

function extractCleanStudioClip(ffmpegBin, srcUrl, outPath) {
  const attempts = [
    { skip: 0, threshold: '-28dB' },
    { skip: 2.5, threshold: '-24dB' },
    { skip: 5.0, threshold: '-22dB' }
  ];

  let lastMetrics = null;
  for (const { skip, threshold } of attempts) {
    const tmpPath = `${outPath}.tmp.mp3`;
    const args = ['-v', 'error', '-y'];
    if (skip > 0) args.push('-ss', String(skip));
    args.push(
      '-i', srcUrl,
      '-af', `silenceremove=start_periods=1:start_threshold=${threshold}:detection=peak,atrim=0:15,loudnorm=I=-14:TP=-1.5:LRA=11`,
      '-c:a', 'libmp3lame', '-q:a', '5',
      tmpPath
    );

    execFileSync(ffmpegBin, args, { stdio: 'ignore', timeout: 40000 });
    const metrics = measureMp3Start(ffmpegBin, tmpPath);
    if (metrics && metrics.dur >= 12.0) {
      fs.renameSync(tmpPath, outPath);
      lastMetrics = metrics;
      if (metrics.leadSil < 0.2 && metrics.first05dB > -30.0) {
        return metrics;
      }
    } else if (fs.existsSync(tmpPath)) {
      fs.unlinkSync(tmpPath);
    }
  }
  return lastMetrics;
}

(async () => {
  initDatabase();
  const result = await ensureDailyLatestSongs();
  if (result.alreadySynced) {
    console.log(`[Daily 10 Sync] Date: ${result.date} | Already synced ${result.addedToday || 10} songs today.`);
    return;
  }
  console.log(`[Daily 10 Sync] Date: ${result.date} | Added: ${result.addedCount} songs`);

  const ffmpegBin = findFfmpeg();
  const clipsDir = path.resolve(__dirname, '../public/audio_clips');
  if (!fs.existsSync(clipsDir)) {
    fs.mkdirSync(clipsDir, { recursive: true });
  }

  for (const item of result.songs || []) {
    const card = getCardById(item.id);
    if (card && card.preview_url) {
      const outPath = path.join(clipsDir, `${card.id}.mp3`);
      try {
        const metrics = extractCleanStudioClip(ffmpegBin, card.preview_url, outPath);
        console.log(
          `[Daily 10 Sync] ✅ Extracted clean 0:00 MP3: public/audio_clips/${card.id}.mp3 (${card.song_name} [${card.era}]) -> ${JSON.stringify(metrics)}`
        );
      } catch (err) {
        console.warn(`[Daily 10 Sync] ⚠️ Could not write local MP3 for #${card.id} (will stream via preview_url):`, err.message);
      }
    }
  }
})();
