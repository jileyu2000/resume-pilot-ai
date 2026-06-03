import { extractTextFromFile, formatFileSize, normalizeExtractedText } from "./documentLoaders.js";

const maxImportFileBytes = 10 * 1024 * 1024;
const productionApiOrigin = "https://resume-pilot-ai-six.vercel.app";
const apiOrigin = location.hostname.endsWith("github.io") ? productionApiOrigin : "";

const state = {
  importedResumeText: "",
  lastResult: null
};

const sampleResume = [
  "张三 / 产品运营",
  "工作经历：在某互联网公司负责内容运营和用户增长，参与多个活动项目，协调设计和研发完成上线。",
  "项目经历：搭建用户反馈表，整理用户问题，输出周报，帮助团队了解用户需求。",
  "成果：推动反馈处理流程优化，将常见问题响应时间缩短 20%。",
  "技能：Excel、SQL、Axure、数据分析、活动策划、跨部门沟通。",
  "教育背景：某大学 本科 市场营销"
].join("\n");

const sampleJd = [
  "岗位职责：负责 AI 工作流产品规划，调研用户需求，设计从数据接入、提示词编排到结果评估的完整流程。",
  "需要具备产品设计、用户研究、数据分析、跨部门沟通、项目管理经验，熟悉大模型、提示词工程、自动化工具者优先。",
  "要求能够推动研发、设计、运营协作，持续提升用户转化率和留存。"
].join("\n");

const elements = {
  heroUploadButton: document.querySelector("#heroUploadButton"),
  shareButton: document.querySelector("#shareButton"),
  resumeFile: document.querySelector("#resumeFile"),
  importStatus: document.querySelector("#importStatus"),
  uploadMeta: document.querySelector("#uploadMeta"),
  targetRole: document.querySelector("#targetRole"),
  tone: document.querySelector("#tone"),
  jobDescription: document.querySelector("#jobDescription"),
  resume: document.querySelector("#resume"),
  sampleButton: document.querySelector("#sampleButton"),
  clearFileButton: document.querySelector("#clearFileButton"),
  runButton: document.querySelector("#runButton"),
  statusPill: document.querySelector("#statusPill"),
  score: document.querySelector("#score"),
  resultTitle: document.querySelector("#resultTitle"),
  summary: document.querySelector("#summary"),
  keywords: document.querySelector("#keywords"),
  gaps: document.querySelector("#gaps"),
  suggestions: document.querySelector("#suggestions"),
  optimizedResume: document.querySelector("#optimizedResume"),
  coverLetterPitch: document.querySelector("#coverLetterPitch"),
  interviewTalkingPoints: document.querySelector("#interviewTalkingPoints"),
  downloadButton: document.querySelector("#downloadButton")
};

elements.heroUploadButton?.addEventListener("click", () => elements.resumeFile?.click());
elements.resumeFile?.addEventListener("change", importResumeFile);
elements.sampleButton?.addEventListener("click", fillSample);
elements.clearFileButton?.addEventListener("click", clearImportedFile);
elements.runButton?.addEventListener("click", runOptimization);
elements.downloadButton?.addEventListener("click", downloadMarkdown);
elements.shareButton?.addEventListener("click", copyShareLink);

document.querySelectorAll(".tab").forEach((button) => {
  button.addEventListener("click", () => activateTab(button.dataset.tab));
});

async function importResumeFile(event) {
  const [file] = event.target.files || [];
  if (!file) return;

  if (file.size > maxImportFileBytes) {
    setImportStatus("文件超过 10MB，请压缩后再导入，或复制简历文本粘贴。", true);
    event.target.value = "";
    return;
  }

  setImportStatus(`正在识别 ${file.name}...`);
  setStatus("识别中");

  try {
    const text = await extractTextFromFile(file);
    const normalized = normalizeExtractedText(text);

    if (!normalized) throw new Error("没有从文件中识别到可用文本。");

    state.importedResumeText = normalized;
    setStatus("已导入");
    elements.uploadMeta.textContent = `${file.name} · ${formatFileSize(file.size)} · 已识别 ${normalized.length.toLocaleString("zh-CN")} 个字符`;
    setImportStatus("文档已识别。点击“开始优化”即可让 AI 按岗位 JD 生成结果。");
  } catch (error) {
    setImportStatus(error.message || "文件解析失败，请复制文本后粘贴。", true);
    setStatus("需要处理");
  } finally {
    event.target.value = "";
  }
}

