import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const AUDIO_ROOT = path.join(ROOT, 'audio');
const TMP_ROOT = path.join(ROOT, 'tools/audio/.tmp');
const CACHE_ROOT = path.join(ROOT, 'tools/audio/.cache');
const PREVIEW_ROOT = path.join(ROOT, 'tools/audio/preview');
const PREVIEW = process.argv.includes('--preview');
const FORCE = process.argv.includes('--force');
const PREVIEW_IDS = new Set([1506, 1152, 1849]);
// Fixed English sentence voices. Do not swap these when adding sentences.
const KOKORO_VOICES = {
  'en-us-m': { voice: 'am_adam', lang: 'en-us' },
  'en-us-f': { voice: 'af_heart', lang: 'en-us' },
  'en-us-f2': { voice: 'af_bella', lang: 'en-us' },
  'en-gb-m': { voice: 'bm_lewis', lang: 'en-gb' },
  'en-gb-f': { voice: 'bf_emma', lang: 'en-gb' },
  'en-gb-f2': { voice: 'bf_isabella', lang: 'en-gb' }
};
const VOICES = {
  'en-us-m': 'en-US-AndrewNeural',
  'en-us-f': 'en-US-JennyNeural',
  'en-us-f2': 'en-US-AriaNeural',
  'en-gb-m': 'en-GB-RyanNeural',
  'en-gb-f': 'en-GB-SoniaNeural',
  'en-gb-f2': 'en-GB-LibbyNeural',
  'zh-m': 'zh-CN-YunyangNeural',
  'zh-f': 'zh-CN-XiaoxuanNeural',
  'zh-f2': 'zh-CN-XiaoxiaoNeural'
};

function speakerRole(sentence) {
  const text = sentence.text || '';
  const cn = sentence.cn || '';
  const match = text.match(/^\s*([ABC])\s*[:：]/) || cn.match(/^\s*([ABC])\s*[:：]/);
  return match ? match[1] : 'B';
}

function voiceFor(lang, sentence) {
  const role = speakerRole(sentence);
  if (role === 'A') return `${lang}-m`;
  if (role === 'C') return `${lang}-f2`;
  return `${lang}-f`;
}

const limitArg = process.argv.indexOf('--limit');
const LIMIT = limitArg >= 0 ? Number(process.argv[limitArg + 1]) : Infinity;
const topicArg = process.argv.indexOf('--topic');
const TOPIC = topicArg >= 0 ? process.argv[topicArg + 1] : '';

function loadSentences() {
  const src = fs.readFileSync(path.join(ROOT, 'js/data.js'), 'utf8');
  const marker = 'const SENTENCES = ';
  const code = `globalThis.SENTENCES = ${src.slice(src.indexOf(marker) + marker.length)}`;
  const run = new Function(code);
  run();
  return globalThis.SENTENCES;
}

function letterName(letter, variant) {
  const names = {
    a: 'ay', b: 'bee', c: 'see', d: 'dee', e: 'ee', f: 'ef', g: 'gee', h: 'aitch',
    i: 'eye', j: 'jay', k: 'kay', l: 'el', m: 'em', n: 'en', o: 'oh', p: 'pee',
    q: 'cue', r: 'ar', s: 'ess', t: 'tee', u: 'you', v: 'vee', w: 'double you',
    x: 'ex', y: 'why', z: variant === 'uk' ? 'zed' : 'zee'
  };
  return names[(letter || '').toLowerCase()] || letter;
}

function normalizeJoinedLetterSpeech(text, variant) {
  return (text || '').replace(/\b(?:[A-Za-z]\s*&\s*)+[A-Za-z]\b/g, match => {
    const letters = match.match(/[A-Za-z]/g) || [];
    return letters.map(letter => letterName(letter, variant)).join(' and ');
  });
}

