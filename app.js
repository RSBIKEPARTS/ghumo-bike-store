// GHUMO BIKE STORE — STOREFRONT APP MODULE

const SUPABASE_URL = "https://nqrhowozsbsrgagaimdh.supabase.co";
    const SUPABASE_KEY = "sb_publishable_Jbufem4GtNHrwvjnrAV7YA_AP9RXOG-";
    const sb = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY) : null;
    const PHOTO_BUCKET = "part-photos";
    const ADMIN_UID = "c7cf83d7-9a2f-4dc7-b593-763983ada97b";
    const UNAUTHORIZED_ADMIN_MSG = "Unauthorized account. Admin access is restricted to the store owner.";

    const WA_NUM = "9625489457";
    const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
    let handlingUnauthorizedSignOut = false;

function sanitizeImageUrl(url) {
      const raw = String(url || "").trim();
      if (!raw) return "";
      if (raw.startsWith("{") && raw.endsWith("}")) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed.main) return sanitizeImageUrl(parsed.main);
          if (Array.isArray(parsed.images) && parsed.images[0]) return sanitizeImageUrl(parsed.images[0]);
        } catch (err) {}
      }
      if (raw.includes("|||")) {
        return sanitizeImageUrl(raw.split("|||")[0]);
      }
      if (/^data:image\/(jpeg|jpg|png|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(raw)) {
        return raw;
      }
      try {
        const parsed = new URL(raw);
        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
          return parsed.href;
        }
      } catch (err) {}
      return "";
    }

function formatSerialCode(num) {
      const n = Math.max(1, Math.floor(Number(num)) || 1);
      return "#" + String(n).padStart(2, "0");
    }

function getPartPhotos(item) {
      if (!item) return [];
      const photos = [];
      if (Array.isArray(item.images)) {
        item.images.forEach(u => {
          const s = sanitizeImageUrl(u);
          if (s && !photos.includes(s)) photos.push(s);
        });
      }
      const rawImg = String(item.image_url !== undefined ? item.image_url : (item.image || "")).trim();
      if (rawImg.startsWith("{") && rawImg.endsWith("}")) {
        try {
          const parsed = JSON.parse(rawImg);
          if (Array.isArray(parsed.images)) {
            parsed.images.forEach(u => {
              const s = sanitizeImageUrl(u);
              if (s && !photos.includes(s)) photos.push(s);
            });
          }
          if (parsed.main) {
            const s = sanitizeImageUrl(parsed.main);
            if (s && !photos.includes(s)) photos.unshift(s);
          }
        } catch (err) {}
      } else if (rawImg.includes("|||")) {
        rawImg.split("|||").forEach(u => {
          const s = sanitizeImageUrl(u);
          if (s && !photos.includes(s)) photos.push(s);
        });
      }
      if (!photos.length) {
        const s = sanitizeImageUrl(rawImg);
        if (s) photos.push(s);
      }
      return photos;
    }

    function getProductDisplaySlides(item) {
      if (!item) return [];
      const raw = getPartPhotos(item);
      let photos = Array.isArray(raw) ? raw.slice() : [];
      if (!photos.length) {
        const single = sanitizeImageUrl(item.image_url || item.image || "");
        if (single) photos.push(single);
      }
      if (!photos.length) return [];

      const hasSpecs = typeof hasAnyProductSpecs === "function" ? hasAnyProductSpecs(item) : false;
      // If ALL 5 specification fields are empty, do NOT duplicate slides; show actual uploaded photos cleanly
      if (!hasSpecs) {
        return photos.slice(0, 3);
      }

      // If specifications exist:
      // 1. If 3 photos: Slide 1 clean, Slide 2 clean, Slide 3 with spec overlay (3/3)
      if (photos.length >= 3) {
        return [photos[0], photos[1], photos[2]];
      }
      // 2. If 2 photos: Slide 1 clean, Slide 2 clean, Slide 3 is duplicate of Photo 2 with spec overlay (3/3)
      if (photos.length === 2) {
        return [photos[0], photos[1], photos[1]];
      }
      // 3. If 1 photo: Slide 1 clean, Slide 2 is duplicate of Photo 1 with spec overlay (2/2)
      if (photos.length === 1) {
        return [photos[0], photos[0]];
      }
      return photos;
    }

    function normalizeProduct(row, idx = 0) {
      const sortOrder = Number.isFinite(Number(row.sort_order))
        ? Number(row.sort_order)
        : (Number.isFinite(Number(row.id)) ? Number(row.id) : idx + 1);
      const code = row.serial_code || row.code || formatSerialCode(sortOrder);
      const rate = Math.max(0, Number(row.rate !== undefined ? row.rate : row.price) || 0);
      const rawImg = row.image_url !== undefined ? (row.image_url || "") : (row.image || "");
      let parsedImages = [];
      let parsedSpecs = null;

      let parsedMrp = undefined;

      if (typeof rawImg === "string" && rawImg.trim().startsWith("{") && rawImg.trim().endsWith("}")) {
        try {
          const obj = JSON.parse(rawImg.trim());
          if (Array.isArray(obj.images)) {
            parsedImages = obj.images.map(sanitizeImageUrl).filter(Boolean);
          }
          if (obj.specs && typeof obj.specs === "object") {
            parsedSpecs = obj.specs;
          }
          if (obj.mrp !== undefined && Number(obj.mrp) > 0) {
            parsedMrp = Number(obj.mrp);
          }
        } catch (e) {}
      } else if (typeof rawImg === "string" && rawImg.includes("|||")) {
        parsedImages = rawImg.split("|||").map(sanitizeImageUrl).filter(Boolean);
      }

      if (row.mrp !== undefined && Number(row.mrp) > 0) {
        parsedMrp = Number(row.mrp);
      }

      if (Array.isArray(row.images) && row.images.length) {
        row.images.forEach(u => {
          const s = sanitizeImageUrl(u);
          if (s && !parsedImages.includes(s)) parsedImages.push(s);
        });
      }
      if (row.specs && typeof row.specs === "object") {
        parsedSpecs = row.specs;
      }

      const imageUrl = sanitizeImageUrl(rawImg);
      if (imageUrl && !parsedImages.includes(imageUrl)) {
        parsedImages.unshift(imageUrl);
      }

      return {
        id: String(row.id),
        serial_code: code,
        code: code,
        sort_order: sortOrder,
        category: row.category || "General",
        name: row.name || "",
        spec: row.spec || "",
        rate: rate,
        price: rate,
        mrp: parsedMrp,
        visible: row.visible === true,
        image_url: imageUrl,
        image: imageUrl,
        images: parsedImages,
        specs: parsedSpecs
      };
    }

    function sortItemsList(list) {
      return list.sort((a, b) => {
        const ao = Number(a.sort_order) || 0;
        const bo = Number(b.sort_order) || 0;
        if (ao !== bo) return ao - bo;
        const sc = String(a.serial_code || "").localeCompare(String(b.serial_code || ""), undefined, { numeric: true });
        if (sc !== 0) return sc;
        const ai = Number(a.id);
        const bi = Number(b.id);
        if (Number.isFinite(ai) && Number.isFinite(bi) && ai !== bi) return ai - bi;
        return String(a.id || "").localeCompare(String(b.id || ""), undefined, { numeric: true });
      });
    }

    function hasNumberingGaps(list) {
      const sorted = sortItemsList([...list]);
      for (let idx = 0; idx < sorted.length; idx++) {
        const expectedOrder = idx + 1;
        const expectedCode = formatSerialCode(expectedOrder);
        if (Number(sorted[idx].sort_order) !== expectedOrder || String(sorted[idx].serial_code || "") !== expectedCode) {
          return true;
        }
      }
      return false;
    }

    function buildRenumberedList(list, preserveOrder = false) {
      const ordered = preserveOrder
        ? list.map(item => ({ ...item }))
        : sortItemsList(list.map(item => ({ ...item })));
      const changed = [];
      const renumbered = ordered.map((item, idx) => {
        const nextOrder = idx + 1;
        const nextCode = formatSerialCode(nextOrder);
        const didChange =
          Number(item.sort_order) !== nextOrder ||
          String(item.serial_code || "") !== nextCode ||
          String(item.code || "") !== nextCode;
        const updated = {
          ...item,
          sort_order: nextOrder,
          serial_code: nextCode,
          code: nextCode
        };
        if (didChange) changed.push(updated);
        return updated;
      });
      return { renumbered, changed };
    }

    let adminUser = null;
    let isAdmin = false;
    let adminTab = "products";
    let crmSubTab = "orders";
    const PRODUCTS_CACHE_KEY = "ghumo_products_cache";
    const LEGACY_PRODUCTS_CACHE_KEY = "gbs_items_cloud_cache";
    const PREVIEW_PRODUCTS_KEY = "ghumo_preview_products";
    let items = [];
    let hasCachedProducts = false;
    let isInitialProductsLoading = false;
    let productsLoadingPromise = null;
    let hasSeededDefaults = false;
    let productsLoadedFromCloud = false;
    let crmOrders = [];
    let crmCustomers = [];
    let crmLoaded = false;
    let isSavingPart = false;
    let isSyncingAll = false;
    let isRenumbering = false;
    let isReorderingCategories = false;
    let catOrderStripCollapsed = false;
    let draggedCatName = null;
    let isSubmittingOrder = false;
    let checkoutOrderCompleted = false;
    let checkoutAttemptCustomerSaved = false;
    let pendingFallbackCustomerPayload = null;
    let visualSearchPreviewDataUrl = "";
    var visualMatchedIds = null;
    const busyPartOps = new Set();

    function loadSavedCategoryOrder() {
      try {
        const raw = localStorage.getItem("gbs_category_order");
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        const seen = new Set();
        const cleaned = [];
        parsed.forEach(c => {
          const name = String(c || "").trim();
          if (name && !seen.has(name)) {
            seen.add(name);
            cleaned.push(name);
          }
        });
        return cleaned;
      } catch (err) {
        return [];
      }
    }

    function saveCategoryOrder(catList) {
      const seen = new Set();
      const cleaned = [];
      (Array.isArray(catList) ? catList : []).forEach(c => {
        const name = String(c || "").trim();
        if (name && !seen.has(name)) {
          seen.add(name);
          cleaned.push(name);
        }
      });
      savedCategoryOrder = cleaned;
      try {
        localStorage.setItem("gbs_category_order", JSON.stringify(cleaned));
      } catch (err) {}
    }

    let savedCategoryOrder = loadSavedCategoryOrder();

    function deriveCategoryOrderFromItems(list) {
      const sorted = sortItemsList([...(list || [])]);
      const seen = new Set();
      const cats = [];
      sorted.forEach(item => {
        const c = String(item.category || "General").trim() || "General";
        if (!seen.has(c)) {
          seen.add(c);
          cats.push(c);
        }
      });
      return cats;
    }

    function getOrderedCategories(list) {
      const fromItems = deriveCategoryOrderFromItems(list);
      if (productsLoadedFromCloud || !savedCategoryOrder.length) {
        return fromItems;
      }
      const present = new Set(fromItems);
      const ordered = [];
      savedCategoryOrder.forEach(c => {
        if (present.has(c)) {
          ordered.push(c);
          present.delete(c);
        }
      });
      fromItems.forEach(c => {
        if (present.has(c)) {
          ordered.push(c);
          present.delete(c);
        }
      });
      return ordered;
    }

    function groupItemsByCategoryOrder(list, catOrder) {
      const sortedCurrent = sortItemsList([...(list || [])]);
      const buckets = new Map();
      (catOrder || []).forEach(c => {
        const key = String(c || "").trim();
        if (key && !buckets.has(key)) buckets.set(key, []);
      });
      sortedCurrent.forEach(item => {
        const key = String(item.category || "General").trim() || "General";
        if (!buckets.has(key)) buckets.set(key, []);
        buckets.get(key).push(item);
      });
      const flat = [];
      buckets.forEach(group => {
        group.forEach(item => flat.push(item));
      });
      return flat;
    }
    function loadCartStorage() {
      try {
        const raw = localStorage.getItem("gbs_cart");
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") return {};
        const cleaned = {};
        Object.entries(parsed).forEach(([k, v]) => {
          const qty = Math.floor(Number(v));
          if (qty > 0) cleaned[String(k)] = qty;
        });
        return cleaned;
      } catch (err) {
        return {};
      }
    }

    function loadCartOrderStorage(currentCart) {
      const validKeys = new Set(Object.keys(currentCart || {}));
      const ordered = [];
      const seen = new Set();
      try {
        const raw = localStorage.getItem("gbs_cart_order");
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) {
          parsed.forEach(k => {
            const sk = String(k);
            if (validKeys.has(sk) && !seen.has(sk)) {
              seen.add(sk);
              ordered.push(sk);
            }
          });
        }
      } catch (err) {}
      validKeys.forEach(sk => {
        if (!seen.has(sk)) {
          seen.add(sk);
          ordered.push(sk);
        }
      });
      return ordered;
    }

    function saveCartStorage() {
      cartOrder = (Array.isArray(cartOrder) ? cartOrder : []).filter(k => (Math.floor(Number(cart[String(k)])) || 0) > 0);
      Object.keys(cart).forEach(k => {
        const sk = String(k);
        if ((Math.floor(Number(cart[sk])) || 0) > 0 && !cartOrder.includes(sk)) {
          cartOrder.push(sk);
        }
      });
      try {
        localStorage.setItem("gbs_cart", JSON.stringify(cart));
        localStorage.setItem("gbs_cart_order", JSON.stringify(cartOrder));
      } catch (err) {}
    }

    function getOrderedCartEntries() {
      const entries = [];
      const seen = new Set();
      (Array.isArray(cartOrder) ? cartOrder : []).forEach(k => {
        const sk = String(k);
        const qty = Math.floor(Number(cart[sk])) || 0;
        if (qty > 0 && !seen.has(sk)) {
          seen.add(sk);
          entries.push([sk, qty]);
        }
      });
      Object.entries(cart).forEach(([k, v]) => {
        const sk = String(k);
        const qty = Math.floor(Number(v)) || 0;
        if (qty > 0 && !seen.has(sk)) {
          seen.add(sk);
          entries.push([sk, qty]);
        }
      });
      return entries;
    }

    let activeCat = "All Items", query = "", view = "cards", cart = loadCartStorage(), cartOrder = loadCartOrderStorage(cart), photoId = null;
    let pendingDeleteId = null;
    let singleCheckoutItemId = null;
    let pendingFormPhotoBlob = null;
    let pendingFormPhotoRemoved = false;

    let toastTimer = null;
    function showToast(msg, duration = 2200, isError = false) {
      const el = document.getElementById("toast");
      if (!el) return;
      el.textContent = msg;
      el.className = `fixed bottom-20 left-1/2 -translate-x-1/2 z-50 ${isError ? "bg-red-600" : "bg-emerald-600"} text-white text-xs font-extrabold px-4 py-2.5 rounded-xl shadow-lg whitespace-nowrap pointer-events-none`;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.add("hidden"), duration);
    }

    function getActiveStorageKey() {
      return (typeof isPreviewEnvironment === "function" && isPreviewEnvironment())
        ? PREVIEW_PRODUCTS_KEY
        : PRODUCTS_CACHE_KEY;
    }

    function saveCache() {
      try {
        const key = getActiveStorageKey();
        localStorage.setItem(key, JSON.stringify(items));
      } catch (err) {}
    }

    function loadCacheIfAny() {
      try {
        if (typeof isPreviewEnvironment === "function" && isPreviewEnvironment()) {
          const previewRaw = localStorage.getItem(PREVIEW_PRODUCTS_KEY);
          if (previewRaw) {
            const parsed = JSON.parse(previewRaw);
            if (Array.isArray(parsed) && parsed.length) {
              items = sortItemsList(parsed.map((r, idx) => normalizeProduct(r, idx)));
              hasCachedProducts = true;
              return true;
            }
          }
        }
        let raw = localStorage.getItem(PRODUCTS_CACHE_KEY);
        let fromLegacy = false;
        if (!raw) {
          raw = localStorage.getItem(LEGACY_PRODUCTS_CACHE_KEY);
          fromLegacy = !!raw;
        }
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length) {
            items = sortItemsList(parsed.map((r, idx) => normalizeProduct(r, idx)));
            hasCachedProducts = true;
            if (fromLegacy) {
              try {
                localStorage.setItem(PRODUCTS_CACHE_KEY, JSON.stringify(items));
                localStorage.removeItem(LEGACY_PRODUCTS_CACHE_KEY);
              } catch (err) {}
            }
            return true;
          }
        }
      } catch (err) {}
      hasCachedProducts = false;
      return false;
    }

    if (!loadCacheIfAny()) {
      if (sb) {
        items = [];
        isInitialProductsLoading = true;
      } else {
        items = sortItemsList(DEFAULT_ITEMS.map((i, idx) => normalizeProduct(i, idx)));
        isInitialProductsLoading = false;
      }
    }

    function isCloudCatalogInitialized() {
      try { return localStorage.getItem("gbs_cloud_initialized") === "1"; } catch (err) { return false; }
    }

    function markCloudCatalogInitialized() {
      try { localStorage.setItem("gbs_cloud_initialized", "1"); } catch (err) {}
    }

function toCloudProductId(rawId) {
      const str = String(rawId ?? "").trim();
      if (!str) return rawId;
      const num = Number(str);
      return Number.isInteger(num) && String(num) === str ? num : str;
    }

// SUPABASE PRODUCTS FETCH & SAFE INITIAL AUTO-SEED (ONLY ON FIRST EMPTY INIT BY AUTHORIZED ADMIN UID)
    async function loadProductsFromSupabase() {
      if (!sb) {
        if (isInitialProductsLoading) {
          isInitialProductsLoading = false;
          if (!items.length) {
            items = sortItemsList(DEFAULT_ITEMS.map((i, idx) => normalizeProduct(i, idx)));
          }
          renderAll();
        }
        return;
      }
      if (productsLoadingPromise) return productsLoadingPromise;
      productsLoadingPromise = (async () => {
        let shouldRenderFallback = false;
        try {
          const { data, error } = await sb
            .from("product")
            .select("*")
            .order("sort_order", { ascending: true })
            .order("serial_code", { ascending: true });

          if (error) {
            console.warn("Supabase product load warning:", error.message || error);
            shouldRenderFallback = !hasCachedProducts && items.length === 0;
            return;
          }

          if (Array.isArray(data) && data.length === 0) {
            const alreadyInitialized = isCloudCatalogInitialized();
            if (alreadyInitialized) {
              hasSeededDefaults = true;
              productsLoadedFromCloud = true;
              isInitialProductsLoading = false;
              items = [];
              saveCache();
              renderAll();
              return;
            }
            if (!hasSeededDefaults && isAdmin && isAuthorizedAdminUser(adminUser) && !(typeof isPreviewEnvironment === "function" && isPreviewEnvironment())) {
              hasSeededDefaults = true;
              const seedRows = DEFAULT_ITEMS.map((d, idx) => ({
                id: toCloudProductId(d.id ?? (idx + 1)),
                serial_code: d.code || ("#" + String(idx + 1).padStart(2, "0")),
                sort_order: idx + 1,
                category: d.category,
                name: d.name,
                spec: d.spec,
                rate: Number(d.price) || 0,
                visible: true,
                image_url: sanitizeImageUrl(d.image || "")
              }));
              const { data: seeded, error: seedErr } = await sb
                .from("product")
                .upsert(seedRows, { onConflict: "id" })
                .select("*");
              if (!seedErr && Array.isArray(seeded) && seeded.length) {
                items = sortItemsList(seeded.map((r, idx) => normalizeProduct(r, idx)));
                productsLoadedFromCloud = true;
                hasCachedProducts = true;
                isInitialProductsLoading = false;
                markCloudCatalogInitialized();
                saveCache();
                renderAll();
                return;
              }
              if (seedErr) {
                hasSeededDefaults = false;
                console.warn("Supabase auto-seed warning:", seedErr.message || seedErr);
              }
            }
            shouldRenderFallback = !hasCachedProducts && items.length === 0;
            return;
          }

          if (Array.isArray(data) && data.length > 0) {
            hasSeededDefaults = true;
            productsLoadedFromCloud = true;
            hasCachedProducts = true;
            isInitialProductsLoading = false;
            markCloudCatalogInitialized();
            const inPreview = typeof isPreviewEnvironment === "function" && isPreviewEnvironment();
            const hasExistingPreview = inPreview && !!localStorage.getItem(PREVIEW_PRODUCTS_KEY);
            if (!hasExistingPreview) {
              items = sortItemsList(data.map((r, idx) => normalizeProduct(r, idx)));
              saveCategoryOrder(deriveCategoryOrderFromItems(items));
              saveCache();
            }
            renderAll();
          }
        } catch (err) {
          console.warn("Supabase fetch exception:", err);
          shouldRenderFallback = !hasCachedProducts && items.length === 0;
        } finally {
          const wasInitialLoading = isInitialProductsLoading;
          isInitialProductsLoading = false;
          productsLoadingPromise = null;
          if (shouldRenderFallback && items.length === 0) {
            items = sortItemsList(DEFAULT_ITEMS.map((i, idx) => normalizeProduct(i, idx)));
            renderAll();
          } else if (wasInitialLoading) {
            renderAll();
          }
        }
      })();
      return productsLoadingPromise;
    }

// VOICE SEARCH (EN-IN & HI-IN WITH PULSING WAVE MODAL, GRACEFUL STOP & ERROR FEEDBACK)
    let activeRec = null;
    let voiceLang = "en-IN";
    let voiceSilenceTimer = null;
    let voiceEndTimer = null;
    let voicePreviewCloseTimer = null;
    let lastVoiceTranscript = "";

