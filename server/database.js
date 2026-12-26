const fs = require('fs');
const path = require('path');
const { CURATED_210_SONGS, FAMOUS_50_SONGS } = require('./curated');
const { SEED_TRIVIA_CARDS } = require('./seedData');
const { translateHinglishVerseLiterally } = require('./literalTranslator');

const BASE_DIR = path.resolve(__dirname, '..');
const DAILY_SYNCED_JSON_PATH = path.join(__dirname, 'curated', 'daily_synced_songs.json');
let db = null;
let useMemoryFallback = false;

let initialDailySongs = [];
try {
  if (fs.existsSync(DAILY_SYNCED_JSON_PATH)) {
    const parsedDaily = JSON.parse(fs.readFileSync(DAILY_SYNCED_JSON_PATH, 'utf8'));
    if (Array.isArray(parsedDaily)) {
      initialDailySongs = parsedDaily;
    }
  }
} catch (e) {
  console.warn('[DB] Could not load daily_synced_songs.json:', e.message);
}

// Prepare memory card catalog as pristine fallback (includes curated 210 + persisted daily synced songs + famous 50 pack)
const inMemoryCards = [
  ...CURATED_210_SONGS.map((c, idx) => ({
    ...c,
    id: c.id || (idx + 1),
    times_played: 0,
    times_correct: 0,
    distractors: Array.isArray(c.distractors) ? c.distractors : []
  })),
  ...initialDailySongs.map((c, idx) => ({
    ...c,
    id: c.id || (211 + idx),
    is_daily_latest: true,
    times_played: 0,
    times_correct: 0,
    distractors: Array.isArray(c.distractors)
      ? c.distractors
      : typeof c.distractors === 'string'
      ? JSON.parse(c.distractors || '[]')
      : []
  })),
  ...FAMOUS_50_SONGS.map((c, idx) => ({
    ...c,
    id: c.id || (349 + idx),
    is_daily_latest: false,
    times_played: 0,
    times_correct: 0,
    distractors: Array.isArray(c.distractors) ? c.distractors : []
  }))
];

// Initialize SQLite connection safely
try {
  let DB_PATH = path.join(__dirname, 'bollywood_game.db');

  // When deployed to Vercel or AWS Lambda, the local application directory is read-only.
  // We copy the database file to /tmp (which is writable in serverless environments).
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const tmpDir = '/tmp';
    const tmpDbPath = path.join(tmpDir, 'bollywood_game.db');
    try {
      if (fs.existsSync(DB_PATH) && !fs.existsSync(tmpDbPath)) {
        fs.copyFileSync(DB_PATH, tmpDbPath);
      }
      if (fs.existsSync(tmpDbPath)) {
        DB_PATH = tmpDbPath;
      }
    } catch (e) {
      console.warn('[DB] Could not setup /tmp database on serverless:', e.message);
    }
  }

  const { DatabaseSync } = require('node:sqlite');
  db = new DatabaseSync(DB_PATH);
  console.log('[DB] Connected to SQLite database at:', DB_PATH);
} catch (err) {
  console.warn('[DB] SQLite is not available or read-only; switching to In-Memory Curated Catalog:', err.message);
  db = null;
  useMemoryFallback = true;
}

