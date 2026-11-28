import { Timestamp } from 'firebase/firestore';

export const ASSET_HERO_CLUB = '/src/assets/images/y2k_club_hero_1795887645957.jpg';
export const ASSET_DEFAULT_COVER = '/src/assets/images/default_cover_silver_1795887647051.jpg';
export const ASSET_DEFAULT_AVATAR = '/src/assets/images/default_avatar_chrome_1795887647342.jpg';
export const ASSET_MOMENT_VINYL = '/src/assets/images/y2k_moment_vinyl_1795887648108.jpg';
export const ASSET_MOMENT_NIGHT = '/src/assets/images/y2k_moment_night_1795887648633.jpg';

export const PRESET_COVERS = [
  { label: 'Prata & Safira', url: ASSET_DEFAULT_COVER },
  { label: 'Escultura Chrome', url: ASSET_HERO_CLUB },
  { label: 'Terraço Azul', url: ASSET_MOMENT_NIGHT },
  { label: 'Estúdio 2000', url: ASSET_MOMENT_VINYL },
];

function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(file.name);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Falha ao ler os dados da imagem.'));
      }
    };
    reader.onerror = () => reject(new Error('Não foi possível abrir o arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          'Formato de foto não suportado pelo navegador. Use JPG, PNG ou WebP.'
        )
      );
    img.src = src;
  });
}

export async function compressImageFile(
  file: File,
  maxDimension = 960,
  maxBytes = 220000
): Promise<string> {
  if (!isSupportedImageFile(file)) {
    throw new Error('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).');
  }

  let bitmap: ImageBitmap | null = null;
  let imgEl: HTMLImageElement | null = null;

  try {
    if (typeof createImageBitmap === 'function') {
      try {
        bitmap = await createImageBitmap(file);
      } catch {
        bitmap = null;
      }
    }

    if (!bitmap) {
      const rawDataUrl = await readFileAsDataUrl(file);
      imgEl = await loadImageElement(rawDataUrl);
    }

    const srcWidth = bitmap ? bitmap.width : imgEl!.naturalWidth || imgEl!.width;
    const srcHeight = bitmap ? bitmap.height : imgEl!.naturalHeight || imgEl!.height;

    if (!srcWidth || !srcHeight) {
      throw new Error('A imagem selecionada parece vazia ou corrompida.');
    }

    let width = srcWidth;
    let height = srcHeight;

    if (width > maxDimension || height > maxDimension) {
      if (width >= height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Seu navegador não suportou o processamento da imagem.');
    }

    const renderAt = (w: number, h: number, quality: number): string => {
      canvas.width = Math.max(1, Math.round(w));
      canvas.height = Math.max(1, Math.round(h));
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (bitmap) {
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      } else if (imgEl) {
        ctx.drawImage(imgEl, 0, 0, canvas.width, canvas.height);
      }
      return canvas.toDataURL('image/jpeg', quality);
    };

    // Pass 1: try quality steps at target resolution
    let quality = 0.84;
    let dataUrl = renderAt(width, height, quality);
    while (dataUrl.length > maxBytes && quality > 0.48) {
      quality -= 0.12;
      dataUrl = renderAt(width, height, quality);
    }

    // Pass 2: progressively scale down dimensions if still above maxBytes
    let scaleAttempts = 0;
    while (dataUrl.length > maxBytes && scaleAttempts < 6) {
      width = Math.max(180, Math.round(width * 0.76));
      height = Math.max(180, Math.round(height * 0.76));
      dataUrl = renderAt(width, height, 0.72);
      if (dataUrl.length > maxBytes) {
        dataUrl = renderAt(width, height, 0.52);
      }
      scaleAttempts += 1;
    }

    if (dataUrl.length > 330000) {
      throw new Error('A foto excedeu o limite permitido mesmo após compressão. Tente outra imagem.');
    }

    return dataUrl;
  } finally {
    if (bitmap && typeof bitmap.close === 'function') {
      bitmap.close();
    }
  }
}

export function formatRelativeTime(ts?: Timestamp | null): string {
  if (!ts) return 'agora';
  const date = ts.toDate();
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'agora';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `há ${diffHour} h`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `há ${diffDay} d`;
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function getPairId(uidA: string, uidB: string): string {
  return uidA < uidB ? `${uidA}_${uidB}` : `${uidB}_${uidA}`;
}
