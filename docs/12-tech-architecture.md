# 12 · 技术架构（关键设计）

> 本篇不写 ER 图也不写代码——这是 PRD 阶段的"架构思考稿"，给 CTO / 架构师评审。每一节回答两个问题：**这个东西要支撑什么业务能力？关键决策是什么？**

## 1. 整体架构鸟瞰

```
                ┌──────────────────────────────────────┐
                │       客户端层                         │
                │  Widget · 工作台 Web · 移动 App · 桌面  │
                └──────────────────────────────────────┘
                              ↑
                              │ HTTPS / WSS
                              ↓
                ┌──────────────────────────────────────┐
                │       接入层（Edge）                   │
                │  CDN · WAF · DDoS · API Gateway       │
                │  WebSocket Gateway                    │
                └──────────────────────────────────────┘
                              ↑
                              ↓
                ┌──────────────────────────────────────┐
                │       业务服务层                       │
                │  ┌──────────┬──────────┬───────────┐  │
                │  │ Conversation │ Identity │ Routing │  │
                │  │ Service     │ Service  │ Engine  │  │
                │  └──────────┴──────────┴───────────┘  │
                │  ┌──────────┬──────────┬───────────┐  │
                │  │ Knowledge│ Channel  │ Tenant    │  │
                │  │ Base     │ Adapter  │ Admin     │  │
                │  └──────────┴──────────┴───────────┘  │
                └──────────────────────────────────────┘
                              ↑
                              ↓
                ┌──────────────────────────────────────┐
                │       AI Gateway                      │
                │  Prompt · Cache · Routing · Billing   │
                └──────────────────────────────────────┘
                              ↑
                              ↓
                ┌──────────────────────────────────────┐
                │       数据层                          │
                │  PG · Redis · pgvector · OSS · NATS   │
                └──────────────────────────────────────┘
                              ↑
                              ↓
                ┌──────────────────────────────────────┐
                │       外部依赖                        │
                │  LLM 供应商 · 渠道平台 · 支付 · 邮件   │
                └──────────────────────────────────────┘
```

## 2. 实时消息层

### 2.1 业务能力

- 访客 / 客服双向消息，端到端延迟 P95 ≤ 350ms。
- 单租户 1000+ 并发会话，全平台峰值 20000 QPS。
- 离线消息不丢失。
- 跨设备多端同步。

### 2.2 关键决策

#### 决策 1：WebSocket 自建 vs Pusher / Ably

**结论：自建。**

- 厂商锁定风险高（Pusher 月费按连接数 + 消息数计算，规模上去后成本失控）。
- 私有化客户必须自包含。
- 用 Redis Pub/Sub 起步，量大切 NATS / Kafka。

#### 决策 2：WebSocket 网关层架构

- Go 写的 stateless 网关，K8s 部署 N 个 pod。
- 客户端连接哈希到某个 pod（一致性哈希）。
- pod 维护 connection → user / tenant 映射。
- 跨 pod 消息通过 Redis Pub/Sub 广播。
- 单 pod 连接数上限 50000，扩容线性。

#### 决策 3：消息持久化

- 消息先写 Redis Stream（持久 + 至少一次）→ 消费者落 PostgreSQL（主存储）。
- Redis Stream 保留 7 天。
- 历史消息读 PG（按会话分页，时间倒序）。
- 大附件单独 OSS，PG 只存元数据。

#### 决策 4：消息顺序保证

- 单会话内消息严格有序（按 server timestamp + sequence number）。
- 跨会话不保证有序（无业务必要）。
- 客户端去重（基于 client_message_id 幂等）。

#### 决策 5：心跳与重连

- 客户端 30s 心跳，服务端 90s 不收心跳断开。
- 重连指数退避（1s / 2s / 4s / 8s / 30s）。
- 重连后增量拉取离线消息（基于最后已读 sequence）。

### 2.3 异常路径

- 客户端断网：本地队列 + 重连后批量发。
- 服务端 pod 宕机：客户端重连自动到另一 pod。
- Redis 宕机：降级到 PG 短轮询（5 秒）+ 告警。
- 全部下游不可用：客户端显示"无法连接"+ 本地存草稿。

## 3. 多租户隔离

### 3.1 业务能力

- 千租户场景，数据 / 配置 / 计费严格隔离。
- 旗舰客户可独占资源。
- 私有化客户单租户独立部署。

### 3.2 关键决策

#### 决策 1：隔离层级

