'use client';
import * as React from 'react';
import { cn } from '../utils';

export interface SidebarItem {
  key: string;
  label: string;
  icon?: React.ReactNode;
  href?: string;
  badge?: number | string;
  onClick?: () => void;
  children?: SidebarItem[];
}

export interface SidebarProps {
  items: SidebarItem[];
  activeKey?: string;
  className?: string;
  header?: React.ReactNode;
  footer?: React.ReactNode;
  onSelect?: (item: SidebarItem) => void;
}

export function Sidebar({ items, activeKey, className, header, footer, onSelect }: SidebarProps) {
  return (
    <aside className={cn('flex flex-col w-60 border-r border-slate-200 bg-white', className)}>
      {header ? <div className="p-4 border-b border-slate-100">{header}</div> : null}
      <nav className="flex-1 overflow-y-auto p-2">
        {items.map((item) => (
          <SidebarRow key={item.key} item={item} activeKey={activeKey} onSelect={onSelect} depth={0} />
        ))}
      </nav>
      {footer ? <div className="p-3 border-t border-slate-100">{footer}</div> : null}
    </aside>
  );
}

function SidebarRow({ item, activeKey, onSelect, depth }: { item: SidebarItem; activeKey?: string; onSelect?: (i: SidebarItem) => void; depth: number }) {
  const [open, setOpen] = React.useState(true);
  const isActive = activeKey === item.key;
  const Tag: 'a' | 'button' = item.href ? 'a' : 'button';
  return (
    <div>
      <Tag
        href={item.href}
        onClick={() => {
          item.onClick?.();
          onSelect?.(item);
          if (item.children?.length) setOpen((v) => !v);
        }}
        className={cn(
          'w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors text-left',
          isActive ? 'bg-blue-50 text-blue-700 font-medium' : 'text-slate-700 hover:bg-slate-100',
        )}
        style={{ paddingLeft: 12 + depth * 12 }}
      >
        {item.icon ? <span className="w-4 h-4 flex items-center justify-center text-slate-500">{item.icon}</span> : null}
        <span className="flex-1">{item.label}</span>
        {item.badge !== undefined ? (
          <span className="text-xs bg-slate-200 text-slate-700 px-1.5 rounded">{item.badge}</span>
        ) : null}
      </Tag>
      {item.children?.length && open ? (
        <div>
          {item.children.map((c) => (
            <SidebarRow key={c.key} item={c} activeKey={activeKey} onSelect={onSelect} depth={depth + 1} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
