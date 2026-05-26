// ── M1：Tab 切换 ─────────────────────────────────────────────
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    const target = tab.dataset.tab;
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('panel-' + target).classList.add('active');
    // 切到术语表 Tab 时确保内容最新
    if (target === 'terms') {
      const cid = loadActiveCourseId();
      if (cid) renderTermsTable(cid);
    }
  });
});

// ── M2：课程管理 ────────────────────────────────────────────
//
// 数据格式（存在 localStorage，key = 'courses'）：
// [
//   { id: "1716000000000", name: "BIM 基础" },
//   { id: "1716000000001", name: "合同法" }
// ]
//
// 为什么用时间戳做 id：简单、不重复、不需要额外的计数器。

const DEFAULT_DOMAIN = '我学的是 [专业方向]，主要涉及 [核心研究领域 1]、[核心研究领域 2] 等';

// 从 localStorage 读取课程列表，如果没有就返回空数组
// 同时做数据迁移：旧课程没有 domain 字段时，自动补默认值
function loadCourses() {
  const raw = localStorage.getItem('courses');
  if (!raw) return [];
  return JSON.parse(raw).map(course => ({
    ...course,
    domain: course.domain || DEFAULT_DOMAIN
  }));
}

// 把课程列表写回 localStorage
function saveCourses(courses) {
  localStorage.setItem('courses', JSON.stringify(courses));
}

// 读取当前选中的课程 id
function loadActiveCourseId() {
  return localStorage.getItem('activeCourseId');
}

// 保存当前选中的课程 id
function saveActiveCourseId(id) {
  localStorage.setItem('activeCourseId', id);
}

// 把课程数组渲染成左侧列表
// 每次数据变化后都调用这个函数重新渲染，是"数据驱动 UI"的基本模式
function renderCourseList() {
  const courses = loadCourses();
  const activeCourseId = loadActiveCourseId();
  const ul = document.getElementById('courseList');

  ul.innerHTML = ''; // 清空列表，重新渲染

  if (courses.length === 0) {
    ul.innerHTML = '<li class="course-item placeholder">暂无课程</li>';
    return;
  }

  courses.forEach(course => {
    const li = document.createElement('li');
    li.className = 'course-item' + (course.id === activeCourseId ? ' active' : '');
    li.dataset.id = course.id;

    // 课程名称（点击切换）
    const nameSpan = document.createElement('span');
    nameSpan.className = 'course-name';
    nameSpan.textContent = course.name;
    nameSpan.addEventListener('click', () => switchCourse(course.id));

    // 删除按钮
    const delBtn = document.createElement('button');
    delBtn.className = 'btn-delete-course';
    delBtn.textContent = '×';
    delBtn.title = '删除课程';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation(); // 防止触发 switchCourse
      deleteCourse(course.id, course.name);
    });

    li.appendChild(nameSpan);
    li.appendChild(delBtn);
    ul.appendChild(li);
  });
}

// 新建课程
function createCourse() {
  const name = prompt('请输入课程名称：');
  if (!name || name.trim() === '') return;

  const domain = prompt('请描述这门课的专业领域（AI 提取术语时会参考这段描述）：', DEFAULT_DOMAIN);
  if (domain === null) return; // 点了取消，中止新建

  const courses = loadCourses();
  const newCourse = { id: Date.now().toString(), name: name.trim(), domain: domain.trim() || DEFAULT_DOMAIN };
  courses.push(newCourse);
  saveCourses(courses);
  saveActiveCourseId(newCourse.id);
  renderCourseList();
}

// 切换课程
function switchCourse(id) {
  saveActiveCourseId(id);
  renderCourseList();
  renderTermsTable(id);
  renderTranscriptPanel(id); // 会调用 renderTranscriptSelect 并更新阅读区
}

// 删除课程
function deleteCourse(id, name) {
  if (!confirm('确认删除课程"' + name + '"？')) return;

  let courses = loadCourses();
  courses = courses.filter(c => c.id !== id);
  saveCourses(courses);

  // 如果删除的是当前选中的课程，清除选中状态
  if (loadActiveCourseId() === id) {
    saveActiveCourseId(courses.length > 0 ? courses[0].id : null);
  }

  renderCourseList();
}

// 绑定"+ 新建课程"按钮
document.getElementById('btnNewCourse').addEventListener('click', createCourse);

// 页面加载时渲染一次课程列表
renderCourseList();

// ── M3：API Key 设置弹窗 ────────────────────────────────────

function openSettingsModal() {
  const modal = document.getElementById('settingsModal');
  const input = document.getElementById('apiKeyInput');
  // 打开时把已保存的 Key 填入输入框
  input.value = localStorage.getItem('deepseekApiKey') || '';
  document.getElementById('apiResult').textContent = '';
  document.getElementById('apiResult').className = 'api-result';
  modal.classList.add('open');
}

function closeSettingsModal() {
  document.getElementById('settingsModal').classList.remove('open');
}

function saveApiKey() {
  const key = document.getElementById('apiKeyInput').value.trim();
  if (!key) {
    showApiResult('error', 'Key 不能为空');
    return;
  }
  localStorage.setItem('deepseekApiKey', key);
  showApiResult('success', 'Key 已保存');
}

// 把错误码翻译成中文
function translateApiError(status, message) {
  if (status === 401) return 'API Key 无效，请在 DeepSeek 控制台确认';
  if (status === 402) return '账户余额不足，请前往 DeepSeek 充值';
  if (status === 429) return '请求太频繁，稍等几秒再试';
  if (status >= 500) return 'DeepSeek 服务暂时异常，稍后再试';
  if (!status)       return '网络连接失败，请检查网络或 Key 是否正确';
  return '请求失败：' + message;
}

function showApiResult(type, text) {
  const el = document.getElementById('apiResult');
  el.className = 'api-result ' + type;
  el.textContent = text;
}

