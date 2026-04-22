/* =====================================================
   LexAI — Legal Document Simplifier
   app.js — Frontend Application Logic
   ===================================================== */

const API = "http://localhost:8000/api";

// ─── State ────────────────────────────────────────────
let selectedFile = null;
let isDocumentLoaded = false;
let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;

// Compare mode state
let baseFile = null;
let targetFile = null;
let currentMode = 'analyze';

// PDF viewer state
let pdfDoc = null;
let pdfCurrentPage = 1;
let pdfTotalPages = 1;
let currentPdfUrl = null;

// Configure pdf.js worker
if (typeof pdfjsLib !== 'undefined') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

// ─── DOM References ────────────────────────────────────
const uploadZone    = document.getElementById("uploadZone");
const fileInput     = document.getElementById("fileInput");
const uploadSpinner = document.getElementById("uploadSpinner");
const progressWrap  = document.getElementById("progressWrap");
const progressBar   = document.getElementById("progressBar");
const uploadAlert   = document.getElementById("uploadAlert");
const docInfo       = document.getElementById("docInfo");
const docName       = document.getElementById("docName");
const docStats      = document.getElementById("docStats");
const docStatus     = document.getElementById("docStatus");
const docStatusText = document.getElementById("docStatusText");
const docActions    = document.getElementById("docActions");
const replaceDoc    = document.getElementById("replaceDoc");
const removeDoc     = document.getElementById("removeDoc");

const queryInput    = document.getElementById("queryInput");
const queryBtn      = document.getElementById("queryBtn");
const queryBtnText  = document.getElementById("queryBtnText");
const querySpinner  = document.getElementById("querySpinner");
const voiceBtn      = document.getElementById("voiceBtn");
const voiceIcon     = document.getElementById("voiceIcon");
const voiceBtnText  = document.getElementById("voiceBtnText");
const voiceStatus   = document.getElementById("voiceStatus");
const voiceStatusText = document.getElementById("voiceStatusText");
const queryAlert    = document.getElementById("queryAlert");

const chatArea             = document.getElementById("chatArea");
const analyzeChatContainer = document.getElementById("analyzeChatContainer");
const compareChatContainer = document.getElementById("compareChatContainer");
const emptyState        = document.getElementById("emptyState");
const emptyTitle        = document.getElementById("emptyTitle");
const emptyIcon         = document.getElementById("emptyIcon");
const emptySub          = document.getElementById("emptySub");
const promptSuggestions = document.getElementById("promptSuggestions");
const emptyFeatures     = document.getElementById("emptyFeatures");
const btnPrompts        = document.querySelectorAll(".btn-prompt");
const ollamaStatus      = document.getElementById("ollamaStatus");

// ─── Init ──────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", () => {
  checkOllamaStatus();
  bindEvents();
  loadInsightsCount();
});

function bindEvents() {
  // Upload events
  uploadZone.addEventListener("click", () => fileInput.click());
  uploadZone.addEventListener("dragover", e => { e.preventDefault(); uploadZone.classList.add("drag-over"); });
  uploadZone.addEventListener("dragleave", () => uploadZone.classList.remove("drag-over"));
  uploadZone.addEventListener("drop", e => {
    e.preventDefault();
    uploadZone.classList.remove("drag-over");
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(file);
  });
  fileInput.addEventListener("change", e => {
    if (e.target.files[0]) handleFileSelect(e.target.files[0]);
  });
  replaceDoc.addEventListener("click", () => fileInput.click());
  removeDoc.addEventListener("click", resetFileSelection);

  // Query events
  queryBtn.addEventListener("click", submitTextQuery);
  queryInput.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submitTextQuery(); }
  });
  voiceBtn.addEventListener("click", toggleVoiceRecording);
  
  btnPrompts.forEach(btn => {
    btn.addEventListener("click", () => {
      queryInput.value = btn.textContent;
      submitTextQuery();
    });
  });

  // Compare mode uploads
  const baseUploadZone   = document.getElementById("baseUploadZone");
  const baseFileInput    = document.getElementById("baseFileInput");
  const targetUploadZone = document.getElementById("targetUploadZone");
  const targetFileInput  = document.getElementById("targetFileInput");

  if (baseUploadZone) {
    baseUploadZone.addEventListener("click", () => baseFileInput.click());
    baseUploadZone.addEventListener("dragover", e => { e.preventDefault(); baseUploadZone.classList.add("drag-over"); });
    baseUploadZone.addEventListener("dragleave", () => baseUploadZone.classList.remove("drag-over"));
    baseUploadZone.addEventListener("drop", e => { e.preventDefault(); baseUploadZone.classList.remove("drag-over"); const f = e.dataTransfer.files[0]; if(f) handleBaseFile(f); });
    baseFileInput.addEventListener("change", e => { if(e.target.files[0]) handleBaseFile(e.target.files[0]); });
  }
  if (targetUploadZone) {
    targetUploadZone.addEventListener("click", () => targetFileInput.click());
    targetUploadZone.addEventListener("dragover", e => { e.preventDefault(); targetUploadZone.classList.add("drag-over"); });
    targetUploadZone.addEventListener("dragleave", () => targetUploadZone.classList.remove("drag-over"));
    targetUploadZone.addEventListener("drop", e => { e.preventDefault(); targetUploadZone.classList.remove("drag-over"); const f = e.dataTransfer.files[0]; if(f) handleTargetFile(f); });
    targetFileInput.addEventListener("change", e => { if(e.target.files[0]) handleTargetFile(e.target.files[0]); });
  }
}

