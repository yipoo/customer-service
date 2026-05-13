# 私有化部署（Docker Compose 一键起）

## 1. 硬件

- 最低：4 核 / 8GB / SSD 100GB（仅 POC / 小客户）
- 推荐：4 节点 × 16 核 64GB / SSD 2TB / 内网千兆

## 2. 一键启动

```bash
# 1. 克隆代码
git clone <your-private-repo> /opt/cs-saas && cd /opt/cs-saas

# 2. 拷贝环境变量
cp .env.example .env
# 编辑 .env，填入：
#   DATABASE_URL / REDIS_URL / S3_* / KMS_MASTER_KEY / AUTH_JWT_SECRET
#   ANTHROPIC_API_KEY 或 DEEPSEEK_API_KEY（可选，没填走 mock）

# 3. 起依赖服务
docker compose up -d postgres redis minio

# 4. 安装 + 初始化 DB
pnpm install
pnpm db:push
pnpm db:seed   # 生成 demo 数据，生产可跳过

# 5. 启动所有应用
pnpm dev       # 或 pnpm build && pnpm start
```

应用端口：

| 应用 | 端口 |
|------|------|
| 客服工作台 | 3001 |
| 客户后台 | 3002 |
| 平台超管 | 3003 |
| 访客 widget | 3010 |
| 实时网关 | 4000 |

## 3. 反向代理（Nginx 示例）

```nginx
server {
  server_name cs.example.com;
  listen 443 ssl http2;
  ssl_certificate /etc/ssl/cs.crt;
  ssl_certificate_key /etc/ssl/cs.key;
  add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

  location /agent/ { proxy_pass http://localhost:3001/; }
  location /admin/ { proxy_pass http://localhost:3002/; }
  location /platform/ { proxy_pass http://localhost:3003/; }
  location /widget/ { proxy_pass http://localhost:3010/; }
  location /embed.js { proxy_pass http://localhost:3010/embed.js; }
  location /api/visitor/ { proxy_pass http://localhost:3010/api/visitor/; }
  location /ws { proxy_pass http://localhost:4000; proxy_http_version 1.1; proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection upgrade; }
}
```

## 4. 升级

```bash
git pull
pnpm install
pnpm db:push  # auto-migrate
pm2 reload all  # 或 systemctl restart cs-*
```

## 5. 国产化（信创）

详见 `docs/deploy-creditech.md`。
