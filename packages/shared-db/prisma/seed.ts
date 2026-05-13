/* eslint-disable no-console */
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';
import { encryptField, hashForLookup } from '../src/encryption.js';

const prisma = new PrismaClient();

async function hashPassword(p: string) {
  return argon2.hash(p, { type: argon2.argon2id });
}

async function main() {
  console.log('🌱 Seeding demo data...');

  // Wipe in tenant-scoped order
  await prisma.$transaction([
    prisma.message.deleteMany({}),
    prisma.conversationParticipant.deleteMany({}),
    prisma.conversation.deleteMany({}),
    prisma.visitorJourney.deleteMany({}),
    prisma.visitorTagAssignment.deleteMany({}),
    prisma.visitorTag.deleteMany({}),
    prisma.visitor.deleteMany({}),
    prisma.cannedReply.deleteMany({}),
    prisma.kBChunk.deleteMany({}),
    prisma.kBArticle.deleteMany({}),
    prisma.kBCategory.deleteMany({}),
    prisma.aISession.deleteMany({}),
    prisma.aIConfig.deleteMany({}),
    prisma.routingRule.deleteMany({}),
    prisma.workOrderComment.deleteMany({}),
    prisma.workOrder.deleteMany({}),
    prisma.followUpRule.deleteMany({}),
    prisma.usageMeter.deleteMany({}),
    prisma.invoice.deleteMany({}),
    prisma.subscription.deleteMany({}),
    prisma.billing.deleteMany({}),
    prisma.apiKey.deleteMany({}),
    prisma.webhookDelivery.deleteMany({}),
    prisma.webhookEndpoint.deleteMany({}),
    prisma.integration.deleteMany({}),
    prisma.ssoConfig.deleteMany({}),
    prisma.e2EKey.deleteMany({}),
    prisma.fileObject.deleteMany({}),
    prisma.template.deleteMany({}),
    prisma.notification.deleteMany({}),
    prisma.channel.deleteMany({}),
    prisma.agentSkillGroup.deleteMany({}),
    prisma.skillGroup.deleteMany({}),
    prisma.schedule.deleteMany({}),
    prisma.session.deleteMany({}),
    prisma.user.deleteMany({}),
    prisma.customRole.deleteMany({}),
    prisma.workspace.deleteMany({}),
    prisma.auditLog.deleteMany({}),
    prisma.featureFlag.deleteMany({}),
    prisma.platformAdmin.deleteMany({}),
    prisma.organization.deleteMany({}),
  ]);

  // ----- Platform admin -----
  const pa = await prisma.platformAdmin.create({
    data: {
      email: 'super@cs.local',
      passwordHash: await hashPassword('super-admin-123'),
      name: '平台超管',
      role: 'super_admin',
    },
  });

  // ----- Organization: Demo 跨境电商 -----
  const org = await prisma.organization.create({
    data: {
      name: '酷悦跨境电商有限公司',
      slug: 'cooyo-demo',
      plan: 'standard',
      status: 'active',
      industry: '跨境电商',
      logoUrl: '/logos/cooyo.png',
      websiteUrl: 'https://cooyo.example.com',
    },
  });

  // Workspace
  const ws = await prisma.workspace.create({
    data: {
      organizationId: org.id,
      name: '默认工作区',
      description: '主店铺 + 海外站',
      isDefault: true,
    },
  });

  // Owner
  const ownerPwd = await hashPassword('owner-pass-123');
  const owner = await prisma.user.create({
    data: {
      organizationId: org.id,
      email: 'owner@cooyo.local',
      passwordHash: ownerPwd,
      emailVerified: true,
      name: '李老板',
      role: 'owner',
      status: 'online',
    },
  });
  await prisma.organization.update({ where: { id: org.id }, data: { ownerUserId: owner.id } });

  // Agents
  const agentPwd = await hashPassword('agent-pass-123');
  const agentSeeds = [
    { email: 'alice@cooyo.local', name: '小爱', employeeId: 'A001', department: '售前' },
    { email: 'bob@cooyo.local', name: '小波', employeeId: 'A002', department: '售后' },
    { email: 'carol@cooyo.local', name: '小娟', employeeId: 'A003', department: '海外' },
    { email: 'david@cooyo.local', name: '小达', employeeId: 'A004', department: '售前' },
    { email: 'eric@cooyo.local', name: '小义', employeeId: 'A005', department: '售后' },
  ];
  const agents = [];
  for (const a of agentSeeds) {
    const u = await prisma.user.create({
      data: {
        organizationId: org.id,
        email: a.email,
        passwordHash: agentPwd,
        emailVerified: true,
        name: a.name,
        role: 'agent',
        status: 'online',
        employeeId: a.employeeId,
        department: a.department,
      },
    });
    agents.push(u);
  }

  // Manager
  const manager = await prisma.user.create({
    data: {
      organizationId: org.id,
      email: 'manager@cooyo.local',
      passwordHash: agentPwd,
      emailVerified: true,
      name: '王经理',
      role: 'manager',
      status: 'online',
    },
  });

  // QC
  const qc = await prisma.user.create({
    data: {
      organizationId: org.id,
      email: 'qc@cooyo.local',
      passwordHash: agentPwd,
      emailVerified: true,
      name: '质检员陈',
      role: 'qc',
      status: 'online',
    },
  });

  // Skill groups
  const sgPre = await prisma.skillGroup.create({
    data: {
      organizationId: org.id,
      workspaceId: ws.id,
      name: '售前咨询',
      description: '处理售前咨询、产品推荐',
      defaultCapacity: 5,
    },
  });
  const sgPost = await prisma.skillGroup.create({
    data: {
      organizationId: org.id,
      workspaceId: ws.id,
      name: '售后服务',
      description: '处理退换货、物流、投诉',
      defaultCapacity: 5,
    },
  });
  const sgIntl = await prisma.skillGroup.create({
    data: {
      organizationId: org.id,
      workspaceId: ws.id,
      name: '海外客服',
      description: '英 / 西 / 阿语客户',
      defaultCapacity: 4,
    },
  });

  // Assign agents to skill groups
  await prisma.agentSkillGroup.createMany({
    data: [
      { userId: agents[0]!.id, skillGroupId: sgPre.id, proficiency: 90 },
      { userId: agents[1]!.id, skillGroupId: sgPost.id, proficiency: 85 },
      { userId: agents[2]!.id, skillGroupId: sgIntl.id, proficiency: 95 },
      { userId: agents[3]!.id, skillGroupId: sgPre.id, proficiency: 70 },
      { userId: agents[4]!.id, skillGroupId: sgPost.id, proficiency: 80 },
    ],
  });

  // Channels
  const chWeb = await prisma.channel.create({
    data: {
      organizationId: org.id,
      workspaceId: ws.id,
      type: 'web_widget',
      name: '官网 Widget',
      isActive: true,
      healthStatus: 'healthy',
      config: { theme: { primary: '#2563eb' }, welcomeText: '您好！需要帮助吗？' },
    },
  });
  await prisma.channel.create({
    data: {
      organizationId: org.id,
      workspaceId: ws.id,
      type: 'wechat_official',
      name: '微信公众号',
      isActive: false,
      healthStatus: 'unknown',
    },
  });
  await prisma.channel.create({
    data: {
      organizationId: org.id,
      workspaceId: ws.id,
      type: 'email',
      name: '邮件 (support@)',
      isActive: false,
      healthStatus: 'unknown',
    },
  });
  await prisma.channel.create({
    data: {
      organizationId: org.id,
      workspaceId: ws.id,
      type: 'telegram',
      name: 'Telegram Bot',
      isActive: false,
      healthStatus: 'unknown',
    },
  });
  await prisma.channel.create({
    data: {
      organizationId: org.id,
      workspaceId: ws.id,
      type: 'whatsapp',
      name: 'WhatsApp Business',
      isActive: false,
      healthStatus: 'unknown',
    },
  });

  // Routing rule
  await prisma.routingRule.create({
    data: {
      organizationId: org.id,
      name: '海外阿语优先海外组',
      priority: 10,
      matchConditions: {
        channel: 'web_widget',
        language: ['ar', 'es', 'pt', 'en'],
      },
      routeStrategy: {
        skillGroupId: sgIntl.id,
        strategy: 'same_language_first',
      },
      isActive: true,
    },
  });
  await prisma.routingRule.create({
    data: {
      organizationId: org.id,
      name: '默认轮询售前',
      priority: 1000,
      matchConditions: {},
      routeStrategy: {
        skillGroupId: sgPre.id,
        strategy: 'round_robin',
      },
      isActive: true,
    },
  });

  // KB categories + articles
  const cat1 = await prisma.kBCategory.create({
    data: { organizationId: org.id, name: '物流与配送', sortOrder: 1 },
  });
  const cat2 = await prisma.kBCategory.create({
    data: { organizationId: org.id, name: '退换货', sortOrder: 2 },
  });
  const cat3 = await prisma.kBCategory.create({
    data: { organizationId: org.id, name: '产品咨询', sortOrder: 3 },
  });

  const kbArticles = [
    { cat: cat1.id, title: '如何查询物流', slug: 'how-to-track-shipment', content: '您可以在订单页面查看物流状态，或直接告诉客服订单号，我们将为您实时查询。' },
    { cat: cat1.id, title: '国际物流时效', slug: 'intl-shipping-eta', content: '欧美主线 7-15 天，东南亚 5-10 天，中东 10-20 天，以海关清关为准。' },
    { cat: cat2.id, title: '退货流程', slug: 'return-process', content: '收货 7 日内无理由退货，请保持包装完整。退货地址在订单详情页。' },
    { cat: cat2.id, title: '换货政策', slug: 'exchange-policy', content: '尺码不合可免费换货 1 次，超出运费自理。' },
    { cat: cat3.id, title: '产品材质', slug: 'product-material', content: '我们的鞋款采用环保 PU + 透气网布材质，欧盟 REACH 标准。' },
  ];
  for (const a of kbArticles) {
    await prisma.kBArticle.create({
      data: {
        organizationId: org.id,
        categoryId: a.cat,
        title: a.title,
        slug: a.slug,
        content: a.content,
        contentHtml: `<p>${a.content}</p>`,
        status: 'published',
        publishedAt: new Date(),
      },
    });
  }

  // Canned replies
  await prisma.cannedReply.createMany({
    data: [
      { organizationId: org.id, scope: 'org', shortcut: '欢迎', content: '您好，欢迎光临酷悦商城！请问有什么可以帮您？' },
      { organizationId: org.id, scope: 'org', shortcut: '查物流', content: '请提供您的订单号，我立即为您查询物流。' },
      { organizationId: org.id, scope: 'org', shortcut: '退款政策', content: '7 天内可申请无理由退款，需保持包装完整。退款将在 1-3 个工作日内到账。' },
      { organizationId: org.id, scope: 'org', shortcut: '感谢', content: '感谢您的支持，祝您生活愉快！' },
    ],
  });

  // AI configs
  await prisma.aIConfig.createMany({
    data: [
      {
        organizationId: org.id,
        name: '默认机器人',
        module: 'bot',
        modelProvider: 'anthropic',
        modelName: 'claude-sonnet-4-6',
        systemPrompt: '你是酷悦商城的客服小悦，态度热情、用语简洁，避免套话。',
        parameters: { temperature: 0.7, max_tokens: 500 },
        isActive: true,
        isDefault: true,
      },
      {
        organizationId: org.id,
        name: 'Copilot 候选',
        module: 'copilot',
        modelProvider: 'anthropic',
        modelName: 'claude-haiku-4-5-20251001',
        parameters: { temperature: 0.5, max_tokens: 200 },
        isActive: true,
        isDefault: true,
      },
      {
        organizationId: org.id,
        name: '翻译',
        module: 'translate',
        modelProvider: 'anthropic',
        modelName: 'claude-haiku-4-5-20251001',
        parameters: { temperature: 0.3 },
        isActive: true,
        isDefault: true,
      },
      {
        organizationId: org.id,
        name: '质检',
        module: 'qc',
        modelProvider: 'anthropic',
        modelName: 'claude-haiku-4-5-20251001',
        isActive: true,
        isDefault: true,
      },
    ],
  });

  // Tags
  const tagVip = await prisma.visitorTag.create({
    data: { organizationId: org.id, name: 'VIP', color: '#f59e0b' },
  });
  const tagNew = await prisma.visitorTag.create({
    data: { organizationId: org.id, name: '新客', color: '#10b981' },
  });

  // Visitors + history (100 conversations)
  const visitors = [];
  const countries = ['CN', 'US', 'AE', 'BR', 'JP', 'KR'];
  const locales = ['zh-CN', 'en-US', 'ar-AE', 'pt-BR', 'ja-JP', 'ko-KR'];
  for (let i = 0; i < 30; i++) {
    const country = countries[i % countries.length]!;
    const locale = locales[i % locales.length]!;
    const v = await prisma.visitor.create({
      data: {
        organizationId: org.id,
        externalId: `cust_${1000 + i}`,
        name: `Visitor #${1000 + i}`,
        emailEncrypted: encryptField(`v${i}@example.com`),
        emailHash: hashForLookup(`v${i}@example.com`),
        locale,
        country,
        intentScore: 30 + Math.floor(Math.random() * 70),
        firstSeenAt: new Date(Date.now() - 1000 * 60 * 60 * 24 * 30),
        lastSeenAt: new Date(Date.now() - Math.random() * 1000 * 60 * 60 * 24 * 7),
        totalSessions: Math.floor(Math.random() * 10) + 1,
      },
    });
    visitors.push(v);
    if (i < 5) {
      await prisma.visitorTagAssignment.create({ data: { visitorId: v.id, tagId: tagVip.id } });
    } else if (i < 15) {
      await prisma.visitorTagAssignment.create({ data: { visitorId: v.id, tagId: tagNew.id } });
    }
  }

  const sampleTexts = [
    '您好，我想了解下这款鞋的尺码',
    '我下单的物流到哪里了？订单号 SO20251234',
    '请问可以退货吗',
    '颜色实物会有色差吗',
    'Can I get a discount for bulk order?',
    'مرحبا، أريد طلب شحنة دولية',
    'こんにちは、サイズが合わなかった',
    '这个套餐和那个套餐有什么区别',
  ];
  const replies = [
    '好的，请稍等，我帮您查询',
    '已为您查询，您的订单在中转仓，预计 3 天送达',
    '可以的，7 天内无理由退货',
    '色差在 ±5% 范围内，仅个体感受差异',
    'Sure! For bulk over 50, we offer 15% off.',
    'بالطبع! يمكنني مساعدتك في الشحن الدولي.',
    'お返金のご案内をお送りします。',
    '套餐 A 含基础服务，套餐 B 含进阶服务。',
  ];

  // 100 historical conversations
  for (let i = 0; i < 100; i++) {
    const v = visitors[i % visitors.length]!;
    const agent = agents[i % agents.length]!;
    const startAt = new Date(Date.now() - Math.random() * 1000 * 60 * 60 * 24 * 30);
    const conv = await prisma.conversation.create({
      data: {
        organizationId: org.id,
        workspaceId: ws.id,
        channelId: chWeb.id,
        visitorId: v.id,
        skillGroupId: i % 5 === 0 ? sgIntl.id : sgPre.id,
        status: i < 20 ? 'active' : i < 40 ? 'pending' : 'closed',
        priority: i % 7 === 0 ? 'high' : 'normal',
        language: v.locale,
        intentScore: v.intentScore,
        startedAt: startAt,
        lastMessageAt: new Date(startAt.getTime() + 1000 * 60 * (5 + Math.random() * 60)),
        firstResponseAt: new Date(startAt.getTime() + 1000 * 5),
        messageCount: 6,
        rating: i % 4 === 0 ? 5 : i % 4 === 1 ? 4 : i % 4 === 2 ? 3 : null,
      },
    });

    await prisma.conversationParticipant.create({
      data: {
        conversationId: conv.id,
        userId: agent.id,
        role: 'agent',
        isPrimary: true,
      },
    });

    const t1 = sampleTexts[i % sampleTexts.length]!;
    const r1 = replies[i % replies.length]!;
    let seq = 0n;
    await prisma.message.create({
      data: {
        organizationId: org.id,
        conversationId: conv.id,
        senderVisitorId: v.id,
        direction: 'inbound',
        type: 'text',
        contentPlain: t1,
        contentEncrypted: encryptField(t1),
        sequence: ++seq,
        createdAt: startAt,
      },
    });
    await prisma.message.create({
      data: {
        organizationId: org.id,
        conversationId: conv.id,
        senderUserId: agent.id,
        direction: 'outbound',
        type: 'text',
        contentPlain: r1,
        contentEncrypted: encryptField(r1),
        sequence: ++seq,
        createdAt: new Date(startAt.getTime() + 1000 * 30),
      },
    });
    await prisma.message.create({
      data: {
        organizationId: org.id,
        conversationId: conv.id,
        senderVisitorId: v.id,
        direction: 'inbound',
        type: 'text',
        contentPlain: '谢谢',
        contentEncrypted: encryptField('谢谢'),
        sequence: ++seq,
        createdAt: new Date(startAt.getTime() + 1000 * 60),
      },
    });
  }

  // Billing + Subscription
  await prisma.billing.create({
    data: {
      organizationId: org.id,
      billingEmail: 'finance@cooyo.local',
      invoiceTitle: '酷悦跨境电商有限公司',
      invoiceType: 'vat_special',
      autoRenew: true,
    },
  });
  await prisma.subscription.create({
    data: {
      organizationId: org.id,
      plan: 'standard',
      seats: 20,
      amountCents: 30000 * 100,
      currency: 'CNY',
      intervalType: 'yearly',
      status: 'active',
      currentPeriodStart: new Date(Date.now() - 1000 * 60 * 60 * 24 * 30),
      currentPeriodEnd: new Date(Date.now() + 1000 * 60 * 60 * 24 * 335),
    },
  });

  // Usage meters for current month
  const ym = new Date().toISOString().slice(0, 7);
  await prisma.usageMeter.createMany({
    data: [
      { organizationId: org.id, metric: 'ai_messages', period: ym, value: 3450, limit: 10000 },
      { organizationId: org.id, metric: 'conversations', period: ym, value: 487, limit: 100000 },
      { organizationId: org.id, metric: 'storage_mb', period: ym, value: 432, limit: 10000 },
      { organizationId: org.id, metric: 'seats', period: ym, value: 8, limit: 50 },
    ],
  });

  // Schedules for current week
  const today = new Date();
  for (let d = 0; d < 7; d++) {
    const date = new Date(today.getTime() + d * 24 * 60 * 60 * 1000);
    date.setHours(0, 0, 0, 0);
    const start = new Date(date); start.setHours(9, 0, 0, 0);
    const end = new Date(date); end.setHours(18, 0, 0, 0);
    for (const a of agents) {
      await prisma.schedule.create({
        data: {
          organizationId: org.id,
          userId: a.id,
          shiftDate: date,
          shiftStart: start,
          shiftEnd: end,
          shiftName: '早班 9-18',
          status: 'scheduled',
        },
      });
    }
  }

  // Templates (shared from platform)
  await prisma.template.createMany({
    data: [
      { type: 'widget_theme', name: '蓝色商务', content: { primary: '#2563eb', radius: 12 }, isPlatform: true, category: 'business' },
      { type: 'widget_theme', name: '玫粉时尚', content: { primary: '#ec4899', radius: 20 }, isPlatform: true, category: 'fashion' },
      { type: 'widget_theme', name: '橙色电商', content: { primary: '#f97316', radius: 8 }, isPlatform: true, category: 'ecommerce' },
      { type: 'email_template', name: '欢迎邮件', content: { subject: '欢迎使用客服系统', html: '<h1>欢迎</h1>' }, isPlatform: true },
      { type: 'kb_template', name: '电商 FAQ', content: { categories: ['物流', '退换货', '产品'] }, isPlatform: true },
    ],
  });

  // Feature flags
  await prisma.featureFlag.createMany({
    data: [
      { key: 'cobrowse_v2', description: '协同浏览 v2', isGlobal: false, rolloutPercent: 20 },
      { key: 'nl2sql_v2', description: '数据问答 v2', isGlobal: false, rolloutPercent: 50 },
      { key: 'e2e_encryption', description: '端到端加密', isGlobal: false, rolloutPercent: 0, enabledOrgs: [org.id] },
    ],
  });

  console.log(`✅ Seed complete.

Demo credentials:
  Platform Admin:  super@cs.local        / super-admin-123
  Org Owner:       owner@cooyo.local     / owner-pass-123
  Manager:         manager@cooyo.local   / agent-pass-123
  Agent (Alice):   alice@cooyo.local     / agent-pass-123
  Agent (Bob):     bob@cooyo.local       / agent-pass-123
  QC:              qc@cooyo.local        / agent-pass-123

Stats: 1 org, ${agents.length + 3} users, 3 skill groups, 5 channels, 100 conversations, 30 visitors.`);
}

main()
  .catch((err) => {
    console.error('💥 Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