| 层级 | SaaS 标准 | SaaS 旗舰 | 私有化 |
|-----|----------|----------|--------|
| 数据库 | 共享，行级 tenant_id | 共享 schema 独立 | 独立部署 |
| 缓存 | 共享，前缀隔离 | 独立实例 | 独立 |
| AI 配额 | 套餐池 | 独立 | 独立 |
| 计算 pod | 共享 | 独立节点 | 独立 |
| 网络 | 共享出口 | 独立出口 | VPC |

#### 决策 2：tenant_id 强制约束

- 所有业务表必须有 `tenant_id` 列 + 唯一索引前缀。
- ORM 层面拦截：所有查询必须显式带 tenant_id（中间件强制注入）。
- 单元测试 + 静态分析：禁止裸 SQL 漏掉 tenant_id。
- DB 层启用 Row-Level Security（旗舰客户独立 schema 时启用 schema 切换）。

#### 决策 3：私有化部署一键化

- Helm Chart 部署模板（K8s 主流场景）。
- Docker Compose 备选（小客户）。
- 全部依赖外置（PG / Redis / OSS）可独立部署或托管。
- 安装文档 ≤ 30 页，部署时长 ≤ 4 小时。

## 4. 路由引擎

### 4.1 业务能力

- 新会话进入 → 按规则分配到客服 / 机器人。
- 支持 8+ 策略（轮询 / 负载 / 满意度 / 同语言 / 技能 / 上次客服 / 抢单 / 加权组合）。
- 工作时段感知 / 客服状态感知。

### 4.2 关键决策

#### 决策 1：规则引擎选型

- 规则用 JSON DSL 表达（不引入完整规则引擎如 Drools）：

```json
{
  "match": {
    "channel": "whatsapp",
    "language": "ar",
    "intent_score": {">=": 80}
  },
  "route": {
    "skill_group": "海外客服",
    "strategy": "weighted",
    "weights": {"round_robin": 0.4, "satisfaction": 0.6}
  }
}
```

- 规则按优先级数组评估，命中即停。
- 后台用可视化编辑器生成 JSON。

#### 决策 2：客服选择算法

- 维护"可用客服池"（在线 + 未满载 + 技能匹配）。
- 按策略打分 → 取最高分。
- 同分随机（带轻微抖动）。
- 选择后立即"软锁"30 秒（防止短时间内被分太多）。

#### 决策 3：路由性能

- 路由决策延迟 ≤ 50ms。
- 客服状态走 Redis（每秒级更新）。
- 路由历史走 PG（异步写）。

## 5. 大消息 / 大附件处理

### 5.1 业务能力

- 文件 50MB 内、图片 20MB 内、视频 200MB 内。
- 客户端到 OSS 直传（不经过我们服务器）。
- 病毒扫描 + 内容审查。

### 5.2 关键决策

#### 决策 1：直传流程

```
客户端 → 我方 API 申请预签名 URL → 直接 PUT 到 OSS
       ↓
       完成后告诉我方 → 服务端记录元数据 + 触发审查
       ↓
       审查通过 → 消息可见
```

#### 决策 2：审查

- 病毒扫描：ClamAV（OSS 触发）。
- 图片鉴黄 / 鉴政：阿里云内容安全 / Cloudflare R2 + 自有模型。
- 文本反垃圾：自有规则 + LLM 兜底。
- 审查失败 → 文件标记 + 主管告警 + 不展示给客户。

## 6. 离线缓存与多端同步

### 6.1 业务能力

- 客服切设备：手机看了一半，PC 打开继续。
- 弱网场景：消息不丢。
- 1 周内的会话可离线浏览（移动 App）。

### 6.2 关键决策

#### 决策 1：客户端存储

- Web：IndexedDB（会话索引 + 消息近 1000 条 / 会话）。
- App：SQLite。
- 加密存储（设备指纹密钥）。

#### 决策 2：多端同步

- 每个客户端维护 last_synced_seq。
- 上线后增量拉取（GET /sync?since=xxx）。
- 客户端冲突合并：以 server timestamp 为准。

## 7. 端到端加密（高级特性）

### 7.1 业务能力

- 旗舰 / 私有化客户可启用：消息内容服务端不可读。

### 7.2 关键决策

#### 决策 1：协议选型

- 不重新发明，参考 Signal Protocol 的 X3DH + Double Ratchet。
- 仅消息文本和元数据外加密；附件用 KMS 派生密钥加密后存 OSS。
- 服务端只看见密文 + 元数据（时间 / 大小 / 类型）。