function buildClearEnglishSpeechText(text) {
  return (text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/([,;:])\s*/g, '$1 ')
    .replace(/([.!?])\s*/g, '$1 ')
    // Dashes used as punctuation become a comma. A hyphen inside a word
    // (on-boarding, co-workers, twenty-five) stays, so it is not read as two words.
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s+-\s+/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function speechTokens(text) {
  return (text || '').match(/[A-Za-z]+(?:['’-]?[A-Za-z]+)*|[.,!?;:]/g) || [];
}

function readWav(file) {
  const buf = fs.readFileSync(file);
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error(`not a wav: ${file}`);
  }
  let offset = 12;
  let channels = 1;
  let sampleRate = 24000;
  let bits = 16;
  let dataStart = 0;
  let dataSize = 0;
  while (offset + 8 <= buf.length) {
    const id = buf.toString('ascii', offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (id === 'fmt ') {
      channels = buf.readUInt16LE(body + 2);
      sampleRate = buf.readUInt32LE(body + 4);
      bits = buf.readUInt16LE(body + 14);
    } else if (id === 'data') {
      dataStart = body;
      dataSize = size;
      break;
    }
    offset = body + size + (size % 2);
  }
  if (!dataStart) throw new Error(`wav has no data: ${file}`);
  if (bits !== 16) throw new Error(`expected 16-bit wav, got ${bits}`);
  const interleaved = new Int16Array(Math.floor(dataSize / 2));
  for (let i = 0; i < interleaved.length; i += 1) {
    interleaved[i] = buf.readInt16LE(dataStart + i * 2);
  }
  if (channels <= 1) return { sampleRate, samples: interleaved };
  const mono = new Int16Array(Math.floor(interleaved.length / channels));
  for (let i = 0; i < mono.length; i += 1) mono[i] = interleaved[i * channels];
  return { sampleRate, samples: mono };
}

function writeWav(file, sampleRate, samples) {
  const dataSize = samples.length * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples.length; i += 1) buf.writeInt16LE(samples[i], 44 + i * 2);
  fs.writeFileSync(file, buf);
}

// Drop the silence the engine pads onto an isolated word. Keep a short tail so a
// final stop burst (the /d/ in "need") is not clipped. No extra gap is added.
function trimWord(samples, sampleRate) {
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const amp = Math.abs(samples[i]);
    if (amp > peak) peak = amp;
  }
  if (peak < 200) return samples;
  const threshold = Math.max(220, peak * 0.018);
  let first = 0;
  let last = samples.length - 1;
  while (first < samples.length && Math.abs(samples[first]) < threshold) first += 1;
  while (last > first && Math.abs(samples[last]) < threshold) last -= 1;
  const pre = Math.round(sampleRate * 0.008);
  const post = Math.round(sampleRate * 0.03);
  const start = Math.max(0, first - pre);
  const end = Math.min(samples.length, last + 1 + post);
  return samples.subarray(start, end);
}

function wordKey(token) {
  return String(token || '').toLowerCase().replace(/[^a-z']/g, '');
}

function nextWordKey(tokens, index) {
  for (let i = index + 1; i < tokens.length; i += 1) {
    const key = wordKey(tokens[i]);
    if (key) return key;
  }
  return '';
}

// Only a final stop is grafted, and only the release burst — never the whole word.
// Replacing the word drags its citation-form ending into the next word.
function needsRelease(token, nextKey) {
  const key = wordKey(token);
  if (!key || !nextKey || 'aeiou'.includes(nextKey[0])) return false;
  return /[pbtdkg]$/.test(key);
}

// The last peak after a dip is the stop burst (/d/ in an isolated "read").
// The vowel in front of it stays in the sentence, so the ending does not stutter.
function releaseBurst(samples, sampleRate) {
  const frame = Math.max(1, Math.round(sampleRate * 0.01));
  const peaks = [];
  for (let i = 0; i < samples.length; i += frame) {
    let peak = 0;
    const end = Math.min(samples.length, i + frame);
    for (let k = i; k < end; k += 1) {
      const amp = Math.abs(samples[k]);
      if (amp > peak) peak = amp;
    }
    peaks.push({ i, peak });
  }
  let global = 0;
  for (const item of peaks) if (item.peak > global) global = item.peak;
  if (global < 1000) return null;
  const fromFrame = Math.floor(peaks.length * 0.55);
  let best = -1;
  for (let n = peaks.length - 1; n > fromFrame; n -= 1) {
    if (peaks[n].peak >= global * 0.1 && peaks[n - 1].peak < peaks[n].peak * 0.5) {
      best = n;
      break;
    }
  }
  if (best < 0) return null;
  const from = Math.max(0, peaks[best].i - Math.round(sampleRate * 0.01));
  const to = Math.min(samples.length, peaks[best].i + Math.round(sampleRate * 0.035));
  if (to - from < Math.round(sampleRate * 0.02) || to - from > Math.round(sampleRate * 0.07)) return null;
  return samples.subarray(from, to);
}

function mixBurst(sentence, sampleRate, boundaryEnd, burst) {
  const lead = Math.round(sampleRate * 0.008);
  const start = Math.max(0, boundaryEnd - lead);
  const fade = Math.max(1, Math.round(sampleRate * 0.006));
  for (let i = 0; i < burst.length && start + i < sentence.length; i += 1) {
    const gainIn = Math.min(1, (i + 1) / fade);
    const gainOut = Math.min(1, (burst.length - i) / fade);
    const gain = gainIn * gainOut;
    const mixed = sentence[start + i] * (1 - gain * 0.75) + burst[i] * gain;
    const clipped = Math.max(-32767, Math.min(32767, Math.round(mixed)));
    sentence[start + i] = clipped;
  }
}

function wordBoundaries(metadata) {
  const words = [];
  for (const item of metadata) {
    if (item.Type && item.Type !== 'WordBoundary') continue;
    const data = item.Data || {};
    const text = data.text?.Text ?? data.Text ?? '';
    if (data.Offset == null || !String(text).trim()) continue;
    words.push({
      text: String(text),
      offset: Number(data.Offset),
      duration: Number(data.Duration || 0)
    });
  }
  return words;
}

function alignTokens(tokens, boundaries) {
  const pairs = [];
  let index = 0;
  for (let tokenIndex = 0; tokenIndex < tokens.length; tokenIndex += 1) {
    const want = wordKey(tokens[tokenIndex]);
    if (!want) continue;
    while (index < boundaries.length && !wordKey(boundaries[index].text)) index += 1;
    if (index >= boundaries.length) break;
    let found = -1;
    for (let look = index; look < Math.min(boundaries.length, index + 4); look += 1) {
      if (wordKey(boundaries[look].text) === want) {
        found = look;
        break;
      }
    }
    if (found < 0) continue;
    pairs.push({ tokenIndex, boundary: boundaries[found] });
    index = found + 1;
  }
  return pairs;
}

function wordSlug(token) {
  const lower = String(token || '').toLowerCase();
  const spoken = lower === 'a' ? 'uh' : (lower === 'i' ? 'eye' : lower);
  return spoken.replace(/[^a-z0-9-]+/g, '') || 'word';
}

function spokenWord(token) {
  const lower = String(token || '').toLowerCase();
  if (lower === 'a') return 'uh';
  if (lower === 'i') return 'eye';
  return token;
}

// Dialogue lines start with a role marker ("A: ..." / "B：..."). It is shown on screen but not spoken.
function stripSpeakerLabel(text) {
  return (text || '').replace(/^\s*[A-Z]\s*[:：]\s*/, '');
}

function englishText(sentence, variant) {
  let text = normalizeJoinedLetterSpeech(stripSpeakerLabel(sentence.text), variant);
  const isCategoryParent = sentence.type === 'category' && (sentence.parentId === undefined || sentence.parentId === null);
  if (isCategoryParent) text = text.replace(/\ba(?=\s*[.!?,;:]?\s*$)/gi, 'uh');
  return buildClearEnglishSpeechText(text);
}

function listStems(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(name => name.endsWith('.m4a'))
    .map(name => name.slice(0, -4));
}

function sentenceRank(sentence) {
  const level = sentence.level === 'elementary' ? 0 : sentence.level === 'intermediate' ? 1 : 2;
  const type = sentence.type === 'category' ? 0 : 1;
  return level * 100000 + type * 10000 + Number(sentence.id || 0);
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeCatalog(catalog) {
  const file = path.join(AUDIO_ROOT, 'catalog.json');
  const payload = {
    'en-us': [...catalog['en-us']].sort((a, b) => Number(a) - Number(b)),
    'en-gb': [...catalog['en-gb']].sort((a, b) => Number(a) - Number(b)),
    zh: [...catalog.zh].sort((a, b) => Number(a) - Number(b)),
    words: [...catalog.words].sort(),
    wordsUk: [...catalog.wordsUk].sort()
  };
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(payload));
  fs.renameSync(tmp, file);
}

function runAfconvert(input, output, args) {
  return new Promise((resolve, reject) => {
    const child = spawn('afconvert', args || ['-f', 'm4af', '-d', 'aac', input, output], {
      stdio: ['ignore', 'ignore', 'pipe']
    });
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `afconvert exited ${code}`));
    });
  });
}

