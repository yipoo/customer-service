'use client';
import { useRouter } from 'next/navigation';

export function LogoutLink() {
  const router = useRouter();
  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  };
  return <button onClick={logout} className="text-xs text-slate-400 hover:text-white">退出</button>;
}
