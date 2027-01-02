import { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Code2,
  Eye,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Minus,
  Palette,
  Quote,
  Strikethrough,
  Table2,
  Underline
} from 'lucide-react';
import { tr, useI18n } from '../lib/i18n.tsx';

interface RichFormatToolbarProps {
  onApply: (prefix: string, suffix?: string, placeholder?: string) => void;
  previewOpen?: boolean;
  onTogglePreview?: () => void;
  fullscreen?: boolean;
  onToggleFullscreen?: () => void;
  compact?: boolean;
}

const FONT_SIZES = ['12px', '14px', '16px', '18px', '20px'];

export function RichFormatToolbar({
  onApply,
  previewOpen,
  onTogglePreview,
  fullscreen,
  onToggleFullscreen,
  compact = false
}: RichFormatToolbarProps) {
  const { lang } = useI18n();
  const [fontSizeMenu, setFontSizeMenu] = useState(false);

  const btnCls =
    'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer transition';

  return (
    <div className="flex flex-wrap items-center gap-0.5 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-chip)] px-1.5 py-1">
      <button
        type="button"
        aria-label={tr(lang, { zh: '加粗', 'zh-TW': '粗體', en: 'Bold', ja: '太字', ko: '굵게', de: 'Fett', fr: 'Gras', es: 'Negrita' })}
        onClick={() => onApply('**', '**', tr(lang, { zh: '重点内容', 'zh-TW': '重點內容', en: 'bold text', ja: '太字テキスト', ko: '굵은 텍스트', de: 'Fett', fr: 'gras', es: 'negrita' }))}
        className={btnCls}
      >
        <Bold className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label={tr(lang, { zh: '斜体', 'zh-TW': '斜體', en: 'Italic', ja: '斜体', ko: '기울임꼴', de: 'Kursiv', fr: 'Italique', es: 'Cursiva' })}
        onClick={() => onApply('*', '*', tr(lang, { zh: '斜体文字', 'zh-TW': '斜體文字', en: 'italic text', ja: '斜体テキスト', ko: '기울임 텍스트', de: 'Kursiv', fr: 'italique', es: 'cursiva' }))}
        className={btnCls}
      >
        <Italic className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label={tr(lang, { zh: '下划线', 'zh-TW': '底線', en: 'Underline', ja: '下線', ko: '밑줄', de: 'Unterstrichen', fr: 'Souligné', es: 'Subrayado' })}
        onClick={() => onApply('<u>', '</u>', tr(lang, { zh: '下划线文字', 'zh-TW': '底線文字', en: 'underlined text', ja: '下線テキスト', ko: '밑줄 텍스트', de: 'Unterstrichen', fr: 'souligné', es: 'subrayado' }))}
        className={btnCls}
      >
        <Underline className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label={tr(lang, { zh: '删除线', 'zh-TW': '刪除線', en: 'Strikethrough', ja: '取り消し線', ko: '취소선', de: 'Durchgestrichen', fr: 'Barré', es: 'Tachado' })}
        onClick={() => onApply('~~', '~~', tr(lang, { zh: '删除文字', 'zh-TW': '刪除文字', en: 'deleted text', ja: '取り消しテキスト', ko: '취소선 텍스트', de: 'Gelöscht', fr: 'barré', es: 'tachado' }))}
        className={btnCls}
      >
        <Strikethrough className="h-3.5 w-3.5" />
      </button>

      <span className="mx-0.5 h-4 w-px bg-[var(--hairline-soft)]" />

      <button
        type="button"
        aria-label={tr(lang, { zh: '字体颜色', 'zh-TW': '字體顏色', en: 'Text color', ja: '文字色', ko: '글자 색상', de: 'Textfarbe', fr: 'Couleur', es: 'Color de texto' })}
        onClick={() => onApply('<span style="color:#007AFF;">', '</span>', tr(lang, { zh: '彩色文字', 'zh-TW': '彩色文字', en: 'colored text', ja: '色付き文字', ko: '색상 텍스트', de: 'farbig', fr: 'coloré', es: 'color' }))}
        className={btnCls}
      >
        <Palette className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label={tr(lang, { zh: '荧光高亮', 'zh-TW': '螢光標記', en: 'Highlight', ja: 'ハイライト', ko: '형광펜', de: 'Hervorheben', fr: 'Surligner', es: 'Resaltar' })}
        onClick={() => onApply('<mark style="background:#FEF08A;padding:0 3px;border-radius:3px;">', '</mark>', tr(lang, { zh: '高亮内容', 'zh-TW': '標記內容', en: 'highlighted', ja: '強調', ko: '강조', de: 'markiert', fr: 'surligné', es: 'resaltado' }))}
        className={btnCls}
      >
        <Highlighter className="h-3.5 w-3.5" />
      </button>

      {!compact && (
        <div className="relative">
          <button
            type="button"
            aria-label={tr(lang, { zh: '字号', 'zh-TW': '字級', en: 'Font size', ja: '文字サイズ', ko: '글자 크기', de: 'Schriftgröße', fr: 'Taille', es: 'Tamaño' })}
            onClick={() => setFontSizeMenu((v) => !v)}
            className="flex h-7 items-center rounded-lg px-1.5 text-[11px] font-medium text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer"
          >
            14px
          </button>
          {fontSizeMenu && (
            <>
              <div onClick={() => setFontSizeMenu(false)} className="fixed inset-0 z-20" />
              <div className="liquid-sheet absolute left-0 top-8 z-30 w-20 rounded-xl p-1 text-xs shadow-xl">
                {FONT_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => {
                      onApply(`<span style="font-size:${sz};">`, '</span>', tr(lang, { zh: '文字', 'zh-TW': '文字', en: 'text', ja: 'テキスト', ko: '텍스트', de: 'Text', fr: 'texte', es: 'texto' }));
                      setFontSizeMenu(false);
                    }}
                    className="flex w-full items-center justify-center rounded-lg px-2 py-1 text-[var(--ink)] hover:bg-[var(--glass-hover)] cursor-pointer"
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <span className="mx-0.5 h-4 w-px bg-[var(--hairline-soft)]" />

      {!compact && (
        <>
          <button
            type="button"
            aria-label={tr(lang, { zh: '左对齐', 'zh-TW': '靠左對齊', en: 'Align left', ja: '左揃え', ko: '왼쪽 정렬', de: 'Linksbündig', fr: 'Aligner à gauche', es: 'Izquierda' })}
            onClick={() => onApply('\n<div style="text-align:left;">', '</div>\n', 'text')}
            className={btnCls}
          >
            <AlignLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label={tr(lang, { zh: '居中对齐', 'zh-TW': '置中對齊', en: 'Align center', ja: '中央揃え', ko: '가운데 정렬', de: 'Zentriert', fr: 'Centrer', es: 'Centrar' })}
            onClick={() => onApply('\n<div style="text-align:center;">', '</div>\n', 'text')}
            className={btnCls}
          >
            <AlignCenter className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label={tr(lang, { zh: '右对齐', 'zh-TW': '靠右對齊', en: 'Align right', ja: '右揃え', ko: '오른쪽 정렬', de: 'Rechtsbündig', fr: 'Aligner à droite', es: 'Derecha' })}
            onClick={() => onApply('\n<div style="text-align:right;">', '</div>\n', 'text')}
            className={btnCls}
          >
            <AlignRight className="h-3.5 w-3.5" />
          </button>
          <span className="mx-0.5 h-4 w-px bg-[var(--hairline-soft)]" />
        </>
      )}

      <button type="button" aria-label={tr(lang, { zh: '无序列表', 'zh-TW': '項目符號清單', en: 'Bullet list', ja: '箇条書き', ko: '글머리 기호', de: 'Liste', fr: 'Liste à puces', es: 'Lista' })} onClick={() => onApply('\n- ', '', 'item')} className={btnCls}>
        <List className="h-3.5 w-3.5" />
      </button>
      <button type="button" aria-label={tr(lang, { zh: '有序列表', 'zh-TW': '編號清單', en: 'Numbered list', ja: '番号付きリスト', ko: '번호 매기기', de: 'Nummerierte Liste', fr: 'Liste numérotée', es: 'Lista numerada' })} onClick={() => onApply('\n1. ', '', 'step')} className={btnCls}>
        <ListOrdered className="h-3.5 w-3.5" />
      </button>
      <button type="button" aria-label={tr(lang, { zh: '引用块', 'zh-TW': '引用區塊', en: 'Blockquote', ja: '引用', ko: '인용구', de: 'Zitat', fr: 'Citation', es: 'Cita' })} onClick={() => onApply('\n> ', '', 'quote')} className={btnCls}>
        <Quote className="h-3.5 w-3.5" />
      </button>
      <button type="button" aria-label={tr(lang, { zh: '行内代码', 'zh-TW': '行內程式碼', en: 'Inline code', ja: 'インラインコード', ko: '인라인 코드', de: 'Code', fr: 'Code', es: 'Código' })} onClick={() => onApply('`', '`', 'code')} className={btnCls}>
        <Code2 className="h-3.5 w-3.5" />
      </button>

      <span className="mx-0.5 h-4 w-px bg-[var(--hairline-soft)]" />

      <button
        type="button"
        aria-label={tr(lang, { zh: '插入链接', 'zh-TW': '插入連結', en: 'Insert link', ja: 'リンク挿入', ko: '링크 삽입', de: 'Link einfügen', fr: 'Lien', es: 'Insertar enlace' })}
        onClick={() => onApply('[', '](https://example.com)', tr(lang, { zh: '链接文字', 'zh-TW': '連結文字', en: 'link text', ja: 'リンク文字列', ko: '링크 텍스트', de: 'Linktext', fr: 'texte du lien', es: 'texto del enlace' }))}
        className={btnCls}
      >
        <Link2 className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label={tr(lang, { zh: '插入图片', 'zh-TW': '插入圖片', en: 'Insert image', ja: '画像挿入', ko: '이미지 삽입', de: 'Bild einfügen', fr: 'Image', es: 'Insertar imagen' })}
        onClick={() => onApply('![image](', ')', 'https://example.com/image.png')}
        className={btnCls}
      >
        <ImagePlus className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label={tr(lang, { zh: '插入表格', 'zh-TW': '插入表格', en: 'Insert table', ja: '表を挿入', ko: '표 삽입', de: 'Tabelle einfügen', fr: 'Tableau', es: 'Insertar tabla' })}
        onClick={() =>
          onApply(
            '\n<table style="border-collapse:collapse;width:100%;margin:8px 0;">\n<tr><th style="border:1px solid #cbd5e1;padding:6px;">Item</th><th style="border:1px solid #cbd5e1;padding:6px;">Detail</th></tr>\n<tr><td style="border:1px solid #cbd5e1;padding:6px;">Value</td><td style="border:1px solid #cbd5e1;padding:6px;">Note</td></tr>\n</table>\n',
            '',
            ''
          )
        }
        className={btnCls}
      >
        <Table2 className="h-3.5 w-3.5" />
      </button>
      <button type="button" aria-label={tr(lang, { zh: '分割线', 'zh-TW': '分隔線', en: 'Divider', ja: '区切り線', ko: '구분선', de: 'Trennlinie', fr: 'Séparateur', es: 'Separador' })} onClick={() => onApply('\n---\n', '', '')} className={btnCls}>
        <Minus className="h-3.5 w-3.5" />
      </button>

      {onTogglePreview && (
        <>
          <span className="mx-0.5 h-4 w-px bg-[var(--hairline-soft)]" />
          <button
            type="button"
            aria-label={tr(lang, { zh: '实时预览', 'zh-TW': '即時預覽', en: 'Live preview', ja: 'プレビュー', ko: '미리보기', de: 'Vorschau', fr: 'Aperçu', es: 'Vista previa' })}
            onClick={onTogglePreview}
            className={`${btnCls} ${previewOpen ? 'bg-[var(--accent-soft)] text-[var(--accent)]' : ''}`}
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
        </>
      )}

      {onToggleFullscreen && (
        <button
          type="button"
          aria-label={
            fullscreen
              ? tr(lang, { zh: '退出全屏', 'zh-TW': '退出全螢幕', en: 'Exit fullscreen', ja: '全画面終了', ko: '전체 화면 종료', de: 'Vollbild beenden', fr: 'Quitter plein écran', es: 'Salir de pantalla completa' })
              : tr(lang, { zh: '全屏编辑', 'zh-TW': '全螢幕編輯', en: 'Fullscreen', ja: '全画面表示', ko: '전체 화면', de: 'Vollbild', fr: 'Plein écran', es: 'Pantalla completa' })
          }
          onClick={onToggleFullscreen}
          className={btnCls}
        >
          {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      )}
    </div>
  );
}
