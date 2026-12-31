import React, { useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Calendar,
  Eraser,
  Highlighter,
  IndentDecrease,
  IndentIncrease,
  Italic,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Minus,
  Pilcrow,
  Redo2,
  RemoveFormatting,
  Scissors,
  Search,
  Strikethrough,
  Subscript,
  Superscript,
  Table as TableIcon,
  Underline,
  Undo2,
  X,
} from 'lucide-react';
import { cn } from '../../lib/cn';

const SYMBOLS = ['₹', '§', '—', '•', '✓', '№', '°', '±', '©', '®', '→', '½'];
const FONT_FAMILIES = [
  'Times New Roman',
  'Georgia',
  'Arial',
  'Calibri',
  'Noto Sans Devanagari',
  'Courier New',
];
const FONT_SIZES = [9, 10, 11, 12, 13, 14, 16, 18, 20, 24];

interface RibbonBtnProps {
  onClick: () => void;
  title: string;
  active?: boolean;
  children: React.ReactNode;
}

const RibbonBtn: React.FC<RibbonBtnProps> = ({ onClick, title, active, children }) => (
  <button
    type="button"
    title={title}
    aria-label={title}
    onMouseDown={(e) => e.preventDefault()}
    onClick={onClick}
    className={cn(
      'w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0',
      active
        ? 'bg-[#0A2E2E] text-white dark:bg-teal-500 dark:text-[#061D1D]'
        : 'text-[#1D2B2A] dark:text-slate-200 hover:bg-[#E4F2ED] dark:hover:bg-white/10'
    )}
  >
    {children}
  </button>
);

export interface WordEditorRibbonProps {
  fontFamily: string;
  onFontFamilyChange: (font: string) => void;
  lineSpacing: string;
  onLineSpacingChange: (spacing: string) => void;
  pageMargin: 'Standard' | 'Narrow' | 'Wide';
  onPageMarginChange: (m: 'Standard' | 'Narrow' | 'Wide') => void;
  onExec: (cmd: string, val?: string) => void;
  onFontSize: (pt: number) => void;
  onBlockStyle: (style: 'normal' | 'heading' | 'subject' | 'indented') => void;
  onCaseTransform: (mode: 'upper' | 'lower' | 'title' | 'sentence') => void;
  onToggleFirstLineIndent: () => void;
  onInsertTable: (rows: number, cols: number) => void;
  onInsertText: (text: string) => void;
  onInsertPageBreak: () => void;
  onClearPage: () => void;
  onFindReplace: (findStr: string, replaceStr: string, replaceAll: boolean) => number;
  countMatches: (findStr: string) => number;
  focusMode: boolean;
  onToggleFocusMode: () => void;
}

