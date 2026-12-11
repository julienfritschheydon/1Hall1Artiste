#!/usr/bin/env node
/**
 * Script utilitaire hors-bundle pour pré-générer la « Voix de Pierre » (Rallye BD)
 * via l'API Gemini TTS et mettre à jour `src/data/rallyeAudioManifest.ts`.
 *
 * Usage :
 *   node scripts/generate-rallye-audio.mjs --dry-run
 *   GEMINI_API_KEY=AIza... node scripts/generate-rallye-audio.mjs
 *
 * Options :
 *   --dry-run   Liste les clips à générer sans appeler l'API
 *   --only      Liste CSV de clipIds à traiter (ex. --only q01_q,q03_obs)
 *   --force     Régénère un MP3 même s'il existe déjà sur disque
 *   --voice     Nom de la voix Gemini TTS (défaut : Puck)
 *   --model     Modèle Gemini TTS (défaut : gemini-2.5-flash-preview-tts)
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const DATA_FILE = path.join(ROOT, 'src', 'data', 'rallyeData.ts');
const OUT_DIR = path.join(ROOT, 'public', 'audio', 'rallye');
const MANIFEST_FILE = path.join(ROOT, 'src', 'data', 'rallyeAudioManifest.ts');

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const forceRegen = args.includes('--force');
const getArg = (flag, fallback) => {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
};

const VOICE_NAME = getArg('--voice', 'Puck');
const MODEL = getArg('--model', 'gemini-2.5-flash-preview-tts');
const LIMIT = Number(getArg('--limit', '0'));
const DELAY_MS = Number(getArg('--delay', '1500'));
const ONLY_ARG = getArg('--only', '');
const ONLY_SET = ONLY_ARG
  ? new Set(ONLY_ARG.split(',').map((s) => s.trim()).filter(Boolean))
  : null;
const API_KEY = process.env.GEMINI_API_KEY || '';

function lowerSpokenListItem(label) {
  if (/^(Un |Une |Des |D'|L'|Il |C'|Les )/.test(label)) {
    return label.charAt(0).toLowerCase() + label.slice(1);
  }
  return label;
}

function formatSpokenChoices(kind, spokenChoices, labels) {
  if (spokenChoices) return spokenChoices;
  if (labels.length === 0) return '';
  if (kind === 'rows') {
    return labels.map((l, i) => `${i + 1} : ${l}.`).join(' ');
  }
  const formatted = labels.map((l, i) => (i === 0 ? l : lowerSpokenListItem(l)));
  if (formatted.length === 1) return `${formatted[0]}.`;
  return `${formatted.slice(0, -1).join(', ')}, ou ${formatted[formatted.length - 1]} ?`;
}

/**
 * Extrait les paires (id, kind, look, q, spokenChoices, opts) directement depuis src/data/rallyeData.ts
 * sans nécessiter de transpilation TypeScript.
 */
function extractClipsFromSource(source) {
  const start = source.indexOf('export const RALLYE_QUESTIONS');
  if (start < 0) throw new Error('RALLYE_QUESTIONS introuvable dans rallyeData.ts');
  const slice = source.slice(start);

  const clips = [];
  const blockRegex = /\{\s*id:\s*(\d+),[\s\S]*?kind:\s*'([^']+)',[\s\S]*?look:\s*(['"`])((?:\\.|(?!\3).)*)\3,\s*q:\s*(['"`])((?:\\.|(?!\5).)*)\5,([\s\S]*?)opts:\s*\[([\s\S]*?)\],/g;
  let match;
  while ((match = blockRegex.exec(slice)) !== null) {
    const id = Number(match[1]);
    const kind = match[2];
    const pad = String(id).padStart(2, '0');
    const look = match[4].replace(/\\'/g, "'").replace(/\\"/g, '"');
    const q = match[6].replace(/\\'/g, "'").replace(/\\"/g, '"');
    const middleBlock = match[7];
    const optsBlock = match[8];

    const spokenMatch = middleBlock.match(/spokenChoices:\s*(['"`])((?:\\.|(?!\1).)*)\1/);
    const spokenChoices = spokenMatch
      ? spokenMatch[2].replace(/\\'/g, "'").replace(/\\"/g, '"')
      : '';

    clips.push({ clipId: `q${pad}_obs`, text: look });

    // Q15 (spot) lit dynamiquement le défi en cours via speechSynthesis
    if (id !== 15) {
      const labels = [];
      const lblRegex = /label:\s*(['"`])((?:\\.|(?!\1).)*)\1/g;
      let lm;
      while ((lm = lblRegex.exec(optsBlock)) !== null) {
        labels.push(lm[2].replace(/\\'/g, "'").replace(/\\"/g, '"'));
      }
      const choices = formatSpokenChoices(kind, spokenChoices, labels);
      clips.push({ clipId: `q${pad}_q`, text: choices ? `${q} ${choices}` : q });
    }
  }
  return clips;
}