// ─── Ollama Status Check ───────────────────────────────
async function checkOllamaStatus() {
  try {
    const res = await fetch("http://localhost:11434/api/tags", { signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      ollamaStatus.textContent = "⬤ Ollama Connected";
      ollamaStatus.className = "badge badge-green";
    } else {
      throw new Error();
    }
  } catch {
    ollamaStatus.textContent = "⬤ Ollama Offline";
    ollamaStatus.className = "badge badge-red";
  }
}

// ─── File Selection ────────────────────────────────────
function handleFileSelect(file) {
  if (!file.name.toLowerCase().endsWith(".pdf")) {
    showAlert(uploadAlert, "error", "⚠️ Please select a PDF file only.");
    return;
  }
  
  // Clear any existing chat session
  analyzeChatContainer.innerHTML = "";
  chatArea.style.display = "none";
  
  // Reset empty state features while processing
  emptyState.style.display = "flex";
  emptyFeatures.style.display = "flex";
  promptSuggestions.style.display = "none";
  emptyTitle.textContent = "Upload a legal document to get started";
  emptyIcon.textContent = "⚖️";
  emptySub.textContent = "Supports contracts, NDAs, rental agreements, terms of service, and more. Ask questions by text or voice.";

  selectedFile = file;
  docName.textContent = file.name;
  docStats.textContent = `Size: ${(file.size / 1024).toFixed(1)} KB`;
  docInfo.style.display = "block";
  uploadZone.style.display = "none";
  hideAlert(uploadAlert);

  uploadDocument();
}

function resetFileSelection() {
  selectedFile = null;
  fileInput.value = "";
  isDocumentLoaded = false;
  docInfo.style.display = "none";
  uploadZone.style.display = "block";
  hideAlert(uploadAlert);

  // Clear chat session and CTAs
  analyzeChatContainer.innerHTML = "";
  chatArea.style.display = "none";
  emptyState.style.display = "flex";
  emptyFeatures.style.display = "flex";
  promptSuggestions.style.display = "none";
  emptyTitle.textContent = "Upload a legal document to get started";
  emptyIcon.textContent = "⚖️";
  emptySub.textContent = "Supports contracts, NDAs, rental agreements, terms of service, and more. Ask questions by text or voice.";

  queryBtn.disabled = true;
  queryBtn.title = "Upload a document first";
  voiceBtn.disabled = true;
  voiceBtn.title = "Upload a document first";
  document.querySelector(".query-controls").title = "Upload a document first";

  // Reset PDF viewer and clause navigator
  const pdfViewerCard = document.getElementById('pdfViewerCard');
  const clauseNavCard = document.getElementById('clauseNavCard');
  const uploadCard    = document.getElementById('uploadCard');
  if (pdfViewerCard) pdfViewerCard.style.display = 'none';
  if (clauseNavCard) clauseNavCard.style.display = 'none';
  if (uploadCard)    uploadCard.style.display    = 'block';
  pdfDoc = null;
}

// ─── Document Upload ───────────────────────────────────
async function uploadDocument() {
  if (!selectedFile) return;

  setUploadLoading(true);
  showProgress(0);

  const formData = new FormData();
  formData.append("file", selectedFile);

  try {
    // Animate progress bar
    let progress = 0;
    const progressInterval = setInterval(() => {
      progress = Math.min(progress + Math.random() * 15, 85);
      showProgress(progress);
    }, 300);

    const res = await fetch(`${API}/upload`, { method: "POST", body: formData });
    clearInterval(progressInterval);
    showProgress(100);

    const data = await res.json();

    if (!res.ok) throw new Error(data.detail || "Upload failed");

    isDocumentLoaded = true;
    docStats.textContent = `Size: ${(selectedFile.size / 1024).toFixed(1)} KB · ${data.pages_processed} pages`;
    
    docStatusText.textContent = "Processed and Indexed";
    docStatusText.className = "status-processed";
    uploadSpinner.style.display = "none";
    docActions.style.display = "flex";

    queryBtn.disabled = false;
    queryBtn.title = "";
    voiceBtn.disabled = false;
    voiceBtn.title = "Record voice query";
    document.querySelector(".query-controls").title = "";

    // Switch left panel to PDF viewer
    showPdfViewer(selectedFile, data.doc_id);

    // Render clause navigator from upload response
    renderClauseNavigator(data.clauses || []);

    // Show empty prompt state
    emptyState.style.display = "flex";
    promptSuggestions.style.display = "flex";
    emptyFeatures.style.display = "none";
    emptyTitle.textContent = "Your document is ready!";
    emptySub.textContent = "Ask a question below or choose a prompt to get started.";
    emptyIcon.textContent = "✅";

    setTimeout(() => {
      progressWrap.style.display = "none";
      showProgress(0);
    }, 1000);

  } catch (err) {
    showProgress(0);
    progressWrap.style.display = "none";
    docStatusText.textContent = "Upload failed";
    docStatusText.className = "status-processing";
    uploadSpinner.style.display = "none";
    docActions.style.display = "flex";
    showAlert(uploadAlert, "error", `❌ ${err.message}`);
  } finally {
    setUploadLoading(false);
  }
}

// ─── Text Query ────────────────────────────────────────
async function submitTextQuery() {
  const query = queryInput.value.trim();
  if (!query) {
    showAlert(queryAlert, "error", "Please enter a question.");
    return;
  }

  if (!isDocumentLoaded) {
    showAlert(queryAlert, "error", "Please upload a legal document first.");
    return;
  }

  setQueryLoading(true);
  hideAlert(queryAlert);
  appendUserBubble(query);

  try {
    const typingId = appendTypingIndicator();
    
    const res = await fetch(`${API}/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query, top_k: 5, tts: true }),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Query failed");

    renderResponse(data, typingId);
  } catch (err) {
    showAlert(queryAlert, "error", `❌ ${err.message}`);
    // Optionally remove typing status on error
  } finally {
    setQueryLoading(false);
  }
}

// ─── Voice Recording ───────────────────────────────────
async function toggleVoiceRecording() {
  if (!isRecording) {
    await startRecording();
  } else {
    await stopRecordingAndQuery();
  }
}

async function startRecording() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioChunks = [];
    mediaRecorder = new MediaRecorder(stream, { mimeType: "audio/webm" });

    mediaRecorder.ondataavailable = e => {
      if (e.data.size > 0) audioChunks.push(e.data);
    };

    mediaRecorder.start(250);
    isRecording = true;

    voiceBtn.classList.add("recording");
    voiceIcon.textContent = "⏹️";
    voiceBtnText.textContent = "Stop";
    voiceStatus.style.display = "flex";
    voiceStatusText.textContent = "Listening... speak your question";

  } catch (err) {
    showAlert(queryAlert, "error", "❌ Microphone access denied. Please allow mic access and try again.");
  }
}

async function stopRecordingAndQuery() {
  if (!mediaRecorder) return;

  isRecording = false;
  voiceBtn.classList.remove("recording");
  voiceIcon.textContent = "🎤";
  voiceBtnText.textContent = "Record";
  voiceStatusText.textContent = "Processing audio...";

  // Stop recording
  mediaRecorder.stop();
  mediaRecorder.stream.getTracks().forEach(t => t.stop());

  // Wait for all data
  await new Promise(resolve => { mediaRecorder.onstop = resolve; });

  const audioBlob = new Blob(audioChunks, { type: "audio/webm" });

  if (!isDocumentLoaded) {
    showAlert(queryAlert, "error", "Please upload a legal document first.");
    voiceStatus.style.display = "none";
    return;
  }

  setQueryLoading(true);
  hideAlert(queryAlert);
  voiceStatusText.textContent = "Transcribing & querying...";

  try {
    const typingId = appendTypingIndicator();
    
    const formData = new FormData();
    formData.append("audio", audioBlob, "voice_query.webm");
    formData.append("top_k", "5");
    formData.append("tts", "true");

    const res = await fetch(`${API}/voice-query`, { method: "POST", body: formData });
    const data = await res.json();

    if (!res.ok) throw new Error(data.detail || "Voice query failed");

    // Render the transcript and response as chat
    const typingEl = document.getElementById(typingId);
    if (typingEl) typingEl.remove();
    
    appendUserBubble(`🎤 Transcribed: "${data.transcript}"`);
    const newTypingId = appendTypingIndicator();

    renderResponse(data, newTypingId);
  } catch (err) {
    showAlert(queryAlert, "error", `❌ ${err.message}`);
  } finally {
    setQueryLoading(false);
    voiceStatus.style.display = "none";
  }
}

// ─── Render Response ───────────────────────────────────
function appendUserBubble(text) {
  emptyState.style.display = "none";
  chatArea.style.display = "flex";
  
  const div = document.createElement("div");
  div.className = "chat-bubble bubble-user fade-in";
  div.innerHTML = escapeHtml(text);
  
  const activeContainer = currentMode === 'analyze' ? analyzeChatContainer : compareChatContainer;
  activeContainer.appendChild(div);
  activeContainer.scrollTop = activeContainer.scrollHeight;
}

function appendTypingIndicator() {
  emptyState.style.display = "none";
  chatArea.style.display = "flex";
  
  const div = document.createElement("div");
  div.className = "chat-bubble bubble-ai fade-in";
  div.id = "typing-" + Date.now();
  div.innerHTML = `<div class="typing-indicator"><span></span><span></span><span></span></div>`;
  
  const activeContainer = currentMode === 'analyze' ? analyzeChatContainer : compareChatContainer;
  activeContainer.appendChild(div);
  activeContainer.scrollTop = activeContainer.scrollHeight;
  return div.id;
}

function renderResponse(data, typingId) {
  const typingEl = document.getElementById(typingId);
  if (typingEl) typingEl.remove();

  const bubble = document.createElement("div");
  bubble.className = "chat-bubble bubble-ai fade-in";
  
  let html = markdownToHtml(data.explanation || "No explanation available.");
  
  if (data.audio_url) {
    html += `
      <div class="audio-player" style="margin-top: 16px; border-top: 1px solid var(--border); padding-top: 12px; display: flex; align-items: center; gap: 8px;">
        <span style="font-size: 20px;">🔊</span>
        <audio controls src="${data.audio_url}" style="height: 36px; border-radius: 4px; flex: 1; min-width: 200px;"></audio>
      </div>`;
  }

  if (data.risks && data.risks.length > 0) {
    let risksHtml = `<div class="risk-list" style="margin-top: 16px; border-top: 1px dashed var(--border); padding-top: 12px;">`;
    risksHtml += `<div style="font-weight: 600; font-size: 13px; color: var(--warning); margin-bottom: 8px;">⚠️ Risk Highlights</div>`;
    data.risks.forEach(risk => {
      risksHtml += `
        <div class="risk-item ${risk.risk_level}" style="margin-bottom: 8px; border-radius: 6px; padding: 10px;">
          <div class="risk-item-header">
            <span class="risk-keyword">${escapeHtml(risk.keyword)}</span>
            <span class="risk-level-badge">${risk.risk_level}</span>
          </div>
          <p class="risk-sentence" style="margin-bottom: 0;">${escapeHtml(risk.sentence)}</p>
        </div>`;
    });
    risksHtml += `</div>`;
    html += risksHtml;
  }

  if (data.sources && data.sources.length > 0) {
    let srcHtml = `<div class="sources-list" style="margin-top: 16px; border-top: 1px dashed var(--border); padding-top: 12px;">`;
    srcHtml += `<div style="font-weight: 600; font-size: 13px; color: var(--accent); margin-bottom: 8px;">📌 Retrieved Clauses</div>`;
    data.sources.forEach(src => {
      const relevancePct = Math.round((src.relevance_score || 0) * 100);
      srcHtml += `
        <div class="source-item" style="margin-bottom: 8px; padding: 10px; background: rgba(0,0,0,0.2); border-radius: 6px; border: 1px solid var(--border);">
          <div class="source-header">
            <span class="source-page">Page ${src.page || "?"}</span>
            <span class="source-relevance">${relevancePct}% match</span>
          </div>
          <p class="source-snippet" style="margin-bottom: 0px;">${escapeHtml(src.snippet || "")}</p>
        </div>`;
    });
    srcHtml += `</div>`;
    html += srcHtml;
  }

  bubble.innerHTML = html;

  // Add bookmark button
  const bookmarkBtn = document.createElement("button");
  bookmarkBtn.className = "btn-bookmark";
  bookmarkBtn.title = "Save this insight";
  bookmarkBtn.innerHTML = "⭐";
  bookmarkBtn.onclick = () => saveInsight(data.explanation || "", data);
  bubble.appendChild(bookmarkBtn);

  analyzeChatContainer.appendChild(bubble);
  
  queryInput.value = "";
  queryInput.style.height = "60px"; // Reset height if resized
  
  setTimeout(() => {
    analyzeChatContainer.scrollTop = analyzeChatContainer.scrollHeight;
  }, 100);
}

function markdownToHtml(text) {
  let html = text;

  // 1. Handle Tables (Robust Parsing)
  const lines = html.split('\n');
  let result = [];
  let inTable = false;
  let tableRows = [];

  for (let line of lines) {
    const trimmed = line.trim();
    // A table line usually has at least 2 pipes
    const pipeCount = (trimmed.match(/\|/g) || []).length;
    
    if (pipeCount >= 2 && (trimmed.startsWith('|') || trimmed.includes('|'))) {
      if (!inTable) {
        inTable = true;
        tableRows = [];
      }
      
      // Skip separator lines like |---|---|
      if (trimmed.includes('---')) continue;
      
      // Split by pipes and remove empty ends
      let cells = trimmed.split('|');
      if (cells[0].trim() === '') cells.shift();
      if (cells[cells.length - 1]?.trim() === '') cells.pop();
      
      const tag = tableRows.length === 0 ? 'th' : 'td';
      const row = `<tr>${cells.map(c => `<${tag}>${c.trim()}</${tag}>`).join('')}</tr>`;
      tableRows.push(row);
    } else {
      if (inTable) {
        if (tableRows.length > 0) {
          result.push(`<table>${tableRows.join('')}</table>`);
        }
        inTable = false;
        tableRows = [];
      }
      result.push(line);
    }
  }
  if (inTable && tableRows.length > 0) result.push(`<table>${tableRows.join('')}</table>`);
  html = result.join('\n');

  // 2. Standard Markdown
  html = html.replace(/^## (.+)$/gm, "<h2>$1</h2>");
  html = html.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/^\d+\.\s+(.+)$/gm, "<li>$1</li>");
  html = html.replace(/^[-•]\s+(.+)$/gm, "<li>$1</li>");
  html = html.replace(/(<li>.*<\/li>\n?)+/gs, match => `<ul>${match}</ul>`);
  
  // 3. Newlines and Paragraphs
  html = html.replace(/\n\n([^<|])/g, "<p>$1");
  html = html.replace(/([^>|])\n\n/g, "$1</p>\n");
  html = html.replace(/([^>|])\n([^<|])/g, "$1<br>$2");

  return html;
}

// ─── Utilities ─────────────────────────────────────────
function copyResponseText() {
  const text = explanationContent.innerText;
  navigator.clipboard.writeText(text).then(() => {
    copyResponse.textContent = "✅";
    setTimeout(() => { copyResponse.textContent = "📋"; }, 2000);
  });
}

function toggleSourcesList() {
  const isOpen = sourcesList.style.display !== "none";
  sourcesList.style.display = isOpen ? "none" : "flex";
  toggleSources.textContent = isOpen ? "▶" : "▼";
}

async function clearChatHistory() {
  await fetch(`${API}/history`, { method: "DELETE" });
  historyList.innerHTML = "";
  historyCard.style.display = "none";
}

function setUploadLoading(loading) {
  if (loading) {
    docStatus.style.display = "flex";
    docActions.style.display = "none";
    docStatusText.textContent = "Processing...";
    docStatusText.className = "status-processing";
    uploadSpinner.style.display = "inline-block";
    progressWrap.style.display = "block";
  } else {
    progressWrap.style.display = "none";
  }
}

function setQueryLoading(loading) {
  queryBtn.disabled = loading;
  queryBtnText.style.display = loading ? "none" : "inline";
  querySpinner.style.display = loading ? "inline-block" : "none";
  voiceBtn.disabled = loading;
}

function showProgress(pct) {
  progressBar.style.width = `${pct}%`;
}

function showAlert(el, type, msg) {
  el.className = `alert alert-${type}`;
  el.textContent = msg;
  el.style.display = "flex";
}

function hideAlert(el) {
  el.style.display = "none";
}

function escapeHtml(str) {
  if (!str) return "";
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// ─── Mode Switching ───────────────────────────────────────
function switchMode(mode) {
  currentMode = mode;
  const analyzePanel = document.getElementById('analyzePanel');
  const comparePanel = document.getElementById('comparePanel');
  const queryCard    = document.getElementById('queryCard');
  const tabAnalyze   = document.getElementById('tabAnalyze');
  const tabCompare   = document.getElementById('tabCompare');

  if (mode === 'analyze') {
    analyzePanel.style.display = 'flex';
    comparePanel.style.display = 'none';
    queryCard.style.display    = 'block';
    tabAnalyze.classList.add('active');
    tabCompare.classList.remove('active');
    
    analyzeChatContainer.style.display = 'flex';
    compareChatContainer.style.display = 'none';
    
    if (analyzeChatContainer.children.length === 0) {
      emptyState.style.display = 'flex';
      chatArea.style.display = 'none';
      
      if (isDocumentLoaded) {
        emptyTitle.textContent = "Your document is ready!";
        emptySub.textContent = "Ask a question below or choose a prompt to get started.";
        emptyIcon.textContent = "✅";
        promptSuggestions.style.display = "flex";
        emptyFeatures.style.display = "none";
      } else {
        emptyTitle.textContent = "Upload a legal document to get started";
        emptySub.textContent = "Supports contracts, NDAs, rental agreements, terms of service, and more. Ask questions by text or voice.";
        emptyIcon.textContent = "⚖️";
        promptSuggestions.style.display = "none";
        emptyFeatures.style.display = "flex";
      }
    } else {
      emptyState.style.display = 'none';
      chatArea.style.display = 'flex';
    }
  } else {
    analyzePanel.style.display = 'none';
    comparePanel.style.display = 'flex';
    queryCard.style.display    = 'none';
    tabAnalyze.classList.remove('active');
    tabCompare.classList.add('active');
    
    analyzeChatContainer.style.display = 'none';
    compareChatContainer.style.display = 'flex';
    
    if (compareChatContainer.children.length === 0) {
      emptyState.style.display = 'flex';
      emptyTitle.textContent = "Compare Documents";
      emptySub.textContent = "Select a Base Document and a Target Document to compare their contents.";
      emptyIcon.textContent = "⚖️";
      promptSuggestions.style.display = 'none';
      emptyFeatures.style.display = 'none';
      chatArea.style.display = 'none';
    } else {
      emptyState.style.display = 'none';
      chatArea.style.display = 'flex';
    }
  }
}

// ─── PDF Viewer ─────────────────────────────────────────
function showPdfViewer(file, docId) {
  const uploadCard    = document.getElementById('uploadCard');
  const pdfViewerCard = document.getElementById('pdfViewerCard');
  const pdfViewerTitle = document.getElementById('pdfViewerTitle');
  uploadCard.style.display    = 'none';
  pdfViewerCard.style.display = 'flex';
  pdfViewerTitle.textContent  = file.name.length > 22 ? file.name.substring(0,22)+'...' : file.name;

  const objectUrl = URL.createObjectURL(file);
  currentPdfUrl   = objectUrl;
  loadPdf(objectUrl);
}

async function loadPdf(url) {
  if (typeof pdfjsLib === 'undefined') return;
  try {
    pdfDoc = await pdfjsLib.getDocument(url).promise;
    pdfTotalPages  = pdfDoc.numPages;
    pdfCurrentPage = 1;
    renderPdfPage(pdfCurrentPage);
  } catch(e) {
    console.warn('PDF.js load error:', e);
  }
}

async function renderPdfPage(pageNum) {
  if (!pdfDoc) return;
  const page    = await pdfDoc.getPage(pageNum);
  const canvas  = document.getElementById('pdfCanvas');
  const wrap    = document.getElementById('pdfCanvasWrap');
  const scale   = wrap.clientWidth / page.getViewport({ scale: 1 }).width;
  const vp      = page.getViewport({ scale: Math.max(scale, 0.8) });
  const ctx     = canvas.getContext('2d');
  canvas.width  = vp.width;
  canvas.height = vp.height;
  await page.render({ canvasContext: ctx, viewport: vp }).promise;

  const indicator = document.getElementById('pdfPageIndicator');
  const pageNum2  = document.getElementById('pdfPageNum');
  if (indicator) indicator.textContent = `Page ${pageNum}`;
  if (pageNum2)  pageNum2.textContent  = `${pageNum} / ${pdfTotalPages}`;

  const prevBtn = document.getElementById('pdfPrevBtn');
  const nextBtn = document.getElementById('pdfNextBtn');
  if (prevBtn) prevBtn.disabled = pageNum <= 1;
  if (nextBtn) nextBtn.disabled = pageNum >= pdfTotalPages;
}

function pdfNavigate(delta) {
  const newPage = pdfCurrentPage + delta;
  if (newPage < 1 || newPage > pdfTotalPages) return;
  pdfCurrentPage = newPage;
  renderPdfPage(pdfCurrentPage);
}

function jumpToPdfPage(pageNum) {
  if (!pdfDoc || pageNum < 1 || pageNum > pdfTotalPages) return;
  pdfCurrentPage = pageNum;
  renderPdfPage(pdfCurrentPage);
  const pdfCard = document.getElementById('pdfViewerCard');
  if (pdfCard) pdfCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ─── Compare Mode ────────────────────────────────────────
function handleBaseFile(file) {
  if (!file.name.toLowerCase().endsWith('.pdf')) return;
  baseFile = file;
  const info  = document.getElementById('baseDocInfo');
  const name  = document.getElementById('baseDocName');
  const stats = document.getElementById('baseDocStats');
  const zone  = document.getElementById('baseUploadZone');
  name.textContent  = file.name;
  stats.textContent = `${(file.size/1024).toFixed(1)} KB`;
  info.style.display = 'block';
  zone.style.display = 'none';
  updateCompareBtn();
}

function handleTargetFile(file) {
  if (!file.name.toLowerCase().endsWith('.pdf')) return;
  targetFile = file;
  const info  = document.getElementById('targetDocInfo');
  const name  = document.getElementById('targetDocName');
  const stats = document.getElementById('targetDocStats');
  const zone  = document.getElementById('targetUploadZone');
  name.textContent  = file.name;
  stats.textContent = `${(file.size/1024).toFixed(1)} KB`;
  info.style.display = 'block';
  zone.style.display = 'none';
  updateCompareBtn();
}

function updateCompareBtn() {
  const btn = document.getElementById('compareBtn');
  if (btn) btn.disabled = !(baseFile && targetFile);
}

async function runComparison() {
  if (!baseFile || !targetFile) return;
  const btn     = document.getElementById('compareBtn');
  const spinner = document.getElementById('compareSpinner');
  const btnText = document.getElementById('compareBtnText');
  const alert   = document.getElementById('compareAlert');

  btn.disabled = true;
  spinner.style.display = 'inline-block';
  btnText.textContent = 'Analysing...';
  hideAlert(alert);

  // Show chat area with typing indicator
  emptyState.style.display = 'none';
  chatArea.style.display   = 'flex';
  appendUserBubble(`⚖️ Comparing "${baseFile.name}" vs "${targetFile.name}"`);
  const typingId = appendTypingIndicator();

  try {
    const fd = new FormData();
    fd.append('base_file',   baseFile);
    fd.append('target_file', targetFile);

    const res  = await fetch(`${API}/compare`, { method: 'POST', body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || 'Comparison failed');

    const typingEl = document.getElementById(typingId);
    if (typingEl) typingEl.remove();
    renderComparisonResult(data);

  } catch(err) {
    const typingEl = document.getElementById(typingId);
    if (typingEl) typingEl.remove();
    showAlert(alert, 'error', `❌ ${err.message}`);
  } finally {
    btn.disabled  = false;
    spinner.style.display = 'none';
    btnText.textContent = 'Compare Documents';
  }
}

function renderComparisonResult(data) {
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble bubble-ai fade-in';

  const header = `<div class="compare-result-header">
    <span class="compare-doc-badge">Doc A: ${escapeHtml(data.base_filename)} (${data.base_pages}p)</span>
    <span class="compare-vs">↔️</span>
    <span class="compare-doc-badge compare-doc-badge-b">Doc B: ${escapeHtml(data.target_filename)} (${data.target_pages}p)</span>
  </div>`;

  bubble.innerHTML = header + markdownToHtml(data.comparison || 'No comparison result.');

  // Bookmark button
  const bkBtn = document.createElement('button');
  bkBtn.className = 'btn-bookmark';
  bkBtn.innerHTML = '⭐';
  bkBtn.onclick = () => saveInsight(data.comparison, { type: 'compare', base: data.base_filename, target: data.target_filename });
  bubble.appendChild(bkBtn);

  compareChatContainer.appendChild(bubble);
  setTimeout(() => { compareChatContainer.scrollTop = compareChatContainer.scrollHeight; }, 100);
}

// ─── Insights Tray ───────────────────────────────────────
function toggleInsightsTray() {
  const tray    = document.getElementById('insightsTray');
  const overlay = document.getElementById('insightsOverlay');
  const isOpen  = tray.classList.contains('open');
  if (isOpen) {
    tray.classList.remove('open');
    overlay.classList.remove('open');
  } else {
    tray.classList.add('open');
    overlay.classList.add('open');
    loadInsights();
  }
}

async function saveInsight(content, meta = {}) {
  try {
    const res = await fetch(`${API}/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: meta.type || 'ai_response', content: content.substring(0,2000), meta_data: meta })
    });
    if (!res.ok) throw new Error('Save failed');
    loadInsightsCount();
    // Flash the tray button
    const btn = document.getElementById('insightsTrayBtn');
    btn.style.transform = 'scale(1.3)';
    setTimeout(() => { btn.style.transform = 'scale(1)'; }, 300);
  } catch(e) {
    console.warn('Save insight failed:', e);
  }
}