async function testApiConnection() {
  const key = document.getElementById('apiKeyInput').value.trim();
  if (!key) {
    showApiResult('error', '请先输入 API Key');
    return;
  }

  showApiResult('', '正在连接…');
  document.getElementById('btnTestApi').disabled = true;

  try {
    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + key
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [{ role: 'user', content: '请只回复"连接成功"四个字，不要说其他任何内容。' }],
        max_tokens: 10
      })
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      showApiResult('error', translateApiError(response.status, err.error?.message || ''));
      return;
    }

    const data = await response.json();
    const reply = data.choices?.[0]?.message?.content || '（无回复）';
    showApiResult('success', 'AI 回复：' + reply);

  } catch (e) {
    // fetch 本身抛错说明网络不通或 CORS 被拒
    showApiResult('error', translateApiError(null, e.message));
  } finally {
    document.getElementById('btnTestApi').disabled = false;
  }
}

// 绑定弹窗按钮
document.getElementById('btnSettings').addEventListener('click', openSettingsModal);
document.getElementById('btnCloseModal').addEventListener('click', closeSettingsModal);
document.getElementById('btnSaveKey').addEventListener('click', saveApiKey);
document.getElementById('btnTestApi').addEventListener('click', testApiConnection);

// 点击遮罩层关闭弹窗
document.getElementById('settingsModal').addEventListener('click', (e) => {
  if (e.target === document.getElementById('settingsModal')) closeSettingsModal();
});

// ── M5：AI 提取术语 + 渲染术语表 ────────────────────────────

const MAX_TEXT_LENGTH = 25000;

// 清理文件名：URL 解码 + 去掉常见废话前缀 + 截断
function cleanFilename(name) {
  try { name = decodeURIComponent(name); } catch (_) { /* 解码失败保持原样 */ }
  // 去掉期刊常见废话前缀
  name = name.replace(/^Accepted\s+Authors?\s+Manuscript\s*[-–]\s*/i, '');
  // 去掉文件扩展名
  name = name.replace(/\.pdf$/i, '');
  // 截断过长的名字
  return name.length > 60 ? name.slice(0, 57) + '…' : name;
}

// 粘贴文本最小清理（B 任务，2026-05-20）
// 严格最小版，仅做以下处理：
//   0) \r\n → \n （Windows 换行归一化，让下方正则在 Windows 粘贴时也能工作）
//   1) 删除软连字符 \u00AD（在某些字体里显示为 □）
//   2) 合并孤立单换行为空格：左右都不是 \n 的 \n → 空格；\n\n 真段落分隔保留
// 不做"识别真段落 / 处理表格 / 多栏结构"——已接受为 PDF 固有限制
// 只在显式入口（＋ 添加 → 粘贴文字 → 确定）调用，Ctrl+V 快捷粘贴不清理
function normalizePastedText(s) {
  if (!s) return s;
  let out = s.replace(/\r\n/g, '\n');
  out = out.replace(/\u00AD/g, '');
  out = out.replace(/([^\n])\n([^\n])/g, '$1 $2');
  return out;
}

const PROMPT_TEMPLATE = `你是一名"{{DOMAIN}}"领域的专家助手。

我将给你一段从课件或学术材料中提取的英文文字。请识别其中属于该专业领域的术语。

识别标准：
✅ 应该识别：行业专用缩写、专业概念短语、数据标准与规范名称、在专业语境中使用的软件名称。
❌ 不应该识别：普通名词（building、model、data、project、system）、动词和形容词、通用商业词汇（strategy、process、stakeholder）、中学英语范围内的词汇。

请以 JSON 数组格式返回，每项包含：
- "term"：英文术语（保持原文大小写）
- "explanation"：该术语在本专业语境下的中文解释（30-80 字）
- "context"：该术语在原文中出现的完整原句（直接摘录，不超过 80 个词）

只返回 JSON 数组，不要有任何前缀、后缀或其他说明文字。格式示例：
[
  {
    "term": "BIM",
    "explanation": "建筑信息模型，以三维数字模型为核心整合建筑全生命周期数据的方法论与协作平台。",
    "context": "BIM enables the integration of multi-disciplinary data across the asset lifecycle, from design through to decommissioning."
  }
]

以下是需要分析的文字：
{{TEXT}}`;

// 从 AI 的回复中稳健地提取 JSON 数组
function parseTermsFromResponse(raw) {
  const cleaned = raw.replace(/```json\n?/g, '').replace(/```\n?/g, '');
  const match = cleaned.match(/\[[\s\S]*\]/);
  if (!match) throw new Error('AI 返回格式异常，请重试');
  const parsed = JSON.parse(match[0]);
  if (!Array.isArray(parsed)) throw new Error('AI 返回格式异常，请重试');
  return parsed.filter(item => item.term && item.explanation);
}

// extraMsg：可选的附加说明，显示在计数后面（如"本次新增 3 个"）
function renderTermsTable(courseId, extraMsg = '') {
  const terms = loadTerms(courseId);
  const countEl = document.getElementById('termsCount');
  const bodyEl = document.getElementById('termsBody');

  countEl.textContent = `共 ${terms.length} 个术语` + (extraMsg ? `（${extraMsg}）` : '');

  bodyEl.innerHTML = '';
  terms.forEach((term, i) => bodyEl.appendChild(createTermRow(courseId, term, i)));
  bodyEl.appendChild(createAddRow(courseId)); // 底部永远有一行空白添加行
}

