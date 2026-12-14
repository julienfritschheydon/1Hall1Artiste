/**
 * Générateur haute résolution (900x1200 PNG) du Diplôme 100 % positif du Rallye Feydeau.
 * Inclut l'attribution officielle « Direction du Patrimoine et de l'Archéologie · Ville de Nantes ».
 */
import {
  getRallyeRank,
  RALLYE_DIPLOMA_THRESHOLD,
  RALLYE_STEPS,
  resolveRallyeLogoPath,
  resolveRallyePierrePath,
} from '@/data/rallyeData';
import { logError } from '@/utils/errorHandling';

export const DIPLOMA_CANVAS_WIDTH = 900;
export const DIPLOMA_CANVAS_HEIGHT = 1200;

const ROMAN_STAMPS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'] as const;

export interface DiplomaRenderOptions {
  crewName: string;
  solvedCount: number;
  date?: Date;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Dessine le diplôme BD Ligne Claire sur un canvas 900x1200 et retourne le canvas.
 */
export async function renderDiplomaToCanvas(
  options: DiplomaRenderOptions
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = DIPLOMA_CANVAS_WIDTH;
  canvas.height = DIPLOMA_CANVAS_HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  // Fond papier parchemin BD
  ctx.fillStyle = '#FFFBF0';
  ctx.fillRect(0, 0, DIPLOMA_CANVAS_WIDTH, DIPLOMA_CANVAS_HEIGHT);

  // Double cadre BD encre + Loire
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#1A2138';
  ctx.strokeRect(36, 36, 828, 1128);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#14B8A6';
  ctx.strokeRect(52, 52, 796, 1096);

  // Illustration Pierre Diplôme (affichée en entier 1:1 sans recadrage)
  const [pierreImg, logoImg] = await Promise.all([
    loadImage(resolveRallyePierrePath('diplome')),
    loadImage(resolveRallyeLogoPath()),
  ]);
  if (pierreImg) {
    const artSize = 428;
    const artX = (DIPLOMA_CANVAS_WIDTH - artSize) / 2;
    const artY = 82;
    ctx.save();
    drawRoundedRectPath(ctx, artX, artY, artSize, artSize, 26);
    ctx.clip();
    ctx.drawImage(pierreImg, artX, artY, artSize, artSize);
    ctx.restore();

    ctx.lineWidth = 5;
    ctx.strokeStyle = '#1A2138';
    drawRoundedRectPath(ctx, artX, artY, artSize, artSize, 26);
    ctx.stroke();
  }

  const displayedCount = Math.max(RALLYE_DIPLOMA_THRESHOLD, options.solvedCount);
  const rank = getRallyeRank(displayedCount);
  const safeCrewName = options.crewName.trim() || 'Les Explorateurs';

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0F766E';
  ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif';
  ctx.fillText("RALLYE BD DE L'ÎLE FEYDEAU · NANTES", 450, 575);

  ctx.fillStyle = '#1A2138';
  ctx.font = '900 56px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(rank.toUpperCase(), 450, 648);

  ctx.fillStyle = '#475569';
  ctx.font = '600 28px "Segoe UI", system-ui, sans-serif';
  ctx.fillText("Diplôme décerné avec fierté à l'équipage", 450, 705);

  // Cartouche jaune soleil pour le nom d'équipage
  ctx.fillStyle = '#FACC15';
  drawRoundedRectPath(ctx, 190, 735, 520, 82, 24);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#1A2138';
  ctx.stroke();

  ctx.fillStyle = '#EA580C';
  ctx.font = '900 42px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(safeCrewName.slice(0, 24), 450, 791);

  // Mention 100 % positive (zéro « faux pas »)
  ctx.fillStyle = '#1A2138';
  ctx.font = 'bold 28px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(
    `${displayedCount} énigmes résolues · Maison de Guillaume Grou retrouvée !`,
    450,
    875
  );

