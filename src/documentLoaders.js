const scripts = {
  pdf: "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js",
  pdfWorker: "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js",
  word: "https://cdn.jsdelivr.net/npm/mammoth@1.12.0/mammoth.browser.min.js"
};

const loaders = new Map();

export async function extractTextFromFile(file) {
  const name = file.name.toLowerCase();
  const type = file.type;

  if (name.endsWith(".pdf") || type === "application/pdf") {
    return extractPdfText(file);
  }

  if (name.endsWith(".docx") || type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    return extractDocxText(file);
  }

  if (name.endsWith(".doc")) {
    throw new Error("暂不支持旧版 .doc 文件，请先另存为 .docx 或复制文本粘贴。");
  }

  if (name.endsWith(".txt") || name.endsWith(".md") || name.endsWith(".markdown") || type.startsWith("text/")) {
    return file.text();
  }

  throw new Error("暂不支持该文件类型，请导入 PDF、Word .docx、TXT 或 Markdown。");
}

async function extractPdfText(file) {
  await loadExternalScript("pdf", scripts.pdf);

  if (!window.pdfjsLib) {
    throw new Error("PDF 解析库加载失败，请刷新页面后重试。");
  }

  window.pdfjsLib.GlobalWorkerOptions.workerSrc = scripts.pdfWorker;

  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await window.pdfjsLib.getDocument({ data }).promise;
  const pages = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => item.str)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    if (pageText) pages.push(pageText);
  }

  return pages.join("\n\n");
}

async function extractDocxText(file) {
  await loadExternalScript("word", scripts.word);

  if (!window.mammoth) {
    throw new Error("Word 解析库加载失败，请刷新页面后重试。");
  }

  const arrayBuffer = await file.arrayBuffer();
  const result = await window.mammoth.extractRawText({ arrayBuffer });
  return result.value || "";
}

function loadExternalScript(key, src) {
  if (loaders.has(key)) return loaders.get(key);

  const loader = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      existing.addEventListener("load", resolve, { once: true });
      existing.addEventListener("error", () => reject(new Error("文档识别组件加载失败，请检查网络后重试。")), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error("文档识别组件加载失败，请检查网络后重试。"));
    document.head.append(script);
  });

  loaders.set(key, loader);
  return loader;
}

export function normalizeExtractedText(text) {
  return String(text || "")
    .replace(/\u0000/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function formatFileSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}