async function analyzeTerms() {
  const courseId = loadActiveCourseId();
  if (!courseId) { alert('请先在左侧选择一门课程'); return; }

  const course = loadCourses().find(c => c.id === courseId);
  if (!course) return;

  // M8.5：从文档库读取内容，不再依赖 DOM 中的 extractText 元素
  const activeDoc = getActiveDocument(courseId);
  const rawText = activeDoc ? activeDoc.content.trim() : '';
  if (!rawText) { alert('请先选择一个文档（上传 PDF 或添加文字）'); return; }

  const key = localStorage.getItem('deepseekApiKey');
  if (!key) { alert('请先点击左下角"设置 API Key"填写 DeepSeek Key'); return; }

  const truncated = rawText.length > MAX_TEXT_LENGTH;
  const text = truncated ? rawText.slice(0, MAX_TEXT_LENGTH) : rawText;

  const prompt = PROMPT_TEMPLATE
    .replace('{{DOMAIN}}', course.domain)
    .replace('{{TEXT}}', text);

  const btn = document.getElementById('btnAnalyze');
  btn.disabled = true;
  btn.textContent = '分析中…';

  document.getElementById('termsArea').style.display = 'flex';
  document.getElementById('termsCount').textContent = truncated
    ? `文字共 ${rawText.length.toLocaleString()} 字符，已截取前 25,000 字符，正在分析…`
    : '正在分析…';
  document.getElementById('termsBody').innerHTML = ''; // 清空旧术语行，避免显示其他课程的词

  try {
    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 3000
      })
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(translateApiError(response.status, err.error?.message || ''));
    }

    const data = await response.json();
    const raw = data.choices?.[0]?.message?.content || '';
    const newTerms = parseTermsFromResponse(raw);
    const existing = loadTerms(courseId);
    const merged = mergeTerms(existing, newTerms, currentPdfDocumentId);
    saveTerms(courseId, merged);
    const added = merged.length - existing.length;
    let extraMsg = `本次新增 ${added} 个`;
    if (truncated) extraMsg += `，文字已截取前 25,000 字符`;
    renderTermsTable(courseId, extraMsg);

  } catch (e) {
    document.getElementById('termsCount').textContent = '提取失败：' + e.message;
  } finally {
    btn.disabled = false;
    btn.textContent = '✨ 重新提取术语';
  }
}

document.getElementById('btnAnalyze').addEventListener('click', analyzeTerms);

// ── M6：术语表持久化 + 编辑 + 删除 + 手动添加 ───────────────

// 术语存在课程数据里：courses[n].terms = [{term, explanation, context}]
function loadTerms(courseId) {
  const course = loadCourses().find(c => c.id === courseId);
  return course ? (course.terms || []) : [];
}

function saveTerms(courseId, terms) {
  const courses = loadCourses();
  const course = courses.find(c => c.id === courseId);
  if (!course) return;
  course.terms = terms;
  saveCourses(courses);
}

// 合并：新术语追加到已有术语，按 term 字段去重（不区分大小写）
// docId：本次来源的 document.id（M8 新格式）；旧数据的 source 存的是文件名字符串，兼容保留
function mergeTerms(existing, newTerms, docId = '') {
  const existingMap = new Map(existing.map(t => [t.term.toLowerCase(), t]));
  const result = [...existing];

  for (const newTerm of newTerms) {
    const key = newTerm.term.toLowerCase();
    if (existingMap.has(key)) {
      const t = existingMap.get(key);
      if (docId && !(t.source || []).includes(docId)) {
        t.source = [...(t.source || []), docId];
      }
    } else {
      result.push({ ...newTerm, source: docId ? [docId] : [] });
    }
  }
  return result;
}

// 删除一个术语并重新渲染
function deleteTerm(courseId, termKey) {
  const terms = loadTerms(courseId).filter(t => t.term !== termKey);
  saveTerms(courseId, terms);
  renderTermsTable(courseId);
}

// 给单元格绑定"点哪里光标就在哪里"的编辑能力
// 关键：在 mousedown（按下未松开）时激活 contenteditable，
// 这样浏览器处理 mouseup 时就知道点击位置，光标自然落点正确
function makeClickEditable(courseId, termKey, td, field) {
  td.addEventListener('mousedown', function activate() {
    td.removeEventListener('mousedown', activate); // 只触发一次，save 后行会重新创建
    td.contentEditable = 'true';
    td.spellcheck = false;

    const originalText = td.textContent;
    let done = false;

    function save() {
      if (done) return; done = true;
      td.contentEditable = 'false';
      const newVal = td.textContent.trim();
      if (newVal !== originalText) {
        const terms = loadTerms(courseId);
        const t = terms.find(t => t.term === termKey);
        if (t) { t[field] = newVal; saveTerms(courseId, terms); }
      }
      renderTermsTable(courseId);
    }

    function cancel() {
      if (done) return; done = true;
      renderTermsTable(courseId); // 重渲染自动恢复原值
    }

    td.addEventListener('blur', save, { once: true });
    td.addEventListener('keydown', function onKey(e) {
      if (e.key === 'Enter')  { e.preventDefault(); td.removeEventListener('keydown', onKey); save(); }
      if (e.key === 'Escape') { e.preventDefault(); td.removeEventListener('keydown', onKey); cancel(); }
    });
  });
}

// 生成一条术语行（含 × 删除按钮和可编辑的解释列）
function createTermRow(courseId, term, index) {
  const tr = document.createElement('tr');

  const tdNum = document.createElement('td');
  tdNum.className = 'td-num';
  const numSpan = document.createElement('span');
  numSpan.textContent = index + 1;
  const delBtn = document.createElement('button');
  delBtn.className = 'btn-delete-term';
  delBtn.textContent = '×';
  delBtn.title = '删除该术语';
  delBtn.addEventListener('click', () => deleteTerm(courseId, term.term));
  tdNum.append(numSpan, delBtn);

  const tdTerm = document.createElement('td');
  const termName = document.createElement('div');
  termName.textContent = term.term;
  tdTerm.appendChild(termName);
  // 来源小字：文件名 span（可截断）+ (+N) span（不截断），tooltip 在外层容器
  const sources = term.source || [];
  if (sources.length > 0) {
    const docs = loadDocuments(courseId);
    const getName = id => { const d = docs.find(d => d.id === id); return d ? d.name : id; };
    const names = sources.map(getName);

    const sourceEl = document.createElement('div');
    sourceEl.className = 'term-source';
    sourceEl.title = names.join(', '); // 完整列表在 tooltip，悬停整个容器都触发

    const nameSpan = document.createElement('span');
    nameSpan.className = 'term-source-name';
    nameSpan.textContent = names[0];
    sourceEl.appendChild(nameSpan);

    if (names.length > 1) {
      const countSpan = document.createElement('span');
      countSpan.className = 'term-source-count';
      countSpan.textContent = `(+${names.length - 1})`;
      sourceEl.appendChild(countSpan);
    }

    tdTerm.appendChild(sourceEl);
  }

  const tdExp = document.createElement('td');
  tdExp.textContent = term.explanation;
  tdExp.className = 'td-editable';
  tdExp.title = '点击编辑';
  makeClickEditable(courseId, term.term, tdExp, 'explanation');

  const tdCtx = document.createElement('td');
  tdCtx.textContent = term.context || '';
  tdCtx.className = 'td-context td-editable';
  tdCtx.title = '点击编辑';
  makeClickEditable(courseId, term.term, tdCtx, 'context');

  tr.append(tdNum, tdTerm, tdExp, tdCtx);
  return tr;
}

