# StarryMail

基于 Cloudflare 的一站式液态玻璃域名邮箱平台

---

## 项目简介

只需要一个域名，就可以创建多个不同的邮箱。本项目支持部署到 Cloudflare Workers，无需独立服务器，低成本即可搭建属于自己的多域名邮箱服务。

## 功能介绍

- 💰 **低成本使用**：可部署到 Cloudflare Workers，降低服务器成本
- 💻 **响应式设计**：液态玻璃（Liquid Glass）界面，自动适配 PC 和大部分手机端浏览器
- 📧 **邮件收发**：基于 Cloudflare Email Routing 收信，集成 **Brevo** 发送邮件，支持填写多个发信密钥自动切换，并实时显示邮件是否送达
- ♻️ **最近删除与恢复**：误删邮件保留在最近删除中，支持随时一键恢复或永久清理
- 🛡️ **管理员功能**：支持用户与全站邮件管理，RBAC 角色权限控制对功能及资源进行限制
- 📦 **附件收发**：支持收发附件，使用 R2 对象存储保存和下载文件
- 🔔 **邮件推送**：接收邮件后可自动转发到 Telegram 机器人或自定义 Webhook
- 📡 **开放 API**：支持使用 API 批量生成用户、获取令牌与查询邮件
- 🔢 **验证码识别与翻译**：自动识别邮件验证码一键复制，支持多语言界面与邮件自动翻译
- 🚫 **垃圾邮件归类**：支持基于邮件头与规则自动识别并归类垃圾邮件
- 📈 **数据可视化**：对系统收发趋势、用户与邮件增长数据进行可视化展示
- 🎨 **个性化设置**：支持浅色/深色主题、站点名称、顶部滚动公告与自定义滚动速度
- 🤖 **人机验证**：集成 Turnstile 人机验证（开启 / 关闭 / 规则三模式），防止恶意批量注册

## 技术栈

- **平台**：[Cloudflare Workers](https://developers.cloudflare.com/workers/)
- **Web 框架**：[Hono](https://hono.dev/)
- **前端框架**：[React](https://react.dev/) + [Vite](https://vite.dev/)
- **UI 样式**：[Tailwind CSS](https://tailwindcss.com/)（Liquid Glass 液态玻璃设计）
- **邮件发送**：[Cloudflare Email Routing](https://developers.cloudflare.com/email-routing/) / [Brevo](https://www.brevo.com/)
- **数据库**：[Cloudflare D1](https://developers.cloudflare.com/d1/)
- **文件存储**：[Cloudflare R2](https://developers.cloudflare.com/r2/)
- **实时推送**：[Cloudflare Durable Objects](https://developers.cloudflare.com/durable-objects/)

## 目录结构

```text
StarryMail
├── apps
│   ├── worker                  # Worker 后端项目
│   │   ├── src
│   │   │   ├── db              # D1 数据库 Schema 与初始化
│   │   │   ├── routes          # API 与 Webhook 路由层
│   │   │   ├── services        # 邮件收发、Brevo、权限与管理服务层
│   │   │   ├── utils           # 解析、加密、验证码提取等工具
│   │   │   └── index.ts        # Worker 入口文件
│   │   ├── package.json        # 后端依赖
│   │   └── wrangler.toml       # Cloudflare Workers 配置
│   │
│   └── web                     # React 前端项目
│       ├── public              # 静态资源与图标
│       ├── src
│       │   ├── components      # 页面与液态玻璃 UI 组件
│       │   ├── lib             # API 请求、国际化与格式化工具
│       │   ├── App.tsx         # 入口组件
│       │   └── index.css       # 全局样式
│       ├── index.html          # 页面模板
│       └── package.json        # 前端依赖
│
├── docs
│   └── images                  # README 展示截图
└── packages
    └── shared                  # 前后端共享类型定义
```

## 快速部署（GitHub → Cloudflare Workers）

### 1. 准备工作
- 注册 [Cloudflare](https://dash.cloudflare.com/) 账号，并将域名托管到 Cloudflare。
- 注册 [Brevo](https://www.brevo.com/) 账号，获取发信 API Key 并完成发信域名验证。

### 2. 创建并部署 Worker
1. 在 Cloudflare 控制台进入 **Workers & Pages → Create → Import a repository**，选择本仓库。
2. 填写构建配置：
   - **构建命令**：`corepack enable && pnpm install && pnpm --filter web build && node scripts/prepare-wrangler.mjs`
   - **根目录**：`apps/worker`
3. 在 **构建 → 变量和机密（Build variables）** 中添加你的 D1 数据库 ID（开源仓库中无需提交个人数据库 ID）：
   - `D1_DATABASE_ID`：你在 Cloudflare 创建的 D1 数据库 UUID
   - `D1_DATABASE_NAME`（可选）：D1 数据库名称，默认 `starry-mail-db`

### 3. 绑定数据库与存储
- **D1 数据库**：通过上面的 `D1_DATABASE_ID` 自动绑定为变量名 `DB`（首次访问网页时会自动创建表结构，无需手动执行 SQL）。
- **R2 存储桶**（可选，用于保存附件）：在 `apps/worker/wrangler.toml` 中取消注释 `[[r2_buckets]]` 并填入你的桶名即可。

### 4. 配置环境变量
在 Worker 的 **Settings → Variables and Secrets** 中添加：

| 变量名 | 必需 | 用途说明 |
| :--- | :---: | :--- |
| `DOMAINS` | ✅ | 邮箱域名，多个用英文逗号分隔（如 `example.com,mail.example.com`） |
| `ADMIN_EMAIL` | ✅ | 管理员邮箱地址（如 `admin@example.com`） |
| `ADMIN_PASSWORD` | ✅ | 管理员登录密码 |
| `JWT_SECRET` | ✅ | JWT 密钥，输入任意随机长字符串即可 |
| `SITE_NAME` | ⭕ | 网站名称，默认 `StarryMail` |
| `BREVO_API_KEY` | ⭕ | Brevo 发信密钥（也可部署后在网页后台填写） |
| `BREVO_WEBHOOK_SECRET` | ⭕ | Brevo Webhook 回调密钥（可选） |

### 5. 开启转发与 Webhook
1. 在 Cloudflare 域名后台开启 **Email Routing（电子邮件路由）**，将 Catch-all 规则转发到该 Worker。
2. 在 Worker 中绑定自定义域名（如 `mail.example.com`）。
3. 如需实时更新已发送邮件的投递状态，在 Brevo 后台 **Transactional → Settings → Webhooks** 中填入 `https://你的域名/api/webhooks/brevo`。
4. 浏览器打开你的域名，使用 `ADMIN_EMAIL` 和 `ADMIN_PASSWORD` 登录即可开始使用。
