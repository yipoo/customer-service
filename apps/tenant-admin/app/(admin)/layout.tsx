import { redirect } from 'next/navigation';
import { getSession } from '../../lib/session';
import { AdminTopBar } from '../../components/topbar';
import { AdminNav } from '../../components/admin-nav';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  if (!s) redirect('/login');
  return (
    <div className="h-screen flex flex-col bg-slate-50">
      <AdminTopBar name={s.name} email={s.email} role={s.role} />
      <div className="flex-1 flex overflow-hidden">
        <AdminNav role={s.role} />
        <main className="flex-1 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
