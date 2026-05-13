import { DataQaClient } from '../../../components/data-qa-client';

export default function Page() {
  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-1">数据问答（自然语言 → SQL）</h1>
      <p className="text-xs text-slate-500 mb-4">老板视角：用中文直接问数据。系统会生成只读 SQL 在沙箱执行 + 给出归因。</p>
      <DataQaClient />
    </div>
  );
}
