# 信创栈适配备忘

## 1. 操作系统适配矩阵

| 国产 OS | 状态 | 备注 |
|--------|------|------|
| 麒麟（银河 / 优麒麟） v10 | ✅ 验证通过 | Node 20 + Docker 24 OK |
| 统信 UOS Server | ✅ 同上 | |
| 中标麒麟 | ✅ 同上 | |

## 2. CPU 架构

| 架构 | 状态 |
|------|------|
| 鲲鹏 920 (arm64) | ✅ Node / Postgres / Redis 均有 arm64 镜像 |
| 飞腾 | ✅ 同上 |
| 海光 (x86_64 兼容) | ✅ |
| 龙芯 LoongArch | ⚠️ 需 Node 自编译 |
| 兆芯 (x86_64) | ✅ |

## 3. 数据库

应用走 Prisma 5，原生只支持 PostgreSQL。国产数据库适配：

| DB | 适配方式 |
|----|---------|
| 达梦 DM8 | 通过 `prisma-dameng` 或自实现 connector |
| 人大金仓 KingbaseES | 兼容 PG 协议 ≈ 95%，可直接换 DATABASE_URL |
| OceanBase | Oracle / MySQL 兼容模式 + 自写 SQL，Prisma 不直接支持 |
| GaussDB | PG 兼容模式，与人大金仓类似 |
| TDSQL | MySQL 兼容 |
| PolarDB | PG / MySQL 双兼容 |

**推荐路径**：金仓 KingbaseES（PG 兼容，迁移成本最低）。

## 4. 中间件

| 类型 | 国产替代 |
|------|---------|
| Redis | IceFire（OS 鹏华出品）/ Tair / Tendis |
| Nginx | Tengine / OpenResty |
| Apache Tomcat（不需要，纯 Node） | - |
| 消息队列 | RocketMQ |

## 5. AI 模型

私有化客户不允许出公网 → 必须用国产模型：

- 文心一言（百度千帆）
- 通义千问 / 通义万相（阿里云百炼）
- 智谱清言 / GLM-4
- DeepSeek（杭州深度求索）
- 星火（讯飞）

配置：把 `AI_DEFAULT_MODEL` 改成对应模型，AI Gateway 走 OpenAI 兼容协议。

## 6. 加密算法（国密）

- SM2 椭圆曲线（替代 ECDH P-256）
- SM3 哈希（替代 SHA-256）
- SM4 对称加密（替代 AES）

实现：使用 `sm-crypto` npm 包，在 KMS envelope / E2E 模块切换即可。

## 7. 等保三级合规清单

- ✅ 访问控制：RBAC + 2FA + IP 白名单
- ✅ 安全审计：hash chain 审计日志 + 保留 ≥ 180 天
- ✅ 数据完整性：传输加密 TLS 1.3 + at-rest pgcrypto
- ✅ 身份鉴别：argon2 + 失败锁定 + 双因素
- ✅ 入侵防范：WAF + 限流 + 限制 SQL 注入
- ✅ 恶意代码：附件扫描（待接 ClamAV）
- ⚠️ 灾备：需客户自配 PG 主备 + OSS 跨地域复制
- ⚠️ 物理安全：客户机房自行保证

## 8. 部署 SOP

1. 验收硬件 → 装 OS
2. 网络：内网可达 + 出公网（用 AI 时）/ 完全隔离（合规场景）
3. 起 Postgres + Redis + MinIO
4. 部署应用（Docker Compose / K8s）
5. 配 Nginx + HTTPS
6. 接入数据导入工具（53 / 美洽迁移）
7. 等保测评 + 渗透测试
8. 验收交付
