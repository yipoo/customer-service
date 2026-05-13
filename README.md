# Customer Service SaaS (v0)

> AI 原生 · 全渠道 · 开源可私有化的下一代客服 SaaS

本仓库是一份**完整的 v1.0 实现**，按 `docs/` 下 12 篇需求文档落地。

## 快速开始

```bash
# 1. 安装依赖（pnpm 10+）
pnpm install

# 2. 起本地服务
pnpm docker:up   # postgres + redis + minio + mailhog

# 3. 初始化数据库
pnpm db:push
pnpm db:seed

# 4. 起所有应用
pnpm dev
```

| 服务 | 端口 | 说明 |
|------|------|------|
| Agent Console | 3001 | 客服工作台 |
| Tenant Admin | 3002 | 客户后台 |
| Platform Admin | 3003 | 平台超管 |
| Widget Host | 3010 | 访客 widget |
| Realtime Gateway | 4000 | WebSocket 网关 |

## 项目结构

```
customer-service/
├── apps/
│   ├── widget/                # 访客 SDK + iframe
│   ├── agent-console/         # 客服工作台 Next.js
│   ├── tenant-admin/          # 客户后台 Next.js
│   ├── platform-admin/        # 平台超管 Next.js
│   └── realtime-gateway/      # WebSocket 网关
├── packages/
│   ├── shared-types/          # zod schema 与跨包类型
│   ├── shared-ui/             # shadcn/ui 组件库 + 设计 token
│   ├── shared-db/             # Prisma client + 多租户 helpers
│   ├── shared-auth/           # JWT / 2FA / SSO
│   ├── shared-ai/             # AI Gateway / 模型路由
│   ├── shared-messaging/      # 消息编解码 + E2E 加密
│   ├── shared-billing/        # Stripe / 用量
│   └── shared-channels/       # 多渠道适配器
├── prisma/
│   └── schema.prisma          # 单库多 schema
└── docs/                      # 12 篇需求文档
```

## 信息安全

按用户要求严格执行 12 条信息安全清单：

1. 多租户隔离 + Postgres RLS
2. 全程加密（传输 TLS、at-rest pgcrypto、可选 E2E）
3. JWT + 双因素 + 失败锁定
4. 不可篡改审计日志（hash chain）
5. 多键限流
6. CSP + DOMPurify + Prisma 防 SQLi
7. 敏感操作二次确认
8. 数据出境合规
9. KMS envelope encryption
10. 依赖安全扫描
11. API Key 体系
12. GDPR/个保法 数据删除权

详见 `docs/v0-implementation-report.md`。

## 部署

- **SaaS**：见 `docs/deploy-saas.md`
- **私有化（Docker Compose）**：见 `docs/deploy-self-hosted.md`
- **国产化（信创）**：见 `docs/deploy-creditech.md`

## 许可

前端 SDK 与 widget：MIT
服务端核心：商业许可（社区版 AGPL-3.0，企业版闭源）
