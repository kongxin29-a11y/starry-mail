import { tr, type AppLang } from './i18n.tsx';

export type AvatarProcessResult =
  | { ok: true; dataUrl: string }
  | { ok: false; error: string };

/**
 * Validates, center-crops to 160x160 on a white background, and encodes a user avatar as JPEG data URL.
 */
export function processAvatarFile(file: File, lang: AppLang): Promise<AvatarProcessResult> {
  if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
    return Promise.resolve({
      ok: false,
      error: tr(lang, {
        zh: '仅支持 JPEG / PNG / WebP 图片',
        'zh-TW': '僅支援 JPEG / PNG / WebP 圖片',
        en: 'Only JPEG / PNG / WebP images supported',
        ja: 'JPEG / PNG / WebP 画像のみ対応',
        ko: 'JPEG / PNG / WebP 이미지만 지원',
        de: 'Nur JPEG / PNG / WebP unterstützt',
        fr: 'Seuls JPEG / PNG / WebP sont pris en charge',
        es: 'Solo se admiten imágenes JPEG / PNG / WebP'
      })
    });
  }
  if (file.size > 5 * 1024 * 1024) {
    return Promise.resolve({
      ok: false,
      error: tr(lang, {
        zh: '图片过大（请小于 5 MB）',
        'zh-TW': '圖片過大（請小於 5 MB）',
        en: 'Image too large (max 5 MB)',
        ja: '画像が大きすぎます（5MB未満）',
        ko: '이미지가 너무 큽니다 (최대 5MB)',
        de: 'Bild zu groß (max. 5 MB)',
        fr: 'Image trop lourde (max 5 Mo)',
        es: 'Imagen demasiado grande (máx. 5 MB)'
      })
    });
  }

  return new Promise<AvatarProcessResult>((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => {
      resolve({
        ok: false,
        error: tr(lang, {
          zh: '读取图片文件失败，请重新选择',
          'zh-TW': '讀取圖片檔案失敗',
          en: 'Failed to read image file',
          ja: '画像の読み込みに失敗しました',
          ko: '이미지 파일을 읽지 못했습니다',
          de: 'Bilddatei konnte nicht gelesen werden',
          fr: 'Échec de lecture de l’image',
          es: 'Error al leer la imagen'
        })
      });
    };
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => {
        resolve({
          ok: false,
          error: tr(lang, {
            zh: '图片已损坏或格式不受支持',
            'zh-TW': '圖片已損壞或格式不支援',
            en: 'Invalid or corrupted image file',
            ja: '無効または破損した画像ファイルです',
            ko: '손상되었거나 지원되지 않는 이미지입니다',
            de: 'Ungültige oder beschädigte Bilddatei',
            fr: 'Image invalide ou corrompue',
            es: 'Imagen no válida o dañada'
          })
        });
      };
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 160;
        canvas.height = 160;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            ok: false,
            error: tr(lang, {
              zh: '当前浏览器不支持图片处理',
              'zh-TW': '目前瀏覽器不支援圖片處理',
              en: 'Image processing is not supported in this browser',
              ja: 'このブラウザは画像処理に対応していません',
              ko: '이 브라우저는 이미지 처리를 지원하지 않습니다',
              de: 'Bildverarbeitung wird in diesem Browser nicht unterstützt',
              fr: 'Traitement d’image non pris en charge par ce navigateur',
              es: 'El procesamiento de imágenes no es compatible con este navegador'
            })
          });
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, 160, 160);
        const size = Math.min(img.width, img.height);
        const sx = (img.width - size) / 2;
        const sy = (img.height - size) / 2;
        ctx.drawImage(img, sx, sy, size, size, 0, 0, 160, 160);
        resolve({ ok: true, dataUrl: canvas.toDataURL('image/jpeg', 0.86) });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