function decodeToWav(mp3Path, wavPath) {
  return runAfconvert(mp3Path, wavPath, ['-f', 'WAVE', '-d', 'LEI16@24000', '-c', '1', mp3Path, wavPath]);
}

class VoiceLane {
  constructor(voice) {
    this.voice = voice;
    this.client = null;
    this.tail = Promise.resolve();
  }

  enqueue(job) {
    const run = this.tail.then(() => this.execute(job));
    this.tail = run.catch(() => {});
    return run;
  }

  async connect() {
    if (this.client) return;
    const client = new MsEdgeTTS({ connectionTimeoutMs: 30000 });
    await client.setMetadata(this.voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3, {
      wordBoundaryEnabled: true
    });
    this.client = client;
  }

  async synthesizeMp3(text, mp3Path) {
    await this.connect();
    const { audioStream, metadataStream } = this.client.toStream(escapeXml(text), {
      rate: 1,
      pitch: '+0Hz',
      volume: 100
    });
    const metadata = [];
    const metaDone = new Promise(resolve => {
      if (!metadataStream) return resolve();
      metadataStream.on('data', chunk => {
        try {
          const payload = JSON.parse(chunk.toString());
          if (Array.isArray(payload.Metadata)) metadata.push(...payload.Metadata);
        } catch (error) {}
      });
      metadataStream.once('close', resolve);
      metadataStream.once('error', resolve);
    });
    await Promise.race([
      pipeline(audioStream, createWriteStream(mp3Path)),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error('synthesis timed out')), 60000);
      })
    ]);
    await Promise.race([
      metaDone,
      new Promise(resolve => setTimeout(resolve, 2000))
    ]);
    if (!fs.existsSync(mp3Path) || fs.statSync(mp3Path).size < 400) {
      throw new Error('empty audio');
    }
    return metadata;
  }

  async cachedWord(spoken) {
    const slug = wordSlug(spoken);
    const voiceKey = Object.entries(VOICES).find(([, name]) => name === this.voice)?.[0] || 'voice';
    const cached = path.join(CACHE_ROOT, voiceKey, `${slug}.wav`);
    if (fs.existsSync(cached) && fs.statSync(cached).size > 500) return readWav(cached);
    ensureDir(path.dirname(cached));
    ensureDir(TMP_ROOT);
    const mp3Path = path.join(TMP_ROOT, `${voiceKey}-${slug}.mp3`);
    const wavPath = path.join(TMP_ROOT, `${voiceKey}-${slug}.wav`);
    let lastError = null;
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      try {
        await this.synthesizeMp3(spoken, mp3Path);
        await decodeToWav(mp3Path, wavPath);
        const decoded = readWav(wavPath);
        const trimmed = trimWord(decoded.samples, decoded.sampleRate);
        writeWav(cached, decoded.sampleRate, trimmed);
        fs.rmSync(mp3Path, { force: true });
        fs.rmSync(wavPath, { force: true });
        return { sampleRate: decoded.sampleRate, samples: trimmed };
      } catch (error) {
        lastError = error;
        try { this.client && this.client.close(); } catch (closeError) {}
        this.client = null;
        fs.rmSync(mp3Path, { force: true });
        fs.rmSync(wavPath, { force: true });
        await new Promise(resolve => setTimeout(resolve, 400 * attempt));
      }
    }
    throw lastError || new Error(`failed to synthesize ${spoken}`);
  }

  async assembleWords(text, wavPath, mp3Path) {
    const tokens = speechTokens(text);
    if (!tokens.length) throw new Error('no words to speak');
    const metadata = await this.synthesizeMp3(text, mp3Path);
    const targets = [];
    for (let i = 0; i < tokens.length; i += 1) {
      if (needsRelease(tokens[i], nextWordKey(tokens, i))) targets.push(i);
    }
    if (!targets.length) return false;
    await decodeToWav(mp3Path, wavPath);
    const decoded = readWav(wavPath);
    const sentence = Int16Array.from(decoded.samples);
    const pairs = alignTokens(tokens, wordBoundaries(metadata));
    const byToken = new Map(pairs.map(pair => [pair.tokenIndex, pair.boundary]));
    const grafted = [];
    for (const tokenIndex of targets) {
      const boundary = byToken.get(tokenIndex);
      if (!boundary) continue;
      const clip = await this.cachedWord(spokenWord(tokens[tokenIndex]));
      const burst = releaseBurst(clip.samples, clip.sampleRate);
      if (!burst) continue;
      const end = Math.round((boundary.offset + boundary.duration) / 10000000 * decoded.sampleRate);
      mixBurst(sentence, decoded.sampleRate, end, burst);
      grafted.push(tokens[tokenIndex]);
    }
    if (!grafted.length) return false;
    console.log(`release [${grafted.join(', ')}]`);
    writeWav(wavPath, decoded.sampleRate, sentence);
    return true;
  }

  async execute(job) {
    if (!job.force && fs.existsSync(job.output) && fs.statSync(job.output).size > 500) {
      job.onSkip();
      return;
    }
    ensureDir(path.dirname(job.output));
    ensureDir(TMP_ROOT);
    const mp3Path = path.join(TMP_ROOT, `${job.id}.mp3`);
    const wavPath = path.join(TMP_ROOT, `${job.id}.wav`);
    const tempM4a = path.join(TMP_ROOT, `${job.id}.m4a`);
    let lastError = null;
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      try {
        if (job.assemble === 'words') {
          const spliced = await this.assembleWords(job.text, wavPath, mp3Path);
          if (spliced) await runAfconvert(wavPath, tempM4a);
          else await runAfconvert(mp3Path, tempM4a);
        } else {
          await this.synthesizeMp3(job.text, mp3Path);
          await runAfconvert(mp3Path, tempM4a);
        }
        fs.renameSync(tempM4a, job.output);
        fs.rmSync(mp3Path, { force: true });
        fs.rmSync(wavPath, { force: true });
        job.onDone();
        return;
      } catch (error) {
        lastError = error;
        try { this.client && this.client.close(); } catch (closeError) {}
        this.client = null;
        fs.rmSync(mp3Path, { force: true });
        fs.rmSync(wavPath, { force: true });
        fs.rmSync(tempM4a, { force: true });
        await new Promise(resolve => setTimeout(resolve, 400 * attempt));
      }
    }
    job.onFail(lastError);
  }
}