// 生成底部"添加新术语"行
function createAddRow(courseId) {
  const tr = document.createElement('tr');
  tr.className = 'tr-add';

  const tdNum = document.createElement('td');
  tdNum.textContent = '+';

  const tdTerm = document.createElement('td');
  const termInput = document.createElement('input');
  termInput.type = 'text';
  termInput.placeholder = '添加新术语…';
  termInput.className = 'add-input';
  tdTerm.appendChild(termInput);

  const tdExp = document.createElement('td');
  const expInput = document.createElement('input');
  expInput.type = 'text';
  expInput.placeholder = '中文解释…';
  expInput.className = 'add-input';
  tdExp.appendChild(expInput);

  const tdCtx = document.createElement('td'); // 手动添加的术语没有课件原文

  function tryAdd() {
    const termVal = termInput.value.trim();
    const expVal = expInput.value.trim();
    if (!termVal || !expVal) return;
    const terms = loadTerms(courseId);
    if (terms.some(t => t.term.toLowerCase() === termVal.toLowerCase())) {
      alert(`"${termVal}" 已在术语表中`);
      return;
    }
    terms.push({ term: termVal, explanation: expVal, context: '', source: [] });
    saveTerms(courseId, terms);
    renderTermsTable(courseId);
  }

  termInput.addEventListener('keydown', e => { if (e.key === 'Enter') expInput.focus(); });
  expInput.addEventListener('keydown', e => { if (e.key === 'Enter') tryAdd(); });

  tr.append(tdNum, tdTerm, tdExp, tdCtx);
  return tr;
}

// 刷新术语表（渲染最新数据；术语表 Tab 切换时也会调用）
function refreshTermsArea(courseId) {
  if (!courseId) return;
  renderTermsTable(courseId);
}

// 页面初始化移至文件末尾，与 M8.5 统一

// ── M4：PDF 文字提取 ────────────────────────────────────────

// 记录当前 PDF 上传后创建的 document.id，提取术语时写入 source 字段
let currentPdfDocumentId = '';

// 告诉 pdf.js 去哪里加载 Worker（必须和主库版本号一致）
pdfjsLib.GlobalWorkerOptions.workerSrc =
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

async function extractPdfText(file) {
  const arrayBuffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;

  let fullText = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    // 把每个文字块拼成一行，页与页之间加换行
    fullText += content.items.map(item => item.str).join(' ') + '\n';
  }
  return fullText.trim();
}

// 把 pdf.js 抛出的英文报错翻译成对用户有用的中文提示 + 操作建议
// 所有失败分支统一引导用户去"粘贴文字"入口（用浏览器打开 PDF → 复制 → 粘贴）
function friendlyPdfError(err) {
  const msg = (err && err.message) ? err.message : String(err);
  const fallback =
    `<br><strong>建议：</strong>用浏览器（Chrome/Edge）或 Adobe Reader 打开原 PDF，` +
    `按 <strong>Ctrl+A</strong> 全选 → <strong>Ctrl+C</strong> 复制，` +
    `回到本工具点 <strong>＋ 添加 → 粘贴文字</strong> 导入。`;

  // 三类高频错误：结构损坏 / 加密 / 其它
  if (/XRef|Invalid PDF|InvalidPDF|MissingPDF|corrupt/i.test(msg)) {
    return `⚠️ 这份 PDF 的内部结构无法被解析（常见于扫描后再压缩、` +
           `老期刊系统导出、或文件本身损坏）。` + fallback;
  }
  if (/password|encrypt/i.test(msg)) {
    return `🔒 这份 PDF 加了密码或权限保护，工具无法读取。` + fallback;
  }
  return `⚠️ 读取 PDF 失败：${escapeHtml(msg)}` + fallback;
}

document.getElementById('pdfInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  currentPdfDocumentId = '';

  const statusEl = document.getElementById('pdfUploadStatus');
  if (statusEl) { statusEl.classList.remove('error'); statusEl.textContent = '正在提取文字…'; }

  try {
    const text = await extractPdfText(file);
    const courseId = loadActiveCourseId();

    if (!text) {
      if (statusEl) {
        statusEl.classList.add('error');
        statusEl.innerHTML =
          `⚠️ 未能从这份 PDF 提取到文字（常见于扫描版 PDF —— 整页其实是图片）。` +
          `<br><strong>建议：</strong>如果原 PDF 是扫描件，请先用 OCR 工具转成文字版；` +
          `如果是数字原生 PDF，请用浏览器打开 → <strong>Ctrl+A</strong> 全选 → <strong>Ctrl+C</strong> 复制，` +
          `再点 <strong>＋ 添加 → 粘贴文字</strong> 导入。`;
      }
      return;
    }

    if (!courseId) {
      if (statusEl) statusEl.textContent = '请先在左侧选择一门课程，再上传文档';
      return;
    }

    // 存入文档库
    const doc = { id: String(Date.now()), name: cleanFilename(file.name), type: 'pdf', content: text, createdAt: Date.now() };
    const docs = loadDocuments(courseId);
    docs.push(doc);
    saveDocuments(courseId, docs);
    currentPdfDocumentId = doc.id;

    // 关闭弹窗，激活新文档，刷新文档面板（含下拉列表）
    // 注意：renderTranscriptPanel 内部会调 renderTranscriptSelect 重建下拉，
    // 所以不需要单独调下拉刷新。这里和"粘贴文字"入口保持一致。
    setActiveDocumentId(courseId, doc.id);
    closeAddDocModal();
    renderTranscriptPanel(courseId);

  } catch (err) {
    if (statusEl) {
      statusEl.classList.add('error');
      statusEl.innerHTML = friendlyPdfError(err);
    }
  }
});

