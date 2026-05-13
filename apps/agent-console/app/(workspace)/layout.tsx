import { redirect } from 'next/navigation';
import { getSession } from '../../lib/session';
import { TopBar } from '../../components/topbar';
import { LeftNav } from '../../components/left-nav';

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  if (!s) redirect('/login');
  return (
    <div className="h-screen flex flex-col bg-slate-50">
      <TopBar name={s.name} email={s.email} role={s.role} />
      <div className="flex-1 flex overflow-hidden">
        <LeftNav role={s.role} />
        <main className="flex-1 overflow-hidden">{children}</main>
      </div>
    </div>
  );
}
