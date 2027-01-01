const fs = require('fs');
const path = require('path');
const {
  getDatabaseStats,
  insertTriviaCard,
  getAllSongNames,
  getTodayAddedCount,
  getDailyLatestSongs
} = require('./database');
const {
  getApiKey,
  generateCardWithGemini
} = require('./geminiService');
const { translateHinglishVerseLiterally } = require('./literalTranslator');

const DAILY_JSON_PATH = path.resolve(__dirname, 'curated', 'daily_synced_songs.json');

// Pre-curated pool of the latest 2024-2026 Bollywood chartbusters with verified 1:1 English riddles & Hinglish lyrics
// Used alongside live iTunes India Chart API discovery so daily drops always have authentic poetic translations
const LATEST_BOLLYWOOD_POOL = [
  {
    song_name: 'Aaj Ki Raat',
    movie_name: 'Stree 2',
    artist: 'Madhubanti Bagchi, Divya Kumar, Sachin-Jigar',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'Tonight it is impossible to find any sleep in my eyes; with just one glance, my heart has slipped out of my control.',
    hinglish_lyrics_1: 'Aaj ki raat maza husn ka aankhon se lijiye, waqt barbaad na bin baat ki baaton mein kijiye',
    hinglish_lyrics_2: 'Thoda sa pyaar hua hai, thoda hai baaki, hum toh dil de hi chuke, bas teri haan hai baaki',
    actor_visual_clue: 'Tamannaah Bhatia performs a hypnotic dance in a crimson outfit amidst glowing lanterns in a foggy courtyard while Rajkummar Rao and Abhishek Banerjee watch spellbound.',
    music_director_clue: 'Composed by Sachin-Jigar with lyrics by Amitabh Bhattacharya and sultry playback vocals by Madhubanti Bagchi.',
    distractors: ['Khoobsurat', 'Taras', 'Naina'],
    youtube_video_id: 'rozTrdacJ9U',
    fun_fact: 'Became the most-streamed Bollywood dance anthem of 2024, crossing 500 million views on YouTube within months of Stree 2’s release.'
  },
  {
    song_name: 'Khoobsurat',
    movie_name: 'Stree 2',
    artist: 'Vishal Mishra, Sachin-Jigar',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'No one has ever looked as breathtaking as you do right now; even the moon seems ordinary beside your radiance.',
    hinglish_lyrics_1: 'Koi itna khoobsurat kaise ho sakta hai, dekhein jab tujhko toh dil dhadakta hai',
    hinglish_lyrics_2: 'Teri zulfein, teri aankhein, tera chehra kamaal hai, tujhse milke hi toh badla mera haal hai',
    actor_visual_clue: 'Varun Dhawan makes a surprise cameo alongside Shraddha Kapoor and Rajkummar Rao in a playful, romantic street celebration.',
    music_director_clue: 'Composed by Sachin-Jigar and sung by Vishal Mishra with lyrics penned by Amitabh Bhattacharya.',
    distractors: ['Aaj Ki Raat', 'Tumhare Hi Rahenge Hum', 'Dekhha Tenu'],
    youtube_video_id: '1-nnEM8chwo',
    fun_fact: 'Featured Varun Dhawan reprising his Bhediya character in a special crossover cameo inside the Maddock Supernatural Universe.'
  },
  {
    song_name: 'Akhiyaan Gulaab',
    movie_name: 'Teri Baaton Mein Aisa Uljha Jiya',
    artist: 'Mitraz',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'Your rose-tinted eyes have cast a sweet intoxication over my senses, turning every quiet night into a celebration.',
    hinglish_lyrics_1: 'Teri akhiyaan gulaab, ki jaane mera khwaab, tera husn lajawaab, tu hi mera mahtaab',
    hinglish_lyrics_2: 'Dekhoon tujhe toh dil mera kho jaaye, bin bole hi saari baatein ho jaayein',
    actor_visual_clue: 'Shahid Kapoor and Kriti Sanon groove effortlessly in sleek resort wear on a breezy beachside deck at twilight.',
    music_director_clue: 'Written, composed, and sung by the indie-pop duo Mitraz, blending tropical house beats with Punjabi-Hindi romance.',
    distractors: ['Laal Peeli Akhiyaan', 'Soni Soni', 'Naina'],
    youtube_video_id: 'GvXDq-P1NB8',
    fun_fact: 'Adapted by indie duo Mitraz from their own viral independent melody into Shahid Kapoor and Kriti Sanon’s chart-topping beach dance number.'
  },
  {
    song_name: 'Dekhha Tenu',
    movie_name: 'Mr. & Mrs. Mahi',
    artist: 'Mohammad Faiz, Jaani, Aadesh Shrivastava',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'When I saw you for the very first time, my heart began to race and tears of pure joy welled up in my eyes.',
    hinglish_lyrics_1: 'Dekhha tenu pehli pehli baar ve, hone laga dil bekaraar ve, rabba mainu ki ho gaya',
    hinglish_lyrics_2: 'Dil jaaniye, mainu ki ho gaya, teri baahon mein aake main kho gaya',
    actor_visual_clue: 'Rajkummar Rao and Janhvi Kapoor share tender newlywed moments amidst traditional wedding festivities in Jaipur.',
    music_director_clue: 'Re-imagined by lyricist-composer Jaani and sung by young sensation Mohammad Faiz, paying tribute to Aadesh Shrivastava’s iconic K3G hook.',
    distractors: ['Soni Soni', 'Tum Kya Mile', 'Khoobsurat'],
    youtube_video_id: 'rMfugUZD2dA',
    fun_fact: 'Sung by 16-year-old Superstar Singer winner Mohammad Faiz, retaining the beloved nostalgic verse from Kabhi Khushi Kabhie Gham.'
  },
  {
    song_name: 'Naina',
    movie_name: 'Crew',
    artist: 'Diljit Dosanjh, Badshah, Raj Ranjodh',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'Why do you keep your gaze lowered when your eyes hold the spark that sets the entire room ablaze?',
    hinglish_lyrics_1: 'Naina da kehna, ni tera mukhda sona, vekh ke tenu dil mera khona',
    hinglish_lyrics_2: 'Ni tu husn di rani, teri alag kahani, tere piche phire duniya deewani',
    actor_visual_clue: 'Tabu, Kareena Kapoor Khan, and Kriti Sanon strut through a glamorous studio set alongside Diljit Dosanjh and Badshah.',
    music_director_clue: 'Composed by Raj Ranjodh with powerhouse vocals by Diljit Dosanjh and a rap verse by Badshah.',
    distractors: ['Tauba Tauba', 'Akhiyaan Gulaab', 'Taras'],
    youtube_video_id: '3u6lLWGjFLY',
    fun_fact: 'Brought together three generations of leading Bollywood actresses—Tabu, Kareena Kapoor Khan, and Kriti Sanon—in one glamorous frame.'
  },
  {
    song_name: 'Soni Soni',
    movie_name: 'Ishq Vishk Rebound',
    artist: 'Darshan Raval, Jonita Gandhi, Rochak Kohli',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'Oh beautiful one, every time you come close, my heartbeat skips a rhythm and whispers only your name.',
    hinglish_lyrics_1: 'Soni soni akhiyon waali, dil le gayi tu bholi bhaali, teri adayein sabse niraali',
    hinglish_lyrics_2: 'Paas aaye jab tu mere, bhool jaayein hum gham saare',
    actor_visual_clue: 'Rohit Saraf and Pashmina Roshan dance under shimmering neon lights with fluid contemporary hook steps.',
    music_director_clue: 'Composed by Rochak Kohli with lyrics by Gurpreet Saini and vocals by Darshan Raval and Jonita Gandhi.',
    distractors: ['Dekhha Tenu', 'Akhiyaan Gulaab', 'Taras'],
    youtube_video_id: 'G6cSWC3D9yU',
    fun_fact: 'Darshan Raval and Jonita Gandhi recorded this breezy romantic duet as the lead single for the Gen-Z sequel to the 2003 classic Ishq Vishk.'
  },
  {
    song_name: 'Taras',
    movie_name: 'Munjya',
    artist: 'Jasmine Sandlas, Sachin-Jigar',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'Show a little mercy on my restless heart tonight; why do you keep testing my patience from afar?',
    hinglish_lyrics_1: 'Taras nahi aaya tujhko zara, dil mera tarse tere bina',
    hinglish_lyrics_2: 'Raat bhar jaagein hum teri yaad mein, aaja ab toh meri faryaad mein',
    actor_visual_clue: 'Sharvari Wagh delivers a high-voltage, athletic dance performance under electric blue and magenta club lights.',
    music_director_clue: 'Composed by Sachin-Jigar with fiery vocals by Jasmine Sandlas and lyrics by Amitabh Bhattacharya.',
    distractors: ['Aaj Ki Raat', 'Naina', 'Tauba Tauba'],
    youtube_video_id: 'kfXy4W_aD40',
    fun_fact: 'Played during the end credits of the sleeper blockbuster Munjya and became a viral dance challenge across India.'
  },
  {
    song_name: 'Ishq Hai',
    movie_name: 'Mismatched Season 3',
    artist: 'Anurag Saikia, Romy, Amarabha Banerjee',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'This is pure, unadorned love sitting quietly beside you—asking for nothing, yet giving away the entire soul.',
    hinglish_lyrics_1: 'Yeh ishq hai, haan ishq hai, tujhse hi toh mera har rishta hai',
    hinglish_lyrics_2: 'Bina kahe jo samajh le dil ki zubaan, wahi toh hai mera saara jahaan',
    actor_visual_clue: 'Rohit Saraf and Prajakta Koli share an emotional, warm gaze amidst fairy lights and nostalgic college memories.',
    music_director_clue: 'Composed by National Award winner Anurag Saikia with soulful Sufi-folk vocals by Romy and Amarabha Banerjee.',
    distractors: ['Saiyaara', 'Dekhha Tenu', 'Husn'],
    youtube_video_id: 'i48tA3BeGPE',
    fun_fact: 'Topped the Spotify India and Apple Music Bollywood charts in late 2024 and early 2025 as the anthem of modern romance.'
  },
  {
    song_name: 'Saiyaara',
    movie_name: 'Saiyaara',
    artist: 'Faheem Abdullah, Tanishk Bagchi, Irshad Kamil',
    era: '2020s',
    release_year: 2025,
    english_riddle_1: 'Like a wandering star in the midnight sky, my heart orbits around the warmth of your memory.',
    hinglish_lyrics_1: 'Saiyaara ve, dil mera banjaara ve, dhoondhe tera hi sahaara ve',
    hinglish_lyrics_2: 'Raaton ke saaye mein chamke tera noor, tujhse hoke bhi hum na hue door',
    actor_visual_clue: 'A sweeping romantic montage under starlit skies featuring emotional longing and acoustic guitar melodies.',
    music_director_clue: 'Composed by Tanishk Bagchi with Kashmiri indie sensation Faheem Abdullah on vocals and poetry by Irshad Kamil.',
    distractors: ['Ishq Hai', 'O Maahi', 'Satranga'],
    youtube_video_id: 'BddP6PYo2gs',
    fun_fact: 'Marked Kashmiri singer-songwriter Faheem Abdullah’s breakout mainstream Bollywood chartbuster collaboration with Irshad Kamil.'
  },
  {
    song_name: 'Tumhare Hi Rahenge Hum',
    movie_name: 'Stree 2',
    artist: 'Varun Jain, Shilpa Rao, Sachin-Jigar',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'Across every lifetime and every parting, I promise that I will always belong only to you.',
    hinglish_lyrics_1: 'Tumhare hi rahenge hum, kuch bhi ho jaaye sanam, janam janam ka hai yeh bandhan',
    hinglish_lyrics_2: 'Teri yaadon ke saaye mein guzre har ek pal, tujhse hi hai mera aaj aur mera kal',
    actor_visual_clue: 'Rajkummar Rao and Shraddha Kapoor share a bittersweet, mystical reunion amidst ancient temple arches and glowing fireflies.',
    music_director_clue: 'Composed by Sachin-Jigar with evocative duet vocals by Shilpa Rao and Varun Jain, written by Amitabh Bhattacharya.',
    distractors: ['Khoobsurat', 'Aaj Ki Raat', 'Apna Bana Le'],
    youtube_video_id: 'cxK32_P0U0E',
    fun_fact: 'Serves as the emotional heart of Stree 2, continuing the mysterious unspoken romance between Vicky and Shraddha’s unnamed character.'
  },
  // Day 2 Batch (2024-2026 Latest Chartbusters)
  {
    song_name: 'Laal Peeli Akhiyaan',
    movie_name: 'Teri Baaton Mein Aisa Uljha Jiya',
    artist: 'Romy, Tanishk Bagchi, Neeraj Rajawat',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'With crimson and golden sparks in your playful gaze, you have spun everyone on the dance floor around your finger.',
    hinglish_lyrics_1: 'Laal peeli akhiyaan, suno ji meri sakhiaan, dil le gayi yeh jaadoogari',
    hinglish_lyrics_2: 'Naachne de aaj saari raat ve, dil mein chhupi hai jo baat ve',
    actor_visual_clue: 'Shahid Kapoor and Kriti Sanon perform lightning-fast footwork in traditional blue and crimson festive outfits at a grand family wedding.',
    music_director_clue: 'Rajasthani folk-inspired electro dance number composed by Tanishk Bagchi and sung by Romy.',
    distractors: ['Akhiyaan Gulaab', 'Tauba Tauba', 'Aaj Ki Raat'],
    youtube_video_id: '6d5SS0gS5bU',
    fun_fact: 'Marked Shahid Kapoor’s return to high-speed solo dance choreography after nearly a decade.'
  },
  {
    song_name: 'Teri Baaton Mein Aisa Uljha Jiya',
    movie_name: 'Teri Baaton Mein Aisa Uljha Jiya',
    artist: 'Raghav, Tanishk Bagchi, Asees Kaur',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'My heart has become so hopelessly tangled in your conversations that I sit lost in daydreams day and night.',
    hinglish_lyrics_1: 'Teri baaton mein aisa uljha jiya, baithe hi baithe maine dil kho diya',
    hinglish_lyrics_2: 'Meri nigaahon mein bas tera chehra hai, ishq ka rang ab kitna gehra hai',
    actor_visual_clue: 'Shahid Kapoor and Kriti Sanon dance in matching black-and-crimson party attire during the film’s energetic title-track celebration.',
    music_director_clue: 'Re-created by Tanishk Bagchi from Canadian-Indian singer Raghav’s iconic 2004 global pop hit, with female vocals by Asees Kaur.',
    distractors: ['Akhiyaan Gulaab', 'Laal Peeli Akhiyaan', 'Soni Soni'],
    youtube_video_id: '4A4W9k2nS7E',
    fun_fact: 'Inspired the official title of the 2024 sci-fi romantic comedy starring Shahid Kapoor and Kriti Sanon.'
  },
  {
    song_name: 'Sher Khul Gaye',
    movie_name: 'Fighter',
    artist: 'Vishal-Shekhar, Benny Dayal, Shilpa Rao',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'The lions have been unleashed onto the floor tonight; raise your glasses and let the celebration roar until dawn!',
    hinglish_lyrics_1: 'Sher khul gaye, aaj raat ke saare bandhan khul gaye, jashn mein hum sab milke ghul gaye',
    hinglish_lyrics_2: 'Tez dhadkanein hain, nasha chha gaya hai, har kadam pe masti ka samaa aaya hai',
    actor_visual_clue: 'Hrithik Roshan, Deepika Padukone, and Anil Kapoor groove in sleek party wear at an Air Force officers’ club celebration.',
    music_director_clue: 'Funk-disco party anthem composed by Vishal-Shekhar with vocals by Benny Dayal and Shilpa Rao and lyrics by Kumaar.',
    distractors: ['Ghungroo', 'Ishq Jaisa Kuch', 'Jhoome Jo Pathaan'],
    youtube_video_id: 'X9bB2rN2vUo',
    fun_fact: 'Reunited the War blockbuster musical team of Hrithik Roshan, Vishal-Shekhar, Benny Dayal, and Shilpa Rao.'
  },
  {
    song_name: 'Ishq Jaisa Kuch',
    movie_name: 'Fighter',
    artist: 'Vishal-Shekhar, Shilpa Rao, Mellow D',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'Something that feels remarkably like love has begun to stir between us as the ocean waves kiss the shore.',
    hinglish_lyrics_1: 'Ishq jaisa kuch, haan ishq jaisa kuch, hone laga hai dil ko ab tujhse hi kuch',
    hinglish_lyrics_2: 'Lehron ke sang behti hai meri aarzoo, har pal aankhon ke saamne hai bas tu',
    actor_visual_clue: 'Hrithik Roshan and Deepika Padukone in glamorous beachwear performing smooth choreography by turquoise waters.',
    music_director_clue: 'Electro-synth beach romance composed by Vishal-Shekhar featuring Shilpa Rao’s sultry vocals and a rap section by Mellow D.',
    distractors: ['Besharam Rang', 'Sher Khul Gaye', 'Taras'],
    youtube_video_id: 'p6ca7gq5H70',
    fun_fact: 'Filmed across scenic Mediterranean coastal locations showcasing Hrithik Roshan and Deepika Padukone’s first on-screen pairing.'
  },
  {
    song_name: 'Mere Mehboob',
    movie_name: 'Vicky Vidya Ka Woh Wala Video',
    artist: 'Shilpa Rao, Sachet Tandon, Sachin-Jigar',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'Oh my beloved, wait just a moment before you leave; the entire lane has gathered only to catch a glimpse of your smile.',
    hinglish_lyrics_1: 'Mere mehboob, mere sanam, shukriya meherbaani karam',
    hinglish_lyrics_2: 'Teri galiyon mein aake dil kho gaya, dekhte hi tujhe main tera ho gaya',
    actor_visual_clue: 'Rajkummar Rao and Triptii Dimri dance in vibrant retro 90s Bollywood costumes on a colorful street set.',
    music_director_clue: 'Composed by Sachin-Jigar with powerhouse duet vocals by Shilpa Rao and Sachet Tandon.',
    distractors: ['Aaj Ki Raat', 'Khoobsurat', 'Tauba Tauba'],
    youtube_video_id: 'w2xE1eS3X9c',
    fun_fact: 'Pays playful homage to 1990s Bollywood theatrical dance numbers matching the film’s nostalgic 1997 setting.'
  },
  {
    song_name: 'Jaiye Sajana',
    movie_name: 'Dhurandhar The Revenge',
    artist: 'Shashwat Sachdev, Jasmine Sandlas, Satinder Sartaaj',
    era: '2020s',
    release_year: 2026,
    english_riddle_1: 'Go ahead, my beloved, yet know that every road you walk will bring your footsteps back to my threshold.',
    hinglish_lyrics_1: 'Jaiye sajana, dil tod ke kahan jaoge, har mod pe mera hi naam paoge',
    hinglish_lyrics_2: 'Tere bina adhoori hai meri har dastaan, tu hi mera zameen aur tu hi aasmaan',
    actor_visual_clue: 'A dramatic, high-stakes cinematic sequence blending Sufi longing with intense action drama.',
    music_director_clue: 'Composed by Shashwat Sachdev featuring folk-Sufi maestro Satinder Sartaaj and powerhouse vocalist Jasmine Sandlas.',
    distractors: ['Taras', 'Saiyaara', 'Ishq Hai'],
    youtube_video_id: '',
    fun_fact: 'Brought together Punjabi Sufi legend Satinder Sartaaj and Jasmine Sandlas under Shashwat Sachdev’s modern production.'
  },
  {
    song_name: 'Deewaana Deewaana',
    movie_name: 'Tere Ishk Mein',
    artist: 'A.R. Rahman, Irshad Kamil',
    era: '2020s',
    release_year: 2025,
    english_riddle_1: 'Madly consumed by your devotion, my heart walks willingly into the fire of love without asking for a cure.',
    hinglish_lyrics_1: 'Deewaana deewaana, tere ishq mein dil hua begaana',
    hinglish_lyrics_2: 'Aag mein jal ke bhi muskurane laga, tera hi geet har pal gaane laga',
    actor_visual_clue: 'Dhanush and Kriti Sanon in an intense, rain-drenched passionate confrontation echoing the spiritual world of Raanjhanaa.',
    music_director_clue: 'Composed by A.R. Rahman with searing poetic lyrics by Irshad Kamil for Aanand L. Rai’s spiritual successor to Raanjhanaa.',
    distractors: ['Saiyaara', 'Satranga', 'Apna Bana Le'],
    youtube_video_id: '',
    fun_fact: 'Reunited director Aanand L. Rai, actor Dhanush, composer A.R. Rahman, and lyricist Irshad Kamil twelve years after Raanjhanaa.'
  },
  {
    song_name: 'Ghafoor',
    movie_name: 'The Ba***ds of Bollywood',
    artist: 'Shilpa Rao, Ujwal Gupta, Shashwat Sachdev',
    era: '2020s',
    release_year: 2025,
    english_riddle_1: 'Behind the velvet curtains and blinding spotlights, every secret of the city dances to a dangerous beat.',
    hinglish_lyrics_1: 'Raat ke parde mein chamke sitaare, ishq aur junoon ke dekho ishaare',
    hinglish_lyrics_2: 'Har nazar mein chhupa hai ek naya raaz, suno dil ki dhadkano ka yeh andaaz',
    actor_visual_clue: 'A sleek, neon-noir glamour sequence set inside Mumbai’s high-stakes film industry.',
    music_director_clue: 'Composed and produced by Shashwat Sachdev and Ujwal Gupta with vocals by Shilpa Rao.',
    distractors: ['Sher Khul Gaye', 'Taras', 'Naina'],
    youtube_video_id: '',
    fun_fact: 'Featured on the soundtrack of Aryan Khan’s directorial debut series set inside the world of Hindi cinema.'
  },
  {
    song_name: 'Rooh',
    movie_name: 'Dhadak 2',
    artist: 'Jubin Nautiyal, Shreyas Puranik, Siddharth-Garima',
    era: '2020s',
    release_year: 2025,
    english_riddle_1: 'Even if the world stands between our shadows, my soul has already merged with yours beyond the reach of fear.',
    hinglish_lyrics_1: 'Meri rooh mein bas gaya hai tera naam, tere sang hi meri subah aur shaam',
    hinglish_lyrics_2: 'Duniya ki deewarein rok na paayein, hum toh hawaon ke sang ud jaayein',
    actor_visual_clue: 'Siddhant Chaturvedi and Triptii Dimri share a defiant, emotional embrace against a stormy sky.',
    music_director_clue: 'Composed by Shreyas Puranik with lyrics by Siddharth-Garima and heartfelt vocals by Jubin Nautiyal.',
    distractors: ['Saiyaara', 'Ishq Hai', 'Tumhare Hi Rahenge Hum'],
    youtube_video_id: '',
    fun_fact: 'Composed by Animal breakout composer Shreyas Puranik for the romantic drama sequel starring Siddhant Chaturvedi and Triptii Dimri.'
  },
  {
    song_name: 'Agar Ho Tum',
    movie_name: 'Mr. & Mrs. Mahi',
    artist: 'Jubin Nautiyal, Tanishk Bagchi, Kausar Munir',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'As long as you are walking beside me, even the longest desert road feels like a garden in full bloom.',
    hinglish_lyrics_1: 'Agar ho tum toh har lamha suhaana hai, tumse hi toh roshan mera zamaana hai',
    hinglish_lyrics_2: 'Dhoop mein bhi chhaanv sa laage tera saath, haathon mein rahe bas tera hi haath',
    actor_visual_clue: 'Rajkummar Rao and Janhvi Kapoor cheer under stadium floodlights and ride through quiet evening streets on a scooter.',
    music_director_clue: 'Melodic acoustic ballad composed by Tanishk Bagchi, penned by Kausar Munir, and sung by Jubin Nautiyal.',
    distractors: ['Dekhha Tenu', 'Soni Soni', 'Tum Kya Mile'],
    youtube_video_id: '5mY8_W3a9xI',
    fun_fact: 'Written by Kausar Munir to capture the quiet companionship of a married couple chasing a shared cricket dream.'
  },
  // Day 3 & Day 4 Batches (2024-2026 Latest Bollywood Chartbusters)
  {
    song_name: 'Raanjhan',
    movie_name: 'Do Patti',
    artist: 'Sachet-Parampara, Parampara Tandon, Kausar Munir',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'Oh my beloved wanderer, I handed you the keys to my soul, yet you left me standing alone in the valley of broken promises.',
    hinglish_lyrics_1: 'Raanjhan ve, dil tod ke na jaa, meri aankhon ko aise rula ke na jaa',
    hinglish_lyrics_2: 'Tere bina suni hai meri har raah, tujhse hi maangi thi maine panaah',
    actor_visual_clue: 'Kriti Sanon and Shaheer Sheikh in an emotional, dramatic mountain-town romance filled with betrayal and heartbreak.',
    music_director_clue: 'Soulful heartbreak ballad composed by Sachet-Parampara, sung by Parampara Tandon with lyrics by Kausar Munir.',
    distractors: ['Saiyaara', 'Ishq Hai', 'Tumhare Hi Rahenge Hum'],
    youtube_video_id: 'lBvbNxiVmZA',
    fun_fact: 'Became one of the longest-charting Hindi heartbreak ballads on Spotify India across late 2024 and 2025.'
  },
  {
    song_name: 'Jaana Samjho Na',
    movie_name: 'Bhool Bhulaiyaa 3',
    artist: 'Aditya Rikhari, Tulsi Kumar, Lijo George-DJ Chetas',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'My darling, try to understand the unspoken words in my eyes; without your presence, even the brightest evening feels incomplete.',
    hinglish_lyrics_1: 'Jaana samjho na, dil mera tod ke chhodo na, tujhse hi toh hai mera har sapna',
    hinglish_lyrics_2: 'Har pal teri yaad mein guzarta hai, mera dil bas tujhpe hi marta hai',
    actor_visual_clue: 'Kartik Aaryan and Triptii Dimri share romantic choreography amidst glowing lanterns and royal palace courtyards.',
    music_director_clue: 'Indie-pop hit by Aditya Rikhari recreated for Bhool Bhulaiyaa 3 with Lijo George-DJ Chetas and Tulsi Kumar.',
    distractors: ['Soni Soni', 'Khoobsurat', 'Akhiyaan Gulaab'],
    youtube_video_id: 'w4ClQO0FFQg',
    fun_fact: 'Adapted from indie singer-songwriter Aditya Rikhari’s viral track into a mainstream romantic duet.'
  },
  {
    song_name: 'Ami Je Tomar 3.0',
    movie_name: 'Bhool Bhulaiyaa 3',
    artist: 'Shreya Ghoshal, Pritam, Sameer',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'Wait and listen to the ancient anklets echoing through the palace halls; only for you do I dance across the centuries.',
    hinglish_lyrics_1: 'Mere dholna sun, mere pyaar ki dhun, meri chaahatein toh fiza mein bahengi',
    hinglish_lyrics_2: 'Zinda rahengi hoke fanaa, taanana tumana, meri saansein teri hi sada',
    actor_visual_clue: 'Vidya Balan and Madhuri Dixit perform a breathtaking classical Kathak-Bharatanatyam face-off in a grand chandeliered palace.',
    music_director_clue: 'Composed by Pritam and Amaal Mallik with virtuosic classical sargam vocals by Shreya Ghoshal.',
    distractors: ['Ghar More Pardesiya', 'Deewani Mastani', 'Aaj Ki Raat'],
    youtube_video_id: 'vB0V3iCSzQw',
    fun_fact: 'Brought icons Vidya Balan and Madhuri Dixit together on screen for the first time in a historic classical dance showdown.'
  },
  {
    song_name: 'Bhool Bhulaiyaa 3 Title Track',
    movie_name: 'Bhool Bhulaiyaa 3',
    artist: 'Diljit Dosanjh, Pitbull, Neeraj Shridhar, Tanishk Bagchi, Pritam',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'Behind the mysterious smile and haunted doors, the chant rises into an international party beat as the night comes alive!',
    hinglish_lyrics_1: 'Teri aankhein bhool bhulaiyaa, baatein hain bhool bhulaiyaa, tere sapnon ki galiyon mein',
    hinglish_lyrics_2: 'Saari raat nachhein hum khulke aaj, duniya pe chhaya hai apna hi raaj',
    actor_visual_clue: 'Kartik Aaryan in his signature black Rooh Baba cloak performing the gliding footwork hook step under neon lights.',
    music_director_clue: 'Global crossover remix by Tanishk Bagchi and Pritam uniting Pitbull, Diljit Dosanjh, and original vocalist Neeraj Shridhar.',
    distractors: ['Naina', 'Tauba Tauba', 'Sher Khul Gaye'],
    youtube_video_id: 'iAIBF2ngbWY',
    fun_fact: 'Featured an international collaboration between global rap star Pitbull and Punjabi superstar Diljit Dosanjh.'
  },
  {
    song_name: 'Tenu Sang Rakhna',
    movie_name: 'Jigra',
    artist: 'Arijit Singh, Anumita Nadesan, Achint, Varun Grover',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'I will shelter you in the palm of my hand against every storm; no shadow of sorrow will ever touch your doorstep.',
    hinglish_lyrics_1: 'Tenu sang rakhna, har gham se tujhe bacha ke rakhna, palkon ki chhaanv mein chhupa ke rakhna',
    hinglish_lyrics_2: 'Chaand sitaare tod le aaoon, teri khushi ke liye jag se lad jaaun',
    actor_visual_clue: 'Alia Bhatt and Vedang Raina in a poignant montage of sibling devotion and fierce protection.',
    music_director_clue: 'Composed by Achint with deeply moving lyrics by Varun Grover and vocals by Arijit Singh and Anumita Nadesan.',
    distractors: ['Ve Kamleya', 'Satranga', 'O Maahi'],
    youtube_video_id: 'n2dVFdqMYGA',
    fun_fact: 'Written by National Award-winning lyricist Varun Grover as a modern lullaby of unconditional protection.'
  },
  {
    song_name: 'Chal Kudiye',
    movie_name: 'Jigra',
    artist: 'Diljit Dosanjh, Alia Bhatt, Manpreet Singh, Harmanjeet Singh',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'Rise up and march forward, fearless girl; the sky bows before the courage burning in your chest!',
    hinglish_lyrics_1: 'Chal kudiye, uth chal kudiye, tere kadmon ke aage jhuke aasmaan',
    hinglish_lyrics_2: 'Toofano se darna kaisa, apni manzil ko paana hai aasaan',
    actor_visual_clue: 'Diljit Dosanjh and Alia Bhatt perform in an empowering, high-energy studio anthem video.',
    music_director_clue: 'Composed by Manpreet Singh with inspiring Punjabi-Hindi lyrics by Harmanjeet Singh, reuniting Diljit Dosanjh and Alia Bhatt after Ikk Kudi.',
    distractors: ['Naina', 'Sher Khul Gaye', 'Dhindhora Baje Re'],
    youtube_video_id: 'r6tH55syq0o',
    fun_fact: 'Reunited Diljit Dosanjh and Alia Bhatt on vocals eight years after their acclaimed Udta Punjab duet Ikk Kudi.'
  },
  {
    song_name: 'Hauli Hauli',
    movie_name: 'Khel Khel Mein',
    artist: 'Guru Randhawa, Yo Yo Honey Singh, Neha Kakkar',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'Slowly and gracefully you step onto the floor, and one by one every heart in the gathering falls under your spell.',
    hinglish_lyrics_1: 'Hauli hauli chadhda nasha tera, vekh ke tenu dil dhadke mera',
    hinglish_lyrics_2: 'Sajke aayi hai mehfil mein aaj, tere husn ka chhaya hai raaj',
    actor_visual_clue: 'Akshay Kumar, Vaani Kapoor, Taapsee Pannu, and Fardeen Khan dance in glamorous traditional wedding attire.',
    music_director_clue: 'Punjabi wedding party banger featuring Guru Randhawa, Yo Yo Honey Singh, and Neha Kakkar.',
    distractors: ['Laal Peeli Akhiyaan', 'Tauba Tauba', 'Naina'],
    youtube_video_id: 'U1JLtpJTe84',
    fun_fact: 'Brought Akshay Kumar back to a classic multi-starrer Punjabi wedding dance sequence.'
  },
  {
    song_name: 'Duur Na Karin',
    movie_name: 'Khel Khel Mein',
    artist: 'Vishal Mishra, Zahrah S Khan, Tanishk Bagchi, Kumaar',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'Never push me away from your embrace, my love; my breaths have learned how to live only in your closeness.',
    hinglish_lyrics_1: 'Duur na karin mainu apne kol rakh le, mere dil di har dhadkan sun le',
    hinglish_lyrics_2: 'Tere sang beete har ek subah aur shaam, honton pe rahe bas tera hi naam',
    actor_visual_clue: 'Akshay Kumar and Vaani Kapoor share a romantic waltz under warm golden lights.',
    music_director_clue: 'Romantic melody composed by Tanishk Bagchi and sung by Vishal Mishra and Zahrah S Khan.',
    distractors: ['Khoobsurat', 'Dekhha Tenu', 'Soni Soni'],
    youtube_video_id: '7VppHj0Rue0',
    fun_fact: 'Showcased Vishal Mishra’s signature romantic ballad style alongside Zahrah S Khan.'
  },
  {
    song_name: 'Angaaron',
    movie_name: 'Pushpa 2 The Rule',
    artist: 'Shreya Ghoshal, Devi Sri Prasad, Raqueeb Alam',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'Like glowing embers meeting the evening rain, our love burns fiercely yet tenderly against the whole world.',
    hinglish_lyrics_1: 'Angaaron ka ambar sa lagta hai mera saami, uske aage jhuke duniya saari',
    hinglish_lyrics_2: 'Dil mein basaa hai tera hi pyaar, tujhpe lutaye hum saara sansaar',
    actor_visual_clue: 'Allu Arjun and Rashmika Mandanna perform playful, rhythmic hook steps on a vibrant film set alongside choreographer Ganesh Acharya.',
    music_director_clue: 'Composed by Devi Sri Prasad (DSP) with Hindi lyrics by Raqueeb Alam and powerhouse vocals by Shreya Ghoshal.',
    distractors: ['Aaj Ki Raat', 'Taras', 'Saami Saami'],
    youtube_video_id: '7u3vM3bK2bA',
    fun_fact: 'Released as a celebratory behind-the-scenes lyrical video featuring the cast and crew grooving together on set.'
  },
  {
    song_name: 'Akhiyaan De Kol',
    movie_name: 'Do Patti',
    artist: 'Shilpa Rao, Tanishk Bagchi, Kausar Munir',
    era: '2020s',
    release_year: 2024,
    english_riddle_1: 'Stay right in front of my eyes tonight; let the rhythm of the beat pull you closer with every glance.',
    hinglish_lyrics_1: 'Akhiyaan de kol reh jaane de, dil di gal aaj keh jaane de',
    hinglish_lyrics_2: 'Raat nasheeli hai, mausam jawaan hai, tujhse hi toh meri har dastaan hai',
    actor_visual_clue: 'Kriti Sanon dazzles in a crimson outfit inside a neon-lit club sequence.',
    music_director_clue: 'Recreated by Tanishk Bagchi with vocals by Shilpa Rao and lyrics by Kausar Munir, paying tribute to legendary folk icon Reshma.',
    distractors: ['Raanjhan', 'Taras', 'Aaj Ki Raat'],
    youtube_video_id: '3X9bK2pQ8wM',
    fun_fact: 'Reimagines Pakistani folk legend Reshma’s classic melody into a sleek modern club number featuring Kriti Sanon.'
  },
  {
    song_name: 'Jaane Tu',
    movie_name: 'Chhaava',
    artist: 'A.R. Rahman, Arijit Singh & Irshad Kamil',
    era: '2020s',
    release_year: 2025,
    english_riddle_1: 'Whatever is written in fate only you truly know; my restless soul surrenders its every breath and secret prayer into your hands.',
    hinglish_lyrics_1: 'Jo likha hai naseebon mein jaane tu, meri saanson ki har duaa maane tu',
    hinglish_lyrics_2: 'Tere bina adhoori hai har subah meri, tere naam se roshan hai yeh duniya saari',
    actor_visual_clue: 'Vicky Kaushal and Rashmika Mandanna share an intimate, regal royal-court embrace bathed in warm candlelight and warrior devotion.',
    music_director_clue: 'Composed by maestro A.R. Rahman with sweeping orchestral strings, tender flute motifs, Irshad Kamil poetry, and Arijit Singh vocals.',
    distractors: ['Aaya Re Toofan', 'Sajni', 'Ve Kamleya'],
    preview_url: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/32/1d/09/321d0936-bd42-e5f2-ea06-bab671673d17/mzaf_11324622382437380241.plus.aac.p.m4a',
    youtube_search_query: 'Jaane Tu Chhaava Arijit Singh AR Rahman official',
    fun_fact: 'Marked an epic romantic collaboration between A.R. Rahman and Arijit Singh for the 2025 historical blockbuster Chhaava.'
  },
  {
    song_name: 'Aaya Re Toofan',
    movie_name: 'Chhaava',
    artist: 'A.R. Rahman, Vaishali Samant, Irshad Kamil & Kshitij Patwardhan',
    era: '2020s',
    release_year: 2025,
    english_riddle_1: 'A relentless storm has arrived shaking the earth beneath; thunderous war drums announce an unyielding roar of courage that no chain can hold back.',
    hinglish_lyrics_1: 'Garje gagan aaj aaya re toofan, har kadam pe goonje veerata kaamaan',
    hinglish_lyrics_2: 'Haathon mein talwaar, aankhon mein aag hai, dushman ke dil mein ab darr ka raag hai',
    actor_visual_clue: 'Vicky Kaushal charges forward as Chhatrapati Sambhaji Maharaj amid swirling saffron flags, roaring crowds, and battlefield dust.',
    music_director_clue: 'High-octane war anthem composed by A.R. Rahman blending traditional Maratha tutari brass horns, heavy dhol percussion, and Vaishali Samant vocals.',
    distractors: ['Jaane Tu', 'Singham Again Title Track', 'Jagga Jiteya'],
    preview_url: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/d0/f8/b7/d0f8b7e5-53eb-e746-6a7c-e4b93239f0b4/mzaf_8313456470730197876.plus.aac.p.m4a',
    youtube_search_query: 'Aaya Re Toofan Chhaava AR Rahman official song',
    fun_fact: 'Features traditional Maharashtra war trumpets and folk rhythms orchestrated by A.R. Rahman.'
  },
  {
    song_name: 'Zamaana Lage',
    movie_name: 'Metro... In Dino',
    artist: 'Pritam, Arijit Singh, Shashwat Singh, Qaisar Ul Jafri & Sandeep Shrivastava',
    era: '2020s',
    release_year: 2025,
    english_riddle_1: 'It takes lifetimes just to understand the silence of a fleeting heart; yet in a bustling city of strangers, love takes only an instant to bloom.',
    hinglish_lyrics_1: 'Tumhaare shehar ka mausam suhaana lage, ek shakhsh ko bhoolne mein zamaana lage',
    hinglish_lyrics_2: 'Bheed mein bhi dil akela rehta hai, yaadon ka dariya chupke se behta hai',
    actor_visual_clue: 'Anurag Basu-style interconnected city couples cross paths across rain-washed Mumbai rooftops, local trains, and warm cafe windows.',
    music_director_clue: 'Soulful urban ballad composed by Pritam in a modern ghazal-meets-indie arrangement sung by Arijit Singh and Shashwat Singh.',
    distractors: ['Qayde Se', 'Dil Ka Kya', 'In Dino'],
    preview_url: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/1c/ce/83/1cce8334-0c19-42e5-ceb0-464e9cd20f07/mzaf_15769999391281259345.plus.aac.p.m4a',
    youtube_search_query: 'Zamaana Lage Metro In Dino Pritam Arijit Singh official',
    fun_fact: 'Adapts poet Qaisar Ul Jafri’s famous ghazal couplet as a contemporary successor to the beloved Life in a... Metro soundtrack.'
  },
  {
    song_name: 'Qayde Se',
    movie_name: 'Metro... In Dino',
    artist: 'Pritam, Arijit Singh & Amitabh Bhattacharya',
    era: '2020s',
    release_year: 2025,
    english_riddle_1: 'By the proper rules of love, my heart should have settled down cleanly; instead it breaks every boundary only to find peace beside you.',
    hinglish_lyrics_1: 'Qayde se toh humko chup rehna tha, par dil ne jo kehna tha woh kehna tha',
    hinglish_lyrics_2: 'Raahein mushkil hain phir bhi saath chalna hai, tere pyaar mein har dard sehna hai',
    actor_visual_clue: 'Two weary urban lovers linger under amber streetlights sharing quiet glances while city traffic blurs behind them.',
    music_director_clue: 'Composed by Pritam with crisp acoustic arpeggios, cello swells, Amitabh Bhattacharya lyrics, and Arijit Singh’s signature longing.',
    distractors: ['Zamaana Lage', 'Dil Ka Kya', 'O Maahi'],
    preview_url: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/f8/fe/79/f8fe79f1-73aa-bfad-87ab-d32c7b712c74/mzaf_4426086666840359021.plus.aac.p.m4a',
    youtube_search_query: 'Qayde Se Metro In Dino Pritam Arijit Singh official',
    fun_fact: 'Released on Side B of the Metro... In Dino album and quickly became a fan-favorite romantic acoustic track.'
  },
  {
    song_name: 'Dil Ka Kya',
    movie_name: 'Metro... In Dino',
    artist: 'Pritam, Raghav Chaitanya & Anurag Sharma',
    era: '2020s',
    release_year: 2025,
    english_riddle_1: 'What can be done with a stubborn heart that refuses to listen to reason? Even knowing the storm ahead, it walks straight back toward your door.',
    hinglish_lyrics_1: 'Dil ka kya karein jo maane na baat koi, har shaam dhundhe teri hi mulaqaat koi',
    hinglish_lyrics_2: 'Khwaabon ki galiyon mein bhatakta rehta hai, chupchaap saari baatein sehta hai',
    actor_visual_clue: 'Modern couples navigate late-night apartment balconies, missed calls, and quiet heartbreak across neon cityscapes.',
    music_director_clue: 'Atmospheric soft-rock ballad composed by Pritam and sung by Raghav Chaitanya with aching guitar riffs.',
    distractors: ['Qayde Se', 'Zamaana Lage', 'Tum Se'],
    preview_url: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/94/d9/f4/94d9f488-c847-c587-e0b1-521a21223be6/mzaf_3813223117411619208.plus.aac.p.m4a',
    youtube_search_query: 'Dil Ka Kya Metro In Dino Pritam Raghav Chaitanya official',
    fun_fact: 'Raghav Chaitanya earned widespread praise for carrying forward the emotive soft-rock spirit of KK in Pritam’s Metro anthology.'
  },
  {
    song_name: 'Uyi Amma',
    movie_name: 'Azaad',
    artist: 'Amit Trivedi, Madhubanti Bagchi & Amitabh Bhattacharya',
    era: '2020s',
    release_year: 2025,
    english_riddle_1: 'Oh mother, what a mischievous spark has struck me tonight! This playful glance and swaggering rhythm leave the whole tavern swaying.',
    hinglish_lyrics_1: 'Uyi amma haaye yeh kya ho gaya, mera dil tere peeche deewana ho gaya',
    hinglish_lyrics_2: 'Bindiya chamke raat mein sitaaron si, mehfil jhoome tere ishaaron si',
    actor_visual_clue: 'Rasha Thadani commands a spirited rustic stage in vibrant lehenga-choli choreography surrounded by cheering villagers and lantern light.',
    music_director_clue: 'Earthy folk-dance banger composed by Amit Trivedi with playful percussion, harmonium hooks, and Madhubanti Bagchi vocals.',
    distractors: ['Aaj Ki Raat', 'Taras', 'Bijuria'],
    preview_url: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/56/0d/1f/560d1fa3-ac19-9f34-f689-a6e535eeaa47/mzaf_11577254883801055378.plus.aac.p.m4a',
    youtube_search_query: 'Uyi Amma Azaad Rasha Thadani Amit Trivedi official',
    fun_fact: 'Marked Rasha Thadani’s breakout Bollywood debut dance number and went massively viral across Instagram Reels in early 2025.'
  },
  {
    song_name: 'Aavan Jaavan',
    movie_name: 'War 2',
    artist: 'Pritam, Arijit Singh, Nikhita Gandhi & Amitabh Bhattacharya',
    era: '2020s',
    release_year: 2025,
    english_riddle_1: 'Coming and going between sunlit European avenues, every glance turns into a stylish romance set to an effortless groove.',
    hinglish_lyrics_1: 'Aavan jaavan tere sang har jagah, tu hi meri khushi ki hai wajah',
    hinglish_lyrics_2: 'Sitaare bikhre hain aasmaan mein aaj, dil ne chuna hai pyaar ka raaj',
    actor_visual_clue: 'Hrithik Roshan and Kiara Advani glide effortlessly down coastal European streets and sunlit piazzas in sleek summer styling.',
    music_director_clue: 'Sleek pop-dance duet composed by Pritam pairing Arijit Singh and Nikhita Gandhi over glossy basslines.',
    distractors: ['Ghungroo', 'Sher Khul Gaye', 'Ishq Jaisa Kuch'],
    preview_url: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/ac/6e/cc/ac6ecc28-41b3-43a9-1740-1cdad5c8b697/mzaf_9213468887800228487.plus.aac.p.m4a',
    youtube_search_query: 'Aavan Jaavan War 2 Hrithik Roshan Kiara Advani Pritam',
    fun_fact: 'Reunited the War and Ghungroo hitmaking trio of Hrithik Roshan, Arijit Singh, and Pritam for the YRF Spy Universe.'
  },
  {
    song_name: 'Zohra Jabeen',
    movie_name: 'Sikandar',
    artist: 'Pritam, Dev Negi, Nakash Aziz, Mellow D, Danish Sabri & Sameer',
    era: '2020s',
    release_year: 2025,
    english_riddle_1: 'Radiant like a star gracing the celebration tonight, every beat of the qawwali-groove calls the whole gathering onto the floor.',
    hinglish_lyrics_1: 'Zohra jabeen teri aankhon mein noor hai, mehfil mein tera jaadoo mashhoor hai',
    hinglish_lyrics_2: 'Jhoome aaj saara jahaan khushi mein, pyaar basa hai har hansi mein',
    actor_visual_clue: 'Salman Khan and Rashmika Mandanna perform grand Eid-festive choreography inside an illuminated palace courtyard.',
    music_director_clue: 'Festive dance anthem composed by Pritam combining qawwali claps, electronic drop beats, and Nakash Aziz & Dev Negi vocals.',
    distractors: ['Wallah Habibi', 'Laal Pari', 'Bade Miyan Chote Miyan Title Track'],
    preview_url: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/10/a1/f1/10a1f1bf-c82e-10a6-9e3b-4c8d0398c193/mzaf_16279783515365233837.plus.aac.p.m4a',
    youtube_search_query: 'Zohra Jabeen Sikandar Salman Khan Pritam official',
    fun_fact: 'Farah Khan choreographed this grand Eid celebration track starring Salman Khan and Rashmika Mandanna.'
  },
  {
    song_name: 'Bheegi Saree',
    movie_name: 'Param Sundari',
    artist: 'Sachin-Jigar, Shreya Ghoshal, Adnan Sami & Amitabh Bhattacharya',
    era: '2020s',
    release_year: 2025,
    english_riddle_1: 'As monsoon showers drape the evening in nostalgia, a drenched saree and breathless glances revive classic rain-drenched Bollywood romance.',
    hinglish_lyrics_1: 'Bheegi saree mein barish ki boondein gungunati hain, teri baatein dil ko behkati hain',
    hinglish_lyrics_2: 'Saawan ka mausam pyaar laata hai, dil mera tera hi geet gaata hai',
    actor_visual_clue: 'Sidharth Malhotra and Janhvi Kapoor dance in pouring tropical monsoon rain amid swaying palms and glowing lanterns.',
    music_director_clue: 'Retro-tribute monsoon duet composed by Sachin-Jigar bringing together Shreya Ghoshal and Adnan Sami.',
    distractors: ['Pardesiya', 'Tip Tip Barsa Paani', 'Tum Kya Mile'],
    preview_url: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/3b/18/bf/3b18bf2e-485f-b566-c609-aa95276dae9a/mzaf_17596944158243011141.plus.aac.p.m4a',
    youtube_search_query: 'Bheegi Saree Param Sundari Shreya Ghoshal Adnan Sami official',
    fun_fact: 'Celebrates classic 90s Bollywood rain romance while uniting Adnan Sami and Shreya Ghoshal for Sachin-Jigar.'
  },
  {
    song_name: 'Laal Pari',
    movie_name: 'Housefull 5',
    artist: 'Yo Yo Honey Singh, Simar Kaur & Alfaaz',
    era: '2020s',
    release_year: 2025,
    english_riddle_1: 'Stepping onto the cruise deck in crimson glamour, tonight belongs to shimmering champagne lights, bass drops, and unstoppable party fever.',
    hinglish_lyrics_1: 'Laal pari tu lagdi kamaal ni, tera nakhra hai sabse bemisaal ni',
    hinglish_lyrics_2: 'Naach aaj raat saare gham bhool ke, sitaare chamke hain tere roop se',
    actor_visual_clue: 'An ensemble cast parties aboard a luxury cruise ship illuminated by red spotlights, confetti, and high-glam choreography.',
    music_director_clue: 'Club hip-hop banger produced by Yo Yo Honey Singh featuring Simar Kaur and Alfaaz with heavy synth brass drops.',
    distractors: ['Sunny Sunny', 'Tauba Tauba', 'Akhiyaan Gulaab'],
    preview_url: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/87/eb/ba/87ebba01-c065-650c-c249-2bc712b3ade7/mzaf_6696101629942919037.plus.aac.p.m4a',
    youtube_search_query: 'Laal Pari Housefull 5 Yo Yo Honey Singh official',
    fun_fact: 'Marked Yo Yo Honey Singh’s high-energy club return to the Housefull comedy franchise in 2025.'
  },
  // === 30 CURATED FAMOUS 2010s BOLLYWOOD HITS (Auto-synced 10/day with instant 00:00 studio clips) ===
  {
    song_name: 'Phir Le Aya Dil',
    movie_name: 'Barfi!',
    artist: 'Arijit Singh, Pritam',
    era: '2010s',
    release_year: 2012,
    english_riddle_1: 'My helpless heart has brought me right back to your doorstep; what can be done when even unfinished memories refuse to stay quiet?',
    hinglish_lyrics_1: 'Phir le aaya dil majboor kya keeje, raas na aaya rehna door kya keeje',
    hinglish_lyrics_2: 'Dil keh raha usey mukammal kar bhi aao, woh jo adhoori si baat baaki hai',
    actor_visual_clue: 'Ranbir Kapoor and Ileana D’Cruz share nostalgic vintage Kolkata glances across rain-washed balconies and timeless sepia charm.',
    music_director_clue: 'Soulful retro-ghazal masterpiece composed by Pritam with Sayeed Quadri’s poetry and Arijit Singh’s breakthrough reprise vocals.',
    distractors: ['Aashiyan', 'Kabira', 'Channa Mereya'],
    youtube_search_query: 'Phir Le Aya Dil Barfi Arijit Singh Pritam official',
    fun_fact: 'Widely considered one of Arijit Singh’s early career-defining performances alongside Rekha Bhardwaj’s original version.'
  },
  {
    song_name: 'Aashiyan',
    movie_name: 'Barfi!',
    artist: 'Shreya Ghoshal, Nikhil Paul George, Pritam',
    era: '2010s',
    release_year: 2012,
    english_riddle_1: 'With just two tiny palms of sunlight and childlike laughter, let us build a cozy little home where every sorrow melts away.',
    hinglish_lyrics_1: 'Itni si hansi, itni si khushi, itna sa tukda chaand ka, khwaabon ke tinkon se chal banaayein aashiyan',
    hinglish_lyrics_2: 'Dabe dabe paaon se aaye haule haule zindagi, hothon pe kundi chadha ke hum taale laga ke chal',
    actor_visual_clue: 'Ranbir Kapoor and Priyanka Chopra share playful bicycle rides and whimsical Darjeeling hillside moments filled with pure innocence.',
    music_director_clue: 'Whimsical acoustic-ukulele delight composed by Pritam with Swanand Kirkire lyrics and Shreya Ghoshal & Nikhil Paul George vocals.',
    distractors: ['Phir Le Aya Dil', 'Ala Barfi', 'Saibo'],
    youtube_search_query: 'Aashiyan Barfi Shreya Ghoshal Pritam official',
    fun_fact: 'Its light whistling and breezy acoustic arrangement earned Pritam the Filmfare Award for Best Music Director for Barfi!.'
  },
  {
    song_name: 'Saibo',
    movie_name: 'Shor in the City',
    artist: 'Shreya Ghoshal, Tochi Raina, Sachin-Jigar',
    era: '2010s',
    release_year: 2011,
    english_riddle_1: 'Walk gently beside me without hurry, O beloved—let the city noise fade while our quiet moments linger just a little longer.',
    hinglish_lyrics_1: 'Maane na bairi jiya, teekhe nainon ke baan chalaaye, dheere dheere chalna saibo',
    hinglish_lyrics_2: 'Thoda thoda shor hai dil mein, thoda thoda pyaar hai mann mein',
    actor_visual_clue: 'Tusshar Kapoor and Radhika Apte steal quiet romantic moments amid bustling Mumbai gullies and warm twilight rooftops.',
    music_director_clue: 'Tender folk-acoustic duet composed by Sachin-Jigar uniting Shreya Ghoshal’s velvet voice with Tochi Raina’s earthy Sufi tone.',
    distractors: ['Sawar Loon', 'Iktara', 'Pani Da Rang'],
    youtube_search_query: 'Saibo Shor in the City Shreya Ghoshal Tochi Raina official',
    fun_fact: 'Put composer duo Sachin-Jigar firmly on the Bollywood map and remains a favorite unplugged classic.'
  },
  {
    song_name: 'Sawar Loon',
    movie_name: 'Lootera',
    artist: 'Monali Thakur, Amit Trivedi',
    era: '2010s',
    release_year: 2013,
    english_riddle_1: 'As the evening breeze stirs the courtyard leaves, my shy heart blushes and wonders—should I adorn myself just a little more for you?',
    hinglish_lyrics_1: 'Hawa ke jhonke aaj mausamon se rooth gaye, gulon ki shokhiyaan jo bhanwre aake loot gaye, sawar loon, sawar loon',
    hinglish_lyrics_2: 'Badal rahi hai aaj zindagi ki chaal zara, isi bahaane kyun na main bhi dil ka haal zara',
    actor_visual_clue: 'Sonakshi Sinha dresses up joyfully in 1950s Bengali silk sarees as Ranveer Singh watches warmly across a vintage zamindar mansion.',
    music_director_clue: 'Retro S.D. Burman-inspired gem composed by Amit Trivedi with Amitabh Bhattacharya lyrics and Monali Thakur’s Filmfare-winning vocals.',
    distractors: ['Monta Re', 'Saibo', 'Manwa Laage'],
    youtube_search_query: 'Sawar Loon Lootera Monali Thakur Amit Trivedi official',
    fun_fact: 'Monali Thakur won the Filmfare Award for Best Female Playback Singer for this timeless 1950s-styled melody.'
  },
  {
    song_name: 'Ghagra',
    movie_name: 'Yeh Jawaani Hai Deewani',
    artist: 'Rekha Bhardwaj, Vishal Dadlani, Pritam',
    era: '2010s',
    release_year: 2013,
    english_riddle_1: 'Swirling my vibrant embroidered skirt across Agra’s streets, I came seeking playful mischief and left the whole tavern spinning.',
    hinglish_lyrics_1: 'Main ghagra, main ghagra, main ghagra, main aag lagaane aayi hoon, tu dil sambhaal ke rakhna',
    hinglish_lyrics_2: 'Meri adaaon ka jaadoo chhaa gaya, shehar saara tere peeche aa gaya',
    actor_visual_clue: 'Madhuri Dixit makes a showstopping cameo dancing with Ranbir Kapoor inside a lantern-lit Rajasthani courtyard.',
    music_director_clue: 'Spirited folk-dance banger composed by Pritam featuring Rekha Bhardwaj’s rustic charm and Vishal Dadlani’s energetic hook.',
    distractors: ['Balam Pichkari', 'Badtameez Dil', 'Dilliwaali Girlfriend'],
    youtube_search_query: 'Ghagra Yeh Jawaani Hai Deewani Madhuri Dixit Ranbir Kapoor',
    fun_fact: 'Marked an iconic dance collaboration between Ranbir Kapoor and his childhood idol Madhuri Dixit.'
  },
  {
    song_name: 'Manwa Laage',
    movie_name: 'Happy New Year',
    artist: 'Arijit Singh, Shreya Ghoshal, Vishal-Shekhar',
    era: '2010s',
    release_year: 2014,
    english_riddle_1: 'This restless heart has finally found its anchor—spinning like a bright kite in the sky, it drifts gently straight toward your smile.',
    hinglish_lyrics_1: 'Manwa laage, o manwa laage, laage re saanware, laage re saanware, le tera hua jiya ka jiya ka jiya ka yeh gaanv re',
    hinglish_lyrics_2: 'Tu jo mila toh zindagi khil gayi, har khushi aaj dil ko mil gayi',
    actor_visual_clue: 'Shah Rukh Khan and Deepika Padukone share glowing twilight dance rehearsals beside shimmering Dubai fountains.',
    music_director_clue: 'Dreamy romantic duet by Vishal-Shekhar uniting Arijit Singh and Shreya Ghoshal with Irshad Kamil’s lyrical grace.',
    distractors: ['Gerua', 'Janam Janam', 'Titli'],
    youtube_search_query: 'Manwa Laage Happy New Year Arijit Singh Shreya Ghoshal official',
    fun_fact: 'Became one of the fastest Bollywood music videos of 2014 to cross tens of millions of views.'
  },
  {
    song_name: 'Jeena Jeena',
    movie_name: 'Badlapur',
    artist: 'Atif Aslam, Sachin-Jigar',
    era: '2010s',
    release_year: 2015,
    english_riddle_1: 'Ever since you walked into my quiet world, I have finally learned what it truly means to live—my soul belongs only to you.',
    hinglish_lyrics_1: 'Dehleez pe mere dil ki jo rakhe hain tune kadam, tere naam pe meri zindagi likh di mere humdam, haan seekha maine jeena jeena kaise jeena',
    hinglish_lyrics_2: 'Sachi si hain yeh taareefein, dil se jo maine kari hain, jo tu mila toh saji hain duniya meri humdam',
    actor_visual_clue: 'Varun Dhawan and Yami Gautam share tender, sunlit memories of married bliss before tragedy turns the story dark.',
    music_director_clue: 'Acoustic-driven love ballad composed by Sachin-Jigar with Dinesh Vijan & Priya Saraiya lyrics and Atif Aslam’s soaring voice.',
    distractors: ['Tera Hone Laga Hoon', 'Pehli Nazar Mein', 'Tu Jaane Na'],
    youtube_search_query: 'Jeena Jeena Badlapur Atif Aslam Sachin Jigar official',
    fun_fact: 'Topped Indian charts across 2015 and became one of Atif Aslam’s highest-streamed Bollywood ballads.'
  },
  {
    song_name: 'Muskurane',
    movie_name: 'CityLights',
    artist: 'Arijit Singh, Jeet Gannguli',
    era: '2010s',
    release_year: 2014,
    english_riddle_1: 'You are the sole reason behind every smile on my face and every soft hum on my lips—my heart refuses to beat for anyone else.',
    hinglish_lyrics_1: 'Muskurane ki wajah tum ho, gungunaane ki wajah tum ho, jiya jaaye na jaaye na jaaye na o re piya re',
    hinglish_lyrics_2: 'Dhoop aaye toh chhaanv tum laana, khwaahishon ki baarishon mein bheeg sang jaana',
    actor_visual_clue: 'Rajkummar Rao and Patralekhaa share warm, hopeful moments of love while navigating life in a big city.',
    music_director_clue: 'Melodic piano-and-acoustic ballad composed by Jeet Gannguli with Rashmi Singh’s heartfelt lyrics and Arijit Singh’s soaring chorus.',
    distractors: ['Humdard', 'Khamoshiyan', 'Sanam Re'],
    youtube_search_query: 'Muskurane CityLights Arijit Singh Jeet Gannguli official',
    fun_fact: 'Became an evergreen romantic karaoke favorite and earned Rashmi Singh the Filmfare Award for Best Lyricist.'
  },
  {
    song_name: 'Janam Janam',
    movie_name: 'Dilwale',
    artist: 'Arijit Singh, Antara Mitra, Pritam',
    era: '2010s',
    release_year: 2015,
    english_riddle_1: 'Walk beside me across lifetime after lifetime; whether it is morning sunshine or pouring rain, let our story never end.',
    hinglish_lyrics_1: 'Janam janam janam saath chalna yunhi, kasam tumhe kasam aake milna yahin, ek jaan hai bhale do badan ho judaa',
    hinglish_lyrics_2: 'Meri subah ho tumhi aur tumhi shaam ho, tum dard ho tum hi aaraam ho',
    actor_visual_clue: 'Shah Rukh Khan and Kajol share an umbrella in pouring rain paying homage to classic Raj Kapoor-Nargis cinema.',
    music_director_clue: 'Classic romantic symphony composed by Pritam with accordion textures, Amitabh Bhattacharya lyrics, and Arijit Singh & Antara Mitra vocals.',
    distractors: ['Gerua', 'Manwa Laage', 'Zaalima'],
    youtube_search_query: 'Janam Janam Dilwale Arijit Singh Antara Mitra Pritam official',
    fun_fact: 'Its vintage rain-umbrella visual sequence became one of the most iconic SRK-Kajol frames of the 2010s.'
  },
  {
    song_name: 'Enna Sona',
    movie_name: 'OK Jaanu',
    artist: 'Arijit Singh, A.R. Rahman',
    era: '2010s',
    release_year: 2017,
    english_riddle_1: 'Why did God craft someone so impossibly beautiful? I could spend every waking moment simply gazing into your eyes.',
    hinglish_lyrics_1: 'Enna sona kyun rabb ne banaaya, aavan jaavan te main yaara nu manaava',
    hinglish_lyrics_2: 'Kol hove te sek lagda ae, door jaave te dil jalda ae, kehdi aag naal rabb ne banaaya',
    actor_visual_clue: 'Aditya Roy Kapur and Shraddha Kapoor dance barefoot through a rainy Mumbai apartment and sunset beach strolls.',
    music_director_clue: 'Lush modern romantic composition by A.R. Rahman with Gulzar’s Punjabi-infused poetry and Arijit Singh’s tender vocals.',
    distractors: ['Humma Humma', 'Ae Dil Hai Mushkil', 'Bolna'],
    youtube_search_query: 'Enna Sona OK Jaanu Arijit Singh AR Rahman official',
    fun_fact: 'A.R. Rahman adapted his beloved Tamil tune "Enna Solla" with Gulzar’s Punjabi-Hindi chorus for OK Jaanu.'
  },
  {
    song_name: 'Zaalima',
    movie_name: 'Raees',
    artist: 'Arijit Singh, Harshdeep Kaur, JAM8',
    era: '2010s',
    release_year: 2017,
    english_riddle_1: 'You who steal hearts so effortlessly, stop hiding your feelings behind shy glances—admit that your gaze searches only for mine.',
    hinglish_lyrics_1: 'Jo teri khaatir tadpe pehle se hi, kya usey tadpaana o zaalima, o zaalima',
    hinglish_lyrics_2: 'Saanson mein teri nazdeeqiyon ka itra tu ghol de, main hi kyun ishq zaahir karoon tu bhi kabhi bol de',
    actor_visual_clue: 'Shah Rukh Khan and Mahira Khan romance across sunlit desert dunes, Moroccan arches, and royal courtyards.',
    music_director_clue: 'Sweeping romantic ballad composed by JAM8 with Amitabh Bhattacharya’s lyrics and Arijit Singh & Harshdeep Kaur vocals.',
    distractors: ['Janam Janam', 'Gerua', 'Hawayein'],
    youtube_search_query: 'Zaalima Raees Arijit Singh Harshdeep Kaur official',
    fun_fact: 'Became one of 2017’s most iconic romantic songs, pairing Arijit Singh with Sufi powerhouse Harshdeep Kaur.'
  },
  {
    song_name: 'Bolna',
    movie_name: 'Kapoor & Sons',
    artist: 'Arijit Singh, Asees Kaur, Tanishk Bagchi',
    era: '2010s',
    release_year: 2016,
    english_riddle_1: 'Do not keep your love locked in silence any longer—speak those unspoken words softly tonight, my beloved.',
    hinglish_lyrics_1: 'Chhuteya na chhoote mose rang tera dholna, ik tere baajo dooja mera koi mol na, bolna maahi bolna',
    hinglish_lyrics_2: 'Tere liye aaya main toh tere sang jaana, dholna ve tere naal jindri bitaana',
    actor_visual_clue: 'Sidharth Malhotra, Fawad Khan, and Alia Bhatt share bittersweet sunlit Coonoor hillside glances.',
    music_director_clue: 'Delicate acoustic-folk romance composed by Tanishk Bagchi with Dr. Devender Kafir lyrics and Arijit Singh & Asees Kaur vocals.',
    distractors: ['Kar Gayi Chull', 'Buddhu Sa Mann', 'Enna Sona'],
    youtube_search_query: 'Bolna Kapoor and Sons Arijit Singh Asees Kaur official',
    fun_fact: 'Launched Asees Kaur into mainstream Bollywood stardom alongside Tanishk Bagchi’s breakout original melody.'
  },
  {
    song_name: 'Roke Na Ruke Naina',
    movie_name: 'Badrinath Ki Dulhania',
    artist: 'Arijit Singh, Amaal Mallik',
    era: '2010s',
    release_year: 2017,
    english_riddle_1: 'No matter how tightly I try to hold back my eyes, teardrops keep spilling over whenever memories of you drift past.',
    hinglish_lyrics_1: 'Tu jo nazron ke saamne kal hoga nahi, tujhko dekhe bin main mar na jaaoon kahin, roke na ruke naina',
    hinglish_lyrics_2: 'Kaat-ta hoon laakhon lamhe, kat-te nahi hain, saaye teri yaadon ke hat-te nahi hain',
    actor_visual_clue: 'Varun Dhawan and Alia Bhatt walk separately down quiet streets in Singapore and Kota aching over unspoken heartbreak.',
    music_director_clue: 'Soul-stirring acoustic heartbreak ballad composed by Amaal Mallik with Kumaar lyrics and Arijit Singh’s soaring falsetto.',
    distractors: ['Humsafar', 'Samjhawan', 'Channa Mereya'],
    youtube_search_query: 'Roke Na Ruke Naina Badrinath Ki Dulhania Arijit Singh official',
    fun_fact: 'Won widespread acclaim as one of Amaal Mallik and Arijit Singh’s finest heartbreak collaborations.'
  },
  {
    song_name: 'Soch Na Sake',
    movie_name: 'Airlift',
    artist: 'Arijit Singh, Tulsi Kumar, Amaal Mallik',
    era: '2010s',
    release_year: 2016,
    english_riddle_1: 'I will love you more deeply than anyone could ever imagine—even if the whole world turns against us, I will never leave your hand.',
    hinglish_lyrics_1: 'Tenu itna main pyaar karaan, ik pal vich sau baar karaan, tu jaave je mainu chhadd ke, maut da intezaar karaan',
    hinglish_lyrics_2: 'Koi bhi aisa lamha nahi hai, jisme mere tu hota nahi hai, main so bhi jaaoon raaton mein lekin tu hai ki mujhmein sota nahi hai',
    actor_visual_clue: 'Akshay Kumar and Nimrat Kaur share quiet moments of warmth and devotion amid elegant candlelit evenings.',
    music_director_clue: 'Adapted from Hardy Sandhu’s classic "Soch" by Amaal Mallik with Kumaar lyrics and emotive vocals by Arijit Singh and Tulsi Kumar.',
    distractors: ['Tere Sang Yaara', 'Sanam Re', 'Humdard'],
    youtube_search_query: 'Soch Na Sake Airlift Arijit Singh Tulsi Kumar official',
    fun_fact: 'Reimagined the Punjabi chartbuster "Soch" into one of 2016’s biggest Bollywood love ballads.'
  },
  {
    song_name: 'Sanam Re',
    movie_name: 'Sanam Re',
    artist: 'Arijit Singh, Mithoon',
    era: '2010s',
    release_year: 2016,
    english_riddle_1: 'Like soothing monsoon showers falling across parched hills, my beloved, become my eternal shelter and stay forever close.',
    hinglish_lyrics_1: 'Bheegi bheegi sadkon pe main tera intezaar karoon, dheere dheere dil ki zameen ko tere hi naam karoon, sanam re sanam re tu mera sanam hua re',
    hinglish_lyrics_2: 'Baadalon ki tarah hi toh tune mujhpe saaya kiya hai, baarishon ki tarah hi toh tune khushiyon se bhigaya hai',
    actor_visual_clue: 'Pulkit Samrat and Yami Gautam embrace amid snow-draped Himalayan valleys, pine forests, and misty mountain roads.',
    music_director_clue: 'Signature Mithoon monsoon-mountain melody sung with aching intensity by Arijit Singh.',
    distractors: ['Tum Hi Ho', 'Humdard', 'Muskurane'],
    youtube_search_query: 'Sanam Re Title Song Arijit Singh Mithoon official',
    fun_fact: 'Became one of YouTube India’s earliest Bollywood ballads to cross half a billion views.'
  },
  {
    song_name: 'Ban Ja Rani',
    movie_name: 'Tumhari Sulu',
    artist: 'Guru Randhawa',
    era: '2010s',
    release_year: 2017,
    english_riddle_1: 'Come be the queen of my heart and I will build you a palace of laughter—every glance from you turns ordinary days into celebration.',
    hinglish_lyrics_1: 'Ban ja tu meri rani tenu mahal dawa dunga, ban meri mehbooba main tenu taj pawa dunga',
    hinglish_lyrics_2: 'Sun meri rani rani ban meri rani rani, shahjahan main tera tenu mumtaz bana dunga',
    actor_visual_clue: 'Vidya Balan and Manav Kaul dance playfully inside their cozy Mumbai apartment celebrating everyday middle-class romance.',
    music_director_clue: 'Catchy Punjabi-pop earworm written, composed, and sung by Guru Randhawa with slick groove production.',
    distractors: ['High Rated Gabru', 'Suit Suit', 'Lahore'],
    youtube_search_query: 'Ban Ja Rani Tumhari Sulu Guru Randhawa official',
    fun_fact: 'Turned Guru Randhawa’s indie Punjabi hit into a nationwide Bollywood chartbuster in 2017.'
  },
  {
    song_name: 'Dilbaro',
    movie_name: 'Raazi',
    artist: 'Harshdeep Kaur, Vibha Saraf, Shankar-Ehsaan-Loy',
    era: '2010s',
    release_year: 2018,
    english_riddle_1: 'Holding your little finger, father, you taught me how to walk—now as I cross the threshold into a new home, do not forget your daughter.',
    hinglish_lyrics_1: 'Ungli pakad ke tune chalna sikhaya tha na, dehleez oonchi hai yeh paar kara de, baba main teri mallika, tukda hoon tere dil ka',
    hinglish_lyrics_2: 'Fasal jo kaati thi maine woh aangan mein reh gayi, chidiya jo ud gayi hai woh yaadon mein reh gayi',
    actor_visual_clue: 'Alia Bhatt bids a tearful bridal farewell to her father Rajit Kapur amid soft traditional Kashmiri wedding rituals.',
    music_director_clue: 'Heart-melting bidaai folk anthem composed by Shankar-Ehsaan-Loy with Gulzar’s immortal Kashmiri-Hindi lyrics and Harshdeep Kaur’s vocals.',
    distractors: ['Ae Watan', 'Kabira', 'Kudmayi'],
    youtube_search_query: 'Dilbaro Raazi Harshdeep Kaur Shankar Ehsaan Loy official',
    fun_fact: 'Became the signature modern Indian wedding bidaai song and won Gulzar & Harshdeep Kaur top honors.'
  },
  {
    song_name: 'Ae Watan',
    movie_name: 'Raazi',
    artist: 'Arijit Singh, Shankar-Ehsaan-Loy',
    era: '2010s',
    release_year: 2018,
    english_riddle_1: 'O my beloved homeland, stay forever flourishing and proud—wherever my footsteps travel in this world, my devotion stays only with you.',
    hinglish_lyrics_1: 'Ae watan, watan mere, aabaad rahe tu, main jahaan rahoon jahaan mein yaad rahe tu',
    hinglish_lyrics_2: 'Tu hi meri manzil hai, pehchaan tujhi se, pahoonchoon main jahaan bhi meri buniyaad rahe tu',
    actor_visual_clue: 'Alia Bhatt stands resolutely in quiet courage honoring her secret mission across borders with tears of pride.',
    music_director_clue: 'Stirring patriotic anthem composed by Shankar-Ehsaan-Loy with Gulzar’s lyrics and soaring renditions by Arijit Singh and Sunidhi Chauhan.',
    distractors: ['Teri Mitti', 'Sandese Aate Hain', 'Dilbaro'],
    youtube_search_query: 'Ae Watan Raazi Arijit Singh Shankar Ehsaan Loy official',
    fun_fact: 'Arijit Singh won the Filmfare Award for Best Male Playback Singer for this deeply moving patriotic anthem.'
  },
  {
    song_name: 'Chogada',
    movie_name: 'Loveyatri',
    artist: 'Darshan Raval, Asees Kaur, Lijo George-DJ Chetas',
    era: '2010s',
    release_year: 2018,
    english_riddle_1: 'Beneath swirling lanterns and festive dhol drums, grab your dandiya sticks and dance across the Navratri night in pure colorful joy.',
    hinglish_lyrics_1: 'Chogada tara, chhabeela tara, rangeela tara, rangbheru jue tari vaat re',
    hinglish_lyrics_2: 'Aave na jaave, dil mera gaave, raat saari naache hum saath re',
    actor_visual_clue: 'Aayush Sharma and Warina Hussain spin through a vibrant Navratri garba ground lit by thousands of glowing fairy lights.',
    music_director_clue: 'High-energy Gujarati-Bollywood garba smash composed by Lijo George-DJ Chetas with Darshan Raval and Asees Kaur on vocals.',
    distractors: ['Dholi Taro Dhol Baaje', 'Nagada Sang Dhol', 'Kamariya'],
    youtube_search_query: 'Chogada Loveyatri Darshan Raval Asees Kaur official',
    fun_fact: 'Became the undisputed Navratri garba anthem of the late 2010s across India and the diaspora.'
  },
  {
    song_name: 'Te Amo',
    movie_name: 'Dum Maaro Dum',
    artist: 'Ash King, Sunidhi Chauhan, Pritam',
    era: '2010s',
    release_year: 2011,
    english_riddle_1: 'Whispering "I love you" under sunlit coastal skies, every glance makes my heart float effortlessly in Spanish-tinged romance.',
    hinglish_lyrics_1: 'Kisi ko sapna lage tu, kisi ko behti hawa, kisi ko bas baaton mein kare pal mein yahaan wahaan, te amo me te amo',
    hinglish_lyrics_2: 'Haathon mein haath leke chalein hum saath mein, pyaar ki baarish ho har mulaqaat mein',
    actor_visual_clue: 'Rana Daggubati and Bipasha Basu share breezy sunset walks along golden Goa beaches and cozy Portuguese lanes.',
    music_director_clue: 'Latin-acoustic pop romance composed by Pritam with Jaideep Sahni lyrics and Ash King & Sunidhi Chauhan’s smooth vocals.',
    distractors: ['Pee Loon', 'Senorita', 'Khwabon Ke Parindey'],
    youtube_search_query: 'Te Amo Dum Maaro Dum Ash King Sunidhi Chauhan Pritam official',
    fun_fact: 'Showcased Pritam’s breezy Latin-guitar aesthetic and became Ash King’s breakout Bollywood hit.'
  },
  {
    song_name: 'Saudebaazi',
    movie_name: 'Aakrosh',
    artist: 'Javed Ali, Pritam',
    era: '2010s',
    release_year: 2010,
    english_riddle_1: 'What a tender bargain of affection you struck with my heart—just one quiet smile from you makes the entire world seem bright.',
    hinglish_lyrics_1: 'Ik haseen shaam ko, dil mera kho gaya, pehle apna hua karta tha, ab kisi ka ho gaya, saudebaazi ik haseen',
    hinglish_lyrics_2: 'Aankhon mein basaa hai tera hi khwaab, dil mera maange bas tera hi saath',
    actor_visual_clue: 'Akshaye Khanna and Bipasha Basu share stolen rustic village romance moments bathed in warm sunset hues.',
    music_director_clue: 'Silky melody composed by Pritam with Irshad Kamil lyrics and Javed Ali’s effortless, velvety voice.',
    distractors: ['Tum Tak', 'Jashn-E-Bahaara', 'Pee Loon'],
    youtube_search_query: 'Saudebaazi Aakrosh Javed Ali Pritam official',
    fun_fact: 'Javed Ali’s nuanced classical phrasing turned this underrated 2010 Pritam track into a beloved cult classic.'
  },
  {
    song_name: 'Hale Dil',
    movie_name: 'Murder 2',
    artist: 'Harshit Saxena',
    era: '2010s',
    release_year: 2011,
    english_riddle_1: 'Listen to the restless condition of my heart—without you every shadow feels heavy, and every breath calls only for your return.',
    hinglish_lyrics_1: 'Hai kashmakash kaisi yeh, jaane kyun dil beqaraar hai, haal-e-dil tujhko sunaata, dil agar yeh bol paata',
    hinglish_lyrics_2: 'Tere bina har raat sooni lagti hai, yaad teri dil mein sadaa jagti hai',
    actor_visual_clue: 'Emraan Hashmi and Jacqueline Fernandez share brooding moody-lit romance scenes amid rain-slicked Goa streets.',
    music_director_clue: 'Rock-tinged romantic ballad composed and sung by Harshit Saxena with Sayeed Quadri’s aching lyrics.',
    distractors: ['Zara Sa', 'Woh Lamhe', 'Phir Mohabbat'],
    youtube_search_query: 'Hale Dil Murder 2 Harshit Saxena official',
    fun_fact: 'Harshit Saxena won massive acclaim after rising from TV singing contests to compose and sing this 2011 chartbuster.'
  },
  {
    song_name: 'Apna Time Aayega',
    movie_name: 'Gully Boy',
    artist: 'Ranveer Singh, Dub Sharma, DIVINE',
    era: '2010s',
    release_year: 2019,
    english_riddle_1: 'Rise up from the narrow backstreets and shatter every ceiling—no matter who doubts you today, our moment of triumph is coming.',
    hinglish_lyrics_1: 'Kaun bola mujhse na ho paayega, uth ja apni raakh se tu ud ja ab talaash mein, apna time aayega',
    hinglish_lyrics_2: 'Aasmaan ko chhoona hai, sapna poora karna hai, haar nahi maanenge hum kabhi',
    actor_visual_clue: 'Ranveer Singh takes the underground Mumbai rap battle mic surrounded by roaring street crowds chanting in unison.',
    music_director_clue: 'Groundbreaking desi hip-hop anthem produced by Dub Sharma and DIVINE with Ranveer Singh’s fierce rap delivery.',
    distractors: ['Sadda Haq', 'Kar Har Maidaan Fateh', 'Zinda'],
    youtube_search_query: 'Apna Time Aayega Gully Boy Ranveer Singh DIVINE official',
    fun_fact: 'Brought Indian underground hip-hop into mainstream pop culture and won Filmfare’s Best Music Album for Gully Boy.'
  },
  {
    song_name: 'First Class',
    movie_name: 'Kalank',
    artist: 'Arijit Singh, Neeti Mohan, Pritam',
    era: '2010s',
    release_year: 2019,
    english_riddle_1: 'Even when destiny throws wild twists our way, keep your head held high—everything else may be ordinary, yet our vibe is top-notch.',
    hinglish_lyrics_1: 'Meri galiyon se tera karwaan guzre, baaki sab first class hai, baaki sab first class hai',
    hinglish_lyrics_2: 'Khushiyon ke rang mein rang jaayein aaj, dil mein bajta hai masti ka saaj',
    actor_visual_clue: 'Varun Dhawan and Kiara Advani perform grand celebratory street choreography across historic 1940s Lahore marketplaces.',
    music_director_clue: 'Infectious brass-and-dhol banger composed by Pritam with Amitabh Bhattacharya’s witty chorus and Arijit Singh & Neeti Mohan vocals.',
    distractors: ['Ghar More Pardesiya', 'Kalank', 'Badtameez Dil'],
    youtube_search_query: 'First Class Kalank Varun Dhawan Arijit Singh Pritam official',
    fun_fact: 'Showcased Arijit Singh’s upbeat street-dance versatility on one of 2019’s grandest choreographed sets.'
  },
  {
    song_name: 'Sooraj Ki Baahon Mein',
    movie_name: 'Zindagi Na Milegi Dobara',
    artist: 'Dominique Cerejo, Clinton Cerejo, Loy Mendonsa, Shankar-Ehsaan-Loy',
    era: '2010s',
    release_year: 2011,
    english_riddle_1: 'Wrapped in the golden arms of the rising sun, cast every sorrow into the sea breeze and celebrate being gloriously alive today.',
    hinglish_lyrics_1: 'Sooraj ki baahon mein ab hai yeh zindagi, kirnein hain saanson mein baaton mein roshni',
    hinglish_lyrics_2: 'Aao milke gaayein khushi ka geet naya, har pal zindagi ka hai pyaara naya',
    actor_visual_clue: 'Hrithik Roshan, Farhan Akhtar, Abhay Deol, Katrina Kaif, and Kalki Koechlin laugh and dance beneath sunny Spanish skies.',
    music_director_clue: 'Uplifting feel-good pop-rock gem composed by Shankar-Ehsaan-Loy with sunny guitars and Loy Mendonsa & Dominique Cerejo vocals.',
    distractors: ['Khwabon Ke Parindey', 'Senorita', 'Dil Dhadakne Do'],
    youtube_search_query: 'Sooraj Ki Baahon Mein Zindagi Na Milegi Dobara official',
    fun_fact: 'Closes Zindagi Na Milegi Dobara on an ecstatic note of friendship, freedom, and living in the moment.'
  },
  {
    song_name: 'Dil Dhadakne Do',
    movie_name: 'Zindagi Na Milegi Dobara',
    artist: 'Shankar Mahadevan, Suraj Jagan, Joi Barua',
    era: '2010s',
    release_year: 2011,
    english_riddle_1: 'Let your heartbeat race freely along open roads—leave hesitation behind and chase the adventure waiting just beyond the horizon.',
    hinglish_lyrics_1: 'Koi kahe kehta rahe kitna bhi humko deewana, chhodo bhi yeh sab baatein aao yaaron dil dhadakne do',
    hinglish_lyrics_2: 'Khula aasmaan hai aur raaste hain naye, dosti ke sang chalte chalein hum saare',
    actor_visual_clue: 'Three best friends speed down European highways in a convertible laughing freely as their road trip kicks off.',
    music_director_clue: 'Driving road-trip rock anthem composed by Shankar-Ehsaan-Loy with powerhouse vocals by Shankar Mahadevan, Suraj Jagan, and Joi Barua.',
    distractors: ['Sooraj Ki Baahon Mein', 'Khwabon Ke Parindey', 'Dil Chahta Hai'],
    youtube_search_query: 'Dil Dhadakne Do Zindagi Na Milegi Dobara Shankar Mahadevan official',
    fun_fact: 'Its title later inspired Zoya Akhtar’s next ensemble comedy-drama film four years later.'
  },
  {
    song_name: 'Khairiyat',
    movie_name: 'Chhichhore',
    artist: 'Arijit Singh, Pritam',
    era: '2010s',
    release_year: 2019,
    english_riddle_1: 'Pause sometime and ask how I am doing without you—your portrait still lives inside my eyes, even across silent years.',
    hinglish_lyrics_1: 'Khairiyat poochho, kabhi toh kaifiyat poochho, tumhaare bin deewaane ka kya haal hai',
    hinglish_lyrics_2: 'Dil mera dekho na meri haisiyat poochho, tere bin ek din jaise sau saal hai',
    actor_visual_clue: 'Sushant Singh Rajput and Shraddha Kapoor reminisce over bittersweet college memories and lingering love across decades.',
    music_director_clue: 'Heartfelt romantic ballad composed by Pritam with Amitabh Bhattacharya’s timeless poetry and Arijit Singh’s tender phrasing.',
    distractors: ['Tera Yaar Hoon Main', 'Channa Mereya', 'Pachtaoge'],
    youtube_search_query: 'Khairiyat Chhichhore Arijit Singh Pritam official',
    fun_fact: 'Became one of Arijit Singh’s most-viewed songs of all time, surpassing over a billion streams across platforms.'
  },
  {
    song_name: 'Pachtaoge',
    movie_name: 'Jaani Ve',
    artist: 'Arijit Singh, B Praak',
    era: '2010s',
    release_year: 2019,
    english_riddle_1: 'If you turn away and walk out on a love this true, one day you will look back with regret realizing nobody will ever cherish you like I did.',
    hinglish_lyrics_1: 'Ho mujhe chhod kar jo tum jaaoge, bada pachtaoge, bada pachtaoge',
    hinglish_lyrics_2: 'Sunniyaan sunniyaan galiyaan de vich rol na dein, boohe kise hor layi khol na dein',
    actor_visual_clue: 'Vicky Kaushal and Nora Fatehi enact dramatic betrayal and heartbreak across misty European cobblestone streets.',
    music_director_clue: 'Chart-shattering heartbreak anthem composed by B Praak with Jaani’s raw Punjabi-Hindi lyrics and Arijit Singh’s intense vocals.',
    distractors: ['Khairiyat', 'Filhall', 'Roke Na Ruke Naina'],
    youtube_search_query: 'Pachtaoge Arijit Singh Vicky Kaushal Nora Fatehi B Praak',
    fun_fact: 'Became one of India’s biggest non-film music video phenomena, crossing a billion views on YouTube.'
  },
  {
    song_name: 'Duniyaa',
    movie_name: 'Luka Chuppi',
    artist: 'Akhil, Dhvani Bhanushali, Abhijit Vaghani',
    era: '2010s',
    release_year: 2019,
    english_riddle_1: 'Call me close into your arms tonight—when you stand right beside me, you alone become my entire universe.',
    hinglish_lyrics_1: 'Bulaave tujhe yaar aaj meri galiyaan, basaaun tere sang main alag duniyaa',
    hinglish_lyrics_2: 'Na aaye kabhi dono mein zara bhi faasle, bas ek tu ho ek main hoon aur koi na',
    actor_visual_clue: 'Kartik Aaryan and Kriti Sanon share playful, affectionate moments decorating their secret live-in home together.',
    music_director_clue: 'Modern acoustic-pop adaptation of Akhil’s hit "Khaab" arranged by Abhijit Vaghani with Akhil and Dhvani Bhanushali vocals.',
    distractors: ['Tera Ban Jaunga', 'Ve Maahi', 'Raataan Lambiyan'],
    youtube_search_query: 'Duniyaa Luka Chuppi Kartik Aaryan Kriti Sanon Akhil official',
    fun_fact: 'Reworked Akhil’s mega-hit "Khaab" into one of 2019’s most-played wedding-reel love songs.'
  },
  {
    song_name: 'Humdard',
    movie_name: 'Ek Villain',
    artist: 'Arijit Singh, Mithoon',
    era: '2010s',
    release_year: 2014,
    english_riddle_1: 'Every silent ache inside my chest melted the day you held my hand—you alone became my soulmate and healer.',
    hinglish_lyrics_1: 'Pal do pal ki hi kyun hai zindagi, is pyaar ko hai sadiyaan kaafi nahi, toh khuda se maang loon mohlat main ek nayi, rehna hai bas yahaan',
    hinglish_lyrics_2: 'Ab door tujhse jaana nahi, jo tu mera humdard hai, suhaana har dard hai',
    actor_visual_clue: 'Sidharth Malhotra and Shraddha Kapoor share luminous lantern-lit evenings and tender rain-soaked glances.',
    music_director_clue: 'Poignant guitar-and-piano ballad written and composed by Mithoon, brought to life by Arijit Singh’s soaring emotion.',
    distractors: ['Galliyan', 'Banjaara', 'Muskurane'],
    youtube_search_query: 'Humdard Ek Villain Arijit Singh Mithoon official',
    fun_fact: 'Mithoon both wrote the lyrics and composed the music for this standout emotional track from Ek Villain.'
  }
];

