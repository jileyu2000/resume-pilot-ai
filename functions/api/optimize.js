export async function onRequestPost({ request, env }) {
  try {
    const payload = await request.json();
    const result = await optimizeResume(payload, env);
    return json(result);
  } catch (error) {
    return json(
      {
        error: "服务暂时不可用，请稍后重试。",
        detail: error.message
      },
      500
    );
  }
}

export function onRequestOptions() {
  return json({}, 204);
}

export function onRequest() {
  return json({ error: "Method not allowed" }, 405);
}

async function optimizeResume(payload, env) {
  const resume = sanitizeText(payload.resume);
  const jobDescription = sanitizeText(payload.jobDescription);
  const targetRole = sanitizeText(payload.targetRole);
  const tone = sanitizeText(payload.tone || "professional");

  if (!resume || resume.length < 80) {
    return {
      mode: "local",
      error: "请先输入更完整的简历内容，至少包含经历、项目或技能。"
    };
  }

  if (!env.DEEPSEEK_API_KEY) {
    return localOptimize({ resume, jobDescription, targetRole });
  }

  try {
    return await deepSeekOptimize({ resume, jobDescription, targetRole, tone, env });
  } catch (error) {
    return {
      ...localOptimize({ resume, jobDescription, targetRole }),
      aiError: error.message,
      note: "AI 服务调用失败，已切换到本地规则版结果。"
    };
  }
}

function sanitizeText(value) {
  return String(value || "").trim().slice(0, 120_000);
}

async function deepSeekOptimize({ resume, jobDescription, targetRole, tone, env }) {
  const model = env.DEEPSEEK_MODEL || "deepseek-v4-flash";
  const instructions = [
    "你是一名资深招聘顾问和中文简历优化专家。",
    "你的任务是优化候选人的简历表达，提高岗位匹配度和 ATS 可读性。",
    "必须保持真实性：不要编造公司、学校、项目、数据、奖项或技能。",
    "如果需要候选人补充事实，用“待补充：...”标记。",
    "输出必须是严格 JSON，不要使用 Markdown 代码块。"
  ].join("\n");
  const input = {
    targetRole,
    tone,
    jobDescription,
    resume,
    outputSchema: {
      score: "0-100 number",
      summary: "string",
      keywords: ["string"],
      gaps: ["string"],
      suggestions: ["string"],
      optimizedResume: "string",
      coverLetterPitch: "string",
      interviewTalkingPoints: ["string"]
    }
  };

  const deepSeekResponse = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: instructions },
        { role: "user", content: JSON.stringify(input, null, 2) }
      ],
      response_format: { type: "json_object" },
      temperature: 0.2,
      max_tokens: 4500,
      stream: false
    })
  });

  const data = await deepSeekResponse.json();
  if (!deepSeekResponse.ok) {
    throw new Error(data.error?.message || "DeepSeek API 请求失败。");
  }

  const text = data.choices?.[0]?.message?.content?.trim() || "";
  const parsed = parseJsonFromText(text);
  return normalizeAiResult(parsed, model, "deepseek");
}

function parseJsonFromText(text) {
  if (!text) throw new Error("AI 没有返回可解析内容。");

  try {
    return JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("AI 返回格式不是 JSON。");
    return JSON.parse(match[0]);
  }
}

function normalizeAiResult(result, model, provider) {
  return {
    mode: "ai",
    provider,
    model,
    score: clampScore(result.score),
    summary: String(result.summary || "已完成简历优化。"),
    keywords: asArray(result.keywords),
    gaps: asArray(result.gaps),
    suggestions: asArray(result.suggestions),
    optimizedResume: String(result.optimizedResume || ""),
    coverLetterPitch: String(result.coverLetterPitch || ""),
    interviewTalkingPoints: asArray(result.interviewTalkingPoints)
  };
}

function localOptimize({ resume, jobDescription, targetRole }) {
  const resumeTokens = tokenize(resume);
  const jdTokens = tokenize(jobDescription || targetRole);
  const matched = [...new Set(jdTokens.filter((token) => resumeTokens.includes(token)))].slice(0, 14);
  const missing = [...new Set(jdTokens.filter((token) => !resumeTokens.includes(token)))].slice(0, 14);
  const metricsCount = (resume.match(/\d+(\.\d+)?%?|\d+人|\d+个|\d+次|\d+家/g) || []).length;
  const actionScore = scoreActionWords(resume);
  const score = clampScore(48 + matched.length * 3 + Math.min(metricsCount, 10) * 2 + actionScore);
  const role = targetRole || inferRole(jobDescription) || "目标岗位";
  const suggestions = buildSuggestions({ missing, metricsCount, resume });

  return {
    mode: "local",
    score,
    summary: `当前简历与“${role}”的基础匹配度为 ${score} 分。本地规则版已完成关键词、量化表达和结构检查。`,
    keywords: matched.length ? matched : jdTokens.slice(0, 10),
    gaps: missing.length ? missing : ["岗位描述较少，建议补充完整 JD 以获得更准确的差距分析。"],
    suggestions,
    optimizedResume: buildOptimizedResume({ resume, role, missing, suggestions }),
    coverLetterPitch: `我具备与${role}相关的项目推进、问题分析和结果交付经验。结合过往经历，我能够快速理解业务目标，拆解关键任务，并通过数据化、结构化的方法持续优化结果。`,
    interviewTalkingPoints: [
      "选择 1 个最强项目，按“背景-任务-行动-结果”准备 90 秒版本。",
      "把简历中的职责描述改成结果描述，优先呈现指标、规模和影响范围。",
      "针对 JD 中反复出现的关键词，准备对应的真实案例。"
    ]
  };
}