function normalizeSpokenQuery(text) {
      let cleaned = (text || "").trim().replace(/[।.,!?]+$/g, "");
      if (!cleaned) return "";
      Object.entries(HI_PART_MAP).forEach(([hi, en]) => {
        cleaned = cleaned.replace(new RegExp(hi, "g"), en);
      });
      return cleaned.replace(/\s+/g, " ").trim();
    }

    function setVoiceWaveActive(active) {
      const outer = document.getElementById("voiceWaveOuter");
      const mid = document.getElementById("voiceWaveMid");
      if (outer) outer.classList.toggle("hidden", !active);
      if (mid) mid.classList.toggle("hidden", !active);
    }

    function showVoiceFeedback(titleText, messageText, closeAfterMs = 2600) {
      clearTimeout(voiceSilenceTimer);
      clearTimeout(voiceEndTimer);
      clearTimeout(voicePreviewCloseTimer);
      voiceSilenceTimer = null;
      voiceEndTimer = null;
      const rec = activeRec;
      activeRec = null;
      if (rec) {
        try { rec.onresult = null; rec.onspeechend = null; rec.onerror = null; rec.onend = null; rec.abort(); } catch (err) {}
      }
      setVoiceWaveActive(false);
      const modal = document.getElementById("voiceModal");
      const titleEl = document.getElementById("voiceTitle");
      const liveText = document.getElementById("voiceLiveText");
      const voiceBtn = document.getElementById("voiceBtn");
      if (voiceBtn) voiceBtn.classList.remove("bg-white/20", "animate-pulse");
      if (titleEl) titleEl.textContent = titleText;
      if (liveText) {
        liveText.textContent = messageText;
        liveText.className = "text-xs text-amber-300 min-h-[18px]";
      }
      if (modal) modal.classList.remove("hidden");
      voicePreviewCloseTimer = setTimeout(() => stopVoiceSearch(), closeAfterMs);
    }

    function showVoicePreviewFallback() {
      showVoiceFeedback("Mic Unavailable", "Mic blocked or unavailable — check mic permission", 3000);
    }

    function setVoiceLang(lang) {
      voiceLang = lang;
      const enBtn = document.getElementById("langEnBtn");
      const hiBtn = document.getElementById("langHiBtn");
      if (enBtn && hiBtn) {
        enBtn.className = lang === "en-IN" ? "px-2 py-1 rounded-md bg-red-600 text-white" : "px-2 py-1 rounded-md text-gray-300";
        hiBtn.className = lang === "hi-IN" ? "px-2 py-1 rounded-md bg-red-600 text-white" : "px-2 py-1 rounded-md text-gray-300";
      }
      const modal = document.getElementById("voiceModal");
      const isModalOpen = modal && !modal.classList.contains("hidden");
      if (activeRec || voicePreviewCloseTimer || isModalOpen) {
        stopVoiceSearch();
        startVoiceSearch();
      }
    }

    function stopVoiceSearch() {
      clearTimeout(voiceSilenceTimer);
      clearTimeout(voiceEndTimer);
      clearTimeout(voicePreviewCloseTimer);
      voiceSilenceTimer = null;
      voiceEndTimer = null;
      voicePreviewCloseTimer = null;
      const rec = activeRec;
      activeRec = null;
      if (rec) {
        try { rec.onresult = null; rec.onspeechend = null; rec.onerror = null; rec.onend = null; rec.abort(); } catch (err) {}
      }
      const modal = document.getElementById("voiceModal");
      const voiceBtn = document.getElementById("voiceBtn");
      if (modal) modal.classList.add("hidden");
      setVoiceWaveActive(true);
      if (voiceBtn) {
        voiceBtn.classList.remove("bg-white/20", "animate-pulse");
        voiceBtn.blur();
      }
    }

    function startVoiceSearch() {
      hideSuggestions();
      const voiceBtn = document.getElementById("voiceBtn");
      if (voiceBtn) voiceBtn.blur();
      if (activeRec) {
        stopVoiceSearch();
        return;
      }
      if (voicePreviewCloseTimer) {
        stopVoiceSearch();
      }

      lastVoiceTranscript = "";
      setVoiceWaveActive(true);
      const titleEl = document.getElementById("voiceTitle");
      const liveText = document.getElementById("voiceLiveText");
      if (titleEl) titleEl.textContent = "Listening...";
      if (liveText) {
        liveText.className = "text-xs text-gray-300 min-h-[18px]";
        liveText.textContent = voiceLang === "hi-IN" ? "बोलिए पार्ट या बाइक का नाम..." : "Speak part or bike name";
      }
      document.getElementById("voiceModal").classList.remove("hidden");
      if (voiceBtn) voiceBtn.classList.add("bg-white/20", "animate-pulse");

      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        showVoicePreviewFallback();
        return;
      }

      const rec = new SpeechRec();
      activeRec = rec;
      rec.lang = voiceLang;
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;

      const armSilenceTimer = (ms = 5500) => {
        clearTimeout(voiceSilenceTimer);
        voiceSilenceTimer = setTimeout(() => {
          if (lastVoiceTranscript) {
            const finalText = normalizeSpokenQuery(lastVoiceTranscript);
            document.getElementById("searchInput").value = finalText;
            runSearch(finalText, true);
            stopVoiceSearch();
          } else {
            showVoiceFeedback("No Speech Heard", "Nothing detected — tap mic and speak clearly", 2200);
          }
        }, ms);
      };

      armSilenceTimer(5500);

      rec.onspeechstart = () => {
        armSilenceTimer(5500);
      };

      rec.onresult = (e) => {
        armSilenceTimer(5000);
        let combined = "";
        let isFinal = false;
        for (let i = 0; i < e.results.length; i++) {
          combined += e.results[i][0].transcript;
          if (e.results[i].isFinal) isFinal = true;
        }
        const normalized = normalizeSpokenQuery(combined);
        lastVoiceTranscript = normalized;
        if (liveText && normalized) liveText.textContent = `"${normalized}"`;
        if (normalized) {
          document.getElementById("searchInput").value = normalized;
          runSearch(normalized, true);
        }
        if (isFinal) {
          stopVoiceSearch();
        }
      };

      rec.onspeechend = () => {
        clearTimeout(voiceEndTimer);
        // Gracefully request finalization instead of aborting prematurely on slow networks
        voiceEndTimer = setTimeout(() => {
          if (activeRec === rec) {
            try { rec.stop(); } catch (err) { stopVoiceSearch(); }
          }
        }, 1200);
      };

      rec.onerror = (ev) => {
        const code = ev && ev.error ? ev.error : "";
        if (code === "aborted") {
          stopVoiceSearch();
          return;
        }
        if (code === "not-allowed" || code === "service-not-allowed" || code === "audio-capture") {
          showVoicePreviewFallback();
        } else if (code === "no-speech") {
          showVoiceFeedback("No Speech Heard", "Nothing heard — tap mic to try again", 2200);
        } else if (code === "network") {
          showVoiceFeedback("Network Issue", "Voice search requires an active internet connection", 2600);
        } else {
          showVoiceFeedback("Voice Search Stopped", "Could not recognize speech — please try again", 2200);
        }
      };

      rec.onend = () => {
        if (voicePreviewCloseTimer) return;
        if (lastVoiceTranscript) {
          const finalText = normalizeSpokenQuery(lastVoiceTranscript);
          document.getElementById("searchInput").value = finalText;
          runSearch(finalText, true);
        }
        stopVoiceSearch();
      };

      try {
        rec.start();
      } catch (err) {
        showVoicePreviewFallback();
      }
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden && (activeRec || voicePreviewCloseTimer)) stopVoiceSearch();
    });

    // CAMERA PHOTO SEARCH WITH DEDICATED STATE, SIZE/TYPE VALIDATION & HONEST WHATSAPP COPY
    function validateImageFile(file) {
      if (!file) return "No file selected.";
      if (!file.type || !file.type.startsWith("image/")) {
        return "Please select a valid image file (JPG, PNG, or WebP).";
      }
      if (file.size > MAX_IMAGE_BYTES) {
        return "Image is too large (max 10 MB allowed).";
      }
      return null;
    }

    function resetCameraBtn() {
      const btn = document.getElementById("lensBtn");
      if (btn) {
        btn.blur();
        btn.classList.remove("bg-white/15", "shadow-inner", "scale-95");
      }
    }

    function openCameraSearch(btn) {
      if (isAdmin && adminTab === "customers") return;
      stopVoiceSearch();
      hideSuggestions();
      if (btn) btn.blur();
      const modal = document.getElementById("cameraChoiceModal");
      if (modal) modal.classList.remove("hidden");
    }

    function closeCameraChoiceModal() {
      const modal = document.getElementById("cameraChoiceModal");
      if (modal) modal.classList.add("hidden");
      resetCameraBtn();
    }

    function triggerCameraInput() {
      closeCameraChoiceModal();
      const input = document.getElementById("visualCameraFile");
      if (input) input.click();
    }

    function triggerGalleryInput() {
      closeCameraChoiceModal();
      const input = document.getElementById("visualSearchFile");
      if (input) input.click();
    }

    function clearVisualSearchMatches() {
      currentScanSessionId++;
      if (activeScanAbortController) {
        try { activeScanAbortController.abort(); } catch (e) {}
        activeScanAbortController = null;
      }
      stopVisualProgressBar();
      visualMatchedIds = null;
      renderVisualSearchBanner();
      renderAll();
    }

    function clearVisualSearchPreview() {
      currentScanSessionId++;
      if (activeScanAbortController) {
        try { activeScanAbortController.abort(); } catch (e) {}
        activeScanAbortController = null;
      }
      stopVisualProgressBar();
      visualSearchPreviewDataUrl = "";
      visualMatchedIds = null;
      renderVisualSearchBanner();
      renderAll();
    }

    function renderVisualSearchBanner() {
      const banner = document.getElementById("visualSearchBanner");
      if (!banner) return;
      const showCrm = isAdmin && adminTab === "customers";
      if (showCrm) {
        banner.classList.add("hidden");
        banner.innerHTML = "";
        return;
      }

      // 1. If visual search matched items, display banner with "✕ Clear Photo Search" button
      if (visualMatchedIds && visualMatchedIds.size > 0 && activeCat === "All Items") {
        banner.innerHTML = `<div class="bg-emerald-50 border border-emerald-300 rounded-xl p-3 flex items-center justify-between gap-2 shadow-xs">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-base shrink-0">📷</span>
            <div class="min-w-0">
              <div class="text-xs font-extrabold text-emerald-900 truncate">Visual Match: ${visualMatchedIds.size} matching part${visualMatchedIds.size > 1 ? "s" : ""} found</div>
              <p class="text-[11px] text-emerald-700 truncate">Displayed at top of catalog under All Items</p>
            </div>
          </div>
          <button type="button" onclick="clearVisualSearchMatches()" class="text-xs font-bold text-gray-700 bg-white hover:bg-gray-100 border border-gray-300 px-3 py-1.5 rounded-lg shrink-0 shadow-2xs">✕ Clear Photo Search</button>
        </div>`;
        banner.classList.remove("hidden");
        return;
      }

      // 2. If ZERO catalog products matched, show photo preview & inline custom order form
      const safePreview = sanitizeImageUrl(visualSearchPreviewDataUrl);
      if (!safePreview) {
        banner.classList.add("hidden");
        banner.innerHTML = "";
        return;
      }

      const saved = getSavedCustomerDetails() || {};
      let rawSaved = {};
      try { rawSaved = JSON.parse(localStorage.getItem("gbs_last_customer") || "{}") || {}; } catch(e) {}
      const prefillName = saved.customer_name || rawSaved.customer_name || "";
      const prefillPhone = saved.mobile_number || rawSaved.mobile_number || "";
      const prefillShop = saved.shop_name_or_number || rawSaved.shop_name_or_number || "";
      const prefillArea = saved.area_locality || rawSaved.area_locality || "";
      const prefillPin = saved.pin_code || rawSaved.pin_code || "";

      banner.innerHTML = `<div class="bg-white rounded-2xl p-4 border-2 border-amber-400 space-y-3.5 shadow-md">
        <div class="flex items-start justify-between gap-2 border-b pb-2.5">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5">
              <span class="text-amber-700 font-extrabold text-xs uppercase tracking-wide">📦 Custom Part Order</span>
              <span class="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full">Photo Search</span>
            </div>
            <h3 class="text-sm font-extrabold text-gray-900 mt-0.5">Online Catalog Me Part Nahi Mila?</h3>
            <p class="text-[11px] text-gray-600">Hum sabhi bikes ke parts order par mangwa kar dete hain. Niche details bharein:</p>
          </div>
          <button type="button" onclick="clearVisualSearchPreview()" aria-label="Close custom order form" class="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs font-bold flex items-center justify-center shrink-0">✕</button>
        </div>

        <div class="flex flex-col sm:flex-row items-center sm:items-start gap-3 bg-gray-50 border border-gray-200 rounded-xl p-3">
          <button type="button" onclick="openVisualPreviewLightbox()" title="Click to enlarge photo" class="w-24 h-24 shrink-0 aspect-square rounded-xl overflow-hidden bg-black/5 border border-gray-300 hover:opacity-90 relative group">
            <img src="${escapeHtml(safePreview)}" alt="Uploaded part photo" class="w-full h-full object-cover" onerror="handleImgError(this)" />
            <span class="absolute bottom-1 right-1 bg-black/60 text-white text-[9px] px-1.5 py-0.5 rounded font-bold">Zoom 🔍</span>
          </button>
          <div class="text-xs text-gray-600 space-y-1.5 text-center sm:text-left flex-1 min-w-0">
            <div class="font-bold text-gray-900 text-xs">📷 Uploaded Part Photo</div>
            <p class="text-[11px] leading-relaxed">Ye photo aapke order ke sath WhatsApp par verify hogi. Agar scan me part miss hua ho to aap dobara scan try kar sakte hain:</p>
            <div class="pt-1 flex flex-wrap gap-2 justify-center sm:justify-start">
              <button type="button" onclick="retryVisualSearchFromSavedPreview()" class="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 px-2.5 py-1 rounded-lg transition-colors">
                🔄 Try Scan Again
              </button>
              <button type="button" onclick="openVisualPreviewLightbox()" class="inline-flex items-center gap-1 text-[11px] font-bold text-gray-700 bg-white hover:bg-gray-100 border border-gray-300 px-2.5 py-1 rounded-lg transition-colors">
                🔍 Enlarge Photo
              </button>
            </div>
          </div>
        </div>

        <form onsubmit="submitCustomPhotoOrder(event)" class="space-y-2.5">
          <div>
            <label class="block text-[11px] font-bold text-gray-700 mb-1">Part Name *</label>
            <input id="customPartName" type="text" required placeholder="e.g. Coupling Rubber, Spark Plug Cap, Brake Shoe" class="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-amber-500" />
          </div>

          <div>
            <label class="block text-[11px] font-bold text-gray-700 mb-1">Bike Name &amp; Model *</label>
            <input id="customBikeModel" type="text" required placeholder="e.g. Hero Super Splendor BS6 (2022)" class="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-amber-500" />
          </div>

          <div>
            <label class="block text-[11px] font-bold text-gray-700 mb-1">Part Details / Quantity (Optional)</label>
            <textarea id="customPartDetails" rows="2" placeholder="e.g. 2 pcs, original brand only, red silicone, right side" class="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-amber-500 resize-none"></textarea>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label class="block text-[11px] font-bold text-gray-700 mb-1">Customer Name *</label>
              <input id="customCustName" type="text" required value="${escapeHtml(prefillName)}" placeholder="Your Name" class="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-amber-500" />
            </div>
            <div>
              <label class="block text-[11px] font-bold text-gray-700 mb-1">Mobile Number *</label>
              <input id="customCustPhone" type="tel" required value="${escapeHtml(prefillPhone)}" placeholder="10-digit Mobile" class="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-amber-500" />
            </div>
          </div>

          <!-- Address Fields: Shop/House No., Area/Estate, PIN Code (Required) -->
          <div class="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-2">
            <div class="text-[11px] font-black text-gray-900 flex items-center gap-1.5">
              <span>📍 Delivery / Workshop Address</span>
              <span class="text-[10px] text-amber-700 font-semibold">(Required to prevent fake inquiries)</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div class="sm:col-span-2">
                <label class="block text-[11px] font-bold text-gray-700 mb-1">Shop / House No. *</label>
                <input id="customShopHouse" type="text" required value="${escapeHtml(prefillShop)}" placeholder="Shop #, House # or Workshop Name" class="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-amber-500" />
              </div>
              <div>
                <label class="block text-[11px] font-bold text-gray-700 mb-1">PIN Code * (6 Digits)</label>
                <input id="customPinCode" type="text" inputmode="numeric" maxlength="6" pattern="[1-9][0-9]{5}" required value="${escapeHtml(prefillPin)}" placeholder="6-digit PIN" class="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-amber-500" />
              </div>
            </div>
            <div>
              <label class="block text-[11px] font-bold text-gray-700 mb-1">Area / Estate / Locality *</label>
              <input id="customAreaLocality" type="text" required value="${escapeHtml(prefillArea)}" placeholder="Market, Sector, Road or Industrial Area" class="w-full bg-white border border-gray-300 rounded-xl px-3 py-2 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-amber-500" />
            </div>
          </div>

          <p id="customOrderErr" class="hidden text-xs text-red-600 font-bold"></p>

          <button id="customOrderSubmitBtn" type="submit" class="w-full bg-green-600 hover:bg-green-700 text-white font-extrabold text-xs py-3 rounded-xl shadow transition-transform active:scale-95 flex items-center justify-center gap-2">
            💬 Place Custom Order on WhatsApp
          </button>
          <p class="text-[10px] text-gray-500 text-center">💡 WhatsApp open hone par selected photo chat mein zaroor bhejein.</p>
        </form>
      </div>`;
      banner.classList.remove("hidden");
    }

    async function submitCustomPhotoOrder(e) {
      if (e && e.preventDefault) e.preventDefault();
      const errEl = document.getElementById("customOrderErr");
      const submitBtn = document.getElementById("customOrderSubmitBtn");
      if (errEl) { errEl.classList.add("hidden"); errEl.textContent = ""; }

      const partName = (document.getElementById("customPartName")?.value || "").trim();
      const bikeModel = (document.getElementById("customBikeModel")?.value || "").trim();
      const partDetails = (document.getElementById("customPartDetails")?.value || "").trim();
      const customerName = (document.getElementById("customCustName")?.value || "").trim();
      const rawMobile = (document.getElementById("customCustPhone")?.value || "").trim();
      const mobileNumber = normalizeIndianMobile(rawMobile);

      const shopHouse = (document.getElementById("customShopHouse")?.value || "").trim();
      const areaLocality = (document.getElementById("customAreaLocality")?.value || "").trim();
      const pinCode = (document.getElementById("customPinCode")?.value || "").trim().replace(/\s+/g, "");

      if (!partName) {
        if (errEl) { errEl.textContent = "Please enter Part Name."; errEl.classList.remove("hidden"); }
        return;
      }
      if (!bikeModel) {
        if (errEl) { errEl.textContent = "Please enter Bike Name & Model."; errEl.classList.remove("hidden"); }
        return;
      }
      if (!customerName) {
        if (errEl) { errEl.textContent = "Please enter Customer Name."; errEl.classList.remove("hidden"); }
        return;
      }
      if (!isValidIndianMobile(mobileNumber)) {
        if (errEl) { errEl.textContent = "Please enter a valid 10-digit mobile number (e.g. 9876543210)."; errEl.classList.remove("hidden"); }
        return;
      }
      if (!shopHouse) {
        if (errEl) { errEl.textContent = "Please enter Shop / House No."; errEl.classList.remove("hidden"); }
        return;
      }
      if (!areaLocality) {
        if (errEl) { errEl.textContent = "Please enter Area / Estate / Locality."; errEl.classList.remove("hidden"); }
        return;
      }
      if (!/^[1-9][0-9]{5}$/.test(pinCode)) {
        if (errEl) { errEl.textContent = "Please enter a valid 6-digit Indian PIN code (e.g. 121001)."; errEl.classList.remove("hidden"); }
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Saving Custom Order...";
      }

      const fullAddress = `${shopHouse}, ${areaLocality}, PIN: ${pinCode}`;

      saveLastCustomerDetails({
        customer_name: customerName,
        mobile_number: mobileNumber,
        shop_name_or_number: shopHouse,
        full_address: fullAddress,
        area_locality: areaLocality,
        pin_code: pinCode
      });

      const customItems = [{
        id: "custom-photo-" + Date.now(),
        code: "#CUSTOM",
        name: `Custom Part: ${partName}`,
        spec: `Bike: ${bikeModel}${partDetails ? " | " + partDetails : ""}`,
        qty: 1,
        rate: 1,
        price: 1,
        subtotal: 1,
        image_url: visualSearchPreviewDataUrl || "",
        custom: true
      }];

      if (sb) {
        try {
          await sb.from("customers").upsert({
            customer_name: customerName,
            mobile_number: mobileNumber,
            shop_name_or_number: shopHouse,
            full_address: fullAddress,
            area_locality: areaLocality,
            pin_code: pinCode
          }, { onConflict: "mobile_number" });
        } catch (err) {
          console.warn("Customer upsert warning:", err);
        }

        try {
          const { error: orderErr } = await sb.from("customer_orders").insert({
            customer_name: customerName,
            mobile_number: mobileNumber,
            shop_name_or_number: shopHouse,
            full_address: fullAddress,
            area_locality: areaLocality,
            pin_code: pinCode,
            items: customItems,
            total_amount: 1
          });
          if (orderErr) {
            console.warn("Custom order insert warning:", orderErr);
          }
        } catch (err) {
          console.warn("Custom order insert exception:", err);
        }
      }

      const waLines = [
        "🛵 *GHUMO BIKE STORE — CUSTOM PART ORDER*",
        "--------------------------------",
        `📦 *Part Name:* ${partName}`,
        `🏍️ *Bike & Model:* ${bikeModel}`,
        partDetails ? `📝 *Details / Qty:* ${partDetails}` : null,
        `👤 *Customer:* ${customerName}`,
        `📞 *Mobile:* ${mobileNumber}`,
        `🏠 *Shop/House No.:* ${shopHouse}`,
        `📍 *Area/Estate:* ${areaLocality}`,
        `📮 *PIN Code:* ${pinCode}`,
        "--------------------------------",
        "📷 *Note:* Main is message ke sath part ki photo attach karke bhej raha hu. Kripya iska exact rate aur availability batayein!"
      ].filter(Boolean);

      const waText = waLines.join("\n");
      const waUrl = `https://wa.me/91${WA_NUM}?text=${encodeURIComponent(waText)}`;

      showToast("Order Placed Successfully! ✓", 3500);
      openWhatsAppUrl(waUrl);

      const banner = document.getElementById("visualSearchBanner");
      if (banner) {
        banner.innerHTML = `<div class="bg-white rounded-2xl p-5 border-2 border-emerald-500 shadow-md text-center space-y-3.5">
          <div class="flex justify-between items-center border-b pb-2">
            <span class="text-xs font-black text-emerald-800">✅ Custom Order Submitted</span>
            <button type="button" onclick="clearVisualSearchPreview()" aria-label="Close" class="w-6 h-6 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs font-bold flex items-center justify-center">✕</button>
          </div>
          <div class="relative w-16 h-16 mx-auto flex items-center justify-center">
            <span class="absolute inset-0 rounded-full bg-emerald-100 animate-ping opacity-60"></span>
            <div class="relative w-16 h-16 rounded-full bg-gradient-to-tr from-emerald-500 to-green-600 text-white flex items-center justify-center shadow-lg">
              <svg class="w-9 h-9" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
          </div>
          <div class="space-y-1">
            <h3 class="text-base font-black text-gray-900">Order Placed Successfully!</h3>
            <p class="text-xs text-emerald-700 font-bold">Aapka custom photo order WhatsApp par verify ho raha hai.</p>
            <p class="text-[11px] text-gray-500">WhatsApp open hone par photo chat mein zaroor attach karein.</p>
          </div>
          <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" class="w-full bg-green-600 hover:bg-green-700 text-white font-extrabold text-xs py-3 rounded-xl shadow transition-transform active:scale-95 flex items-center justify-center gap-2">
            💬 Open WhatsApp Chat →
          </a>
          <div class="flex items-center gap-2 pt-0.5">
            <button type="button" onclick="toggleCustomSuccessDetails()" id="toggleCustomDetailsBtn" class="flex-1 bg-gray-100 hover:bg-gray-200 border border-gray-300 text-gray-800 font-extrabold text-xs py-2.5 rounded-xl flex items-center justify-center gap-1.5 transition-colors">
              <span id="toggleCustomDetailsLabel">📋 View Details</span>
              <span id="toggleCustomDetailsArrow">▼</span>
            </button>
            <button type="button" onclick="clearVisualSearchPreview()" class="flex-1 bg-gray-900 hover:bg-black text-white font-extrabold text-xs py-2.5 rounded-xl transition-colors">
              ✕ Done
            </button>
          </div>
          <div id="customSuccessDetailsPanel" class="hidden text-left bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-2 text-xs transition-all duration-200">
            <div class="border-b pb-1.5 space-y-0.5">
              <div class="text-[10px] font-black text-gray-500 uppercase tracking-wider">Part &amp; Bike</div>
              <div class="font-bold text-gray-900">📦 ${escapeHtml(partName)}</div>
              <div class="text-gray-700">🏍️ ${escapeHtml(bikeModel)}</div>
              ${partDetails ? `<div class="text-gray-500 text-[11px]">📝 ${escapeHtml(partDetails)}</div>` : ""}
            </div>
            <div class="space-y-0.5">
              <div class="text-[10px] font-black text-gray-500 uppercase tracking-wider">Customer &amp; Delivery</div>
              <div class="font-bold text-gray-900">${escapeHtml(customerName)} • <span class="text-emerald-700">${escapeHtml(mobileNumber)}</span></div>
              <div class="text-gray-600 text-[11px]">${escapeHtml(fullAddress)}</div>
            </div>
          </div>
        </div>`;
      }
    }

    function toggleCustomSuccessDetails() {
      const panel = document.getElementById("customSuccessDetailsPanel");
      const arrow = document.getElementById("toggleCustomDetailsArrow");
      const label = document.getElementById("toggleCustomDetailsLabel");
      if (!panel) return;
      const isHidden = panel.classList.contains("hidden");
      if (isHidden) {
        panel.classList.remove("hidden");
        if (arrow) arrow.textContent = "▲";
        if (label) label.textContent = "📋 Hide Details";
      } else {
        panel.classList.add("hidden");
        if (arrow) arrow.textContent = "▼";
        if (label) label.textContent = "📋 View Details";
      }
    }

    function openVisualPreviewLightbox() {
      const safe = sanitizeImageUrl(visualSearchPreviewDataUrl);
      if (!safe) return;
      openPhotoLightboxUrl(safe, "Selected Part Photo", "Attach this photo in WhatsApp chat for rate & availability");
    }

    async function prepareVisualSearchImage(file) {
      if (typeof cropImageToSquareJpeg === "function") {
        return await cropImageToSquareJpeg(file, 480, 0.8);
      }
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("File read failed"));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error("Image decode failed"));
          img.onload = () => {
            const side = Math.min(img.width, img.height);
            const sx = (img.width - side) / 2;
            const sy = (img.height - side) / 2;
            const targetSize = Math.max(1, Math.min(480, side));
            const canvas = document.createElement("canvas");
            canvas.width = targetSize;
            canvas.height = targetSize;
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, targetSize, targetSize);
            ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);
            const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
            resolve({ dataUrl });
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    }

    let visualProgressRafId = null;
    let visualProgressTimer = null;
    let currentScanSessionId = 0;
    let activeScanAbortController = null;

    function stopVisualProgressBar() {
      if (visualProgressRafId) {
        if (typeof cancelAnimationFrame === "function") {
          cancelAnimationFrame(visualProgressRafId);
        }
        visualProgressRafId = null;
      }
      if (visualProgressTimer) {
        clearInterval(visualProgressTimer);
        visualProgressTimer = null;
      }
    }

    function startVisualProgressBar(attemptNum = 1, durationMs = 10000) {
      stopVisualProgressBar();
      const banner = document.getElementById("visualSearchBanner");
      if (!banner) return;

      const isRetry = attemptNum > 1;
      const statusTitle = isRetry ? "Scanning again (Attempt 2 of 2)..." : "Scanning catalog (Attempt 1 of 2)...";
      const statusSubtitle = isRetry ? "Refining shape matching for spare part..." : "Matching photo with motorcycle spare parts...";
      const initialSec = Math.ceil(durationMs / 1000);

      banner.innerHTML = `<div class="bg-white rounded-2xl p-5 text-center border-2 border-emerald-500 shadow-md space-y-3">
        <div class="relative w-14 h-14 mx-auto flex items-center justify-center">
          <span class="absolute inset-0 rounded-full bg-emerald-500/20 animate-ping"></span>
          <span class="absolute inset-1 rounded-full border-2 border-dashed border-emerald-500/70 animate-spin" style="animation-duration: 2.5s;"></span>
          <div class="relative w-10 h-10 rounded-full bg-emerald-50 border border-emerald-300 flex items-center justify-center text-lg shadow-2xs">
            <span id="visualStatusIcon" class="inline-block animate-pulse">${isRetry ? "🔄" : "🔍"}</span>
          </div>
        </div>
        <div class="space-y-0.5">
          <div id="visualStatusTitle" class="text-xs font-black text-gray-900">${statusTitle}</div>
          <p id="visualStatusSubtitle" class="text-[11px] text-gray-600">${statusSubtitle}</p>
        </div>

        <!-- True 10-Second Linear Green Progress Bar with Countdown -->
        <div class="w-full max-w-xs mx-auto space-y-1">
          <div class="flex items-center justify-between text-[11px] font-bold px-1 text-emerald-900">
            <span id="visualStatusLabel">${isRetry ? "Attempt 2/2" : "AI Photo Scan (10s)"}</span>
            <span id="visualProgressPct" class="font-mono text-emerald-700">0% (${initialSec}s left)</span>
          </div>
          <div class="w-full h-2.5 bg-gray-200 rounded-full overflow-hidden p-0.5 border border-emerald-200 shadow-inner">
            <div id="visualProgressBar" class="h-full bg-gradient-to-r from-emerald-500 via-green-500 to-emerald-600 rounded-full" style="width: 0%; transition: width 0.08s linear;"></div>
          </div>
        </div>
        <p class="text-[10px] text-gray-500">⚡ 10s linear shape &amp; geometry scan</p>
      </div>`;
      banner.classList.remove("hidden");

      const startTime = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();

      function updateFrame(timestamp) {
        const now = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
        const elapsed = now - startTime;
        const ratio = Math.min(1, Math.max(0, elapsed / durationMs));
        const pct = Math.min(100, Math.floor(ratio * 100));
        const remainingSec = Math.max(0, Math.ceil((durationMs - elapsed) / 1000));

        const bar = document.getElementById("visualProgressBar");
        const pctEl = document.getElementById("visualProgressPct");

        if (bar) bar.style.width = pct + "%";
        if (pctEl) pctEl.textContent = `${pct}% (${remainingSec}s left)`;

        if (elapsed < durationMs) {
          if (typeof requestAnimationFrame === "function") {
            visualProgressRafId = requestAnimationFrame(updateFrame);
          }
        } else {
          if (bar) bar.style.width = "100%";
          if (pctEl) pctEl.textContent = "100% (0s left)";
          stopVisualProgressBar();
        }
      }

      if (typeof requestAnimationFrame === "function") {
        visualProgressRafId = requestAnimationFrame(updateFrame);
      } else {
        visualProgressTimer = setInterval(() => {
          updateFrame();
        }, 50);
      }
    }

    function updateVisualScanStatus(statusTitle, statusSubtitle, statusLabel, icon) {
      const titleEl = document.getElementById("visualStatusTitle");
      const subEl = document.getElementById("visualStatusSubtitle");
      const labelEl = document.getElementById("visualStatusLabel");
      const iconEl = document.getElementById("visualStatusIcon");
      if (titleEl) titleEl.textContent = statusTitle;
      if (subEl) subEl.textContent = statusSubtitle;
      if (labelEl) labelEl.textContent = statusLabel;
      if (iconEl) iconEl.textContent = icon || "🔄";
    }

    async function invokeVisualSearchWithTimeout(dataUrl, catalog, timeoutMs = 6800, abortSignal = null) {
      if (!sb || !sb.functions) return null;
      const base64Data = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;

      const timeoutPromise = new Promise(resolve => {
        const t = setTimeout(() => resolve({ timeout: true }), timeoutMs);
        if (abortSignal) {
          abortSignal.addEventListener("abort", () => {
            clearTimeout(t);
            resolve({ aborted: true });
          }, { once: true });
        }
      });

      const invokePromise = sb.functions.invoke("visual-search", {
        body: {
          imageBase64: base64Data,
          mimeType: "image/jpeg",
          catalog: catalog,
          image: dataUrl,
          products: catalog
        }
      }).then(res => {
        if (res.error) {
          console.warn("Visual search edge function error:", res.error);
          return null;
        }
        return res.data;
      }).catch(err => {
        console.warn("Visual search invoke failed:", err);
        return null;
      });

      const result = await Promise.race([invokePromise, timeoutPromise]);
      if (result && (result.timeout || result.aborted)) {
        return null;
      }
      return result;
    }

    function extractVisualMatches(responseData, visibleProducts) {
      let matchedIds = [];
      let detectedPartName = "";
      let keywordsList = [];

      if (responseData) {
        if (Array.isArray(responseData)) {
          matchedIds = responseData.map(item => (item && typeof item === "object") ? String(item.id ?? item.product_id ?? item.productId ?? "") : String(item));
        } else if (typeof responseData === "object") {
          const list = responseData.matchedIds || responseData.matched_ids || responseData.matches || responseData.ids || responseData.results || responseData.products || responseData.items;
          if (Array.isArray(list)) {
            matchedIds = list.map(item => (item && typeof item === "object") ? String(item.id ?? item.product_id ?? item.productId ?? "") : String(item));
          } else if (responseData.id || responseData.matched_id || responseData.productId) {
            matchedIds = [String(responseData.id || responseData.matched_id || responseData.productId)];
          }

          if (typeof responseData.partName === "string" && responseData.partName.trim()) {
            detectedPartName = responseData.partName.trim();
          } else if (typeof responseData.part_name === "string" && responseData.part_name.trim()) {
            detectedPartName = responseData.part_name.trim();
          } else if (typeof responseData.name === "string" && responseData.name.trim()) {
            detectedPartName = responseData.name.trim();
          }

          const rawKw = responseData.keywords || responseData.keyword || responseData.partName || responseData.part_name || responseData.query || responseData.label;
          if (Array.isArray(rawKw)) {
            keywordsList = rawKw.map(k => String(k || "").trim()).filter(Boolean);
          } else if (typeof rawKw === "string" && rawKw.trim()) {
            keywordsList = rawKw.split(/[\s,]+/).map(k => k.trim()).filter(Boolean);
          }
        }
      }

      // Filter matched IDs to ensure they exist in visibleProducts
      matchedIds = matchedIds.filter(id => id && visibleProducts.some(p => String(p.id) === String(id)));

      // If matchedIds is empty (first scan or repeat scan), fall back to matching partName and keywords against catalog items
      if (matchedIds.length === 0) {
        const fallbackQueries = [];
        if (detectedPartName) fallbackQueries.push(detectedPartName);
        if (keywordsList.length > 0) fallbackQueries.push(keywordsList.join(" "));
        if (detectedPartName && keywordsList.length > 0) fallbackQueries.push(`${detectedPartName} ${keywordsList.join(" ")}`);

        for (const queryStr of fallbackQueries) {
          if (!queryStr || !queryStr.trim()) continue;
          const scored = visibleProducts
            .map(item => ({ item, score: scoreItemMatch(item, queryStr) }))
            .filter(x => x.score > 0)
            .sort((a, b) => b.score - a.score);

          if (scored.length > 0) {
            matchedIds = scored.map(x => String(x.item.id));
            break;
          }
        }

        // If combined didn't match, test individual keywords
        if (matchedIds.length === 0 && keywordsList.length > 0) {
          for (const kw of keywordsList) {
            if (!kw || kw.length < 3) continue;
            const scored = visibleProducts
              .map(item => ({ item, score: scoreItemMatch(item, kw) }))
              .filter(x => x.score > 0)
              .sort((a, b) => b.score - a.score);

            if (scored.length > 0) {
              matchedIds = scored.map(x => String(x.item.id));
              break;
            }
          }
        }
      }

      return { matchedIds, detectedPartName, keywordsList };
    }

    async function runTwoAttemptVisualSearch(dataUrl) {
      // 1. Clean state reset on every scan
      currentScanSessionId++;
      const scanId = currentScanSessionId;

      if (activeScanAbortController) {
        try { activeScanAbortController.abort(); } catch (e) {}
        activeScanAbortController = null;
      }
      activeScanAbortController = new AbortController();
      const abortSignal = activeScanAbortController.signal;

      stopVisualProgressBar();
      visualMatchedIds = null;
      visualSearchPreviewDataUrl = dataUrl;

      const visibleProducts = (items || []).filter(p => p && p.visible !== false);
      const catalog = visibleProducts.map(p => ({
        id: String(p.id),
        serial_code: p.serial_code || p.code || "",
        category: p.category || "General",
        name: p.name || "",
        spec: p.spec || "",
        rate: Number(p.rate !== undefined ? p.rate : p.price) || 0,
        image_url: p.image_url || p.image || ""
      }));

      // Start true 10-second linear green progress bar (0% -> 100% over 10,000ms)
      startVisualProgressBar(1, 10000);
      showToast("Scanning catalog (10s)...", 3500);

      const bannerEl = document.getElementById("visualSearchBanner");
      if (bannerEl) bannerEl.scrollIntoView({ behavior: "smooth", block: "nearest" });

      const scanStartTime = Date.now();

      // ==========================================
      // ATTEMPT 1: Fast scan (~6.8s timeout)
      // ==========================================
      const resAttempt1 = await invokeVisualSearchWithTimeout(dataUrl, catalog, 6800, abortSignal);
      if (scanId !== currentScanSessionId) return;

      const matchResult1 = extractVisualMatches(resAttempt1, visibleProducts);

      if (matchResult1.matchedIds && matchResult1.matchedIds.length > 0) {
        stopVisualProgressBar();
        visualMatchedIds = new Set(matchResult1.matchedIds);
        visualSearchPreviewDataUrl = "";
        activeCat = "All Items";
        query = "";
        renderVisualSearchBanner();
        renderAll();
        showToast(`Found ${matchResult1.matchedIds.length} matching part${matchResult1.matchedIds.length > 1 ? "s" : ""}!`, 3200);

        const catalogBox = document.getElementById("catalogBox");
        if (catalogBox) catalogBox.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }

      // ==========================================
      // ATTEMPT 2: Automatic 2nd attempt ("Try again")
      // Update status card smoothly without resetting the 10s progress bar
      // ==========================================
      updateVisualScanStatus(
        "Scanning again (Attempt 2 of 2)...",
        "Refining shape matching for spare part...",
        "Attempt 2/2",
        "🔄"
      );
      showToast("1st scan found no match. Trying scan again...", 3000);

      const resAttempt2 = await invokeVisualSearchWithTimeout(dataUrl, catalog, 6800, abortSignal);
      if (scanId !== currentScanSessionId) return;

      let matchResult2 = extractVisualMatches(resAttempt2, visibleProducts);

      // If Attempt 2 has no direct match, check combining detected signals from Attempt 1
      if ((!matchResult2.matchedIds || matchResult2.matchedIds.length === 0) && matchResult1) {
        if (matchResult1.detectedPartName || (matchResult1.keywordsList && matchResult1.keywordsList.length > 0)) {
          matchResult2 = extractVisualMatches({
            partName: matchResult1.detectedPartName,
            keywords: matchResult1.keywordsList
          }, visibleProducts);
        }
      }

      if (matchResult2.matchedIds && matchResult2.matchedIds.length > 0) {
        stopVisualProgressBar();
        visualMatchedIds = new Set(matchResult2.matchedIds);
        visualSearchPreviewDataUrl = "";
        activeCat = "All Items";
        query = "";
        renderVisualSearchBanner();
        renderAll();
        showToast(`Found ${matchResult2.matchedIds.length} matching part${matchResult2.matchedIds.length > 1 ? "s" : ""} on 2nd attempt!`, 3200);

        const catalogBox = document.getElementById("catalogBox");
        if (catalogBox) catalogBox.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }

      // ==========================================
      // ZERO MATCHES AFTER BOTH ATTEMPTS:
      // Allow the 10s progress bar to smoothly reach 100%
      // before opening "Online Catalog Me Part Nahi Mila?" form
      // ==========================================
      const elapsedTotal = Date.now() - scanStartTime;
      if (elapsedTotal < 10000) {
        await new Promise(r => setTimeout(r, Math.min(10000 - elapsedTotal, 4000)));
      }
      if (scanId !== currentScanSessionId) return;

      stopVisualProgressBar();
      visualMatchedIds = null;
      visualSearchPreviewDataUrl = dataUrl;
      renderVisualSearchBanner();
      renderAll();
      showToast("Online catalog me part nahi mila. Niche custom order form bharein!", 4000);

      if (bannerEl) bannerEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    async function retryVisualSearchFromSavedPreview() {
      if (!visualSearchPreviewDataUrl) {
        showToast("No photo uploaded yet. Please choose a photo.", 3000, true);
        return;
      }
      showToast("Retrying photo scan...", 2500);
      await runTwoAttemptVisualSearch(visualSearchPreviewDataUrl);
    }

    async function handleVisualSearch(e) {
      resetCameraBtn();
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;

      const errMsg = validateImageFile(file);
      if (errMsg) {
        showToast(errMsg, 3000, true);
        return;
      }

      // Automatically set activeCat = "All Items" and clear any text query
      activeCat = "All Items";
      query = "";
      const searchInput = document.getElementById("searchInput");
      if (searchInput) searchInput.value = "";
      hideSuggestions();

      let dataUrl = "";
      try {
        const prepared = await prepareVisualSearchImage(file);
        dataUrl = sanitizeImageUrl(prepared.dataUrl);
        if (!dataUrl) throw new Error("Could not process image");
      } catch (err) {
        showToast("Could not load selected image", 2600, true);
        stopVisualProgressBar();
        const banner = document.getElementById("visualSearchBanner");
        if (banner) { banner.classList.add("hidden"); banner.innerHTML = ""; }
        return;
      }

      await runTwoAttemptVisualSearch(dataUrl);
    }

    window.retryVisualSearchFromSavedPreview = retryVisualSearchFromSavedPreview;
    window.clearVisualSearchMatches = clearVisualSearchMatches;
    window.clearVisualSearchPreview = clearVisualSearchPreview;
    window.submitCustomPhotoOrder = submitCustomPhotoOrder;
    window.toggleCustomSuccessDetails = toggleCustomSuccessDetails;
    window.openVisualPreviewLightbox = openVisualPreviewLightbox;

    // PRODUCT PHOTO ZOOM LIGHTBOX & BROKEN IMAGE FALLBACK
    function handleImgError(imgEl) {
      if (!imgEl || imgEl.dataset.fallbackApplied === "1") return;
      imgEl.dataset.fallbackApplied = "1";
      const parent = imgEl.parentElement;
      if (!parent) return;
      parent.innerHTML = `<div class="w-full h-full bg-gray-100 flex items-center justify-center text-gray-400" aria-label="Image unavailable">
        <svg class="w-7 h-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </div>`;
    }

    let activeLightboxProductId = null;
    let activeLightboxSlide = 0;
    let lightboxPhotos = [];
    let isLightboxZoomed = false;

    // Interactive Full-Screen Zoom & Pan State (1x to 3x)
    let lbScale = 1;
    let lbPanX = 0;
    let lbPanY = 0;
    let lbTouchMode = "none"; // "none" | "drag" | "pinch" | "swipe"
    let lbPinchStartDist = 0;
    let lbPinchStartScale = 1;
    let lbPinchStartPanX = 0;
    let lbPinchStartPanY = 0;
    let lbPinchMidX = 0;
    let lbPinchMidY = 0;
    let lbTouchStartX = 0;
    let lbTouchStartY = 0;
    let lbTouchLastX = 0;
    let lbTouchLastY = 0;
    let lbLastTapTime = 0;
    let lbLastTapX = 0;
    let lbLastTapY = 0;
    let lbMouseIsDown = false;
    let lbMouseStartX = 0;
    let lbMouseStartY = 0;

    function clampLightboxPan() {
      if (lbScale <= 1.02) {
        lbScale = 1;
        lbPanX = 0;
        lbPanY = 0;
        return;
      }
      const container = document.getElementById("lightboxViewerContainer");
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const maxPanX = Math.max(0, (rect.width * (lbScale - 1)) / 1.6);
      const maxPanY = Math.max(0, (rect.height * (lbScale - 1)) / 1.6);
      lbPanX = Math.max(-maxPanX, Math.min(maxPanX, lbPanX));
      lbPanY = Math.max(-maxPanY, Math.min(maxPanY, lbPanY));
    }

    function updateLightboxTransform(animate = false) {
      const wrap = document.getElementById("lightboxZoomWrap");
      const zoomIcon = document.getElementById("lightboxZoomIcon");
      const resetBadge = document.getElementById("lightboxZoomResetBadge");
      const badgeText = document.getElementById("lightboxZoomBadgeText");
      const prevBtn = document.getElementById("lightboxPrevBtn");
      const nextBtn = document.getElementById("lightboxNextBtn");
      const dotsWrap = document.getElementById("lightboxDotsWrap");
      const overlay = document.getElementById("lightboxDetailsOverlay");

      if (!wrap) return;

      clampLightboxPan();

      if (animate) {
        wrap.style.transition = "transform 0.22s cubic-bezier(0.2, 0.9, 0.4, 1)";
      } else {
        wrap.style.transition = "none";
      }

      wrap.style.transform = `translate3d(${lbPanX}px, ${lbPanY}px, 0px) scale(${lbScale})`;

      const isZoomed = lbScale > 1.05;
      isLightboxZoomed = isZoomed;

      if (isZoomed) {
        wrap.classList.remove("cursor-zoom-in");
        wrap.classList.add("cursor-grab");
        if (zoomIcon) zoomIcon.textContent = "🔍−";
        if (resetBadge) {
          resetBadge.classList.remove("hidden");
          if (badgeText) badgeText.textContent = `${lbScale.toFixed(1)}x (Reset)`;
        }
        if (overlay && !overlay.classList.contains("hidden")) {
          overlay.dataset.wasOpenBeforeZoom = "1";
          overlay.classList.add("hidden");
        }
        if (prevBtn) prevBtn.classList.add("hidden");
        if (nextBtn) nextBtn.classList.add("hidden");
        if (dotsWrap) dotsWrap.classList.add("hidden");
      } else {
        wrap.classList.remove("cursor-grab", "active:cursor-grabbing");
        wrap.classList.add("cursor-zoom-in");
        if (zoomIcon) zoomIcon.textContent = "🔍+";
        if (resetBadge) resetBadge.classList.add("hidden");
        if (overlay && overlay.dataset.wasOpenBeforeZoom === "1") {
          delete overlay.dataset.wasOpenBeforeZoom;
          overlay.classList.remove("hidden");
        }
        if (lightboxPhotos.length > 1) {
          if (prevBtn) prevBtn.classList.remove("hidden");
          if (nextBtn) nextBtn.classList.remove("hidden");
          if (dotsWrap) dotsWrap.classList.remove("hidden");
        }
      }
    }

    function resetLightboxZoom(animate = true) {
      lbScale = 1;
      lbPanX = 0;
      lbPanY = 0;
      isLightboxZoomed = false;
      updateLightboxTransform(animate);
    }

    function toggleLightboxZoom() {
      if (lbScale > 1.05) {
        resetLightboxZoom(true);
      } else {
        lbScale = 2.2;
        lbPanX = 0;
        lbPanY = 0;
        updateLightboxTransform(true);
      }
    }

    function toggleLightboxZoomAt(tapX, tapY) {
      if (lbScale > 1.05) {
        resetLightboxZoom(true);
      } else {
        const container = document.getElementById("lightboxViewerContainer");
        const rect = container ? container.getBoundingClientRect() : { width: 300, height: 300, left: 0, top: 0 };
        const relX = tapX - rect.left - rect.width / 2;
        const relY = tapY - rect.top - rect.height / 2;
        lbScale = 2.2;
        lbPanX = -relX * 0.65;
        lbPanY = -relY * 0.65;
        updateLightboxTransform(true);
      }
    }

    function handleLbTouchStart(e) {
      if (!e.touches) return;
      if (e.cancelable) e.preventDefault();

      if (e.touches.length >= 2) {
        lbTouchMode = "pinch";
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        lbPinchStartDist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
        lbPinchStartScale = lbScale;
        lbPinchStartPanX = lbPanX;
        lbPinchStartPanY = lbPanY;
        lbPinchMidX = (t0.clientX + t1.clientX) / 2;
        lbPinchMidY = (t0.clientY + t1.clientY) / 2;
      } else if (e.touches.length === 1) {
        const t = e.touches[0];
        lbTouchStartX = t.clientX;
        lbTouchStartY = t.clientY;
        lbTouchLastX = t.clientX;
        lbTouchLastY = t.clientY;
        lbTouchMode = lbScale > 1.05 ? "pan" : "swipe";
      }
    }

    function handleLbTouchMove(e) {
      if (!e.touches) return;
      if (e.cancelable) e.preventDefault();

      if (e.touches.length >= 2) {
        const t0 = e.touches[0];
        const t1 = e.touches[1];
        const curDist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);

        // Seamless transition to pinch if second finger touched down during swipe/pan
        if (lbTouchMode !== "pinch" || lbPinchStartDist <= 0) {
          lbTouchMode = "pinch";
          lbPinchStartDist = curDist;
          lbPinchStartScale = lbScale;
          lbPinchStartPanX = lbPanX;
          lbPinchStartPanY = lbPanY;
          lbPinchMidX = (t0.clientX + t1.clientX) / 2;
          lbPinchMidY = (t0.clientY + t1.clientY) / 2;
          return;
        }

        if (lbPinchStartDist > 0) {
          const ratio = curDist / lbPinchStartDist;
          lbScale = Math.max(1, Math.min(3.0, lbPinchStartScale * ratio));
          const curMidX = (t0.clientX + t1.clientX) / 2;
          const curMidY = (t0.clientY + t1.clientY) / 2;
          lbPanX = lbPinchStartPanX + (curMidX - lbPinchMidX);
          lbPanY = lbPinchStartPanY + (curMidY - lbPinchMidY);
          updateLightboxTransform(false);
        }
      } else if (e.touches.length === 1 && (lbTouchMode === "pan" || lbTouchMode === "drag" || lbScale > 1.05)) {
        const t = e.touches[0];
        const dx = t.clientX - lbTouchLastX;
        const dy = t.clientY - lbTouchLastY;
        lbTouchLastX = t.clientX;
        lbTouchLastY = t.clientY;
        lbPanX += dx;
        lbPanY += dy;
        updateLightboxTransform(false);
      }
    }

    function handleLbTouchEnd(e) {
      if (e.touches && e.touches.length === 1) {
        // One finger still touching down after 2-finger pinch - smoothly continue pan
        const t = e.touches[0];
        lbTouchLastX = t.clientX;
        lbTouchLastY = t.clientY;
        lbTouchStartX = t.clientX;
        lbTouchStartY = t.clientY;
        lbTouchMode = lbScale > 1.05 ? "pan" : "swipe";
        if (lbScale > 1.05) {
          updateLightboxTransform(true);
        }
        return;
      }

      if (lbTouchMode === "pinch") {
        lbTouchMode = "none";
        lbPinchStartDist = 0;
        if (lbScale < 1.08) {
          resetLightboxZoom(true);
        } else if (lbScale > 3.0) {
          lbScale = 3.0;
          updateLightboxTransform(true);
        } else {
          updateLightboxTransform(true);
        }
        return;
      }

      if (lbTouchMode === "pan" || lbTouchMode === "drag") {
        lbTouchMode = "none";
        if (lbScale < 1.08) {
          resetLightboxZoom(true);
        } else {
          updateLightboxTransform(true);
        }
        return;
      }

      if (lbTouchMode === "swipe") {
        const now = Date.now();
        const t = e.changedTouches ? e.changedTouches[0] : null;
        if (t) {
          const diffX = t.clientX - lbTouchStartX;
          const diffY = t.clientY - lbTouchStartY;
          const isStationary = Math.abs(diffX) < 16 && Math.abs(diffY) < 16;

          if (isStationary) {
            // Check double-tap zoom (toggle between 1x and 2.2x)
            if (now - lbLastTapTime < 320 && Math.hypot(t.clientX - lbLastTapX, t.clientY - lbLastTapY) < 35) {
              lbLastTapTime = 0;
              toggleLightboxZoomAt(t.clientX, t.clientY);
              lbTouchMode = "none";
              return;
            } else {
              lbLastTapTime = now;
              lbLastTapX = t.clientX;
              lbLastTapY = t.clientY;
            }
          } else if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 35) {
            // Horizontal swipe to slide photos when scale === 1
            if (diffX < 0) {
              slideLightboxPhoto(1);
            } else {
              slideLightboxPhoto(-1);
            }
          }
        }
        lbTouchMode = "none";
      }
    }

    function setupLightboxTouchListeners() {
      const viewer = document.getElementById("lightboxViewerContainer");
      if (!viewer) return;

      if (viewer.dataset.touchBound !== "1") {
        viewer.dataset.touchBound = "1";
        viewer.addEventListener("touchstart", handleLbTouchStart, { passive: false });
        viewer.addEventListener("touchmove", handleLbTouchMove, { passive: false });
        viewer.addEventListener("touchend", handleLbTouchEnd, { passive: false });
        viewer.addEventListener("touchcancel", handleLbTouchEnd, { passive: false });
      }
    }

    function handleLbMouseDown(e) {
      if (lbScale > 1.05) {
        lbMouseIsDown = true;
        lbMouseStartX = e.clientX;
        lbMouseStartY = e.clientY;
        const wrap = document.getElementById("lightboxZoomWrap");
        if (wrap) wrap.classList.add("cursor-grabbing");
      }
    }

    function handleLbMouseMove(e) {
      if (lbMouseIsDown && lbScale > 1.05) {
        const dx = e.clientX - lbMouseStartX;
        const dy = e.clientY - lbMouseStartY;
        lbMouseStartX = e.clientX;
        lbMouseStartY = e.clientY;
        lbPanX += dx;
        lbPanY += dy;
        updateLightboxTransform(false);
      }
    }

    function handleLbMouseUp() {
      if (lbMouseIsDown) {
        lbMouseIsDown = false;
        const wrap = document.getElementById("lightboxZoomWrap");
        if (wrap) wrap.classList.remove("cursor-grabbing");
        updateLightboxTransform(true);
      }
    }

    function handleLbWheel(e) {
      if (e.cancelable) e.preventDefault();
      const delta = e.deltaY;
      const factor = delta < 0 ? 1.15 : 0.88;
      lbScale = Math.max(1, Math.min(3.2, lbScale * factor));
      if (lbScale <= 1.04) {
        resetLightboxZoom(true);
      } else {
        updateLightboxTransform(true);
      }
    }

    function handleLbDblClick(e) {
      toggleLightboxZoomAt(e.clientX, e.clientY);
    }

    function toggleLightboxDetails(forceState) {
      const overlay = document.getElementById("lightboxDetailsOverlay");
      if (!overlay) return;
      const currentState = !overlay.classList.contains("hidden");
      const nextState = typeof forceState === "boolean" ? forceState : !currentState;

      if (nextState) {
        overlay.classList.remove("hidden");
        overlay.dataset.userOpened = "1";
        updateLightboxDetailsBtnLabel(true);
      } else {
        overlay.classList.add("hidden");
        overlay.removeAttribute("data-user-opened");
        updateLightboxDetailsBtnLabel(false);
      }
    }

    function updateLightboxDetailsBtnLabel(isOpen) {
      const label = document.getElementById("lightboxDetailsToggleLabel");
      const btn = document.getElementById("lightboxDetailsToggleBtn");
      if (label) label.textContent = isOpen ? "Hide Details" : "Details";
      if (btn) {
        if (isOpen) {
          btn.className = "bg-amber-500 text-gray-950 font-black text-xs px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 transition-all shadow";
        } else {
          btn.className = "bg-white/10 hover:bg-white/20 active:scale-95 text-white text-xs font-bold px-2.5 py-1.5 rounded-xl border border-white/15 flex items-center gap-1.5 transition-all";
        }
      }
    }

    function renderLightboxSlide(idx) {
      if (!lightboxPhotos.length) return;
      activeLightboxSlide = Math.max(0, Math.min(lightboxPhotos.length - 1, idx));
      const currentUrl = lightboxPhotos[activeLightboxSlide] || "";
      const imgEl = document.getElementById("lightboxImg");
      const badge = document.getElementById("lightboxSlideBadge");
      const prevBtn = document.getElementById("lightboxPrevBtn");
      const nextBtn = document.getElementById("lightboxNextBtn");
      const dotsWrap = document.getElementById("lightboxDotsWrap");
      const detailsOverlay = document.getElementById("lightboxDetailsOverlay");

      resetLightboxZoom(false);

      if (imgEl) {
        imgEl.onerror = () => {
          showToast("Photo could not be loaded", 2200, true);
        };
        imgEl.src = currentUrl;
      }

      const total = lightboxPhotos.length;
      const currentProduct = activeLightboxProductId ? items.find(i => String(i.id) === String(activeLightboxProductId)) : null;
      const hasSpecs = currentProduct ? (typeof hasAnyProductSpecs === "function" ? hasAnyProductSpecs(currentProduct) : false) : false;

      if (badge) {
        let sub = "";
        if (hasSpecs) {
          if (total === 3) {
            const labels = ["Main View", "Angle View", "Detail View"];
            sub = labels[activeLightboxSlide] ? ` • ${labels[activeLightboxSlide]}` : "";
          } else if (total === 2) {
            const labels = ["Main View", "Detail View"];
            sub = labels[activeLightboxSlide] ? ` • ${labels[activeLightboxSlide]}` : "";
          }
        }
        badge.textContent = `📷 ${activeLightboxSlide + 1} / ${total}${sub}`;
      }

      if (total > 1) {
        if (prevBtn) prevBtn.classList.remove("hidden");
        if (nextBtn) nextBtn.classList.remove("hidden");
        if (dotsWrap) {
          dotsWrap.classList.remove("hidden");
          dotsWrap.innerHTML = lightboxPhotos.map((_, i) => {
            const active = i === activeLightboxSlide;
            return `<button type="button" onclick="renderLightboxSlide(${i})" class="${active ? 'w-4 h-2.5 rounded-full bg-amber-400' : 'w-2.5 h-2.5 rounded-full bg-white/40 hover:bg-white/70'} transition-all shadow" aria-label="Go to photo ${i + 1}"></button>`;
          }).join("");
        }
      } else {
        if (prevBtn) prevBtn.classList.add("hidden");
        if (nextBtn) nextBtn.classList.add("hidden");
        if (dotsWrap) dotsWrap.classList.add("hidden");
      }

      // Automatic display of details overlay on the final slide ONLY if specs exist
      const isFinalSlide = hasSpecs && (total >= 2) && (activeLightboxSlide === total - 1);
      if (isFinalSlide && activeLightboxProductId) {
        toggleLightboxDetails(true);
      } else if (!isFinalSlide && detailsOverlay && !detailsOverlay.dataset.userOpened) {
        toggleLightboxDetails(false);
      }
    }

    function slideLightboxPhoto(dir) {
      if (lbScale > 1.05) return;
      const total = lightboxPhotos.length;
      if (total <= 1) return;
      let next = activeLightboxSlide + dir;
      if (next < 0) next = total - 1;
      if (next >= total) next = 0;
      renderLightboxSlide(next);
    }

    function updateLightboxCartAction() {
      if (!activeLightboxProductId) return;
      const cartWrap = document.getElementById("lightboxCartActionWrap");
      if (!cartWrap) return;
      const sid = escapeHtml(activeLightboxProductId);
      const qty = cart[activeLightboxProductId] || 0;

      if (qty > 0) {
        cartWrap.innerHTML = `<div class="bg-gray-800 text-white border border-white/20 rounded-xl px-2.5 py-1.5 text-xs font-black flex items-center gap-2.5">
          <button type="button" onclick="addCart('${sid}', -1)" class="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center font-bold" aria-label="Decrease quantity">−</button>
          <span class="min-w-[16px] text-center">${qty}</span>
          <button type="button" onclick="addCart('${sid}', 1)" class="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center font-bold" aria-label="Increase quantity">+</button>
        </div>`;
      } else {
        cartWrap.innerHTML = `<button type="button" onclick="addCart('${sid}', 1)" class="bg-gray-800 hover:bg-gray-700 text-white text-xs font-black px-3.5 py-2 rounded-xl border border-white/20 shadow">
          + Add to Cart
        </button>`;
      }
    }

    function openPhotoLightboxUrl(url, title, meta) {
      const safe = sanitizeImageUrl(url);
      if (!safe) return;
      const modal = document.getElementById("photoLightboxModal");
      const imgEl = document.getElementById("lightboxImg");
      const titleEl = document.getElementById("lightboxTitle");
      const metaEl = document.getElementById("lightboxMeta");
      const codeEl = document.getElementById("lightboxCode");
      const detailsBtn = document.getElementById("lightboxDetailsToggleBtn");
      const detailsOverlay = document.getElementById("lightboxDetailsOverlay");
      const prevBtn = document.getElementById("lightboxPrevBtn");
      const nextBtn = document.getElementById("lightboxNextBtn");
      const dotsWrap = document.getElementById("lightboxDotsWrap");
      const badge = document.getElementById("lightboxSlideBadge");
      const cartWrap = document.getElementById("lightboxCartActionWrap");
      const waActionBtn = document.getElementById("lightboxWaActionBtn");

      if (!modal || !imgEl) return;

      activeLightboxProductId = null;
      lightboxPhotos = [safe];
      activeLightboxSlide = 0;
      resetLightboxZoom(false);
      setupLightboxTouchListeners();

      imgEl.onerror = () => {
        showToast("Photo could not be loaded", 2200, true);
        closePhotoLightbox();
      };
      imgEl.src = safe;

      if (titleEl) titleEl.textContent = title || "Part Preview";
      if (metaEl) metaEl.textContent = meta || "";
      if (codeEl) codeEl.classList.add("hidden");
      if (detailsBtn) detailsBtn.classList.add("hidden");
      if (detailsOverlay) detailsOverlay.classList.add("hidden");
      if (prevBtn) prevBtn.classList.add("hidden");
      if (nextBtn) nextBtn.classList.add("hidden");
      if (dotsWrap) dotsWrap.classList.add("hidden");
      if (badge) badge.textContent = "📷 1 / 1";
      if (cartWrap) cartWrap.innerHTML = "";
      if (waActionBtn) {
        waActionBtn.href = `https://wa.me/91${WA_NUM}?text=${encodeURIComponent("Hello GHUMO BIKE STORE, I am checking this part photo.")}`;
      }

      modal.classList.remove("hidden");
    }

    function openPartPhotoLightbox(id, initialSlide = 0) {
      const x = items.find(i => String(i.id) === String(id));
      if (!x) return;

      const modal = document.getElementById("photoLightboxModal");
      const imgEl = document.getElementById("lightboxImg");
      const titleEl = document.getElementById("lightboxTitle");
      const metaEl = document.getElementById("lightboxMeta");
      const codeEl = document.getElementById("lightboxCode");
      const detailsBtn = document.getElementById("lightboxDetailsToggleBtn");
      const detailsOverlay = document.getElementById("lightboxDetailsOverlay");

      if (!modal || !imgEl) return;

      const startIdx = Math.max(0, parseInt(initialSlide, 10) || 0);
      activeLightboxProductId = String(x.id);
      activeLightboxSlide = startIdx;
      resetLightboxZoom(false);
      setupLightboxTouchListeners();

      const code = x.serial_code || x.code || formatSerialCode(x.sort_order || 1);
      const rate = Math.max(0, Number(x.rate ?? x.price) || 0);

      if (codeEl) {
        codeEl.textContent = code;
        codeEl.classList.remove("hidden");
      }
      if (titleEl) titleEl.textContent = x.name || "Product Photo";
      if (metaEl) metaEl.textContent = `₹${rate}${x.spec ? " • " + x.spec : ""}${x.category ? " • " + x.category : ""}`;

      const specs = typeof deriveProductSpecs === "function" ? deriveProductSpecs(x) : {};
      const hasSpecs = typeof hasAnyProductSpecs === "function" ? hasAnyProductSpecs(x) : false;

      const bikesRow = document.getElementById("lbSpecRowBikes");
      const matRow = document.getElementById("lbSpecRowMaterial");
      const colRow = document.getElementById("lbSpecRowColour");
      const warRow = document.getElementById("lbSpecRowWarranty");
      const catSpecRow = document.getElementById("lbSpecRowCategory");

      const bikesEl = document.getElementById("lbSpecBikes");
      const matEl = document.getElementById("lbSpecMaterial");
      const colEl = document.getElementById("lbSpecColour");
      const warEl = document.getElementById("lbSpecWarranty");
      const catSpecEl = document.getElementById("lbSpecCategory");

      if (bikesEl) bikesEl.textContent = specs.bikes || "";
      if (bikesRow) {
        if (specs.bikes) bikesRow.classList.remove("hidden");
        else bikesRow.classList.add("hidden");
      }

      if (matEl) matEl.textContent = specs.material || "";
      if (matRow) {
        if (specs.material) matRow.classList.remove("hidden");
        else matRow.classList.add("hidden");
      }

      if (colEl) colEl.textContent = specs.colour || "";
      if (colRow) {
        if (specs.colour) colRow.classList.remove("hidden");
        else colRow.classList.add("hidden");
      }

      if (warEl) warEl.textContent = specs.warranty || "";
      if (warRow) {
        if (specs.warranty) warRow.classList.remove("hidden");
        else warRow.classList.add("hidden");
      }

      if (catSpecEl) catSpecEl.textContent = specs.categorySpec || "";
      if (catSpecRow) {
        if (specs.categorySpec) catSpecRow.classList.remove("hidden");
        else catSpecRow.classList.add("hidden");
      }

      if (detailsBtn) {
        if (hasSpecs) {
          detailsBtn.classList.remove("hidden");
          updateLightboxDetailsBtnLabel(false);
        } else {
          detailsBtn.classList.add("hidden");
        }
      }
      if (detailsOverlay) {
        detailsOverlay.classList.add("hidden");
      }

      const photos = getProductDisplaySlides(x);
      const placeholderImg = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400" fill="#111"><rect width="400" height="400" fill="#18181b"/><text x="50%" y="46%" dominant-baseline="middle" text-anchor="middle" fill="#71717a" font-size="18" font-family="sans-serif" font-weight="bold">GHUMO BIKE STORE</text><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ef4444" font-size="13" font-family="sans-serif">Photo Available on WhatsApp</text></svg>'
      );

      if (photos.length > 0) {
        lightboxPhotos = photos;
      } else {
        const single = sanitizeImageUrl(x.image_url || x.image || "");
        lightboxPhotos = single ? [single, single] : [placeholderImg];
      }

      const waActionBtn = document.getElementById("lightboxWaActionBtn");
      if (waActionBtn) {
        const waMsg = encodeURIComponent(`Hello GHUMO BIKE STORE, mujhe ye product order karna hai:\n*${code} ${x.name}*\nWholesale Rate: ₹${rate}\nSpec: ${x.spec || "Standard"}\nCategory: ${x.category}`);
        waActionBtn.href = `https://wa.me/91${WA_NUM}?text=${waMsg}`;
      }

      updateLightboxCartAction();
      renderLightboxSlide(startIdx);

      modal.classList.remove("hidden");
    }

    function closePhotoLightbox() {
      const modal = document.getElementById("photoLightboxModal");
      const imgEl = document.getElementById("lightboxImg");
      if (modal) modal.classList.add("hidden");
      if (imgEl) {
        imgEl.onerror = null;
        imgEl.src = "";
      }
      resetLightboxZoom();
      activeLightboxProductId = null;

      // Resume 4-second auto-reset for any homepage cards currently on slide > 0
      try {
        Object.keys(cardSlideMap).forEach(k => {
          if ((cardSlideMap[k] || 0) > 0) {
            scheduleCardAutoReset(k, cardSlideMap[k]);
          }
        });
      } catch (err) {}
    }

    function openProductDetailsModal(id) {
      openPartPhotoLightbox(id);
    }

    function closeProductDetailsModal() {
      closePhotoLightbox();
    }

    // HOMEPAGE PRODUCT CARD HORIZONTAL SCROLL SLIDER LOGIC
    const cardSlideMap = {};
    const cardAutoResetTimers = {};
    const cardStepIntervals = {};
    const cardScrollDebounceTimers = {};
    const cardTouchStartX = {};
    const cardTouchStartY = {};
    const cardTouchMovedDist = {};
    const cardTouchActive = {};
    let cardScrollLastMovedAt = 0;

    function isLightboxActive() {
      const modal = document.getElementById("photoLightboxModal");
      return Boolean(modal && !modal.classList.contains("hidden")) || Boolean(activeLightboxProductId);
    }

    function clearCardAutoReset(sid) {
      if (cardAutoResetTimers[sid]) {
        clearTimeout(cardAutoResetTimers[sid]);
        delete cardAutoResetTimers[sid];
      }
      if (cardStepIntervals[sid]) {
        clearInterval(cardStepIntervals[sid]);
        delete cardStepIntervals[sid];
      }
      if (cardScrollDebounceTimers[sid]) {
        clearTimeout(cardScrollDebounceTimers[sid]);
        delete cardScrollDebounceTimers[sid];
      }
    }

    function scheduleCardAutoReset(sid, targetSlide) {
      if (cardAutoResetTimers[sid]) {
        clearTimeout(cardAutoResetTimers[sid]);
        delete cardAutoResetTimers[sid];
      }
      if (cardStepIntervals[sid]) {
        clearInterval(cardStepIntervals[sid]);
        delete cardStepIntervals[sid];
      }

      const el = document.getElementById(`cardScroll_${sid}`);
      const activeSlide = typeof targetSlide === "number"
        ? targetSlide
        : (el && el.clientWidth ? Math.round(el.scrollLeft / el.clientWidth) : (cardSlideMap[sid] || 0));

      if (activeSlide <= 0) return;
      cardSlideMap[sid] = activeSlide;

      cardAutoResetTimers[sid] = setTimeout(() => {
        delete cardAutoResetTimers[sid];
        if (isLightboxActive()) {
          scheduleCardAutoReset(sid, cardSlideMap[sid] || 1);
          return;
        }
        startCardReverseSteps(sid);
      }, 4000);
    }

    function startCardReverseSteps(sid) {
      if (cardStepIntervals[sid]) {
        clearInterval(cardStepIntervals[sid]);
        delete cardStepIntervals[sid];
      }

      const el = document.getElementById(`cardScroll_${sid}`);
      if (!el || !el.clientWidth) return;
      let curIndex = typeof cardSlideMap[sid] === "number" ? cardSlideMap[sid] : Math.round(el.scrollLeft / el.clientWidth);
      if (curIndex <= 0) {
        clearCardAutoReset(sid);
        return;
      }

      // First step backward immediately
      curIndex--;
      cardSlideMap[sid] = curIndex;
      el.scrollTo({ left: curIndex * el.clientWidth, behavior: "smooth" });
      updateCardSliderIndicators(sid, curIndex);

      if (curIndex <= 0) {
        clearCardAutoReset(sid);
        return;
      }

      // Step-by-step interval (600ms per step) until activeSlide === 0
      cardStepIntervals[sid] = setInterval(() => {
        if (isLightboxActive()) {
          clearCardAutoReset(sid);
          scheduleCardAutoReset(sid, cardSlideMap[sid] || 1);
          return;
        }
        const container = document.getElementById(`cardScroll_${sid}`);
        if (!container || !container.clientWidth) {
          clearCardAutoReset(sid);
          return;
        }
        let idx = typeof cardSlideMap[sid] === "number" ? cardSlideMap[sid] : Math.round(container.scrollLeft / container.clientWidth);
        if (idx <= 0) {
          clearCardAutoReset(sid);
          return;
        }
        const prevIndex = idx - 1;
        cardSlideMap[sid] = prevIndex;
        container.scrollTo({ left: prevIndex * container.clientWidth, behavior: "smooth" });
        updateCardSliderIndicators(sid, prevIndex);

        if (prevIndex <= 0) {
          clearCardAutoReset(sid);
        }
      }, 600);
    }

    function updateCardSliderIndicators(sid, activeIdx) {
      const x = items.find(i => String(i.id) === String(sid));
      if (!x) return;
      const photos = getProductDisplaySlides(x);
      if (photos.length <= 1) return;

      const total = photos.length;
      const idx = Math.max(0, Math.min(total - 1, activeIdx));

      const badgeEl = document.getElementById(`cardBadge_${sid}`);
      if (badgeEl) {
        badgeEl.textContent = `📷 ${idx + 1}/${total}`;
      }

      const dotsEl = document.getElementById(`cardDots_${sid}`);
      if (dotsEl) {
        const buttons = dotsEl.querySelectorAll("button");
        buttons.forEach((btn, pIdx) => {
          if (pIdx === idx) {
            btn.className = "w-4 h-1.5 rounded-full bg-amber-400 transition-all shadow-xs";
          } else {
            btn.className = "w-1.5 h-1.5 rounded-full bg-white/60 hover:bg-white transition-all shadow-xs";
          }
        });
      }
    }

    function handleCardScrollTouchStart(sid, event) {
      // Any onTouchStart immediately clears any running auto-return timer
      clearCardAutoReset(sid);
      cardTouchActive[sid] = true;
      if (event.touches && event.touches[0]) {
        cardTouchStartX[sid] = event.touches[0].clientX;
        cardTouchStartY[sid] = event.touches[0].clientY;
        cardTouchMovedDist[sid] = 0;
      }
    }

    function handleCardScrollTouchMove(sid, event) {
      cardScrollLastMovedAt = Date.now();
      if (cardStepIntervals[sid]) {
        clearCardAutoReset(sid);
      }
      if (event.touches && event.touches[0] && typeof cardTouchStartX[sid] === "number") {
        const dx = event.touches[0].clientX - cardTouchStartX[sid];
        const dy = event.touches[0].clientY - cardTouchStartY[sid];
        cardTouchMovedDist[sid] = Math.hypot(dx, dy);
      }
    }

    function handleCardScrollTouchEnd(sid, event) {
      cardTouchActive[sid] = false;
      const el = document.getElementById(`cardScroll_${sid}`);
      if (!el || !el.clientWidth) return;
      const activeSlide = Math.round(el.scrollLeft / el.clientWidth);
      cardSlideMap[sid] = activeSlide;
      updateCardSliderIndicators(sid, activeSlide);

      if (activeSlide > 0) {
        scheduleCardAutoReset(sid, activeSlide);
      }
    }

    function handleCardScroll(sid, event) {
      cardScrollLastMovedAt = Date.now();
      const el = event.currentTarget || document.getElementById(`cardScroll_${sid}`);
      if (!el || !el.clientWidth) return;

      // If user is actively touching or scrolling while reverse interval is running, cancel reverse
      if (cardTouchActive[sid] && cardStepIntervals[sid]) {
        clearCardAutoReset(sid);
      }

      const activeSlide = Math.round(el.scrollLeft / el.clientWidth);
      cardSlideMap[sid] = activeSlide;
      updateCardSliderIndicators(sid, activeSlide);

      // Debounce check: when scrolling settles
      if (cardScrollDebounceTimers[sid]) {
        clearTimeout(cardScrollDebounceTimers[sid]);
      }
      cardScrollDebounceTimers[sid] = setTimeout(() => {
        delete cardScrollDebounceTimers[sid];
        const currentActive = Math.round(el.scrollLeft / el.clientWidth);
        cardSlideMap[sid] = currentActive;
        updateCardSliderIndicators(sid, currentActive);
        if (currentActive > 0 && !cardAutoResetTimers[sid] && !cardStepIntervals[sid] && !cardTouchActive[sid]) {
          scheduleCardAutoReset(sid, currentActive);
        }
      }, 180);
    }

    function scrollCardPhoto(sid, dir, event) {
      if (event) {
        event.stopPropagation();
        event.preventDefault();
      }
      // Any arrow click immediately clears running timer
      clearCardAutoReset(sid);
      const el = document.getElementById(`cardScroll_${sid}`);
      if (!el || !el.clientWidth) return;
      const x = items.find(i => String(i.id) === String(sid));
      if (!x) return;
      const photos = getProductDisplaySlides(x);
      if (photos.length <= 1) return;

      const cur = typeof cardSlideMap[sid] === "number" ? cardSlideMap[sid] : Math.round(el.scrollLeft / el.clientWidth);
      let next = cur + dir;
      if (next < 0) next = photos.length - 1;
      if (next >= photos.length) next = 0;

      cardSlideMap[sid] = next;
      el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
      updateCardSliderIndicators(sid, next);

      if (next > 0) {
        scheduleCardAutoReset(sid, next);
      }
    }

    function scrollCardToSlide(sid, targetIdx, event) {
      if (event) {
        event.stopPropagation();
        event.preventDefault();
      }
      clearCardAutoReset(sid);
      const el = document.getElementById(`cardScroll_${sid}`);
      if (!el || !el.clientWidth) return;

      const next = Math.max(0, targetIdx);
      cardSlideMap[sid] = next;
      el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
      updateCardSliderIndicators(sid, next);

      if (next > 0) {
        scheduleCardAutoReset(sid, next);
      }
    }

    function handleCardSlideClick(sid, pIdx, event) {
      if (event) {
        event.preventDefault();
        event.stopPropagation();
      }
      const moved = cardTouchMovedDist[sid] || 0;
      if (moved > 10 || (Date.now() - cardScrollLastMovedAt < 250)) {
        return;
      }
      clearCardAutoReset(sid);
      openPartPhotoLightbox(sid, pIdx);
    }

    // Aliases for compatibility
    function slideCardPhoto(sid, dir, e) {
      scrollCardPhoto(sid, dir, e);
    }
    function setCardPhotoSlide(sid, targetIdx, e) {
      scrollCardToSlide(sid, targetIdx, e);
    }
    function handleCardTouchStart(sid, e) {
      handleCardScrollTouchStart(sid, e);
    }
    function handleCardTouchMove(sid, e) {
      handleCardScrollTouchMove(sid, e);
    }
    function handleCardTouchEnd(sid, e) {
      handleCardScrollTouchEnd(sid, e);
    }
    function handleCardImageClick(sid, e) {
      handleCardSlideClick(sid, cardSlideMap[sid] || 0, e);
    }

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") {
        closeCameraChoiceModal();
        closePhotoLightbox();
        if (typeof closeLoginModal === "function") closeLoginModal();
        if (typeof closePartForm === "function" && !isSavingPart) closePartForm();
      } else if (isLightboxActive()) {
        if (ev.key === "ArrowLeft") {
          slideLightboxPhoto(-1);
        } else if (ev.key === "ArrowRight") {
          slideLightboxPhoto(1);
        }
      }
    });

    document.addEventListener("contextmenu", (ev) => {
      if (ev.target && ev.target.closest) {
        const btn = ev.target.closest("button[data-id][onclick*='openPartPhotoLightbox'], button[data-id][onclick*='handleCardImageClick'], [id^='cardSliderWrap_']");
        if (btn) {
          ev.preventDefault();
          ev.stopPropagation();
          return false;
        }
        const lb = ev.target.closest("#lightboxViewerContainer");
        if (lb) {
          ev.preventDefault();
          ev.stopPropagation();
          return false;
        }
      }
    }, { capture: true });

    // SMART TYPO-TOLERANT FUZZY SEARCH & DYNAMIC AUTOCOMPLETE