// ── M7：转录稿高亮（含多转录稿支持 + bug 修复）────────────────

// ─ 数据层（M8 重构：统一文档库，transcripts → documents）────────

// 加载课程所有文档，含三级迁移：
//   ① 旧 transcripts（{text}格式） → documents
//   ② 旧 transcripts（{content}格式，M7 格式） → documents（加 type 字段）
//   ③ 已是 documents 格式 → 直接返回
function loadDocuments(courseId) {
  const course = loadCourses().find(c => c.id === courseId);
  if (!course) return [];

  // 已迁移完成：检查是否有文件名需要清理（一次性历史迁移）
  if (course.documents) {
    let dirty = false;
    course.documents.forEach(d => {
      if (d.type === 'pdf' && d.name && d.name.includes('%')) {
        d.name = cleanFilename(d.name);
        dirty = true;
      }
    });
    if (dirty) saveDocuments(courseId, course.documents);
    return course.documents;
  }

  // 从旧 transcripts 迁移
  if (course.transcripts && course.transcripts.length > 0) {
    const migrated = course.transcripts.map(t => ({
      id:        t.id || String(Date.now() + Math.random()),
      name:      t.name || 'Lecture 1',
      type:      'transcript',
      content:   t.content ?? t.text ?? '',
      createdAt: t.createdAt || Date.now()
    }));
    saveDocuments(courseId, migrated); // 写入新格式，清除旧字段
    return migrated;
  }

  return [];
}

function saveDocuments(courseId, documents) {
  const courses = loadCourses();
  const course = courses.find(c => c.id === courseId);
  if (!course) return;
  course.documents = documents;
  delete course.transcripts; // 迁移完成后清除旧字段
  saveCourses(courses);
}

function getActiveDocumentId(courseId) {
  return localStorage.getItem('activeDoc_' + courseId);
}
function setActiveDocumentId(courseId, id) {
  localStorage.setItem('activeDoc_' + courseId, id);
}
function getActiveDocument(courseId) {
  const list = loadDocuments(courseId);
  if (!list.length) return null;
  const id = getActiveDocumentId(courseId);
  return list.find(d => d.id === id) || list[0];
}

// 下一个 Lecture 编号（只计 type=transcript 的条目）
function nextLectureName(courseId) {
  const list = loadDocuments(courseId).filter(d => d.type === 'transcript');
  const nums = list.map(d => { const m = d.name.match(/^Lecture\s+(\d+)$/i); return m ? +m[1] : 0; });
  return 'Lecture ' + ((nums.length ? Math.max(...nums) : 0) + 1);
}