#### 决策 2：密钥管理

- 客户端生成长期 + 短期密钥对。
- 私钥存设备 secure storage（Web 用 IndexedDB + WebCrypto，App 用 keychain / keystore）。
- 服务端只存公钥。
- 客户自管根 CA（HSM / KMS）→ 企业可审计。

#### 决策 3：AI 功能在 E2EE 下的取舍

- AI Copilot / 翻译 / 质检在 E2EE 模式下默认关闭。
- 客户可选"端上 AI"：模型在客户端跑（量化模型 / WebGPU）。
- 或"AI 网关脱离服务端"：客户自建 AI 代理 → 服务端永远拿不到明文。

## 8. AI Gateway

### 8.1 业务能力

- 统一 LLM 调用入口。
- 模型切换 / Prompt 版本管理 / 缓存 / 计费 / 速率限制 / 故障降级。

### 8.2 关键决策

#### 决策 1：Prompt 即代码

- Prompt 模板存 Git 仓库，版本化。
- 部署时打包到服务镜像，不在数据库存 Prompt。
- A/B 测试通过版本号灰度。

#### 决策 2：缓存策略

- 完全相同 query + context hash → Redis 缓存（5 分钟）。
- Anthropic Prompt Caching API 自动启用（system prompt 命中率高）。
- 知识库 RAG embedding 全量缓存。

#### 决策 3：模型路由

- 业务模块声明所需能力（短回复 / 长上下文 / 工具调用 / 翻译 / 嵌入）。
- Gateway 根据当前租户配置 + 负载 + 成本选择具体模型。
- 失败自动降级（Claude → GPT → DeepSeek）。

#### 决策 4：计量

- 每次调用记录：tenant_id / module / model / input_tokens / output_tokens / cache_hit。
- 实时计入租户用量 + 计费。
- 日终对账（防止 LLM 厂商账单不一致）。

#### 决策 5：故障演练

- 主模型超时 200ms 兜底切备模型。
- 全模型不可用：返回友好"AI 暂时繁忙"+ 切人工。
- 月度模拟厂商断网。

## 9. 多渠道适配层

### 9.1 业务能力

- 每个渠道一个 Adapter，新渠道接入 ≤ 1 周。
- 统一抽象（消息类型 / 客户身份 / 凭证）。

### 9.2 关键决策

#### 决策 1：Adapter 接口

```typescript
interface ChannelAdapter {
  channel: string;
  receive(payload: ChannelPayload): Promise<UnifiedMessage>;
  send(msg: UnifiedMessage): Promise<DeliveryResult>;
  validateCredentials(): Promise<boolean>;
  listTemplates?(): Promise<Template[]>;
  // optional capabilities
}
```

- 每个渠道实现该接口。
- 不支持的能力返回 `NotSupported`。

#### 决策 2：异步还是同步

- 全部异步走消息总线（NATS）。
- 入站：Webhook → 我方 API → 投递 NATS → Adapter 转换 → 投递 Conversation Service。
- 出站：Conversation Service 发起 → NATS → Adapter 转换 → 调用渠道 API。

#### 决策 3：渠道凭证管理

- 凭证加密存 PG（KMS 包裹）。
- 凭证刷新（OAuth refresh token）自动化。
- 凭证过期告警。

## 10. 移动 App 推送

### 10.1 业务能力

- 客服离开 App 后仍能收到通知。
- iOS / Android / 国内厂商通道。

### 10.2 关键决策

#### 决策 1：推送服务选型

- iOS：APNs（Apple 官方）。
- Android 海外：FCM。
- Android 国内：小米推送 / 华为 HMS / OPPO / VIVO / 魅族 → 用极光 / 个推统一封装（或自建路由）。

#### 决策 2：推送内容

- 默认推送只含"有新消息"提示（合规场景）。
- 高级模式：推送消息预览 + 客户头像（可关）。
- 静默推送用于唤起 App 拉取新数据。

#### 决策 3：去重

- 推送 + WebSocket 双通道：以最先到达者为准，另一个 dedupe。

## 11. 数据库分层

### 11.1 业务能力

- 千租户场景，单库可控。
- 大客户上来后能水平扩展。

### 11.2 关键决策

#### 决策 1：主库

- PostgreSQL 16，单库 100 + 表起步。
- 高负载表分区（按 tenant_id + 月）：messages / conversations / events。
- pgvector 扩展用于知识库 embedding 检索。

