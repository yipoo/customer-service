import { requireSession } from '../../../lib/session';
import { prisma, applyTenantIsolation, withTenant } from '@cs/shared-db';
import { WidgetEditor } from '../../../components/widget-editor';

applyTenantIsolation(prisma);
export const dynamic = 'force-dynamic';

export default async function Page() {
  const s = await requireSession();
  const data = await withTenant({ organizationId: s.organizationId, userId: s.userId, role: s.role }, async () => {
    const channel = await prisma.channel.findFirst({ where: { type: 'web_widget' } });
    const org = await prisma.organization.findUnique({ where: { id: s.organizationId } });
    return { channel, org };
  });
  return (
    <div className="p-6">
      <h1 className="text-xl font-semibold mb-4">Widget 装修</h1>
      <WidgetEditor
        orgSlug={data.org!.slug}
        initial={(data.channel?.config as Record<string, unknown>) ?? {}}
        channelId={data.channel!.id}
      />
    </div>
  );
}