function pcmToWavBuffer(pcmBuffer, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

async function synthesizeClip(clip) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(API_KEY)}`;
  const prompt = `Lis ce texte en français avec une voix chaleureuse, joyeuse et bien articulée d'un jeune mousse de 12 ans qui guide des enfants de 6 à 7 ans dans Nantes : ${clip.text}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: VOICE_NAME },
          },
        },
      },
    }),
  });

  if (res.status === 429 || res.status === 503) {
    const body = await res.text();
    const err = new Error(`RETRYABLE HTTP ${res.status} pour ${clip.clipId}: ${body.slice(0, 200)}`);
    err.retryable = true;
    throw err;
  }

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`HTTP ${res.status} pour ${clip.clipId}: ${body.slice(0, 200)}`);
  }

  const json = await res.json();
  const inline = json?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (!inline?.data) {
    throw new Error(`Réponse audio vide pour ${clip.clipId}`);
  }

  const rawBuf = Buffer.from(inline.data, 'base64');
  const wavPath = path.join(OUT_DIR, `${clip.clipId}.wav`);
  const mp3Path = path.join(OUT_DIR, `${clip.clipId}.mp3`);
  const wavBuf = inline.mimeType?.includes('wav') ? rawBuf : pcmToWavBuffer(rawBuf);
  fs.writeFileSync(wavPath, wavBuf);

  // Convertit en MP3 léger (64 kbps) si ffmpeg est installé
  try {
    execFileSync('ffmpeg', ['-y', '-i', wavPath, '-codec:a', 'libmp3lame', '-b:a', '64k', mp3Path], {
      stdio: 'ignore',
    });
    fs.unlinkSync(wavPath);
  } catch {
    throw new Error(
      `ffmpeg est requis pour encoder ${clip.clipId}.mp3 (WAV temporaire laissé à ${wavPath}).`
    );
  }
}

function writeManifest(clipIds) {
  const sorted = [...clipIds].sort();
  const content = `/**
 * Manifest des clips audio MP3 pré-générés par \`scripts/generate-rallye-audio.mjs\` (Gemini TTS).
 * Tant qu'un clipId n'est pas listé ici, \`usePierreVoice\` utilise directement
 * \`window.speechSynthesis\` (fr-FR) sans provoquer de requête HTTP 404.
 */
export const RALLYE_STATIC_AUDIO_CLIPS: ReadonlySet<string> = new Set<string>([
${sorted.map((id) => `  '${id}',`).join('\n')}
]);
`;
  fs.writeFileSync(MANIFEST_FILE, content, 'utf8');
}

async function main() {
  const source = fs.readFileSync(DATA_FILE, 'utf8');
  const allClips = extractClipsFromSource(source);
  const filteredClips = ONLY_SET ? allClips.filter((c) => ONLY_SET.has(c.clipId)) : allClips;
  console.log(
    `Clips détectés : ${filteredClips.length}/${allClips.length} (voix=${VOICE_NAME}, modèle=${MODEL}${forceRegen ? ', --force' : ''})`
  );

  if (dryRun) {
    filteredClips.forEach((c) => console.log(`  - ${c.clipId}: ${c.text}`));
    return;
  }

  if (!API_KEY) {
    console.error('Erreur : définis GEMINI_API_KEY dans ton environnement ou utilise --dry-run.');
    process.exit(1);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const targetClips = LIMIT > 0 ? filteredClips.slice(0, LIMIT) : filteredClips;

  for (let i = 0; i < targetClips.length; i++) {
    const clip = targetClips[i];
    const mp3Path = path.join(OUT_DIR, `${clip.clipId}.mp3`);
    if (fs.existsSync(mp3Path) && !forceRegen) {
      console.log(`  [skip] ${clip.clipId}.mp3 existe déjà`);
      continue;
    }
    console.log(`  [tts]  (${i + 1}/${targetClips.length}) Génération de ${clip.clipId}.mp3...`);
    let attempt = 0;
    while (true) {
      try {
        await synthesizeClip(clip);
        break;
      } catch (err) {
        attempt += 1;
        if (err.retryable && attempt <= 4) {
          const waitMs = Math.min(60000, 10000 * attempt);
          console.log(`  [wait] Rate limit / surcharge (${err.message.slice(0, 60)}), nouvel essai dans ${waitMs / 1000}s...`);
          await new Promise((r) => setTimeout(r, waitMs));
          continue;
        }
        throw err;
      }
    }
    const currentOnDisk = fs
      .readdirSync(OUT_DIR)
      .filter((f) => f.endsWith('.mp3'))
      .map((f) => path.basename(f, '.mp3'));
    writeManifest(currentOnDisk);
    if (i < targetClips.length - 1 && DELAY_MS > 0) {
      await new Promise((r) => setTimeout(r, DELAY_MS));
    }
  }

  // Inclut aussi tous les MP3 déjà présents sur disque dans le manifest
  const allOnDisk = fs
    .readdirSync(OUT_DIR)
    .filter((f) => f.endsWith('.mp3'))
    .map((f) => path.basename(f, '.mp3'));
  writeManifest(allOnDisk);
  console.log(`Terminé ! ${allOnDisk.length} clips inscrits dans src/data/rallyeAudioManifest.ts.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