  // 11 tampons gravés à l'encre terracotta
  RALLYE_STEPS.forEach((_, idx) => {
    const cx = 125 + idx * 65;
    const cy = 960;
    ctx.fillStyle = '#FFF7ED';
    ctx.beginPath();
    ctx.arc(cx, cy, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#EA580C';
    ctx.stroke();

    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.arc(cx, cy, 21, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#EA580C';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText(ROMAN_STAMPS[idx] ?? String(idx + 1), cx, cy + 5);
  });

  // Date & signature de Pierre
  const dateObj = options.date ?? new Date();
  const formattedDate = dateObj.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  ctx.fillStyle = '#475569';
  ctx.font = '600 24px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(formattedDate, 95, 1055);

  ctx.fillStyle = '#EA580C';
  ctx.font = 'bold 34px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('Signé : Pierre le mousse', 805, 1055);

  // Crédit officiel obligatoire + logo Nantes Patrimoine vivant
  ctx.strokeStyle = 'rgba(26, 33, 56, 0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(95, 1076);
  ctx.lineTo(805, 1076);
  ctx.stroke();

  if (logoImg && logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0) {
    const logoH = 54;
    const logoW = Math.round((logoImg.naturalWidth / logoImg.naturalHeight) * logoH);
    const logoX = 95;
    const logoY = 1090;
    ctx.drawImage(logoImg, logoX, logoY, logoW, logoH);

    const textX = logoX + logoW + 20;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#1A2138';
    ctx.font = 'bold 19px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      "Direction du Patrimoine et de l'Archéologie · Ville de Nantes",
      textX,
      1112
    );
    ctx.fillStyle = '#0F766E';
    ctx.font = '600 17px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      'Nantes Patrimoine vivant · Adaptation interactive 1Hall1Artiste',
      textX,
      1138
    );
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#1A2138';
    ctx.font = 'bold 20px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      "Rallye conçu par la Direction du Patrimoine et de l'Archéologie · Ville de Nantes",
      450,
      1116
    );
    ctx.fillStyle = '#0F766E';
    ctx.font = '600 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(
      'Nantes Patrimoine vivant · Adaptation interactive 1Hall1Artiste',
      450,
      1142
    );
  }

  return canvas;
}

function buildDiplomaFileName(crewName: string): string {
  const slug = (crewName.trim() || 'equipage')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `diplome-feydeau-${slug || 'equipage'}.png`;
}

export interface DiplomaExportResult {
  ok: boolean;
  method: 'share' | 'download' | 'error';
  message: string;
  dataUrl?: string;
  fileName?: string;
}

/**
 * Génère et télécharge directement le diplôme PNG (PC & mobile, sans forcer la feuille de partage),
 * et renvoie aussi `dataUrl` pour l'afficher immédiatement en aperçu sur mobile.
 */
export async function exportDiplomaPng(
  options: DiplomaRenderOptions
): Promise<DiplomaExportResult> {
  try {
    const canvas = await renderDiplomaToCanvas(options);
    const fileName = buildDiplomaFileName(options.crewName);
    const dataUrl = canvas.toDataURL('image/png');

    const link = document.createElement('a');
    link.download = fileName;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    return {
      ok: true,
      method: 'download',
      message: 'Diplôme PNG téléchargé !',
      dataUrl,
      fileName,
    };
  } catch (err) {
    logError(err instanceof Error ? err : new Error(String(err)), {
      module: 'rallyeDiplomaCanvas',
      action: 'exportDiplomaPng',
    });
    return {
      ok: false,
      method: 'error',
      message: "Impossible de générer l'image sur cet appareil.",
    };
  }
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/**
 * Partage le diplôme PNG déjà généré via la feuille de partage native (bouton explicite « Partager »).
 */
export async function shareDiplomaPng(
  dataUrl: string,
  crewName: string,
  fileName?: string
): Promise<DiplomaExportResult> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return {
      ok: false,
      method: 'error',
      message: 'Le partage natif est indisponible sur ce navigateur.',
    };
  }
  try {
    const blob = dataUrlToBlob(dataUrl);
    const resolvedName = fileName || buildDiplomaFileName(crewName);
    const file = new File([blob], resolvedName, { type: 'image/png' });
    if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [file] })) {
      return {
        ok: false,
        method: 'error',
        message: 'Le partage de fichier image est indisponible sur cet appareil.',
      };
    }
    await navigator.share({
      title: "Diplôme — À l'abordage de l'île Feydeau",
      text: `Équipage ${crewName} · Rallye de l'île Feydeau (1Hall1Artiste)`,
      files: [file],
    });
    return { ok: true, method: 'share', message: 'Diplôme partagé !' };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { ok: false, method: 'share', message: 'Partage annulé.' };
    }
    logError(err instanceof Error ? err : new Error(String(err)), {
      module: 'rallyeDiplomaCanvas',
      action: 'shareDiplomaPng',
    });
    return {
      ok: false,
      method: 'error',
      message: 'Impossible de partager le diplôme sur cet appareil.',
    };
  }
}