function tokenize(str) {
      return (str || "").toLowerCase().replace(/[^a-z0-9#]+/g, " ").trim().split(/\s+/).filter(Boolean);
    }

    const WORKSHOP_SYNONYMS = {
      // Coupling rubber / dampers
      "gulla": ["coupling", "rubber"],
      "damper": ["coupling", "rubber"],
      "cushion": ["coupling", "rubber"],
      "chakkar": ["coupling", "rubber"],
      "hub rubber": ["coupling", "rubber"],
      "wheel rubber": ["coupling", "rubber"],
      "coupling": ["coupling", "rubber"],

      // Spark plug cap & boot
      "boot": ["spark", "plug", "cap"],
      "holder": ["spark", "plug", "cap"],
      "plug boot": ["spark", "plug", "cap"],
      "plug holder": ["spark", "plug", "cap"],
      "plug cap": ["spark", "plug", "cap"],
      "spark cap": ["spark", "plug", "cap"],
      "silicone cap": ["spark", "plug", "cap"],
      "silicon cap": ["spark", "plug", "cap"],
      "ht cap": ["spark", "plug", "cap"],
      "ht lead": ["spark", "plug", "cap"],
      "plug cover": ["spark", "plug", "cap"],
      "spark plug cover": ["spark", "plug", "cap"],
      "ignition cap": ["spark", "plug", "cap"],
      "plug adapter": ["spark", "plug", "cap"],

      // Chain kit & sprocket
      "garari": ["chain", "kit"],
      "sprocket": ["chain", "kit"],
      "chain garari": ["chain", "kit"],
      "chain sprocket": ["chain", "kit"],
      "chain set": ["chain", "kit"],
      "drive chain": ["chain", "kit"],

      // Brake shoe & linings
      "liner": ["brake", "shoe"],
      "leather": ["brake", "shoe"],
      "brake liner": ["brake", "shoe"],
      "break liner": ["brake", "shoe"],
      "drum shoe": ["brake", "shoe"],
      "brake leather": ["brake", "shoe"],

      // Disc brake pad
      "brake pad": ["disc", "brake", "pad"],
      "break pad": ["disc", "brake", "pad"],
      "disc pad": ["disc", "brake", "pad"],
      "caliper pad": ["disc", "brake", "pad"],
      "pad": ["disc", "brake", "pad"],

      // Cone set & ball racer
      "con set": ["cone", "set", "ball", "racer"],
      "cone set": ["cone", "set", "ball", "racer"],
      "conset": ["cone", "set", "ball", "racer"],
      "ball racer": ["cone", "set", "ball", "racer"],
      "racer": ["cone", "set", "ball", "racer"],
      "handle racer": ["cone", "set", "ball", "racer"],
      "steering cone": ["cone", "set", "ball", "racer"],

      // Clutch
      "friction plate": ["clutch", "plate"],
      "pressure plate": ["clutch", "plate"],
      "clutch disc": ["clutch", "plate"],
      "clutch chakka": ["clutch", "plate"],
      "clutch assembly": ["clutch", "assembly"],
      "clutch hub": ["clutch", "center", "hub"],
      "clutch center": ["clutch", "center", "hub"],

      // Filters
      "air filter": ["air", "filter"],
      "oil filter": ["oil", "filter"],
      "sponge": ["air", "filter"],
      "strainer": ["oil", "filter"],

      // Cables
      "wire": ["cable"],
      "taar": ["cable"],
      "race wire": ["accelerator", "cable"],
      "race taar": ["accelerator", "cable"],
      "race cable": ["accelerator", "cable"],
      "throttle cable": ["accelerator", "cable"],
      "speedo cable": ["meter", "cable"],
      "speedo wire": ["meter", "cable"],
      "speedometer cable": ["meter", "cable"],
      "meter wire": ["meter", "cable"],
      "choke wire": ["choke", "cable"],

      // Bearings & seals
      "bearing": ["bearing"],
      "bairing": ["bearing"],
      "chakka bearing": ["wheel", "bearing"],
      "wheel bearing": ["wheel", "bearing"],
      "6301": ["6301", "wheel", "bearing"],
      "6202": ["6202", "wheel", "bearing"],
      "oil seal": ["fork", "oil", "seal"],
      "fork seal": ["fork", "oil", "seal"],
      "shocker seal": ["fork", "oil", "seal"],
      "chimta seal": ["fork", "oil", "seal"],

      // Levers & Body
      "sheesha": ["side", "mirror"],
      "looking glass": ["side", "mirror"],
      "muttha": ["brake", "clutch", "lever"],
      "clach lever": ["lever"],
      "kicker": ["kick", "lever"],
      "kick danda": ["kick", "lever"],
      "gear danda": ["gear", "lever"],
      "gear patti": ["gear", "lever"],
      "blinker": ["indicator"],
      "winker": ["indicator"],
      "side light": ["indicator"],
      "tank cap": ["petrol", "tank", "cap"],
      "petrol dhakkan": ["petrol", "tank", "cap"],
      "tank dhakkan": ["petrol", "tank", "cap"],
      "tank lock": ["petrol", "tank", "cap"],
      "mutthi": ["handle", "grip"],
      "paaydaan": ["footrest", "rubber"]
    };

    function getItemSearchText(item) {
      const name = (item.name || "").toLowerCase();
      const spec = (item.spec || "").toLowerCase();
      const cat = (item.category || "").toLowerCase();
      const code = (item.serial_code || item.code || "").toLowerCase();

      const extra = [];
      if (name.includes("coupling rubber")) extra.push("gulla", "gulla rubber", "damper", "cushion", "chakkar rubber", "hub rubber", "wheel rubber");
      if (name.includes("spark plug cap")) extra.push("plug cap", "plug boot", "boot", "plug holder", "plug cover", "silicone cap", "ht cap");
      if (name.includes("chain kit")) extra.push("garari", "garari set", "sprocket", "chain garari", "chain set", "drive chain");
      if (name.includes("brake shoe")) extra.push("liner", "brake liner", "leather", "drum shoe", "break shoe", "break liner");
      if (name.includes("disc brake pad")) extra.push("brake pad", "break pad", "disc pad", "caliper pad", "pad");
      if (name.includes("cone set") || name.includes("ball racer")) extra.push("con set", "conset", "cone set", "ball racer", "racer", "steering cone", "handle racer");
      if (name.includes("clutch plate") || name.includes("clutch assembly") || name.includes("clutch center")) extra.push("clutch", "friction plate", "pressure plate", "clutch disc", "chakka");
      if (name.includes("air filter")) extra.push("air filter", "filter", "sponge");
      if (name.includes("oil filter")) extra.push("oil filter", "filter", "strainer");
      if (name.includes("cable")) extra.push("cable", "wire", "taar");
      if (name.includes("accelerator cable")) extra.push("race wire", "race taar", "race cable", "throttle cable");
      if (name.includes("meter cable")) extra.push("speedo wire", "speedo cable", "speedometer");
      if (name.includes("wheel bearing")) extra.push("bearing", "bairing", "chakka bearing");
      if (name.includes("fork oil seal")) extra.push("shocker seal", "chimta seal", "oil seal");
      if (name.includes("side mirror")) extra.push("sheesha", "looking glass", "mirror");
      if (name.includes("lever")) extra.push("muttha");
      if (name.includes("kick lever")) extra.push("kicker", "kick danda");
      if (name.includes("gear lever")) extra.push("gear danda", "gear patti");
      if (name.includes("indicator")) extra.push("blinker", "winker", "side light");
      if (name.includes("petrol tank cap")) extra.push("petrol dhakkan", "tank cap", "tank lock");
      if (name.includes("handle grip")) extra.push("mutthi", "grip");
      if (name.includes("footrest rubber")) extra.push("paaydaan");
      if (name.includes("splendor") || spec.includes("splendor") || name.includes("spl")) extra.push("spl", "splendor", "splndr");
      if (name.includes("super")) extra.push("super");

      return `${name} ${cat} ${spec} ${code} ${extra.join(" ")}`.toLowerCase();
    }

    function expandWord(w) {
      const out = [w];
      if (typeof TYPO_ALIASES === "object" && TYPO_ALIASES && TYPO_ALIASES[w]) out.push(TYPO_ALIASES[w]);
      if (WORKSHOP_SYNONYMS[w]) WORKSHOP_SYNONYMS[w].forEach(x => { if (!out.includes(x)) out.push(x); });
      if (w === "original") out.push("orginal");
      if (w === "splendor") out.push("spl");
      if (w === "warranty") out.push("granty");
      return out;
    }

    function editDist(a, b) {
      const m = a.length, n = b.length;
      if (Math.abs(m - n) > 2) return 3;
      const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
      for (let i = 0; i <= m; i++) dp[i][0] = i;
      for (let j = 0; j <= n; j++) dp[0][j] = j;
      for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
          const cost = a[i - 1] === b[j - 1] ? 0 : 1;
          dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
          if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
            dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
          }
        }
      }
      return dp[m][n];
    }

    function scoreItemMatch(item, rawQuery) {
      let q = (rawQuery || "").trim().toLowerCase();
      if (!q) return 0;

      // Normalize Hindi words if entered
      if (typeof HI_PART_MAP === "object" && HI_PART_MAP) {
        Object.entries(HI_PART_MAP).forEach(([hi, en]) => {
          if (q.includes(hi)) q = q.replace(new RegExp(hi, "g"), en);
        });
      }

      const name = (item.name || "").toLowerCase();
      const itemText = getItemSearchText(item);

      // Exact full query match
      let score = 0;
      if (name === q) score += 250;
      else if (name.startsWith(q)) score += 180;
      else if (name.includes(q)) score += 140;
      else if (itemText.includes(q)) score += 110;

      const qTokens = q.replace(/[^a-z0-9#]+/g, " ").trim().split(/\s+/).filter(Boolean);
      if (!qTokens.length) return score;

      const itemWords = itemText.split(/\s+/);
      let matchedTokens = 0;

      for (const t of qTokens) {
        if (t.length <= 1 && !t.startsWith("#")) continue;

        // Direct token match in item words
        if (itemWords.includes(t)) {
          matchedTokens++;
          score += 40;
          continue;
        }

        // Prefix match
        const hasPrefix = itemWords.some(w => w.startsWith(t) || (t.length >= 4 && w.includes(t)));
        if (hasPrefix) {
          matchedTokens += 0.85;
          score += 25;
          continue;
        }

        // Synonym match
        const syns = WORKSHOP_SYNONYMS[t] || ((typeof TYPO_ALIASES === "object" && TYPO_ALIASES && TYPO_ALIASES[t]) ? [TYPO_ALIASES[t]] : []);
        const synMatch = syns.some(s => itemWords.includes(s) || itemWords.some(w => w.startsWith(s)));
        if (synMatch) {
          matchedTokens += 0.9;
          score += 35;
          continue;
        }

        // Single typo tolerance for words >= 4 chars
        if (t.length >= 4) {
          const fuzzy = itemWords.some(w => {
            if (Math.abs(w.length - t.length) <= 1 && w.startsWith(t.slice(0, 2))) {
              return editDist(w, t) <= 1;
            }
            return false;
          });
          if (fuzzy) {
            matchedTokens += 0.7;
            score += 15;
          }
        }
      }

      // Multi-token threshold to avoid noise
      if (qTokens.length > 1) {
        const ratio = matchedTokens / qTokens.length;
        if (ratio < 0.6) return 0;
        score += Math.round(ratio * 30);
      }

      return Math.round(score);
    }

    function buildSuggestionPool() {
      const list = getList();
      const pool = [];
      const seen = new Set();
      const add = (label, type, meta, searchVal) => {
        const key = `${type}:${label.toLowerCase()}`;
        if (seen.has(key)) return;
        seen.add(key);
        pool.push({ label, type, meta, searchVal: searchVal || label });
      };

      // Popular Indian Workshop Quick Searches
      add("Coupling Rubber (Gulla / Damper)", "Workshop", "Rear Wheel Cushions", "coupling rubber");
      add("Spark Plug Cap (Plug Boot / Holder)", "Workshop", "Red Silicone HT Cap", "spark plug cap");
      add("Chain Kit (Garari Set / Sprocket)", "Workshop", "Hero Splendor / Super Spl", "chain kit");
      add("Brake Shoe (Liner / Drum Shoe)", "Workshop", "With Spring Set", "brake shoe");
      add("Disc Brake Pad (Front Pad)", "Workshop", "Ceramic Pad", "disc brake pad");
      add("Cone Set (Handle Ball Racer / Con Set)", "Workshop", "Hardened Steel", "cone set");
      add("Clutch Plate (Friction Plate)", "Workshop", "4 Plate Set", "clutch plate");
      add("Air Filter & Oil Filter", "Workshop", "Dust Holding & Paper", "filter");
      add("Control Cables (Brake / Clutch / Acc)", "Workshop", "1 Year Warranty", "cable");
      add("Wheel Bearing (6301 / 6202 2RS)", "Workshop", "Double Sealed Ball Bearing", "wheel bearing");
      add("Side Mirror Pair", "Workshop", "Wide Glass Mirror", "side mirror");

      const catCounts = {};
      list.forEach(i => { catCounts[i.category] = (catCounts[i.category] || 0) + 1; });
      Object.entries(catCounts).forEach(([cat, count]) => {
        add(cat, "Category", `${count} items`, cat);
      });

      const allText = list.map(i => `${i.name} ${i.spec}`).join(" ").toLowerCase();
      KNOWN_BIKES.forEach(b => {
        if (b.keys.some(k => allText.includes(k))) {
          add(b.label, "Bike", "Bike Model", b.label);
        }
      });

      list.forEach(i => {
        add(i.name, "Part", `₹${i.price} • ${i.category}`, i.name);
        if (i.spec && i.spec.trim()) {
          add(i.spec, "Spec", i.category, i.spec);
        }
      });

      return pool;
    }

    function escapeHtml(s) {
      return String(s ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    }

    function hideSuggestions() {
      const box = document.getElementById("searchSuggestions");
      if (box) box.classList.add("hidden");
    }

    function renderSuggestions(val) {
      const box = document.getElementById("searchSuggestions");
      if (!box) return;
      const q = (val || "").trim();
      if (!q || (isAdmin && adminTab === "customers")) {
        box.classList.add("hidden");
        box.innerHTML = "";
        return;
      }
      const pool = buildSuggestionPool();
      const typeBonus = { Workshop: 7, Part: 4, Category: 6, Bike: 5, Spec: 1 };
      const ranked = pool
        .map(s => ({ ...s, score: scoreItemMatch({ name: s.label, spec: s.meta, category: s.type, serial_code: "" }, q) }))
        .filter(s => s.score > 0)
        .sort((a, b) => (b.score + (typeBonus[b.type] || 0)) - (a.score + (typeBonus[a.type] || 0)))
        .slice(0, 8);

      if (!ranked.length) {
        box.classList.add("hidden");
        box.innerHTML = "";
        return;
      }

      const badgeClass = {
        Workshop: "bg-amber-500/20 text-amber-300",
        Category: "bg-red-600/20 text-red-300",
        Bike: "bg-blue-500/20 text-blue-300",
        Part: "bg-emerald-500/20 text-emerald-300",
        Spec: "bg-amber-500/20 text-amber-300"
      };

      box.innerHTML = ranked.map(s => {
        const safeVal = escapeHtml(s.searchVal);
        return `<button type="button" data-val="${safeVal}" onmousedown="event.preventDefault(); selectSuggestion(this.dataset.val)" onclick="selectSuggestion(this.dataset.val)" class="w-full text-left px-3.5 py-2.5 hover:bg-white/10 active:bg-white/15 flex items-center justify-between gap-2 transition">
          <div class="min-w-0">
            <div class="text-xs font-bold text-white truncate">${escapeHtml(s.label)}</div>
            <div class="text-[10px] text-gray-400 truncate">${escapeHtml(s.meta)}</div>
          </div>
          <span class="text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 ${badgeClass[s.type] || 'bg-white/10 text-gray-300'}">${escapeHtml(s.type)}</span>
        </button>`;
      }).join("");
      box.classList.remove("hidden");
    }

    function selectSuggestion(val) {
      const text = String(val || "");
      const input = document.getElementById("searchInput");
      if (input) {
        input.value = text;
        input.blur();
      }
      activeCat = "All Items";
      hideSuggestions();
      runSearch(text, true);
      renderAll();
    }

    function renderCategoryPills() {
      const bar = document.getElementById("categoryBar");
      if (!bar) return;
      const list = getList();
      const orderedCats = getOrderedCategories(list);
      const cats = ["All Items", ...orderedCats];
      if (!cats.includes(activeCat)) activeCat = "All Items";
      bar.innerHTML = cats.map(c => `
        <button type="button" data-cat="${escapeHtml(c)}" onclick="selectCategory(this.dataset.cat)" class="px-3 py-1 rounded-full text-xs font-bold whitespace-nowrap ${activeCat===c?'bg-red-600 text-white':'bg-gray-100 text-gray-700'}">${escapeHtml(c)}</button>
      `).join("");
    }

    function selectCategory(cat) {
      activeCat = String(cat || "All Items");
      if (activeCat !== "All Items") {
        visualMatchedIds = null;
        renderVisualSearchBanner();
      }
      renderCategoryPills();
      renderCatalog();
    }

    document.addEventListener("click", (ev) => {
      const wrap = document.getElementById("searchWrap");
      if (wrap && !wrap.contains(ev.target)) hideSuggestions();
    });

    function runSearch(val, skipSuggestions = false) {
      query = (val || "").trim().toLowerCase();
      const clearBtn = document.getElementById("clearBtn");
      if (clearBtn) clearBtn.classList.toggle("hidden", !query);
      if (isAdmin && adminTab === "customers") {
        hideSuggestions();
        renderCrmView();
        return;
      }
      // When searching, switch to All Items so entire catalog is searched smoothly
      if (query && activeCat !== "All Items") {
        activeCat = "All Items";
        renderCategoryPills();
      }
      if (skipSuggestions || !query) hideSuggestions();
      else renderSuggestions(val);
      renderCatalog();
    }

    function clearSearch() {
      const input = document.getElementById("searchInput");
      if (input) input.value = "";
      hideSuggestions();
      visualMatchedIds = null;
      renderVisualSearchBanner();
      runSearch("", true);
    }

    function setView(v) {
      view = v;
      document.getElementById("btnCards").className = v === "cards" ? "px-2.5 py-1 rounded-md font-bold bg-white shadow-sm" : "px-2.5 py-1 rounded-md font-semibold text-gray-600";
      document.getElementById("btnList").className = v === "list" ? "px-2.5 py-1 rounded-md font-bold bg-white shadow-sm" : "px-2.5 py-1 rounded-md font-semibold text-gray-600";
      renderCatalog();
    }

    function getList() {
      return isAdmin ? items : items.filter(i => i.visible === true);
    }

    function updateSyncAllButtonLabel() {
      const btn = document.getElementById("syncAllCloudBtn");
      if (btn && !isSyncingAll) {
        btn.textContent = `Sync All ${items.length} to Cloud`;
      }
      const renumBtn = document.getElementById("renumberProductsBtn");
      if (renumBtn && !isRenumbering) {
        renumBtn.textContent = items.length ? `Renumber 1..${items.length}` : "Renumber 1..N";
      }
    }

    function renderAll() {
      document.getElementById("adminBar").classList.toggle("hidden", !isAdmin);
      const previewBadge = document.getElementById("previewSandboxBadge");
      if (previewBadge) {
        previewBadge.classList.toggle("hidden", !isAdmin || !(typeof isPreviewEnvironment === "function" && isPreviewEnvironment()));
      }
      updateSyncAllButtonLabel();
      const headerCartBtn = document.getElementById("headerCartBtn");
      if (headerCartBtn) headerCartBtn.classList.toggle("hidden", isAdmin);
      if (isAdmin) {
        closeCartDrawer();
        closeCheckout();
      } else {
        pruneUnavailableCartItems();
      }
      updateCartBar();

      const showCrm = isAdmin && adminTab === "customers";
      const prodBtn = document.getElementById("adminTabProductsBtn");
      const ordBtn = document.getElementById("adminTabOrdersBtn");
      if (prodBtn && ordBtn) {
        prodBtn.className = !showCrm
          ? "bg-white text-gray-900 text-[11px] font-extrabold px-2.5 py-1 rounded-lg"
          : "bg-white/10 text-gray-200 text-[11px] font-bold px-2.5 py-1 rounded-lg";
        ordBtn.className = showCrm
          ? "bg-white text-gray-900 text-[11px] font-extrabold px-2.5 py-1 rounded-lg"
          : "bg-white/10 text-gray-200 text-[11px] font-bold px-2.5 py-1 rounded-lg";
      }

      const searchInput = document.getElementById("searchInput");
      if (searchInput) {
        searchInput.placeholder = showCrm
          ? "Search customer name, mobile, shop, order..."
          : "Search part, bike model...";
      }
      const lensBtn = document.getElementById("lensBtn");
      if (lensBtn) lensBtn.classList.toggle("hidden", showCrm);

      document.getElementById("categoryBar").classList.toggle("hidden", showCrm);
      document.getElementById("catalogToolbar").classList.toggle("hidden", showCrm);
      document.getElementById("catalogBox").classList.toggle("hidden", showCrm);
      document.getElementById("adminCrmBox").classList.toggle("hidden", !showCrm);
      renderVisualSearchBanner();

      const catStrip = document.getElementById("adminCatOrderStrip");
      const catToggleBtn = document.getElementById("catOrderToggleBtn");
      if (catToggleBtn) {
        catToggleBtn.classList.toggle("hidden", showCrm);
        catToggleBtn.className = !catOrderStripCollapsed
          ? "bg-amber-500 text-gray-900 text-[11px] font-extrabold px-2.5 py-1 rounded-lg"
          : "bg-white/15 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg";
      }
      if (catStrip) {
        catStrip.classList.toggle("hidden", !isAdmin || showCrm || catOrderStripCollapsed);
      }

      if (showCrm) {
        renderCrmView();
        return;
      }

      renderCategoryPills();

      if (isAdmin && !catOrderStripCollapsed) {
        renderAdminCategoryOrderStrip();
      }
      renderCatalog();

      // Keep open Cart / Checkout modals synced with latest cloud prices & availability
      if (!isAdmin) {
        const drawer = document.getElementById("cartDrawerModal");
        if (drawer && !drawer.classList.contains("hidden")) {
          renderCartDrawer();
        }
        const checkout = document.getElementById("checkoutModal");
        if (checkout && !checkout.classList.contains("hidden") && !isSubmittingOrder && !checkoutOrderCompleted) {
          refreshCheckoutSummaryItems();
        }
      }
    }

    function renderCatalogSkeletons(count = 6) {
      if (view === "list") {
        return `<div class="bg-white rounded-xl border overflow-hidden animate-pulse" aria-busy="true" aria-label="Loading products">
          <div class="divide-y">
            ${Array.from({ length: count }).map(() => `
              <div class="p-3 flex items-center justify-between gap-3">
                <div class="space-y-1.5 flex-1">
                  <div class="h-3.5 bg-gray-200 rounded w-3/5"></div>
                  <div class="h-2.5 bg-gray-100 rounded w-2/5"></div>
                </div>
                <div class="h-4 bg-gray-200 rounded w-12"></div>
                <div class="h-7 bg-gray-200 rounded-lg w-20"></div>
              </div>
            `).join("")}
          </div>
        </div>`;
      }
      return Array.from({ length: count }).map(() => `
        <div class="bg-white rounded-2xl p-3 border border-gray-200 animate-pulse" aria-busy="true" aria-label="Loading product">
          <div class="flex justify-between items-center gap-1.5 mb-2">
            <div class="h-4 w-10 bg-gray-200 rounded"></div>
            <div class="h-3 w-20 bg-gray-100 rounded"></div>
          </div>
          <div class="w-full max-w-[400px] mx-auto aspect-square bg-gradient-to-br from-gray-100 via-gray-200/70 to-gray-100 rounded-xl mb-2.5 border border-gray-100"></div>
          <div class="h-4 bg-gray-200 rounded w-3/4 mb-1.5"></div>
          <div class="h-4 bg-gray-100 rounded w-2/5"></div>
          <div class="mt-2.5 pt-2 border-t border-gray-100 flex justify-between items-center">
            <div class="h-5 w-16 bg-gray-200 rounded"></div>
            <div class="flex items-center gap-1.5">
              <div class="h-8 w-10 bg-gray-100 rounded-xl"></div>
              <div class="h-8 w-24 bg-gray-200 rounded-xl"></div>
            </div>
          </div>
        </div>
      `).join("");
    }

    function renderCatalog() {
      const box = document.getElementById("catalogBox");
      if (isInitialProductsLoading && !items.length) {
        document.getElementById("countBadge").textContent = "Loading...";
        box.innerHTML = renderCatalogSkeletons(6);
        return;
      }

      let list = getList();
      if (query) {
        // Search across all items smoothly and prioritize matched parts immediately
        list = list
          .map(i => ({ item: i, score: scoreItemMatch(i, query) }))
          .filter(x => x.score > 0)
          .sort((a, b) => b.score - a.score)
          .map(x => x.item);
      } else {
        if (activeCat !== "All Items") list = list.filter(i => i.category === activeCat);
        else if (visualMatchedIds && visualMatchedIds.size > 0 && activeCat === "All Items") {
          const matches = [];
          const others = [];
          list.forEach(i => {
            if (visualMatchedIds.has(String(i.id))) matches.push(i);
            else others.push(i);
          });
          list = [...matches, ...others];
        }
      }

      document.getElementById("countBadge").textContent = `${list.length} Items`;

      // CUSTOM FRIENDLY "PRODUCT NOT FOUND / ON-DEMAND" CARD
      if (!list.length) {
        const askText = encodeURIComponent(`Hello GHUMO BIKE STORE, mujhe "${query || "spare part"}" chahiye. Kya ye stock me available hai?`);
        box.innerHTML = `<div class="bg-white rounded-2xl p-6 text-center border-2 border-dashed border-amber-400 space-y-2.5">
          <div class="text-3xl">🛠️</div>
          <h3 class="text-sm font-extrabold text-gray-900">${query ? `"${escapeHtml(query)}" Abhi Online List Me Nahi Hai` : "Abhi Koi Part Available Nahi Hai"}</h3>
          <p class="text-xs text-gray-600">Chinta na karein! Hamare paas sabhi bikes ke parts order par bhi milte hain. Niche click karke sidha WhatsApp par mangwayein:</p>
          <a href="https://wa.me/91${WA_NUM}?text=${askText}" target="_blank" rel="noopener noreferrer" class="inline-block bg-green-600 text-white text-xs font-extrabold px-4 py-2.5 rounded-xl shadow">💬 WhatsApp Par Part Mangwayein</a>
          ${query ? `<div><button type="button" onclick="clearSearch()" class="text-xs text-gray-500 font-bold underline mt-1">Sabhi Parts Dekhein</button></div>` : ""}
        </div>`;
        return;
      }

      if (view === "list") {
        box.innerHTML = `<div class="bg-white rounded-xl border overflow-hidden">
          <table class="w-full text-left text-xs">
            <thead class="bg-gray-100 text-[10px] uppercase text-gray-600">
              <tr><th class="p-2.5">Part Name</th><th class="p-2.5 text-right">Rate</th><th class="p-2.5 text-right">Action</th></tr>
            </thead>
            <tbody class="divide-y">
              ${list.map(i => {
                const sid = escapeHtml(String(i.id));
                const qty = cart[String(i.id)] || 0;
                const rate = Math.max(0, Number(i.rate ?? i.price) || 0);
                const visBusy = busyPartOps.has(`vis:${i.id}`);
                return `<tr>
                  <td class="p-2.5"><div class="font-bold flex items-center gap-1.5 flex-wrap">${escapeHtml(i.name)} ${visualMatchedIds && visualMatchedIds.has(String(i.id)) ? `<span class="bg-emerald-100 text-emerald-800 text-[9px] font-extrabold px-1.5 py-0.5 rounded">Photo Match</span>` : ''}</div><div class="text-[10px] text-gray-500">${escapeHtml(i.serial_code || i.code)} • ${escapeHtml(i.spec)}</div></td>
                  <td class="p-2.5 text-right font-extrabold text-red-600">₹${rate}</td>
                  <td class="p-2.5 text-right whitespace-nowrap">
                    ${isAdmin
                      ? `<button type="button" data-id="${sid}" onclick="openPartForm(this.dataset.id)" class="bg-gray-100 border text-[10px] font-bold px-2 py-1 rounded mr-1">Edit</button><button type="button" data-id="${sid}" ${visBusy ? "disabled" : ""} onclick="toggleVis(this.dataset.id)" class="text-[10px] font-bold px-2 py-1 rounded ${visBusy ? "opacity-50" : ""} ${i.visible!==false?'bg-emerald-100 text-emerald-800':'bg-red-100 text-red-700'}">${i.visible!==false?'SHOW':'HIDE'}</button>`
                      : (qty > 0
                        ? `<div class="bg-gray-900 text-white rounded-lg px-2 py-1 text-[10px] font-bold inline-flex items-center gap-2"><button type="button" data-id="${sid}" onclick="addCart(this.dataset.id,-1)" aria-label="Decrease quantity">−</button><span>${qty}</span><button type="button" data-id="${sid}" onclick="addCart(this.dataset.id,1)" aria-label="Increase quantity">+</button></div>`
                        : `<button type="button" data-id="${sid}" onclick="addCart(this.dataset.id,1)" class="bg-gray-900 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg">+ Add to Cart</button>`)}
                  </td>
                </tr>`;
              }).join("")}
            </tbody>
          </table>
        </div>`;
        return;
      }

      box.innerHTML = list.map(i => {
        const sid = escapeHtml(String(i.id));
        const qty = cart[String(i.id)] || 0;
        const vis = i.visible !== false;
        const rate = Math.max(0, Number(i.rate ?? i.price) || 0);
        const hasCustomMrp = Boolean(Number(i.mrp) && Number(i.mrp) > rate);
        const mrp = hasCustomMrp
          ? Number(i.mrp)
          : (Math.round((rate * 1.35) / 5) * 5 || Math.round(rate * 1.35));
        const savings = Math.max(0, mrp - rate);
        const discountPercent = mrp > rate ? Math.round(((mrp - rate) / mrp) * 100) : 0;
        const imgUrl = sanitizeImageUrl(i.image_url || i.image || "");
        const visBusy = busyPartOps.has(`vis:${i.id}`);
        const photoBusy = busyPartOps.has(`photo:${i.id}`);
        const photos = getProductDisplaySlides(i);
        const hasMultiple = photos.length > 1;
        const primaryImg = photos[0] || imgUrl;
        const activeIdx = hasMultiple ? Math.min((cardSlideMap[sid] || 0), photos.length - 1) : 0;
        if (hasMultiple) {
          cardSlideMap[sid] = activeIdx;
          if (activeIdx > 0 && !cardAutoResetTimers[sid]) {
            scheduleCardAutoReset(sid, activeIdx);
          }
        }
        const specs = typeof deriveProductSpecs === "function" ? deriveProductSpecs(i) : {};
        const hasSpecs = typeof hasAnyProductSpecs === "function" ? hasAnyProductSpecs(i) : false;

        let photoSection = "";
        if (hasMultiple) {
          photoSection = `<div id="cardSliderWrap_${sid}" class="relative w-full max-w-[400px] mx-auto aspect-square bg-gray-50 rounded-xl overflow-hidden mb-2.5 border border-gray-100 no-select select-none">
            <div id="cardScroll_${sid}" 
                 onscroll="handleCardScroll('${sid}', event)" 
                 ontouchstart="handleCardScrollTouchStart('${sid}', event)" 
                 ontouchmove="handleCardScrollTouchMove('${sid}', event)" 
                 ontouchend="handleCardScrollTouchEnd('${sid}', event)" 
                 class="w-full h-full flex overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar" 
                 style="-webkit-overflow-scrolling: touch; scrollbar-width: none; -ms-overflow-style: none; touch-action: pan-y pan-x;">
              ${photos.map((photoUrl, pIdx) => {
                const isFinal = hasSpecs && (pIdx === photos.length - 1);
                return `
                <div class="relative w-full h-full shrink-0 snap-center snap-always flex items-center justify-center">
                  <button type="button" data-id="${sid}" onclick="handleCardSlideClick('${sid}', ${pIdx}, event)" oncontextmenu="return false;" aria-label="Zoom part photo ${pIdx + 1}" class="w-full h-full block cursor-zoom-in active:opacity-95 transition-opacity" style="-webkit-touch-callout: none; -webkit-user-select: none; user-select: none; touch-action: pan-y pan-x;">
                    <img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(i.name)} photo ${pIdx + 1}" draggable="false" oncontextmenu="return false;" class="w-full h-full object-cover pointer-events-none select-none" onerror="handleImgError(this)" />
                  </button>
                  ${isFinal ? `
                  <div id="cardOverlay_${sid}" class="absolute inset-y-0 left-0 w-[55%] bg-gradient-to-r from-black/85 via-black/50 to-transparent p-3 sm:p-3.5 flex flex-col justify-center text-white z-10 pointer-events-none select-none transition-all duration-200">
                    <div class="space-y-2.5 leading-tight">
                      ${specs.bikes ? `
                      <div>
                        <div class="text-[11px] font-normal text-gray-300 leading-tight">Compatible Bike</div>
                        <div class="text-[13px] font-semibold text-white leading-snug mt-0.5">${escapeHtml(specs.bikes)}</div>
                      </div>
                      ` : ''}
                      ${specs.material ? `
                      <div>
                        <div class="text-[11px] font-normal text-gray-300 leading-tight">Material &amp; Grade</div>
                        <div class="text-[13px] font-semibold text-white leading-snug mt-0.5">${escapeHtml(specs.material)}</div>
                      </div>
                      ` : ''}
                      ${specs.colour ? `
                      <div>
                        <div class="text-[11px] font-normal text-gray-300 leading-tight">Colour &amp; Finish</div>
                        <div class="text-[13px] font-semibold text-white leading-snug mt-0.5">${escapeHtml(specs.colour)}</div>
                      </div>
                      ` : ''}
                      ${specs.warranty ? `
                      <div>
                        <div class="text-[11px] font-normal text-gray-300 leading-tight">Warranty</div>
                        <div class="text-[13px] font-semibold text-white leading-snug mt-0.5">${escapeHtml(specs.warranty)}</div>
                      </div>
                      ` : ''}
                      ${specs.categorySpec ? `
                      <div>
                        <div class="text-[11px] font-normal text-gray-300 leading-tight">Category</div>
                        <div class="text-[13px] font-semibold text-white leading-snug mt-0.5">${escapeHtml(specs.categorySpec)}</div>
                      </div>
                      ` : ''}
                    </div>
                  </div>
                  ` : ''}
                </div>`;
              }).join("")}
            </div>
            <div class="absolute top-2 right-2 bg-black/65 backdrop-blur-xs text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow pointer-events-none flex items-center gap-1 z-10">
              <span id="cardBadge_${sid}">📷 1/${photos.length}</span>
            </div>
            <button type="button" onclick="scrollCardPhoto('${sid}', -1, event)" aria-label="Previous photo" class="absolute left-1 top-1/2 -translate-y-1/2 w-7 h-10 flex items-center justify-center text-white/95 hover:text-white active:scale-90 transition z-10 select-none">
              <svg class="w-5 h-5 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button type="button" onclick="scrollCardPhoto('${sid}', 1, event)" aria-label="Next photo" class="absolute right-1 top-1/2 -translate-y-1/2 w-7 h-10 flex items-center justify-center text-white/95 hover:text-white active:scale-90 transition z-10 select-none">
              <svg class="w-5 h-5 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
            <div id="cardDots_${sid}" class="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/40 backdrop-blur-xs z-10 pointer-events-auto">
              ${photos.map((_, pIdx) => `
                <button type="button" onclick="scrollCardToSlide('${sid}', ${pIdx}, event)" class="${pIdx === 0 ? 'w-4 h-1.5 rounded-full bg-amber-400' : 'w-1.5 h-1.5 rounded-full bg-white/60 hover:bg-white'} transition-all shadow-xs" aria-label="Slide ${pIdx + 1}"></button>
              `).join('')}
            </div>
          </div>`;
        } else if (primaryImg) {
          photoSection = `<button type="button" data-id="${sid}" onclick="openPartPhotoLightbox(this.dataset.id, 0)" oncontextmenu="return false;" aria-label="Zoom part photo" class="block w-full max-w-[400px] mx-auto aspect-square bg-gray-50 rounded-xl overflow-hidden mb-2.5 border border-gray-100 cursor-zoom-in no-select active:scale-[0.99] transition-transform" style="-webkit-touch-callout: none; -webkit-user-select: none; user-select: none; touch-action: manipulation;"><img src="${escapeHtml(primaryImg)}" alt="${escapeHtml(i.name)}" draggable="false" oncontextmenu="return false;" class="w-full h-full object-cover pointer-events-none select-none" onerror="handleImgError(this)" /></button>`;
        }
        return `<div class="bg-white rounded-2xl p-3 border ${!vis?'border-red-400 bg-red-50/40':'border-gray-200'}">
          <div class="flex justify-between items-center gap-1.5 mb-1.5">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="bg-gray-900 text-white text-[10px] font-bold px-2 py-0.5 rounded">${escapeHtml(i.serial_code || i.code)}</span>
              ${visualMatchedIds && visualMatchedIds.has(String(i.id)) ? `<span class="bg-emerald-600 text-white text-[10px] font-extrabold px-1.5 py-0.5 rounded shadow-2xs">📷 Photo Match</span>` : ''}
              ${isAdmin ? `
                <button type="button" data-id="${sid}" onclick="openPartForm(this.dataset.id)" class="bg-gray-100 border text-[10px] font-bold px-2 py-0.5 rounded">Edit</button>
                <button type="button" data-id="${sid}" ${visBusy ? "disabled" : ""} onclick="toggleVis(this.dataset.id)" class="text-[10px] font-bold px-2 py-0.5 rounded ${visBusy ? "opacity-50" : ""} ${vis?'bg-emerald-100 text-emerald-800':'bg-red-100 text-red-700'}">${vis?'SHOW':'HIDE'}</button>
                <button type="button" data-id="${sid}" ${photoBusy ? "disabled" : ""} onclick="pickPhoto(this.dataset.id)" class="bg-blue-50 text-blue-700 text-[10px] font-bold px-2 py-0.5 rounded ${photoBusy ? "opacity-50" : ""}" title="Upload or replace photo">📷</button>
                ${imgUrl ? `<button type="button" data-id="${sid}" ${photoBusy ? "disabled" : ""} onclick="removePartPhoto(this.dataset.id)" class="bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold px-2 py-0.5 rounded ${photoBusy ? "opacity-50" : ""}" title="Remove photo">✕ Photo</button>` : ''}
              ` : ''}
            </div>
            <span class="text-[10px] text-gray-500 font-semibold shrink-0">${escapeHtml(i.category)}</span>
          </div>
          ${photoSection}
          <div class="text-sm font-extrabold text-gray-900">${escapeHtml(i.name)}</div>
          <div class="text-[10px] text-emerald-800 bg-emerald-50 inline-block px-2 py-0.5 rounded font-bold mt-1">• ${escapeHtml(i.spec)}</div>
          <div class="mt-2.5 pt-2 border-t flex justify-between items-center gap-2">
            <div class="min-w-0 flex-1">
              <div class="flex items-baseline gap-1.5 flex-wrap">
                <span class="text-lg font-extrabold text-red-600 leading-tight">₹${rate}</span>
                ${mrp > rate ? `<span class="line-through text-xs text-gray-400 font-normal">₹${mrp}</span>` : ''}
              </div>
              ${savings > 0 ? `
                <div class="flex items-center gap-1.5 mt-1 flex-wrap">
                  <span class="bg-red-600 text-white text-[11px] font-bold px-1.5 py-0.5 rounded leading-none shrink-0">${discountPercent}% OFF</span>
                  <span class="bg-green-100 text-green-700 border border-green-300 text-[11px] font-bold px-1.5 py-0.5 rounded leading-none shrink-0">Save ₹${savings}</span>
                </div>
              ` : ''}
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              ${isAdmin
                ? `<button type="button" data-id="${sid}" onclick="askDeletePart(this.dataset.id)" class="bg-red-50 text-red-600 text-xs px-2.5 py-1.5 rounded-lg font-bold" title="Delete part">🗑️</button>`
                : `
                  <button type="button" data-id="${sid}" onclick="openSingleOrderCheckout(this.dataset.id)" class="bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold px-3 py-1.5 rounded-xl">WA</button>
                  ${qty > 0
                    ? `<div class="bg-gray-900 text-white rounded-xl px-2.5 py-1.5 text-xs font-bold flex items-center gap-2"><button type="button" data-id="${sid}" onclick="addCart(this.dataset.id,-1)" aria-label="Decrease quantity">−</button><span>${qty}</span><button type="button" data-id="${sid}" onclick="addCart(this.dataset.id,1)" aria-label="Increase quantity">+</button></div>`
                    : `<button type="button" data-id="${sid}" onclick="addCart(this.dataset.id,1)" class="bg-gray-900 text-white text-xs font-bold px-3.5 py-1.5 rounded-xl">+ Add to Cart</button>`}
                `}
            </div>
          </div>
        </div>`;
      }).join("");
    }

// CART & CHECKOUT (SAVES TO SUPABASE customers + customer_orders BEFORE OPENING WHATSAPP)
    let checkoutMode = "form";
    let lastPruneToastAt = 0;

    function normalizeIndianMobile(raw) {
      const digits = String(raw || "").replace(/\D/g, "");
      if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
      if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
      return digits;
    }

    function isValidIndianMobile(mobile) {
      return /^[6-9]\d{9}$/.test(String(mobile || ""));
    }

    function saveLastCustomerDetails(payload) {
      if (!payload) return;
      try {
        localStorage.setItem("gbs_last_customer", JSON.stringify({
          customer_name: String(payload.customer_name || "").trim(),
          mobile_number: String(payload.mobile_number || "").trim(),
          shop_name_or_number: String(payload.shop_name_or_number || "").trim(),
          full_address: String(payload.full_address || "").trim(),
          area_locality: String(payload.area_locality || "").trim(),
          pin_code: String(payload.pin_code || "").trim()
        }));
      } catch (err) {}
    }

    function getSavedCustomerDetails() {
      try {
        const saved = JSON.parse(localStorage.getItem("gbs_last_customer") || "null");
        if (
          saved &&
          String(saved.customer_name || "").trim() &&
          String(saved.mobile_number || "").trim() &&
          String(saved.shop_name_or_number || "").trim() &&
          String(saved.full_address || "").trim() &&
          String(saved.area_locality || "").trim() &&
          String(saved.pin_code || "").trim()
        ) {
          return {
            customer_name: String(saved.customer_name).trim(),
            mobile_number: String(saved.mobile_number).trim(),
            shop_name_or_number: String(saved.shop_name_or_number).trim(),
            full_address: String(saved.full_address).trim(),
            area_locality: String(saved.area_locality).trim(),
            pin_code: String(saved.pin_code).trim()
          };
        }
      } catch (err) {}
      return null;
    }

    function pruneUnavailableCartItems() {
      if (isAdmin) return false;
      let removedCount = 0;
      let changed = false;
      Object.keys(cart).forEach(k => {
        const qty = Math.floor(Number(cart[k])) || 0;
        const x = items.find(i => String(i.id) === String(k));
        if (qty <= 0) {
          delete cart[k];
          changed = true;
          return;
        }
        if (productsLoadedFromCloud && (!x || x.visible === false)) {
          delete cart[k];
          removedCount += 1;
          changed = true;
        } else if (x && x.visible === false) {
          delete cart[k];
          removedCount += 1;
          changed = true;
        }
      });
      if (changed) saveCartStorage();
      if (removedCount > 0 && Date.now() - lastPruneToastAt > 3000) {
        lastPruneToastAt = Date.now();
        showToast(`${removedCount} unavailable item${removedCount > 1 ? "s" : ""} removed from cart`, 3000);
      }
      return changed;
    }

    function getCartStats() {
      const validEntries = [];
      let totalQty = 0;
      let totalAmt = 0;
      getOrderedCartEntries().forEach(([k, v]) => {
        const qty = Math.floor(Number(v)) || 0;
        const x = items.find(i => String(i.id) === String(k));
        if (x && x.visible !== false && qty > 0) {
          const rate = Math.max(0, Number(x.rate ?? x.price) || 0);
          const sub = rate * qty;
          totalQty += qty;
          totalAmt += sub;
          validEntries.push({ item: x, qty, rate, sub });
        }
      });
      return {
        validEntries,
        productCount: validEntries.length,
        totalQty,
        subtotal: totalAmt,
        grandTotal: totalAmt
      };
    }

    function renderCartThumb(item, sizeClass = "w-14 h-14") {
      const imgUrl = sanitizeImageUrl(item.image_url || item.image || "");
      const sid = escapeHtml(String(item.id));
      if (imgUrl) {
        return `<button type="button" data-id="${sid}" onclick="openPartPhotoLightbox(this.dataset.id)" title="Tap to zoom photo" class="${sizeClass} rounded-xl overflow-hidden bg-white border border-gray-200 shrink-0 p-0 cursor-zoom-in"><img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(item.name)}" onerror="handleImgError(this)" class="w-full h-full object-cover" /></button>`;
      }
      return `<div class="${sizeClass} rounded-xl bg-gray-100 border border-gray-200 shrink-0 flex items-center justify-center text-gray-400" aria-hidden="true">
        <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </div>`;
    }

    function updateCartBar() {
      const { productCount, totalQty, grandTotal } = getCartStats();
      const bar = document.getElementById("cartBar");
      const badge = document.getElementById("headerCartBadge");
      const barCount = document.getElementById("cartBarCount");
      const barSummary = document.getElementById("cartSummary");

      if (badge) {
        if (!isAdmin && totalQty > 0) {
          badge.textContent = totalQty > 99 ? "99+" : String(totalQty);
          badge.title = `${productCount} product${productCount > 1 ? "s" : ""} • ${totalQty} pcs`;
          badge.classList.remove("hidden");
        } else {
          badge.classList.add("hidden");
        }
      }

      if (isAdmin || !totalQty) {
        if (bar) bar.classList.add("hidden");
        return;
      }
      if (barCount) {
        barCount.textContent = `${productCount} Product${productCount > 1 ? "s" : ""} • ${totalQty} Pcs`;
      }
      if (barSummary) {
        barSummary.textContent = `Grand Total: ₹${grandTotal}`;
      }
      if (bar) bar.classList.remove("hidden");
    }

    function addCart(id, d) {
      if (isAdmin) return;
      const key = String(id);
      if (d > 0) {
        const part = items.find(i => String(i.id) === key);
        if (!part || part.visible === false) {
          showToast("This part is currently unavailable.", 2400, true);
          return;
        }
      }
      const prev = Math.floor(Number(cart[key])) || 0;
      const n = Math.min(999, prev + d);
      if (n <= 0) {
        delete cart[key];
        cartOrder = cartOrder.filter(k => k !== key);
      } else {
        cart[key] = n;
        if (prev === 0) {
          cartOrder = cartOrder.filter(k => k !== key);
          cartOrder.push(key);
        }
      }
      saveCartStorage();
      renderCatalog();
      updateCartBar();
      if (typeof updateDetailModalCart === "function") {
        updateDetailModalCart();
      }
      const drawer = document.getElementById("cartDrawerModal");
      if (drawer && !drawer.classList.contains("hidden")) {
        renderCartDrawer();
      }
      if (prev === 0 && n > 0) {
        showToast("Added to Cart ✓", 1500);
      }
    }

    function removeFromCart(id) {
      if (isAdmin) return;
      const key = String(id);
      if (cart[key]) {
        delete cart[key];
        saveCartStorage();
        renderCatalog();
        updateCartBar();
        if (typeof updateDetailModalCart === "function") {
          updateDetailModalCart();
        }
        const drawer = document.getElementById("cartDrawerModal");
        if (drawer && !drawer.classList.contains("hidden")) {
          renderCartDrawer();
        }
        showToast("Removed from Cart", 1400);
      }
    }

    function clearCartItems() {
      cart = {};
      saveCartStorage();
      renderCatalog();
      updateCartBar();
      renderCartDrawer();
      showToast("Cart cleared", 1400);
    }

    function openCartDrawer() {
      if (isAdmin) return;
      pruneUnavailableCartItems();
      renderCartDrawer();
      updateCartBar();
      const modal = document.getElementById("cartDrawerModal");
      if (modal) modal.classList.remove("hidden");
    }

    function closeCartDrawer() {
      const modal = document.getElementById("cartDrawerModal");
      if (modal) modal.classList.add("hidden");
    }

    function renderCartDrawer() {
      const listEl = document.getElementById("cartDrawerList");
      const subEl = document.getElementById("cartDrawerSubtitle");
      const footEl = document.getElementById("cartDrawerFooter");
      const prodCountEl = document.getElementById("cartDrawerProductCount");
      const subtotalEl = document.getElementById("cartDrawerSubtotal");
      const totEl = document.getElementById("cartDrawerTotal");
      if (!listEl) return;

      const { validEntries, productCount, totalQty, subtotal, grandTotal } = getCartStats();

      if (subEl) {
        subEl.textContent = productCount
          ? `${productCount} product${productCount > 1 ? "s" : ""} • ${totalQty} pcs`
          : "0 products • 0 pcs";
      }

      if (!validEntries.length) {
        if (footEl) footEl.classList.add("hidden");
        listEl.innerHTML = `<div class="py-8 text-center space-y-2.5">
          <div class="text-3xl">🛍️</div>
          <div class="text-xs font-extrabold text-gray-800">Your cart is empty</div>
          <p class="text-[11px] text-gray-500">Tap "+ Add to Cart" on spare parts to add multiple products to one order.</p>
          <button type="button" onclick="closeCartDrawer()" class="mt-2 bg-gray-900 text-white text-xs font-extrabold px-4 py-2.5 rounded-xl">← Continue Shopping</button>
        </div>`;
        return;
      }

      if (footEl) footEl.classList.remove("hidden");
      if (prodCountEl) prodCountEl.textContent = `${productCount} product${productCount > 1 ? "s" : ""} (${totalQty} pcs)`;
      if (subtotalEl) subtotalEl.textContent = `₹${subtotal}`;
      if (totEl) totEl.textContent = `₹${grandTotal}`;
      listEl.innerHTML = validEntries.map(({ item, qty, rate, sub }) => {
        const sid = escapeHtml(String(item.id));
        return `<div class="bg-gray-50 border border-gray-200 rounded-xl p-2.5 flex items-start gap-2.5">
          ${renderCartThumb(item, "w-14 h-14")}
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="text-xs font-extrabold text-gray-900 leading-snug line-clamp-2">${escapeHtml(item.name)}</div>
                <div class="text-[10px] text-gray-500 truncate">${escapeHtml(item.serial_code || item.code || "")}${item.spec ? " • " + escapeHtml(item.spec) : ""}</div>
              </div>
              <button type="button" data-id="${sid}" onclick="removeFromCart(this.dataset.id)" aria-label="Remove product from cart" title="Remove" class="w-7 h-7 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 text-xs font-extrabold flex items-center justify-center shrink-0">✕</button>
            </div>
            <div class="flex items-center justify-between gap-2 pt-1">
              <div>
                <div class="text-[11px] text-gray-600 font-semibold">₹${rate} × ${qty}</div>
                <div class="text-xs font-extrabold text-red-600">Subtotal: ₹${sub}</div>
              </div>
              <div class="bg-gray-900 text-white rounded-lg px-2 py-1 text-xs font-bold flex items-center gap-2 shrink-0">
                <button type="button" data-id="${sid}" onclick="addCart(this.dataset.id, -1)" aria-label="Decrease quantity" class="w-5 h-5 flex items-center justify-center">−</button>
                <span class="min-w-[16px] text-center">${qty}</span>
                <button type="button" data-id="${sid}" onclick="addCart(this.dataset.id, 1)" aria-label="Increase quantity" class="w-5 h-5 flex items-center justify-center">+</button>
              </div>
            </div>
          </div>
        </div>`;
      }).join("");
    }

    function proceedFromCartDrawer() {
      closeCartDrawer();
      openCheckout(false);
    }

    function backToCartFromCheckout() {
      if (isSubmittingOrder) return;
      closeCheckout();
      openCartDrawer();
    }

    function getActiveCheckoutEntries() {
      if (singleCheckoutItemId !== null) {
        const key = String(singleCheckoutItemId);
        const x = items.find(i => String(i.id) === key);
        if (!x || x.visible === false) return [];
        const qty = Math.max(1, Math.floor(Number(cart[key])) || 0);
        return [[key, qty]];
      }
      return getOrderedCartEntries().filter(([k, v]) => {
        const qty = Math.floor(Number(v)) || 0;
        const x = items.find(i => String(i.id) === String(k));
        return Boolean(x && x.visible !== false && qty > 0);
      });
    }

    function refreshCheckoutSummaryItems() {
      const itemsEl = document.getElementById("checkoutItems");
      const countLabel = document.getElementById("checkoutItemsCountLabel");
      const subAmtEl = document.getElementById("checkoutSubtotalAmt");
      const totAmtEl = document.getElementById("checkoutTotalAmt");
      const btn = document.getElementById("sendOrderBtn");
      if (!itemsEl) return 0;

      let tot = 0;
      let totalPcs = 0;
      let prodCount = 0;
      const entries = getActiveCheckoutEntries();

      const rowsHtml = entries.map(([k, v]) => {
        const qty = Math.floor(Number(v)) || 0;
        const x = items.find(i => String(i.id) === String(k));
        if (!x || x.visible === false || qty <= 0) return "";
        const rate = Math.max(0, Number(x.rate ?? x.price) || 0);
        const sub = rate * qty;
        tot += sub;
        totalPcs += qty;
        prodCount += 1;
        return `<div class="flex items-center justify-between gap-2 bg-gray-50 border border-gray-100 p-2 rounded-xl">
          <div class="flex items-center gap-2 min-w-0 flex-1">
            ${renderCartThumb(x, "w-10 h-10")}
            <div class="min-w-0">
              <div class="font-bold text-gray-900 truncate">${escapeHtml(x.serial_code || x.code || "")} ${escapeHtml(x.name)}</div>
              <div class="text-[10px] text-gray-500">Qty: ${qty} × ₹${rate}</div>
            </div>
          </div>
          <b class="shrink-0 text-red-600">₹${sub}</b>
        </div>`;
      }).join("");

      if (prodCount === 0) {
        itemsEl.innerHTML = `<div class="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-3 text-center text-xs font-semibold">No available items remaining in this order.</div>`;
        if (btn && !checkoutOrderCompleted) btn.disabled = true;
      } else {
        itemsEl.innerHTML = rowsHtml;
        if (btn && !isSubmittingOrder && !checkoutOrderCompleted) btn.disabled = false;
      }

      if (countLabel) countLabel.textContent = `Subtotal (${prodCount} product${prodCount !== 1 ? "s" : ""} • ${totalPcs} pcs)`;
      if (subAmtEl) subAmtEl.textContent = `₹${tot}`;
      if (totAmtEl) totAmtEl.textContent = `₹${tot}`;
      return prodCount;
    }

    function closeCheckout() {
      if (isSubmittingOrder) return;
      singleCheckoutItemId = null;
      checkoutOrderCompleted = false;
      checkoutAttemptCustomerSaved = false;
      pendingFallbackCustomerPayload = null;
      const modal = document.getElementById("checkoutModal");
      if (modal) modal.classList.add("hidden");
      const titleEl = document.getElementById("checkoutModalTitle");
      if (titleEl) titleEl.textContent = "WhatsApp Order Details";
      const bodyContent = document.getElementById("checkoutBodyContent");
      if (bodyContent) bodyContent.classList.remove("hidden");
      const successCard = document.getElementById("checkoutSuccessCard");
      if (successCard) successCard.classList.add("hidden");
      const detailsPanel = document.getElementById("checkoutSuccessDetailsPanel");
      if (detailsPanel) detailsPanel.classList.add("hidden");
      const statusEl = document.getElementById("checkoutStatusBox");
      if (statusEl) { statusEl.classList.add("hidden"); statusEl.innerHTML = ""; }
      const errEl = document.getElementById("checkoutErr");
      if (errEl) { errEl.classList.add("hidden"); errEl.textContent = ""; }
      const editCartBtn = document.getElementById("checkoutEditCartBtn");
      if (editCartBtn) {
        editCartBtn.disabled = false;
        editCartBtn.classList.remove("hidden");
      }
      const btn = document.getElementById("sendOrderBtn");
      if (btn) {
        btn.classList.remove("hidden");
        btn.disabled = false;
        btn.textContent = "💬 Place Order on WhatsApp";
      }
    }

    function openSingleOrderCheckout(id) {
      if (isAdmin) return;
      const part = items.find(i => String(i.id) === String(id));
      if (!part || part.visible === false) {
        showToast("This part is currently unavailable.", 2400, true);
        return;
      }
      singleCheckoutItemId = String(id);
      openCheckout(true);
    }

    function applyCheckoutModeUI(mode) {
      checkoutMode = mode;
      const saved = getSavedCustomerDetails();
      const titleEl = document.getElementById("checkoutModalTitle");
      const savedCard = document.getElementById("checkoutSavedCard");
      const savedBody = document.getElementById("checkoutSavedDetailsBody");
      const formWrap = document.getElementById("checkoutFormFields");
      const backWrap = document.getElementById("checkoutBackToSummaryWrap");
      const btn = document.getElementById("sendOrderBtn");

      if (mode === "summary" && saved) {
        if (titleEl) titleEl.textContent = "Order Summary & Confirm";
        if (savedCard) savedCard.classList.remove("hidden");
        if (formWrap) formWrap.classList.add("hidden");
        if (backWrap) backWrap.classList.add("hidden");
        if (savedBody) {
          savedBody.innerHTML = `
            <div class="font-extrabold text-gray-900">${escapeHtml(saved.customer_name)} • <span class="text-red-600">${escapeHtml(saved.mobile_number)}</span></div>
            <div><b>Shop:</b> ${escapeHtml(saved.shop_name_or_number)}</div>
            <div><b>Address:</b> ${escapeHtml(saved.full_address)}</div>
            <div class="text-[11px] text-gray-500">${escapeHtml(saved.area_locality)} • PIN ${escapeHtml(saved.pin_code)}</div>
          `;
        }
        if (btn && !isSubmittingOrder) btn.textContent = "💬 Place Order on WhatsApp";
      } else {
        if (titleEl) titleEl.textContent = saved ? "Edit Delivery Details" : "WhatsApp Order Details";
        if (savedCard) savedCard.classList.add("hidden");
        if (formWrap) formWrap.classList.remove("hidden");
        if (backWrap) backWrap.classList.toggle("hidden", !saved);
        if (btn && !isSubmittingOrder) btn.textContent = "💬 Place Order on WhatsApp";
      }
    }

    function switchCheckoutToEdit() {
      if (isSubmittingOrder || checkoutOrderCompleted) return;
      applyCheckoutModeUI("form");
      const nameInput = document.getElementById("cName");
      if (nameInput) nameInput.focus();
    }

    function switchCheckoutToSummary() {
      if (isSubmittingOrder || checkoutOrderCompleted) return;
      const saved = getSavedCustomerDetails();
      if (saved) {
        document.getElementById("cName").value = saved.customer_name;
        document.getElementById("cPhone").value = saved.mobile_number;
        document.getElementById("cShop").value = saved.shop_name_or_number;
        document.getElementById("cAddress").value = saved.full_address;
        document.getElementById("cArea").value = saved.area_locality;
        document.getElementById("cPin").value = saved.pin_code;
        document.getElementById("checkoutErr").classList.add("hidden");
        applyCheckoutModeUI("summary");
      }
    }

    function openCheckout(isSingle = false) {
      if (isAdmin) return;
      if (!isSingle) {
        singleCheckoutItemId = null;
        pruneUnavailableCartItems();
      }
      checkoutOrderCompleted = false;
      checkoutAttemptCustomerSaved = false;
      pendingFallbackCustomerPayload = null;

      const prodCount = refreshCheckoutSummaryItems();
      if (prodCount === 0) {
        singleCheckoutItemId = null;
        showToast("Your cart has no available items.", 2400, true);
        return;
      }

      const titleEl = document.getElementById("checkoutModalTitle");
      if (titleEl) titleEl.textContent = "WhatsApp Order Details";
      const bodyContent = document.getElementById("checkoutBodyContent");
      if (bodyContent) bodyContent.classList.remove("hidden");
      const successCard = document.getElementById("checkoutSuccessCard");
      if (successCard) successCard.classList.add("hidden");
      const detailsPanel = document.getElementById("checkoutSuccessDetailsPanel");
      if (detailsPanel) detailsPanel.classList.add("hidden");

      const editCartBtn = document.getElementById("checkoutEditCartBtn");
      if (editCartBtn) {
        editCartBtn.disabled = false;
        editCartBtn.classList.toggle("hidden", isSingle);
      }
      document.getElementById("checkoutErr").classList.add("hidden");
      const statusEl = document.getElementById("checkoutStatusBox");
      if (statusEl) { statusEl.classList.add("hidden"); statusEl.innerHTML = ""; }
      const btn = document.getElementById("sendOrderBtn");
      if (btn) { btn.classList.remove("hidden"); btn.disabled = false; }

      const saved = getSavedCustomerDetails();
      if (saved) {
        document.getElementById("cName").value = saved.customer_name;
        document.getElementById("cPhone").value = saved.mobile_number;
        document.getElementById("cShop").value = saved.shop_name_or_number;
        document.getElementById("cAddress").value = saved.full_address;
        document.getElementById("cArea").value = saved.area_locality;
        document.getElementById("cPin").value = saved.pin_code;
        applyCheckoutModeUI("summary");
      } else {
        applyCheckoutModeUI("form");
      }

      document.getElementById("checkoutModal").classList.remove("hidden");
    }

    function openWhatsAppUrl(waUrl) {
      try {
        const link = document.createElement("a");
        link.href = waUrl;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      } catch (err) {}
    }

    async function sendWhatsAppOrder() {
      if (isAdmin || isSubmittingOrder || checkoutOrderCompleted) return;

      const isSingleOrder = singleCheckoutItemId !== null;
      const targetSingleId = singleCheckoutItemId;

      const customer_name = document.getElementById("cName").value.trim().slice(0, 120);
      const rawMobile = document.getElementById("cPhone").value.trim();
      const shop_name_or_number = document.getElementById("cShop").value.trim().slice(0, 160);
      const full_address = document.getElementById("cAddress").value.trim().slice(0, 300);
      const area_locality = document.getElementById("cArea").value.trim().slice(0, 120);
      const pin_code = document.getElementById("cPin").value.trim();
      const errEl = document.getElementById("checkoutErr");
      const statusEl = document.getElementById("checkoutStatusBox");

      if (!customer_name || !rawMobile || !shop_name_or_number || !full_address || !area_locality || !pin_code) {
        if (checkoutMode === "summary") applyCheckoutModeUI("form");
        errEl.textContent = "Please fill all required customer & address fields (*)";
        errEl.classList.remove("hidden");
        return;
      }

      const mobile_number = normalizeIndianMobile(rawMobile);
      if (!isValidIndianMobile(mobile_number)) {
        if (checkoutMode === "summary") applyCheckoutModeUI("form");
        errEl.textContent = "Please enter a valid 10-digit Indian mobile number (starts with 6-9).";
        errEl.classList.remove("hidden");
        return;
      }
      if (!/^\d{6}$/.test(pin_code)) {
        if (checkoutMode === "summary") applyCheckoutModeUI("form");
        errEl.textContent = "Please enter a valid 6-digit Pin Code.";
        errEl.classList.remove("hidden");
        return;
      }
      errEl.classList.add("hidden");

      const orderItems = [];
      let total_amount = 0;
      getActiveCheckoutEntries().forEach(([k, v]) => {
        const qty = Math.min(999, Math.max(0, Math.floor(Number(v)) || 0));
        const x = items.find(i => String(i.id) === String(k));
        if (x && x.visible !== false && qty > 0) {
          const rate = Math.max(0, Number(x.rate ?? x.price) || 0);
          const subtotal = rate * qty;
          const code = x.serial_code || x.code || "";
          const image = sanitizeImageUrl(x.image_url || x.image || "");
          total_amount += subtotal;
          orderItems.push({
            id: x.id,
            code,
            serial_code: code,
            name: x.name,
            spec: x.spec,
            price: rate,
            rate,
            qty,
            subtotal,
            image
          });
        }
      });

      if (!orderItems.length) {
        errEl.textContent = "Your cart has no available items.";
        errEl.classList.remove("hidden");
        return;
      }

      const customerDetailsPayload = {
        customer_name,
        mobile_number,
        shop_name_or_number,
        full_address,
        area_locality,
        pin_code
      };
      pendingFallbackCustomerPayload = {
        details: customerDetailsPayload,
        isSingleOrder,
        targetSingleId
      };

      isSubmittingOrder = true;
      const btn = document.getElementById("sendOrderBtn");
      const editCartBtn = document.getElementById("checkoutEditCartBtn");
      if (btn) { btn.disabled = true; btn.textContent = "Saving order to cloud..."; }
      if (editCartBtn) editCartBtn.disabled = true;
      if (statusEl) {
        statusEl.className = "rounded-xl p-3 text-xs bg-blue-50 border border-blue-200 text-blue-800 font-bold";
        statusEl.textContent = "⏳ Saving your order to cloud...";
      }

      let cloudSaved = false;
      let cloudErrorObj = null;

      try {
        if (sb) {
          const nowIso = new Date().toISOString();
          let custErr = null;

          if (!checkoutAttemptCustomerSaved) {
            const custPayload = {
              customer_name,
              mobile_number,
              shop_name_or_number,
              full_address,
              area_locality,
              pin_code,
              total_orders: 1,
              last_order_at: nowIso
            };

            // Strict anon INSERT-only compatibility: insert new customer row; if mobile already exists (23505), proceed cleanly to order insert
            const { error: insErr } = await sb.from("customers").insert(custPayload);
            if (insErr && insErr.code !== "23505") {
              custErr = insErr;
            }

            if (custErr) {
              console.warn("Customer save error:", custErr);
              cloudErrorObj = {
                code: custErr.code || "",
                context: "customers",
                message: custErr.message || "Customer save failed"
              };
            } else {
              checkoutAttemptCustomerSaved = true;
            }
          }

          const { error: orderErr } = await sb.from("customer_orders").insert({
            customer_name,
            mobile_number,
            shop_name_or_number,
            full_address,
            area_locality,
            pin_code,
            items: orderItems,
            total_amount
          });

          if (!orderErr && !custErr) {
            cloudSaved = true;
            crmLoaded = false;
            setLastCrmError(null);
          } else if (orderErr) {
            console.warn("Order insert error:", orderErr);
            cloudErrorObj = {
              code: orderErr.code || cloudErrorObj?.code || "",
              context: custErr ? "customers & customer_orders" : "customer_orders",
              message: custErr ? `${custErr.message} | ${orderErr.message}` : (orderErr.message || "Order save failed")
            };
          }
        } else {
          cloudErrorObj = { code: "", context: "Supabase", message: "Supabase client not initialized." };
        }
      } catch (err) {
        console.warn("Supabase checkout save error:", err);
        cloudErrorObj = {
          code: err.code || "",
          context: "checkout",
          message: err.message || "Cloud save failed"
        };
      } finally {
        isSubmittingOrder = false;
        if (editCartBtn) editCartBtn.disabled = false;
      }

      const addressLine = `${full_address}${area_locality ? `, ${area_locality}` : ""}${pin_code ? ` - ${pin_code}` : ""}`;
      const itemBlocks = orderItems.map((it, idx) => {
        const codePrefix = it.code ? `${it.code} ` : "";
        return `${idx + 1}. *${codePrefix}${it.name}*\n   Qty: ${it.qty} × ₹${it.price} = *₹${it.subtotal}*`;
      }).join("\n\n");

      const msg = [
        `*NEW ORDER - GHUMO BIKE STORE*`,
        `*Customer:* ${customer_name} (${mobile_number})`,
        `*Shop:* ${shop_name_or_number}`,
        `*Address:* ${addressLine}`,
        `---`,
        itemBlocks,
        `---`,
        `*Grand Total: ₹${total_amount}*`
      ].join("\n");

      const waUrl = `https://wa.me/91${WA_NUM}?text=${encodeURIComponent(msg)}`;
      if (pendingFallbackCustomerPayload) {
        pendingFallbackCustomerPayload.orderItems = orderItems;
        pendingFallbackCustomerPayload.total_amount = total_amount;
        pendingFallbackCustomerPayload.waUrl = waUrl;
      }

      if (cloudSaved) {
        checkoutOrderCompleted = true;
        saveLastCustomerDetails(customerDetailsPayload);

        if (!isSingleOrder) {
          cart = {};
          saveCartStorage();
        } else if (targetSingleId && cart[String(targetSingleId)]) {
          delete cart[String(targetSingleId)];
          saveCartStorage();
        }
        renderCatalog();
        updateCartBar();
        showToast("Order Saved to Cloud ✓");
        showCheckoutSuccessUI({
          customer_name,
          mobile_number,
          shop_name_or_number,
          full_address,
          area_locality,
          pin_code,
          items: orderItems,
          total_amount,
          waUrl
        });
        openWhatsAppUrl(waUrl);
        return;
      }

      if (cloudErrorObj) {
        setLastCrmError(cloudErrorObj);
        const prefix = cloudErrorObj.code ? `[${cloudErrorObj.code}] ` : "";
        const errText = `${prefix}${cloudErrorObj.message}`;
        if (btn) {
          btn.disabled = false;
          btn.textContent = "↻ Retry Cloud Save";
        }
        if (statusEl) {
          statusEl.className = "rounded-xl p-3 text-xs bg-red-50 border border-red-200 text-red-700 space-y-2";
          statusEl.innerHTML = `<div class="font-extrabold">⚠️ Cloud Save Failed (${escapeHtml(cloudErrorObj.context || "Cloud")})</div>
            <p class="text-[11px] break-words">${escapeHtml(errText)}</p>
            <a href="${escapeHtml(waUrl)}" target="_blank" rel="noopener noreferrer" onclick="completeFallbackWhatsAppOrder()" class="block w-full text-center bg-green-600 hover:bg-green-700 text-white font-extrabold py-2.5 rounded-lg">💬 Continue &amp; Place Order on WhatsApp →</a>`;
        }
        showToast(`Cloud save failed: ${errText}`, 5500, true);
      }
    }

    function completeFallbackWhatsAppOrder() {
      const pending = pendingFallbackCustomerPayload;
      if (pending && pending.details) {
        saveLastCustomerDetails(pending.details);
        if (!pending.isSingleOrder) {
          cart = {};
          saveCartStorage();
        } else if (pending.targetSingleId && cart[String(pending.targetSingleId)]) {
          delete cart[String(pending.targetSingleId)];
          saveCartStorage();
        }
        renderCatalog();
        updateCartBar();
        showCheckoutSuccessUI({
          customer_name: pending.details.customer_name,
          mobile_number: pending.details.mobile_number,
          shop_name_or_number: pending.details.shop_name_or_number,
          full_address: pending.details.full_address,
          area_locality: pending.details.area_locality,
          pin_code: pending.details.pin_code,
          items: pending.orderItems || [],
          total_amount: pending.total_amount || 0,
          waUrl: pending.waUrl || `https://wa.me/91${WA_NUM}`
        });
        return;
      } else if (singleCheckoutItemId === null) {
        cart = {};
        saveCartStorage();
        renderCatalog();
        updateCartBar();
      }
      checkoutOrderCompleted = true;
      setTimeout(closeCheckout, 350);
    }

    function showCheckoutSuccessUI(data) {
      if (!data) return;
      checkoutOrderCompleted = true;
      const bodyContent = document.getElementById("checkoutBodyContent");
      if (bodyContent) bodyContent.classList.add("hidden");

      const titleEl = document.getElementById("checkoutModalTitle");
      if (titleEl) titleEl.textContent = "Order Placed Successfully ✅";

      const successCard = document.getElementById("checkoutSuccessCard");
      if (successCard) successCard.classList.remove("hidden");

      const waLink = document.getElementById("checkoutSuccessWaLink");
      if (waLink && data.waUrl) {
        waLink.href = data.waUrl;
      }

      const custInfo = document.getElementById("successCustInfo");
      if (custInfo) {
        const custName = escapeHtml(data.customer_name || "Customer");
        const mobile = escapeHtml(data.mobile_number || "");
        const shop = escapeHtml(data.shop_name_or_number || "");
        custInfo.innerHTML = `<span class="text-gray-900 font-extrabold">${custName}</span> • <span class="text-emerald-700 font-bold">${mobile}</span>${shop ? `<div class="text-[11px] text-gray-700 font-semibold mt-0.5">Shop/House: ${shop}</div>` : ""}`;
      }

      const custAddr = document.getElementById("successCustAddr");
      if (custAddr) {
        const addrParts = [
          data.full_address,
          data.area_locality,
          data.pin_code ? `PIN ${data.pin_code}` : ""
        ].filter(Boolean);
        custAddr.textContent = addrParts.join(", ") || "Delivery Address Provided";
      }

      const itemsList = document.getElementById("successItemsList");
      if (itemsList && Array.isArray(data.items)) {
        if (!data.items.length) {
          itemsList.innerHTML = `<div class="text-gray-500 py-1 italic">Order details recorded.</div>`;
        } else {
          itemsList.innerHTML = data.items.map((it) => {
            const code = it.code || it.serial_code || "";
            const codeBadge = code ? `<span class="bg-gray-200 text-gray-700 px-1 py-0.5 rounded text-[9px] font-bold mr-1">${escapeHtml(code)}</span>` : "";
            const name = escapeHtml(it.name || "Part");
            const qty = Math.max(1, Number(it.qty) || 1);
            const price = Math.max(0, Number(it.price ?? it.rate) || 0);
            const subtotal = Math.max(0, Number(it.subtotal) || (qty * price));
            return `<div class="flex items-center justify-between py-1.5 border-b border-gray-100 last:border-b-0">
              <div class="flex-1 pr-2">
                <div class="font-bold text-gray-900 leading-snug">${codeBadge}${name}</div>
                <div class="text-[10px] text-gray-500">Qty: ${qty} × ₹${price}</div>
              </div>
              <div class="font-extrabold text-gray-900">₹${subtotal}</div>
            </div>`;
          }).join("");
        }
      }

      const totalAmt = document.getElementById("successTotalAmt");
      if (totalAmt) {
        totalAmt.textContent = `₹${data.total_amount || 0}`;
      }

      const detailsPanel = document.getElementById("checkoutSuccessDetailsPanel");
      if (detailsPanel) detailsPanel.classList.add("hidden");
      const arrow = document.getElementById("toggleOrderDetailsArrow");
      if (arrow) arrow.textContent = "▼";
      const label = document.getElementById("toggleOrderDetailsLabel");
      if (label) label.textContent = "📋 View Details";

      const modalBox = document.querySelector("#checkoutModal > div");
      if (modalBox) modalBox.scrollTop = 0;
    }

    function toggleCheckoutOrderDetails() {
      const panel = document.getElementById("checkoutSuccessDetailsPanel");
      const arrow = document.getElementById("toggleOrderDetailsArrow");
      const label = document.getElementById("toggleOrderDetailsLabel");
      if (!panel) return;
      const isHidden = panel.classList.contains("hidden");
      if (isHidden) {
        panel.classList.remove("hidden");
        if (arrow) arrow.textContent = "▲";
        if (label) label.textContent = "📋 Hide Details";
      } else {
        panel.classList.add("hidden");
        if (arrow) arrow.textContent = "▼";
        if (label) label.textContent = "📋 View Details";
      }
    }

    window.showCheckoutSuccessUI = showCheckoutSuccessUI;
    window.toggleCheckoutOrderDetails = toggleCheckoutOrderDetails;
    window.closeCheckout = closeCheckout;
    window.openCheckout = openCheckout;
    window.openSingleOrderCheckout = openSingleOrderCheckout;
    window.sendWhatsAppOrder = sendWhatsAppOrder;
    window.completeFallbackWhatsAppOrder = completeFallbackWhatsAppOrder;

    window.openPartPhotoLightbox = openPartPhotoLightbox;
    window.closePhotoLightbox = closePhotoLightbox;
    window.openPhotoLightboxUrl = openPhotoLightboxUrl;
    window.toggleLightboxDetails = toggleLightboxDetails;
    window.toggleLightboxZoom = toggleLightboxZoom;
    window.resetLightboxZoom = resetLightboxZoom;
    window.toggleLightboxZoomAt = toggleLightboxZoomAt;
    window.handleLbTouchStart = handleLbTouchStart;
    window.handleLbTouchMove = handleLbTouchMove;
    window.handleLbTouchEnd = handleLbTouchEnd;
    window.handleLbMouseDown = handleLbMouseDown;
    window.handleLbMouseMove = handleLbMouseMove;
    window.handleLbMouseUp = handleLbMouseUp;
    window.handleLbWheel = handleLbWheel;
    window.handleLbDblClick = handleLbDblClick;
    window.handleLightboxImageClick = toggleLightboxZoom;
    window.handleLightboxTouchStart = handleLbTouchStart;
    window.handleLightboxTouchEnd = handleLbTouchEnd;
    window.slideLightboxPhoto = slideLightboxPhoto;
    window.renderLightboxSlide = renderLightboxSlide;
    window.updateLightboxCartAction = updateLightboxCartAction;
    window.updateDetailModalCart = updateLightboxCartAction;

    window.openProductDetailsModal = openPartPhotoLightbox;
    window.closeProductDetailsModal = closePhotoLightbox;
    window.slideProductPhoto = slideLightboxPhoto;
    window.goToProductSlide = renderLightboxSlide;
    window.handleSliderTouchStart = handleLbTouchStart;
    window.handleSliderTouchEnd = handleLbTouchEnd;
    window.getPartPhotos = getPartPhotos;
    window.handleCardTouchStart = handleCardTouchStart;
    window.handleCardTouchEnd = handleCardTouchEnd;
    window.handleCardImageClick = handleCardImageClick;
    window.handleCardScroll = handleCardScroll;
    window.handleCardScrollTouchStart = handleCardScrollTouchStart;
    window.handleCardScrollTouchEnd = handleCardScrollTouchEnd;
    window.scrollCardPhoto = scrollCardPhoto;
    window.scrollCardToSlide = scrollCardToSlide;
    window.handleCardSlideClick = handleCardSlideClick;
    window.slideCardPhoto = slideCardPhoto;
    window.setCardPhotoSlide = setCardPhotoSlide;
    window.getProductDisplaySlides = getProductDisplaySlides;