function cleanSongTitle(title) {
  if (!title) return '';
  let cleaned = title.replace(/\s*\(From\s+["'].*?["']\)/i, '');
  cleaned = cleaned.replace(/\s*\(Original\s+Motion\s+Picture.*?\)/i, '');
  cleaned = cleaned.replace(/\s*\(From\s+.*?\)/i, '');
  cleaned = cleaned.replace(/\s*\(.*?\)/g, '');
  cleaned = cleaned.replace(/\s*\[.*?\]/g, '');
  cleaned = cleaned.replace(/\s*-\s*From\s+.*$/i, '');
  cleaned = cleaned.replace(/\s*-\s*Single$/i, '');
  cleaned = cleaned.replace(/\s*-\s*Remix$/i, '');
  return cleaned.trim();
}

function cleanMovieTitle(title) {
  if (!title) return '';
  let cleaned = title.replace(/\s*\(Original\s+Motion\s+Picture.*?\)/i, '');
  cleaned = cleaned.replace(/\s*\(From\s+.*?\)/i, '');
  cleaned = cleaned.replace(/\s*\(.*?\)/g, '');
  cleaned = cleaned.replace(/\s*-\s*Single$/i, '');
  cleaned = cleaned.replace(/\s*-\s*EP$/i, '');
  return cleaned.trim();
}

function determineEra(releaseDate) {
  if (!releaseDate) return '2000s';
  const yearMatch = releaseDate.match(/(\d{4})/);
  if (!yearMatch) return '2000s';
  const year = parseInt(yearMatch[1], 10);
  if (year >= 2020) return '2020s';
  if (year >= 2010) return '2010s';
  if (year >= 2000) return '2000s';
  if (year >= 1990) return '90s';
  return 'Classics';
}

function parseCSV(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const text = fs.readFileSync(filePath, 'utf8');
  const lines = text.split('\n').filter(l => l.trim().length > 0);
  const rows = [];
  
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    const regex = /(?:,|\n|^)(\"(?:(?:\"\")*[^\"]*)*\"|[^\",\n]*|(?:\n|$))/g;
    const matches = [];
    let match;
    while ((match = regex.exec(line)) !== null) {
      let val = match[1];
      if (val === undefined) break;
      if (val.startsWith('"') && val.endsWith('"')) {
        val = val.slice(1, -1).replace(/""/g, '"');
      }
      matches.push(val);
      if (regex.lastIndex >= line.length) break;
    }
    if (matches.length >= 5) {
      rows.push({
        uri: matches[0],
        song: matches[1],
        movie: matches[2],
        artist: matches[3],
        release_date: matches[4],
        popularity: parseInt(matches[6]) || 0
      });
    }
  }
  return rows;
}

function initDatabase() {
  if (!db || useMemoryFallback) {
    console.log('[DB] In-Memory Curated Catalog active (210 songs ready).');
    return;
  }

  try {
    // 1. Create tables
    db.exec(`
      CREATE TABLE IF NOT EXISTS songs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        song_name TEXT NOT NULL,
        clean_song TEXT NOT NULL,
        movie_name TEXT,
        clean_movie TEXT,
        artists TEXT,
        release_date TEXT,
        release_year INTEGER,
        era TEXT,
        popularity INTEGER DEFAULT 0,
        spotify_uri TEXT,
        has_trivia INTEGER DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS trivia_cards (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        song_id INTEGER,
        song_name TEXT NOT NULL,
        movie_name TEXT NOT NULL,
        artist TEXT NOT NULL,
        era TEXT,
        release_year INTEGER,
        english_riddle_1 TEXT NOT NULL,
        english_riddle_2 TEXT,
        hinglish_lyrics_1 TEXT NOT NULL,
        hinglish_lyrics_2 TEXT,
        actor_visual_clue TEXT,
        music_director_clue TEXT,
        distractors TEXT,
        youtube_video_id TEXT,
        youtube_search_query TEXT,
        fun_fact TEXT,
        preview_url TEXT DEFAULT '',
        is_daily_latest INTEGER DEFAULT 0,
        added_date TEXT DEFAULT '',
        times_played INTEGER DEFAULT 0,
        times_correct INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS game_rooms (
        room_code TEXT PRIMARY KEY,
        host_id TEXT NOT NULL,
        room_name TEXT,
        game_mode TEXT DEFAULT 'standard',
        era_filter TEXT DEFAULT 'all',
        status TEXT DEFAULT 'lobby',
        current_card_id INTEGER,
        current_clue_level INTEGER DEFAULT 1,
        buzzer_player_id TEXT,
        buzzer_player_name TEXT,
        buzzer_team TEXT,
        buzzer_locked_at INTEGER,
        timer_seconds INTEGER DEFAULT 30,
        players_json TEXT DEFAULT '[]',
        teams_json TEXT DEFAULT '{"team_red":{"name":"Team Sholay","score":0,"members":[]},"team_blue":{"name":"Team DDLJ","score":0,"members":[]}}',
        scores_json TEXT DEFAULT '{}',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Ensure new columns exist on existing trivia_cards table
    const alterColumns = [
      "ALTER TABLE trivia_cards ADD COLUMN preview_url TEXT DEFAULT ''",
      "ALTER TABLE trivia_cards ADD COLUMN is_daily_latest INTEGER DEFAULT 0",
      "ALTER TABLE trivia_cards ADD COLUMN added_date TEXT DEFAULT ''"
    ];
    for (const stmt of alterColumns) {
      try {
        db.exec(stmt);
      } catch (e) {
        // Column already exists
      }
    }

    // 2. Check if songs table has been populated from CSVs
    const songCount = db.prepare('SELECT COUNT(*) as count FROM songs').get().count;
    if (songCount === 0) {
      console.log('[DB] Importing songs from CSV datasets...');
      const files = ['Best_of_Bollywood_-_2000s.csv', 'New_Hindi_2020-2024.csv', 'H.csv'];
      const insertSong = db.prepare(`
        INSERT INTO songs (song_name, clean_song, movie_name, clean_movie, artists, release_date, release_year, era, popularity, spotify_uri)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const seen = new Set();
      let totalImported = 0;

      for (const fileName of files) {
        let fullPath = path.join(BASE_DIR, fileName);
        if (!fs.existsSync(fullPath)) {
          const altPath = path.join(BASE_DIR, 'streamlit_app', fileName);
          if (fs.existsSync(altPath)) fullPath = altPath;
        }
        const rows = parseCSV(fullPath);
        for (const row of rows) {
          if (!row.song || !row.song.trim()) continue;
          const cleanSong = cleanSongTitle(row.song);
          const cleanMovie = cleanMovieTitle(row.movie || row.song);
          const artists = (row.artist || '').replace(/;/g, ', ');
          const key = `${cleanSong.toLowerCase()}:::${cleanMovie.toLowerCase()}`;
          if (seen.has(key)) continue;
          seen.add(key);

          const yearMatch = (row.release_date || '').match(/(\d{4})/);
          const releaseYear = yearMatch ? parseInt(yearMatch[1], 10) : 2005;
          const era = determineEra(row.release_date);

          insertSong.run(
            row.song,
            cleanSong,
            row.movie || cleanSong,
            cleanMovie,
            artists,
            row.release_date || '',
            releaseYear,
            era,
            row.popularity,
            row.uri || ''
          );
          totalImported++;
        }
      }
      console.log(`[DB] Successfully loaded ${totalImported} unique songs into database.`);
    }

    // 3. Seed or sync curated 210 trivia cards with exact IDs 1..210 and verified YouTube IDs
    const rowInfo = db.prepare('SELECT COUNT(*) as count, MIN(id) as minId FROM trivia_cards').get();
    const firstCard = db.prepare('SELECT youtube_video_id FROM trivia_cards WHERE id = 1').get();
    const needsSync =
      rowInfo.count === 0 ||
      rowInfo.minId !== 1 ||
      !firstCard ||
      firstCard.youtube_video_id !== CURATED_210_SONGS[0].youtube_video_id;

    if (needsSync) {
      console.log(`[DB] Synchronizing ${CURATED_210_SONGS.length} curated Bollywood trivia cards (IDs 1..210 + verified YouTube IDs)...`);
      db.exec('DELETE FROM trivia_cards;');
      try {
        db.exec("DELETE FROM sqlite_sequence WHERE name='trivia_cards';");
      } catch (e) {}

      const insertCard = db.prepare(`
        INSERT INTO trivia_cards (
          id, song_name, movie_name, artist, era, release_year,
          english_riddle_1, english_riddle_2, hinglish_lyrics_1, hinglish_lyrics_2,
          actor_visual_clue, music_director_clue, distractors,
          youtube_video_id, youtube_search_query, fun_fact
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (let i = 0; i < CURATED_210_SONGS.length; i++) {
        const card = CURATED_210_SONGS[i];
        insertCard.run(
          card.id || i + 1,
          card.song_name,
          card.movie_name,
          card.artist,
          card.era,
          card.release_year,
          card.english_riddle_1,
          card.english_riddle_2 || '',
          card.hinglish_lyrics_1,
          card.hinglish_lyrics_2 || '',
          card.actor_visual_clue || '',
          card.music_director_clue || '',
          JSON.stringify(card.distractors || []),
          card.youtube_video_id || '',
          card.youtube_search_query || `${card.song_name} ${card.movie_name} official video`,
          card.fun_fact || ''
        );
      }
      console.log('[DB] Curated cards synchronized (IDs 1..210).');
    }

    // 4. Synchronize persisted daily latest songs from daily_synced_songs.json into SQLite by exact id
    if (initialDailySongs.length > 0) {
      const checkById = db.prepare('SELECT id, song_name, english_riddle_1, hinglish_lyrics_1, added_date FROM trivia_cards WHERE id = ?');
      const upsertDailyStmt = db.prepare(`
        INSERT OR REPLACE INTO trivia_cards (
          id, song_name, movie_name, artist, era, release_year,
          english_riddle_1, english_riddle_2, hinglish_lyrics_1, hinglish_lyrics_2,
          actor_visual_clue, music_director_clue, distractors,
          youtube_video_id, youtube_search_query, fun_fact,
          preview_url, is_daily_latest, added_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      let syncedDailyToSqlite = 0;
      for (let i = 0; i < initialDailySongs.length; i++) {
        const card = initialDailySongs[i];
        const normName = (card.song_name || '').trim();
        const targetId = card.id || (211 + i);
        if (!normName) continue;
        const existing = checkById.get(targetId);
        const computedRiddle2 = card.hinglish_lyrics_2
          ? translateHinglishVerseLiterally(card.hinglish_lyrics_2)
          : card.english_riddle_2 || '';
        const needsUpsert =
          !existing ||
          existing.song_name !== card.song_name ||
          existing.english_riddle_1 !== (card.english_riddle_1 || '') ||
          existing.hinglish_lyrics_1 !== (card.hinglish_lyrics_1 || '');
        if (needsUpsert) {
          upsertDailyStmt.run(
            targetId,
            card.song_name,
            card.movie_name || '',
            card.artist || '',
            card.era || '2020s',
            card.release_year || 2024,
            card.english_riddle_1 || '',
            computedRiddle2,
            card.hinglish_lyrics_1 || '',
            card.hinglish_lyrics_2 || '',
            card.actor_visual_clue || '',
            card.music_director_clue || '',
            JSON.stringify(Array.isArray(card.distractors) ? card.distractors : []),
            card.youtube_video_id || '',
            card.youtube_search_query || `${card.song_name} ${card.movie_name} official song`,
            card.fun_fact || '',
            card.preview_url || '',
            1,
            card.added_date || new Date().toISOString().slice(0, 10)
          );
          syncedDailyToSqlite++;
        }
      }
      if (syncedDailyToSqlite > 0) {
        console.log(`[DB] Synchronized ${syncedDailyToSqlite} persisted daily songs into SQLite.`);
      }
    }

    // 5. Synchronize Famous 50 Bollywood Expansion Pack (IDs 349..398) into SQLite
    if (Array.isArray(FAMOUS_50_SONGS) && FAMOUS_50_SONGS.length > 0) {
      const checkById = db.prepare('SELECT id, song_name, english_riddle_1, english_riddle_2 FROM trivia_cards WHERE id = ?');
      const upsertFamousStmt = db.prepare(`
        INSERT OR REPLACE INTO trivia_cards (
          id, song_name, movie_name, artist, era, release_year,
          english_riddle_1, english_riddle_2, hinglish_lyrics_1, hinglish_lyrics_2,
          actor_visual_clue, music_director_clue, distractors,
          youtube_video_id, youtube_search_query, fun_fact,
          preview_url, is_daily_latest, added_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      let syncedFamous = 0;
      for (let i = 0; i < FAMOUS_50_SONGS.length; i++) {
        const card = FAMOUS_50_SONGS[i];
        const targetId = card.id || (349 + i);
        const computedRiddle2 = card.hinglish_lyrics_2
          ? translateHinglishVerseLiterally(card.hinglish_lyrics_2)
          : card.english_riddle_2 || '';
        const existing = checkById.get(targetId);
        if (
          !existing ||
          existing.song_name !== card.song_name ||
          existing.english_riddle_1 !== (card.english_riddle_1 || '') ||
          existing.english_riddle_2 !== computedRiddle2
        ) {
          upsertFamousStmt.run(
            targetId,
            card.song_name,
            card.movie_name || '',
            card.artist || '',
            card.era || '2000s',
            card.release_year || 2005,
            card.english_riddle_1 || '',
            computedRiddle2,
            card.hinglish_lyrics_1 || '',
            card.hinglish_lyrics_2 || '',
            card.actor_visual_clue || '',
            card.music_director_clue || '',
            JSON.stringify(Array.isArray(card.distractors) ? card.distractors : []),
            card.youtube_video_id || '',
            card.youtube_search_query || `${card.song_name} ${card.movie_name} official`,
            card.fun_fact || '',
            card.preview_url || '',
            0,
            ''
          );
          syncedFamous++;
        }
      }
      if (syncedFamous > 0) {
        console.log(`[DB] Synchronized ${syncedFamous} Famous 50 curated songs (IDs 349..398) into SQLite.`);
      }
    }

    // Ensure all cards in trivia_cards have direct word-for-word literal translations in english_riddle_2
    const checkCard1 = db.prepare('SELECT english_riddle_2 FROM trivia_cards WHERE id = 1').get();
    if (checkCard1 && checkCard1.english_riddle_2 !== CURATED_210_SONGS[0].english_riddle_2) {
      const allCards = db.prepare('SELECT id, hinglish_lyrics_2 FROM trivia_cards').all();
      const updateStmt = db.prepare('UPDATE trivia_cards SET english_riddle_2 = ? WHERE id = ?');
      for (const row of allCards) {
        if (row.hinglish_lyrics_2) {
          updateStmt.run(translateHinglishVerseLiterally(row.hinglish_lyrics_2), row.id);
        }
      }
      console.log(`[DB] Updated ${allCards.length} cards with direct word-for-word English verse translations.`);
    }
  } catch (err) {
    console.warn('[DB] Failed to run schema migration on SQLite; falling back to In-Memory Catalog:', err.message);
    useMemoryFallback = true;
  }
}

// Trivia Card retrieval & queries
function getTriviaCard(filter = {}) {
  const { era, excludeId, excludeIds = [] } = filter;
  const cleanExcludeIds = Array.isArray(excludeIds)
    ? excludeIds.map((n) => parseInt(n, 10)).filter((n) => !isNaN(n))
    : [];
  if (excludeId && !isNaN(parseInt(excludeId, 10)) && !cleanExcludeIds.includes(parseInt(excludeId, 10))) {
    cleanExcludeIds.push(parseInt(excludeId, 10));
  }

  if (db && !useMemoryFallback) {
    try {
      let baseSql = 'SELECT * FROM trivia_cards WHERE 1=1';
      const baseParams = [];

      if (era === 'latest') {
        baseSql += ' AND (is_daily_latest = 1 OR release_year >= 2024)';
      } else if (era && era !== 'all') {
        baseSql += ' AND era = ?';
        baseParams.push(era);
      }

      let sql = baseSql;
      const params = [...baseParams];
      if (cleanExcludeIds.length > 0) {
        const placeholders = cleanExcludeIds.map(() => '?').join(',');
        sql += ` AND id NOT IN (${placeholders})`;
        params.push(...cleanExcludeIds);
      }

      // Prioritize unplayed & latest (2020s / daily latest) cards first
      const recencyOrder =
        'is_daily_latest DESC, CASE WHEN release_year >= 2023 THEN 0 WHEN release_year >= 2020 THEN 1 ELSE 2 END ASC, RANDOM()';
      const unplayedSql = `${sql} AND times_played = 0 ORDER BY ${recencyOrder} LIMIT 1`;
      let card = db.prepare(unplayedSql).get(...params);

      if (!card) {
        const randomSql = `${sql} ORDER BY times_played ASC, ${recencyOrder} LIMIT 1`;
        card = db.prepare(randomSql).get(...params);
      }

      // If all cards in this era were in excludeIds, allow any card except the immediate excludeId
      if (!card) {
        let fallbackSql = baseSql;
        const fallbackParams = [...baseParams];
        if (excludeId) {
          fallbackSql += ' AND id != ?';
          fallbackParams.push(excludeId);
        }
        card = db.prepare(`${fallbackSql} ORDER BY RANDOM() LIMIT 1`).get(...fallbackParams);
      }

      if (card && card.distractors) {
        try {
          card.distractors = JSON.parse(card.distractors);
        } catch {
          card.distractors = [];
        }
      }

      if (card) return card;
    } catch (err) {
      console.warn('[DB] getTriviaCard SQLite query failed, falling back to memory:', err.message);
    }
  }

  // In-Memory Fallback (Guaranteed to return a card on Vercel)
  let pool = inMemoryCards;
  if (era === 'latest') {
    pool = pool.filter(c => c.is_daily_latest || (c.release_year && c.release_year >= 2024));
    if (pool.length === 0) pool = inMemoryCards.filter(c => c.era === '2020s');
    if (pool.length === 0) pool = inMemoryCards;
  } else if (era && era !== 'all') {
    pool = pool.filter(c => c.era === era);
    if (pool.length === 0) pool = inMemoryCards;
  }
  if (cleanExcludeIds.length > 0) {
    const excludeSet = new Set(cleanExcludeIds);
    const withoutExcluded = pool.filter(c => !excludeSet.has(c.id));
    if (withoutExcluded.length > 0) {
      pool = withoutExcluded;
    } else if (excludeId) {
      const withoutLast = pool.filter(c => c.id !== parseInt(excludeId, 10));
      if (withoutLast.length > 0) pool = withoutLast;
    }
  }

  // Prioritize unplayed & strongly weight latest songs when era is 'all'
  const unplayed = pool.filter(c => c.times_played === 0);
  let candidates = unplayed.length > 0 ? unplayed : pool;
  if (!era || era === 'all') {
    const latestCandidates = candidates.filter(
      c => c.is_daily_latest || (c.release_year && c.release_year >= 2020) || c.era === '2020s'
    );
    if (latestCandidates.length > 0 && Math.random() < 0.7) {
      candidates = latestCandidates;
    }
  }
  const picked = candidates[Math.floor(Math.random() * candidates.length)];

  return JSON.parse(JSON.stringify(picked));
}

function getCardById(id) {
  const numId = parseInt(id, 10);

  if (db && !useMemoryFallback) {
    try {
      const card = db.prepare('SELECT * FROM trivia_cards WHERE id = ?').get(numId);
      if (card) {
        if (card.distractors) {
          try {
            card.distractors = JSON.parse(card.distractors);
          } catch {
            card.distractors = [];
          }
        }
        return card;
      }
    } catch (err) {
      console.warn('[DB] getCardById SQLite failed:', err.message);
    }
  }

  const memoryMatch = inMemoryCards.find(c => c.id === numId);
  if (memoryMatch) return JSON.parse(JSON.stringify(memoryMatch));
  return inMemoryCards[0] || null;
}

function recordCardPlay(id, isCorrect = false) {
  const numId = parseInt(id, 10);

  if (db && !useMemoryFallback) {
    try {
      const stmt = db.prepare(`
        UPDATE trivia_cards
        SET times_played = times_played + 1,
            times_correct = times_correct + ?
        WHERE id = ?
      `);
      stmt.run(isCorrect ? 1 : 0, numId);
      return;
    } catch (err) {
      console.warn('[DB] recordCardPlay SQLite failed:', err.message);
    }
  }

  const card = inMemoryCards.find(c => c.id === numId);
  if (card) {
    card.times_played = (card.times_played || 0) + 1;
    if (isCorrect) card.times_correct = (card.times_correct || 0) + 1;
  }
}

function insertTriviaCard(card) {
  const normName = (card.song_name || '').toLowerCase().trim();
  if (!normName) return null;

  let assignedId = null;

  if (db && !useMemoryFallback) {
    try {
      const existingRow = db.prepare('SELECT id FROM trivia_cards WHERE LOWER(TRIM(song_name)) = ?').get(normName);
      if (existingRow) {
        return Number(existingRow.id);
      }

      const stmt = db.prepare(`
        INSERT INTO trivia_cards (
          song_name, movie_name, artist, era, release_year,
          english_riddle_1, english_riddle_2, hinglish_lyrics_1, hinglish_lyrics_2,
          actor_visual_clue, music_director_clue, distractors,
          youtube_video_id, youtube_search_query, fun_fact,
          preview_url, is_daily_latest, added_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const result = stmt.run(
        card.song_name,
        card.movie_name,
        card.artist,
        card.era || '2020s',
        card.release_year || 2024,
        card.english_riddle_1,
        card.english_riddle_2 || '',
        card.hinglish_lyrics_1,
        card.hinglish_lyrics_2 || '',
        card.actor_visual_clue || '',
        card.music_director_clue || '',
        JSON.stringify(card.distractors || []),
        card.youtube_video_id || '',
        card.youtube_search_query || `${card.song_name} ${card.movie_name} official song`,
        card.fun_fact || '',
        card.preview_url || '',
        card.is_daily_latest ? 1 : 0,
        card.added_date || new Date().toISOString().slice(0, 10)
      );

      assignedId = Number(result.lastInsertRowid);
    } catch (err) {
      console.warn('[DB] insertTriviaCard SQLite failed, adding to memory catalog:', err.message);
    }
  }

  const existingMem = inMemoryCards.find(c => (c.song_name || '').toLowerCase().trim() === normName);
  if (existingMem && !assignedId) {
    return existingMem.id;
  }

  const newId = assignedId || (inMemoryCards.length + 1);
  const newCard = {
    ...card,
    id: newId,
    preview_url: card.preview_url || '',
    is_daily_latest: Boolean(card.is_daily_latest),
    added_date: card.added_date || new Date().toISOString().slice(0, 10),
    times_played: 0,
    times_correct: 0,
    distractors: Array.isArray(card.distractors) ? card.distractors : []
  };
  if (!inMemoryCards.some(c => c.id === newId)) {
    inMemoryCards.push(newCard);
  }
  return newId;
}

function getAllSongNames() {
  if (db && !useMemoryFallback) {
    try {
      const rows = db.prepare('SELECT song_name FROM trivia_cards').all();
      return rows.map(r => r.song_name);
    } catch (err) {
      console.warn('[DB] getAllSongNames SQLite failed:', err.message);
    }
  }
  return inMemoryCards.map(c => c.song_name);
}

function getTodayAddedCount(todayStr) {
  if (db && !useMemoryFallback) {
    try {
      const row = db.prepare('SELECT COUNT(*) as c FROM trivia_cards WHERE added_date = ?').get(todayStr);
      return row ? row.c : 0;
    } catch (err) {
      console.warn('[DB] getTodayAddedCount SQLite failed:', err.message);
    }
  }
  return inMemoryCards.filter(c => c.added_date === todayStr).length;
}

function getDailyLatestSongs() {
  if (db && !useMemoryFallback) {
    try {
      const rows = db.prepare('SELECT * FROM trivia_cards WHERE is_daily_latest = 1 ORDER BY id ASC').all();
      return rows.map((r) => ({
        ...r,
        is_daily_latest: true,
        distractors: typeof r.distractors === 'string' ? JSON.parse(r.distractors || '[]') : r.distractors || []
      }));
    } catch (err) {
      console.warn('[DB] getDailyLatestSongs SQLite failed:', err.message);
    }
  }
  return inMemoryCards.filter((c) => c.is_daily_latest);
}

function getCandidateSongForGeneration(era) {
  if (db && !useMemoryFallback) {
    try {
      let sql = `
        SELECT * FROM songs
        WHERE clean_song NOT IN (SELECT song_name FROM trivia_cards)
      `;
      const params = [];
      if (era && era !== 'all') {
        sql += ' AND era = ?';
        params.push(era);
      }
      sql += ' ORDER BY release_year DESC, popularity DESC, RANDOM() LIMIT 1';
      return db.prepare(sql).get(...params);
    } catch (err) {
      console.warn('[DB] getCandidateSongForGeneration SQLite failed:', err.message);
    }
  }

  const randomSong = inMemoryCards[Math.floor(Math.random() * inMemoryCards.length)];
  return {
    song_name: randomSong.song_name,
    movie_name: randomSong.movie_name,
    artists: randomSong.artist,
    era: randomSong.era
  };
}

function getDatabaseStats() {
  if (db && !useMemoryFallback) {
    try {
      const totalSongs = db.prepare('SELECT COUNT(*) as c FROM songs').get().c;
      const totalCards = db.prepare('SELECT COUNT(*) as c FROM trivia_cards').get().c;
      const unplayedCards = db.prepare('SELECT COUNT(*) as c FROM trivia_cards WHERE times_played = 0').get().c;
      const dailyLatestCount = db.prepare('SELECT COUNT(*) as c FROM trivia_cards WHERE is_daily_latest = 1').get().c;
      const eras = db.prepare('SELECT era, COUNT(*) as count FROM trivia_cards GROUP BY era').all();
      const recentDailySongs = db
        .prepare(
          'SELECT id, song_name, movie_name, artist, release_year, added_date FROM trivia_cards WHERE is_daily_latest = 1 ORDER BY id DESC LIMIT 20'
        )
        .all();
      return {
        totalSongs,
        totalCards,
        unplayedCards,
        dailyLatestCount,
        eras,
        recentDailySongs
      };
    } catch (err) {
      console.warn('[DB] getDatabaseStats SQLite failed, calculating from memory:', err.message);
    }
  }

  const eraMap = {};
  inMemoryCards.forEach(c => {
    eraMap[c.era] = (eraMap[c.era] || 0) + 1;
  });
  const eras = Object.entries(eraMap).map(([era, count]) => ({ era, count }));
  const recentDailySongs = inMemoryCards
    .filter(c => c.is_daily_latest)
    .slice(-20)
    .reverse()
    .map(c => ({
      id: c.id,
      song_name: c.song_name,
      movie_name: c.movie_name,
      artist: c.artist,
      release_year: c.release_year,
      added_date: c.added_date
    }));

  return {
    totalSongs: 1243,
    totalCards: inMemoryCards.length,
    unplayedCards: inMemoryCards.filter(c => c.times_played === 0).length,
    dailyLatestCount: inMemoryCards.filter(c => c.is_daily_latest).length,
    eras,
    recentDailySongs
  };
}

module.exports = {
  db,
  initDatabase,
  getTriviaCard,
  getCardById,
  recordCardPlay,
  insertTriviaCard,
  getAllSongNames,
  getTodayAddedCount,
  getDailyLatestSongs,
  getCandidateSongForGeneration,
  getDatabaseStats,
  cleanSongTitle,
  cleanMovieTitle
};