function tokenize(text) {
  const common = new Set([
    "负责", "参与", "熟悉", "了解", "要求", "优先", "能力", "工作", "相关", "岗位",
    "项目", "经验", "进行", "完成", "使用", "具备", "以上", "以下", "描述"
  ]);
  const zhTokens = (text.match(/[\u4e00-\u9fa5]{2,8}/g) || []).flatMap((word) => splitChinesePhrase(word));
  const enTokens = (text.match(/[a-zA-Z][a-zA-Z0-9+#.-]{1,}/g) || []).map((word) => word.toLowerCase());

  return [...zhTokens, ...enTokens]
    .map((token) => token.trim())
    .filter((token) => token.length >= 2 && !common.has(token));
}

function splitChinesePhrase(word) {
  const terms = [
    "数据分析", "用户研究", "项目管理", "产品设计", "需求分析", "竞品分析", "增长", "运营",
    "前端", "后端", "算法", "机器学习", "深度学习", "自然语言", "大模型", "提示词",
    "自动化", "工作流", "销售", "客户", "转化率", "留存", "商业化", "跨部门", "沟通"
  ];
  const hits = terms.filter((term) => word.includes(term));
  return hits.length ? hits : [word.slice(0, 8)];
}

function scoreActionWords(text) {
  const words = ["主导", "推动", "优化", "搭建", "落地", "提升", "降低", "增长", "设计", "交付"];
  return words.reduce((sum, word) => sum + (text.includes(word) ? 2 : 0), 0);
}

function inferRole(text) {
  const match = String(text || "").match(/招聘|岗位|职位|名称[:：\s]*([\u4e00-\u9fa5A-Za-z0-9\s]{2,24})/);
  return match?.[1]?.trim();
}

function buildSuggestions({ missing, metricsCount, resume }) {
  const suggestions = [];
  if (missing.length) {
    suggestions.push(`补齐岗位关键词：${missing.slice(0, 6).join("、")}。只添加你确实具备的能力。`);
  }
  if (metricsCount < 4) {
    suggestions.push("增加量化结果，例如转化率、响应时间、用户规模、成本节省或交付周期。");
  }
  if (!/主导|推动|优化|搭建|落地|提升|降低|增长/.test(resume)) {
    suggestions.push("把“负责/参与”改成更有行动感的动词，例如主导、推动、优化、搭建、落地。");
  }
  if (!/教育|学历|本科|硕士|大学/.test(resume)) {
    suggestions.push("补充教育背景或证书信息，便于招聘系统识别基础条件。");
  }
  if (!/技能|工具|技术|能力/.test(resume)) {
    suggestions.push("单独增加“核心技能”模块，把工具、方法论和岗位关键词集中呈现。");
  }
  return suggestions.slice(0, 6);
}

function buildOptimizedResume({ resume, role, missing, suggestions }) {
  const cleaned = resume
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
  const keywordLine = missing.length
    ? `待确认可补充关键词：${missing.slice(0, 8).join("、")}`
    : "岗位关键词已有一定覆盖，可继续加强结果表达。";

  return [
    `# ${role} 定制简历优化稿`,
    "",
    "## 个人优势摘要",
    `面向${role}岗位，建议突出与业务目标、项目交付、数据结果和跨团队协作相关的经历。以下为基于原简历整理的优化框架。`,
    "",
    "## 核心技能",
    keywordLine,
    "",
    "## 经历与项目优化方向",
    ...suggestions.map((item) => `- ${item}`),
    "",
    "## 原简历内容整理",
    cleaned,
    "",
    "## 改写模板",
    "- 原表达：负责某项工作",
    "- 建议表达：主导/推动某项工作，采取了什么方法，影响了什么指标，最终带来什么结果。",
    "",
    "待补充：请把每段经历中的具体指标、项目规模、业务目标补齐后，再生成最终投递版。"
  ].join("\n");
}

function asArray(value) {
  if (Array.isArray(value)) return value.map(String).filter(Boolean).slice(0, 20);
  if (!value) return [];
  return String(value)
    .split(/\n|,|，/)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 20);
}

function clampScore(value) {
  const number = Number(value);
  if (Number.isNaN(number)) return 65;
  return Math.max(0, Math.min(100, Math.round(number)));
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}