async function loadInsightsCount() {
  try {
    const res  = await fetch(`${API}/notes`);
    const data = await res.json();
    const count = (data.notes || []).length;
    const badge = document.getElementById('insightsCount');
    if (badge) {
      badge.textContent = count;
      badge.style.display = count > 0 ? 'flex' : 'none';
    }
  } catch(e) {}
}

async function loadInsights() {
  const body  = document.getElementById('insightsTrayBody');
  const empty = document.getElementById('insightsEmpty');
  body.innerHTML = '<div style="text-align:center;padding:24px;color:var(--text-muted);"><div class="spinner" style="margin:0 auto 8px;"></div>Loading...</div>';

  try {
    const res  = await fetch(`${API}/notes`);
    const data = await res.json();
    const notes = data.notes || [];

    if (notes.length === 0) {
      body.innerHTML = '';
      body.appendChild(empty);
      empty.style.display = 'flex';
      return;
    }

    body.innerHTML = notes.map(n => `
      <div class="insight-card" id="insight-${n.id}">
        <div class="insight-card-header">
          <span class="insight-type-badge">${n.type === 'compare' ? '⚖️ Compare' : '🧠 Analysis'}</span>
          <span class="insight-date">${new Date(n.created_at).toLocaleDateString()}</span>
          <button class="btn-icon btn-icon-sm" onclick="deleteInsight(${n.id})" title="Delete">🗑️</button>
        </div>
        <p class="insight-preview">${escapeHtml((n.content||'').substring(0,200))}${n.content && n.content.length>200?'...':''}</p>
      </div>
    `).join('');

    // Update count
    const badge = document.getElementById('insightsCount');
    if (badge) { badge.textContent = notes.length; badge.style.display = 'flex'; }
  } catch(e) {
    body.innerHTML = '<div style="color:var(--danger);padding:16px;">Failed to load insights.</div>';
  }
}

