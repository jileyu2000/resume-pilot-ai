# 职跃简历工作台

一个可公开推广的 AI 简历优化工作流。用户可以直接导入 PDF / Word .docx / TXT / Markdown 简历文件，也可以手动粘贴简历；再粘贴岗位 JD 后，生成岗位匹配度、关键词差距、优化建议、Markdown 投递稿和面试准备点。

## 核心能力

- PDF / Word .docx / TXT / Markdown 简历导入
- DeepSeek AI 简历优化
- ATS 关键词差距提示
- Markdown 投递稿导出
- 独立隐私政策页
- Vercel、Cloudflare Pages、GitHub Pages 三种发布方式

## 本地启动

```powershell
cmd /c npm install
cmd /c npm run dev
```

## 检查

```powershell
cmd /c npm run check
```

## DeepSeek 配置

复制 `.env.example` 为 `.env`，填写：

```text
AI_PROVIDER=deepseek
DEEPSEEK_API_KEY=你的 DeepSeek API Key
DEEPSEEK_MODEL=deepseek-v4-flash
```

没有 DeepSeek API Key 时，后端会切换到本地规则模式。

## 发布到 GitHub Pages

项目已包含 `.github/workflows/deploy-pages.yml`。推送到 GitHub 仓库的 `main` 分支后，GitHub Actions 会自动构建并发布 `dist`。

GitHub Pages 只托管静态页面，不能运行 DeepSeek 后端接口。为了保证 GitHub 版也能使用真实 AI，页面在 `github.io` 域名下会调用已经部署好的 Vercel API：

```text
https://resume-pilot-ai-six.vercel.app/api/optimize
```

## 隐私说明

导入文件会先在浏览器本地识别文本。只有用户点击“开始优化”时，识别后的简历文本和岗位描述才会发送给后端接口和 AI 服务商。当前版本不连接自有数据库，不会主动保存用户简历。