export const WordEditorRibbon: React.FC<WordEditorRibbonProps> = ({
  fontFamily,
  onFontFamilyChange,
  lineSpacing,
  onLineSpacingChange,
  pageMargin,
  onPageMarginChange,
  onExec,
  onFontSize,
  onBlockStyle,
  onCaseTransform,
  onToggleFirstLineIndent,
  onInsertTable,
  onInsertText,
  onInsertPageBreak,
  onClearPage,
  onFindReplace,
  countMatches,
  focusMode,
  onToggleFocusMode,
}) => {
  const [currentPt, setCurrentPt] = useState(12);
  const [tableOpen, setTableOpen] = useState(false);
  const [tableHover, setTableHover] = useState<{ r: number; c: number }>({ r: 3, c: 3 });
  const [symbolsOpen, setSymbolsOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [lastReplaced, setLastReplaced] = useState<number | null>(null);

  const matchCount = findOpen && findText ? countMatches(findText) : 0;

  const stepFont = (delta: number) => {
    const next = Math.max(9, Math.min(24, currentPt + delta));
    setCurrentPt(next);
    onFontSize(next);
  };

  return (
    <div className="glass-porcelain rounded-2xl p-2 space-y-1.5 no-print border border-[#0A2E2E]/12 dark:border-white/10">
      {/* Row 1: History, Font, Size, Style, Emphasis, Case, Colors */}
      <div className="flex flex-wrap items-center gap-1 pb-1.5 border-b border-[#0A2E2E]/8 dark:border-white/8">
        <RibbonBtn onClick={() => onExec('undo')} title="Undo (Ctrl+Z)"><Undo2 size={14} /></RibbonBtn>
        <RibbonBtn onClick={() => onExec('redo')} title="Redo (Ctrl+Y)"><Redo2 size={14} /></RibbonBtn>
        <span className="w-px h-5 bg-[#0A2E2E]/12 dark:bg-white/15 mx-0.5" />

        <select
          value={fontFamily}
          onChange={(e) => onFontFamilyChange(e.target.value)}
          className="h-7 px-2 rounded-lg text-[11px] font-semibold bg-white dark:bg-black/30 border border-[#0A2E2E]/12 dark:border-white/15 outline-none max-w-[140px]"
          title="Font Family"
        >
          {FONT_FAMILIES.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>

        <select
          value={currentPt}
          onChange={(e) => {
            const pt = Number(e.target.value);
            setCurrentPt(pt);
            onFontSize(pt);
          }}
          className="h-7 px-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-black/30 border border-[#0A2E2E]/12 dark:border-white/15 outline-none"
          title="Font Size"
        >
          {FONT_SIZES.map((s) => (
            <option key={s} value={s}>{s}pt</option>
          ))}
        </select>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => stepFont(1)}
          title="Increase Font Size"
          className="h-7 px-1.5 rounded-lg text-[11px] font-extrabold hover:bg-[#E4F2ED] dark:hover:bg-white/10 cursor-pointer"
        >
          A+
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => stepFont(-1)}
          title="Decrease Font Size"
          className="h-7 px-1.5 rounded-lg text-[11px] font-extrabold hover:bg-[#E4F2ED] dark:hover:bg-white/10 cursor-pointer"
        >
          A-
        </button>

        <select
          defaultValue=""
          onChange={(e) => {
            if (e.target.value) onBlockStyle(e.target.value as any);
            e.target.value = '';
          }}
          className="h-7 px-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-black/30 border border-[#0A2E2E]/12 dark:border-white/15 outline-none"
          title="Paragraph Style"
        >
          <option value="">Style</option>
          <option value="normal">Normal</option>
          <option value="heading">Heading</option>
          <option value="subject">Subject Bold</option>
          <option value="indented">Indented Para</option>
        </select>

        <span className="w-px h-5 bg-[#0A2E2E]/12 dark:bg-white/15 mx-0.5" />

        <RibbonBtn onClick={() => onExec('bold')} title="Bold (Ctrl+B)"><Bold size={14} /></RibbonBtn>
        <RibbonBtn onClick={() => onExec('italic')} title="Italic (Ctrl+I)"><Italic size={14} /></RibbonBtn>
        <RibbonBtn onClick={() => onExec('underline')} title="Underline (Ctrl+U)"><Underline size={14} /></RibbonBtn>
        <RibbonBtn onClick={() => onExec('strikeThrough')} title="Strikethrough"><Strikethrough size={14} /></RibbonBtn>
        <RibbonBtn onClick={() => onExec('superscript')} title="Superscript (x²)"><Superscript size={14} /></RibbonBtn>
        <RibbonBtn onClick={() => onExec('subscript')} title="Subscript (x₂)"><Subscript size={14} /></RibbonBtn>

        <select
          defaultValue=""
          onChange={(e) => {
            if (e.target.value) onCaseTransform(e.target.value as any);
            e.target.value = '';
          }}
          className="h-7 px-1.5 rounded-lg text-[11px] font-bold bg-white dark:bg-black/30 border border-[#0A2E2E]/12 dark:border-white/15 outline-none"
          title="Change Text Case"
        >
          <option value="">Aa</option>
          <option value="upper">UPPERCASE</option>
          <option value="lower">lowercase</option>
          <option value="title">Title Case</option>
          <option value="sentence">Sentence case</option>
        </select>

        <span className="w-px h-5 bg-[#0A2E2E]/12 dark:bg-white/15 mx-0.5" />

        <input
          type="color"
          title="Text Color"
          onChange={(e) => onExec('foreColor', e.target.value)}
          className="w-6 h-6 p-0 border border-[#0A2E2E]/15 rounded cursor-pointer bg-transparent"
        />
        <RibbonBtn onClick={() => onExec('hiliteColor', '#fff3a8')} title="Highlight Yellow">
          <Highlighter size={14} />
        </RibbonBtn>
        <RibbonBtn onClick={() => onExec('removeFormat')} title="Clear Formatting">
          <RemoveFormatting size={14} />
        </RibbonBtn>

        <button
          type="button"
          onClick={onToggleFocusMode}
          className={cn(
            'ml-auto inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer border transition-colors',
            focusMode
              ? 'bg-[#0A2E2E] text-white border-[#0A2E2E] dark:bg-teal-500 dark:text-[#061D1D]'
              : 'bg-white dark:bg-white/5 border-[#0A2E2E]/12 text-[#0A2E2E] dark:text-teal-200 hover:bg-[#E4F2ED]'
          )}
          title={focusMode ? 'Show Letter Composer Panel' : 'Expand Full-Width Word Mode'}
        >
          {focusMode ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
          <span className="hidden sm:inline">{focusMode ? 'Show Form' : 'Focus Mode'}</span>
        </button>
      </div>

      {/* Row 2: Paragraph, Margins, Insert, Symbols, Find/Replace */}
      <div className="flex flex-wrap items-center gap-1">
        <RibbonBtn onClick={() => onExec('justifyLeft')} title="Align Left"><AlignLeft size={14} /></RibbonBtn>
        <RibbonBtn onClick={() => onExec('justifyCenter')} title="Align Center"><AlignCenter size={14} /></RibbonBtn>
        <RibbonBtn onClick={() => onExec('justifyRight')} title="Align Right"><AlignRight size={14} /></RibbonBtn>
        <RibbonBtn onClick={() => onExec('justifyFull')} title="Justify"><AlignJustify size={14} /></RibbonBtn>

        <span className="w-px h-5 bg-[#0A2E2E]/12 dark:bg-white/15 mx-0.5" />

        <RibbonBtn onClick={() => onExec('insertUnorderedList')} title="Bullet List"><List size={14} /></RibbonBtn>
        <RibbonBtn onClick={() => onExec('insertOrderedList')} title="Numbered List"><ListOrdered size={14} /></RibbonBtn>
        <RibbonBtn onClick={() => onExec('outdent')} title="Decrease Indent"><IndentDecrease size={14} /></RibbonBtn>
        <RibbonBtn onClick={() => onExec('indent')} title="Increase Indent"><IndentIncrease size={14} /></RibbonBtn>
        <RibbonBtn onClick={onToggleFirstLineIndent} title="Toggle First-Line Indent (40px)"><Pilcrow size={14} /></RibbonBtn>

        <select
          value={lineSpacing}
          onChange={(e) => onLineSpacingChange(e.target.value)}
          className="h-7 px-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-black/30 border border-[#0A2E2E]/12 dark:border-white/15 outline-none"
          title="Line Spacing"
        >
          <option value="1">1.0×</option>
          <option value="1.15">1.15×</option>
          <option value="1.25">1.25×</option>
          <option value="1.5">1.5×</option>
          <option value="2">2.0×</option>
        </select>

        <select
          value={pageMargin}
          onChange={(e) => onPageMarginChange(e.target.value as any)}
          className="h-7 px-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-black/30 border border-[#0A2E2E]/12 dark:border-white/15 outline-none"
          title="Page Margins"
        >
          <option value="Standard">Margin: Normal</option>
          <option value="Narrow">Margin: Narrow</option>
          <option value="Wide">Margin: Wide</option>
        </select>

        <span className="w-px h-5 bg-[#0A2E2E]/12 dark:bg-white/15 mx-0.5" />

        {/* Table Picker Popover */}
        <div className="relative">
          <RibbonBtn onClick={() => { setTableOpen((v) => !v); setSymbolsOpen(false); }} active={tableOpen} title="Insert Table">
            <TableIcon size={14} />
          </RibbonBtn>
          {tableOpen && (
            <div className="absolute left-0 top-9 z-40 p-2.5 rounded-xl bg-white dark:bg-[#101818] border border-[#0A2E2E]/15 shadow-xl">
              <div className="text-[10px] font-bold text-[#5C625F] mb-1.5">
                Insert Table: {tableHover.r} × {tableHover.c}
              </div>
              <div className="grid grid-cols-5 gap-1">
                {Array.from({ length: 6 }).map((_, rIdx) =>
                  Array.from({ length: 5 }).map((__, cIdx) => {
                    const r = rIdx + 1;
                    const c = cIdx + 1;
                    const active = r <= tableHover.r && c <= tableHover.c;
                    return (
                      <button
                        key={`${r}-${c}`}
                        type="button"
                        onMouseEnter={() => setTableHover({ r, c })}
                        onClick={() => {
                          onInsertTable(r, c);
                          setTableOpen(false);
                        }}
                        className={cn(
                          'w-4 h-4 rounded-[3px] border cursor-pointer',
                          active ? 'bg-[#0D6B5E] border-[#0A2E2E]' : 'bg-slate-100 border-slate-300 dark:bg-white/10'
                        )}
                      />
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Symbols Picker */}
        <div className="relative">
          <button
            type="button"
            title="Insert Symbol (₹, §, №, —)"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => { setSymbolsOpen((v) => !v); setTableOpen(false); }}
            className={cn(
              'h-7 px-2 rounded-lg text-[11px] font-extrabold cursor-pointer',
              symbolsOpen
                ? 'bg-[#0A2E2E] text-white'
                : 'hover:bg-[#E4F2ED] dark:hover:bg-white/10 text-[#1D2B2A] dark:text-slate-200'
            )}
          >
            Ω
          </button>
          {symbolsOpen && (
            <div className="absolute left-0 top-9 z-40 p-2 rounded-xl bg-white dark:bg-[#101818] border border-[#0A2E2E]/15 shadow-xl grid grid-cols-6 gap-1 w-48">
              {SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onInsertText(sym);
                    setSymbolsOpen(false);
                  }}
                  className="h-7 rounded-lg hover:bg-[#E4F2ED] dark:hover:bg-white/10 font-bold text-xs cursor-pointer"
                >
                  {sym}
                </button>
              ))}
            </div>
          )}
        </div>

        <RibbonBtn onClick={() => onExec('insertHorizontalRule')} title="Insert Horizontal Line">
          <Minus size={14} />
        </RibbonBtn>
        <RibbonBtn
          onClick={() => onInsertText(new Date().toLocaleDateString('en-IN'))}
          title="Insert Today's Date"
        >
          <Calendar size={14} />
        </RibbonBtn>
        <RibbonBtn onClick={onInsertPageBreak} title="Insert Page Break">
          <Scissors size={14} />
        </RibbonBtn>
        <RibbonBtn onClick={() => setFindOpen((v) => !v)} active={findOpen} title="Find & Replace">
          <Search size={14} />
        </RibbonBtn>
        <RibbonBtn onClick={onClearPage} title="Clear Page">
          <Eraser size={14} />
        </RibbonBtn>
      </div>

      {/* Inline Find & Replace Drawer */}
      {findOpen && (
        <div className="pt-1.5 border-t border-[#0A2E2E]/10 flex flex-wrap items-center gap-1.5">
          <input
            value={findText}
            onChange={(e) => { setFindText(e.target.value); setLastReplaced(null); }}
            placeholder="Find text…"
            className="h-7 px-2.5 rounded-lg text-xs bg-white dark:bg-black/30 border border-[#0A2E2E]/15 outline-none w-36 sm:w-44"
          />
          <input
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
            placeholder="Replace with…"
            className="h-7 px-2.5 rounded-lg text-xs bg-white dark:bg-black/30 border border-[#0A2E2E]/15 outline-none w-36 sm:w-44"
          />
          {findText && (
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#E4F2ED] text-[#0A2E2E]">
              {matchCount} match{matchCount === 1 ? '' : 'es'}
            </span>
          )}
          <button
            type="button"
            disabled={!findText}
            onClick={() => setLastReplaced(onFindReplace(findText, replaceText, false))}
            className="h-7 px-2.5 rounded-lg bg-[#0A2E2E] text-white text-[11px] font-bold cursor-pointer disabled:opacity-40"
          >
            Replace Next
          </button>
          <button
            type="button"
            disabled={!findText}
            onClick={() => setLastReplaced(onFindReplace(findText, replaceText, true))}
            className="h-7 px-2.5 rounded-lg bg-[#C85A26] text-white text-[11px] font-bold cursor-pointer disabled:opacity-40"
          >
            Replace All
          </button>
          {lastReplaced !== null && (
            <span className="text-[10.5px] font-bold text-emerald-700">
              Replaced {lastReplaced}
            </span>
          )}
          <button
            type="button"
            onClick={() => setFindOpen(false)}
            className="ml-auto p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X size={13} />
          </button>
        </div>
      )}
    </div>
  );
};

export const A4MarginRuler: React.FC<{ leftMm: number; rightMm: number }> = ({ leftMm, rightMm }) => {
  const leftPct = (leftMm / 210) * 100;
  const rightPct = (rightMm / 210) * 100;
  return (
    <div
      className="no-print relative h-5 w-[210mm] mx-auto bg-[#F0ECE4] dark:bg-white/10 border border-[#0A2E2E]/10 rounded-t-md select-none overflow-hidden text-[8px] font-mono text-[#5C625F]"
      aria-hidden="true"
    >
      <div className="absolute inset-y-0 left-0 bg-[#0A2E2E]/12" style={{ width: `${leftPct}%` }} />
      <div className="absolute inset-y-0 right-0 bg-[#0A2E2E]/12" style={{ width: `${rightPct}%` }} />
      <div className="relative flex justify-between items-center h-full px-0.5">
        {Array.from({ length: 22 }).map((_, cm) => (
          <div key={cm} className="flex flex-col items-center leading-none">
            <span>{cm > 0 && cm < 21 ? cm : ''}</span>
            <span className="w-px h-1.5 bg-[#0A2E2E]/35" />
          </div>
        ))}
      </div>
    </div>
  );
};

export const WordStatusBar: React.FC<{
  words: number;
  chars: number;
  paragraphs: number;
  pages: number;
  language: string;
  zoom: number;
  onZoomChange: (z: number) => void;
}> = ({ words, chars, paragraphs, pages, language, zoom, onZoomChange }) => (
  <div className="no-print glass-chip rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[#475452] dark:text-[#CBD5D2]">
    <div className="flex flex-wrap items-center gap-3 font-mono">
      <span>{pages} Page{pages === 1 ? '' : 's'}</span>
      <span>•</span>
      <span>{words} Words</span>
      <span>•</span>
      <span>{chars} Chars</span>
      <span className="hidden sm:inline">•</span>
      <span className="hidden sm:inline">{paragraphs} Para{paragraphs === 1 ? '' : 's'}</span>
      <span className="hidden md:inline">•</span>
      <span className="hidden md:inline font-sans font-bold text-[#0D6B5E] dark:text-teal-300">{language}</span>
    </div>
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => onZoomChange(Math.max(65, zoom - 5))}
        className="w-5 h-5 rounded bg-black/5 dark:bg-white/10 font-bold cursor-pointer"
      >
        -
      </button>
      <input
        type="range"
        min={65}
        max={125}
        step={5}
        value={zoom}
        onChange={(e) => onZoomChange(Number(e.target.value))}
        className="w-24 accent-[#0D6B5E] cursor-pointer"
      />
      <button
        type="button"
        onClick={() => onZoomChange(Math.min(125, zoom + 5))}
        className="w-5 h-5 rounded bg-black/5 dark:bg-white/10 font-bold cursor-pointer"
      >
        +
      </button>
      <span className="font-mono w-9 text-right">{zoom}%</span>
    </div>
  </div>
);