function runKokoro(manifestPath) {
  const python = path.join(ROOT, 'tools/audio/.venv/bin/python');
  const script = path.join(ROOT, 'tools/audio/kokoro_batch.py');
  return new Promise((resolve, reject) => {
    const child = spawn(python, [script, manifestPath], { stdio: ['ignore', 'inherit', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', code => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `kokoro exited ${code}`));
    });
  });
}

async function synthesizeKokoro(jobs) {
  const todo = [];
  for (const job of jobs) {
    if (!job.force && fs.existsSync(job.output) && fs.statSync(job.output).size > 500) {
      job.onSkip();
      continue;
    }
    const voice = KOKORO_VOICES[job.voice];
    if (!voice) throw new Error(`no Kokoro voice for ${job.voice}`);
    todo.push({ job, voice, wav: path.join(TMP_ROOT, `${job.id}.wav`) });
  }
  if (!todo.length) return;
  ensureDir(TMP_ROOT);
  const manifest = path.join(TMP_ROOT, 'kokoro-jobs.json');
  fs.writeFileSync(manifest, JSON.stringify(todo.map(item => ({
    text: item.job.text,
    voice: item.voice.voice,
    lang: item.voice.lang,
    wav: item.wav
  }))));
  await runKokoro(manifest);
  for (const item of todo) {
    const tempM4a = path.join(TMP_ROOT, `${item.job.id}.m4a`);
    try {
      await runAfconvert(item.wav, tempM4a);
      ensureDir(path.dirname(item.job.output));
      fs.renameSync(tempM4a, item.job.output);
      fs.rmSync(item.wav, { force: true });
      item.job.onDone();
    } catch (error) {
      fs.rmSync(tempM4a, { force: true });
      fs.rmSync(item.wav, { force: true });
      item.job.onFail(error);
    }
  }
}

function englishOutput(accent, id) {
  const root = PREVIEW ? PREVIEW_ROOT : AUDIO_ROOT;
  return path.join(root, accent, `${id}.m4a`);
}

async function main() {
  const sentences = loadSentences().slice().sort((a, b) => sentenceRank(a) - sentenceRank(b));
  const filtered = TOPIC ? sentences.filter(sentence => sentence.topic === TOPIC) : sentences;
  let selected = Number.isFinite(LIMIT) ? filtered.slice(0, LIMIT) : filtered;
  if (PREVIEW) selected = sentences.filter(sentence => PREVIEW_IDS.has(Number(sentence.id)));
  const catalog = {
    'en-us': new Set(listStems(path.join(AUDIO_ROOT, 'en-us'))),
    'en-gb': new Set(listStems(path.join(AUDIO_ROOT, 'en-gb'))),
    zh: new Set(listStems(path.join(AUDIO_ROOT, 'zh'))),
    words: new Set(listStems(path.join(AUDIO_ROOT, 'words'))),
    wordsUk: new Set(listStems(path.join(AUDIO_ROOT, 'words-uk')))
  };
  if (!PREVIEW) writeCatalog(catalog);

  const lanes = {};
  for (const [key, voiceName] of Object.entries(VOICES)) {
    lanes[key] = [new VoiceLane(voiceName)];
  }
  const laneCursor = Object.fromEntries(Object.keys(VOICES).map(key => [key, 0]));
  const jobs = [];

  for (const sentence of selected) {
    jobs.push({
      id: `en-us-${sentence.id}`,
      voice: voiceFor('en-us', sentence),
      text: englishText(sentence, 'us'),
      output: englishOutput('en-us', sentence.id),
      engine: 'kokoro',
      force: PREVIEW || FORCE,
      mark: () => catalog['en-us'].add(String(sentence.id))
    });
    jobs.push({
      id: `en-gb-${sentence.id}`,
      voice: voiceFor('en-gb', sentence),
      text: englishText(sentence, 'uk'),
      output: englishOutput('en-gb', sentence.id),
      engine: 'kokoro',
      force: PREVIEW || FORCE,
      mark: () => catalog['en-gb'].add(String(sentence.id))
    });
    if (!PREVIEW) jobs.push({
      id: `zh-${sentence.id}`,
      voice: voiceFor('zh', sentence),
      text: stripSpeakerLabel(sentence.cn || sentence.text),
      output: path.join(AUDIO_ROOT, 'zh', `${sentence.id}.m4a`),
      mark: () => catalog.zh.add(String(sentence.id))
    });
  }

  const wordMap = new Map();
  const includeWords = !PREVIEW && (process.argv.includes('--words') || (!Number.isFinite(LIMIT) && !TOPIC));
  if (includeWords) for (const sentence of sentences) {
    const tokens = stripSpeakerLabel(sentence.text).match(/[A-Za-z]+(?:['-][A-Za-z]+)*/g) || [];
    for (const token of tokens) {
      const slug = wordSlug(token);
      if (!wordMap.has(slug)) wordMap.set(slug, spokenWord(token));
    }
  }
  for (const [slug, spoken] of wordMap) {
    jobs.push({
      id: `word-us-${slug}`,
      voice: 'en-us-f',
      text: spoken,
      output: path.join(AUDIO_ROOT, 'words', `${slug}.m4a`),
      mark: () => catalog.words.add(slug)
    });
    jobs.push({
      id: `word-uk-${slug}`,
      voice: 'en-gb-f',
      text: spoken,
      output: path.join(AUDIO_ROOT, 'words-uk', `${slug}.m4a`),
      mark: () => catalog.wordsUk.add(slug)
    });
  }

  let finished = 0;
  let failed = 0;
  const failures = [];
  const pending = [];
  const kokoroJobs = [];
  const total = jobs.length;
  console.log(`generating ${selected.length} sentences and ${wordMap.size} words (${total} clips)`);

  for (const job of jobs) {
    const callbacks = {
      ...job,
      onSkip: () => {
        job.mark();
        finished += 1;
      },
      onDone: () => {
        job.mark();
        finished += 1;
        if (finished % 20 === 0) {
          if (!PREVIEW) writeCatalog(catalog);
          console.log(`${finished}/${total} ready, ${failed} failed`);
        }
      },
      onFail: error => {
        failed += 1;
        failures.push(`${job.output}: ${error && error.message ? error.message : error}`);
        console.error(`failed ${job.output}: ${error && error.message ? error.message : error}`);
      }
    };
    if (job.engine === 'kokoro') {
      kokoroJobs.push(callbacks);
      continue;
    }
    const bucket = lanes[job.voice];
    const index = laneCursor[job.voice] % bucket.length;
    laneCursor[job.voice] += 1;
    pending.push(bucket[index].enqueue(callbacks));
  }

  await synthesizeKokoro(kokoroJobs);
  await Promise.all(pending);
  if (!PREVIEW) writeCatalog(catalog);
  if (failures.length) {
    fs.writeFileSync(path.join(ROOT, 'tools/audio/failures.log'), `${failures.join('\n')}\n`);
  }
  console.log(`done ${finished}/${total}, failed ${failed}`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
