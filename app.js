/* ============================================================================
   QuickScan Print - Complete Application Logic (ES6+ Vanilla JS)
   Zero-build-step: Customer Portal, Shopkeeper Dashboard, Super Admin & Demo Mode
   ============================================================================ */

(() => {
  'use strict';

  // ==========================================================================
  // 1. SUPABASE CONFIGURATION (Leave empty to run in local Demo Mode)
  // ==========================================================================
  const SUPABASE_URL = 'https://kbojkisorrzbvvmhpleq.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_VqTwjr_xJo6TCbmUdvIFlg_hMrucc2j';

  const IS_DEMO = !SUPABASE_URL || !SUPABASE_ANON_KEY;
  const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
  const DEMO_STORAGE_KEY = 'quickscan_print_demo_v1';
  const DEMO_CHANNEL_NAME = 'quickscan_print_demo_sync';

  const supabaseClient = (!IS_DEMO && window.supabase)
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      })
    : null;

  const demoChannel = typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel(DEMO_CHANNEL_NAME)
    : null;

  // ==========================================================================
  // 2. SECURITY & FORMATTING HELPERS
  // ==========================================================================
  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isSafePreviewUrl(url) {
    if (typeof url !== 'string' || !url.trim()) return false;
    const trimmed = url.trim();
    if (trimmed.startsWith('https://')) return true;
    if (IS_DEMO) {
      return (
        trimmed.startsWith('blob:') ||
        trimmed.startsWith('data:application/pdf') ||
        trimmed.startsWith('data:image/') ||
        trimmed.startsWith('data:text/html')
      );
    }
    return false;
  }

  function formatINR(amount) {
    const num = Number(amount) || 0;
    return `₹${num.toFixed(2)}`;
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function generatePickupPin() {
    return String(Math.floor(1000 + Math.random() * 9000));
  }

  function sanitizeFilename(name) {
    return name.replace(/[^a-zA-Z0-9._-]/g, '_');
  }

  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type === 'error' ? 'error' : type === 'success' ? 'success' : ''}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 4000);
  }

  function getStatusBadgeClass(status) {
    switch (status) {
      case 'Pending Approval': return 'badge-pending';
      case 'Queued': return 'badge-queued';
      case 'Ready': return 'badge-ready';
      case 'Completed': return 'badge-completed';
      case 'Rejected': return 'badge-rejected';
      default: return 'badge-queued';
    }
  }

  function getShopCustomerUrl(slug) {
    const base = window.location.href.split('?')[0].replace(/admin\.html$/, 'index.html');
    const normalizedBase = base.endsWith('.html') ? base : `${base.replace(/\/$/, '')}/index.html`;
    return `${normalizedBase}?shop=${encodeURIComponent(slug)}`;
  }

  function renderQRCode(containerEl, text, size = 180) {
    if (!containerEl) return;
    containerEl.innerHTML = '';
    if (typeof window.QRCode === 'function') {
      new window.QRCode(containerEl, {
        text,
        width: size,
        height: size,
        colorDark: '#0f172a',
        colorLight: '#ffffff',
        correctLevel: window.QRCode.CorrectLevel.M
      });
    } else {
      containerEl.textContent = text;
    }
  }

  // ==========================================================================
  // 3. DEMO MODE DATA STORE (Fallback when Supabase keys are empty)
  // ==========================================================================
  function createSamplePreviewUrl(title, lines) {
    const html = `<!DOCTYPE html><html><body style="font-family:sans-serif;padding:32px;color:#0f172a;">
      <h2>${escapeHtml(title)}</h2><hr/>
      ${lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('')}
      <p style="margin-top:24px;color:#64748b;font-size:13px;">QuickScan Print — Demo Document Preview</p>
    </body></html>`;
    return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
  }

  function computeNextDueDate(interval) {
    const days = interval === 'weekly' ? 7 : interval === 'bi-monthly' ? 15 : 30;
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  }

  function formatShortDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  }

  function getInitialDemoData() {
    const now = new Date();
    const earlier = new Date(now.getTime() - 45 * 60 * 1000).toISOString();
    const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString();
    return {
      shops: [
        {
          id: 'demo-shop-1',
          owner_id: 'demo-owner-1',
          shop_name: 'Campus QuickPrint',
          slug: 'campus-print',
          upi_id: 'campusprint@okaxis',
          bw_price: 2.0,
          color_price: 10.0,
          duplex_discount: 0.5,
          bw_duplex_price: 7.0,
          color_duplex_price: 15.0,
          min_double_pages: 2,
          auto_approve_limit: 15,
          billing_interval: 'monthly',
          payment_status: 'Paid',
          next_billing_due: computeNextDueDate('monthly'),
          last_paid_at: twoDaysAgo,
          is_active: true,
          created_at: twoDaysAgo
        },
        {
          id: 'demo-shop-2',
          owner_id: 'demo-owner-2',
          shop_name: 'Library Laser Hub',
          slug: 'library-hub',
          upi_id: 'libraryhub@okicici',
          bw_price: 1.5,
          color_price: 8.0,
          duplex_discount: 0.25,
          auto_approve_limit: 15,
          billing_interval: 'weekly',
          payment_status: 'Pending',
          next_billing_due: computeNextDueDate('weekly'),
          last_paid_at: twoDaysAgo,
          is_active: true,
          created_at: twoDaysAgo
        }
      ],
      print_jobs: [
        {
          id: 'demo-job-1',
          shop_id: 'demo-shop-1',
          pickup_pin: '4821',
          customer_name: 'Riya Verma',
          files: [
            {
              name: 'OS_Lab_Manual.pdf',
              path: 'demo-shop-1/OS_Lab_Manual.pdf',
              url: createSamplePreviewUrl('OS_Lab_Manual.pdf', ['Customer: Riya Verma', '14 Pages • B&W • Double-Sided', 'Status: Awaiting Shopkeeper Approval (> 10 pages limit)']),
              pages: 14
            }
          ],
          total_pages: 14,
          copies: 1,
          is_color: false,
          is_duplex: true,
          total_amount: 21.0,
          status: 'Pending Approval',
          created_at: earlier
        },
        {
          id: 'demo-job-2',
          shop_id: 'demo-shop-1',
          pickup_pin: '7390',
          customer_name: 'Kabir Mehta',
          files: [
            {
              name: 'Resume_2026.pdf',
              path: 'demo-shop-1/Resume_2026.pdf',
              url: createSamplePreviewUrl('Resume_2026.pdf', ['Customer: Kabir Mehta', '2 Pages • Full Color • 2 Copies', 'Auto-approved and queued for printing']),
              pages: 2
            }
          ],
          total_pages: 2,
          copies: 2,
          is_color: true,
          is_duplex: false,
          total_amount: 40.0,
          status: 'Completed',
          created_at: now.toISOString()
        }
      ]
    };
  }

  function loadDemoData() {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.shops) && Array.isArray(parsed.print_jobs)) {
          return parsed;
        }
      }
    } catch (_) {
      // Fallback to seed
    }
    const seed = getInitialDemoData();
    saveDemoData(seed, false);
    return seed;
  }

  function saveDemoData(data, broadcast = true) {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(data));
    if (broadcast && demoChannel) {
      demoChannel.postMessage({ type: 'DEMO_SYNC', ts: Date.now() });
    }
  }

  // ==========================================================================
  // 4. APPLICATION STATE
  // ==========================================================================
  const state = {
    page: document.body.dataset.page || 'portal',
    activeShop: null,
    selectedFiles: [], // [{ id, file, name, size, pages, previewUrl }]
    copies: 1,
    isColor: false,
    isDuplex: false,
    orientation: 'portrait',
    currentOrder: null,
    orderSubscription: null,
    // Shopkeeper state
    user: null,
    ownerShop: null,
    shopJobs: [],
    selectedJobId: null,
    selectedFileIndex: 0,
    shopSubscription: null,
    knownJobIds: new Set(),
    // Admin state
    adminShops: [],
    adminJobs: []
  };

  // ==========================================================================
  // 5. PDF PAGE COUNTING (pdf-lib)
  // ==========================================================================
  async function detectFilePageCount(file) {
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      try {
        if (window.PDFLib && window.PDFLib.PDFDocument) {
          const buffer = await file.arrayBuffer();
          const pdfDoc = await window.PDFLib.PDFDocument.load(buffer, { ignoreEncryption: true });
          const count = pdfDoc.getPageCount();
          return count > 0 ? count : 1;
        }
      } catch (err) {
        console.warn('PDF page count fallback to 1:', err);
      }
    }
    return 1;
  }

  // ==========================================================================
  // 6. PORTAL PAGE (index.html) INITIALIZATION
  // ==========================================================================
  async function initPortalPage() {
    if (IS_DEMO) {
      document.getElementById('demo-badge')?.classList.remove('hidden');
      document.getElementById('login-demo-hint')?.classList.remove('hidden');
    }

    bindCustomerEvents();
    bindShopkeeperEvents();

    // Check existing session if not in demo mode
    if (!IS_DEMO && supabaseClient) {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (session?.user) {
        const isOwner = await tryLoadOwnerShop(session.user);
        if (isOwner) {
          switchToShopkeeperView();
        }
      }
    }

    await loadCustomerShop();

    if (IS_DEMO && demoChannel) {
      demoChannel.onmessage = () => {
        refreshDemoViews();
      };
      window.addEventListener('storage', (e) => {
        if (e.key === DEMO_STORAGE_KEY) refreshDemoViews();
      });
    }
  }

  function refreshDemoViews() {
    if (!IS_DEMO) return;
    const data = loadDemoData();
    if (state.currentOrder) {
      const updated = data.print_jobs.find((j) => j.id === state.currentOrder.id);
      if (updated) {
        state.currentOrder = updated;
        updateLiveStatusBadge(updated.status);
      }
    }
    if (state.ownerShop) {
      const updatedShop = data.shops.find((s) => s.id === state.ownerShop.id);
      if (updatedShop) state.ownerShop = updatedShop;
      const prevIds = new Set(state.knownJobIds);
      const nextJobs = data.print_jobs
        .filter((j) => j.shop_id === state.ownerShop.id)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      for (const job of nextJobs) {
        if (!prevIds.has(job.id)) {
          state.knownJobIds.add(job.id);
          maybeAutoPrintJob(job);
        }
      }
      state.shopJobs = nextJobs;
      renderShopkeeperDashboard();
    }
  }

  // ==========================================================================
  // 7. CUSTOMER PORTAL LOGIC
  // ==========================================================================
  async function loadCustomerShop() {
    const params = new URLSearchParams(window.location.search);
    const requestedSlug = params.get('shop');
    let shop = null;

    if (IS_DEMO) {
      const data = loadDemoData();
      if (requestedSlug) {
        shop = data.shops.find((s) => s.slug === requestedSlug) || null;
      } else {
        shop = data.shops.find((s) => s.is_active) || data.shops[0] || null;
      }
    } else {
      let query = supabaseClient.from('shops').select('*');
      if (requestedSlug) {
        query = query.eq('slug', requestedSlug).limit(1);
      } else {
        query = query.eq('is_active', true).order('created_at', { ascending: true }).limit(1);
      }
      const { data, error } = await query;
      if (error) {
        showToast(`Failed to load shop: ${error.message}`, 'error');
      }
      shop = data && data[0] ? data[0] : null;
    }

    state.activeShop = shop;
    renderCustomerShopHeader();
    recalculateCustomerPrice();
  }

  function renderCustomerShopHeader() {
    const nameEl = document.getElementById('customer-shop-name');
    const ratesEl = document.getElementById('customer-shop-rates');
    const inactiveCard = document.getElementById('shop-inactive-card');
    const orderCard = document.getElementById('order-form-card');

    if (!state.activeShop) {
      nameEl.textContent = 'Shop Not Found';
      ratesEl.innerHTML = '';
      inactiveCard.classList.remove('hidden');
      orderCard.classList.add('hidden');
      return;
    }

    const s = state.activeShop;
    nameEl.textContent = s.shop_name;
    ratesEl.innerHTML = `
      <span class="rate-pill">B&amp;W: ${formatINR(s.bw_price)}/pg</span>
      <span class="rate-pill">Color: ${formatINR(s.color_price)}/pg</span>
      <span class="rate-pill">Duplex: −${formatINR(s.duplex_discount)}/pg</span>
      <span class="rate-pill">Auto-Queue ≤ ${Number(s.auto_approve_limit)} pgs</span>
    `;

    document.getElementById('opt-bw-rate').textContent = `${formatINR(s.bw_price)} / page`;
    document.getElementById('opt-color-rate').textContent = `${formatINR(s.color_price)} / page`;
    const bwDup = s.bw_duplex_price ?? 4.0;
    const colDup = s.color_duplex_price ?? 9.0;
    document.getElementById('opt-duplex-rate').textContent =
      `B&W ${formatINR(bwDup)}/sheet • Color ${formatINR(colDup)}/sheet`;

    if (!s.is_active) {
      inactiveCard.classList.remove('hidden');
      orderCard.classList.add('hidden');
    } else {
      inactiveCard.classList.add('hidden');
      orderCard.classList.remove('hidden');
    }
  }

  function bindCustomerEvents() {
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('file-input');

    dropzone?.addEventListener('click', () => fileInput.click());
    dropzone?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    });

    dropzone?.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    });
    dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone?.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      if (e.dataTransfer?.files?.length) {
        handleFilesSelected(e.dataTransfer.files);
      }
    });

    fileInput?.addEventListener('change', (e) => {
      if (e.target.files?.length) {
        handleFilesSelected(e.target.files);
        e.target.value = '';
      }
    });

    document.getElementById('btn-copies-dec')?.addEventListener('click', () => {
      if (state.copies > 1) {
        state.copies -= 1;
        document.getElementById('copies-value').textContent = String(state.copies);
        recalculateCustomerPrice();
      }
    });

    document.getElementById('btn-copies-inc')?.addEventListener('click', () => {
      if (state.copies < 99) {
        state.copies += 1;
        document.getElementById('copies-value').textContent = String(state.copies);
        recalculateCustomerPrice();
      }
    });

    document.getElementById('opt-bw')?.addEventListener('click', () => setColorMode(false));
    document.getElementById('opt-color')?.addEventListener('click', () => setColorMode(true));
    document.getElementById('opt-single')?.addEventListener('click', () => setDuplexMode(false));
    document.getElementById('opt-duplex')?.addEventListener('click', () => setDuplexMode(true));
    document.getElementById('opt-portrait')?.addEventListener('click', () => setOrientationMode('portrait'));
    document.getElementById('opt-landscape')?.addEventListener('click', () => setOrientationMode('landscape'));

    document.getElementById('print-order-form')?.addEventListener('submit', handleOrderSubmit);
    document.getElementById('btn-new-order')?.addEventListener('click', resetCustomerOrderForm);
    document.getElementById('btn-close-preview')?.addEventListener('click', closeCustomerFilePreview);
    document.getElementById('preview-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'preview-modal') closeCustomerFilePreview();
    });

    bindCropModalEvents();
  }

  function setOrientationMode(orientation) {
    state.orientation = orientation;
    document.getElementById('opt-portrait')?.classList.toggle('active', orientation === 'portrait');
    document.getElementById('opt-landscape')?.classList.toggle('active', orientation === 'landscape');
  }

  function setColorMode(isColor) {
    state.isColor = isColor;
    document.getElementById('opt-bw').classList.toggle('active', !isColor);
    document.getElementById('opt-color').classList.toggle('active', isColor);
    recalculateCustomerPrice();
  }

  function setDuplexMode(isDuplex) {
    const minDouble = Math.max(2, Number(state.activeShop?.min_double_pages ?? 2));
    const totalPages = state.selectedFiles.reduce((sum, f) => sum + (Number(f.pages) || 1), 0);
    if (isDuplex && totalPages < minDouble) {
      showToast(`Double-sided requires at least ${minDouble} pages.`, 'error');
      state.isDuplex = false;
      document.getElementById('opt-single').classList.add('active');
      document.getElementById('opt-duplex').classList.remove('active');
      return;
    }
    state.isDuplex = isDuplex;
    document.getElementById('opt-single').classList.toggle('active', !isDuplex);
    document.getElementById('opt-duplex').classList.toggle('active', isDuplex);
    recalculateCustomerPrice();
  }

  async function handleFilesSelected(fileList) {
    const allowedTypes = ['application/pdf', 'image/png', 'image/jpeg'];
    const allowedExts = ['.pdf', '.png', '.jpg', '.jpeg'];

    for (const file of Array.from(fileList)) {
      const lower = file.name.toLowerCase();
      const validType = allowedTypes.includes(file.type) || allowedExts.some((ext) => lower.endsWith(ext));
      if (!validType) {
        showToast(`Unsupported file: ${file.name}. Use PDF, PNG, or JPG.`, 'error');
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        showToast(`${file.name} exceeds 25 MB limit.`, 'error');
        continue;
      }

      const pages = await detectFilePageCount(file);
      state.selectedFiles.push({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        name: file.name,
        size: file.size,
        pages
      });
    }

    renderSelectedFiles();
    recalculateCustomerPrice();
  }

  function renderSelectedFiles() {
    const listEl = document.getElementById('file-list');
    if (!listEl) return;

    if (state.selectedFiles.length === 0) {
      listEl.innerHTML = '';
      return;
    }

    listEl.innerHTML = state.selectedFiles.map((item) => {
      const isImage = item.file && item.file.type.startsWith('image/');
      if (isImage && !item.thumbUrl) {
        item.thumbUrl = URL.createObjectURL(item.file);
      }
      return `
      <div class="file-item" data-file-id="${escapeHtml(item.id)}">
        ${isImage ? `<img src="${escapeHtml(item.thumbUrl)}" class="file-thumb" alt="" />` : ''}
        <div class="file-info">
          <div class="file-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</div>
          <div class="file-size">${formatBytes(item.size)}</div>
        </div>
        <div class="file-controls">
          <label style="font-size:0.75rem;color:var(--text-muted);">Pages:</label>
          <input
            type="number"
            min="1"
            max="2000"
            value="${item.pages}"
            class="pages-input"
            data-action="edit-pages"
            data-id="${escapeHtml(item.id)}"
            aria-label="Pages for ${escapeHtml(item.name)}"
          />
          ${isImage ? `
            <button
              type="button"
              class="btn btn-outline btn-sm"
              data-action="crop-file"
              data-id="${escapeHtml(item.id)}"
              title="Crop &amp; Rotate"
              aria-label="Crop ${escapeHtml(item.name)}"
            >✂️</button>
          ` : ''}
          <button
            type="button"
            class="btn btn-outline btn-sm"
            data-action="preview-file"
            data-id="${escapeHtml(item.id)}"
            aria-label="Preview ${escapeHtml(item.name)}"
          >👁 View</button>
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            data-action="remove-file"
            data-id="${escapeHtml(item.id)}"
            aria-label="Remove file"
          >✕</button>
        </div>
      </div>
    `;
    }).join('');

    listEl.querySelectorAll('[data-action="edit-pages"]').forEach((input) => {
      input.addEventListener('change', (e) => {
        const id = e.target.dataset.id;
        const val = Math.max(1, parseInt(e.target.value, 10) || 1);
        e.target.value = String(val);
        const target = state.selectedFiles.find((f) => f.id === id);
        if (target) {
          target.pages = val;
          recalculateCustomerPrice();
        }
      });
    });

    listEl.querySelectorAll('[data-action="crop-file"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.dataset.id;
        const target = state.selectedFiles.find((f) => f.id === id);
        if (target) openCropModal(target);
      });
    });

    listEl.querySelectorAll('[data-action="preview-file"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.dataset.id;
        const target = state.selectedFiles.find((f) => f.id === id);
        if (target) openCustomerFilePreview(target);
      });
    });

    listEl.querySelectorAll('[data-action="remove-file"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = e.currentTarget.dataset.id;
        const removing = state.selectedFiles.find((f) => f.id === id);
        if (removing?.thumbUrl) URL.revokeObjectURL(removing.thumbUrl);
        state.selectedFiles = state.selectedFiles.filter((f) => f.id !== id);
        renderSelectedFiles();
        recalculateCustomerPrice();
      });
    });
  }

  let activePreviewObjectUrl = null;

  async function openCustomerFilePreview(item) {
    const modal = document.getElementById('preview-modal');
    const titleEl = document.getElementById('preview-modal-title');
    const pdfContainer = document.getElementById('customer-preview-pdf-pages');
    const img = document.getElementById('customer-preview-img');
    if (!modal || !item?.file) return;

    if (activePreviewObjectUrl) {
      URL.revokeObjectURL(activePreviewObjectUrl);
      activePreviewObjectUrl = null;
    }

    titleEl.textContent = item.name;
    const isPdf = item.file.type === 'application/pdf' || item.name.toLowerCase().endsWith('.pdf');

    if (isPdf) {
      img.classList.add('hidden');
      img.src = '';
      pdfContainer.classList.remove('hidden');
      pdfContainer.innerHTML = '<div style="padding:1.5rem;color:var(--text-muted);font-size:0.88rem;">Rendering PDF preview...</div>';
      modal.classList.remove('hidden');

      try {
        if (window.pdfjsLib) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc =
            'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
          const buffer = await item.file.arrayBuffer();
          const pdf = await window.pdfjsLib.getDocument({ data: buffer }).promise;
          pdfContainer.innerHTML = '';
          const maxPages = Math.min(pdf.numPages, 15);
          for (let pageNum = 1; pageNum <= maxPages; pageNum += 1) {
            const page = await pdf.getPage(pageNum);
            const viewport = page.getViewport({ scale: 1.3 });
            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            canvas.style.maxWidth = '100%';
            canvas.style.height = 'auto';
            canvas.style.borderRadius = '8px';
            canvas.style.boxShadow = '0 2px 8px rgba(15,23,42,0.1)';
            await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
            pdfContainer.appendChild(canvas);
          }
          if (pdf.numPages > maxPages) {
            const note = document.createElement('div');
            note.style.cssText = 'font-size:0.8rem;color:var(--text-muted);padding:0.5rem;';
            note.textContent = `Showing first ${maxPages} of ${pdf.numPages} pages.`;
            pdfContainer.appendChild(note);
          }
        } else {
          pdfContainer.innerHTML = '<div style="padding:1.5rem;color:var(--text-muted);">PDF preview unavailable.</div>';
        }
      } catch (err) {
        console.error(err);
        pdfContainer.innerHTML = '<div style="padding:1.5rem;color:var(--danger);">Could not render PDF preview.</div>';
      }
    } else {
      pdfContainer.classList.add('hidden');
      pdfContainer.innerHTML = '';
      const objUrl = URL.createObjectURL(item.file);
      activePreviewObjectUrl = objUrl;
      img.classList.remove('hidden');
      img.src = objUrl;
      modal.classList.remove('hidden');
    }
  }

  function closeCustomerFilePreview() {
    const modal = document.getElementById('preview-modal');
    const pdfContainer = document.getElementById('customer-preview-pdf-pages');
    const img = document.getElementById('customer-preview-img');
    if (modal) modal.classList.add('hidden');
    if (pdfContainer) pdfContainer.innerHTML = '';
    if (img) img.src = '';
    if (activePreviewObjectUrl) {
      URL.revokeObjectURL(activePreviewObjectUrl);
      activePreviewObjectUrl = null;
    }
  }

  // ==========================================================================
  // 7B. IMAGE CROP & ROTATE EDITOR
  // ==========================================================================
  const cropState = {
    itemId: null,
    img: null,
    rotation: 0, // 0, 90, 180, 270
    aspectRatio: null, // null = free, or number (width / height)
    // Display rect of the rotated image inside #crop-stage
    imgRect: { x: 0, y: 0, w: 0, h: 0 },
    // Crop box in #crop-stage coordinates
    box: { x: 0, y: 0, w: 0, h: 0 },
    dragMode: null, // 'move' | 'nw' | 'ne' | 'sw' | 'se'
    dragStart: { x: 0, y: 0, box: null }
  };

  function bindCropModalEvents() {
    document.getElementById('btn-close-crop')?.addEventListener('click', closeCropModal);
    document.getElementById('btn-crop-cancel')?.addEventListener('click', closeCropModal);
    document.getElementById('btn-rotate-left')?.addEventListener('click', () => rotateCropImage(-90));
    document.getElementById('btn-rotate-right')?.addEventListener('click', () => rotateCropImage(90));
    document.getElementById('btn-crop-reset')?.addEventListener('click', resetCropEditor);
    document.getElementById('btn-crop-save')?.addEventListener('click', saveCroppedImage);

    document.getElementById('crop-shape-pills')?.querySelectorAll('button[data-ratio]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const raw = e.currentTarget.dataset.ratio;
        cropState.aspectRatio = raw === 'free' ? null : Number(raw);
        document.getElementById('crop-shape-pills').querySelectorAll('button').forEach((b) => {
          b.className = `btn btn-sm ${b === e.currentTarget ? 'btn-primary' : 'btn-outline'}`;
        });
        applyAspectRatioToCropBox();
        updateCropBoxDOM();
      });
    });

    const cropBoxEl = document.getElementById('crop-box');
    cropBoxEl?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const handle = e.target.dataset?.handle;
      cropState.dragMode = handle || 'move';
      cropState.dragStart = {
        x: e.clientX,
        y: e.clientY,
        box: { ...cropState.box }
      };
      cropBoxEl.setPointerCapture(e.pointerId);
    });

    window.addEventListener('pointermove', handleCropPointerMove);
    window.addEventListener('pointerup', () => {
      cropState.dragMode = null;
    });
  }

  function openCropModal(item) {
    if (!item?.file) return;
    cropState.itemId = item.id;
    cropState.rotation = 0;
    cropState.aspectRatio = null;
    document.getElementById('crop-file-name').textContent = item.name;
    document.getElementById('crop-shape-pills')?.querySelectorAll('button').forEach((b, i) => {
      b.className = `btn btn-sm ${i === 0 ? 'btn-primary' : 'btn-outline'}`;
    });

    const img = new Image();
    const url = URL.createObjectURL(item.file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      cropState.img = img;
      document.getElementById('crop-modal').classList.remove('hidden');
      renderCropStage(true);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      showToast('Could not load image for cropping.', 'error');
    };
    img.src = url;
  }

  function closeCropModal() {
    document.getElementById('crop-modal')?.classList.add('hidden');
    cropState.itemId = null;
    cropState.img = null;
    cropState.dragMode = null;
  }

  function rotateCropImage(delta) {
    cropState.rotation = (cropState.rotation + delta + 360) % 360;
    renderCropStage(true);
  }

  function resetCropEditor() {
    cropState.rotation = 0;
    cropState.aspectRatio = null;
    document.getElementById('crop-shape-pills')?.querySelectorAll('button').forEach((b, i) => {
      b.className = `btn btn-sm ${i === 0 ? 'btn-primary' : 'btn-outline'}`;
    });
    renderCropStage(true);
  }

  function renderCropStage(resetBox = false) {
    const stage = document.getElementById('crop-stage');
    const canvas = document.getElementById('crop-canvas');
    if (!stage || !canvas || !cropState.img) return;

    const stageW = stage.clientWidth || 460;
    const stageH = stage.clientHeight || 360;
    const isSwapped = cropState.rotation === 90 || cropState.rotation === 270;
    const natW = isSwapped ? cropState.img.naturalHeight : cropState.img.naturalWidth;
    const natH = isSwapped ? cropState.img.naturalWidth : cropState.img.naturalHeight;

    const scale = Math.min((stageW - 16) / natW, (stageH - 16) / natH);
    const drawW = Math.max(40, Math.round(natW * scale));
    const drawH = Math.max(40, Math.round(natH * scale));

    canvas.width = drawW;
    canvas.height = drawH;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, drawW, drawH);
    ctx.save();
    ctx.translate(drawW / 2, drawH / 2);
    ctx.rotate((cropState.rotation * Math.PI) / 180);
    const imgDrawW = isSwapped ? drawH : drawW;
    const imgDrawH = isSwapped ? drawW : drawH;
    ctx.drawImage(cropState.img, -imgDrawW / 2, -imgDrawH / 2, imgDrawW, imgDrawH);
    ctx.restore();

    const offsetX = Math.round((stageW - drawW) / 2);
    const offsetY = Math.round((stageH - drawH) / 2);
    cropState.imgRect = { x: offsetX, y: offsetY, w: drawW, h: drawH };

    if (resetBox) {
      cropState.box = { x: offsetX, y: offsetY, w: drawW, h: drawH };
      applyAspectRatioToCropBox();
    }
    updateCropBoxDOM();
  }

  function applyAspectRatioToCropBox() {
    const r = cropState.imgRect;
    const ratio = cropState.aspectRatio;
    if (!ratio) return;
    let w = r.w;
    let h = w / ratio;
    if (h > r.h) {
      h = r.h;
      w = h * ratio;
    }
    cropState.box = {
      x: r.x + (r.w - w) / 2,
      y: r.y + (r.h - h) / 2,
      w,
      h
    };
  }

  function updateCropBoxDOM() {
    const el = document.getElementById('crop-box');
    if (!el) return;
    el.style.left = `${cropState.box.x}px`;
    el.style.top = `${cropState.box.y}px`;
    el.style.width = `${cropState.box.w}px`;
    el.style.height = `${cropState.box.h}px`;
  }

  function handleCropPointerMove(e) {
    if (!cropState.dragMode) return;
    const dx = e.clientX - cropState.dragStart.x;
    const dy = e.clientY - cropState.dragStart.y;
    const start = cropState.dragStart.box;
    const r = cropState.imgRect;
    const minSize = 40;

    let { x, y, w, h } = start;

    if (cropState.dragMode === 'move') {
      x = Math.min(Math.max(r.x, start.x + dx), r.x + r.w - start.w);
      y = Math.min(Math.max(r.y, start.y + dy), r.y + r.h - start.h);
    } else {
      if (cropState.dragMode.includes('e')) {
        w = Math.min(Math.max(minSize, start.w + dx), r.x + r.w - start.x);
      }
      if (cropState.dragMode.includes('s')) {
        h = Math.min(Math.max(minSize, start.h + dy), r.y + r.h - start.y);
      }
      if (cropState.dragMode.includes('w')) {
        const newX = Math.min(Math.max(r.x, start.x + dx), start.x + start.w - minSize);
        w = start.w + (start.x - newX);
        x = newX;
      }
      if (cropState.dragMode.includes('n')) {
        const newY = Math.min(Math.max(r.y, start.y + dy), start.y + start.h - minSize);
        h = start.h + (start.y - newY);
        y = newY;
      }

      if (cropState.aspectRatio) {
        h = w / cropState.aspectRatio;
        if (y + h > r.y + r.h) {
          h = r.y + r.h - y;
          w = h * cropState.aspectRatio;
        }
      }
    }

    cropState.box = { x, y, w, h };
    updateCropBoxDOM();
  }

  function saveCroppedImage() {
    const item = state.selectedFiles.find((f) => f.id === cropState.itemId);
    if (!item || !cropState.img) return;

    const r = cropState.imgRect;
    const b = cropState.box;
    const isSwapped = cropState.rotation === 90 || cropState.rotation === 270;
    const natW = isSwapped ? cropState.img.naturalHeight : cropState.img.naturalWidth;
    const natH = isSwapped ? cropState.img.naturalWidth : cropState.img.naturalHeight;

    // Render full-resolution rotated image first
    const rotCanvas = document.createElement('canvas');
    rotCanvas.width = natW;
    rotCanvas.height = natH;
    const rCtx = rotCanvas.getContext('2d');
    rCtx.translate(natW / 2, natH / 2);
    rCtx.rotate((cropState.rotation * Math.PI) / 180);
    rCtx.drawImage(
      cropState.img,
      -cropState.img.naturalWidth / 2,
      -cropState.img.naturalHeight / 2
    );

    // Map crop box from stage coordinates to full-res coordinates
    const scaleX = natW / r.w;
    const scaleY = natH / r.h;
    const sx = Math.max(0, Math.round((b.x - r.x) * scaleX));
    const sy = Math.max(0, Math.round((b.y - r.y) * scaleY));
    const sw = Math.max(10, Math.round(b.w * scaleX));
    const sh = Math.max(10, Math.round(b.h * scaleY));

    const outCanvas = document.createElement('canvas');
    outCanvas.width = sw;
    outCanvas.height = sh;
    outCanvas.getContext('2d').drawImage(rotCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

    const mime = item.file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    outCanvas.toBlob((blob) => {
      if (!blob) {
        showToast('Failed to save cropped image.', 'error');
        return;
      }
      if (item.thumbUrl) URL.revokeObjectURL(item.thumbUrl);
      const updatedFile = new File([blob], item.name, { type: mime });
      item.file = updatedFile;
      item.size = updatedFile.size;
      item.thumbUrl = URL.createObjectURL(updatedFile);
      closeCropModal();
      renderSelectedFiles();
      showToast('Photo cropped & updated!', 'success');
    }, mime, 0.92);
  }

  function calculatePricing() {
    const shop = state.activeShop;
    const totalPages = state.selectedFiles.reduce((sum, f) => sum + (Number(f.pages) || 1), 0);
    const minDouble = Math.max(2, Number(shop?.min_double_pages ?? 2));
    if (!shop || totalPages === 0) {
      return { totalPages: 0, singleRate: 0, doubleRate: 0, totalAmount: 0, duplexSheets: 0, oddPages: 0, minDouble };
    }

    const singleRate = state.isColor ? Number(shop.color_price) : Number(shop.bw_price);
    const doubleRate = state.isColor
      ? Number(shop.color_duplex_price ?? 15.0)
      : Number(shop.bw_duplex_price ?? 7.0);

    if (state.isDuplex && totalPages >= minDouble) {
      let duplexSheets = 0;
      let oddPages = 0;
      for (const f of state.selectedFiles) {
        const n = Number(f.pages) || 1;
        duplexSheets += Math.floor(n / 2);
        oddPages += n % 2;
      }
      const perCopyAmount = (duplexSheets * doubleRate) + (oddPages * singleRate);
      const totalAmount = Number((perCopyAmount * state.copies).toFixed(2));
      return { totalPages, singleRate, doubleRate, totalAmount, duplexSheets, oddPages, minDouble };
    }

    const totalAmount = Number((totalPages * state.copies * singleRate).toFixed(2));
    return { totalPages, singleRate, doubleRate, totalAmount, duplexSheets: 0, oddPages: 0, minDouble };
  }

  function recalculateCustomerPrice() {
    const totalPagesRaw = state.selectedFiles.reduce((sum, f) => sum + (Number(f.pages) || 1), 0);
    const minDouble = Math.max(2, Number(state.activeShop?.min_double_pages ?? 2));
    const duplexBtn = document.getElementById('opt-duplex');
    const minNoteEl = document.getElementById('duplex-min-note');

    if (totalPagesRaw < minDouble) {
      if (state.isDuplex) {
        state.isDuplex = false;
        document.getElementById('opt-single')?.classList.add('active');
        duplexBtn?.classList.remove('active');
      }
      if (duplexBtn) duplexBtn.disabled = true;
      if (minNoteEl) {
        minNoteEl.textContent = `Double-sided requires at least ${minDouble} pages.`;
        minNoteEl.classList.toggle('hidden', totalPagesRaw === 0);
      }
    } else {
      if (duplexBtn) duplexBtn.disabled = false;
      if (minNoteEl) minNoteEl.classList.add('hidden');
    }

    const { totalPages, singleRate, doubleRate, totalAmount, duplexSheets, oddPages } = calculatePricing();
    document.getElementById('total-pages-display').textContent =
      `${totalPages} ${totalPages === 1 ? 'page' : 'pages'}`;
    document.getElementById('price-total').textContent = formatINR(totalAmount);

    const breakdownEl = document.getElementById('price-breakdown');
    if (totalPages === 0) {
      breakdownEl.textContent = 'Add files to calculate';
    } else if (state.isDuplex && duplexSheets > 0) {
      const sheetLabel = `${duplexSheets} double ${duplexSheets === 1 ? 'sheet' : 'sheets'} × ${formatINR(doubleRate)}`;
      const oddLabel = oddPages > 0 ? ` + ${oddPages} single ${oddPages === 1 ? 'page' : 'pages'} × ${formatINR(singleRate)}` : '';
      const copiesLabel = state.copies > 1 ? ` × ${state.copies} copies` : '';
      breakdownEl.textContent = `${sheetLabel}${oddLabel}${copiesLabel} = ${formatINR(totalAmount)}`;
    } else {
      breakdownEl.textContent =
        `${totalPages} pg × ${state.copies} ${state.copies === 1 ? 'copy' : 'copies'} × ${formatINR(singleRate)}/pg`;
    }

    const submitBtn = document.getElementById('btn-submit-order');
    submitBtn.disabled = !state.activeShop || !state.activeShop.is_active || totalPages === 0;
  }

  function fileToPreviewDataUrl(file) {
    return new Promise((resolve) => {
      if (file.size <= 1.5 * 1024 * 1024) {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => resolve(URL.createObjectURL(file));
        reader.readAsDataURL(file);
      } else {
        resolve(URL.createObjectURL(file));
      }
    });
  }

  async function handleOrderSubmit(e) {
    e.preventDefault();
    const shop = state.activeShop;
    if (!shop || !shop.is_active) {
      showToast('This shop is currently unavailable.', 'error');
      return;
    }

    const customerNameInput = document.getElementById('customer-name');
    const customerName = customerNameInput.value.trim();
    if (!customerName) {
      showToast('Please enter your name.', 'error');
      customerNameInput.focus();
      return;
    }
    if (state.selectedFiles.length === 0) {
      showToast('Please upload at least one file.', 'error');
      return;
    }

    const submitBtn = document.getElementById('btn-submit-order');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Uploading & Generating QR...';

    try {
      const pickupPin = generatePickupPin();
      const { totalPages, totalAmount } = calculatePricing();
      const totalPrintPages = totalPages * state.copies;
      const initialStatus = totalPrintPages <= Number(shop.auto_approve_limit)
        ? 'Queued'
        : 'Pending Approval';

      const uploadedFiles = [];

      if (IS_DEMO) {
        for (const item of state.selectedFiles) {
          const url = await fileToPreviewDataUrl(item.file);
          uploadedFiles.push({
            name: item.name,
            path: `${shop.id}/${pickupPin}_${sanitizeFilename(item.name)}`,
            url,
            pages: item.pages
          });
        }

        const newJob = {
          id: `demo-job-${Date.now()}`,
          shop_id: shop.id,
          pickup_pin: pickupPin,
          customer_name: customerName,
          files: uploadedFiles,
          total_pages: totalPages,
          copies: state.copies,
          is_color: state.isColor,
          is_duplex: state.isDuplex,
          total_amount: totalAmount,
          status: initialStatus,
          created_at: new Date().toISOString()
        };

        const data = loadDemoData();
        data.print_jobs.unshift(newJob);
        saveDemoData(data);
        showOrderConfirmation(newJob, shop);
      } else {
        for (const item of state.selectedFiles) {
          const storagePath = `${shop.id}/${pickupPin}_${Date.now()}_${sanitizeFilename(item.name)}`;
          const { error: uploadError } = await supabaseClient.storage
            .from('print-docs')
            .upload(storagePath, item.file, { cacheControl: '3600', upsert: false });

          if (uploadError) throw uploadError;

          const { data: urlData } = supabaseClient.storage
            .from('print-docs')
            .getPublicUrl(storagePath);

          uploadedFiles.push({
            name: item.name,
            path: storagePath,
            url: urlData.publicUrl,
            pages: item.pages
          });
        }

        const { data: insertedJob, error: insertError } = await supabaseClient
          .from('print_jobs')
          .insert({
            shop_id: shop.id,
            pickup_pin: pickupPin,
            customer_name: customerName,
            files: uploadedFiles,
            total_pages: totalPages,
            copies: state.copies,
            is_color: state.isColor,
            is_duplex: state.isDuplex,
            total_amount: totalAmount,
            status: initialStatus
          })
          .select()
          .single();

        if (insertError) throw insertError;

        showOrderConfirmation(insertedJob, shop);
        subscribeToCustomerOrder(insertedJob.id);
      }

      showToast('Print order submitted!', 'success');
    } catch (err) {
      console.error(err);
      showToast(`Order failed: ${err.message || 'Unknown error'}`, 'error');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Submit & Generate UPI Pay QR';
    }
  }

  function showOrderConfirmation(job, shop) {
    state.currentOrder = job;
    document.getElementById('order-form-card').classList.add('hidden');
    document.getElementById('order-success-card').classList.remove('hidden');

    document.getElementById('order-pickup-pin').textContent = job.pickup_pin;
    document.getElementById('order-summary-text').textContent =
      `${job.customer_name} • ${job.total_pages} pg × ${job.copies} ${job.copies === 1 ? 'copy' : 'copies'} • ${job.is_color ? 'Color' : 'B&W'} • ${job.is_duplex ? 'Duplex' : 'Single-Sided'}`;

    updateLiveStatusBadge(job.status);

    const amountStr = Number(job.total_amount).toFixed(2);
    const upiUrl = `upi://pay?pa=${encodeURIComponent(shop.upi_id)}&pn=${encodeURIComponent(shop.shop_name)}&am=${amountStr}&cu=INR&tn=${encodeURIComponent(`PIN-${job.pickup_pin}`)}`;

    renderQRCode(document.getElementById('upi-qr-container'), upiUrl, 180);
    document.getElementById('upi-pay-info').textContent =
      `Pay ${formatINR(amountStr)} to ${shop.upi_id} (Ref: PIN-${job.pickup_pin})`;

    const deeplinkBtn = document.getElementById('upi-deeplink-btn');
    deeplinkBtn.href = upiUrl;
    deeplinkBtn.textContent = `Pay ${formatINR(amountStr)} via GPay / PhonePe / Paytm`;
  }

  function updateLiveStatusBadge(status) {
    const badge = document.getElementById('live-status-badge');
    if (!badge) return;
    badge.className = `badge ${getStatusBadgeClass(status)}`;
    badge.textContent = status;
  }

  function subscribeToCustomerOrder(jobId) {
    if (state.orderSubscription && supabaseClient) {
      supabaseClient.removeChannel(state.orderSubscription);
    }
    if (!supabaseClient) return;

    state.orderSubscription = supabaseClient
      .channel(`customer-job-${jobId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'print_jobs', filter: `id=eq.${jobId}` },
        (payload) => {
          if (payload.new) {
            state.currentOrder = payload.new;
            updateLiveStatusBadge(payload.new.status);
          }
        }
      )
      .subscribe();
  }

  function resetCustomerOrderForm() {
    if (state.orderSubscription && supabaseClient) {
      supabaseClient.removeChannel(state.orderSubscription);
      state.orderSubscription = null;
    }
    state.currentOrder = null;
    state.selectedFiles = [];
    state.copies = 1;
    document.getElementById('copies-value').textContent = '1';
    document.getElementById('customer-name').value = '';
    setColorMode(false);
    setDuplexMode(false);
    renderSelectedFiles();
    recalculateCustomerPrice();

    document.getElementById('order-success-card').classList.add('hidden');
    document.getElementById('order-form-card').classList.remove('hidden');
  }

  // ==========================================================================
  // 8. SHOPKEEPER LOGIN & DASHBOARD LOGIC
  // ==========================================================================
  function bindShopkeeperEvents() {
    document.getElementById('btn-partner-login')?.addEventListener('click', () => {
      document.getElementById('login-modal').classList.remove('hidden');
    });

    document.getElementById('btn-close-login')?.addEventListener('click', () => {
      document.getElementById('login-modal').classList.add('hidden');
    });

    document.getElementById('partner-login-form')?.addEventListener('submit', handlePartnerLogin);

    document.getElementById('btn-switch-customer')?.addEventListener('click', () => {
      document.getElementById('shopkeeper-view').classList.add('hidden');
      document.getElementById('customer-view').classList.remove('hidden');
      document.getElementById('btn-switch-customer').classList.add('hidden');
      if (state.ownerShop) {
        document.getElementById('btn-partner-login').textContent = 'Dashboard';
        document.getElementById('btn-partner-login').classList.remove('hidden');
      }
      loadCustomerShop();
    });

    document.getElementById('btn-logout')?.addEventListener('click', handleShopkeeperLogout);

    document.getElementById('tab-queue-btn')?.addEventListener('click', () => switchDashboardTab('queue'));
    document.getElementById('tab-settings-btn')?.addEventListener('click', () => switchDashboardTab('settings'));

    document.getElementById('revenue-filter')?.addEventListener('change', renderShopkeeperKpis);

    document.getElementById('btn-print-iframe')?.addEventListener('click', printViewerIframe);

    document.getElementById('shop-settings-form')?.addEventListener('submit', handleSaveShopSettings);

    document.getElementById('btn-print-standee')?.addEventListener('click', () => {
      document.body.classList.add('printing-standee');
      window.print();
      setTimeout(() => document.body.classList.remove('printing-standee'), 500);
    });

    document.getElementById('btn-copy-shop-url')?.addEventListener('click', async () => {
      if (!state.ownerShop) return;
      const url = getShopCustomerUrl(state.ownerShop.slug);
      try {
        await navigator.clipboard.writeText(url);
        showToast('Customer QR link copied!', 'success');
      } catch (_) {
        showToast(url);
      }
    });
  }

  async function handlePartnerLogin(e) {
    e.preventDefault();

    // If already authenticated in this session, just open dashboard
    if (state.ownerShop) {
      document.getElementById('login-modal').classList.add('hidden');
      switchToShopkeeperView();
      return;
    }

    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    const remember = document.getElementById('login-remember')?.checked ?? true;

    if (remember) {
      localStorage.setItem('quickscan_saved_partner_email', email);
    } else {
      localStorage.removeItem('quickscan_saved_partner_email');
    }

    if (IS_DEMO) {
      const data = loadDemoData();
      state.user = { id: 'demo-owner-1', email: email || 'partner@demo.local' };
      state.ownerShop = data.shops[0];
      document.getElementById('login-modal').classList.add('hidden');
      switchToShopkeeperView();
      showToast('Signed in to Demo Shopkeeper Dashboard', 'success');
      return;
    }

    const btn = document.getElementById('btn-login-submit');
    btn.disabled = true;
    btn.textContent = 'Signing in...';

    try {
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw error;

      const isOwner = await tryLoadOwnerShop(data.user);
      if (!isOwner) {
        await supabaseClient.auth.signOut();
        throw new Error('No print shop is assigned to this account (shops.owner_id mismatch).');
      }

      document.getElementById('login-modal').classList.add('hidden');
      switchToShopkeeperView();
      showToast(`Welcome back, ${state.ownerShop.shop_name}!`, 'success');
    } catch (err) {
      showToast(err.message || 'Login failed', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Sign In to Dashboard';
    }
  }

  async function tryLoadOwnerShop(user) {
    state.user = user;
    const { data, error } = await supabaseClient
      .from('shops')
      .select('*')
      .eq('owner_id', user.id)
      .limit(1);

    if (error || !data || !data[0]) return false;
    state.ownerShop = data[0];
    return true;
  }

  async function handleShopkeeperLogout() {
    if (!IS_DEMO && supabaseClient) {
      await supabaseClient.auth.signOut();
    }
    if (state.shopSubscription && supabaseClient) {
      supabaseClient.removeChannel(state.shopSubscription);
      state.shopSubscription = null;
    }
    state.user = null;
    state.ownerShop = null;
    state.shopJobs = [];
    state.knownJobIds.clear();

    document.getElementById('shopkeeper-view').classList.add('hidden');
    document.getElementById('customer-view').classList.remove('hidden');
    document.getElementById('btn-logout').classList.add('hidden');
    document.getElementById('btn-switch-customer').classList.add('hidden');
    const loginBtn = document.getElementById('btn-partner-login');
    loginBtn.textContent = 'Partner Login';
    loginBtn.classList.remove('hidden');
    showToast('Logged out');
  }

  async function switchToShopkeeperView() {
    document.getElementById('customer-view').classList.add('hidden');
    document.getElementById('shopkeeper-view').classList.remove('hidden');
    document.getElementById('btn-partner-login').classList.add('hidden');
    document.getElementById('btn-switch-customer').classList.remove('hidden');
    document.getElementById('btn-logout').classList.remove('hidden');

    populateShopSettingsForm();
    await loadShopJobs();
    subscribeToShopJobs();
  }

  function switchDashboardTab(tab) {
    const isQueue = tab === 'queue';
    document.getElementById('dash-queue-section').classList.toggle('hidden', !isQueue);
    document.getElementById('dash-settings-section').classList.toggle('hidden', isQueue);
    document.getElementById('tab-queue-btn').className = `btn btn-sm ${isQueue ? 'btn-primary' : 'btn-outline'}`;
    document.getElementById('tab-settings-btn').className = `btn btn-sm ${!isQueue ? 'btn-primary' : 'btn-outline'}`;
    if (!isQueue) populateShopSettingsForm();
  }

  async function loadShopJobs() {
    if (!state.ownerShop) return;

    if (IS_DEMO) {
      const data = loadDemoData();
      state.shopJobs = data.print_jobs
        .filter((j) => j.shop_id === state.ownerShop.id)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    } else {
      const { data, error } = await supabaseClient
        .from('print_jobs')
        .select('*')
        .eq('shop_id', state.ownerShop.id)
        .order('created_at', { ascending: false });

      if (error) {
        showToast(`Failed to load queue: ${error.message}`, 'error');
        return;
      }
      state.shopJobs = data || [];
    }

    state.knownJobIds = new Set(state.shopJobs.map((j) => j.id));
    renderShopkeeperDashboard();
  }

  function subscribeToShopJobs() {
    if (!supabaseClient || !state.ownerShop) return;
    if (state.shopSubscription) {
      supabaseClient.removeChannel(state.shopSubscription);
    }

    state.shopSubscription = supabaseClient
      .channel(`shop-queue-${state.ownerShop.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'print_jobs', filter: `shop_id=eq.${state.ownerShop.id}` },
        (payload) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            state.shopJobs.unshift(payload.new);
            state.knownJobIds.add(payload.new.id);
            showToast(`New print order: PIN ${payload.new.pickup_pin}`, 'success');
            maybeAutoPrintJob(payload.new);
          } else if (payload.eventType === 'UPDATE' && payload.new) {
            const idx = state.shopJobs.findIndex((j) => j.id === payload.new.id);
            if (idx !== -1) state.shopJobs[idx] = payload.new;
          } else if (payload.eventType === 'DELETE' && payload.old) {
            state.shopJobs = state.shopJobs.filter((j) => j.id !== payload.old.id);
          }
          renderShopkeeperDashboard();
        }
      )
      .subscribe();
  }

  function maybeAutoPrintJob(job) {
    if (!state.ownerShop) return;
    const autoPrintEnabled = document.getElementById('toggle-auto-print')?.checked;
    const totalPrintPages = (Number(job.total_pages) || 0) * (Number(job.copies) || 1);
    if (
      autoPrintEnabled &&
      job.status === 'Queued' &&
      totalPrintPages <= Number(state.ownerShop.auto_approve_limit)
    ) {
      openJobInViewer(job.id, true);
    }
  }

  function renderShopkeeperDashboard() {
    if (!state.ownerShop) return;
    document.getElementById('dash-shop-title').textContent = state.ownerShop.shop_name;
    document.getElementById('dash-shop-subtitle').textContent =
      `Slug: ${state.ownerShop.slug} • UPI: ${state.ownerShop.upi_id}`;
    document.getElementById('auto-limit-label').textContent = String(state.ownerShop.auto_approve_limit);

    const suspendedBanner = document.getElementById('dash-suspended-banner');
    if (suspendedBanner) {
      const isSuspended = !state.ownerShop.is_active || state.ownerShop.payment_status === 'Overdue';
      suspendedBanner.classList.toggle('hidden', !isSuspended);
    }

    renderShopkeeperKpis();
    renderShopkeeperQueue();
  }

  function renderShopkeeperKpis() {
    const filter = document.getElementById('revenue-filter')?.value || 'today';
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;

    const filtered = state.shopJobs.filter((job) => {
      if (job.status === 'Rejected' || job.status === 'Pending Approval') return false;
      const ts = new Date(job.created_at).getTime();
      if (filter === 'today') return ts >= startOfToday;
      if (filter === 'week') return ts >= sevenDaysAgo;
      return true;
    });

    let gross = 0;
    let bwPages = 0;
    let colorPages = 0;

    for (const job of filtered) {
      gross += Number(job.total_amount) || 0;
      const pages = (Number(job.total_pages) || 0) * (Number(job.copies) || 1);
      if (job.is_color) colorPages += pages;
      else bwPages += pages;
    }

    const commission = gross * 0.10;
    const net = gross * 0.90;

    document.getElementById('kpi-gross').textContent = formatINR(gross);
    document.getElementById('kpi-commission').textContent = formatINR(commission);
    document.getElementById('kpi-net').textContent = formatINR(net);
    document.getElementById('kpi-orders-count').textContent = `${filtered.length} accepted jobs`;
    document.getElementById('kpi-pages').textContent = String(bwPages + colorPages);
    document.getElementById('kpi-pages-split').textContent = `B&W: ${bwPages} • Color: ${colorPages}`;
  }

  function renderShopkeeperQueue() {
    const listEl = document.getElementById('queue-list');
    const activeCount = state.shopJobs.filter((j) =>
      j.status === 'Pending Approval' || j.status === 'Queued' || j.status === 'Ready'
    ).length;
    document.getElementById('queue-count-badge').textContent = `${activeCount} active`;

    if (state.shopJobs.length === 0) {
      listEl.innerHTML = `<div style="text-align:center;padding:2rem;color:var(--text-muted);">No print jobs yet. Share your QR code to receive orders!</div>`;
      return;
    }

    listEl.innerHTML = state.shopJobs.map((job) => {
      const files = Array.isArray(job.files) ? job.files : [];
      const isSelected = job.id === state.selectedJobId;
      const isFinal = job.status === 'Completed' || job.status === 'Rejected';

      return `
        <div class="job-card ${isSelected ? 'selected' : ''}" data-job-id="${escapeHtml(job.id)}">
          <div class="job-top">
            <div>
              <span class="job-pin">PIN ${escapeHtml(job.pickup_pin)}</span>
              <strong style="margin-left:0.4rem;">${escapeHtml(job.customer_name)}</strong>
            </div>
            <span class="badge ${getStatusBadgeClass(job.status)}">${escapeHtml(job.status)}</span>
          </div>
          <div class="job-meta">
            ${files.length} ${files.length === 1 ? 'file' : 'files'} •
            ${Number(job.total_pages)} pg × ${Number(job.copies)} •
            ${job.is_color ? 'Color' : 'B&amp;W'} •
            ${job.is_duplex ? 'Duplex' : 'Single'} •
            <strong>${formatINR(job.total_amount)}</strong>
          </div>
          <div class="job-actions">
            ${!isFinal && files.length > 0 ? `
              <button type="button" class="btn btn-outline btn-sm" data-action="view" data-id="${escapeHtml(job.id)}">👁 View</button>
            ` : ''}
            ${job.status === 'Pending Approval' ? `
              <button type="button" class="btn btn-primary btn-sm" data-action="approve-print" data-id="${escapeHtml(job.id)}">✓ Approve &amp; Print</button>
              <button type="button" class="btn btn-danger btn-sm" data-action="reject" data-id="${escapeHtml(job.id)}">✕ Reject</button>
            ` : ''}
            ${job.status === 'Queued' ? `
              <button type="button" class="btn btn-primary btn-sm" data-action="print" data-id="${escapeHtml(job.id)}">🖨 Print</button>
              <button type="button" class="btn btn-outline btn-sm" data-action="ready" data-id="${escapeHtml(job.id)}">Mark Ready</button>
            ` : ''}
            ${job.status === 'Queued' || job.status === 'Ready' ? `
              <button type="button" class="btn btn-success btn-sm" data-action="complete" data-id="${escapeHtml(job.id)}">✓ Complete &amp; Wipe</button>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('button[data-action]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const action = e.currentTarget.dataset.action;
        const jobId = e.currentTarget.dataset.id;
        if (action === 'view') openJobInViewer(jobId, false);
        else if (action === 'print') openJobInViewer(jobId, true);
        else if (action === 'approve-print') {
          await updateJobStatus(jobId, 'Queued');
          openJobInViewer(jobId, true);
        } else if (action === 'ready') {
          await updateJobStatus(jobId, 'Ready');
        } else if (action === 'complete') {
          await updateJobStatus(jobId, 'Completed');
        } else if (action === 'reject') {
          await updateJobStatus(jobId, 'Rejected');
        }
      });
    });
  }

  function openJobInViewer(jobId, triggerPrint = false) {
    const job = state.shopJobs.find((j) => j.id === jobId);
    if (!job) return;

    const files = Array.isArray(job.files) ? job.files : [];
    if (files.length === 0) {
      showToast('Files for this job have already been wiped.', 'error');
      return;
    }

    state.selectedJobId = jobId;
    state.selectedFileIndex = 0;
    renderShopkeeperQueue();

    document.getElementById('viewer-job-title').textContent =
      `PIN ${job.pickup_pin} — ${job.customer_name}`;
    document.getElementById('viewer-job-meta').textContent =
      `${job.total_pages} pg × ${job.copies} copies • ${job.is_color ? 'Color' : 'B&W'} • ${job.is_duplex ? 'Duplex' : 'Single-Sided'}`;

    const tabsEl = document.getElementById('viewer-tabs');
    if (files.length > 1) {
      tabsEl.classList.remove('hidden');
      tabsEl.innerHTML = files.map((f, idx) => `
        <button type="button" class="btn btn-sm ${idx === 0 ? 'btn-primary' : 'btn-outline'}" data-file-idx="${idx}">
          ${escapeHtml(f.name)} (${Number(f.pages)}p)
        </button>
      `).join('');

      tabsEl.querySelectorAll('button[data-file-idx]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          const idx = parseInt(e.currentTarget.dataset.fileIdx, 10);
          state.selectedFileIndex = idx;
          tabsEl.querySelectorAll('button').forEach((b, i) => {
            b.className = `btn btn-sm ${i === idx ? 'btn-primary' : 'btn-outline'}`;
          });
          loadFileIntoIframe(files[idx], false);
        });
      });
    } else {
      tabsEl.classList.add('hidden');
      tabsEl.innerHTML = '';
    }

    loadFileIntoIframe(files[0], triggerPrint);
  }

  let activeViewerBlobUrl = null;

  async function loadFileIntoIframe(fileObj, triggerPrint) {
    if (!isSafePreviewUrl(fileObj?.url)) {
      showToast('Blocked unsafe document URL.', 'error');
      return;
    }
    const emptyEl = document.getElementById('viewer-empty');
    const iframe = document.getElementById('viewer-iframe');
    const printBtn = document.getElementById('btn-print-iframe');

    emptyEl.classList.add('hidden');
    iframe.classList.remove('hidden');
    printBtn.disabled = false;

    if (activeViewerBlobUrl) {
      URL.revokeObjectURL(activeViewerBlobUrl);
      activeViewerBlobUrl = null;
    }

    let targetSrc = fileObj.url;
    if (targetSrc.startsWith('https://')) {
      try {
        const res = await fetch(targetSrc);
        if (res.ok) {
          const blob = await res.blob();
          activeViewerBlobUrl = URL.createObjectURL(blob);
          targetSrc = activeViewerBlobUrl;
        }
      } catch (err) {
        console.warn('Blob fetch fallback to direct URL:', err);
      }
    }

    iframe.onload = () => {
      if (triggerPrint) {
        setTimeout(() => printViewerIframe(), 150);
      }
    };
    iframe.src = targetSrc;
  }

  function printViewerIframe() {
    const iframe = document.getElementById('viewer-iframe');
    if (!iframe || iframe.classList.contains('hidden')) return;
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } catch (err) {
      console.warn('Direct iframe print fallback to window.open:', err);
      window.open(iframe.src, '_blank', 'noopener');
    }
  }

  async function updateJobStatus(jobId, newStatus) {
    const job = state.shopJobs.find((j) => j.id === jobId);
    if (!job) return;

    const shouldWipeFiles = newStatus === 'Completed' || newStatus === 'Rejected';
    const filesToWipe = Array.isArray(job.files) ? job.files : [];

    if (IS_DEMO) {
      const data = loadDemoData();
      const target = data.print_jobs.find((j) => j.id === jobId);
      if (target) {
        target.status = newStatus;
        if (shouldWipeFiles) target.files = [];
      }
      saveDemoData(data);
      state.shopJobs = data.print_jobs
        .filter((j) => j.shop_id === state.ownerShop.id)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    } else {
      // Wipe files from print-docs storage bucket when Completed or Rejected
      if (shouldWipeFiles && filesToWipe.length > 0) {
        const paths = filesToWipe.map((f) => f.path).filter(Boolean);
        if (paths.length > 0) {
          const { error: removeError } = await supabaseClient.storage
            .from('print-docs')
            .remove(paths);
          if (removeError) {
            showToast(`Storage wipe warning: ${removeError.message}`, 'error');
          }
        }
      }

      const updatePayload = shouldWipeFiles
        ? { status: newStatus, files: [] }
        : { status: newStatus };

      const { data: updated, error } = await supabaseClient
        .from('print_jobs')
        .update(updatePayload)
        .eq('id', jobId)
        .select()
        .single();

      if (error) {
        showToast(`Update failed: ${error.message}`, 'error');
        return;
      }

      const idx = state.shopJobs.findIndex((j) => j.id === jobId);
      if (idx !== -1 && updated) state.shopJobs[idx] = updated;
    }

    if (shouldWipeFiles && state.selectedJobId === jobId) {
      state.selectedJobId = null;
      document.getElementById('viewer-iframe').src = 'about:blank';
      document.getElementById('viewer-iframe').classList.add('hidden');
      document.getElementById('viewer-empty').classList.remove('hidden');
      document.getElementById('viewer-tabs').classList.add('hidden');
      document.getElementById('btn-print-iframe').disabled = true;
      document.getElementById('viewer-job-title').textContent = 'No Document Selected';
      document.getElementById('viewer-job-meta').textContent = 'Files wiped for customer privacy';
    }

    renderShopkeeperDashboard();
    showToast(
      shouldWipeFiles
        ? `Job ${newStatus} & customer files wiped.`
        : `Job marked as ${newStatus}.`,
      'success'
    );
  }

  function populateShopSettingsForm() {
    const s = state.ownerShop;
    if (!s) return;
    document.getElementById('set-shop-name').value = s.shop_name;
    document.getElementById('set-upi-id').value = s.upi_id;
    document.getElementById('set-bw-price').value = s.bw_price;
    document.getElementById('set-color-price').value = s.color_price;
    document.getElementById('set-bw-duplex-price').value = s.bw_duplex_price ?? 7.0;
    document.getElementById('set-color-duplex-price').value = s.color_duplex_price ?? 15.0;
    document.getElementById('set-min-double-pages').value = s.min_double_pages ?? 2;
    document.getElementById('set-duplex-discount').value = s.duplex_discount;
    document.getElementById('set-auto-limit').value = s.auto_approve_limit;

    const customerUrl = getShopCustomerUrl(s.slug);
    document.getElementById('standee-shop-name').textContent = s.shop_name;
    document.getElementById('standee-url-text').textContent = customerUrl;
    renderQRCode(document.getElementById('standee-qr-container'), customerUrl, 190);
  }

  async function handleSaveShopSettings(e) {
    e.preventDefault();
    if (!state.ownerShop) return;

    const autoLimit = parseInt(document.getElementById('set-auto-limit').value, 10);
    if (Number.isNaN(autoLimit) || autoLimit < 0 || autoLimit > 15) {
      showToast('Auto-Approve Limit must be between 0 and 15 pages.', 'error');
      return;
    }

    const minDoublePages = Math.max(2, parseInt(document.getElementById('set-min-double-pages').value, 10) || 2);

    const updates = {
      shop_name: document.getElementById('set-shop-name').value.trim(),
      upi_id: document.getElementById('set-upi-id').value.trim(),
      bw_price: Number(document.getElementById('set-bw-price').value),
      color_price: Number(document.getElementById('set-color-price').value),
      bw_duplex_price: Number(document.getElementById('set-bw-duplex-price').value),
      color_duplex_price: Number(document.getElementById('set-color-duplex-price').value),
      min_double_pages: minDoublePages,
      duplex_discount: Number(document.getElementById('set-duplex-discount').value),
      auto_approve_limit: autoLimit
    };

    if (IS_DEMO) {
      const data = loadDemoData();
      const target = data.shops.find((s) => s.id === state.ownerShop.id);
      if (target) Object.assign(target, updates);
      saveDemoData(data);
      state.ownerShop = { ...state.ownerShop, ...updates };
    } else {
      const { data: updated, error } = await supabaseClient
        .from('shops')
        .update(updates)
        .eq('id', state.ownerShop.id)
        .select()
        .single();

      if (error) {
        showToast(`Failed to save settings: ${error.message}`, 'error');
        return;
      }
      state.ownerShop = updated;
    }

    populateShopSettingsForm();
    renderShopkeeperDashboard();
    showToast('Shop settings saved!', 'success');
  }

  // ==========================================================================
  // 9. SUPER ADMIN PORTAL (admin.html) LOGIC
  // ==========================================================================
  async function initAdminPage() {
    if (IS_DEMO) {
      document.getElementById('demo-badge')?.classList.remove('hidden');
      document.getElementById('admin-demo-hint')?.classList.remove('hidden');
    }

    document.getElementById('admin-login-form')?.addEventListener('submit', handleAdminLogin);
    document.getElementById('btn-admin-logout')?.addEventListener('click', handleAdminLogout);
    document.getElementById('btn-admin-refresh')?.addEventListener('click', loadAdminData);
    document.getElementById('admin-create-shop-form')?.addEventListener('submit', handleCreateShop);

    if (!IS_DEMO && supabaseClient) {
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (session?.user) {
        const isAdmin = await verifyAdminUser(session.user.id);
        if (isAdmin) {
          showAdminDashboard();
        }
      }
    }

    if (IS_DEMO && demoChannel) {
      demoChannel.onmessage = () => {
        if (!document.getElementById('admin-dashboard').classList.contains('hidden')) {
          loadAdminData();
        }
      };
    }
  }

  async function verifyAdminUser(uid) {
    const { data, error } = await supabaseClient
      .from('admin_users')
      .select('user_id')
      .eq('user_id', uid)
      .limit(1);
    return !error && Array.isArray(data) && data.length > 0;
  }

  async function handleAdminLogin(e) {
    e.preventDefault();
    const email = document.getElementById('admin-email').value.trim();
    const password = document.getElementById('admin-password').value;

    if (IS_DEMO) {
      state.user = { id: 'demo-admin', email: email || 'admin@demo.local' };
      await showAdminDashboard();
      showToast('Signed in to Demo Super Admin Portal', 'success');
      return;
    }

    try {
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw error;

      const isAdmin = await verifyAdminUser(data.user.id);
      if (!isAdmin) {
        await supabaseClient.auth.signOut();
        throw new Error('Access denied: user is not registered in admin_users.');
      }

      state.user = data.user;
      await showAdminDashboard();
      showToast('Super Admin authenticated!', 'success');
    } catch (err) {
      showToast(err.message || 'Admin login failed', 'error');
    }
  }

  async function handleAdminLogout() {
    if (!IS_DEMO && supabaseClient) {
      await supabaseClient.auth.signOut();
    }
    state.user = null;
    document.getElementById('admin-dashboard').classList.add('hidden');
    document.getElementById('btn-admin-logout').classList.add('hidden');
    document.getElementById('admin-login-card').classList.remove('hidden');
  }

  async function showAdminDashboard() {
    document.getElementById('admin-login-card').classList.add('hidden');
    document.getElementById('admin-dashboard').classList.remove('hidden');
    document.getElementById('btn-admin-logout').classList.remove('hidden');
    await loadAdminData();
  }

  async function loadAdminData() {
    if (IS_DEMO) {
      const data = loadDemoData();
      const nowMs = Date.now();
      let changed = false;
      data.shops.forEach((s) => {
        if (s.payment_status !== 'Paid' && s.next_billing_due && new Date(s.next_billing_due).getTime() < nowMs) {
          if (s.payment_status !== 'Overdue' || s.is_active) {
            s.payment_status = 'Overdue';
            s.is_active = false;
            changed = true;
          }
        }
      });
      if (changed) saveDemoData(data);
      state.adminShops = data.shops;
      state.adminJobs = data.print_jobs;
    } else {
      await supabaseClient.rpc('sync_overdue_shops');
      const [shopsRes, jobsRes] = await Promise.all([
        supabaseClient.from('shops').select('*').order('created_at', { ascending: false }),
        supabaseClient.from('print_jobs').select('id, shop_id, total_amount, status')
      ]);

      if (shopsRes.error) {
        showToast(`Failed to load shops: ${shopsRes.error.message}`, 'error');
        return;
      }
      state.adminShops = shopsRes.data || [];
      state.adminJobs = jobsRes.data || [];
    }

    renderAdminDashboard();
  }

  function renderAdminDashboard() {
    const validJobs = state.adminJobs.filter((j) => j.status !== 'Rejected');
    const platformGmv = validJobs.reduce((sum, j) => sum + (Number(j.total_amount) || 0), 0);
    const totalCommission = platformGmv * 0.10;
    const activeCount = state.adminShops.filter((s) => s.is_active).length;

    document.getElementById('admin-kpi-gmv').textContent = formatINR(platformGmv);
    document.getElementById('admin-kpi-commission').textContent = formatINR(totalCommission);
    document.getElementById('admin-kpi-active-shops').textContent = `${activeCount} / ${state.adminShops.length}`;
    document.getElementById('admin-kpi-orders').textContent = String(state.adminJobs.length);

    const tbody = document.getElementById('admin-shops-tbody');
    if (state.adminShops.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);">No shops onboarded yet.</td></tr>';
      return;
    }

    tbody.innerHTML = state.adminShops.map((shop) => {
      const shopJobs = validJobs.filter((j) => j.shop_id === shop.id);
      const shopGmv = shopJobs.reduce((sum, j) => sum + (Number(j.total_amount) || 0), 0);
      const shopCommission = shopGmv * 0.10;
      const qrPath = `index.html?shop=${encodeURIComponent(shop.slug)}`;
      const interval = shop.billing_interval || 'monthly';
      const payStatus = shop.payment_status || 'Paid';
      const payBadgeClass = payStatus === 'Paid'
        ? 'badge-completed'
        : payStatus === 'Pending'
          ? 'badge-pending'
          : 'badge-rejected';

      return `
        <tr>
          <td>
            <strong>${escapeHtml(shop.shop_name)}</strong>
            <div style="font-size:0.78rem;color:var(--text-muted);">/${escapeHtml(shop.slug)} • ${escapeHtml(shop.upi_id)}</div>
          </td>
          <td>
            <a href="${escapeHtml(qrPath)}" target="_blank" rel="noopener" style="font-size:0.82rem;color:var(--primary);font-weight:600;">
              ${escapeHtml(qrPath)}
            </a>
          </td>
          <td>
            B&amp;W ${formatINR(shop.bw_price)}<br/>
            <span style="font-size:0.78rem;color:var(--text-muted);">Color ${formatINR(shop.color_price)}</span>
          </td>
          <td>
            ${shopJobs.length} orders<br/>
            <span style="font-size:0.78rem;color:var(--text-muted);">${formatINR(shopGmv)} GMV</span>
          </td>
          <td><strong style="color:var(--success);">${formatINR(shopCommission)}</strong></td>
          <td>
            <select
              class="input"
              style="padding:0.35rem 0.5rem;font-size:0.8rem;min-width:115px;"
              data-action="change-billing"
              data-id="${escapeHtml(shop.id)}"
              aria-label="Billing cycle for ${escapeHtml(shop.shop_name)}"
            >
              <option value="weekly" ${interval === 'weekly' ? 'selected' : ''}>Weekly</option>
              <option value="bi-monthly" ${interval === 'bi-monthly' ? 'selected' : ''}>Bi-Monthly</option>
              <option value="monthly" ${interval === 'monthly' ? 'selected' : ''}>Monthly</option>
            </select>
            <div style="font-size:0.74rem;color:var(--text-muted);margin-top:0.2rem;">Due: ${escapeHtml(formatShortDate(shop.next_billing_due))}</div>
          </td>
          <td>
            <span class="badge ${payBadgeClass}">${escapeHtml(payStatus)}</span>
            <div style="margin-top:0.25rem;">
              <span class="badge ${shop.is_active ? 'badge-queued' : 'badge-rejected'}">
                ${shop.is_active ? 'Active' : 'Suspended'}
              </span>
            </div>
          </td>
          <td>
            <div style="display:flex;flex-direction:column;gap:0.3rem;">
              ${payStatus !== 'Paid' || !shop.is_active ? `
                <button
                  type="button"
                  class="btn btn-sm btn-success"
                  data-action="mark-paid"
                  data-id="${escapeHtml(shop.id)}"
                >✓ Mark Paid &amp; Resume</button>
              ` : `
                <button
                  type="button"
                  class="btn btn-sm btn-danger"
                  data-action="mark-overdue"
                  data-id="${escapeHtml(shop.id)}"
                >Suspend (Overdue)</button>
              `}
              <button
                type="button"
                class="btn btn-sm btn-outline"
                data-action="toggle-shop"
                data-id="${escapeHtml(shop.id)}"
                data-next="${!shop.is_active}"
              >${shop.is_active ? 'Pause' : 'Activate'}</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('select[data-action="change-billing"]').forEach((sel) => {
      sel.addEventListener('change', async (e) => {
        await updateShopBillingInterval(e.currentTarget.dataset.id, e.currentTarget.value);
      });
    });

    tbody.querySelectorAll('button[data-action="mark-paid"]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        await updateShopPaymentStatus(e.currentTarget.dataset.id, 'Paid');
      });
    });

    tbody.querySelectorAll('button[data-action="mark-overdue"]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        await updateShopPaymentStatus(e.currentTarget.dataset.id, 'Overdue');
      });
    });

    tbody.querySelectorAll('button[data-action="toggle-shop"]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        const shopId = e.currentTarget.dataset.id;
        const nextActive = e.currentTarget.dataset.next === 'true';
        await toggleShopStatus(shopId, nextActive);
      });
    });
  }

  async function updateShopBillingInterval(shopId, interval) {
    const nextDue = computeNextDueDate(interval);
    if (IS_DEMO) {
      const data = loadDemoData();
      const target = data.shops.find((s) => s.id === shopId);
      if (target) {
        target.billing_interval = interval;
        target.next_billing_due = nextDue;
      }
      saveDemoData(data);
    } else {
      const { error } = await supabaseClient
        .from('shops')
        .update({ billing_interval: interval, next_billing_due: nextDue })
        .eq('id', shopId);
      if (error) {
        showToast(`Failed to update billing cycle: ${error.message}`, 'error');
        return;
      }
    }
    await loadAdminData();
    showToast(`Billing cycle updated to ${interval}.`, 'success');
  }

  async function updateShopPaymentStatus(shopId, newPaymentStatus) {
    const isPaid = newPaymentStatus === 'Paid';
    if (IS_DEMO) {
      const data = loadDemoData();
      const target = data.shops.find((s) => s.id === shopId);
      if (target) {
        target.payment_status = newPaymentStatus;
        target.is_active = isPaid;
        if (isPaid) {
          target.last_paid_at = new Date().toISOString();
          target.next_billing_due = computeNextDueDate(target.billing_interval || 'monthly');
        }
      }
      saveDemoData(data);
    } else {
      const { error } = await supabaseClient
        .from('shops')
        .update({ payment_status: newPaymentStatus, is_active: isPaid })
        .eq('id', shopId);
      if (error) {
        showToast(`Failed to update payment status: ${error.message}`, 'error');
        return;
      }
    }
    await loadAdminData();
    showToast(isPaid ? 'Marked Paid & service resumed.' : 'Marked Overdue & service suspended.', isPaid ? 'success' : 'error');
  }

  async function toggleShopStatus(shopId, nextActive) {
    if (IS_DEMO) {
      const data = loadDemoData();
      const target = data.shops.find((s) => s.id === shopId);
      if (target) target.is_active = nextActive;
      saveDemoData(data);
    } else {
      const { error } = await supabaseClient
        .from('shops')
        .update({ is_active: nextActive })
        .eq('id', shopId);
      if (error) {
        showToast(`Failed to update shop: ${error.message}`, 'error');
        return;
      }
    }

    await loadAdminData();
    showToast(`Shop ${nextActive ? 'activated' : 'paused'}.`, 'success');
  }

  async function handleCreateShop(e) {
    e.preventDefault();
    const shopName = document.getElementById('new-shop-name').value.trim();
    const rawSlug = document.getElementById('new-shop-slug').value.trim().toLowerCase();
    const slug = rawSlug.replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    const upiId = document.getElementById('new-shop-upi').value.trim();
    const ownerId = document.getElementById('new-shop-owner').value.trim();
    const bwPrice = Number(document.getElementById('new-shop-bw').value);
    const colorPrice = Number(document.getElementById('new-shop-color').value);
    const billingInterval = document.getElementById('new-shop-billing')?.value || 'monthly';

    if (!shopName || !slug || !upiId || !ownerId) {
      showToast('All shop fields are required.', 'error');
      return;
    }

    if (IS_DEMO) {
      const data = loadDemoData();
      if (data.shops.some((s) => s.slug === slug)) {
        showToast(`Slug "${slug}" already exists.`, 'error');
        return;
      }
      data.shops.unshift({
        id: `demo-shop-${Date.now()}`,
        owner_id: ownerId,
        shop_name: shopName,
        slug,
        upi_id: upiId,
        bw_price: bwPrice,
        color_price: colorPrice,
        duplex_discount: 0.5,
        auto_approve_limit: 15,
        billing_interval: billingInterval,
        payment_status: 'Paid',
        next_billing_due: computeNextDueDate(billingInterval),
        last_paid_at: new Date().toISOString(),
        is_active: true,
        created_at: new Date().toISOString()
      });
      saveDemoData(data);
    } else {
      const { error } = await supabaseClient.from('shops').insert({
        shop_name: shopName,
        slug,
        upi_id: upiId,
        owner_id: ownerId,
        bw_price: bwPrice,
        color_price: colorPrice,
        duplex_discount: 0.5,
        auto_approve_limit: 15,
        billing_interval: billingInterval,
        payment_status: 'Paid',
        next_billing_due: computeNextDueDate(billingInterval),
        is_active: true
      });
      if (error) {
        showToast(`Create shop failed: ${error.message}`, 'error');
        return;
      }
    }

    e.target.reset();
    document.getElementById('new-shop-bw').value = '2.0';
    document.getElementById('new-shop-color').value = '10.0';
    await loadAdminData();
    showToast(`Shop "${shopName}" onboarded!`, 'success');
  }

  // ==========================================================================
  // 10. BOOTSTRAP
  // ==========================================================================
  document.addEventListener('DOMContentLoaded', () => {
    if (state.page === 'admin') {
      initAdminPage();
    } else {
      initPortalPage();
    }
  });
})();