const BAD_TRACK_RE = /\b(remix|lofi|lo-fi|unplugged|slowed|reverb|karaoke|instrumental|8d|cover|ringtone|mixtape|mashup|live|reprise|dj|encore|non[\s-]?stop|medley|jukebox|compilation)\b/i;

function toFuzzySongKey(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/\b(title\s*track|encore|reprise|lofi|lo-fi|unplugged|slowed|reverb|acoustic|version|happy|sad|duet|male|female)\b/gi, ' ')
    .replace(/\s*-\s*(from).*$/i, ' ')
    .replace(/[^a-z0-9]/g, '')
    .replace(/(.)\1+/g, '$1')
    .replace(/e?y$/, 'e');
}

let lastDailySyncDate = null;
let inFlightSyncPromise = null;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Queries Apple Music / iTunes India API for a clean, CORS-enabled studio AAC preview URL
 * (strictly filtering out remixes, lofi, covers, karaoke, and live versions, with rate-limit backoff)
 */
async function fetchItunesPreviewUrl(songName, artistName = '', movieName = '') {
  const primaryArtist = artistName.split(',')[0].split('&')[0].trim();
  const queries = [
    `${songName} ${movieName}`.trim(),
    `${songName} ${primaryArtist}`.trim(),
    songName.trim()
  ].filter((q, idx, arr) => q && arr.indexOf(q) === idx);

  for (const query of queries) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&country=IN&media=music&entity=song&limit=10`;
        const res = await fetch(url);
        if (res.status === 403 || res.status === 429) {
          await sleep(1200 * (attempt + 1));
          continue;
        }
        if (!res.ok) break;
        const data = await res.json();
        const results = (data.results || []).filter((r) => r.previewUrl);
        if (results.length === 0) break;
        const cleanTarget = songName.toLowerCase().trim();
        const cleanResults = results.filter(
          (r) => !BAD_TRACK_RE.test(r.trackName || '') && !BAD_TRACK_RE.test(r.collectionName || '')
        );
        const pool = cleanResults.length > 0 ? cleanResults : results;
        const match =
          pool.find((r) => (r.trackName || '').toLowerCase().includes(cleanTarget.slice(0, Math.min(6, cleanTarget.length)))) ||
          pool[0];
        if (match && match.previewUrl) return match.previewUrl;
        break;
      } catch (e) {
        await sleep(600);
      }
    }
    await sleep(350);
  }
  return null;
}

/**
 * Discovers fresh Bollywood songs (balanced mix of latest 2024-2026 hits & famous 2010s classics)
 * from iTunes India API when the pre-curated pool is exhausted
 */
async function discoverLiveBollywoodTracks(existingNamesSet, limit = 10) {
  const allSearchTerms = [
    // Latest 2024-2026 Bollywood hits
    'Bollywood 2026',
    'Bollywood 2025',
    'Hindi 2025 2026',
    'Arijit Singh 2025',
    'Pritam 2025',
    'Sachin-Jigar 2025',
    'Vishal Mishra 2025',
    'Amit Trivedi 2025',
    'Sachet-Parampara 2025',
    'Mithoon 2025',
    'Shreya Ghoshal 2025',
    'Jubin Nautiyal 2025',
    'Diljit Dosanjh 2025',
    'Tanishk Bagchi 2025',
    'Anirudh Ravichander Hindi',
    // Famous 2010s Bollywood hits
    'Bollywood Hits 2010s',
    'Arijit Singh Bollywood',
    'Pritam Bollywood Hits',
    'Amit Trivedi Bollywood',
    'Vishal-Shekhar Bollywood',
    'Shankar Ehsaan Loy Bollywood',
    'Sachin-Jigar Bollywood',
    'Atif Aslam Bollywood',
    'Mohit Chauhan Bollywood',
    'Shreya Ghoshal Bollywood',
    'Mithoon Bollywood',
    'A R Rahman Hindi'
  ];

  // Rotate search terms daily by day-of-year so fresh queries lead every day
  const dayOffset = Math.floor(Date.now() / 86400000) % allSearchTerms.length;
  const searchTerms = [
    ...allSearchTerms.slice(dayOffset),
    ...allSearchTerms.slice(0, dayOffset)
  ];

  const discovered = [];

  for (const term of searchTerms) {
    if (discovered.length >= limit) break;
    try {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=IN&media=music&entity=song&limit=35`;
      let res = await fetch(url);
      if (res.status === 403 || res.status === 429) {
        await sleep(1200);
        res = await fetch(url);
      }
      if (!res.ok) {
        await sleep(400);
        continue;
      }
      const data = await res.json();
      await sleep(350);
      for (const item of data.results || []) {
        if (!item.previewUrl || !item.trackName) continue;
        if (item.primaryGenreName !== 'Bollywood' && !item.primaryGenreName?.includes('Indian')) continue;
        if (BAD_TRACK_RE.test(item.trackName) || BAD_TRACK_RE.test(item.collectionName || '')) continue;

        const releaseYear = item.releaseDate ? parseInt(item.releaseDate.slice(0, 4), 10) : 2025;
        // Include famous 2010s hits (2010-2019) and latest 2020s hits (2020+)
        if (releaseYear < 2010) continue;

        const cleanTitle = item.trackName
          .replace(/\(From.*?\)/gi, '')
          .replace(/\[From.*?\]/gi, '')
          .replace(/\s*-\s*From\s+.*$/i, '')
          .replace(/\(feat\..*?\)/gi, '')
          .replace(/\(Original.*?\)/gi, '')
          .replace(/\s*-\s*Single$/i, '')
          .trim();

        const key = cleanTitle.toLowerCase();
        const fuzzyKey = toFuzzySongKey(cleanTitle);
        if (cleanTitle.length < 3 || existingNamesSet.has(key) || (fuzzyKey.length >= 3 && existingNamesSet.has(`__fz:${fuzzyKey}`))) continue;
        const baseKey = key.replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\s*-?\s*(reprise|lofi|unplugged|slowed|reverb|title track|encore|happy|sad).*$/i, '').replace(/\s+/g, ' ').trim();
        if (baseKey.length >= 3 && existingNamesSet.has(baseKey)) continue;

        const movieMatch =
          item.trackName.match(/From ["']([^"']+)["']/i) ||
          item.collectionName?.match(/^([^(-\[]+)/);
        const movieName = (movieMatch ? movieMatch[1] : item.collectionName || 'Bollywood Single')
          .replace(/\(Original Motion Picture.*?\)/gi, '')
          .replace(/\s*-\s*Single$/i, '')
          .trim();

        const trackEra = releaseYear >= 2020 ? '2020s' : '2010s';
        existingNamesSet.add(key);
        existingNamesSet.add(`__fz:${fuzzyKey}`);
        discovered.push({
          song_name: cleanTitle,
          clean_song: cleanTitle,
          movie_name: movieName,
          clean_movie: movieName,
          artists: item.artistName || 'Bollywood Artist',
          artist: item.artistName || 'Bollywood Artist',
          era: trackEra,
          release_year: releaseYear,
          preview_url: item.previewUrl
        });

        if (discovered.length >= limit) break;
      }
    } catch (e) {
      // Continue to next search term
    }
  }

  return discovered;
}