// ─ HTML 工具 ──────────────────────────────────────────────────

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function escapeAttr(str) {
  return str.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// ─ 正则构建 ───────────────────────────────────────────────────

function buildTermRegex(term) {
  let p = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  p = p.replace(/-/g, '-?');
  p = p.replace(/is(ation|ations|e|es|ed|ing|er)/gi, 'i[sz]$1');
  p = p.replace(/iz(ation|ations|e|es|ed|ing|er)/gi, 'i[sz]$1');
  p = p + '(?:e?s)?';
  return new RegExp('\\b' + p + '\\b', 'gi');
}

// ─ 高亮算法（最长术语优先，不重叠）──────────────────────────────

function highlightText(rawText, terms) {
  if (!terms || terms.length === 0) return escapeHtml(rawText);
  const sorted = [...terms].sort((a, b) => b.term.length - a.term.length);
  const covered = new Uint8Array(rawText.length);
  const matches = [];

  for (const t of sorted) {
    const regex = buildTermRegex(t.term);
    let m;
    while ((m = regex.exec(rawText)) !== null) {
      const start = m.index, end = m.index + m[0].length;
      let overlap = false;
      for (let i = start; i < end; i++) { if (covered[i]) { overlap = true; break; } }
      if (!overlap) {
        matches.push({ start, end, matched: m[0], term: t.term, explanation: t.explanation });
        for (let i = start; i < end; i++) covered[i] = 1;
      }
    }
  }

  matches.sort((a, b) => a.start - b.start);

  // 跟踪每个术语首次出现：首次醒目高亮，后续淡化（保留频率信号）
  const seenTerms = new Set();
  let html = '', pos = 0;
  for (const m of matches) {
    html += escapeHtml(rawText.slice(pos, m.start));
    const key = m.term.toLowerCase();
    const cls = seenTerms.has(key) ? 'highlight-term highlight-term-faded' : 'highlight-term';
    seenTerms.add(key);
    html += `<mark class="${cls}" data-term="${escapeAttr(m.term)}" data-explanation="${escapeAttr(m.explanation)}">${escapeHtml(m.matched)}</mark>`;
    pos = m.end;
  }
  html += escapeHtml(rawText.slice(pos));
  return html;
}

// ─ 乱码检测 ──────────────────────────────────────────────────
// 用元音字母比率判断：正常英文 ≥ 25%，编码错位的文本通常 < 15%
function isGarbledText(text) {
  // 信号 1：元音率（正常英文 ≥ 25%，乱码通常 < 20%）
  const letters = (text.match(/[a-zA-Z]/g) || []);
  if (letters.length < 200) return false; // 太短，不判断
  const vowels = (text.match(/[aeiouAEIOU]/g) || []);
  const vowelRatio = vowels.length / letters.length;
  const signal1 = vowelRatio < 0.20;

  // 仅在 Signal 1 触发时才计算 Signal 2（短路优化）
  if (!signal1) {
    console.log(`[乱码检测] 元音率 ${(vowelRatio*100).toFixed(1)}% ≥ 20%，正常文本，跳过`);
    return false;
  }

  // 信号 2：高频英文词比率（the/of/and/is/a/to/in/for）
  // 正常英文每 100 词里至少出现 5 次这类词；乱码里几乎为 0
  const words = (text.match(/\b\w+\b/g) || []);
  const commonWords = (text.toLowerCase().match(/\b(the|of|and|is|a|to|in|for)\b/g) || []);
  const commonRatio = words.length > 0 ? commonWords.length / words.length : 0;
  const signal2 = commonRatio < 0.02;

  const isGarbled = signal1 && signal2;
  console.log(
    `[乱码检测] 元音率：${(vowelRatio*100).toFixed(1)}%（<20%: ${signal1}）` +
    ` | 高频词率：${(commonRatio*100).toFixed(1)}%（<2%: ${signal2}）` +
    ` | 触发警告：${isGarbled}`
  );
  return isGarbled;
}

// ─ 渲染 ───────────────────────────────────────────────────────

let transcriptMode = 'view';

// Bug 修复：空状态用 innerHTML 动态写入，不再依赖可能被清除的固定 DOM 子元素
function renderTranscriptPanel(courseId) {
  const display = document.getElementById('transcriptDisplay');
  const status  = document.getElementById('transcriptStatus');

  renderTranscriptSelect(courseId);

  function showEmpty(icon, main, hint) {
    display.innerHTML =
      `<div class="transcript-empty-hint">` +
      `<p class="empty-icon">${icon}</p>` +
      `<p class="empty-text">${main}</p>` +
      `<p class="empty-hint">${hint}</p></div>`;
    status.textContent = '';
  }

  if (!courseId) { showEmpty('🎙', '请先在左侧选择一门课程', ''); return; }

  const doc   = getActiveDocument(courseId);
  const terms = loadTerms(courseId);

  if (!doc || !doc.content) {
    showEmpty('🎙', '按 Ctrl+V 粘贴转录稿', '术语将自动高亮，鼠标悬停查看中文解释');
    return;
  }

  // 乱码检测：仅对 PDF 类型文档做检测
  const garbledWarning = (doc.type === 'pdf' && isGarbledText(doc.content))
    ? `<div class="garbled-warning">` +
      `⚠️ 这份 PDF 的字体编码有问题，提取出的文字可能是乱码（如下所示）。` +
      `<br><strong>解决方法：</strong>用浏览器或 Adobe Reader 打开原始 PDF，` +
      `Ctrl+A 全选 → Ctrl+C 复制，再点 <strong>＋ 添加 → 粘贴文字</strong> 导入正确内容。` +
      `</div>`
    : '';

  let html = terms.length === 0
    ? `<div class="transcript-no-terms">当前课程还没有术语表，请先在"📋 术语表"标签提取术语。</div>` + escapeHtml(doc.content)
    : highlightText(doc.content, terms);
  display.innerHTML = garbledWarning + html;

  const count = display.querySelectorAll('mark.highlight-term').length;
  status.textContent = count > 0 ? `共高亮 ${count} 处` : '未匹配到术语';
}

function renderTranscriptSelect(courseId) {
  const sel = document.getElementById('transcriptSelect');
  const list = courseId ? loadDocuments(courseId) : []; // 显示全部文档（PDF + 文字）
  const activeId = courseId ? getActiveDocumentId(courseId) : '';
  sel.innerHTML = '';
  if (!list.length) {
    sel.innerHTML = '<option value="">（暂无文档，点 ＋ 添加）</option>';
    updateExtractBtnVisibility(null);
    return;
  }
  list.forEach(d => {
    const opt = document.createElement('option');
    opt.value = d.id;
    opt.textContent = (d.type === 'pdf' ? '📄 ' : '📝 ') + d.name;
    opt.selected = d.id === activeId || (!activeId && d === list[0]);
    sel.appendChild(opt);
  });
  // 确保 activeDocumentId 指向列表里存在的文档
  const currentId = activeId && list.find(d => d.id === activeId) ? activeId : list[0].id;
  if (currentId !== activeId) setActiveDocumentId(courseId, currentId);
  updateExtractBtnVisibility(courseId);
}

// 根据当前选中文档类型，显示/隐藏"提取术语"按钮
function updateExtractBtnVisibility(courseId) {
  const doc = courseId ? getActiveDocument(courseId) : null;
  const btn = document.getElementById('btnAnalyze');
  if (btn) btn.style.display = (doc && doc.type === 'pdf') ? 'inline-block' : 'none';
}

// ─ 编辑 / 查看切换 ────────────────────────────────────────────

function switchTranscriptMode(mode) {
  const display = document.getElementById('transcriptDisplay');
  const editor  = document.getElementById('transcriptEditor');
  const editBtn = document.getElementById('btnEditTranscript');
  const courseId = loadActiveCourseId();

  if (mode === 'edit') {
    transcriptMode = 'edit';
    const doc = getActiveDocument(courseId);
    editor.value = doc ? doc.content : '';
    display.style.display = 'none';
    editor.style.display = 'block';
    editBtn.textContent = '✓ 完成';
    editor.focus();
  } else {
    transcriptMode = 'view';
    const newContent = editor.value.trim();
    if (courseId && newContent) {
      const list = loadDocuments(courseId);
      const activeId = getActiveDocumentId(courseId);
      const doc = list.find(d => d.id === activeId) || list[0];
      if (doc) { doc.content = newContent; saveDocuments(courseId, list); }
    }
    display.style.display = 'block';
    editor.style.display = 'none';
    editBtn.textContent = '✏️ 编辑';
    renderTranscriptPanel(courseId);
  }
}

// ─ 粘贴：替换当前转录稿内容（无转录稿时自动新建）────────────────

document.addEventListener('paste', e => {
  if (!document.getElementById('panel-transcript').classList.contains('active')) return;
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  const text = e.clipboardData.getData('text/plain').trim();
  if (!text) return;
  e.preventDefault();
  const courseId = loadActiveCourseId();
  if (!courseId) return;

  let list = loadDocuments(courseId);
  const activeId = getActiveDocumentId(courseId);
  // 粘贴只操作 transcript 类型的文档
  let doc = list.find(d => d.id === activeId && d.type === 'transcript')
         || list.find(d => d.type === 'transcript');

  if (!doc) {
    doc = { id: String(Date.now()), name: nextLectureName(courseId), type: 'transcript', content: text, createdAt: Date.now() };
    list.push(doc);
    setActiveDocumentId(courseId, doc.id);
  } else {
    doc.content = text;
  }
  saveDocuments(courseId, list);
  if (transcriptMode === 'edit') switchTranscriptMode('view');
  else renderTranscriptPanel(courseId);
});

// ─ Tooltip ────────────────────────────────────────────────────

const tooltip = document.getElementById('highlightTooltip');

document.getElementById('transcriptDisplay').addEventListener('mouseover', e => {
  const mark = e.target.closest('mark.highlight-term');
  if (!mark) return;
  tooltip.innerHTML =
    `<div class="tooltip-term">${escapeHtml(mark.dataset.term)}</div>` +
    escapeHtml(mark.dataset.explanation);
  tooltip.style.display = 'block';
});

document.getElementById('transcriptDisplay').addEventListener('mousemove', e => {
  if (tooltip.style.display === 'none') return;
  const x = e.clientX + 14, y = e.clientY + 14;
  tooltip.style.left = (x + tooltip.offsetWidth  > window.innerWidth  ? e.clientX - tooltip.offsetWidth  - 10 : x) + 'px';
  tooltip.style.top  = (y + tooltip.offsetHeight > window.innerHeight ? e.clientY - tooltip.offsetHeight - 10 : y) + 'px';
});

document.getElementById('transcriptDisplay').addEventListener('mouseout', e => {
  if (!e.relatedTarget?.closest('mark.highlight-term')) tooltip.style.display = 'none';
});

// ─ 按钮绑定 ───────────────────────────────────────────────────

document.getElementById('btnRehighlight').addEventListener('click', () => {
  renderTranscriptPanel(loadActiveCourseId());
});

document.getElementById('btnEditTranscript').addEventListener('click', () => {
  switchTranscriptMode(transcriptMode === 'view' ? 'edit' : 'view');
});

// ── M8.5（重做）：文档 Tab UI ─────────────────────────────────

// 文档下拉切换
document.getElementById('transcriptSelect').addEventListener('change', e => {
  const courseId = loadActiveCourseId();
  if (!courseId) return;
  setActiveDocumentId(courseId, e.target.value);
  updateExtractBtnVisibility(courseId);
  if (transcriptMode === 'edit') switchTranscriptMode('view');
  else renderTranscriptPanel(courseId);
});

// 改名当前文档：把 select 临时换成 input，无需弹窗
document.getElementById('btnRenameTranscript').addEventListener('click', () => {
  const courseId = loadActiveCourseId();
  if (!courseId) return;
  const list = loadDocuments(courseId);
  const activeId = getActiveDocumentId(courseId);
  const doc = list.find(d => d.id === activeId) || list[0];
  if (!doc) return;

  const sel = document.getElementById('transcriptSelect');
  const input = document.createElement('input');
  input.type = 'text';
  input.value = doc.name;
  input.className = 'transcript-select rename-input';
  sel.replaceWith(input);
  input.focus();
  input.select();

  function confirmRename() {
    const newName = input.value.trim() || doc.name;
    doc.name = newName;
    saveDocuments(courseId, list);
    input.replaceWith(sel); // 把 select 放回去
    renderTranscriptPanel(courseId);
  }
  function cancelRename() { input.replaceWith(sel); }

  input.addEventListener('blur', confirmRename);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter')  { e.preventDefault(); confirmRename(); }
    if (e.key === 'Escape') { e.preventDefault(); input.removeEventListener('blur', confirmRename); cancelRename(); }
  });
});

