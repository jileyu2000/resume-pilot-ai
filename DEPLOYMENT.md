# 部署说明

## 推荐部署方式

这个项目支持两种部署方式：

- Cloudflare Pages：推荐用于公开推广，静态页面放在 `public`，接口放在 `functions/api`。
- Node Web Service：适合部署到 Render、Railway、Fly.io、云服务器或 Docker 环境。

## 环境变量

```text
AI_PROVIDER=deepseek
DEEPSEEK_API_KEY=你的 DeepSeek API Key
DEEPSEEK_MODEL=deepseek-v4-flash
PORT=4173
MAX_BODY_BYTES=1000000
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX=60
```

## Cloudflare Pages

登录：

```powershell
cmd /c npx wrangler login
```

写入 DeepSeek Secret：

```powershell
cmd /c npx wrangler pages secret put DEEPSEEK_API_KEY --project-name resume-pilot-ai
```

部署：

```powershell
cmd /c npx wrangler pages deploy public --project-name resume-pilot-ai
```

## 平台配置

- Health check path: `/api/health`
- Build output directory: `public`
- Build output directory: `dist`
- Functions directory: `functions`

## Docker

```powershell
docker build -t resume-pilot-ai .
docker run --env-file .env -p 4173:4173 resume-pilot-ai
```

## 上线建议

- 使用 HTTPS 域名。
- 给隐私政策页补充真实联系方式。
- 给 `/api/optimize` 配置平台级限流。
- 不要把 API Key 暴露到浏览器端。
- PDF 和 Word .docx 导入依赖浏览器端 CDN 脚本，部署环境需要允许加载 cdnjs 和 jsDelivr。
- 正式推广前准备 3-5 个不同岗位的示例简历和 JD。