async function runOptimization() {
  const resumeText = state.importedResumeText || elements.resume.value;

  if (!resumeText.trim()) {
    setSummaryError("请先导入简历文件，或手动粘贴简历内容。");
    return;
  }

  elements.runButton.disabled = true;
  elements.runButton.textContent = "优化中...";
  setStatus("处理中");

  try {
    const response = await fetch(`${apiOrigin}/api/optimize`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetRole: elements.targetRole.value,
        tone: elements.tone.value,
        resume: resumeText,
        jobDescription: elements.jobDescription.value
      })
    });

    const result = await response.json();
    if (!response.ok || result.error) {
      throw new Error(result.error || "优化失败，请稍后重试。");
    }

    state.lastResult = result;
    renderResult(result);
  } catch (error) {
    setSummaryError(error.message || "网络请求失败。");
  } finally {
    elements.runButton.disabled = false;
    elements.runButton.textContent = "开始优化";
  }
}

function renderResult(result) {
  setStatus(result.mode === "ai" ? `DeepSeek ${result.model || ""}` : "本地规则模式");
  elements.score.textContent = result.score ?? "--";
  elements.resultTitle.textContent = result.mode === "ai" ? "AI 优化完成" : "规则诊断完成";
  elements.summary.textContent = result.note || result.summary || "已生成结果。";
  elements.summary.classList.remove("notice");
  renderChips(elements.keywords, result.keywords || []);
  renderList(elements.gaps, result.gaps || [], "暂无明显差距。");
  renderList(elements.suggestions, result.suggestions || [], "暂无建议。");
  elements.optimizedResume.textContent = result.optimizedResume || "";
  elements.coverLetterPitch.textContent = result.coverLetterPitch || "暂无内容。";
  renderList(elements.interviewTalkingPoints, result.interviewTalkingPoints || [], "暂无内容。");
  activateTab("diagnosis");
}

function renderChips(container, items) {
  container.innerHTML = "";
  if (!items.length) {
    container.textContent = "暂无关键词，建议补充岗位描述。";
    return;
  }

  for (const item of items) {
    const chip = document.createElement("span");
    chip.className = "chip";
    chip.textContent = item;
    container.append(chip);
  }
}

function renderList(container, items, emptyText) {
  container.innerHTML = "";
  const safeItems = items.length ? items : [emptyText];
  for (const item of safeItems) {
    const li = document.createElement("li");
    li.textContent = item;
    container.append(li);
  }
}

function activateTab(id) {
  document.querySelectorAll(".tab").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === id);
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === id);
  });
}

function fillSample() {
  elements.targetRole.value = "AI 产品经理";
  elements.jobDescription.value = sampleJd;
  elements.resume.value = sampleResume;
  clearImportedFile();
}

function clearImportedFile() {
  state.importedResumeText = "";
  elements.uploadMeta.textContent = "尚未导入文件";
  setImportStatus("支持 PDF / Word .docx / TXT / Markdown。选择文件后，AI 会按识别出的简历内容优化。");
  setStatus("DeepSeek 模式");
}

async function copyShareLink() {
  const url = window.location.href.split("#")[0];
  try {
    await navigator.clipboard.writeText(url);
    setStatus("链接已复制");
    window.setTimeout(() => setStatus("DeepSeek 模式"), 1400);
  } catch {
    window.prompt("复制这个链接", url);
  }
}

function downloadMarkdown() {
  const text = state.lastResult?.optimizedResume || elements.optimizedResume.textContent;
  if (!text.trim()) {
    setSummaryError("还没有可导出的优化稿。");
    return;
  }

  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "optimized-resume.md";
  link.click();
  URL.revokeObjectURL(url);
}

function setStatus(text) {
  elements.statusPill.textContent = text;
}

function setImportStatus(text, isError = false) {
  elements.importStatus.textContent = text;
  elements.importStatus.classList.toggle("notice", isError);
}

function setSummaryError(text) {
  setStatus("需要处理");
  elements.resultTitle.textContent = "无法优化";
  elements.summary.textContent = text;
  elements.summary.classList.add("notice");
}