// 删除当前文档
document.getElementById('btnDeleteDocument').addEventListener('click', () => {
  const courseId = loadActiveCourseId();
  if (!courseId) return;
  const doc = getActiveDocument(courseId);
  if (!doc) return;
  if (!confirm(`删除文档"${doc.name}"？内容将永久删除。`)) return;
  let list = loadDocuments(courseId);
  list = list.filter(d => d.id !== doc.id);
  saveDocuments(courseId, list);
  setActiveDocumentId(courseId, list[0]?.id || '');
  renderTranscriptPanel(courseId);
});

// 添加文档弹窗
function openAddDocModal() {
  const courseId = loadActiveCourseId();
  if (!courseId) { alert('请先在左侧选择一门课程'); return; }
  document.getElementById('addDocChoices').style.display = 'flex';
  document.getElementById('addDocPdfArea').style.display = 'none';
  document.getElementById('addDocTextArea').style.display = 'none';
  const statusEl = document.getElementById('pdfUploadStatus');
  if (statusEl) { statusEl.classList.remove('error'); statusEl.textContent = ''; }
  document.getElementById('newDocName').value = '';
  document.getElementById('newDocContent').value = '';
  document.getElementById('addDocModal').classList.add('open');
}

function closeAddDocModal() {
  document.getElementById('addDocModal').classList.remove('open');
}

document.getElementById('btnAddDocument').addEventListener('click', openAddDocModal);
document.getElementById('btnCloseAddDoc').addEventListener('click', closeAddDocModal);
document.getElementById('addDocModal').addEventListener('click', e => {
  if (e.target === document.getElementById('addDocModal')) closeAddDocModal();
});

document.getElementById('btnChoosePdf').addEventListener('click', () => {
  document.getElementById('addDocChoices').style.display = 'none';
  document.getElementById('addDocPdfArea').style.display = 'flex';
});

document.getElementById('btnChooseText').addEventListener('click', () => {
  document.getElementById('addDocChoices').style.display = 'none';
  document.getElementById('addDocTextArea').style.display = 'flex';
  const courseId = loadActiveCourseId();
  document.getElementById('newDocName').value = courseId ? nextLectureName(courseId) : '';
  document.getElementById('newDocName').focus();
});

