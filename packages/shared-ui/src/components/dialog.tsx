'use client';
import * as React from 'react';
import { cn } from '../utils';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export function Dialog({ open, onClose, title, description, children, footer, size = 'md' }: DialogProps) {
  React.useEffect(() => {
    function onEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    if (open) document.addEventListener('keydown', onEsc);
    return () => document.removeEventListener('keydown', onEsc);
  }, [open, onClose]);

  if (!open) return null;
  const sizes = { sm: 'max-w-sm', md: 'max-w-md', lg: 'max-w-lg', xl: 'max-w-2xl' };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className={cn('relative bg-white rounded-lg shadow-xl w-full mx-4', sizes[size])} role="dialog" aria-modal="true">
        {title ? (
          <div className="p-4 border-b border-slate-100">
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {description ? <p className="text-sm text-slate-500 mt-1">{description}</p> : null}
          </div>
        ) : null}
        <div className="p-4">{children}</div>
        {footer ? <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex justify-end gap-2">{footer}</div> : null}
      </div>
    </div>
  );
}
