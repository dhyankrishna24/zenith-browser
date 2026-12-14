import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const params = new URLSearchParams(window.location.search);
const fileUrl = params.get('file') ?? '';
const initialTheme = params.get('theme') ?? 'dark';

const themeSelect = document.getElementById('theme-select') as HTMLSelectElement;
const pagesContainer = document.getElementById('pages') as HTMLDivElement;
const pageIndicator = document.getElementById('page-indicator') as HTMLSpanElement;
const zoomLabel = document.getElementById('zoom-label') as HTMLSpanElement;

let scale = 1.25;
let pdfDoc: pdfjsLib.PDFDocumentProxy | null = null;
let currentPage = 1;

function applyTheme(mode: string): void {
  let resolved = mode;
  if (mode === 'auto') {
    resolved = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.body.dataset.theme = resolved;
}

themeSelect.value = initialTheme;
applyTheme(initialTheme);
themeSelect.addEventListener('change', () => applyTheme(themeSelect.value));

async function renderAllPages(): Promise<void> {
  if (!pdfDoc) return;
  pagesContainer.innerHTML = '';
  pageIndicator.textContent = `Page ${currentPage} / ${pdfDoc.numPages}`;
  zoomLabel.textContent = `${Math.round(scale * 100)}%`;

  for (let num = 1; num <= pdfDoc.numPages; num++) {
    const page = await pdfDoc.getPage(num);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.className = 'pdf-page-canvas';
    canvas.dataset.page = String(num);
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      await page.render({ canvasContext: ctx, viewport }).promise;
    }
    pagesContainer.appendChild(canvas);
  }
}

document.getElementById('zoom-in')?.addEventListener('click', () => {
  scale = Math.min(3, scale + 0.2);
  void renderAllPages();
});

document.getElementById('zoom-out')?.addEventListener('click', () => {
  scale = Math.max(0.5, scale - 0.2);
  void renderAllPages();
});

document.getElementById('prev-page')?.addEventListener('click', () => {
  if (!pdfDoc) return;
  currentPage = Math.max(1, currentPage - 1);
  pagesContainer.querySelector(`[data-page="${currentPage}"]`)?.scrollIntoView({ behavior: 'smooth' });
  pageIndicator.textContent = `Page ${currentPage} / ${pdfDoc.numPages}`;
});

document.getElementById('next-page')?.addEventListener('click', () => {
  if (!pdfDoc) return;
  currentPage = Math.min(pdfDoc.numPages, currentPage + 1);
  pagesContainer.querySelector(`[data-page="${currentPage}"]`)?.scrollIntoView({ behavior: 'smooth' });
  pageIndicator.textContent = `Page ${currentPage} / ${pdfDoc.numPages}`;
});

async function boot(): Promise<void> {
  if (!fileUrl) {
    pagesContainer.innerHTML = '<p>No PDF URL provided.</p>';
    return;
  }
  const loadingTask = pdfjsLib.getDocument(fileUrl);
  pdfDoc = await loadingTask.promise;
  await renderAllPages();
}

boot().catch((err) => {
  pagesContainer.innerHTML = `<p style="color:#f26d7d">Failed to load PDF: ${String(err)}</p>`;
});