#### 决策 2：读写分离

- 主库写 + 多个只读副本（读分析 / 报表 / 自然语言问答）。
- 读延迟 ≤ 1 秒（流复制）。

#### 决策 3：分库分表（量大后）

- 按租户 ID hash 分库（10 库起步）。
- 部分大表（messages）按月分区。
- 切分边界控制在租户级别，避免跨库 join。

#### 决策 4：冷热分离

- 6 个月内的会话热数据在主库。
- 6 个月+ 的归档到对象存储（Parquet 格式，给 Athena / ClickHouse 查报表）。

## 12. 知识库 / RAG 架构

### 12.1 流程

```
知识库文档 → chunk → embedding → pgvector
                                    ↑
                                    │
        客户问题 → embedding → 向量检索 + BM25 → 重排 → LLM 生成 → 回复
```

### 12.2 关键决策

- 单库 pgvector 起步，量大切 Qdrant / Weaviate。
- 混合搜索：BM25 + vector → fusion ranking。
- 多阶段重排：Cohere Rerank 或自研轻量模型。
- 元数据过滤：租户 / 渠道 / 客户群。

## 13. 灰度与发布

### 13.1 能力

- 单租户灰度（精确到租户）。
- 单功能灰度（按 feature flag）。
- 5% / 20% / 50% / 100% 阶梯。

### 13.2 工具

- 自研 feature flag 服务（参考 LaunchDarkly）。
- 灰度同时埋点 → 看灰度组 vs 对照组指标差异。
- 异常自动回滚。

## 14. 关键开源依赖审计

| 依赖 | 用途 | 许可 | 风险评估 |
|-----|-----|-----|---------|
| Next.js | 主框架 | MIT | 低 |
| Prisma | ORM | Apache 2.0 | 低 |
| Postgres | DB | PostgreSQL License | 极低 |
| Redis | 缓存 | RSALv2 / SSPL（部分） | 注意 7.x 后许可 → 用 KeyDB / Valkey 备选 |
| pgvector | 向量扩展 | PostgreSQL License | 低 |
| NATS | 消息总线 | Apache 2.0 | 低 |
| BullMQ | 任务队列 | MIT | 低 |
| shadcn/ui | UI 组件 | MIT（源码自管） | 极低 |
| Tailwind CSS | 样式 | MIT | 低 |
| Hono | API 框架 | MIT | 低 |
| Electron | 桌面 | MIT | 低 |
| React Native | 移动 | MIT | 低 |

## 15. 开放接口（API / Webhook / MCP）

### 15.1 API 设计

- OpenAPI 3.1 规范。
- RESTful + 必要场景 GraphQL。
- 版本化（URL 前缀 /v1）。
- 速率限制（按 Key 等级）。
- 幂等键支持（Idempotency-Key 头）。

### 15.2 Webhook

- 50+ 事件类型。
- 签名验证（HMAC-SHA256）。
- 重试策略：指数退避，最多 24 小时。
- 调用日志保留 30 天。

### 15.3 MCP Server

- 实现 Anthropic MCP 协议。
- 工具列表：query_conversations / send_message / create_ticket / search_kb / agent_status...
- 权限范围按 Token 控制。
- 调用日志独立审计。

## 16. 监控与告警

### 16.1 业务指标

- 消息延迟（P50 / P95 / P99）。
- 异常率（API 错误 / WebSocket 断连）。
- AI Token 消耗（按租户 / 模块）。
- 会话 / 客户 / 客服 增长率。

### 16.2 系统指标

- 节点 CPU / 内存 / 磁盘。
- DB QPS / 慢查询 / 连接数。
- Redis 内存 / 命中率。
- WebSocket 连接数 / 消息吞吐。

### 16.3 告警分级

- P0（消息收发不可用）：电话 + 短信 + 飞书全员推送。
- P1（部分功能异常）：飞书 + 短信。
- P2（性能下降）：飞书。
- P3（容量告警）：邮件。

## 17. 未来演进方向（架构层）

- **多区域多活**：北京 + 上海 + 新加坡 + 美西 多活，DNS / Anycast 引流。
- **边缘计算**：Widget 静态资源 + AI 翻译边缘节点（Cloudflare Workers）。
- **AI Agent 平台化**：暴露 SDK 让客户写自己的 Agent。
- **国产数据库平移**：从 PG 平迁到 OceanBase / TDSQL（旗舰 / 信创需要）。

---

*本篇约 3700 字。文档系列完结。*
