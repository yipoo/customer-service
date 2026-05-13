'use client';
import { useState } from 'react';

export function InviteButton() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('agent');
  const [msg, setMsg] = useState<string | null>(null);

  const submit = async () => {
    setMsg(null);
    const res = await fetch('/api/team/invite', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, name, role }),
    });
    const d = await res.json();
    if (d.ok) {
      setMsg('邀请成功，初始密码：' + d.data.tempPassword);
      setEmail('');
      setName('');
    } else {
      setMsg(d.error?.message ?? '邀请失败');
    }
  };

  return (
    <>
      <button onClick={() => setOpen(true)} className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 h-8 rounded-md">+ 邀请客服</button>
      {open ? (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg w-full max-w-sm p-4 shadow-xl">
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-sm font-semibold">邀请客服</h3>
              <button onClick={() => setOpen(false)} className="text-slate-400">✕</button>
            </div>
            <div className="space-y-2">
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="姓名" className="w-full h-9 px-3 rounded-md border text-sm" />
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="邮箱" className="w-full h-9 px-3 rounded-md border text-sm" />
              <select value={role} onChange={(e) => setRole(e.target.value)} className="w-full h-9 px-3 rounded-md border text-sm">
                <option value="agent">客服</option>
                <option value="manager">主管</option>
                <option value="qc">质检员</option>
                <option value="admin">管理员</option>
                <option value="billing">财务</option>
              </select>
              {msg ? <div className={msg.startsWith('邀请成功') ? 'text-xs text-emerald-700 bg-emerald-50 p-2 rounded' : 'text-xs text-red-600'}>{msg}</div> : null}
              <button onClick={submit} disabled={!email || !name} className="w-full bg-blue-600 disabled:opacity-50 text-white h-9 rounded-md text-sm">发送邀请</button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