async function deleteInsight(id) {
  try {
    await fetch(`${API}/notes/${id}`, { method: 'DELETE' });
    const el = document.getElementById(`insight-${id}`);
    if (el) { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }
    loadInsightsCount();
  } catch(e) {
    console.warn('Delete failed:', e);
  }
}

async function exportNotes() {
  try {
    const res   = await fetch(`${API}/notes`);
    const data  = await res.json();
    const notes = data.notes || [];
    if (!notes.length) { alert('No saved insights to export.'); return; }

    const md = `# LexAI Saved Insights\nExported: ${new Date().toLocaleString()}\n\n` +
      notes.map((n,i) => `## Insight ${i+1} \u2014 ${n.type} (${new Date(n.created_at).toLocaleDateString()})\n\n${n.content}\n`).join('\n---\n\n');

    const blob = new Blob([md], { type: 'text/markdown' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `LexAI_Insights_${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  } catch(e) {
    console.warn('Export failed:', e);
  }
}

// ─── Clause Navigator ─────────────────────────────────────────────
const RISK_COLORS = {
  HIGH:   { bg: 'rgba(239,68,68,0.1)',    border: 'rgba(239,68,68,0.3)',    text: '#ef4444' },
  MEDIUM: { bg: 'rgba(245,158,11,0.1)',   border: 'rgba(245,158,11,0.3)',   text: '#f59e0b' },
  LOW:    { bg: 'rgba(59,130,246,0.1)',   border: 'rgba(59,130,246,0.3)',   text: '#3b82f6' },
};

function renderClauseNavigator(clauses) {
  const card    = document.getElementById('clauseNavCard');
  const list    = document.getElementById('clauseNavList');
  const empty   = document.getElementById('clauseNavEmpty');
  const badge   = document.getElementById('clauseCountBadge');

  if (!card) return;
  card.style.display = 'flex';

  if (!clauses || clauses.length === 0) {
    empty.style.display = 'block';
    list.style.display  = 'none';
    badge.textContent   = '0 clauses';
    return;
  }

  empty.style.display = 'none';
  list.style.display  = 'flex';
  badge.textContent   = `${clauses.length} clause${clauses.length !== 1 ? 's' : ''}`;

  list.innerHTML = clauses.map(c => {
    const colors = RISK_COLORS[c.risk_level] || RISK_COLORS.LOW;
    return `
      <div class="clause-chip"
           style="--chip-bg:${colors.bg}; --chip-border:${colors.border}; --chip-text:${colors.text};"
           onclick="jumpToClause(${c.page}, ${JSON.stringify(c.label).replace(/"/g, '&quot;')}, ${JSON.stringify(c.snippet).replace(/"/g, '&quot;')})"
           title="Page ${c.page} · Click to jump\n\n${c.snippet}">
        <span class="clause-chip-icon">${c.icon}</span>
        <span class="clause-chip-label">${c.label}</span>
        <span class="clause-chip-risk">${c.risk_level}</span>
        <span class="clause-chip-page">p.${c.page}</span>
      </div>`;
  }).join('');
}

function jumpToClause(pageNum, label, snippet) {
  // Jump PDF viewer to page
  jumpToPdfPage(pageNum);

  // Highlight the clause chip
  document.querySelectorAll('.clause-chip').forEach(el => el.classList.remove('active'));
  event.currentTarget.classList.add('active');

  // Inject an AI-style info bubble in chat showing clause preview
  emptyState.style.display = 'none';
  chatArea.style.display   = 'flex';

  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble bubble-clause-jump fade-in';
  bubble.innerHTML = `
    <div class="clause-jump-header">
      <span>📍 Jumped to <strong>${escapeHtml(label)}</strong> — Page ${pageNum}</span>
    </div>
    <p class="clause-jump-snippet">${escapeHtml(snippet)}</p>
    <button class="btn-ask-clause" onclick="askAboutClause('${escapeHtml(label)}')">
      🔍 Ask LexAI about this clause
    </button>`;
  analyzeChatContainer.appendChild(bubble);
  analyzeChatContainer.scrollTop = analyzeChatContainer.scrollHeight;
}

function askAboutClause(label) {
  queryInput.value = `Explain the ${label} clause and what it means for me`;
  // Scroll to query
  queryInput.scrollIntoView({ behavior: 'smooth' });
  queryInput.focus();
}
