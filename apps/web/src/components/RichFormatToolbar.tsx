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
  const [fontSizeMenu, setFontSizeMenu] = useState(false);

  const btnCls =
    'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--ink-secondary)] hover:bg-[var(--glass-hover)] hover:text-[var(--ink)] cursor-pointer transition';

  return (
    <div className="flex flex-wrap items-center gap-0.5 rounded-xl border border-[var(--hairline-soft)] bg-[var(--surface-chip)] px-1.5 py-1">
      <button type="button" aria-label="加粗 (Bold)" onClick={() => onApply('**', '**', '重点内容')} className={btnCls}>
        <Bold className="h-3.5 w-3.5" />
      </button>
      <button type="button" aria-label="斜体 (Italic)" onClick={() => onApply('*', '*', '斜体文字')} className={btnCls}>
        <Italic className="h-3.5 w-3.5" />
      </button>
      <button type="button" aria-label="下划线 (Underline)" onClick={() => onApply('<u>', '</u>', '下划线文字')} className={btnCls}>
        <Underline className="h-3.5 w-3.5" />
      </button>
      <button type="button" aria-label="删除线 (Strikethrough)" onClick={() => onApply('~~', '~~', '删除文字')} className={btnCls}>
        <Strikethrough className="h-3.5 w-3.5" />
      </button>

      <span className="mx-0.5 h-4 w-px bg-[var(--hairline-soft)]" />

      <button
        type="button"
        aria-label="字体颜色"
        onClick={() => onApply('<span style="color:#007AFF;">', '</span>', '彩色文字')}
        className={btnCls}
      >
        <Palette className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label="荧光高亮"
        onClick={() => onApply('<mark style="background:#FEF08A;padding:0 3px;border-radius:3px;">', '</mark>', '高亮内容')}
        className={btnCls}
      >
        <Highlighter className="h-3.5 w-3.5" />
      </button>

      {!compact && (
        <div className="relative">
          <button
            type="button"
            aria-label="字号"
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
                      onApply(`<span style="font-size:${sz};">`, '</span>', '文字');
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
            aria-label="左对齐"
            onClick={() => onApply('\n<div style="text-align:left;">', '</div>\n', '左对齐内容')}
            className={btnCls}
          >
            <AlignLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="居中对齐"
            onClick={() => onApply('\n<div style="text-align:center;">', '</div>\n', '居中内容')}
            className={btnCls}
          >
            <AlignCenter className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="右对齐"
            onClick={() => onApply('\n<div style="text-align:right;">', '</div>\n', '右对齐内容')}
            className={btnCls}
          >
            <AlignRight className="h-3.5 w-3.5" />
          </button>
          <span className="mx-0.5 h-4 w-px bg-[var(--hairline-soft)]" />
        </>
      )}

      <button type="button" aria-label="无序列表" onClick={() => onApply('\n- ', '', '列表项')} className={btnCls}>
        <List className="h-3.5 w-3.5" />
      </button>
      <button type="button" aria-label="有序列表" onClick={() => onApply('\n1. ', '', '步骤一')} className={btnCls}>
        <ListOrdered className="h-3.5 w-3.5" />
      </button>
      <button type="button" aria-label="引用块" onClick={() => onApply('\n> ', '', '引用内容')} className={btnCls}>
        <Quote className="h-3.5 w-3.5" />
      </button>
      <button type="button" aria-label="行内代码" onClick={() => onApply('`', '`', 'code')} className={btnCls}>
        <Code2 className="h-3.5 w-3.5" />
      </button>

      <span className="mx-0.5 h-4 w-px bg-[var(--hairline-soft)]" />

      <button
        type="button"
        aria-label="插入链接"
        onClick={() => onApply('[', '](https://example.com)', '链接文字')}
        className={btnCls}
      >
        <Link2 className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label="插入图片"
        onClick={() => onApply('![图片描述](', ')', 'https://example.com/image.png')}
        className={btnCls}
      >
        <ImagePlus className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        aria-label="插入表格"
        onClick={() =>
          onApply(
            '\n<table style="border-collapse:collapse;width:100%;margin:8px 0;">\n<tr><th style="border:1px solid #cbd5e1;padding:6px;">项目</th><th style="border:1px solid #cbd5e1;padding:6px;">说明</th></tr>\n<tr><td style="border:1px solid #cbd5e1;padding:6px;">内容</td><td style="border:1px solid #cbd5e1;padding:6px;">备注</td></tr>\n</table>\n',
            '',
            ''
          )
        }
        className={btnCls}
      >
        <Table2 className="h-3.5 w-3.5" />
      </button>
      <button type="button" aria-label="分割线" onClick={() => onApply('\n---\n', '', '')} className={btnCls}>
        <Minus className="h-3.5 w-3.5" />
      </button>

      {onTogglePreview && (
        <>
          <span className="mx-0.5 h-4 w-px bg-[var(--hairline-soft)]" />
          <button
            type="button"
            aria-label="实时预览"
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
          aria-label={fullscreen ? '退出全屏' : '全屏编辑'}
          onClick={onToggleFullscreen}
          className={btnCls}
        >
          {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      )}
    </div>
  );
}