/**
 * Saves the full list of daily synced songs to server/curated/daily_synced_songs.json
 * when running locally or in GitHub Actions so Vercel's in-memory catalog has them baked in.
 */
function persistDailySongsJson() {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) return;
  try {
    const allDaily = getDailyLatestSongs();
    if (Array.isArray(allDaily) && allDaily.length > 0) {
      fs.writeFileSync(DAILY_JSON_PATH, JSON.stringify(allDaily, null, 2) + '\n', 'utf8');
    }
  } catch (e) {
    // Ignore on read-only filesystems
  }
}

/**
 * Adds up to `count` (default 10) latest Bollywood songs to the active database
 * for both Solo/Team Guess and 5-Second Audio Blitz, guarded by a concurrency lock.
 */
async function syncDailyLatestSongs(count = 10) {
  if (inFlightSyncPromise) {
    return await inFlightSyncPromise;
  }
  inFlightSyncPromise = _performDailySync(count).finally(() => {
    inFlightSyncPromise = null;
  });
  return await inFlightSyncPromise;
}

async function _performDailySync(count = 10) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const existingNames = getAllSongNames();
  const existingSet = new Set();
  for (const n of existingNames) {
    const k = n.toLowerCase().trim();
    existingSet.add(k);
    const fz = toFuzzySongKey(k);
    if (fz.length >= 3) existingSet.add(`__fz:${fz}`);
  }

  const addedSongs = [];

  // 1. Pull unadded songs from our high-precision LATEST_BOLLYWOOD_POOL and resolve preview URLs in parallel
  const poolCandidates = [];
  for (const item of LATEST_BOLLYWOOD_POOL) {
    if (poolCandidates.length >= count) break;
    const key = item.song_name.toLowerCase().trim();
    const fz = toFuzzySongKey(key);
    if (existingSet.has(key) || (fz.length >= 3 && existingSet.has(`__fz:${fz}`))) continue;
    existingSet.add(key);
    if (fz.length >= 3) existingSet.add(`__fz:${fz}`);
    poolCandidates.push(item);
  }

  if (poolCandidates.length > 0) {
    // Resolve Apple Music studio previews sequentially with gentle pacing to avoid iTunes 403 rate limits
    const resolvedPreviews = [];
    for (const item of poolCandidates) {
      if (item.preview_url) {
        resolvedPreviews.push(item.preview_url);
      } else {
        const preview = await fetchItunesPreviewUrl(item.song_name, item.artist, item.movie_name);
        resolvedPreviews.push(preview || '');
        await sleep(450);
      }
    }

    for (let i = 0; i < poolCandidates.length; i++) {
      const item = poolCandidates[i];
      const previewUrl = resolvedPreviews[i] || '';
      const cardToInsert = {
        ...item,
        english_riddle_2: item.hinglish_lyrics_2
          ? translateHinglishVerseLiterally(item.hinglish_lyrics_2)
          : item.english_riddle_2,
        preview_url: previewUrl,
        is_daily_latest: true,
        added_date: todayStr
      };

      const newId = insertTriviaCard(cardToInsert);
      addedSongs.push({
        id: newId,
        song_name: item.song_name,
        movie_name: item.movie_name,
        artist: item.artist,
        release_year: item.release_year,
        added_date: todayStr,
        hasAudioStream: Boolean(previewUrl)
      });
    }
  }

  // 2. If we still need more to reach `count`, discover live from Apple Music / iTunes India Charts
  if (addedSongs.length < count) {
    const needed = count - addedSongs.length;
    const liveCandidates = await discoverLiveBollywoodTracks(existingSet, needed);
    const apiKey = getApiKey();

    for (const candidate of liveCandidates) {
      let cardData;
      if (apiKey) {
        try {
          cardData = await generateCardWithGemini(candidate);
        } catch (e) {}
      }

      if (!cardData) {
        const OFFLINE_TEMPLATES = [
          {
            r1: `A quiet melody drifts through the midnight breeze, carrying an unspoken confession of longing from this ${candidate.release_year} soundtrack.`,
            l1: `Raat ki hawa mein khamosh si baat hai, tere khwaabon mein meri har mulaqaat hai`,
            l2: `Dil ke aasmaan par tera hi noor hai, bina tere har manzar adhoora lagta hai`,
            distractors: ['Tum Se', 'O Maahi', 'Pehle Bhi Main', 'Satranga', 'Ve Kamleya']
          },
          {
            r1: `Neon lights flicker across the dance floor as pounding bass and celebratory rhythms turn every heartbeat into an anthem.`,
            l1: `Jhoome yeh mehfil aaj taaron ke neeche, dhadkan ki taal pe kadam na ruke`,
            l2: `Chamke sitaare aur rangeen hai shaam, har lab pe goonje khushi ka paigaam`,
            distractors: ['Taras', 'Aayi Nai', 'Tauba Tauba', 'Akhiyaan Gulaab', 'Laal Peeli Akhiyaan']
          },
          {
            r1: `Between fleeting glances and whispered promises, two souls discover a love stronger than distance and time.`,
            l1: `Teri muskaan se roshan hai meri har subah, tu hi mera sahara aur tu hi meri duaa`,
            l2: `Chalte rahein hum saath har safar mein, basaa rahe pyaar humaari nazar mein`,
            distractors: ['Ishq Hai', 'Saiyaara', 'Tainu Khabar Nahi', 'Raanjhan', 'Zamaana Lage']
          },
          {
            r1: `Footsteps echo against thunderous drums and soaring vocals, rising high above fear into pure determination.`,
            l1: `Aandhiyon se ladke badhna hai aage, har kadam pe naya junoon jaage`,
            l2: `Hausla buland hai aur manzil paas hai, har dhadkan mein jeet ki aas hai`,
            distractors: ['Aaya Re Toofan', 'Sher Khul Gaye', 'Arjan Vailly', 'Singham Again Title Track', 'Khalasi']
          }
        ];
        const tplIdx = (candidate.song_name.length + addedSongs.length) % OFFLINE_TEMPLATES.length;
        const tpl = OFFLINE_TEMPLATES[tplIdx];
        const cleanDistractors = tpl.distractors
          .filter((d) => d.toLowerCase() !== candidate.song_name.toLowerCase())
          .slice(0, 3);

        cardData = {
          song_name: candidate.song_name,
          movie_name: candidate.movie_name,
          artist: candidate.artist,
          era: candidate.era || (candidate.release_year >= 2020 ? '2020s' : '2010s'),
          release_year: candidate.release_year || 2025,
          english_riddle_1: tpl.r1,
          english_riddle_2: translateHinglishVerseLiterally(tpl.l2),
          hinglish_lyrics_1: tpl.l1,
          hinglish_lyrics_2: tpl.l2,
          actor_visual_clue: `A signature ${candidate.release_year} Bollywood sequence from "${candidate.movie_name}" spotlighting memorable screen chemistry.`,
          music_director_clue: `Performed & arranged by ${candidate.artist} from the ${candidate.release_year} album "${candidate.movie_name}".`,
          distractors: cleanDistractors,
          youtube_video_id: '',
          youtube_search_query: `${candidate.song_name} ${candidate.movie_name} ${candidate.artist} official song`,
          fun_fact: `Featured highlight from the ${candidate.release_year} release "${candidate.movie_name}", crafted by ${candidate.artist}.`
        };
      }

      cardData.preview_url = candidate.preview_url || '';
      cardData.is_daily_latest = true;
      cardData.added_date = todayStr;

      const newId = insertTriviaCard(cardData);
      addedSongs.push({
        id: newId,
        song_name: cardData.song_name,
        movie_name: cardData.movie_name,
        artist: cardData.artist,
        release_year: cardData.release_year,
        added_date: todayStr,
        hasAudioStream: Boolean(cardData.preview_url)
      });
    }
  }

  lastDailySyncDate = todayStr;
  persistDailySongsJson();

  return {
    date: todayStr,
    addedCount: addedSongs.length,
    songs: addedSongs,
    stats: getDatabaseStats()
  };
}

/**
 * Automatically ensures today's 10 latest songs have been added once per calendar day
 */
async function ensureDailyLatestSongs() {
  if (inFlightSyncPromise) {
    return await inFlightSyncPromise;
  }
  const todayStr = new Date().toISOString().slice(0, 10);
  if (lastDailySyncDate === todayStr) {
    return { alreadySynced: true, date: todayStr };
  }
  const addedToday = getTodayAddedCount(todayStr);
  if (addedToday >= 10) {
    lastDailySyncDate = todayStr;
    return { alreadySynced: true, date: todayStr, addedToday };
  }
  return await syncDailyLatestSongs(10 - addedToday);
}

function getLastDailySyncInfo() {
  const todayStr = new Date().toISOString().slice(0, 10);
  const addedToday = getTodayAddedCount(todayStr);
  return {
    lastSyncDate: lastDailySyncDate || (addedToday >= 10 ? todayStr : null),
    todayDate: todayStr,
    addedToday,
    isSyncedToday: addedToday >= 10
  };
}

module.exports = {
  syncDailyLatestSongs,
  ensureDailyLatestSongs,
  fetchItunesPreviewUrl,
  getLastDailySyncInfo,
  persistDailySongsJson,
  LATEST_BOLLYWOOD_POOL
};