document.getElementById('btnConfirmAddText').addEventListener('click', () => {
  const courseId = loadActiveCourseId();
  if (!courseId) return;
  const name = document.getElementById('newDocName').value.trim() || nextLectureName(courseId);
  // 粘贴文字入口的最小清理：归一化 \r\n、删软连字符、合并硬换行（B 任务）
  // Ctrl+V 快捷粘贴路径不应用此清理（按设计，那里通常粘的是 Otter 转录稿）
  const content = normalizePastedText(document.getElementById('newDocContent').value).trim();
  if (!content) { alert('内容不能为空'); return; }
  const doc = { id: String(Date.now()), name, type: 'transcript', content, createdAt: Date.now() };
  const list = loadDocuments(courseId);
  list.push(doc);
  saveDocuments(courseId, list);
  setActiveDocumentId(courseId, doc.id);
  closeAddDocModal();
  renderTranscriptPanel(courseId);
});

// Ctrl+V 快捷粘贴（仅在文档 Tab 激活时响应）
document.addEventListener('paste', e => {
  if (!document.getElementById('panel-docs').classList.contains('active')) return;
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  const text = e.clipboardData.getData('text/plain').trim();
  if (!text) return;
  e.preventDefault();
  const courseId = loadActiveCourseId();
  if (!courseId) return;

  let list = loadDocuments(courseId);
  const activeId = getActiveDocumentId(courseId);
  let doc = list.find(d => d.id === activeId && d.type === 'transcript')
         || list.find(d => d.type === 'transcript');

  if (!doc) {
    doc = { id: String(Date.now()), name: nextLectureName(courseId), type: 'transcript', content: text, createdAt: Date.now() };
    list.push(doc);
    setActiveDocumentId(courseId, doc.id);
  } else {
    doc.content = text;
  }
  saveDocuments(courseId, list);
  if (transcriptMode === 'edit') switchTranscriptMode('view');
  else renderTranscriptPanel(courseId);
});

// ── 页面初始化 ────────────────────────────────────────────────

const _initCid = loadActiveCourseId();
if (_initCid) {
  renderTermsTable(_initCid);
  renderTranscriptPanel(_initCid); // 同时渲染 select + 阅读区
}

// ── M9：划词即时翻译 ──────────────────────────────────────────

const MAX_AUTO_TRANSLATE = 500; // 超过此长度需手动点击翻译
const translatePopup    = document.getElementById('translatePopup');
const translateContent  = document.getElementById('translateContent');
let   translateAbort    = null; // AbortController，用于取消进行中的请求

// 根据选中区域坐标定位气泡（优先显示在上方，空间不足则在下方）
function positionTranslatePopup(selRect) {
  const margin = 10;
  const pw = translatePopup.offsetWidth  || 280;
  const ph = translatePopup.offsetHeight || 60;

  let left = selRect.left + selRect.width / 2 - pw / 2;
  left = Math.max(margin, Math.min(left, window.innerWidth - pw - margin));

  let top = selRect.top - ph - margin;
  if (top < margin) top = selRect.bottom + margin; // 上方空间不足时改为下方

  translatePopup.style.left = left + 'px';
  translatePopup.style.top  = top  + 'px';
}

function hideTranslatePopup() {
  translatePopup.style.display = 'none';
  if (translateAbort) { translateAbort.abort(); translateAbort = null; }
}

async function doTranslate(text, selRect) {
  const key = localStorage.getItem('deepseekApiKey');
  if (!key) {
    translateContent.textContent = '请先在设置里填写 API Key';
    return;
  }

  translateContent.innerHTML = '<span class="translate-loading">翻译中…</span>';
  positionTranslatePopup(selRect); // loading 内容改变后重新定位

  translateAbort = new AbortController();

  try {
    const resp = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: [{ role: 'user', content: `将以下英文翻译成中文，直接给出翻译，不要任何前缀说明：\n"${text}"` }],
        max_tokens: 300
      }),
      signal: translateAbort.signal
    });

    if (!resp.ok) { translateContent.textContent = '翻译失败，请稍后重试'; return; }

    const data = await resp.json();
    const result = data.choices?.[0]?.message?.content?.trim() || '翻译失败';
    translateContent.innerHTML = escapeHtml(result);

    // 结果内容变长后重新定位
    setTimeout(() => positionTranslatePopup(selRect), 0);

  } catch (e) {
    if (e.name !== 'AbortError') translateContent.textContent = '翻译失败：' + e.message;
  } finally {
    translateAbort = null;
  }
}

// 仅在阅读区（transcriptDisplay）触发划词翻译
document.getElementById('transcriptDisplay').addEventListener('mouseup', (e) => {
  if (translatePopup.contains(e.target)) return; // 点的是气泡内部，忽略

  const sel  = window.getSelection();
  const text = sel?.toString().trim() || '';

  if (!text) { hideTranslatePopup(); return; }

  const selRect = sel.getRangeAt(0).getBoundingClientRect();

  if (text.length <= MAX_AUTO_TRANSLATE) {
    // 短文本：自动翻译
    translateContent.innerHTML = '<span class="translate-loading">翻译中…</span>';
    translatePopup.style.display = 'block';
    positionTranslatePopup(selRect);
    doTranslate(text, selRect);
  } else {
    // 长文本：显示手动触发按钮
    translateContent.innerHTML =
      `<div class="translate-long-warning">选中内容较长（${text.length} 字符）</div>` +
      `<button class="btn-translate-long" id="btnDoLongTranslate">点击翻译</button>`;
    translatePopup.style.display = 'block';
    positionTranslatePopup(selRect);
    document.getElementById('btnDoLongTranslate').addEventListener('click', () => {
      doTranslate(text, selRect);
    }, { once: true });
  }
});

// 点击气泡外部 → 关闭
document.addEventListener('mousedown', (e) => {
  if (translatePopup.style.display !== 'none' && !translatePopup.contains(e.target)) {
    hideTranslatePopup();
  }
});

// Esc 键 → 关闭
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hideTranslatePopup();
});
