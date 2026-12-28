import { useState } from 'react';
import { ChevronDown, ChevronUp, BookOpen } from 'lucide-react';

interface FormulaItem {
  label: string;
  formula: string;
  note: string;
}

export function FormulaCard({
  title,
  items,
  defaultOpen = false,
}: {
  title: string;
  items: FormulaItem[];
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="border border-slate-200 dark:border-[#233142] bg-white dark:bg-[#111a24] rounded-lg overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-[#16212e] transition-colors"
      >
        <span className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <BookOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>{title}</span>
        </span>
        {open ? (
          <ChevronUp className="w-4 h-4 text-slate-500 dark:text-[#8ea0b5]" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-500 dark:text-[#8ea0b5]" />
        )}
      </button>
      {open && (
        <div className="border-t border-slate-200 dark:border-[#233142] px-4 py-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 bg-slate-50/60 dark:bg-[#0b1118]/50">
          {items.map((item) => (
            <div key={item.label} className="space-y-1">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {item.label}
              </div>
              <div className="font-mono text-[11px] text-blue-700 dark:text-blue-400 leading-relaxed">
                {item.formula}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-[#8ea0b5] leading-snug">
                {item.note}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
