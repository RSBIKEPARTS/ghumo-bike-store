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
      let validImages = Array.isArray(raw) ? raw.map(u => sanitizeImageUrl(u)).filter(Boolean) : [];
      if (!validImages.length) {
        const single = sanitizeImageUrl(item.image_url || item.image || "");
        if (single) validImages.push(single);
      }
      if (!validImages.length) return [];

      // Universal Auto-Duplicate & Last-Slide Info Overlay (Every Product):
      // 1. If 1 image: duplicate that single image to create 2 slides (1/2, 2/2)
      if (validImages.length === 1) {
        return [validImages[0], validImages[0]];
      }
      // 2. If 2 images: duplicate the 2nd image to create 3 slides (1/3, 2/3, 3/3)
      if (validImages.length === 2) {
        return [validImages[0], validImages[1], validImages[1]];
      }
      // 3. If >= 3 images: use first 3 uploaded images with NO extra duplicate (1/3, 2/3, 3/3)
      return [validImages[0], validImages[1], validImages[2]];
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
    let adminTab = "overview";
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
    let currentFilteredCatalogItems = [];
    let activeBrand = null;
    const BRAND_CATEGORIES_CACHE_KEY = "ghumo_brand_categories_cache";
    const DEFAULT_BRAND_CATEGORIES = [
      { id: "hero", name: "Hero", logo_url: "", sort_order: 1, is_published: true },
      { id: "honda", name: "Honda", logo_url: "", sort_order: 2, is_published: true },
      { id: "bajaj", name: "Bajaj", logo_url: "", sort_order: 3, is_published: true },
      { id: "tvs", name: "TVS", logo_url: "", sort_order: 4, is_published: true },
      { id: "yamaha", name: "Yamaha", logo_url: "", sort_order: 5, is_published: true },
      { id: "suzuki", name: "Suzuki", logo_url: "", sort_order: 6, is_published: true },
      { id: "royal-enfield", name: "Royal Enfield", logo_url: "", sort_order: 7, is_published: true }
    ];

    function loadBrandCategoriesCache() {
      try {
        const raw = localStorage.getItem(BRAND_CATEGORIES_CACHE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch (e) {}
      return DEFAULT_BRAND_CATEGORIES.map(b => ({ ...b }));
    }

    function saveBrandCategoriesCache(list) {
      try {
        localStorage.setItem(BRAND_CATEGORIES_CACHE_KEY, JSON.stringify(list));
      } catch (e) {}
    }

    var brandCategories = loadBrandCategoriesCache();

    async function loadBrandCategoriesFromSupabase() {
      if (!sb) {
        brandCategories = loadBrandCategoriesCache();
        renderBrandStrip();
        if (typeof renderAdminBrandCategories === "function") renderAdminBrandCategories();
        return;
      }
      try {
        // Query public.brands first (ordered by display_order)
        let { data, error } = await sb
          .from("brands")
          .select("*")
          .order("display_order", { ascending: true });

        // Fallback to brand_categories if brands table does not exist yet
        if (error) {
          const fallback = await sb
            .from("brand_categories")
            .select("*")
            .order("sort_order", { ascending: true });
          if (!fallback.error && Array.isArray(fallback.data) && fallback.data.length > 0) {
            data = fallback.data;
            error = null;
          }
        }

        if (!error && Array.isArray(data) && data.length > 0) {
          brandCategories = data.map(b => ({
            id: String(b.id),
            name: String(b.name || "").trim() || "Brand",
            logo_url: String(b.logo_url || ""),
            display_order: Number(b.display_order ?? b.sort_order) || 0,
            sort_order: Number(b.display_order ?? b.sort_order) || 0,
            is_published: b.is_published !== false,
            created_at: b.created_at || new Date().toISOString()
          }));
          saveBrandCategoriesCache(brandCategories);
        } else if (!error && Array.isArray(data) && data.length === 0) {
          // If public.brands exists in Supabase but has 0 rows, auto-seed default brands
          try {
            const seedRows = DEFAULT_BRAND_CATEGORIES.map(b => ({
              id: b.id,
              name: b.name,
              logo_url: b.logo_url || "",
              display_order: b.sort_order
            }));
            await sb.from("brands").upsert(seedRows);
            brandCategories = seedRows.map(b => ({
              ...b,
              sort_order: b.display_order,
              is_published: true
            }));
            saveBrandCategoriesCache(brandCategories);
          } catch (seedErr) {
            brandCategories = loadBrandCategoriesCache();
          }
        } else {
          brandCategories = loadBrandCategoriesCache();
        }
      } catch (err) {
        console.warn("Brand categories fetch notice (using cache/default):", err);
        brandCategories = loadBrandCategoriesCache();
      }
      renderBrandStrip();
      if (typeof renderAdminBrandCategories === "function") renderAdminBrandCategories();
    }

    const BRAND_LIST = ["Hero", "Honda", "Bajaj", "TVS", "Yamaha", "Suzuki", "Royal Enfield", "More"];
    const BRAND_KEYWORDS = {
      "Hero": ["hero", "splendor", "spl", "passion", "deluxe", "glamour", "hf deluxe", "pleasure", "xtreme", "maestro", "super spl"],
      "Honda": ["honda", "shine", "unicorn", "activa", "sp 125", "cb shine", "dio", "dream", "hornet"],
      "Bajaj": ["bajaj", "pulsar", "platina", "discover", "avenger", "ct 100", "ct100", "boxer", "dominar"],
      "TVS": ["tvs", "apache", "jupiter", "star city", "xl 100", "xl100", "raider", "sport", "ntorq"],
      "Yamaha": ["yamaha", "fz", "r15", "mt-15", "mt15", "ray", "saluto", "crux", "rx 100"],
      "Suzuki": ["suzuki", "access", "gixxer", "burgman", "hayate"],
      "Royal Enfield": ["royal enfield", "bullet", "classic", "classic 350", "hunter", "meteor", "himalayan", "re "],
      "More": ["ktm", "jawa", "yezdi", "vespa", "aprilia", "mahindra", "kawasaki", "bmw", "universal"]
    };

    function getBrandCardSvg(brand) {
      switch (brand) {
        case "Hero":
          return `<svg viewBox="0 0 60 38" class="h-9 w-auto max-w-full" fill="none" xmlns="http://www.w3.org/2000/svg">
            <g transform="translate(5, 0)">
              <path d="M20 4 L24.5 4 L24.5 18 L20 18 Z" fill="#dc2626"/>
              <polygon points="20,11 25,6 25,11" fill="#dc2626"/>
              <polygon points="25.5,6 30.5,11 25.5,11" fill="#0f172a"/>
              <path d="M26 4 L30.5 4 L30.5 18 L26 18 Z" fill="#0f172a"/>
            </g>
            <text x="30" y="32" text-anchor="middle" font-family="'Arial Black', system-ui, sans-serif" font-weight="900" font-size="11" fill="#dc2626" letter-spacing="-0.3">Hero</text>
          </svg>`;
        case "Honda":
          return `<svg viewBox="0 0 60 38" class="h-9 w-auto max-w-full" fill="none" xmlns="http://www.w3.org/2000/svg">
            <g fill="#dc2626">
              <path d="M15 16 C23 12 34 6 45 4 C38 8 30 11 19 16 Z"/>
              <path d="M16 17.5 C24 14 34 10 42 8.5 C36 11 28 14 19 18 Z"/>
              <path d="M18 19 C25 16.5 33 13.5 39 13 C34 15 27 17 19 19.5 Z"/>
              <path d="M18 19.5 C19 21.5 22 22 24 21.5 C22 20.5 20.5 20 19 19.5 Z"/>
            </g>
            <text x="30" y="32" text-anchor="middle" font-family="'Arial Black', system-ui, sans-serif" font-weight="900" font-size="9" fill="#dc2626" letter-spacing="0.8">HONDA</text>
          </svg>`;
        case "Bajaj":
          return `<svg viewBox="0 0 60 38" class="h-9 w-auto max-w-full" fill="none" xmlns="http://www.w3.org/2000/svg">
            <g fill="#1d4ed8">
              <polygon points="23,4 33,4 38,10 31,10 27,6 32,6 30,8.5 24,8.5"/>
              <polygon points="23,18 33,18 38,12 31,12 27,16 32,16 30,13.5 24,13.5"/>
            </g>
            <text x="30" y="32" text-anchor="middle" font-family="'Arial Black', system-ui, sans-serif" font-weight="900" font-size="8.5" fill="#1d4ed8" letter-spacing="0.8">BAJAJ</text>
          </svg>`;
        case "TVS":
          return `<svg viewBox="0 0 60 38" class="h-9 w-auto max-w-full" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M18 13 C18 13 21 10 24 9.5 C26 7.5 27 6 28 5 C29 6 30 7 29 8 C31 7 33 6 35 6 C34 7.5 32 8.5 31 9.5 C34 9 37 8.5 40 8 C37 10.5 33 12 30 13 C34 14 38 15 42 14.5 C37 17.5 30 17 26 15.5 C24 17.5 22 19 20 20 C21 17.5 20 15.5 18 13 Z" fill="#dc2626"/>
            <text x="30" y="32" text-anchor="middle" font-family="'Arial Black', system-ui, sans-serif" font-weight="900" font-style="italic" font-size="11.5" fill="#051329" letter-spacing="0.5">TVS</text>
          </svg>`;
        case "Yamaha":
          return `<svg viewBox="0 0 60 38" class="h-9 w-auto max-w-full" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="30" cy="11.5" r="8.5" stroke="#dc2626" stroke-width="1.8" fill="none"/>
            <circle cx="30" cy="11.5" r="1.6" fill="#dc2626"/>
            <line x1="30" y1="11.5" x2="30" y2="4" stroke="#dc2626" stroke-width="1.5"/>
            <path d="M28 4 L28 7 L32 7 L32 4" stroke="#dc2626" stroke-width="1.2" fill="none"/>
            <line x1="30" y1="11.5" x2="23.5" y2="15.2" stroke="#dc2626" stroke-width="1.5"/>
            <path d="M22.5 13.8 L24.8 15.2 L23 18.2" stroke="#dc2626" stroke-width="1.2" fill="none"/>
            <line x1="30" y1="11.5" x2="36.5" y2="15.2" stroke="#dc2626" stroke-width="1.5"/>
            <path d="M37.5 13.8 L35.2 15.2 L37 18.2" stroke="#dc2626" stroke-width="1.2" fill="none"/>
            <text x="30" y="32" text-anchor="middle" font-family="'Arial Black', system-ui, sans-serif" font-weight="900" font-size="8" fill="#dc2626" letter-spacing="0.5">YAMAHA</text>
          </svg>`;
        case "Suzuki":
          return `<svg viewBox="0 0 60 38" class="h-9 w-auto max-w-full" fill="none" xmlns="http://www.w3.org/2000/svg">
            <g fill="#dc2626">
              <polygon points="26,3 38,3 32,8 26,8"/>
              <polygon points="32,8 37,12 32,12 27,8"/>
              <polygon points="28,11 23,15 28,15 33,11"/>
              <polygon points="23,15 35,15 29,20 23,20"/>
            </g>
            <text x="30" y="32" text-anchor="middle" font-family="'Arial Black', system-ui, sans-serif" font-weight="900" font-size="7.5" fill="#1d4ed8" letter-spacing="0.6">SUZUKI</text>
          </svg>`;
        case "Royal Enfield":
          return `<svg viewBox="0 0 60 38" class="h-9 w-auto max-w-full" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="30" cy="11.5" r="9" fill="#dc2626" stroke="#eab308" stroke-width="1.4"/>
            <circle cx="30" cy="11.5" r="7" fill="none" stroke="#eab308" stroke-width="0.6" stroke-dasharray="1.5 1"/>
            <path d="M26.5 14.5 L26.5 8.5 L29.5 8.5 C31.5 8.5 32 9.2 32 10.5 C32 11.5 31.2 12.2 30 12.2 L32.5 14.5 M28.2 8.5 L28.2 11.2 L29.5 11.2 C30.5 11.2 31 10.8 31 9.8 C31 8.8 30.5 8.5 29.5 8.5 Z" stroke="#eab308" stroke-width="1" fill="none" stroke-linejoin="round"/>
            <text x="30" y="32" text-anchor="middle" font-family="'Arial Black', system-ui, sans-serif" font-weight="900" font-size="9" fill="#dc2626" letter-spacing="0.5">RE</text>
          </svg>`;
        case "More":
          return `<svg viewBox="0 0 60 38" class="h-9 w-auto max-w-full" fill="none" xmlns="http://www.w3.org/2000/svg">
            <g fill="#051329">
              <rect x="22" y="8" width="6.5" height="6.5" rx="1.5"/>
              <rect x="31.5" y="8" width="6.5" height="6.5" rx="1.5"/>
              <rect x="22" y="17.5" width="6.5" height="6.5" rx="1.5"/>
              <rect x="31.5" y="17.5" width="6.5" height="6.5" rx="1.5"/>
            </g>
          </svg>`;
        default: {
          const initials = (brand || "B").slice(0, 3).toUpperCase();
          return `<svg viewBox="0 0 60 38" class="h-9 w-auto max-w-full" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="15" y="6" width="30" height="24" rx="6" fill="#051329"/>
            <text x="30" y="22" text-anchor="middle" font-family="'Arial Black', system-ui, sans-serif" font-weight="900" font-size="10" fill="#ffffff" letter-spacing="0.5">${escapeHtml(initials)}</text>
          </svg>`;
        }
      }
    }

    function renderBrandStrip() {
      const strip = document.getElementById("brandStrip");
      if (!strip) return;
      if (isAdmin) {
        strip.classList.add("hidden");
        strip.innerHTML = "";
        return;
      }
      strip.classList.remove("hidden");
      strip.className = "max-w-xl mx-auto px-3 py-1.5 mb-2.5 flex items-center gap-2.5 overflow-x-auto no-scrollbar";

      const publishedBrands = (brandCategories || [])
        .filter(b => b.is_published !== false)
        .sort((a, b) => (Number(a.display_order ?? a.sort_order) || 0) - (Number(b.display_order ?? b.sort_order) || 0));

      const brandsHtml = publishedBrands.map(b => {
        const isSelected = activeBrand === b.name;
        const logoMarkup = b.logo_url
          ? `<img src="${escapeHtml(b.logo_url)}" alt="${escapeHtml(b.name)}" class="w-11 h-11 object-contain" onerror="this.onerror=null; this.parentElement.innerHTML = getBrandCardSvg('${escapeHtml(b.name)}')" />`
          : getBrandCardSvg(b.name);

        return `
          <button type="button" 
                  onclick="selectBrand('${escapeHtml(b.name)}')" 
                  aria-label="${escapeHtml(b.name)}" 
                  title="${escapeHtml(b.name)}" 
                  class="w-[74px] h-[82px] shrink-0 bg-white rounded-2xl border ${isSelected ? 'border-2 border-[#051329] ring-2 ring-[#051329]/15 shadow-sm scale-105' : 'border-slate-200/80 shadow-xs hover:border-slate-300 active:scale-95'} flex flex-col items-center justify-between p-2 cursor-pointer select-none transition-all">
            <div class="h-11 w-full flex items-center justify-center">
              ${logoMarkup}
            </div>
            <span class="text-[11px] font-bold ${isSelected ? 'text-[#051329]' : 'text-slate-900'} leading-tight text-center truncate w-full">${escapeHtml(b.name)}</span>
          </button>
        `;
      }).join("");

      const isMoreSelected = activeBrand === "More";
      const moreHtml = `
        <button type="button" 
                onclick="selectBrand('More')" 
                aria-label="More" 
                title="More" 
                class="w-[74px] h-[82px] shrink-0 bg-white rounded-2xl border ${isMoreSelected ? 'border-2 border-[#051329] ring-2 ring-[#051329]/15 shadow-sm scale-105' : 'border-slate-200/80 shadow-xs hover:border-slate-300 active:scale-95'} flex flex-col items-center justify-between p-2 cursor-pointer select-none transition-all">
          <div class="h-11 w-full flex items-center justify-center">
            ${getBrandCardSvg('More')}
          </div>
          <span class="text-[11px] font-bold ${isMoreSelected ? 'text-[#051329]' : 'text-slate-900'} leading-tight text-center truncate w-full">More</span>
        </button>
      `;

      strip.innerHTML = brandsHtml + moreHtml;
    }

    // Immediately render cached brands from localStorage on page load
    try {
      if (typeof isAdmin === "undefined" || !isAdmin) {
        renderBrandStrip();
      }
    } catch (e) {}

    function selectBrand(b) {
      if (activeBrand === b) {
        activeBrand = null;
      } else {
        activeBrand = b;
      }
      renderBrandStrip();
      renderCatalog();
    }

    let activeBottomTab = "home";
    let isOffersFilterActive = false;
    const CUSTOMER_ORDERS_STORAGE_KEY = "ghumo_customer_orders_v1";

    function getStoredCustomerOrders() {
      try {
        const raw = localStorage.getItem(CUSTOMER_ORDERS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch (e) {}
      return [];
    }

    function saveCustomerOrderLocally(order) {
      if (!order) return;
      try {
        const orders = getStoredCustomerOrders();
        const exists = orders.some(o => String(o.id) === String(order.id));
        if (!exists) {
          orders.unshift(order);
          localStorage.setItem(CUSTOMER_ORDERS_STORAGE_KEY, JSON.stringify(orders.slice(0, 50)));
        }
      } catch (e) {}
    }

    function mergeSupabaseOrdersLocally(sbOrders) {
      if (!Array.isArray(sbOrders)) return;
      try {
        const local = getStoredCustomerOrders();
        const existingIds = new Set(local.map(o => String(o.id)));
        let added = false;
        sbOrders.forEach(so => {
          const rawId = String(so.id || `ORD-${so.created_at || Date.now()}`);
          const soId = rawId.startsWith("ORD-") ? rawId : `ORD-${rawId}`;
          if (!existingIds.has(soId)) {
            let itemsArr = [];
            if (Array.isArray(so.items)) itemsArr = so.items;
            else if (typeof so.items === "string") {
              try { itemsArr = JSON.parse(so.items); } catch (e) {}
            }
            local.push({
              id: soId,
              date: so.created_at || new Date().toISOString(),
              status: so.status || "Confirmed",
              customer_name: so.customer_name || "",
              mobile_number: so.mobile_number || "",
              shop_name_or_number: so.shop_name_or_number || "",
              full_address: `${so.full_address || ""}${so.area_locality ? `, ${so.area_locality}` : ""}${so.pin_code ? ` - ${so.pin_code}` : ""}`,
              items: itemsArr,
              total_amount: Number(so.total_amount) || 0
            });
            existingIds.add(soId);
            added = true;
          }
        });
        if (added) {
          local.sort((a, b) => new Date(b.date) - new Date(a.date));
          localStorage.setItem(CUSTOMER_ORDERS_STORAGE_KEY, JSON.stringify(local.slice(0, 50)));
        }
      } catch (e) {}
    }

    function formatOrderDate(dateStr) {
      try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) return dateStr || "Recent Order";
        return d.toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit"
        });
      } catch (e) {
        return dateStr || "Recent Order";
      }
    }

    function getOrderStatusBadge(status) {
      const s = String(status || "Pending").toLowerCase();
      if (s.includes("deliver")) {
        return {
          text: "Delivered",
          cls: "bg-emerald-100 text-emerald-800 border-emerald-200"
        };
      }
      if (s.includes("confirm")) {
        return {
          text: "Confirmed",
          cls: "bg-blue-100 text-blue-800 border-blue-200"
        };
      }
      return {
        text: "Pending",
        cls: "bg-amber-100 text-amber-800 border-amber-200"
      };
    }

    function getOrderTrackWaUrl(order) {
      const text = `Hello GHUMO BIKE STORE, I want to track my Order ${order.id} (Grand Total: ₹${order.total_amount || 0}). Please update me on the delivery status.`;
      return `https://wa.me/91${WA_NUM}?text=${encodeURIComponent(text)}`;
    }

    function renderMyOrdersList() {
      const listEl = document.getElementById("myOrdersList");
      const subtitleEl = document.getElementById("myOrdersSubtitle");
      const clearBtn = document.getElementById("clearMyOrdersBtn");
      const profClearBtn = document.getElementById("profClearOrdersBtn");
      if (!listEl) return;

      const orders = getStoredCustomerOrders();

      if (subtitleEl) {
        subtitleEl.textContent = orders.length
          ? `${orders.length} order${orders.length !== 1 ? "s" : ""} placed • WhatsApp & online tracking`
          : "Order tracking & purchase history";
      }

      if (clearBtn) {
        if (orders.length > 0) {
          clearBtn.classList.remove("hidden");
        } else {
          clearBtn.classList.add("hidden");
        }
      }
      if (profClearBtn) {
        if (orders.length > 0) {
          profClearBtn.classList.remove("hidden");
        } else {
          profClearBtn.classList.add("hidden");
        }
      }

      if (!orders.length) {
        listEl.innerHTML = `<div class="py-10 text-center space-y-3 bg-white rounded-xl border border-slate-200/80 p-6 shadow-xs">
          <div class="text-4xl">📦</div>
          <div class="space-y-1">
            <h3 class="text-sm font-extrabold text-gray-900">No orders placed yet</h3>
            <p class="text-xs text-gray-500 max-w-xs mx-auto">Your placed spare parts orders and WhatsApp inquiries will be listed here with live status tracking.</p>
          </div>
          <button type="button" onclick="closeMyOrdersModal(); viewAllProducts();" class="inline-block bg-[#051329] hover:bg-[#0a1e3f] text-white text-xs font-extrabold px-4 py-2.5 rounded-xl shadow-xs transition-transform active:scale-95 cursor-pointer">
            Browse Spare Parts →
          </button>
        </div>`;
        return;
      }

      listEl.innerHTML = orders.map(order => {
        const badge = getOrderStatusBadge(order.status);
        const trackUrl = getOrderTrackWaUrl(order);
        const items = Array.isArray(order.items) ? order.items : [];
        return `<div class="bg-white border border-slate-200 rounded-xl p-3 shadow-xs space-y-2.5">
          <!-- Order ID & Date -->
          <div class="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div>
              <span class="text-xs font-black text-slate-900">${escapeHtml(String(order.id))}</span>
              <div class="text-[10px] text-slate-500 font-semibold mt-0.5">${escapeHtml(formatOrderDate(order.date))}</div>
            </div>
            <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${badge.cls}">${badge.text}</span>
          </div>

          <!-- Itemized list -->
          <div class="space-y-1.5 bg-slate-50 rounded-lg p-2 border border-slate-100">
            <div class="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Ordered Items (${items.length})</div>
            ${items.map(it => `
              <div class="flex items-center justify-between text-xs text-slate-800">
                <div class="min-w-0 flex-1 truncate pr-2">
                  <span class="font-bold">${escapeHtml(it.name || "Spare Part")}</span>
                  <span class="text-[10px] text-slate-500"> × ${it.qty || 1}</span>
                </div>
                <span class="font-extrabold text-slate-900 shrink-0">₹${it.subtotal || ((it.price || it.rate || 0) * (it.qty || 1))}</span>
              </div>
            `).join("")}
          </div>

          <!-- Customer details -->
          <div class="text-[11px] text-slate-600 space-y-0.5 leading-snug">
            <div class="font-bold text-slate-800">${escapeHtml(order.customer_name || "Customer")}${order.mobile_number ? " • " + escapeHtml(order.mobile_number) : ""}</div>
            ${order.shop_name_or_number ? `<div class="text-slate-600 font-medium">${escapeHtml(order.shop_name_or_number)}</div>` : ""}
            <div class="text-slate-500 text-[10px] line-clamp-2">${escapeHtml(order.full_address || "")}</div>
          </div>

          <!-- Total & WhatsApp Track button -->
          <div class="flex items-center justify-between pt-1 border-t border-slate-100">
            <div>
              <span class="text-[9px] text-slate-400 font-bold uppercase tracking-wider">Grand Total</span>
              <div class="text-sm font-black text-red-600">₹${order.total_amount || 0}</div>
            </div>
            <a href="${escapeHtml(trackUrl)}" target="_blank" rel="noopener noreferrer" class="bg-green-600 hover:bg-green-700 text-white text-xs font-extrabold px-3 py-2 rounded-xl flex items-center gap-1.5 shadow-xs transition-transform active:scale-95 cursor-pointer">
              💬 Track on WhatsApp
            </a>
          </div>
        </div>`;
      }).join("");
    }

    let clearCustomerOrdersPending = false;
    let clearCustomerOrdersTimer = null;

    function clearMyOrderHistory(e) {
      if (e) {
        if (typeof e.preventDefault === "function") e.preventDefault();
        if (typeof e.stopPropagation === "function") e.stopPropagation();
      }
      const clearBtn = document.getElementById("clearMyOrdersBtn");
      const profClearBtn = document.getElementById("profClearOrdersBtn");

      if (!clearCustomerOrdersPending) {
        clearCustomerOrdersPending = true;
        if (clearBtn) {
          clearBtn.textContent = "Tap again to confirm";
          clearBtn.className = "text-[11px] bg-rose-600 hover:bg-rose-700 text-white font-extrabold px-2.5 py-1 rounded-lg border border-rose-600 shadow-xs cursor-pointer";
        }
        if (profClearBtn) {
          profClearBtn.textContent = "Confirm?";
          profClearBtn.className = "text-[10px] bg-rose-600 hover:bg-rose-700 text-white font-extrabold px-2 py-0.5 rounded-md border border-rose-600 shadow-xs cursor-pointer";
        }
        if (clearCustomerOrdersTimer) clearTimeout(clearCustomerOrdersTimer);
        clearCustomerOrdersTimer = setTimeout(() => {
          clearCustomerOrdersPending = false;
          if (clearBtn) {
            clearBtn.textContent = "Clear History";
            clearBtn.className = "text-[11px] text-rose-500 hover:text-rose-700 hover:bg-rose-50 font-bold px-2.5 py-1 rounded-lg border border-rose-200 transition-colors cursor-pointer";
          }
          if (profClearBtn) {
            profClearBtn.textContent = "Clear";
            profClearBtn.className = "text-[10px] text-rose-500 hover:text-rose-700 hover:bg-rose-50 font-bold px-2 py-0.5 rounded-md border border-rose-200 transition-colors cursor-pointer";
          }
        }, 4000);
        return;
      }

      // Second tap: execute immediate deletion
      clearCustomerOrdersPending = false;
      if (clearCustomerOrdersTimer) clearTimeout(clearCustomerOrdersTimer);

      try {
        localStorage.removeItem(CUSTOMER_ORDERS_STORAGE_KEY);
        localStorage.removeItem("ghumo_customer_orders");
        localStorage.setItem("ghumo_orders_cleared_at", new Date().toISOString());
      } catch (err) {}

      renderMyOrdersList();
      const ordersBadge = document.getElementById("profOrdersBadge");
      if (ordersBadge) {
        ordersBadge.textContent = "0 Orders";
      }
      if (typeof renderProfileOrders === "function") renderProfileOrders();
      showToast("Order history cleared ✅", 2000);
    }

    async function openMyOrdersModal() {
      const profileModal = document.getElementById("customerProfileModal");
      if (profileModal) profileModal.classList.add("hidden");

      const modal = document.getElementById("myOrdersModal");
      if (!modal) return;
      modal.classList.remove("hidden");
      updateCustomerBottomNav("orders");
      renderMyOrdersList();

      // Check for phone number to sync with Supabase customer_orders
      const last = (typeof getLastCustomerDetails === "function") ? getLastCustomerDetails() : null;
      const phone = last?.mobile_number;
      if (sb && phone) {
        try {
          const { data, error } = await sb
            .from("customer_orders")
            .select("*")
            .eq("mobile_number", phone)
            .order("created_at", { ascending: false });
          if (!error && Array.isArray(data) && data.length > 0) {
            const clearedAt = localStorage.getItem("ghumo_orders_cleared_at");
            const filtered = clearedAt
              ? data.filter(d => !d.created_at || new Date(d.created_at) > new Date(clearedAt))
              : data;
            if (filtered.length > 0) {
              mergeSupabaseOrdersLocally(filtered);
              renderMyOrdersList();
            }
          }
        } catch (e) {}
      }
    }

    function closeMyOrdersModal(syncNav = true) {
      const modal = document.getElementById("myOrdersModal");
      if (modal) modal.classList.add("hidden");
      if (syncNav) {
        updateCustomerBottomNav(isOffersFilterActive ? "offers" : "home");
      }
    }

    function renderOffersBanner() {
      const banner = document.getElementById("offersBanner");
      if (!banner) return;
      banner.innerHTML = `<div class="bg-gradient-to-r from-red-600 via-rose-600 to-red-700 text-white rounded-2xl p-3 shadow-md flex items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-8 h-8 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center text-base shrink-0">🏷️</div>
          <div class="min-w-0">
            <div class="text-xs font-black uppercase tracking-wide flex items-center gap-1.5">
              <span>Active Discount Offers</span>
              <span class="bg-white text-red-600 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full">Top % Off</span>
            </div>
            <p class="text-[11px] text-white/90 truncate">Wholesale parts with highest discounts first</p>
          </div>
        </div>
        <button type="button" onclick="clearOffersFilter()" class="bg-white/20 hover:bg-white/30 text-white text-[11px] font-extrabold px-3 py-1.5 rounded-xl shrink-0 transition-colors cursor-pointer border border-white/20">
          Show All Products ✕
        </button>
      </div>`;
      banner.classList.remove("hidden");
    }

    function hideOffersBanner() {
      const banner = document.getElementById("offersBanner");
      if (!banner) return;
      banner.innerHTML = "";
      banner.classList.add("hidden");
    }

    function clearOffersFilter() {
      isOffersFilterActive = false;
      hideOffersBanner();
      updateCustomerBottomNav("home");
      renderCatalog();
    }

    // ==========================================
    // CUSTOMER PROFILE & AUTO-GENERATED UNIQUE ID
    // ==========================================
    const CUSTOMER_PROFILE_STORAGE_KEY = "ghumobike_customer_profile";

    function generateUniqueCustomerId() {
      const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
      let rand = "";
      for (let i = 0; i < 6; i++) {
        rand += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      return `GBS-${rand}`;
    }

    function getCustomerProfile() {
      let profile = null;
      try {
        const raw = localStorage.getItem(CUSTOMER_PROFILE_STORAGE_KEY);
        if (raw) profile = JSON.parse(raw);
      } catch (e) {}

      if (!profile || typeof profile !== "object") {
        profile = {};
      }

      // Check legacy "gbs_last_customer" if fields are empty
      if (!profile.name || !profile.phone) {
        try {
          const legacy = JSON.parse(localStorage.getItem("gbs_last_customer") || "null");
          if (legacy) {
            if (!profile.name && legacy.customer_name) profile.name = legacy.customer_name;
            if (!profile.phone && legacy.mobile_number) profile.phone = legacy.mobile_number;
            if (!profile.shop && legacy.shop_name_or_number) profile.shop = legacy.shop_name_or_number;
            if (!profile.address && legacy.full_address) profile.address = legacy.full_address;
            if (!profile.city && legacy.area_locality) profile.city = legacy.area_locality;
            if (!profile.pin && legacy.pin_code) profile.pin = legacy.pin_code;
          }
        } catch (e) {}
      }

      if (!profile.id || !String(profile.id).startsWith("GBS-")) {
        profile.id = generateUniqueCustomerId();
        profile.created_at = new Date().toISOString();
      }

      try {
        localStorage.setItem(CUSTOMER_PROFILE_STORAGE_KEY, JSON.stringify(profile));
      } catch (e) {}

      return profile;
    }

    function saveCustomerProfile(data) {
      if (!data || typeof data !== "object") return;
      const current = getCustomerProfile();
      const updated = {
        ...current,
        id: current.id || generateUniqueCustomerId(),
        avatar: data.avatar !== undefined ? data.avatar : (current.avatar || ""),
        name: String(data.name || "").trim().slice(0, 120),
        phone: normalizeIndianMobile(String(data.phone || "").trim()) || String(data.phone || "").trim(),
        shop: String(data.shop || "").trim().slice(0, 160),
        address: String(data.address || "").trim().slice(0, 300),
        city: String(data.city || data.area || "").trim().slice(0, 120),
        pin: String(data.pin || "").trim().slice(0, 6),
        updated_at: new Date().toISOString()
      };

      try {
        localStorage.setItem(CUSTOMER_PROFILE_STORAGE_KEY, JSON.stringify(updated));
      } catch (e) {}

      saveLastCustomerDetails({
        customer_name: updated.name,
        mobile_number: updated.phone,
        shop_name_or_number: updated.shop,
        full_address: updated.address,
        area_locality: updated.city,
        pin_code: updated.pin
      });

      return updated;
    }

    function copyCustomerId() {
      const profile = getCustomerProfile();
      if (!profile || !profile.id) return;
      if (navigator && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(profile.id).then(() => {
          const label = document.getElementById("copyCustIdLabel");
          if (label) {
            label.textContent = "Copied!";
            setTimeout(() => { label.textContent = "Copy"; }, 2000);
          }
          showToast(`Customer ID copied: ${profile.id}`, 2000);
        }).catch(() => {
          showToast(`Customer ID: ${profile.id}`, 2500);
        });
      } else {
        showToast(`Customer ID: ${profile.id}`, 2500);
      }
    }

    function openCustomerProfileModal() {
      const ordersModal = document.getElementById("myOrdersModal");
      if (ordersModal) ordersModal.classList.add("hidden");

      const modal = document.getElementById("customerProfileModal");
      if (!modal) return;

      backToProfileMain();

      const profile = getCustomerProfile();

      // Avatar & Initials
      const avatarImg = document.getElementById("profAvatarImg");
      const avatarPlaceholder = document.getElementById("profAvatarPlaceholder");
      const avatarInitials = document.getElementById("profAvatarInitials");
      if (avatarImg && avatarPlaceholder) {
        if (profile.avatar) {
          avatarImg.src = profile.avatar;
          avatarImg.classList.remove("hidden");
          avatarPlaceholder.classList.add("hidden");
          if (avatarInitials) avatarInitials.classList.add("hidden");
        } else {
          avatarImg.src = "";
          avatarImg.classList.add("hidden");
          if (profile.name) {
            const parts = profile.name.trim().split(/\s+/).filter(Boolean);
            const inits = parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : parts[0].slice(0, 2).toUpperCase();
            if (avatarInitials) {
              avatarInitials.textContent = inits;
              avatarInitials.classList.remove("hidden");
            }
            avatarPlaceholder.classList.add("hidden");
          } else {
            if (avatarInitials) {
              avatarInitials.textContent = "G";
              avatarInitials.classList.remove("hidden");
            }
            avatarPlaceholder.classList.add("hidden");
          }
        }
      }

      // Customer Details (Hero Card)
      const nameEl = document.getElementById("profDisplayName");
      if (nameEl) nameEl.textContent = profile.name || "Guest Customer";

      const phoneEl = document.getElementById("profDisplayPhone");
      if (phoneEl) {
        const ph = profile.phone || "";
        phoneEl.textContent = ph ? (ph.startsWith("+91") ? ph : `+91 ${ph}`) : "+91 Not specified";
      }

      const idText = document.getElementById("profileCustIdText");
      if (idText) idText.textContent = profile.id;

      // 2x2 Grid Counts
      const orders = getStoredCustomerOrders();
      const ordersGridCount = document.getElementById("profOrdersGridCount");
      if (ordersGridCount) ordersGridCount.textContent = `${orders.length} Order${orders.length !== 1 ? "s" : ""}`;
      const ordersBadge = document.getElementById("profOrdersBadge");
      if (ordersBadge) {
        ordersBadge.textContent = `${orders.length} Order${orders.length !== 1 ? "s" : ""}`;
      }

      const wishCountEl = document.getElementById("profWishlistCount");
      if (wishCountEl) {
        const count = (typeof wishlist !== "undefined" && wishlist.size) ? wishlist.size : (typeof loadWishlistStorage === "function" ? loadWishlistStorage().size : 0);
        wishCountEl.textContent = `${count} Saved`;
      }

      const helpWa = document.getElementById("profHelpWaBtn");
      if (helpWa) {
        const text = `Hello GHUMO BIKE STORE, my Customer ID is ${profile.id}${profile.name ? ` (${profile.name})` : ""}. I need assistance with an order/part.`;
        helpWa.href = `https://wa.me/91${WA_NUM}?text=${encodeURIComponent(text)}`;
      }

      // Delivery Address Summary Card
      const sumNamePhone = document.getElementById("profSummaryNamePhone");
      if (sumNamePhone) {
        const ph = profile.phone ? (profile.phone.startsWith("+91") ? profile.phone : `+91 ${profile.phone}`) : "";
        sumNamePhone.textContent = `${profile.name || "Customer"}${ph ? ` • ${ph}` : ""}`;
      }
      const sumShop = document.getElementById("profSummaryShop");
      if (sumShop) {
        if (profile.shop) {
          sumShop.textContent = `Shop: ${profile.shop}`;
          sumShop.classList.remove("hidden");
        } else {
          sumShop.classList.add("hidden");
        }
      }
      const sumAddress = document.getElementById("profSummaryAddress");
      if (sumAddress) {
        if (profile.address) {
          sumAddress.textContent = `${profile.address}${profile.city ? `, ${profile.city}` : ""}${profile.pin ? ` - ${profile.pin}` : ""}`;
          sumAddress.className = "text-slate-700 mt-1 leading-relaxed text-xs";
        } else {
          sumAddress.textContent = "No delivery address saved yet. Tap 'Change' to add address.";
          sumAddress.className = "text-slate-400 mt-1 leading-relaxed text-xs italic";
        }
      }

      // Inline name edit reset
      toggleEditProfileName(false);

      // Address subtitle and display fields
      const addrSubtitle = document.getElementById("profAddressSubtitle");
      if (addrSubtitle) {
        if (profile.address) {
          addrSubtitle.textContent = profile.address + (profile.city ? `, ${profile.city}` : "");
        } else {
          addrSubtitle.textContent = "Saved delivery details";
        }
      }

      const profAddrDisplayName = document.getElementById("profAddrDisplayName");
      if (profAddrDisplayName) profAddrDisplayName.textContent = profile.name || "Not specified";

      const profAddrDisplayPhone = document.getElementById("profAddrDisplayPhone");
      if (profAddrDisplayPhone) profAddrDisplayPhone.textContent = profile.phone || "Not specified";

      const profAddrDisplayShop = document.getElementById("profAddrDisplayShop");
      if (profAddrDisplayShop) profAddrDisplayShop.textContent = profile.shop || "Not specified";

      const profAddrDisplayAddress = document.getElementById("profAddrDisplayAddress");
      if (profAddrDisplayAddress) profAddrDisplayAddress.textContent = profile.address || "Not specified";

      const profAddrDisplayCity = document.getElementById("profAddrDisplayCity");
      if (profAddrDisplayCity) profAddrDisplayCity.textContent = profile.city || "Not specified";

      const profAddrDisplayPin = document.getElementById("profAddrDisplayPin");
      if (profAddrDisplayPin) profAddrDisplayPin.textContent = profile.pin || "Not specified";

      // Form inputs
      const nameInput = document.getElementById("profName");
      const phoneInput = document.getElementById("profPhone");
      const shopInput = document.getElementById("profShop");
      const addressInput = document.getElementById("profAddress");
      const cityInput = document.getElementById("profCity");
      const pinInput = document.getElementById("profPin");

      if (nameInput) nameInput.value = profile.name || "";
      if (phoneInput) phoneInput.value = profile.phone || "";
      if (shopInput) shopInput.value = profile.shop || "";
      if (addressInput) addressInput.value = profile.address || "";
      if (cityInput) cityInput.value = profile.city || "";
      if (pinInput) pinInput.value = profile.pin || "";

      // Reset address view vs edit
      toggleEditProfileAddress(false);

      // WhatsApp direct pill button
      const waBtn = document.getElementById("profileWaChatBtn");
      if (waBtn) {
        const text = `Hello GHUMO BIKE STORE, my Customer ID is ${profile.id}${profile.name ? ` (${profile.name})` : ""}. I want to inquire about two-wheeler spare parts.`;
        waBtn.href = `https://wa.me/91${WA_NUM}?text=${encodeURIComponent(text)}`;
      }

      modal.classList.remove("hidden");
      updateCustomerBottomNav("profile");
    }

    function closeCustomerProfileModal(syncNav = true) {
      const modal = document.getElementById("customerProfileModal");
      if (modal) modal.classList.add("hidden");
      if (syncNav) {
        updateCustomerBottomNav(isOffersFilterActive ? "offers" : "home");
      }
    }

    function openProfileAddressEdit() {
      openProfileSubView("address", true);
    }

    function openProfileSubView(subView, startInEdit = false) {
      const mainView = document.getElementById("profMainView");
      const ordersView = document.getElementById("profSubViewOrders");
      const chatView = document.getElementById("profSubViewChat");
      const addressView = document.getElementById("profSubViewAddress");

      if (subView === "orders") {
        closeCustomerProfileModal(false);
        handleCustomerNav("orders");
        return;
      }

      if (mainView) mainView.classList.add("hidden");
      if (ordersView) { ordersView.classList.add("hidden"); ordersView.classList.remove("flex"); }
      if (chatView) { chatView.classList.add("hidden"); chatView.classList.remove("flex"); }
      if (addressView) { addressView.classList.add("hidden"); addressView.classList.remove("flex"); }

      if (subView === "chat") {
        if (chatView) {
          chatView.classList.remove("hidden");
          chatView.classList.add("flex");
        }
        renderProfileChatInquiries();
      } else if (subView === "address") {
        if (addressView) {
          addressView.classList.remove("hidden");
          addressView.classList.add("flex");
        }
        toggleEditProfileAddress(startInEdit !== false);
      }
    }

    function backToProfileMain() {
      const mainView = document.getElementById("profMainView");
      const ordersView = document.getElementById("profSubViewOrders");
      const chatView = document.getElementById("profSubViewChat");
      const addressView = document.getElementById("profSubViewAddress");

      if (ordersView) {
        ordersView.classList.add("hidden");
        ordersView.classList.remove("flex");
      }
      if (chatView) {
        chatView.classList.add("hidden");
        chatView.classList.remove("flex");
      }
      if (addressView) {
        addressView.classList.add("hidden");
        addressView.classList.remove("flex");
      }
      if (mainView) {
        mainView.classList.remove("hidden");
        mainView.classList.add("flex");
      }

      const orders = getStoredCustomerOrders();
      const ordersBadge = document.getElementById("profOrdersBadge");
      if (ordersBadge) {
        ordersBadge.textContent = `${orders.length} Order${orders.length !== 1 ? "s" : ""}`;
      }
      const ordersGridCount = document.getElementById("profOrdersGridCount");
      if (ordersGridCount) {
        ordersGridCount.textContent = `${orders.length} Order${orders.length !== 1 ? "s" : ""}`;
      }
      const wishCountEl = document.getElementById("profWishlistCount");
      if (wishCountEl) {
        const count = (typeof wishlist !== "undefined" && wishlist.size) ? wishlist.size : (typeof loadWishlistStorage === "function" ? loadWishlistStorage().size : 0);
        wishCountEl.textContent = `${count} Saved`;
      }
    }

    function toggleProfilePolicyBox() {
      const content = document.getElementById("profPolicyContent");
      const chevron = document.getElementById("profPolicyChevron");
      if (!content) return;
      const isHidden = content.classList.contains("hidden");
      if (isHidden) {
        content.classList.remove("hidden");
        if (chevron) chevron.style.transform = "rotate(180deg)";
      } else {
        content.classList.add("hidden");
        if (chevron) chevron.style.transform = "rotate(0deg)";
      }
    }

    let resetProfileCachePending = false;
    let resetProfileCacheTimer = null;

    function handleProfileResetCache(e) {
      if (e) {
        if (typeof e.preventDefault === "function") e.preventDefault();
        if (typeof e.stopPropagation === "function") e.stopPropagation();
      }
      const btnTitle = document.getElementById("profResetCacheTitle");
      const btnSub = document.getElementById("profResetCacheSub");
      const btn = document.getElementById("profResetCacheBtn");

      if (!resetProfileCachePending) {
        resetProfileCachePending = true;
        if (btnTitle) btnTitle.textContent = "⚠️ Tap again to confirm reset";
        if (btnSub) btnSub.textContent = "Will clear profile, orders, and cache on this device";
        if (btn) btn.classList.add("bg-rose-100/90");

        if (resetProfileCacheTimer) clearTimeout(resetProfileCacheTimer);
        resetProfileCacheTimer = setTimeout(() => {
          resetProfileCachePending = false;
          if (btnTitle) btnTitle.textContent = "Clear Local Cache / Reset Profile";
          if (btnSub) btnSub.textContent = "Wipe saved name, address & cached orders on this device";
          if (btn) btn.classList.remove("bg-rose-100/90");
        }, 4000);
        return;
      }

      // Second tap: execute reset
      resetProfileCachePending = false;
      if (resetProfileCacheTimer) clearTimeout(resetProfileCacheTimer);

      try {
        localStorage.removeItem("ghumo_customer_profile_v1");
        localStorage.removeItem("ghumo_customer_orders_v1");
        localStorage.removeItem("ghumo_customer_orders");
        localStorage.removeItem("gbs_order_statuses");
        localStorage.removeItem("gbs_wishlist");
        localStorage.setItem("ghumo_orders_cleared_at", new Date().toISOString());
      } catch (err) {}

      getCustomerProfile();
      openCustomerProfileModal();
      showToast("Local profile & cache cleared ✅", 2000);
    }

    function handleProfileWishlistClick() {
      const count = (typeof wishlist !== "undefined" && wishlist.size) ? wishlist.size : 0;
      if (count === 0) {
        showToast("Your Wishlist is empty. Tap ❤️ on any bike part to save it!", 2500);
        return;
      }
      closeCustomerProfileModal();
      const catalogEl = document.getElementById("catalogBox");
      if (catalogEl) catalogEl.scrollIntoView({ behavior: "smooth", block: "start" });
      showToast(`You have ${count} saved part${count !== 1 ? 's' : ''} in Wishlist ❤️`, 2500);
    }

    function toggleEditProfileName(isEditing) {
      const viewRow = document.getElementById("profNameViewRow");
      const editRow = document.getElementById("profNameEditRow");
      const input = document.getElementById("profNameInlineInput");
      const profile = getCustomerProfile();

      if (isEditing) {
        if (viewRow) viewRow.classList.add("hidden");
        if (editRow) editRow.classList.remove("hidden");
        if (input) {
          input.value = profile.name || "";
          input.focus();
        }
      } else {
        if (editRow) editRow.classList.add("hidden");
        if (viewRow) viewRow.classList.remove("hidden");
      }
    }

    function saveProfileNameInline() {
      const input = document.getElementById("profNameInlineInput");
      const name = input ? input.value.trim() : "";
      const profile = getCustomerProfile();

      const saved = saveCustomerProfile({
        ...profile,
        name
      });

      const nameEl = document.getElementById("profDisplayName");
      if (nameEl) nameEl.textContent = name || "Guest Customer";

      const avatarInitials = document.getElementById("profAvatarInitials");
      const avatarPlaceholder = document.getElementById("profAvatarPlaceholder");
      const avatarImg = document.getElementById("profAvatarImg");
      if (avatarInitials && (!avatarImg || avatarImg.classList.contains("hidden"))) {
        if (name) {
          const parts = name.trim().split(/\s+/).filter(Boolean);
          const inits = parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : parts[0].slice(0, 2).toUpperCase();
          avatarInitials.textContent = inits;
          avatarInitials.classList.remove("hidden");
          if (avatarPlaceholder) avatarPlaceholder.classList.add("hidden");
        } else {
          avatarInitials.textContent = "G";
          avatarInitials.classList.remove("hidden");
          if (avatarPlaceholder) avatarPlaceholder.classList.add("hidden");
        }
      }

      const sumNamePhone = document.getElementById("profSummaryNamePhone");
      if (sumNamePhone) {
        const ph = profile.phone ? (profile.phone.startsWith("+91") ? profile.phone : `+91 ${profile.phone}`) : "";
        sumNamePhone.textContent = `${name || "Guest Customer"}${ph ? ` • ${ph}` : ""}`;
      }

      const profAddrDisplayName = document.getElementById("profAddrDisplayName");
      if (profAddrDisplayName) profAddrDisplayName.textContent = name || "Not specified";

      const formNameInput = document.getElementById("profName");
      if (formNameInput) formNameInput.value = name;

      const cName = document.getElementById("cName");
      if (cName) cName.value = name;

      showToast("Profile Name Updated ✓", 2000);
      toggleEditProfileName(false);
    }

    function handleProfileAvatarUpload(e) {
      const file = e.target && e.target.files ? e.target.files[0] : null;
      if (!file) return;

      if (!file.type.startsWith("image/")) {
        showToast("Please select a valid image file.");
        return;
      }

      const reader = new FileReader();
      reader.onload = function(evt) {
        const dataUrl = evt.target.result;
        const profile = getCustomerProfile();
        saveCustomerProfile({
          ...profile,
          avatar: dataUrl
        });

        const avatarImg = document.getElementById("profAvatarImg");
        const avatarPlaceholder = document.getElementById("profAvatarPlaceholder");
        if (avatarImg && avatarPlaceholder) {
          avatarImg.src = dataUrl;
          avatarImg.classList.remove("hidden");
          avatarPlaceholder.classList.add("hidden");
        }
        showToast("Profile Photo Updated ✓", 2000);
      };
      reader.readAsDataURL(file);
    }

    function renderProfileOrders() {
      const container = document.getElementById("profOrdersListContainer");
      if (!container) return;

      const orders = getStoredCustomerOrders();
      const profClearBtn = document.getElementById("profClearOrdersBtn");
      if (profClearBtn) {
        if (orders.length > 0) profClearBtn.classList.remove("hidden");
        else profClearBtn.classList.add("hidden");
      }
      if (!orders.length) {
        container.innerHTML = `<div class="py-8 text-center space-y-3 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
          <div class="text-4xl">📦</div>
          <div class="space-y-1">
            <h3 class="text-sm font-extrabold text-slate-900">No orders placed yet</h3>
            <p class="text-xs text-slate-500 max-w-xs mx-auto">Your placed spare parts orders and WhatsApp inquiries will be listed here with live status tracking.</p>
          </div>
          <button type="button" onclick="closeCustomerProfileModal(); viewAllProducts();" class="inline-block bg-gray-900 hover:bg-black text-white text-xs font-extrabold px-4 py-2 rounded-xl shadow-xs transition-transform active:scale-95 cursor-pointer">
            Browse Spare Parts →
          </button>
        </div>`;
        return;
      }

      container.innerHTML = orders.map(order => {
        const badge = getOrderStatusBadge(order.status);
        const trackUrl = getOrderTrackWaUrl(order);
        const items = Array.isArray(order.items) ? order.items : [];
        return `<div class="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-2xs space-y-2.5">
          <div class="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
            <div>
              <span class="text-xs font-black text-slate-900">${escapeHtml(String(order.id))}</span>
              <div class="text-[10px] text-slate-500 font-semibold mt-0.5">${escapeHtml(formatOrderDate(order.date))}</div>
            </div>
            <span class="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${badge.cls}">${badge.text}</span>
          </div>

          <div class="space-y-1.5 bg-slate-50 rounded-xl p-2.5 border border-slate-100">
            <div class="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Ordered Items (${items.length})</div>
            ${items.map(it => `
              <div class="flex items-center justify-between text-xs text-slate-800">
                <div class="min-w-0 flex-1 truncate pr-2">
                  <span class="font-bold">${escapeHtml(it.name || "Spare Part")}</span>
                  <span class="text-[10px] text-slate-500"> × ${it.qty || 1}</span>
                </div>
                <span class="font-extrabold text-slate-900 shrink-0">₹${it.subtotal || ((it.price || it.rate || 0) * (it.qty || 1))}</span>
              </div>
            `).join("")}
          </div>

          <div class="text-[11px] text-slate-600 space-y-0.5 leading-snug">
            <div class="font-bold text-slate-800">${escapeHtml(order.customer_name || "Customer")}${order.mobile_number ? " • " + escapeHtml(order.mobile_number) : ""}</div>
            ${order.shop_name_or_number ? `<div class="text-slate-600 font-medium">${escapeHtml(order.shop_name_or_number)}</div>` : ""}
            <div class="text-slate-500 text-[10px] line-clamp-2">${escapeHtml(order.full_address || "")}</div>
          </div>

          <div class="flex items-center justify-between pt-1 border-t border-slate-100">
            <div>
              <span class="text-[9px] text-slate-400 font-bold uppercase tracking-wider">Grand Total</span>
              <div class="text-sm font-black text-red-600">₹${order.total_amount || 0}</div>
            </div>
            <a href="${escapeHtml(trackUrl)}" target="_blank" rel="noopener noreferrer" class="bg-green-600 hover:bg-green-700 active:scale-95 text-white text-xs font-extrabold px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow-2xs transition-all cursor-pointer">
              💬 Track on WhatsApp
            </a>
          </div>
        </div>`;
      }).join("");
    }

    function getStoredChatInquiries() {
      try {
        const raw = localStorage.getItem("ghumobike_chat_inquiries");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch (e) {}
      return [];
    }

    function renderProfileChatInquiries() {
      const container = document.getElementById("profChatHistoryContainer");
      if (!container) return;

      const inquiries = getStoredChatInquiries();
      if (!inquiries.length) {
        container.innerHTML = `<div class="py-8 text-center space-y-2.5 bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs">
          <div class="text-3xl">💬</div>
          <div class="space-y-1">
            <h4 class="text-xs font-extrabold text-slate-900">No inquiry messages yet</h4>
            <p class="text-[11px] text-slate-500 max-w-xs mx-auto">Send an inquiry below to chat directly with our Faridabad store team on WhatsApp. All inquiries sent from this device will be logged here.</p>
          </div>
        </div>`;
        return;
      }

      container.innerHTML = inquiries.map(inq => {
        const timeStr = inq.time ? new Date(inq.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : "";
        const dateStr = inq.time ? new Date(inq.time).toLocaleDateString([], { month: 'short', day: 'numeric' }) : "";
        return `<div class="bg-white border border-slate-200/90 rounded-2xl p-3 shadow-2xs space-y-1.5 text-xs">
          <div class="flex items-center justify-between text-[10px] text-slate-400 font-semibold border-b border-slate-100 pb-1">
            <span class="flex items-center gap-1 text-emerald-700 font-bold">
              <span>✓ Sent to WhatsApp</span>
            </span>
            <span>${escapeHtml(dateStr)} ${escapeHtml(timeStr)}</span>
          </div>
          <div class="text-slate-800 font-medium leading-relaxed">${escapeHtml(inq.text || "")}</div>
        </div>`;
      }).join("");
    }

    function sendProfileChatInquiry() {
      const input = document.getElementById("profChatInput");
      if (!input) return;
      const text = input.value.trim();
      if (!text) {
        showToast("Please enter your query.");
        return;
      }

      const profile = getCustomerProfile();
      const inq = {
        id: "INQ-" + Date.now().toString(36).toUpperCase(),
        customerId: profile.id,
        text,
        time: new Date().toISOString()
      };

      const inquiries = getStoredChatInquiries();
      inquiries.unshift(inq);
      try {
        localStorage.setItem("ghumobike_chat_inquiries", JSON.stringify(inquiries.slice(0, 50)));
      } catch (e) {}

      input.value = "";
      renderProfileChatInquiries();

      const waMsg = `Hello GHUMO BIKE STORE,\nCustomer ID: ${profile.id}${profile.name ? ` (${profile.name})` : ""}\n\nQuery: ${text}`;
      const url = `https://wa.me/91${WA_NUM}?text=${encodeURIComponent(waMsg)}`;
      window.open(url, "_blank");
      showToast("Query logged & WhatsApp opened ✓", 2500);
    }

    function toggleEditProfileAddress(isEditing) {
      const viewCard = document.getElementById("profAddrViewCard");
      const editCard = document.getElementById("profAddrEditCard");
      const banner = document.getElementById("profileSaveSuccessBanner");
      if (banner) banner.classList.add("hidden");

      const footerSaveBtn = document.getElementById("profFooterSaveBtn");
      const footerEditBtn = document.getElementById("profFooterEditBtn");

      if (isEditing) {
        if (viewCard) viewCard.classList.add("hidden");
        if (editCard) editCard.classList.remove("hidden");

        if (footerSaveBtn) {
          footerSaveBtn.classList.remove("hidden");
          footerSaveBtn.classList.add("flex");
        }
        if (footerEditBtn) {
          footerEditBtn.classList.add("hidden");
          footerEditBtn.classList.remove("flex");
        }

        const profile = getCustomerProfile();
        const nameInput = document.getElementById("profName");
        const phoneInput = document.getElementById("profPhone");
        const shopInput = document.getElementById("profShop");
        const addressInput = document.getElementById("profAddress");
        const cityInput = document.getElementById("profCity");
        const pinInput = document.getElementById("profPin");

        if (nameInput) nameInput.value = profile.name || "";
        if (phoneInput) phoneInput.value = profile.phone || "";
        if (shopInput) shopInput.value = profile.shop || "";
        if (addressInput) addressInput.value = profile.address || "";
        if (cityInput) cityInput.value = profile.city || "";
        if (pinInput) pinInput.value = profile.pin || "";
      } else {
        if (editCard) editCard.classList.add("hidden");
        if (viewCard) viewCard.classList.remove("hidden");

        if (footerSaveBtn) {
          footerSaveBtn.classList.add("hidden");
          footerSaveBtn.classList.remove("flex");
        }
        if (footerEditBtn) {
          footerEditBtn.classList.remove("hidden");
          footerEditBtn.classList.add("flex");
        }
      }
    }

    function saveProfileAddressFromSubPanel() {
      const nameInput = document.getElementById("profName");
      const phoneInput = document.getElementById("profPhone");
      const shopInput = document.getElementById("profShop");
      const addressInput = document.getElementById("profAddress");
      const cityInput = document.getElementById("profCity");
      const pinInput = document.getElementById("profPin");
      const banner = document.getElementById("profileSaveSuccessBanner");
      const saveBtn = document.getElementById("saveProfileBtn");
      const saveBtnText = document.getElementById("saveProfileBtnText");
      const saveBtnIcon = document.getElementById("saveProfileBtnIcon");

      const name = nameInput ? nameInput.value.trim() : "";
      const rawPhone = phoneInput ? phoneInput.value.trim() : "";
      const shop = shopInput ? shopInput.value.trim() : "";
      const address = addressInput ? addressInput.value.trim() : "";
      const city = cityInput ? cityInput.value.trim() : "";
      const pin = pinInput ? pinInput.value.trim() : "";

      const normalizedPhone = rawPhone ? normalizeIndianMobile(rawPhone) : "";
      const phoneToSave = normalizedPhone || rawPhone;

      const current = getCustomerProfile();
      const saved = saveCustomerProfile({
        ...current,
        name,
        phone: phoneToSave,
        shop,
        address,
        city,
        pin
      });

      // Sync into Shopping Cart / Checkout delivery details state
      const cName = document.getElementById("cName");
      const cPhone = document.getElementById("cPhone");
      const cShop = document.getElementById("cShop");
      const cAddress = document.getElementById("cAddress");
      const cArea = document.getElementById("cArea");
      const cPin = document.getElementById("cPin");

      if (cName) cName.value = name;
      if (cPhone) cPhone.value = phoneToSave;
      if (cShop) cShop.value = shop;
      if (cAddress) cAddress.value = address;
      if (cArea) cArea.value = city;
      if (cPin) cPin.value = pin;

      // Update Display elements
      const profDisplayName = document.getElementById("profDisplayName");
      if (profDisplayName) profDisplayName.textContent = name || "Guest Customer";

      const profDisplayPhone = document.getElementById("profDisplayPhone");
      if (profDisplayPhone) {
        const ph = phoneToSave || "";
        profDisplayPhone.textContent = ph ? (ph.startsWith("+91") ? ph : `+91 ${ph}`) : "+91 Not specified";
      }

      const avatarInitials = document.getElementById("profAvatarInitials");
      const avatarPlaceholder = document.getElementById("profAvatarPlaceholder");
      const avatarImg = document.getElementById("profAvatarImg");
      if (avatarInitials && (!avatarImg || avatarImg.classList.contains("hidden"))) {
        if (name) {
          const parts = name.trim().split(/\s+/).filter(Boolean);
          const inits = parts.length >= 2 ? (parts[0][0] + parts[1][0]).toUpperCase() : parts[0].slice(0, 2).toUpperCase();
          avatarInitials.textContent = inits;
          avatarInitials.classList.remove("hidden");
          if (avatarPlaceholder) avatarPlaceholder.classList.add("hidden");
        } else {
          avatarInitials.textContent = "G";
          avatarInitials.classList.remove("hidden");
          if (avatarPlaceholder) avatarPlaceholder.classList.add("hidden");
        }
      }

      // Update Delivery Address Summary Card
      const sumNamePhone = document.getElementById("profSummaryNamePhone");
      if (sumNamePhone) {
        const ph = phoneToSave ? (phoneToSave.startsWith("+91") ? phoneToSave : `+91 ${phoneToSave}`) : "";
        sumNamePhone.textContent = `${name || "Guest Customer"}${ph ? ` • ${ph}` : ""}`;
      }
      const sumShop = document.getElementById("profSummaryShop");
      if (sumShop) {
        if (shop) {
          sumShop.textContent = `Shop: ${shop}`;
          sumShop.classList.remove("hidden");
        } else {
          sumShop.classList.add("hidden");
        }
      }
      const sumAddress = document.getElementById("profSummaryAddress");
      if (sumAddress) {
        if (address) {
          sumAddress.textContent = `${address}${city ? `, ${city}` : ""}${pin ? ` - ${pin}` : ""}`;
          sumAddress.className = "text-slate-700 mt-1 leading-relaxed text-xs";
        } else {
          sumAddress.textContent = "No delivery address saved yet. Tap 'Change' to add address.";
          sumAddress.className = "text-slate-400 mt-1 leading-relaxed text-xs italic";
        }
      }

      const profAddrDisplayName = document.getElementById("profAddrDisplayName");
      if (profAddrDisplayName) profAddrDisplayName.textContent = name || "Not specified";

      const profAddrDisplayPhone = document.getElementById("profAddrDisplayPhone");
      if (profAddrDisplayPhone) profAddrDisplayPhone.textContent = phoneToSave || "Not specified";

      const profAddrDisplayShop = document.getElementById("profAddrDisplayShop");
      if (profAddrDisplayShop) profAddrDisplayShop.textContent = shop || "Not specified";

      const profAddrDisplayAddress = document.getElementById("profAddrDisplayAddress");
      if (profAddrDisplayAddress) profAddrDisplayAddress.textContent = address || "Not specified";

      const profAddrDisplayCity = document.getElementById("profAddrDisplayCity");
      if (profAddrDisplayCity) profAddrDisplayCity.textContent = city || "Not specified";

      const profAddrDisplayPin = document.getElementById("profAddrDisplayPin");
      if (profAddrDisplayPin) profAddrDisplayPin.textContent = pin || "Not specified";

      const addrSubtitle = document.getElementById("profAddressSubtitle");
      if (addrSubtitle) {
        if (address) {
          addrSubtitle.textContent = address + (city ? `, ${city}` : "");
        } else {
          addrSubtitle.textContent = "Saved delivery details";
        }
      }

      if (banner) banner.classList.remove("hidden");

      // Show top header checkmark badge (✓ Saved)
      const savedBadge = document.getElementById("profAddressSavedBadge");
      if (savedBadge) {
        savedBadge.classList.remove("hidden");
        savedBadge.classList.add("flex");
        setTimeout(() => {
          if (savedBadge) {
            savedBadge.classList.add("hidden");
            savedBadge.classList.remove("flex");
          }
        }, 3500);
      }

      const footerSaveText = document.getElementById("profFooterSaveText");
      if (footerSaveText) footerSaveText.textContent = "Saved ✓";

      if (saveBtn) {
        saveBtn.classList.remove("bg-[#dc2626]", "hover:bg-red-700");
        saveBtn.classList.add("bg-emerald-600", "hover:bg-emerald-700");
        if (saveBtnText) saveBtnText.textContent = "Saved ✓";
        if (saveBtnIcon) saveBtnIcon.textContent = "✓";
      }

      showToast("✓ Address Saved Successfully!", 2500);

      setTimeout(() => {
        if (saveBtn) {
          saveBtn.classList.remove("bg-[#dc2626]", "hover:bg-red-700");
          saveBtn.classList.add("bg-emerald-600", "hover:bg-emerald-700");
          if (saveBtnText) saveBtnText.textContent = "Save Address";
          if (saveBtnIcon) saveBtnIcon.textContent = "💾";
        }
        if (footerSaveText) footerSaveText.textContent = "Save";
        toggleEditProfileAddress(false);
      }, 1000);
    }

    function handleSaveCustomerProfile(ev) {
      if (ev) ev.preventDefault();
      saveProfileAddressFromSubPanel();
    }

    function handleSaveCustomerProfileDirect() {
      saveProfileAddressFromSubPanel();
    }

    function updateCustomerBottomNav(tab) {
      let normalizedTab = tab || "home";
      if (normalizedTab === "search") normalizedTab = "offers";
      if (normalizedTab === "whatsapp") normalizedTab = "orders";
      if (normalizedTab === "login") normalizedTab = "profile";
      activeBottomTab = normalizedTab;
      const tabs = ["home", "categories", "offers", "orders", "profile"];
      tabs.forEach(t => {
        const btn = document.getElementById(`cNav_${t}`) || (t === "profile" ? document.getElementById("cNav_login") : null);
        if (!btn) return;
        const isAct = t === activeBottomTab;
        const existingInd = btn.querySelector(".cnav-indicator");
        if (existingInd) existingInd.remove();

        if (isAct) {
          btn.className = "relative flex-1 h-full py-1.5 flex flex-col items-center justify-center cursor-pointer transition-colors text-[#dc2626]";
          const ind = document.createElement("div");
          ind.className = "cnav-indicator absolute bottom-0 left-1/2 -translate-x-1/2 h-[3px] w-12 bg-[#dc2626] rounded-t-full";
          btn.appendChild(ind);
        } else {
          btn.className = "relative flex-1 h-full py-1.5 flex flex-col items-center justify-center cursor-pointer transition-colors text-slate-700 hover:text-slate-900";
        }
      });
    }

    function viewAllProducts() {
      isOffersFilterActive = false;
      hideOffersBanner();
      activeBottomTab = "home";
      updateCustomerBottomNav("home");
      activeCat = "All Items";
      activeBrand = null;
      query = "";
      const searchInput = document.getElementById("searchInput");
      if (searchInput) searchInput.value = "";
      const clearBtn = document.getElementById("clearBtn");
      if (clearBtn) clearBtn.classList.add("hidden");
      renderCategoryPills();
      renderBrandStrip();
      renderCatalog();
    }

    function handleCustomerNav(tab) {
      const profileModal = document.getElementById("customerProfileModal");
      const ordersModal = document.getElementById("myOrdersModal");

      // Immediately dismiss Customer Profile view whenever user taps another tab
      if (tab !== "profile" && tab !== "login") {
        if (profileModal) profileModal.classList.add("hidden");
      }

      // Immediately dismiss My Orders modal whenever user taps another tab
      if (tab !== "orders" && tab !== "whatsapp") {
        if (ordersModal) ordersModal.classList.add("hidden");
      }

      if (tab === "home") {
        isOffersFilterActive = false;
        hideOffersBanner();
        updateCustomerBottomNav("home");
        viewAllProducts();
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else if (tab === "categories") {
        isOffersFilterActive = false;
        hideOffersBanner();
        updateCustomerBottomNav("categories");
        const catBar = document.getElementById("categoryBar");
        if (catBar) {
          catBar.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      } else if (tab === "offers" || tab === "search") {
        isOffersFilterActive = true;
        updateCustomerBottomNav("offers");
        renderOffersBanner();
        renderCatalog();
        const target = document.getElementById("offersBanner") || document.getElementById("catalogToolbar");
        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      } else if (tab === "orders" || tab === "whatsapp") {
        if (ordersModal && !ordersModal.classList.contains("hidden")) {
          closeMyOrdersModal();
        } else {
          updateCustomerBottomNav("orders");
          openMyOrdersModal();
        }
      } else if (tab === "profile" || tab === "login") {
        if (profileModal && !profileModal.classList.contains("hidden")) {
          closeCustomerProfileModal();
        } else {
          updateCustomerBottomNav("profile");
          openCustomerProfileModal();
        }
      }
    }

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

      const bottomBar = document.getElementById("lightboxBottomControlBar");
      const zoomBadgeText = document.getElementById("lightboxZoomBadgeText");
      if (zoomBadgeText) {
        zoomBadgeText.textContent = isZoomed ? "2x" : "1x";
      }
      const zoomBtn = document.getElementById("lightboxZoomToggleBtn");
      if (zoomBtn) {
        if (isZoomed) {
          zoomBtn.className = "pointer-events-auto bg-[#051329] text-white border border-[#051329] text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow-xs flex items-center gap-1 cursor-pointer active:scale-95 transition-all";
        } else {
          zoomBtn.className = "pointer-events-auto bg-white/95 hover:bg-slate-100 text-[#051329] border border-slate-200/80 text-[10px] font-extrabold px-2 py-0.5 rounded-full shadow-xs flex items-center gap-1 cursor-pointer active:scale-95 transition-all";
        }
      }

      const lastSlideOverlay = document.getElementById("lightboxLastSlideOverlay");
      if (lastSlideOverlay) {
        if (isZoomed) {
          lastSlideOverlay.classList.add("hidden");
        } else if (activeLightboxSlide === lightboxPhotos.length - 1 && activeLightboxProductId) {
          lastSlideOverlay.classList.remove("hidden");
        }
      }

      if (isZoomed) {
        wrap.classList.remove("cursor-zoom-in");
        wrap.classList.add("cursor-grab");
        if (zoomIcon) zoomIcon.textContent = "🔍−";
        if (resetBadge) {
          resetBadge.classList.remove("hidden");
          if (badgeText) badgeText.textContent = "2x (Reset)";
        }
        if (overlay && !overlay.classList.contains("hidden")) {
          overlay.dataset.wasOpenBeforeZoom = "1";
          overlay.classList.add("hidden");
        }
        if (prevBtn) prevBtn.classList.add("hidden");
        if (nextBtn) nextBtn.classList.add("hidden");
        if (dotsWrap) dotsWrap.classList.add("hidden");
        if (bottomBar) bottomBar.classList.add("hidden");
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
          if (prevBtn) {
            if (activeLightboxSlide > 0) prevBtn.classList.remove("hidden");
            else prevBtn.classList.add("hidden");
          }
          if (nextBtn) {
            if (activeLightboxSlide < lightboxPhotos.length - 1) nextBtn.classList.remove("hidden");
            else nextBtn.classList.add("hidden");
          }
          if (dotsWrap) dotsWrap.classList.remove("hidden");
          if (bottomBar) bottomBar.classList.add("hidden");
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
        lbScale = 2.0;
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
        lbScale = 2.0;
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
      lbMouseIsDown = true;
      lbMouseStartX = e.clientX;
      lbMouseStartY = e.clientY;
      if (lbScale > 1.05) {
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

    function handleLbMouseUp(e) {
      if (lbMouseIsDown) {
        lbMouseIsDown = false;
        const wrap = document.getElementById("lightboxZoomWrap");
        if (wrap) wrap.classList.remove("cursor-grabbing");
        if (lbScale > 1.05) {
          updateLightboxTransform(true);
        } else if (e) {
          const dx = e.clientX - lbMouseStartX;
          const dy = e.clientY - lbMouseStartY;
          if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 35) {
            if (dx < 0) {
              slideLightboxPhoto(1);
            } else {
              slideLightboxPhoto(-1);
            }
          }
        }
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
      const badgeText = document.getElementById("lightboxSlideBadgeText");
      const prevBtn = document.getElementById("lightboxPrevBtn");
      const nextBtn = document.getElementById("lightboxNextBtn");
      const dotsWrap = document.getElementById("lightboxDotsWrap");
      const rangeSlider = document.getElementById("lightboxRangeSlider");
      const stepLabel = document.getElementById("lightboxSliderStepLabel");
      const bottomBar = document.getElementById("lightboxBottomControlBar");
      const lastSlideOverlay = document.getElementById("lightboxLastSlideOverlay");
      const lastSlideContent = document.getElementById("lightboxLastSlideSpecsContent");

      resetLightboxZoom(false);

      if (imgEl) {
        imgEl.onerror = () => {
          showToast("Photo could not be loaded", 2200, true);
        };
        imgEl.src = currentUrl;
      }

      const total = lightboxPhotos.length;
      const isFinalSlide = (activeLightboxSlide === total - 1) && Boolean(activeLightboxProductId);

      if (badgeText) {
        badgeText.textContent = `${activeLightboxSlide + 1}/${total}`;
      } else if (badge) {
        badge.textContent = `${activeLightboxSlide + 1}/${total}`;
      }

      if (lastSlideOverlay && lastSlideContent) {
        if (isFinalSlide) {
          const x = items.find(i => String(i.id) === String(activeLightboxProductId));
          if (x) {
            const specs = typeof deriveProductSpecs === "function" ? deriveProductSpecs(x) : {};
            const infoBike = specs.bikes || (x.spec && /splendor|deluxe|passion|shine|unicorn|pulsar|apache|platina/i.test(x.spec) ? x.spec : "") || x.category || "All Compatible Bikes";
            const infoMaterial = specs.material || (x.spec && !/splendor|deluxe|passion|shine|unicorn|pulsar|apache|platina/i.test(x.spec) ? x.spec : "") || "OEM Standard";
            const infoWarranty = specs.warranty || "100% Genuine";

            lastSlideContent.innerHTML = `
              <div>
                <div class="text-[9px] text-slate-300 font-medium leading-tight">Bike</div>
                <div class="text-[10.5px] text-white font-bold leading-snug truncate">${escapeHtml(infoBike)}</div>
              </div>
              <div>
                <div class="text-[9px] text-slate-300 font-medium leading-tight">Material</div>
                <div class="text-[10.5px] text-white font-bold leading-snug truncate">${escapeHtml(infoMaterial)}</div>
              </div>
              <div>
                <div class="text-[9px] text-slate-300 font-medium leading-tight">Warranty</div>
                <div class="text-[10.5px] text-white font-bold leading-snug truncate">${escapeHtml(infoWarranty)}</div>
              </div>
              ${specs.colour ? `
              <div>
                <div class="text-[9px] text-slate-300 font-medium leading-tight">Colour</div>
                <div class="text-[10.5px] text-white font-bold leading-snug truncate">${escapeHtml(specs.colour)}</div>
              </div>` : ''}
            `;
            lastSlideOverlay.classList.remove("hidden");
          } else {
            lastSlideOverlay.classList.add("hidden");
          }
        } else {
          lastSlideOverlay.classList.add("hidden");
        }
      }

      if (rangeSlider) {
        rangeSlider.max = Math.max(0, total - 1);
        rangeSlider.value = activeLightboxSlide;
      }
      if (stepLabel) {
        stepLabel.textContent = `${activeLightboxSlide + 1}/${total}`;
      }

      if (total > 1) {
        if (prevBtn) {
          if (activeLightboxSlide > 0) prevBtn.classList.remove("hidden");
          else prevBtn.classList.add("hidden");
        }
        if (nextBtn) {
          if (activeLightboxSlide < total - 1) nextBtn.classList.remove("hidden");
          else nextBtn.classList.add("hidden");
        }
        if (dotsWrap) {
          dotsWrap.classList.remove("hidden");
          dotsWrap.innerHTML = lightboxPhotos.map((_, i) => {
            const active = i === activeLightboxSlide;
            return `<button type="button" onclick="event.stopPropagation(); renderLightboxSlide(${i});" ontouchstart="event.stopPropagation();" ontouchend="event.stopPropagation(); event.preventDefault(); renderLightboxSlide(${i});" class="${active ? 'w-4 h-2 rounded-full bg-amber-400 shadow-xs' : 'w-2 h-2 rounded-full bg-white/60 hover:bg-white shadow-xs'} transition-all cursor-pointer select-none" aria-label="Go to photo ${i + 1}"></button>`;
          }).join("");
        }
        if (bottomBar) bottomBar.classList.add("hidden");
      } else {
        if (prevBtn) prevBtn.classList.add("hidden");
        if (nextBtn) nextBtn.classList.add("hidden");
        if (dotsWrap) dotsWrap.classList.add("hidden");
        if (bottomBar) bottomBar.classList.add("hidden");
      }
    }

    function handleLightboxSliderInput(val) {
      const idx = parseInt(val, 10);
      if (!isNaN(idx) && idx >= 0 && idx < lightboxPhotos.length) {
        renderLightboxSlide(idx);
      }
    }

    function slideLightboxPhoto(dir) {
      if (lbScale > 1.05) return;
      const total = lightboxPhotos.length;
      if (total <= 1) return;
      let next = activeLightboxSlide + dir;
      if (next < 0) next = 0;
      if (next >= total) next = total - 1;
      renderLightboxSlide(next);
    }

    function updateLightboxCartAction() {
      if (!activeLightboxProductId) return;
      const cartWrap = document.getElementById("lightboxCartActionWrap");
      if (!cartWrap) return;
      const sid = escapeHtml(activeLightboxProductId);
      const qty = cart[activeLightboxProductId] || 0;

      if (qty > 0) {
        cartWrap.innerHTML = `<div class="bg-[#051329] text-white rounded-lg px-2 py-1 text-xs font-black flex items-center gap-2 shadow-xs">
          <button type="button" onclick="addCart('${sid}', -1); updateLightboxCartAction();" class="w-5 h-5 rounded bg-white/20 hover:bg-white/30 flex items-center justify-center font-bold" aria-label="Decrease quantity">−</button>
          <span class="min-w-[14px] text-center text-xs">${qty}</span>
          <button type="button" onclick="addCart('${sid}', 1); updateLightboxCartAction();" class="w-5 h-5 rounded bg-white/20 hover:bg-white/30 flex items-center justify-center font-bold" aria-label="Increase quantity">+</button>
        </div>`;
      } else {
        cartWrap.innerHTML = `<button type="button" onclick="addCart('${sid}', 1); updateLightboxCartAction();" class="bg-[#051329] hover:bg-[#0a1e3f] active:scale-95 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg shadow-xs transition-transform cursor-pointer">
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
      const badgeText = document.getElementById("lightboxSlideBadgeText");
      const cartWrap = document.getElementById("lightboxCartActionWrap");
      const waActionBtn = document.getElementById("lightboxWaActionBtn");
      const lastSlideOverlay = document.getElementById("lightboxLastSlideOverlay");

      if (!modal || !imgEl) return;

      activeLightboxProductId = null;
      lightboxPhotos = [safe];
      activeLightboxSlide = 0;
      resetLightboxZoom(false);
      setupLightboxTouchListeners();

      if (lastSlideOverlay) lastSlideOverlay.classList.add("hidden");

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
      if (badgeText) badgeText.textContent = "1/1";
      else if (badge) badge.textContent = "📷 1/1";
      if (cartWrap) cartWrap.innerHTML = "";
      if (waActionBtn) {
        waActionBtn.href = `https://wa.me/91${WA_NUM}?text=${encodeURIComponent("Hello GHUMO BIKE STORE, I am checking this part photo.")}`;
      }

      modal.classList.remove("hidden");
    }

    function openPartPhotoLightbox(idOrItem, initialSlide = 0) {
      const targetId = (typeof idOrItem === "object" && idOrItem !== null) ? (idOrItem.id || idOrItem.code) : idOrItem;
      const x = (typeof idOrItem === "object" && idOrItem !== null && idOrItem.name)
        ? idOrItem
        : (items.find(i => String(i.id) === String(targetId)) || items.find(i => String(i.code) === String(targetId) || String(i.serial_code) === String(targetId)));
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
      if (titleEl) {
        titleEl.textContent = x.name || "Product Photo";
        titleEl.title = x.name || "";
      }
      if (metaEl) {
        metaEl.textContent = `₹${rate}`;
      }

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
      modal.style.display = "flex";
      modal.style.zIndex = "60";
    }

    function closePhotoLightbox() {
      const modal = document.getElementById("photoLightboxModal");
      const imgEl = document.getElementById("lightboxImg");
      const lastSlideOverlay = document.getElementById("lightboxLastSlideOverlay");
      if (modal) {
        modal.classList.add("hidden");
        modal.style.display = "none";
      }
      if (imgEl) {
        imgEl.onerror = null;
        imgEl.src = "";
      }
      if (lastSlideOverlay) {
        lastSlideOverlay.classList.add("hidden");
      }
      resetLightboxZoom(false);
      activeLightboxProductId = null;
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
    const cardTapStartX = {};
    const cardTapStartY = {};
    const cardTapStartTime = {};
    const cardTapMoved = {};
    const cardTapLastOpenedAt = {};
    let cardScrollLastMovedAt = 0;
    let cardObserver = null;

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
        clearTimeout(cardStepIntervals[sid]);
        delete cardStepIntervals[sid];
      }
      if (cardScrollDebounceTimers[sid]) {
        clearTimeout(cardScrollDebounceTimers[sid]);
        delete cardScrollDebounceTimers[sid];
      }
    }

    function scheduleCardAutoReset(sid, targetSlide) {
      clearCardAutoReset(sid);

      const el = document.getElementById(`cardScroll_${sid}`);
      const activeSlide = typeof targetSlide === "number"
        ? targetSlide
        : (el && el.clientWidth ? Math.round(el.scrollLeft / el.clientWidth) : (cardSlideMap[sid] || 0));

      if (typeof activeSlide === "number") {
        cardSlideMap[sid] = activeSlide;
      }

      // When activeImageIndex > 0 and user does not touch for 4000ms, start step-by-step reverse rewind
      if (activeSlide > 0 && !cardTouchActive[sid] && !isLightboxActive()) {
        cardAutoResetTimers[sid] = setTimeout(() => {
          delete cardAutoResetTimers[sid];
          startCardReverseSteps(sid, 600);
        }, 4000);
      }
    }

    function startCardReverseSteps(sid, stepDelay = 600) {
      clearCardAutoReset(sid);

      if (cardTouchActive[sid] || isLightboxActive()) {
        return;
      }

      const el = document.getElementById(`cardScroll_${sid}`);
      if (!el || !el.clientWidth) return;

      const cur = typeof cardSlideMap[sid] === "number" ? cardSlideMap[sid] : Math.round(el.scrollLeft / el.clientWidth);
      if (cur <= 0) {
        cardSlideMap[sid] = 0;
        updateCardSliderIndicators(sid, 0);
        return;
      }

      // Step-by-step rewind: decrement by 1 each step (3 -> 2 -> 1, never skipping 2)
      const next = Math.max(0, cur - 1);
      cardSlideMap[sid] = next;
      el.scrollTo({ left: next * el.clientWidth, behavior: "smooth" });
      updateCardSliderIndicators(sid, next);

      // If still > 0, schedule next reverse step after stepDelay (600ms or 550ms on scroll away)
      if (next > 0) {
        cardStepIntervals[sid] = setTimeout(() => {
          delete cardStepIntervals[sid];
          startCardReverseSteps(sid, stepDelay);
        }, stepDelay);
      }
    }

    function initCardIntersectionObserver() {
      if (typeof IntersectionObserver !== "undefined" && !cardObserver) {
        cardObserver = new IntersectionObserver((entries) => {
          entries.forEach(entry => {
            const sid = entry.target && entry.target.dataset ? entry.target.dataset.cardSid : null;
            if (!sid) return;
            // Scroll away rewind: when card leaves view (threshold 0.25), step down prev - 1 every 550ms until 0
            if (!entry.isIntersecting || entry.intersectionRatio < 0.25) {
              const cur = typeof cardSlideMap[sid] === "number" ? cardSlideMap[sid] : 0;
              if (cur > 0 && !cardTouchActive[sid] && !isLightboxActive()) {
                startCardReverseSteps(sid, 550);
              }
            }
          });
        }, {
          threshold: [0, 0.25]
        });
      }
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
        badgeEl.textContent = `${idx + 1}/${total}`;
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
      scheduleCardAutoReset(sid, activeSlide);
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
        if (!cardTouchActive[sid]) {
          scheduleCardAutoReset(sid, currentActive);
        }
      }, 180);
    }

    function scrollCardPhoto(sid, dir, event) {
      if (event) {
        event.stopPropagation();
        event.preventDefault();
      }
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
      scheduleCardAutoReset(sid, next);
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
      scheduleCardAutoReset(sid, next);
    }

    function handleCardSlideTouchStart(sid, pIdx, event) {
      clearCardAutoReset(sid);
      if (event.touches && event.touches[0]) {
        cardTapStartX[sid] = event.touches[0].clientX;
        cardTapStartY[sid] = event.touches[0].clientY;
        cardTapStartTime[sid] = Date.now();
        cardTapMoved[sid] = false;
      }
    }

    function handleCardSlideTouchMove(sid, event) {
      if (event.touches && event.touches[0] && typeof cardTapStartX[sid] === "number") {
        const diffX = Math.abs(event.touches[0].clientX - cardTapStartX[sid]);
        const diffY = Math.abs(event.touches[0].clientY - cardTapStartY[sid]);
        if (diffX >= 10 || diffY >= 10) {
          cardTapMoved[sid] = true;
        }
      }
    }

    function handleCardSlideTouchEnd(sid, pIdx, event) {
      const touch = event.changedTouches ? event.changedTouches[0] : null;
      let diffX = 0;
      let diffY = 0;
      if (touch && typeof cardTapStartX[sid] === "number") {
        diffX = Math.abs(touch.clientX - cardTapStartX[sid]);
        diffY = Math.abs(touch.clientY - cardTapStartY[sid]);
      }
      const elapsed = Date.now() - (cardTapStartTime[sid] || 0);

      // Clean tap detector: movement < 10px in X and Y and within 500ms
      const moved = cardTapMoved[sid] || diffX >= 10 || diffY >= 10;
      const isTap = !moved && elapsed < 500;

      // Always reset touch tracking
      cardTapStartX[sid] = null;
      cardTapStartY[sid] = null;
      cardTapStartTime[sid] = 0;
      cardTapMoved[sid] = false;

      if (isTap) {
        if (event) {
          event.stopPropagation();
          if (event.cancelable) event.preventDefault();
        }
        cardTapLastOpenedAt[sid] = Date.now();
        clearCardAutoReset(sid);

        const el = document.getElementById(`cardScroll_${sid}`);
        const activeSlide = typeof cardSlideMap[sid] === "number"
          ? cardSlideMap[sid]
          : (el && el.clientWidth ? Math.round(el.scrollLeft / el.clientWidth) : (typeof pIdx === "number" ? pIdx : 0));

        openPartPhotoLightbox(sid, activeSlide);
      } else if (!cardTouchActive[sid]) {
        scheduleCardAutoReset(sid);
      }
    }

    function handleCardSlideClick(sid, pIdx, event) {
      if (event) {
        event.stopPropagation();
      }
      // If already opened by touch in the last 400ms, skip duplicate synthetic click
      if (Date.now() - (cardTapLastOpenedAt[sid] || 0) < 400) {
        return;
      }

      cardTapLastOpenedAt[sid] = Date.now();
      clearCardAutoReset(sid);

      const el = document.getElementById(`cardScroll_${sid}`);
      const activeSlide = typeof cardSlideMap[sid] === "number"
        ? cardSlideMap[sid]
        : (el && el.clientWidth ? Math.round(el.scrollLeft / el.clientWidth) : (typeof pIdx === "number" ? pIdx : 0));

      openPartPhotoLightbox(sid, activeSlide);
    }

    // Aliases and global modal openers
    function setZoomProduct(productOrId) {
      const id = (typeof productOrId === "object" && productOrId !== null) ? (productOrId.id || productOrId.code) : productOrId;
      openPartPhotoLightbox(id, 0);
    }
    function setZoomSlideIndex(slideIndex) {
      if (typeof renderLightboxSlide === "function") {
        renderLightboxSlide(slideIndex);
      }
    }
    function openLightbox(id, slideIdx = 0) {
      openPartPhotoLightbox(id, slideIdx);
    }
    function openZoomViewer(id, slideIdx = 0) {
      openPartPhotoLightbox(id, slideIdx);
    }
    window.setZoomProduct = setZoomProduct;
    window.setZoomSlideIndex = setZoomSlideIndex;
    window.openLightbox = openLightbox;
    window.openZoomViewer = openZoomViewer;
    window.openPartPhotoLightbox = openPartPhotoLightbox;
    window.handleCardSlideClick = handleCardSlideClick;
    window.handleCardSlideTouchStart = handleCardSlideTouchStart;
    window.handleCardSlideTouchMove = handleCardSlideTouchMove;
    window.handleCardSlideTouchEnd = handleCardSlideTouchEnd;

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
      bar.innerHTML = cats.map(c => {
        const isAll = c === "All Items";
        const gridIcon = isAll ? `<svg class="w-3.5 h-3.5 inline-block mr-1.5 -mt-0.5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>` : "";
        return `
        <button type="button" data-cat="${escapeHtml(c)}" onclick="selectCategory(this.dataset.cat)" class="px-3.5 py-1 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer inline-flex items-center ${activeCat===c ? 'bg-[#dc2626] text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-800 hover:bg-slate-50'}">${gridIcon}<span>${escapeHtml(c)}</span></button>
      `;
      }).join("");
    }

    function selectCategory(cat) {
      activeCat = String(cat || "All Items");
      if (activeCat === "All Items") {
        activeBrand = null;
        renderBrandStrip();
      } else {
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
      document.getElementById("btnCards").className = v === "cards" ? "px-2.5 py-1 rounded-md font-bold bg-[#051329] text-white shadow-xs" : "px-2.5 py-1 rounded-md font-semibold text-slate-600 hover:text-slate-900";
      document.getElementById("btnList").className = v === "list" ? "px-2.5 py-1 rounded-md font-bold bg-[#051329] text-white shadow-xs" : "px-2.5 py-1 rounded-md font-semibold text-slate-600 hover:text-slate-900";
      const pdfBtn = document.getElementById("downloadRateListPdfBtn");
      if (pdfBtn) {
        if (v === "list") {
          pdfBtn.classList.remove("hidden");
          pdfBtn.classList.add("inline-flex");
        } else {
          pdfBtn.classList.add("hidden");
          pdfBtn.classList.remove("inline-flex");
        }
      }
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
      const adminBarEl = document.getElementById("adminBar");
      if (adminBarEl) adminBarEl.classList.toggle("hidden", !isAdmin);

      const customerHeaderActions = document.getElementById("customerHeaderActions");
      const adminHeaderActions = document.getElementById("adminHeaderActions");
      const adminPeriodBar = document.getElementById("adminPeriodBar");
      const adminBottomNav = document.getElementById("adminBottomNav");
      const customerFooter = document.getElementById("customerFooter");
      const mainHeader = document.getElementById("mainHeader") || document.querySelector("header");
      const storeHeaderStrip = document.getElementById("storeHeaderStrip");
      const headerBrandBar = document.getElementById("headerBrandBar");
      const mainContainer = document.getElementById("mainContainer") || document.querySelector("main");
      const adminWorkspaceWrap = document.getElementById("adminWorkspaceWrap");

      const headerTaglineStrip = document.getElementById("headerTaglineStrip");

      // Full-height dark-navy wrapping when Admin Mode is active
      if (isAdmin) {
        document.body.classList.remove("bg-[#f4f7fb]", "text-slate-900", "bg-gray-100", "text-gray-900");
        document.body.classList.add("bg-[#0b1120]", "text-white", "min-h-screen");

        if (mainHeader) {
          mainHeader.classList.remove("bg-white", "shadow-sm", "bg-[#111827]", "bg-[#051329]");
          mainHeader.classList.add("bg-[#0b1120]", "border-b", "border-slate-800/80");
        }
        if (storeHeaderStrip) storeHeaderStrip.classList.add("hidden");
        if (headerBrandBar) {
          headerBrandBar.classList.remove("bg-[#111827]", "bg-[#051329]");
          headerBrandBar.classList.add("bg-[#0b1120]");
        }
        if (headerTaglineStrip) headerTaglineStrip.classList.add("hidden");
        if (mainContainer) {
          mainContainer.classList.remove("pb-[74px]");
          mainContainer.classList.add("bg-[#0b1120]", "text-white", "min-h-screen", "pb-24");
        }
        if (adminWorkspaceWrap) {
          adminWorkspaceWrap.classList.remove("hidden");
        }
      } else {
        document.body.classList.add("bg-[#eaf1fb]", "text-slate-900");
        document.body.classList.remove("bg-[#0b1120]", "text-white", "min-h-screen", "bg-gray-100", "text-gray-900", "bg-[#f4f7fb]", "bg-[#eef3f9]");

        if (mainHeader) {
          mainHeader.classList.remove("bg-[#0b1120]", "border-b", "border-slate-800/80", "bg-white", "shadow-sm", "bg-[#111827]");
          mainHeader.classList.add("sticky", "top-0", "z-50", "bg-[#051329]");
        }
        if (storeHeaderStrip) storeHeaderStrip.classList.add("hidden");
        if (headerBrandBar) {
          headerBrandBar.classList.add("bg-[#051329]");
          headerBrandBar.classList.remove("bg-[#0b1120]", "bg-[#111827]");
        }
        if (headerTaglineStrip) headerTaglineStrip.classList.remove("hidden");
        if (mainContainer) {
          mainContainer.classList.remove("bg-[#0b1120]", "text-white", "min-h-screen", "pb-24");
          mainContainer.classList.add("pb-[74px]");
        }
        if (adminWorkspaceWrap) {
          adminWorkspaceWrap.classList.add("hidden");
        }
      }

      if (customerHeaderActions) customerHeaderActions.classList.toggle("hidden", isAdmin);
      if (adminHeaderActions) adminHeaderActions.classList.toggle("hidden", !isAdmin);
      if (adminPeriodBar) adminPeriodBar.classList.toggle("hidden", !isAdmin);
      if (adminBottomNav) adminBottomNav.classList.toggle("hidden", !isAdmin);
      if (customerFooter) customerFooter.classList.toggle("hidden", isAdmin);

      const customerBottomNav = document.getElementById("customerBottomNav");
      if (customerBottomNav) customerBottomNav.classList.toggle("hidden", isAdmin);
      const brandStrip = document.getElementById("brandStrip");
      if (brandStrip) brandStrip.classList.toggle("hidden", isAdmin);
      const popRow = document.getElementById("popularHeaderRow");
      if (popRow) popRow.classList.toggle("hidden", isAdmin);

      if (typeof adminPeriod !== "undefined") {
        const btnToday = document.getElementById("periodBtn_today");
        const btn7d = document.getElementById("periodBtn_7d");
        const btn30d = document.getElementById("periodBtn_30d");
        const activePeriodCls = "px-2 py-1 rounded-md bg-amber-400 text-gray-950 font-black shadow transition-all cursor-pointer";
        const inactivePeriodCls = "px-2 py-1 rounded-md text-gray-400 hover:text-white transition-all cursor-pointer";
        if (btnToday) btnToday.className = (adminPeriod === "today") ? activePeriodCls : inactivePeriodCls;
        if (btn7d) btn7d.className = (adminPeriod === "7d") ? activePeriodCls : inactivePeriodCls;
        if (btn30d) btn30d.className = (adminPeriod === "30d") ? activePeriodCls : inactivePeriodCls;
      }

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

      const searchWrap = document.getElementById("searchWrap");
      const categoryBar = document.getElementById("categoryBar");
      const catalogToolbar = document.getElementById("catalogToolbar");
      const catalogBox = document.getElementById("catalogBox");
      const homeAdContainer = document.getElementById("homeAdCarouselContainer");
      const visualBanner = document.getElementById("visualSearchBanner");
      const catStrip = document.getElementById("adminCatOrderStrip");
      const cartBar = document.getElementById("cartBar");

      const dashboardBox = document.getElementById("adminDashboardBox") || document.getElementById("adminOverviewBox");
      const productsBox = document.getElementById("adminProductsBox");
      const adsBox = document.getElementById("adminAdsBox");
      const crmBox = document.getElementById("adminCrmBox");
      const settingsBox = document.getElementById("adminSettingsBox") || document.getElementById("adminCategoriesBox");

      if (isAdmin) {
        // Hide ALL customer storefront elements when in Admin Mode
        if (searchWrap) searchWrap.classList.add("hidden");
        if (categoryBar) categoryBar.classList.add("hidden");
        if (catalogToolbar) catalogToolbar.classList.add("hidden");
        if (catalogBox) catalogBox.classList.add("hidden");
        if (homeAdContainer) {
          homeAdContainer.classList.add("hidden");
          homeAdContainer.innerHTML = "";
        }
        if (typeof adCarouselTimer !== "undefined" && adCarouselTimer) {
          clearTimeout(adCarouselTimer);
          adCarouselTimer = null;
        }
        if (visualBanner) visualBanner.classList.add("hidden");
        if (catStrip) catStrip.classList.add("hidden");
        if (cartBar) cartBar.classList.add("hidden");

        // Highlight the active 5-tab Bottom Navigation buttons
        const bottomNavTabs = [
          { id: "bNav_dashboard", key: "dashboard", alt: "overview" },
          { id: "bNav_products", key: "products" },
          { id: "bNav_orders", key: "orders", alt: "customers" },
          { id: "bNav_ads", key: "ads", alt: "banners" },
          { id: "bNav_settings", key: "settings", alt: "categories" }
        ];
        const activeNavCls = "flex flex-col items-center justify-center gap-0.5 py-1 text-amber-400 font-extrabold cursor-pointer transition-colors";
        const inactiveNavCls = "flex flex-col items-center justify-center gap-0.5 py-1 text-gray-400 hover:text-white font-bold cursor-pointer transition-colors";

        bottomNavTabs.forEach(t => {
          const btn = document.getElementById(t.id);
          if (btn) {
            const isActive = adminTab === t.key || (t.alt && adminTab === t.alt);
            btn.className = isActive ? activeNavCls : inactiveNavCls;
          }
        });

        // Toggle visibility of the 5 Admin Boxes
        const isDashboard = adminTab === "dashboard" || adminTab === "overview";
        const isProducts = adminTab === "products";
        const isAds = adminTab === "ads" || adminTab === "banners";
        const isOrders = adminTab === "orders" || adminTab === "customers";
        const isSettings = adminTab === "settings" || adminTab === "categories";

        if (dashboardBox) dashboardBox.classList.toggle("hidden", !isDashboard);
        if (productsBox) productsBox.classList.toggle("hidden", !isProducts);
        if (adsBox) adsBox.classList.toggle("hidden", !isAds);
        if (crmBox) crmBox.classList.toggle("hidden", !isOrders);
        if (settingsBox) settingsBox.classList.toggle("hidden", !isSettings);

        // Render the selected tab's content
        if (isDashboard) {
          if (typeof renderAdminDashboard === "function") renderAdminDashboard();
          else if (typeof renderAdminOverview === "function") renderAdminOverview();
          return;
        }
        if (isProducts) {
          if (typeof renderAdminProducts === "function") renderAdminProducts();
          return;
        }
        if (isAds) {
          if (typeof renderAdminAdsManager === "function") renderAdminAdsManager();
          if (typeof fetchStoreAdsFromSupabase === "function") fetchStoreAdsFromSupabase(true);
          return;
        }
        if (isOrders) {
          if (typeof renderCrmView === "function") renderCrmView();
          return;
        }
        if (isSettings) {
          if (typeof renderAdminSettings === "function") renderAdminSettings();
          else if (typeof renderAdminCategories === "function") renderAdminCategories();
          return;
        }
        return;
      }

      // Customer Storefront Mode: Ensure all admin panels are hidden
      if (adminWorkspaceWrap) adminWorkspaceWrap.classList.add("hidden");
      if (dashboardBox) dashboardBox.classList.add("hidden");
      if (productsBox) productsBox.classList.add("hidden");
      if (adsBox) adsBox.classList.add("hidden");
      if (crmBox) crmBox.classList.add("hidden");
      if (settingsBox) settingsBox.classList.add("hidden");
      if (catStrip) catStrip.classList.add("hidden");

      // Show Customer elements
      if (searchWrap) searchWrap.classList.remove("hidden");
      const searchInput = document.getElementById("searchInput");
      if (searchInput) searchInput.placeholder = "Search part, bike model...";
      const lensBtn = document.getElementById("lensBtn");
      if (lensBtn) lensBtn.classList.remove("hidden");

      if (categoryBar) categoryBar.classList.remove("hidden");
      if (catalogToolbar) catalogToolbar.classList.remove("hidden");
      if (catalogBox) catalogBox.classList.remove("hidden");

      renderVisualSearchBanner();
      if (homeAdContainer) homeAdContainer.classList.remove("hidden");
      if (typeof renderHomeAdCarousel === "function") {
        renderHomeAdCarousel();
      }

      renderCategoryPills();
      renderBrandStrip();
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
              <div class="p-2.5 flex items-center justify-between gap-2.5">
                <div class="w-11 h-11 shrink-0 rounded-lg bg-gray-200"></div>
                <div class="space-y-1.5 flex-1 min-w-0">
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
        <div class="bg-white rounded-2xl p-2.5 border border-gray-200 animate-pulse" aria-busy="true" aria-label="Loading product">
          <div class="flex justify-between items-center gap-1.5 mb-2">
            <div class="h-4 w-10 bg-gray-200 rounded"></div>
            <div class="h-3 w-20 bg-gray-100 rounded"></div>
          </div>
          <div class="w-full aspect-square mx-auto bg-gradient-to-br from-gray-100 via-gray-200/70 to-gray-100 rounded-xl mb-2 border border-gray-100"></div>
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

    function loadWishlistStorage() {
      try {
        const raw = localStorage.getItem("gbs_wishlist");
        return raw ? new Set(JSON.parse(raw)) : new Set();
      } catch (e) {
        return new Set();
      }
    }
    const wishlist = loadWishlistStorage();

    function toggleWishlist(sid, ev) {
      if (ev) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      const key = String(sid);
      if (wishlist.has(key)) {
        wishlist.delete(key);
        showToast("Removed from Wishlist", 1400);
      } else {
        wishlist.add(key);
        showToast("Added to Wishlist ❤️", 1400);
      }
      try {
        localStorage.setItem("gbs_wishlist", JSON.stringify(Array.from(wishlist)));
      } catch (e) {}
      renderCatalog();
    }

    const cardSelectedQty = {};

    function handleCardQtyChange(sid, delta, ev) {
      if (ev) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      const key = String(sid);
      const inCart = cart[key] || 0;
      if (inCart > 0) {
        addCart(key, delta);
      } else {
        const prev = cardSelectedQty[key] || 1;
        const next = Math.max(1, prev + delta);
        cardSelectedQty[key] = next;
        renderCatalog();
      }
    }

    function handleCardAddToCart(sid, ev) {
      if (ev) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      const key = String(sid);
      const inCart = cart[key] || 0;
      if (inCart > 0) {
        addCart(key, 1);
      } else {
        const toAdd = cardSelectedQty[key] || 1;
        addCart(key, toAdd);
      }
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

      if (activeBrand) {
        if (activeBrand === "More") {
          const publishedNames = (brandCategories || []).map(b => b.name.toLowerCase());
          const topKws = ["hero", "honda", "bajaj", "tvs", "yamaha", "suzuki", "royal enfield", "bullet", "splendor", "pulsar", "activa", "apache", "jupiter", "shine", "unicorn", "platina", "classic 350", ...publishedNames];
          const moreMatches = list.filter(i => {
            const targetStr = `${i.name || ""} ${i.spec || ""} ${i.brand || ""} ${i.category || ""}`.toLowerCase();
            return !topKws.some(kw => targetStr.includes(kw));
          });
          if (moreMatches.length > 0) {
            list = moreMatches;
          }
        } else {
          const kws = BRAND_KEYWORDS[activeBrand] || [activeBrand.toLowerCase()];
          list = list.filter(i => {
            const targetStr = `${i.name || ""} ${i.spec || ""} ${i.brand || ""} ${i.category || ""}`.toLowerCase();
            return kws.some(kw => targetStr.includes(kw));
          });
        }
      }

      if (isOffersFilterActive && !query) {
        list = list
          .map(i => {
            const rate = Math.max(0, Number(i.rate ?? i.price) || 0);
            const hasCustomMrp = Boolean(Number(i.mrp) && Number(i.mrp) > rate);
            const mrp = hasCustomMrp
              ? Number(i.mrp)
              : (Math.round((rate * 1.35) / 5) * 5 || Math.round(rate * 1.35));
            const discountPercent = mrp > rate ? Math.round(((mrp - rate) / mrp) * 100) : 0;
            const savings = Math.max(0, mrp - rate);
            return { item: i, discountPercent, savings };
          })
          .filter(x => x.discountPercent > 0)
          .sort((a, b) => (b.discountPercent - a.discountPercent) || (b.savings - a.savings))
          .map(x => x.item);
      }

      currentFilteredCatalogItems = list;
      document.getElementById("countBadge").textContent = isOffersFilterActive ? `${list.length} Offers` : `${list.length} Items`;

      const pdfBtn = document.getElementById("downloadRateListPdfBtn");
      if (pdfBtn) {
        if (view === "list") {
          pdfBtn.classList.remove("hidden");
          pdfBtn.classList.add("inline-flex");
        } else {
          pdfBtn.classList.add("hidden");
          pdfBtn.classList.remove("inline-flex");
        }
      }

      // CUSTOM FRIENDLY "PRODUCT NOT FOUND / ON-DEMAND" CARD
      if (!list.length) {
        if (isOffersFilterActive) {
          box.innerHTML = `<div class="bg-white rounded-2xl p-6 text-center border-2 border-dashed border-red-300 space-y-2.5">
            <div class="text-3xl">🏷️</div>
            <h3 class="text-sm font-extrabold text-gray-900">Abhi Koi Active Discount Offer Nahi Hai</h3>
            <p class="text-xs text-gray-600">Aap sabhi wholesale spare parts dekh sakte hain aur best rates par direct WhatsApp order kar sakte hain:</p>
            <button type="button" onclick="clearOffersFilter()" class="inline-block bg-[#051329] text-white text-xs font-extrabold px-4 py-2.5 rounded-xl shadow cursor-pointer">Sabhi Parts Dekhein →</button>
          </div>`;
          return;
        }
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
                const photos = getProductDisplaySlides(i);
                const rawImg = (photos && photos.length ? photos[0] : "") || sanitizeImageUrl(i.image_url || i.image || "");
                const thumbUrl = rawImg || "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=600&q=80";
                const serial = escapeHtml(i.serial_code || i.code || (typeof formatSerialCode === "function" ? formatSerialCode(i.sort_order || 1) : ""));
                const specText = escapeHtml(i.spec || "");
                return `<tr>
                  <td class="p-2.5 align-middle">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <button type="button" data-id="${sid}" onclick="openPartPhotoLightbox(this.dataset.id)" title="Tap to zoom photo" aria-label="Zoom photo for ${escapeHtml(i.name)}" class="w-11 h-11 shrink-0 rounded-lg overflow-hidden flex items-center justify-center cursor-zoom-in active:scale-95 transition-transform p-0 bg-transparent border-0">
                        <img src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(i.name)}" onerror="handleImgError(this)" class="w-11 h-11 shrink-0 rounded-lg bg-white border border-slate-200/80 p-0.5 object-contain cursor-zoom-in" />
                      </button>
                      <div class="min-w-0 flex-1">
                        <div class="font-bold flex items-center gap-1.5 flex-wrap leading-snug">${escapeHtml(i.name)} ${visualMatchedIds && visualMatchedIds.has(String(i.id)) ? `<span class="bg-emerald-100 text-emerald-800 text-[9px] font-extrabold px-1.5 py-0.5 rounded">Photo Match</span>` : ''}</div>
                        <div class="text-[10px] text-gray-500 truncate mt-0.5">${serial}${specText ? (serial ? " • " : "") + specText : ""}</div>
                      </div>
                    </div>
                  </td>
                  <td class="p-2.5 text-right font-extrabold text-red-600 whitespace-nowrap align-middle">₹${rate}</td>
                  <td class="p-2.5 text-right whitespace-nowrap align-middle">
                    ${isAdmin
                      ? `<button type="button" data-id="${sid}" onclick="openPartForm(this.dataset.id)" class="bg-gray-100 border text-[10px] font-bold px-2 py-1 rounded mr-1">Edit</button><button type="button" data-id="${sid}" ${visBusy ? "disabled" : ""} onclick="toggleVis(this.dataset.id)" class="text-[10px] font-bold px-2 py-1 rounded ${visBusy ? "opacity-50" : ""} ${i.visible!==false?'bg-emerald-100 text-emerald-800':'bg-red-100 text-red-700'}">${i.visible!==false?'SHOW':'HIDE'}</button>`
                      : (qty > 0
                        ? `<div class="bg-[#051329] text-white rounded-full px-2.5 py-1 text-[10px] font-bold inline-flex items-center gap-2 shadow-xs"><button type="button" data-id="${sid}" onclick="addCart(this.dataset.id,-1)" aria-label="Decrease quantity">−</button><span>${qty}</span><button type="button" data-id="${sid}" onclick="addCart(this.dataset.id,1)" aria-label="Increase quantity">+</button></div>`
                        : `<button type="button" data-id="${sid}" onclick="addCart(this.dataset.id,1)" class="bg-[#051329] hover:bg-[#0a1e3f] text-white text-[10px] font-bold px-3 py-1 rounded-full shadow-xs cursor-pointer transition-colors">+ Add to Cart</button>`)}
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
        const activeIdx = hasMultiple ? Math.max(0, Math.min((cardSlideMap[sid] || 0), photos.length - 1)) : 0;
        if (hasMultiple) {
          cardSlideMap[sid] = activeIdx;
        }
        const specs = typeof deriveProductSpecs === "function" ? deriveProductSpecs(i) : {};

        const curQty = (cart[sid] || 0) > 0 ? (cart[sid] || 0) : (cardSelectedQty[sid] || 1);
        const cardBorderClass = !vis ? 'border-red-400 bg-red-50/40' : 'border-slate-200';

        const infoBike = specs.bikes || (i.spec && /splendor|deluxe|passion|shine|unicorn|pulsar|apache|platina/i.test(i.spec) ? i.spec : "") || i.category || "All Compatible Bikes";
        const infoMaterial = specs.material || (i.spec && !/splendor|deluxe|passion|shine|unicorn|pulsar|apache|platina/i.test(i.spec) ? i.spec : "") || "OEM Standard";
        const infoWarranty = specs.warranty || "100% Genuine";

        const photoContent = hasMultiple ? `
          <div id="cardSliderWrap_${sid}" class="w-full h-full relative rounded-xl overflow-hidden no-select select-none">
            <div id="cardScroll_${sid}" 
                 onscroll="handleCardScroll('${sid}', event)" 
                 ontouchstart="handleCardScrollTouchStart('${sid}', event)" 
                 ontouchmove="handleCardScrollTouchMove('${sid}', event)" 
                 ontouchend="handleCardScrollTouchEnd('${sid}', event)" 
                 class="w-full h-full flex overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar rounded-xl overflow-hidden" 
                 style="-webkit-overflow-scrolling: touch; scrollbar-width: none; -ms-overflow-style: none; touch-action: pan-y pan-x;">
              ${photos.map((photoUrl, pIdx) => {
                const isFinal = (pIdx === photos.length - 1);
                return `
                <div class="relative w-full h-full shrink-0 snap-center snap-always flex items-center justify-center rounded-xl overflow-hidden cursor-zoom-in"
                     data-id="${sid}"
                     onclick="handleCardSlideClick('${sid}', ${pIdx}, event)"
                     ontouchstart="handleCardSlideTouchStart('${sid}', ${pIdx}, event)"
                     ontouchmove="handleCardSlideTouchMove('${sid}', event)"
                     ontouchend="handleCardSlideTouchEnd('${sid}', ${pIdx}, event)">
                  <button type="button" data-id="${sid}" oncontextmenu="return false;" aria-label="Zoom part photo ${pIdx + 1}" class="w-full h-full block cursor-zoom-in active:opacity-95 transition-opacity pointer-events-none select-none" style="-webkit-touch-callout: none; -webkit-user-select: none; user-select: none;">
                    <img src="${escapeHtml(photoUrl)}" alt="${escapeHtml(i.name)} photo ${pIdx + 1}" draggable="false" oncontextmenu="return false;" class="w-full h-full object-contain pt-5 pb-2 cursor-zoom-in pointer-events-none select-none" onerror="handleImgError(this)" />
                  </button>
                  ${isFinal ? `
                  <div id="cardOverlay_${sid}" class="absolute inset-0 w-full h-full rounded-xl overflow-hidden pointer-events-none select-none z-10 transition-all duration-200" style="pointer-events: none;">
                    <!-- Pure smooth horizontal dark-black vignette gradient (NO blur) -->
                    <div class="absolute inset-0 w-full h-full bg-[linear-gradient(to_right,rgba(0,0,0,0.88)_0%,rgba(0,0,0,0.52)_48%,rgba(0,0,0,0)_88%)] pointer-events-none select-none" style="background: linear-gradient(to right, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.52) 48%, rgba(0,0,0,0) 88%); pointer-events: none;"></div>
                    <!-- Crisp Floating Specs Text on the Left (Exact 91843.jpg Typography) -->
                    <div class="relative h-full px-3 py-2.5 flex flex-col justify-center gap-1.5 max-w-[70%] pointer-events-none select-none" style="pointer-events: none;">
                      <div class="pointer-events-none select-none">
                        <div class="text-[9px] text-slate-300 font-medium leading-tight pointer-events-none select-none">Bike</div>
                        <div class="text-[10.5px] text-white font-bold leading-snug truncate pointer-events-none select-none">${escapeHtml(infoBike)}</div>
                      </div>
                      <div class="pointer-events-none select-none">
                        <div class="text-[9px] text-slate-300 font-medium leading-tight pointer-events-none select-none">Material</div>
                        <div class="text-[10.5px] text-white font-bold leading-snug truncate pointer-events-none select-none">${escapeHtml(infoMaterial)}</div>
                      </div>
                      <div class="pointer-events-none select-none">
                        <div class="text-[9px] text-slate-300 font-medium leading-tight pointer-events-none select-none">Warranty</div>
                        <div class="text-[10.5px] text-white font-bold leading-snug truncate pointer-events-none select-none">${escapeHtml(infoWarranty)}</div>
                      </div>
                      ${specs.colour ? `
                      <div class="pointer-events-none select-none">
                        <div class="text-[9px] text-slate-300 font-medium leading-tight pointer-events-none select-none">Colour</div>
                        <div class="text-[10.5px] text-white font-bold leading-snug truncate pointer-events-none select-none">${escapeHtml(specs.colour)}</div>
                      </div>` : ''}
                    </div>
                  </div>
                  ` : ''}
                </div>`;
              }).join("")}
            </div>
            <div class="absolute top-2 right-2 z-10 bg-white/95 text-[#051329] border border-slate-200/80 text-[10px] font-bold px-2 py-0.5 rounded-full shadow-2xs pointer-events-none select-none">
              <span id="cardBadge_${sid}" class="pointer-events-none select-none">${activeIdx + 1}/${photos.length}</span>
            </div>
            <button type="button" onclick="event.stopPropagation(); event.preventDefault(); scrollCardPhoto('${sid}', -1, event);" aria-label="Previous photo" class="pointer-events-auto absolute left-0.5 top-1/2 -translate-y-1/2 w-5 h-8 flex items-center justify-center text-white/95 hover:text-white active:scale-90 transition z-20 select-none cursor-pointer">
              <svg class="w-4 h-4 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" /></svg>
            </button>
            <button type="button" onclick="event.stopPropagation(); event.preventDefault(); scrollCardPhoto('${sid}', 1, event);" aria-label="Next photo" class="pointer-events-auto absolute right-0.5 top-1/2 -translate-y-1/2 w-5 h-8 flex items-center justify-center text-white/95 hover:text-white active:scale-90 transition z-20 select-none cursor-pointer">
              <svg class="w-4 h-4 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" /></svg>
            </button>
            <div id="cardDots_${sid}" onclick="event.stopPropagation()" class="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-black/40 backdrop-blur-xs z-20 pointer-events-auto">
              ${photos.map((_, pIdx) => `
                <button type="button" onclick="event.stopPropagation(); scrollCardToSlide('${sid}', ${pIdx}, event);" class="${pIdx === activeIdx ? 'w-3 h-1 rounded-full bg-amber-400' : 'w-1 h-1 rounded-full bg-white/60 hover:bg-white'} transition-all shadow-xs cursor-pointer" aria-label="Slide ${pIdx + 1}"></button>
              `).join('')}
            </div>
          </div>
        ` : `
          <div class="w-full h-full relative rounded-xl overflow-hidden no-select select-none flex items-center justify-center cursor-zoom-in"
               data-id="${sid}"
               onclick="handleCardSlideClick('${sid}', 0, event)"
               ontouchstart="handleCardSlideTouchStart('${sid}', 0, event)"
               ontouchmove="handleCardSlideTouchMove('${sid}', event)"
               ontouchend="handleCardSlideTouchEnd('${sid}', 0, event)">
            <button type="button" data-id="${sid}" oncontextmenu="return false;" aria-label="Zoom part photo" class="block w-full h-full cursor-zoom-in active:scale-[0.99] transition-transform pointer-events-none select-none" style="-webkit-touch-callout: none; -webkit-user-select: none; user-select: none;">
              <img src="${escapeHtml(primaryImg || 'https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=600&q=80')}" alt="${escapeHtml(i.name)}" draggable="false" oncontextmenu="return false;" class="w-full h-full object-contain pt-5 pb-2 cursor-zoom-in pointer-events-none select-none" onerror="handleImgError(this)" />
            </button>
          </div>
        `;

        const isWish = wishlist ? wishlist.has(sid) : false;

        return `<div data-card-sid="${sid}" class="bg-white rounded-2xl border border-blue-100/80 ${!vis ? 'border-red-400 bg-red-50/40' : ''} overflow-hidden flex items-stretch shadow-[0_6px_20px_rgba(30,64,175,0.10)]">
          <!-- 1. Clean Card Image Fit (w-[50%]) -->
          <div class="w-[50%] shrink-0 bg-white flex items-center justify-center p-1.5 relative rounded-xl overflow-hidden">
            <div class="absolute top-2 left-2 z-10 bg-[#051329] text-white text-[10px] font-bold px-2.5 py-0.5 rounded-lg select-none pointer-events-none">
              ${escapeHtml(i.serial_code || i.code)}
            </div>
            ${visualMatchedIds && visualMatchedIds.has(String(i.id)) ? `<div class="absolute bottom-2 left-2 z-10 bg-emerald-600 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded shadow-2xs pointer-events-none select-none">📷 Photo Match</div>` : ''}
            ${photoContent}
          </div>

          <!-- 2. Clean Right Safe Area (w-[50%] px-3 py-2.5 flex flex-col justify-between) -->
          <div class="w-[50%] px-3 py-2.5 flex flex-col justify-between min-w-0">
            <div class="min-w-0">
              <!-- Top row: Category pill + Heart wishlist icon button -->
              <div class="flex items-center justify-between gap-1.5">
                <span class="bg-[#e0e7ff] text-[#051329] text-[10px] font-bold px-2 py-0.5 rounded-full truncate">${escapeHtml(i.category)}</span>
                ${isAdmin ? `
                  <div class="flex items-center gap-1 shrink-0">
                    <button type="button" data-id="${sid}" onclick="openPartForm(this.dataset.id)" class="bg-gray-100 border text-[9px] font-bold px-1.5 py-0.5 rounded">Edit</button>
                    <button type="button" data-id="${sid}" ${visBusy ? "disabled" : ""} onclick="toggleVis(this.dataset.id)" class="text-[9px] font-bold px-1.5 py-0.5 rounded ${visBusy ? "opacity-50" : ""} ${vis?'bg-emerald-100 text-emerald-800':'bg-red-100 text-red-700'}">${vis?'SHOW':'HIDE'}</button>
                    <button type="button" data-id="${sid}" ${photoBusy ? "disabled" : ""} onclick="pickPhoto(this.dataset.id)" class="bg-blue-50 text-blue-700 text-[9px] font-bold px-1.5 py-0.5 rounded ${photoBusy ? "opacity-50" : ""}" title="Photo">📷</button>
                    <button type="button" data-id="${sid}" onclick="askDeletePart(this.dataset.id)" class="text-red-600 text-xs px-1" title="Delete">🗑️</button>
                  </div>
                ` : `
                  <button type="button" onclick="toggleWishlist('${sid}', event)" class="w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-90 cursor-pointer ${isWish ? 'text-red-500 bg-red-50' : 'text-slate-400 hover:text-red-500 bg-slate-50'}" title="${isWish ? 'Remove from Wishlist' : 'Add to Wishlist'}" aria-label="Wishlist">
                    <svg class="w-4 h-4 ${isWish ? 'fill-red-500 stroke-red-500' : 'fill-none stroke-current'}" viewBox="0 0 24 24" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
                    </svg>
                  </button>
                `}
              </div>

              <!-- Bold 2-line Product Title -->
              <h3 class="text-[#051329] font-extrabold text-xs uppercase line-clamp-2 leading-snug mt-1">${escapeHtml(i.name)}</h3>

              <!-- Green ✓ In Stock pill -->
              <div class="mt-1 bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded-full w-fit">
                ✓ In Stock
              </div>

              <!-- Price row: Bold Red selling price + strikethrough MRP -->
              <div class="flex items-baseline gap-1.5 flex-wrap mt-1">
                <span class="text-base font-black text-[#dc2626]">₹${rate}</span>
                ${mrp > rate ? `<span class="text-[11px] text-slate-400 line-through">₹${mrp}</span>` : ''}
              </div>

              <!-- Discount row: Red % OFF badge + Green Save ₹... outline badge -->
              ${savings > 0 ? `
                <div class="flex items-center gap-1.5 flex-wrap mt-0.5">
                  <span class="bg-[#dc2626] text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full leading-none">${discountPercent}% OFF</span>
                  <span class="border border-emerald-500 text-emerald-700 text-[9px] font-bold px-1.5 py-0.5 rounded-full leading-none">Save ₹${savings}</span>
                </div>
              ` : ''}

              <!-- Star Rating Line: Yellow star with bold 4.5 and (120 Reviews) -->
              <div class="flex items-center gap-1.5 mt-1 text-[11px] text-slate-500">
                <svg class="w-3.5 h-3.5 text-[#facc15] fill-[#facc15] shrink-0" viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/>
                </svg>
                <span class="font-bold text-slate-800">4.5</span>
                <span>(120 Reviews)</span>
              </div>
            </div>

            <!-- Bottom row: - 1 + stepper stacked above full-width Deep Navy Add to Cart button -->
            <div class="mt-2.5 pt-1.5 border-t border-slate-100 flex flex-col gap-1.5">
              <div class="flex items-center justify-between">
                <span class="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Qty</span>
                <div class="flex items-center bg-slate-100 rounded-full px-2 py-0.5 text-xs font-bold text-slate-800 border border-slate-200/60 shadow-2xs">
                  <button type="button" onclick="handleCardQtyChange('${sid}', -1, event)" class="w-5 h-5 flex items-center justify-center text-slate-600 hover:text-slate-900 active:scale-90 text-sm font-black cursor-pointer select-none" aria-label="Decrease quantity">−</button>
                  <span class="w-6 text-center font-black text-xs text-[#051329] select-none">${curQty}</span>
                  <button type="button" onclick="handleCardQtyChange('${sid}', 1, event)" class="w-5 h-5 flex items-center justify-center text-slate-600 hover:text-slate-900 active:scale-90 text-sm font-black cursor-pointer select-none" aria-label="Increase quantity">+</button>
                </div>
              </div>
              <button type="button" onclick="handleCardAddToCart('${sid}', event)" class="w-full bg-[#051329] hover:bg-[#0a1e3f] active:scale-[0.98] text-white text-[11px] font-bold py-1.5 rounded-full flex items-center justify-center gap-1.5 shadow-xs transition-transform cursor-pointer">
                <svg class="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="9" cy="21" r="1"/>
                  <circle cx="20" cy="21" r="1"/>
                  <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
                </svg>
                <span>${(cart[sid] || 0) > 0 ? `Add to Cart (${cart[sid]})` : 'Add to Cart'}</span>
              </button>
            </div>
          </div>
        </div>`;
      }).join("");

      requestAnimationFrame(() => {
        list.forEach(i => {
          const sid = String(i.id);
          const savedSlide = cardSlideMap[sid];
          if (savedSlide && savedSlide > 0) {
            const el = document.getElementById(`cardScroll_${sid}`);
            if (el && el.clientWidth) {
              el.scrollLeft = savedSlide * el.clientWidth;
            }
          }
        });

        initCardIntersectionObserver();
        if (cardObserver) {
          cardObserver.disconnect();
          const cardCards = box.querySelectorAll("[data-card-sid]");
          cardCards.forEach(c => cardObserver.observe(c));
        }
      });
    }

    function convertImageUrlToJpegDataUrl(url, timeoutMs = 2500) {
      return new Promise((resolve) => {
        if (!url || typeof url !== "string") return resolve(null);
        const cleanUrl = url.trim();
        if (!cleanUrl) return resolve(null);

        const img = new Image();
        img.crossOrigin = "anonymous";

        let done = false;
        const timer = setTimeout(() => {
          if (!done) {
            done = true;
            resolve(null);
          }
        }, timeoutMs);

        img.onload = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          try {
            const canvas = document.createElement("canvas");
            canvas.width = 64;
            canvas.height = 64;
            const ctx = canvas.getContext("2d");
            if (!ctx) return resolve(null);
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, 64, 64);
            ctx.drawImage(img, 0, 0, 64, 64);
            const dataUrl = canvas.toDataURL("image/jpeg", 0.75);
            resolve(dataUrl);
          } catch (e) {
            resolve(null);
          }
        };

        img.onerror = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve(null);
        };

        img.src = cleanUrl;
      });
    }

    async function downloadRateListPdf() {
      const btn = document.getElementById("downloadRateListPdfBtn");
      const btnText = document.getElementById("downloadRateListPdfText");

      const origText = btnText ? btnText.textContent : "Download PDF";
      if (btn) btn.disabled = true;
      if (btnText) btnText.textContent = "Downloading PDF...";

      try {
        // Ensure jsPDF and AutoTable are loaded
        if (!window.jspdf || !window.jspdf.jsPDF) {
          await new Promise((resolve, reject) => {
            let attempts = 0;
            const check = () => {
              if (window.jspdf && window.jspdf.jsPDF) return resolve(true);
              attempts++;
              if (attempts > 50) return reject(new Error("Timeout loading PDF library"));
              setTimeout(check, 100);
            };
            const s1 = document.createElement("script");
            s1.src = "https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js";
            s1.onload = () => {
              const s2 = document.createElement("script");
              s2.src = "https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.2/dist/jspdf.plugin.autotable.min.js";
              s2.onload = () => check();
              s2.onerror = () => reject(new Error("AutoTable failed to load"));
              document.head.appendChild(s2);
            };
            s1.onerror = () => reject(new Error("jsPDF failed to load"));
            document.head.appendChild(s1);
          });
        }

        const { jsPDF } = window.jspdf || window;
        if (!jsPDF) {
          throw new Error("jsPDF constructor unavailable");
        }

        const doc = new jsPDF({
          orientation: "portrait",
          unit: "pt",
          format: "a4"
        });

        const activeList = Array.isArray(currentFilteredCatalogItems) && currentFilteredCatalogItems.length > 0
          ? currentFilteredCatalogItems
          : getList();

        // Preload & compress product images to 64x64 JPEG via offscreen canvas
        const imagePromises = activeList.map((item) => {
          const photos = typeof getProductDisplaySlides === "function" ? getProductDisplaySlides(item) : [];
          const rawImg = (photos && photos.length ? photos[0] : "") || sanitizeImageUrl(item.image_url || item.image || "");
          return convertImageUrlToJpegDataUrl(rawImg, 2200);
        });
        const preloadedImages = await Promise.all(imagePromises);

        const todayStr = new Date().toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric"
        });

        // Store Header Box: #051329 Deep Navy
        doc.setFillColor(5, 19, 41);
        doc.rect(36, 28, 523, 70, "F");

        doc.setTextColor(255, 255, 255);
        doc.setFontSize(14);
        doc.setFont("helvetica", "bold");
        doc.text("GHUMO BIKE STORE", 48, 50);

        doc.setFontSize(9.5);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(254, 202, 202);
        doc.text("Wholesale & Retail Spare Parts Rate List", 48, 66);

        doc.setFontSize(8.5);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(226, 232, 240);
        doc.text(`WhatsApp: +91 9625489457  |  Faridabad, Haryana  |  Date: ${todayStr}`, 48, 82);

        // Filter / Summary Line
        let filterDesc = activeCat && activeCat !== "All Items" ? `Category: ${activeCat}` : "All Items";
        if (activeBrand) filterDesc += ` | Brand: ${activeBrand}`;
        if (query) filterDesc += ` | Search: "${query}"`;
        filterDesc += ` | Total Visible: ${activeList.length} Items`;

        doc.setFontSize(8);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(71, 85, 105);
        doc.text(filterDesc, 38, 114);

        // Table Rows: S.No, Photo, Part Name, Category / Bike Model, Rate (Rs.)
        const rows = activeList.map((item, idx) => {
          const sNo = String(idx + 1);
          const photoPlaceholder = preloadedImages[idx] ? "" : "-";
          const name = item.name || "Spare Part";
          const cat = item.category || "General";
          const spec = item.spec ? ` (${item.spec})` : "";
          const brand = item.brand ? ` [${item.brand}]` : "";
          const rateVal = Math.max(0, Number(item.rate ?? item.price) || 0);
          return [sNo, photoPlaceholder, `${name}${spec}`, `${cat}${brand}`, `Rs. ${rateVal}`];
        });

        const autoTableFn = (typeof doc.autoTable === "function") 
          ? doc.autoTable.bind(doc) 
          : (window.jspdf && typeof window.jspdf.autoTable === "function")
            ? (opts) => window.jspdf.autoTable(doc, opts)
            : null;

        if (autoTableFn) {
          autoTableFn({
            startY: 122,
            margin: { left: 36, right: 36, bottom: 42 },
            head: [["S.No", "Photo", "Part Name", "Category / Bike Model", "Rate (Rs.)"]],
            body: rows,
            theme: "striped",
            headStyles: {
              fillColor: [5, 19, 41],
              textColor: [255, 255, 255],
              fontSize: 9,
              fontStyle: "bold",
              halign: "left"
            },
            columnStyles: {
              0: { halign: "center", cellWidth: 26 },
              1: { halign: "center", cellWidth: 20, minCellHeight: 18 },
              2: { halign: "left", fontStyle: "bold" },
              3: { halign: "left" },
              4: { halign: "right", fontStyle: "bold", textColor: [220, 38, 38], cellWidth: 68 }
            },
            alternateRowStyles: {
              fillColor: [248, 250, 252]
            },
            styles: {
              fontSize: 8.5,
              cellPadding: 4,
              valign: "middle",
              minCellHeight: 18
            },
            didDrawCell: (data) => {
              if (data.section === "body" && data.column.index === 1) {
                const rowIdx = data.row.index;
                const imgData = preloadedImages[rowIdx];
                if (imgData) {
                  const imgSize = 14;
                  const x = data.cell.x + (data.cell.width - imgSize) / 2;
                  const y = data.cell.y + (data.cell.height - imgSize) / 2;
                  try {
                    doc.addImage(imgData, "JPEG", x, y, imgSize, imgSize);
                  } catch (err) {}
                }
              }
            },
            didDrawPage: (data) => {
              const pageCount = doc.internal.getNumberOfPages();
              doc.setFontSize(7.5);
              doc.setFont("helvetica", "normal");
              doc.setTextColor(148, 163, 184);
              doc.text(
                `GHUMO BIKE STORE • Page ${pageCount} • Direct WhatsApp Orders: +91 9625489457`,
                36,
                815
              );
            }
          });
        }

        doc.save("GHUMO-BIKE-STORE-Rate-List.pdf");
        showToast("Rate List PDF Downloaded ✓", 2500);
      } catch (err) {
        console.error("PDF generation error:", err);
        showToast("Could not generate PDF. Please try again.", 3000);
      } finally {
        setTimeout(() => {
          if (btn) btn.disabled = false;
          if (btnText) btnText.textContent = origText;
        }, 1200);
      }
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
        const prof = (typeof getCustomerProfile === "function") ? getCustomerProfile() : null;
        if (prof && (prof.name || prof.phone || prof.address || prof.city || prof.pin)) {
          return {
            customer_name: prof.name || "",
            mobile_number: prof.phone || "",
            shop_name_or_number: prof.shop || "",
            full_address: prof.address || "",
            area_locality: prof.city || "",
            pin_code: prof.pin || ""
          };
        }
        const saved = JSON.parse(localStorage.getItem("gbs_last_customer") || "null");
        if (saved && (saved.customer_name || saved.mobile_number || saved.full_address)) {
          return {
            customer_name: String(saved.customer_name || "").trim(),
            mobile_number: String(saved.mobile_number || "").trim(),
            shop_name_or_number: String(saved.shop_name_or_number || "").trim(),
            full_address: String(saved.full_address || "").trim(),
            area_locality: String(saved.area_locality || "").trim(),
            pin_code: String(saved.pin_code || "").trim()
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
      if (typeof updateLightboxCartAction === "function") {
        updateLightboxCartAction();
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
        if (typeof updateLightboxCartAction === "function") {
          updateLightboxCartAction();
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

      const custProf = (typeof getCustomerProfile === "function") ? getCustomerProfile() : null;
      const custIdLine = custProf && custProf.id ? `*Customer ID:* ${custProf.id}\n` : "";

      const msg = [
        `*NEW ORDER - GHUMO BIKE STORE*`,
        `${custIdLine}*Customer:* ${customer_name} (${mobile_number})`,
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
        if (typeof saveCustomerProfile === "function") {
          saveCustomerProfile({
            name: customer_name,
            phone: mobile_number,
            shop: shop_name_or_number,
            address: full_address,
            city: area_locality,
            pin: pin_code
          });
        }
        const orderId = "ORD-" + Math.floor(100000 + Math.random() * 900000);
        saveCustomerOrderLocally({
          id: orderId,
          date: new Date().toISOString(),
          status: "Pending",
          customer_name,
          mobile_number,
          shop_name_or_number,
          full_address: addressLine,
          items: orderItems,
          total_amount,
          waUrl
        });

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
        if (typeof saveCustomerProfile === "function") {
          saveCustomerProfile({
            name: pending.details.customer_name,
            phone: pending.details.mobile_number,
            shop: pending.details.shop_name_or_number,
            address: pending.details.full_address,
            city: pending.details.area_locality,
            pin: pending.details.pin_code
          });
        }
        const orderId = "ORD-" + Math.floor(100000 + Math.random() * 900000);
        saveCustomerOrderLocally({
          id: orderId,
          date: new Date().toISOString(),
          status: "Pending",
          customer_name: pending.details.customer_name,
          mobile_number: pending.details.mobile_number,
          shop_name_or_number: pending.details.shop_name_or_number,
          full_address: `${pending.details.full_address || ""}${pending.details.area_locality ? `, ${pending.details.area_locality}` : ""}${pending.details.pin_code ? ` - ${pending.details.pin_code}` : ""}`,
          items: pending.orderItems || [],
          total_amount: pending.total_amount || 0,
          waUrl: pending.waUrl || ""
        });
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

    // ==========================================
    // 📢 16:9 VIDEO & IMAGE ADS MODULE
    // ==========================================
    const PREVIEW_ADS_KEY = "gbs_preview_ads_v1";
    const LIVE_ADS_KEY = "gbs_live_ads_v1";
    const UNIFIED_ADS_KEY = "gbs_store_ads_v1";

    // Clean initial fallback - live ads are fetched from Supabase table 'ad_banners'
    const DEFAULT_PREVIEW_ADS = [];
    const BANNER_PLACEHOLDER_SVG = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='800' height='450' viewBox='0 0 800 450'><rect width='800' height='450' fill='%230f172a'/><text x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%23facc15' font-family='sans-serif' font-size='22' font-weight='bold'>GHUMO BIKE STORE</text></svg>";

    function isNumericId(val) {
      if (val === null || val === undefined) return false;
      if (typeof val === "number" && !isNaN(val)) return true;
      if (typeof val === "string") {
        const trimmed = val.trim();
        return trimmed.length > 0 && /^\d+$/.test(trimmed);
      }
      return false;
    }

    var storeAds = [];
    var storeAdsLoaded = false;
    var pendingDeleteAdId = null;
    var currentAdIndex = 0;
    var adCarouselTimer = null;
    var isAdAddFormOpen = false;
    var editingAdId = null;
    var adFormMediaType = "image";
    var adFormMediaUrl = "";
    var adFormMediaDuration = 0;
    var adFormShowPromoBanner = false;
    var adFormHeadline = "";
    var adFormTagline = "";
    var adFormLinkedProductId = null;
    var adFormActive = true;
    var adSoundMuted = true;
    var adCarouselTouchStartX = 0;
    var adCarouselTouchStartY = 0;
    var adCarouselRenderHash = "";

    var isUploadingBannerMedia = false;
    var bannerUploadStatusText = "";
    var bannerUploadError = null;
    var isSavingBanner = false;
    var bannerSaveError = null;
    var bannerSupabaseStatus = "";

    try {
      storeAds = loadStoreAds();
      storeAdsLoaded = true;
    } catch (e) {
      console.warn("Initial loadStoreAds notice:", e);
    }

    function renderBicolorHeadline(text) {
      if (!text) return "";
      const raw = String(text).trim();
      if (raw.includes("//")) {
        const parts = raw.split("//");
        return `<span class="text-white">${escapeHtml(parts[0].trim())}</span> <span class="text-[#facc15]">${escapeHtml(parts.slice(1).join("//").trim())}</span>`;
      }
      if (raw.includes(":")) {
        const parts = raw.split(":");
        return `<span class="text-white">${escapeHtml(parts[0].trim())}:</span> <span class="text-[#facc15]">${escapeHtml(parts.slice(1).join(":").trim())}</span>`;
      }
      const words = raw.split(/\s+/);
      if (words.length <= 1) {
        return `<span class="text-white">${escapeHtml(raw)}</span>`;
      }
      if (words.length === 2) {
        return `<span class="text-white">${escapeHtml(words[0])}</span> <span class="text-[#facc15]">${escapeHtml(words[1])}</span>`;
      }
      const mid = Math.ceil(words.length / 2);
      const first = words.slice(0, mid).join(" ");
      const second = words.slice(mid).join(" ");
      return `<span class="text-white">${escapeHtml(first)}</span> <span class="text-[#facc15]">${escapeHtml(second)}</span>`;
    }

    function parsePromoHeadlineParts(text) {
      if (!text) return { line1: "", line2: "" };
      const raw = String(text).trim();
      if (raw.includes("//")) {
        const parts = raw.split("//");
        return {
          line1: parts[0].trim(),
          line2: parts.slice(1).join("//").trim()
        };
      }
      if (raw.includes(":")) {
        const parts = raw.split(":");
        return {
          line1: parts[0].trim(),
          line2: parts.slice(1).join(":").trim()
        };
      }
      const words = raw.split(/\s+/).filter(Boolean);
      if (words.length <= 1) {
        return { line1: words[0] || "", line2: "" };
      }
      if (words.length === 2) {
        return { line1: words[0], line2: words[1] };
      }
      const mid = Math.ceil(words.length / 2);
      return {
        line1: words.slice(0, mid).join(" "),
        line2: words.slice(mid).join(" ")
      };
    }

    function goToAdSlide(idx, event) {
      if (event) {
        event.preventDefault();
        event.stopPropagation();
      }
      const activeAds = (storeAds || []).filter(a => a && a.active === true);
      if (idx < 0 || idx >= activeAds.length) return;
      currentAdIndex = idx;
      renderHomeAdCarousel();
    }

    function loadStoreAds() {
      var result = [];
      try {
        var isPreview = typeof isPreviewEnvironment === "function" && isPreviewEnvironment();
        var primaryKey = isPreview ? PREVIEW_ADS_KEY : LIVE_ADS_KEY;
        var secondaryKey = isPreview ? LIVE_ADS_KEY : PREVIEW_ADS_KEY;
        var raw = localStorage.getItem(primaryKey) || 
                  localStorage.getItem(secondaryKey) || 
                  localStorage.getItem(UNIFIED_ADS_KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            var hasActive = parsed.some(function(a) { return a && a.active === true; });
            if (hasActive) {
              result = parsed;
            }
          }
        }
      } catch (e) {
        console.warn("Failed reading ads from localStorage:", e);
      }
      try {
        storeAds = result;
        storeAdsLoaded = true;
      } catch (e) {}
      return result;
    }

    async function saveStoreAds(ads) {
      storeAds = Array.isArray(ads) ? ads : [];
      storeAdsLoaded = true;
      try {
        const json = JSON.stringify(storeAds);
        const isPreview = typeof isPreviewEnvironment === "function" && isPreviewEnvironment();
        const key = isPreview ? PREVIEW_ADS_KEY : LIVE_ADS_KEY;
        localStorage.setItem(key, json);
        localStorage.setItem(LIVE_ADS_KEY, json);
        localStorage.setItem(PREVIEW_ADS_KEY, json);
        localStorage.setItem(UNIFIED_ADS_KEY, json);
      } catch (e) {
        console.warn("Error saving ads to localStorage:", e);
      }
    }

    async function fetchStoreAdsFromSupabase(forceRefresh = false) {
      if (!sb) return;
      try {
        let query = sb.from("ad_banners").select("*").order("sort_order", { ascending: true });
        if (typeof isAdmin === "undefined" || !isAdmin) {
          query = query.eq("is_active", true);
        }
        const { data, error } = await query;
        if (error) {
          console.warn("Supabase ad_banners fetch error:", error);
          bannerSupabaseStatus = error.message || String(error);
          return;
        }
        if (Array.isArray(data)) {
          bannerSupabaseStatus = "";
          if (data.length > 0) {
            storeAds = data.map(r => ({
              id: isNumericId(r.id) ? Number(r.id) : r.id,
              type: r.media_type || (r.type || "image"),
              mediaUrl: r.media_url || r.mediaUrl,
              headline: r.title || r.headline || "Store Special Offer",
              tagline: r.tagline || "",
              showPromoBanner: Boolean(r.show_promo_banner ?? r.showPromoBanner),
              productId: r.linked_product_id ?? r.productId ?? null,
              active: r.is_active ?? r.active ?? true,
              order: r.sort_order ?? r.order ?? 0,
              createdAt: r.created_at || r.createdAt
            }));
            storeAdsLoaded = true;
            await saveStoreAds(storeAds);
            if (typeof isAdmin === "undefined" || !isAdmin) {
              renderHomeAdCarousel();
            } else {
              renderAdminAdsManager();
            }
          }
        }
      } catch (err) {
        console.warn("Error fetching banners from Supabase:", err);
      }
    }

    async function uploadBannerMediaFileToSupabase(file) {
      if (!file) return null;
      if (!sb) {
        throw new Error("Supabase is not initialized. Please check connection.");
      }

      const isVideo = file.type.startsWith("video/") || /\.(mp4|webm|mov|m4v|mkv)$/i.test(file.name);

      if (isVideo) {
        const tempVideo = document.createElement("video");
        tempVideo.preload = "metadata";
        const objectUrl = URL.createObjectURL(file);
        tempVideo.src = objectUrl;
        await new Promise((resolve) => {
          tempVideo.onloadedmetadata = () => {
            URL.revokeObjectURL(objectUrl);
            const duration = tempVideo.duration;
            if (duration > 61) {
              throw new Error(`Video is too long (${Math.round(duration)}s)! Maximum allowed is 60s.`);
            }
            adFormMediaDuration = Math.round(duration);
            resolve();
          };
          tempVideo.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            resolve();
          };
        });
      }

      isUploadingBannerMedia = true;
      bannerUploadStatusText = `Uploading ${isVideo ? 'video' : 'image'} (${(file.size / (1024 * 1024)).toFixed(1)}MB) to Supabase Storage (banners/)...`;
      bannerUploadError = null;
      renderAdminAdsManager();

      try {
        const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const ext = cleanName.split('.').pop() || (isVideo ? 'mp4' : 'jpg');
        const safeKey = `banners/banner_${Date.now()}_${Math.random().toString(36).substring(2, 8)}.${ext}`;
        const contentType = file.type || (isVideo ? (ext === 'webm' ? 'video/webm' : 'video/mp4') : (ext === 'png' ? 'image/png' : (ext === 'webp' ? 'image/webp' : 'image/jpeg')));

        const { data: uploadData, error: uploadErr } = await sb.storage
          .from(PHOTO_BUCKET)
          .upload(safeKey, file, { contentType, upsert: true });

        if (uploadErr) {
          throw uploadErr;
        }

        const { data: pubData } = sb.storage.from(PHOTO_BUCKET).getPublicUrl(safeKey);
        if (!pubData || !pubData.publicUrl) {
          throw new Error("Could not generate public URL for uploaded banner.");
        }

        adFormMediaUrl = pubData.publicUrl;
        adFormMediaType = isVideo ? "video" : "image";
        isUploadingBannerMedia = false;
        bannerUploadStatusText = "";
        bannerUploadError = null;
        showToast(`${isVideo ? 'Video' : '16:9 Image'} uploaded to Supabase Storage ✅`, 2200);
        renderAdminAdsManager();
        return adFormMediaUrl;
      } catch (err) {
        isUploadingBannerMedia = false;
        bannerUploadStatusText = "";
        bannerUploadError = err.message || err.error_description || String(err);
        showToast(`Upload failed: ${bannerUploadError}`, 4000, true);
        renderAdminAdsManager();
        throw err;
      }
    }

    function getAdSoundIconHtml(muted) {
      return muted
        ? `<svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2"></path></svg>`
        : `<svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z"></path></svg>`;
    }

    function syncAdVideosPlayback(activeAds) {
      if (!activeAds || !activeAds.length) return;
      activeAds.forEach((ad, idx) => {
        if (ad && ad.type === "video") {
          const v = document.getElementById(`adVideo_${idx}`);
          if (v) {
            if (idx === currentAdIndex) {
              v.muted = adSoundMuted;
              const p = v.play();
              if (p !== undefined) {
                p.catch(() => {});
              }
            } else {
              try {
                if (!v.paused) v.pause();
                v.currentTime = 0;
              } catch (e) {}
            }
          }
        }
      });
    }

    function renderHomeAdCarousel(forceRebuild = false) {
      const container = document.getElementById("homeAdCarouselContainer");
      if (!container) return;

      if (typeof isAdmin !== "undefined" && isAdmin) {
        container.classList.add("hidden");
        container.innerHTML = "";
        adCarouselRenderHash = "";
        if (adCarouselTimer) {
          clearTimeout(adCarouselTimer);
          adCarouselTimer = null;
        }
        return;
      }

      if (typeof storeAdsLoaded === "undefined" || !storeAdsLoaded || typeof storeAds === "undefined" || !storeAds || storeAds.length === 0) {
        if (typeof loadStoreAds === "function") {
          loadStoreAds();
        }
      }

      var currentAds = (typeof storeAds !== "undefined" && Array.isArray(storeAds)) ? storeAds : [];
      let activeAds = currentAds.filter(a => a && a.active === true);
      if (!activeAds || activeAds.length === 0) {
        activeAds = JSON.parse(JSON.stringify(DEFAULT_PREVIEW_ADS));
      }
      if (!activeAds || activeAds.length === 0) {
        activeAds = JSON.parse(JSON.stringify(DEFAULT_PREVIEW_ADS));
      }

      container.classList.remove("hidden");

      if (currentAdIndex >= activeAds.length || currentAdIndex < 0) {
        currentAdIndex = 0;
      }

      const activeAd = activeAds[currentAdIndex] || activeAds[0];
      if (!activeAd) {
        // Only show placeholder on a brand-new device where localStorage has no cached banners yet
        if (!document.getElementById("adCarouselFrame")) {
          container.innerHTML = `
            <div class="w-full">
              <div id="adCarouselFrame" class="w-full aspect-video relative rounded-2xl overflow-hidden shadow-lg border border-white/10 bg-slate-900 select-none animate-pulse" style="aspect-ratio: 16 / 9;">
                <div class="absolute inset-0 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 opacity-80"></div>
                <div class="relative z-10 w-full h-full flex flex-col items-center justify-center gap-2 text-center px-4">
                  <div class="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-amber-400">
                    <svg class="w-5 h-5 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path></svg>
                  </div>
                  <div class="text-xs font-semibold text-gray-300">Loading Latest Store Deals...</div>
                  <div class="text-[10px] text-gray-500 font-medium">Ghumo Bike Store Deals &amp; Offers</div>
                </div>
              </div>
            </div>
          `;
        }
        return;
      }

      if (adCarouselTimer) {
        clearTimeout(adCarouselTimer);
        adCarouselTimer = null;
      }

      if (activeAds.length > 1) {
        if (activeAd.type === "image") {
          adCarouselTimer = setTimeout(() => {
            nextAdSlide();
          }, 5000);
        } else if (activeAd.type === "video") {
          adCarouselTimer = setTimeout(() => {
            nextAdSlide();
          }, 25000);
        }
      }

      const activeAdsHash = activeAds.map(a => `${a.id}_${a.type}_${a.mediaUrl}_${a.productId}`).join("|");
      const track = document.getElementById("adCarouselTrack");

      if (!forceRebuild && track && adCarouselRenderHash === activeAdsHash) {
        // Fast path: reuse existing track to ensure hardware-accelerated 500ms slide transition
        track.style.transform = `translateX(-${currentAdIndex * 100}%)`;

        const dotsContainer = document.getElementById("adCarouselDots");
        if (dotsContainer) {
          Array.from(dotsContainer.children).forEach((dot, idx) => {
            if (idx === currentAdIndex) {
              dot.className = "w-4 h-1 rounded-full bg-amber-400 transition-all shadow-xs";
            } else {
              dot.className = "w-1.5 h-1 rounded-full bg-white/50 hover:bg-white transition-all shadow-xs";
            }
          });
        }

        syncAdVideosPlayback(activeAds);
        return;
      }

      // Full rebuild path: construct the track and slides
      adCarouselRenderHash = activeAdsHash;

      const slidesHtml = activeAds.map((ad, idx) => {
        const isVideo = ad.type === "video";
        const soundBtnHtml = isVideo
          ? `<button type="button" onclick="toggleAdSound(event)" ontouchstart="event.stopPropagation()" ontouchend="event.stopPropagation()" class="ad-sound-btn absolute bottom-6 right-7 w-10 h-10 rounded-full bg-black/95 text-white flex items-center justify-center border border-white/25 shadow-lg z-20 cursor-pointer hover:bg-black active:scale-90 transition-transform" style="bottom: 24px; right: 28px;" aria-label="Toggle Sound">${getAdSoundIconHtml(adSoundMuted)}</button>`
          : "";

        return `
          <div class="w-full h-full shrink-0 relative overflow-hidden flex items-center justify-center ${ad.productId ? 'cursor-pointer' : ''}"
               onclick="handleAdDealClick(${ad.productId ? ad.productId : 'null'})">
            ${isVideo ? `
              <video id="adVideo_${idx}" data-ad-idx="${idx}" class="w-full h-full object-cover pointer-events-none select-none" src="${escapeHtml(ad.mediaUrl)}" ${idx === currentAdIndex ? 'autoplay' : ''} muted playsinline loop onended="handleAdVideoEnded()"></video>
              ${soundBtnHtml}
            ` : `
              <img src="${escapeHtml(ad.mediaUrl)}" alt="${escapeHtml(ad.headline || 'Store Ad')}" class="w-full h-full object-cover pointer-events-none select-none" loading="${idx === 0 ? 'eager' : 'lazy'}" onerror="this.onerror=null;this.src='${BANNER_PLACEHOLDER_SVG}'" />
            `}
          </div>
        `;
      }).join("");

      const navControlsHtml = activeAds.length > 1 ? `
        <button type="button" onclick="prevAdSlide(event)" ontouchstart="event.stopPropagation()" ontouchend="event.stopPropagation()" aria-label="Previous Ad" class="absolute left-0.5 top-1/2 -translate-y-1/2 w-9 h-12 flex items-center justify-center bg-transparent border-0 shadow-none text-white/90 hover:text-white active:scale-90 transition z-30 cursor-pointer pointer-events-auto select-none">
          <svg class="w-5 h-5 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] text-white/90" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" /></svg>
        </button>
        <button type="button" onclick="nextAdSlide(event)" ontouchstart="event.stopPropagation()" ontouchend="event.stopPropagation()" aria-label="Next Ad" class="absolute right-0.5 top-1/2 -translate-y-1/2 w-9 h-12 flex items-center justify-center bg-transparent border-0 shadow-none text-white/90 hover:text-white active:scale-90 transition z-30 cursor-pointer pointer-events-auto select-none">
          <svg class="w-5 h-5 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] text-white/90" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" /></svg>
        </button>
        <div id="adCarouselDots" class="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-black/40 backdrop-blur-xs z-30 pointer-events-auto">
          ${activeAds.map((_, idx) => `
            <button type="button" onclick="goToAdSlide(${idx}, event)" aria-label="Slide ${idx + 1}" class="${idx === currentAdIndex ? 'w-4 h-1 rounded-full bg-amber-400' : 'w-1.5 h-1 rounded-full bg-white/50 hover:bg-white'} transition-all shadow-xs"></button>
          `).join('')}
        </div>
      ` : "";

      container.innerHTML = `
        <div class="w-full">
          <div id="adCarouselFrame"
               class="w-full aspect-video relative rounded-2xl overflow-hidden shadow-lg border border-white/10 bg-black select-none"
               style="aspect-ratio: 16 / 9;"
               ontouchstart="handleAdTouchStart(event)"
               ontouchend="handleAdTouchEnd(event)">
            <div id="adCarouselTrack"
                 class="flex w-full h-full transition-transform duration-500 ease-out"
                 style="transform: translateX(-${currentAdIndex * 100}%);">
              ${slidesHtml}
            </div>
            ${navControlsHtml}
          </div>
        </div>
      `;

      syncAdVideosPlayback(activeAds);
    }

    // Immediately render cached ads from localStorage on initial script execution
    try {
      if (typeof isAdmin === "undefined" || !isAdmin) {
        renderHomeAdCarousel();
      }
    } catch (e) {}

    function nextAdSlide(event) {
      if (event) {
        event.preventDefault();
        event.stopPropagation();
      }
      if (typeof isAdmin !== "undefined" && isAdmin) {
        if (adCarouselTimer) {
          clearTimeout(adCarouselTimer);
          adCarouselTimer = null;
        }
        return;
      }
      const activeAds = (storeAds || []).filter(a => a && a.active === true);
      if (activeAds.length <= 1) return;
      currentAdIndex = (currentAdIndex + 1) % activeAds.length;
      renderHomeAdCarousel();
    }

    function prevAdSlide(event) {
      if (event) {
        event.preventDefault();
        event.stopPropagation();
      }
      if (typeof isAdmin !== "undefined" && isAdmin) {
        if (adCarouselTimer) {
          clearTimeout(adCarouselTimer);
          adCarouselTimer = null;
        }
        return;
      }
      const activeAds = (storeAds || []).filter(a => a && a.active === true);
      if (activeAds.length <= 1) return;
      currentAdIndex = (currentAdIndex - 1 + activeAds.length) % activeAds.length;
      renderHomeAdCarousel();
    }

    function handleAdTouchStart(e) {
      if (!e.touches || e.touches.length === 0) return;
      adCarouselTouchStartX = e.touches[0].clientX;
      adCarouselTouchStartY = e.touches[0].clientY;
    }

    function handleAdTouchEnd(e) {
      if (!e.changedTouches || e.changedTouches.length === 0) return;
      const deltaX = e.changedTouches[0].clientX - adCarouselTouchStartX;
      const deltaY = e.changedTouches[0].clientY - adCarouselTouchStartY;
      if (Math.abs(deltaX) > 35 && Math.abs(deltaX) > Math.abs(deltaY)) {
        if (deltaX < 0) {
          nextAdSlide();
        } else {
          prevAdSlide();
        }
      }
    }

    function toggleAdSound(event) {
      if (event) {
        event.preventDefault();
        event.stopPropagation();
      }
      adSoundMuted = !adSoundMuted;

      const allVideos = document.querySelectorAll("#homeAdCarouselContainer video");
      allVideos.forEach(v => {
        v.muted = adSoundMuted;
      });

      const activeVideo = document.getElementById(`adVideo_${currentAdIndex}`) || document.querySelector("#homeAdCarouselContainer video");
      if (activeVideo && !adSoundMuted) {
        activeVideo.play().catch(() => {});
      }

      const soundBtns = document.querySelectorAll("#homeAdCarouselContainer .ad-sound-btn");
      soundBtns.forEach(btn => {
        btn.innerHTML = getAdSoundIconHtml(adSoundMuted);
      });
    }

    function handleAdVideoEnded() {
      nextAdSlide();
    }

    function handleAdDealClick(pid) {
      if (!pid) {
        showToast("Explore all bike parts below 🏍️", 1800);
        const cat = document.getElementById("catalogBox");
        if (cat) cat.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      const searchInput = document.getElementById("searchInput");
      if (searchInput && searchInput.value) {
        searchInput.value = "";
        searchTerm = "";
      }
      activeCategory = "All";
      renderAll();

      setTimeout(() => {
        const el = document.getElementById("part-" + pid);
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.classList.add("ring-4", "ring-amber-400");
          setTimeout(() => el.classList.remove("ring-4", "ring-amber-400"), 2400);
          showToast("Viewing featured deal ⚡", 1800);
        } else {
          showToast("Deal product listed below 🏍️", 1800);
        }
      }, 150);
    }

    // ==========================================
    // ADMIN ADS MANAGER SECTION
    // ==========================================
    function renderAdminAdsManager() {
      const container = document.getElementById("adminAdsManagerContent");
      if (!container) return;

      if (!storeAdsLoaded) {
        loadStoreAds();
      }

      const activeCount = storeAds.filter(a => a.active).length;

      let productOptions = `<option value="">-- None (General Brand / Store Offer) --</option>`;
      if (Array.isArray(items)) {
        productOptions += items.map(p => {
          const isSelected = (adFormLinkedProductId === p.id) ? "selected" : "";
          return `<option value="${p.id}" ${isSelected}>${escapeHtml(p.code || '#' + p.id)} - ${escapeHtml(p.name)} (₹${p.price})</option>`;
        }).join("");
      }

      let formHtml = "";
      if (isAdAddFormOpen) {
        formHtml = `
          <div id="adminAdEditorCard" class="bg-[#1c1d22] border border-amber-500/40 rounded-xl p-3.5 space-y-3.5 shadow-xl">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <h3 class="text-sm font-extrabold ${editingAdId ? 'text-blue-400' : 'text-amber-400'} flex items-center gap-1.5">
                  <span>${editingAdId ? '✏️ Edit 16:9 Ad &amp; Replace Media' : '✨ Create New 16:9 Ad or Offer'}</span>
                </h3>
                ${editingAdId ? `
                  <span class="bg-blue-500/20 text-blue-400 border border-blue-500/30 text-[9px] font-black px-1.5 py-0.5 rounded">
                    Editing Mode
                  </span>
                ` : ''}
              </div>
              <button type="button" onclick="toggleAddAdForm(false)" class="text-gray-400 hover:text-white text-xs font-bold px-2 py-1 cursor-pointer">✕ Cancel</button>
            </div>

            <!-- Upload & Save Status Alerts -->
            ${bannerUploadStatusText ? `
              <div class="bg-blue-950/70 border border-blue-500/40 rounded-lg p-2.5 flex items-center gap-2 text-xs text-blue-200">
                <span class="animate-spin text-sm">⏳</span>
                <span class="font-bold">${escapeHtml(bannerUploadStatusText)}</span>
              </div>
            ` : ''}

            ${bannerUploadError ? `
              <div class="bg-rose-950/80 border border-rose-500/50 rounded-lg p-2.5 flex items-start justify-between gap-2 text-xs text-rose-200">
                <div class="min-w-0 flex-1">
                  <div class="font-bold text-rose-400 flex items-center gap-1">
                    <span>⚠️ Supabase Storage Upload Error</span>
                  </div>
                  <div class="font-mono text-[11px] text-rose-300 break-all mt-1">${escapeHtml(bannerUploadError)}</div>
                  <p class="text-[10px] text-gray-400 mt-1">Make sure the 'part-photos' storage bucket allows upload under banners/.</p>
                </div>
                <button type="button" onclick="bannerUploadError=null;renderAdminAdsManager();" class="text-rose-400 hover:text-white text-xs font-bold px-1.5 py-0.5">✕</button>
              </div>
            ` : ''}

            ${bannerSaveError ? `
              <div class="bg-rose-950/80 border border-rose-500/50 rounded-lg p-2.5 flex items-start justify-between gap-2 text-xs text-rose-200">
                <div class="min-w-0 flex-1">
                  <div class="font-bold text-rose-400 flex items-center gap-1">
                    <span>⚠️ Supabase Database Error</span>
                  </div>
                  <div class="font-mono text-[11px] text-rose-300 break-all mt-1">${escapeHtml(bannerSaveError)}</div>
                  <p class="text-[10px] text-gray-400 mt-1">Run the provided SQL snippet in Supabase SQL editor to create table 'ad_banners'.</p>
                </div>
                <button type="button" onclick="bannerSaveError=null;renderAdminAdsManager();" class="text-rose-400 hover:text-white text-xs font-bold px-1.5 py-0.5">✕</button>
              </div>
            ` : ''}

            <!-- Media Pick & Direct URL -->
            <div class="space-y-2">
              <div class="flex items-center justify-between">
                <label class="block text-[11px] font-bold text-gray-300">
                  Upload Binary File to Supabase Storage (${PHOTO_BUCKET}/banners/)
                </label>
                <span class="text-[10px] text-emerald-400 font-bold">16:9 Landscape • Direct Cloud Upload</span>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div class="grid grid-cols-2 gap-1.5">
                  <button type="button" onclick="document.getElementById('adMediaFileInputImage').click()" ${isUploadingBannerMedia ? 'disabled' : ''} class="w-full py-2.5 px-2 rounded-lg bg-sky-600 hover:bg-sky-500 active:scale-[0.99] text-white text-xs font-extrabold border border-sky-400 shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50">
                    <span>🖼️</span>
                    <span>Upload Image</span>
                  </button>
                  <button type="button" onclick="document.getElementById('adMediaFileInputVideo').click()" ${isUploadingBannerMedia ? 'disabled' : ''} class="w-full py-2.5 px-2 rounded-lg bg-purple-600 hover:bg-purple-500 active:scale-[0.99] text-white text-xs font-extrabold border border-purple-400 shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50">
                    <span>🎥</span>
                    <span>Upload Video</span>
                  </button>
                </div>
                <div class="grid grid-cols-2 gap-1.5">
                  <button type="button" onclick="setAdFormMediaType('image')" class="py-2 px-2.5 rounded-lg text-xs font-black border transition-all cursor-pointer ${adFormMediaType === 'image' ? 'bg-amber-400 text-gray-950 border-amber-400 shadow-sm' : 'bg-white/5 text-gray-300 border-white/10 hover:bg-white/10'}">
                    Image Mode
                  </button>
                  <button type="button" onclick="setAdFormMediaType('video')" class="py-2 px-2.5 rounded-lg text-xs font-black border transition-all cursor-pointer ${adFormMediaType === 'video' ? 'bg-amber-400 text-gray-950 border-amber-400 shadow-sm' : 'bg-white/5 text-gray-300 border-white/10 hover:bg-white/10'}">
                    Video Mode
                  </button>
                </div>
              </div>

              <div class="flex gap-2">
                <input id="adMediaUrlInput" type="url" placeholder="Or paste Supabase / CDN public URL..." value="${escapeHtml(adFormMediaUrl || '')}" class="flex-1 bg-black/40 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-400" />
                <button type="button" onclick="applyAdFormUrl()" class="bg-white/10 hover:bg-white/20 active:scale-95 text-white text-xs font-bold px-3 py-1.5 rounded-lg border border-white/20 cursor-pointer">Apply URL</button>
              </div>
            </div>

            <!-- 16:9 Live Preview Box -->
            <div>
              <div class="flex items-center justify-between text-[11px] font-bold text-gray-300 mb-1">
                <span>16:9 Aspect Preview</span>
                ${adFormMediaDuration > 0 ? `<span class="text-amber-400">⏱️ ${adFormMediaDuration}s (Limit 60s)</span>` : ''}
              </div>
              <div class="w-full aspect-video max-h-[175px] bg-black rounded-lg border border-white/15 overflow-hidden relative flex items-center justify-center">
                ${adFormMediaUrl ? (
                  adFormMediaType === 'video'
                    ? `<video src="${escapeHtml(adFormMediaUrl)}" class="w-full h-full object-cover" autoplay muted loop playsinline></video>`
                    : `<img src="${escapeHtml(adFormMediaUrl)}" class="w-full h-full object-cover" />`
                ) : `
                  <div class="text-gray-400 text-xs flex flex-col items-center gap-1.5 py-6">
                    <span class="text-2xl">${adFormMediaType === 'video' ? '🎥' : '🖼️'}</span>
                    <span class="font-medium">No ${adFormMediaType} chosen yet</span>
                  </div>
                `}
              </div>
            </div>

            <!-- Show Promo Banner Style (ON / OFF) Toggle Switch -->
            <div class="bg-black/40 border border-white/10 rounded-xl p-3">
              <div class="flex items-center justify-between gap-2">
                <div>
                  <div class="text-xs font-bold text-white flex items-center gap-2">
                    <span>🎨 Show Promo Banner Style</span>
                    <span class="text-[10px] px-2 py-0.5 rounded font-black ${adFormShowPromoBanner ? 'bg-amber-400 text-gray-950' : 'bg-white/10 text-gray-400'}">
                      ${adFormShowPromoBanner ? 'ON' : 'OFF'}
                    </span>
                  </div>
                  <p class="text-[10px] text-gray-400 mt-0.5">
                    ${adFormShowPromoBanner
                      ? 'Displays bold White+Yellow headline and bright yellow ribbon tagline overlay'
                      : 'Clean & unobstructed media without text overlays (default for clean videos/images)'}
                  </p>
                </div>
                <button type="button" 
                        onclick="toggleAdFormPromoBanner()" 
                        class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${adFormShowPromoBanner ? 'bg-amber-400' : 'bg-gray-700'}" 
                        role="switch" 
                        aria-checked="${adFormShowPromoBanner}">
                  <span class="pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${adFormShowPromoBanner ? 'translate-x-5' : 'translate-x-0'}"></span>
                </button>
              </div>

              ${adFormShowPromoBanner ? `
                <div class="mt-3 pt-3 border-t border-white/10 space-y-2.5">
                  <!-- Headline (White + Yellow) -->
                  <div>
                    <label class="block text-[11px] font-bold text-gray-300 mb-1">
                      Headline (White + Yellow) <span class="text-amber-400">*</span>
                    </label>
                    <input id="adHeadlineInput" 
                           type="text" 
                           maxlength="90" 
                           placeholder="e.g. MEGA SAVINGS // CLUTCH &amp; CHAIN KITS" 
                           value="${escapeHtml(adFormHeadline || '')}"
                           class="w-full bg-black/50 border border-white/15 rounded-lg px-2.5 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-400 font-semibold" />
                    <p class="text-[9px] text-gray-400 mt-1">Tip: Use <span class="text-amber-400 font-mono">//</span> or <span class="text-amber-400 font-mono">:</span> to separate White text from Yellow text.</p>
                  </div>

                  <!-- Yellow Ribbon Tagline -->
                  <div>
                    <label class="block text-[11px] font-bold text-gray-300 mb-1">
                      Yellow Ribbon Tagline <span class="text-amber-400">*</span>
                    </label>
                    <input id="adTaglineInput" 
                           type="text" 
                           maxlength="100" 
                           placeholder="e.g. Bike parts ke liye kahi mat jao, Ghumo par aao" 
                           value="${escapeHtml(adFormTagline || '')}"
                           class="w-full bg-black/50 border border-white/15 rounded-lg px-2.5 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-amber-400 font-semibold" />
                  </div>
                </div>
              ` : `
                <div class="mt-2 text-[10px] text-gray-400 flex items-center gap-1.5">
                  <span class="text-emerald-400 font-bold">✓</span>
                  <span>Slide will render 100% clean and unobstructed with zero overlays.</span>
                </div>
              `}
            </div>

            <!-- Linked Product -->
            <div>
              <label class="block text-[11px] font-bold text-gray-300 mb-1">Link to Store Product (Optional)</label>
              <select id="adLinkedProductSelect" class="w-full bg-black/60 border border-white/15 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-amber-400">
                ${productOptions}
              </select>
            </div>

            <!-- Status Checkbox -->
            <label class="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-gray-200 select-none">
              <input id="adActiveCheck" type="checkbox" ${adFormActive ? 'checked' : ''} class="w-4 h-4 rounded text-amber-400 focus:ring-amber-400 bg-black/60 border-white/20" />
              <span>Make LIVE on Homepage Immediately</span>
            </label>

            <!-- Buttons -->
            <div class="flex items-center gap-2 pt-1">
              <button type="button" onclick="submitNewAd(event)" ${isUploadingBannerMedia || isSavingBanner ? 'disabled' : ''} class="flex-1 py-2 px-3 rounded-lg ${isUploadingBannerMedia || isSavingBanner ? 'opacity-60 cursor-not-allowed bg-gray-700 text-gray-300' : (editingAdId ? 'bg-blue-600 hover:bg-blue-500 text-white' : 'bg-amber-400 hover:bg-amber-300 text-gray-950')} active:scale-[0.99] text-xs font-extrabold shadow-md flex items-center justify-center gap-1.5 cursor-pointer">
                ${isSavingBanner ? '⏳ Saving to Supabase...' : (isUploadingBannerMedia ? '⏳ Uploading Media...' : (editingAdId ? '💾 Save Changes' : '💾 Save Ad to Supabase'))}
              </button>
              <button type="button" onclick="toggleAddAdForm(false)" class="py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-bold border border-white/15 cursor-pointer">
                Cancel
              </button>
            </div>
          </div>
        `;
      }

      let adsListHtml = "";
      if (storeAds.length === 0) {
        adsListHtml = `
          <div class="text-center py-8 text-gray-400 text-xs bg-[#17181c] rounded-xl border border-white/5 space-y-2">
            <span class="text-3xl block">📢</span>
            <p class="font-medium text-gray-300">No promo ads added yet.</p>
            <p class="text-[11px] text-gray-400">Click "+ Add New 16:9 Ad" above to upload an image banner or video ad to Supabase.</p>
          </div>
        `;
      } else {
        adsListHtml = storeAds.map((ad, idx) => {
          let linkedLabel = "General Store Offer";
          if (ad.productId && Array.isArray(items)) {
            const p = items.find(item => item.id === ad.productId);
            if (p) linkedLabel = `${p.code || '#' + p.id} - ${p.name}`;
          }
          const isPendingDelete = pendingDeleteAdId === ad.id;

          return `
            <div class="flex flex-col sm:flex-row gap-3 bg-[#17181c] border border-white/10 rounded-xl p-3 shadow-md">
              <div class="aspect-video w-full sm:w-40 max-h-[110px] rounded-lg overflow-hidden bg-black relative flex-shrink-0 border border-white/10">
                ${ad.type === 'video' ? `
                  <video src="${escapeHtml(ad.mediaUrl)}" class="w-full h-full object-cover" muted></video>
                  <span class="absolute top-1.5 left-1.5 bg-black/75 backdrop-blur-md text-amber-400 font-extrabold text-[9px] px-1.5 py-0.5 rounded border border-white/20">🎥 VIDEO</span>
                ` : `
                  <img src="${escapeHtml(ad.mediaUrl)}" alt="${escapeHtml(ad.headline)}" class="w-full h-full object-cover" onerror="this.onerror=null;this.src='${BANNER_PLACEHOLDER_SVG}'" />
                  <span class="absolute top-1.5 left-1.5 bg-black/75 backdrop-blur-md text-sky-400 font-extrabold text-[9px] px-1.5 py-0.5 rounded border border-white/20">🖼️ IMAGE</span>
                `}
                <span class="absolute bottom-1.5 right-1.5 ${ad.showPromoBanner ? 'bg-amber-400 text-gray-950' : 'bg-black/75 text-gray-300'} font-black text-[8px] px-1.5 py-0.5 rounded border border-white/20 backdrop-blur-md">
                  ${ad.showPromoBanner ? 'PROMO BANNER' : 'CLEAN'}
                </span>
              </div>

              <div class="flex-1 min-w-0 flex flex-col justify-between gap-2">
                <div>
                  <div class="flex items-center justify-between gap-2 flex-wrap">
                    <div class="flex items-center gap-1.5 min-w-0">
                      <p class="text-white text-xs sm:text-sm font-extrabold truncate">${escapeHtml(ad.headline || (ad.type === 'video' ? 'Video Ad' : 'Image Ad'))}</p>
                      ${ad.showPromoBanner ? `
                        <span class="bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[9px] font-black px-1.5 py-0.5 rounded shrink-0">🎨 PROMO</span>
                      ` : `
                        <span class="bg-blue-400/20 text-blue-300 border border-blue-400/30 text-[9px] font-black px-1.5 py-0.5 rounded shrink-0">✨ CLEAN</span>
                      `}
                    </div>
                    ${ad.active ? `
                      <span class="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[10px] font-black px-2 py-0.5 rounded-full flex-shrink-0">🟢 LIVE</span>
                    ` : `
                      <span class="bg-gray-500/20 text-gray-400 border border-gray-500/30 text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0">⚪ OFF</span>
                    `}
                  </div>
                  ${ad.tagline ? `
                    <p class="text-[10px] text-amber-300/80 italic mt-0.5 truncate">"${escapeHtml(ad.tagline)}"</p>
                  ` : ''}
                  <p class="text-[11px] text-gray-400 mt-0.5 flex items-center gap-1">
                    <span class="text-amber-400">🔗</span>
                    <span class="truncate">${escapeHtml(linkedLabel)}</span>
                  </p>
                </div>

                <div class="flex items-center justify-between gap-2 pt-1 border-t border-white/5 flex-wrap">
                  <div class="flex items-center gap-1">
                    <button type="button" onclick="moveAd('${ad.id}', -1)" title="Move Up" class="w-6 h-6 rounded bg-white/5 hover:bg-white/10 active:scale-95 text-white text-[10px] font-bold border border-white/10 flex items-center justify-center cursor-pointer">▲</button>
                    <button type="button" onclick="moveAd('${ad.id}', 1)" title="Move Down" class="w-6 h-6 rounded bg-white/5 hover:bg-white/10 active:scale-95 text-white text-[10px] font-bold border border-white/10 flex items-center justify-center cursor-pointer">▼</button>
                    <span class="text-[10px] text-gray-400 ml-1">#${idx + 1}</span>
                  </div>

                  <div class="flex items-center gap-1.5 flex-wrap">
                    <button type="button" onclick="startEditingAd('${ad.id}')" class="bg-blue-600 hover:bg-blue-500 text-white text-xs px-3 py-1.5 rounded-lg shadow-sm font-bold flex items-center gap-1 cursor-pointer">
                      ✏️ Edit
                    </button>
                    <button type="button" onclick="toggleAdPromoBannerStyle('${ad.id}')" title="Toggle Promo Banner Style" class="text-[10px] font-bold px-2 py-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-gray-300 cursor-pointer">
                      ${ad.showPromoBanner ? "Switch to Clean ✨" : "Make Promo 🎨"}
                    </button>
                    <button type="button" onclick="toggleAdStatus('${ad.id}')" class="text-[11px] font-bold px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer ${ad.active ? 'bg-white/5 text-gray-300 border-white/15 hover:bg-white/10' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/30'}">
                      ${ad.active ? "Pause" : "Make LIVE"}
                    </button>
                    ${isPendingDelete ? `
                      <button type="button" onclick="deleteAd('${ad.id}', true)" title="Confirm Delete" class="bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs px-2.5 py-1.5 rounded-lg flex items-center gap-1 shadow-md cursor-pointer animate-pulse">
                        ⚠️ Confirm Delete?
                      </button>
                      <button type="button" onclick="cancelDeleteAd()" title="Cancel" class="bg-white/10 hover:bg-white/20 text-gray-300 text-xs px-2 py-1.5 rounded-lg font-bold cursor-pointer">
                        ✕
                      </button>
                    ` : `
                      <button type="button" onclick="deleteAd('${ad.id}')" title="Delete Ad" class="bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 text-xs px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1 cursor-pointer">
                        🗑️ Delete
                      </button>
                    `}
                  </div>
                </div>
              </div>
            </div>
          `;
        }).join("");
      }

      container.innerHTML = `
        <div class="space-y-3">
          <!-- Top Manager Header -->
          <div class="bg-[#17181c] border border-white/10 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-md">
            <div>
              <div class="flex items-center gap-2">
                <h2 class="text-sm font-extrabold text-white">📢 16:9 Ads &amp; Offers Manager</h2>
                <span class="bg-amber-400/20 text-amber-400 border border-amber-400/30 text-[10px] font-black px-2 py-0.5 rounded-full">
                  ${activeCount} LIVE / ${storeAds.length} Total
                </span>
              </div>
              <p class="text-[11px] text-gray-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                <span class="text-emerald-400 font-bold">☁️ Supabase Cloud Synced</span>
                <span>• Table: <code class="text-amber-400 text-[10px] font-mono">ad_banners</code></span>
                <span>• Storage: <code class="text-sky-400 text-[10px] font-mono">${PHOTO_BUCKET}/banners/</code></span>
              </p>
              ${bannerSupabaseStatus ? `
                <p class="text-[10px] text-amber-400 mt-1">⚠️ Note: ${escapeHtml(bannerSupabaseStatus)}</p>
              ` : ''}
            </div>

            <div class="flex items-center gap-2">
              <button type="button" onclick="fetchStoreAdsFromSupabase(true)" class="bg-white/10 hover:bg-white/15 text-white font-bold text-xs px-3 py-2 rounded-lg border border-white/15 flex items-center gap-1 cursor-pointer">
                <span>↻</span>
                <span>Refresh Cloud</span>
              </button>
              ${!isAdAddFormOpen ? `
                <button type="button" onclick="toggleAddAdForm(true)" class="bg-amber-400 hover:bg-amber-300 active:scale-95 text-gray-950 font-black text-xs px-3.5 py-2 rounded-lg shadow-md flex items-center justify-center gap-1.5 cursor-pointer">
                  <span>+ Add New 16:9 Ad</span>
                </button>
              ` : ''}
            </div>
          </div>

          ${formHtml}

          <!-- Existing Ads List -->
          <div class="space-y-2">
            <h3 class="text-xs font-bold text-gray-300 px-1">Configured Ads &amp; Banners</h3>
            ${adsListHtml}
          </div>
        </div>
      `;
    }

    function preserveAdFormState() {
      const headlineInput = document.getElementById("adHeadlineInput");
      const taglineInput = document.getElementById("adTaglineInput");
      const prodSelect = document.getElementById("adLinkedProductSelect");
      const activeCheck = document.getElementById("adActiveCheck");
      if (headlineInput) adFormHeadline = headlineInput.value;
      if (taglineInput) adFormTagline = taglineInput.value;
      if (prodSelect) {
        const val = prodSelect.value;
        adFormLinkedProductId = val ? parseInt(val, 10) : null;
      }
      if (activeCheck) adFormActive = activeCheck.checked;
    }

    function toggleAddAdForm(open) {
      isAdAddFormOpen = (open !== undefined) ? open : !isAdAddFormOpen;
      if (!isAdAddFormOpen) {
        editingAdId = null;
      }
      if (isAdAddFormOpen && !editingAdId) {
        adFormMediaType = "image";
        adFormMediaUrl = "";
        adFormMediaDuration = 0;
        adFormShowPromoBanner = false;
        adFormHeadline = "";
        adFormTagline = "";
        adFormLinkedProductId = null;
        adFormActive = true;
      }
      bannerUploadError = null;
      bannerSaveError = null;
      bannerUploadStatusText = "";
      renderAdminAdsManager();
    }

    function startEditingAd(adId) {
      const ad = storeAds.find(a => a.id === adId);
      if (!ad) {
        showToast("Ad not found", 1800, true);
        return;
      }
      editingAdId = ad.id;
      isAdAddFormOpen = true;
      adFormMediaType = ad.type || "image";
      adFormMediaUrl = ad.mediaUrl || "";
      adFormMediaDuration = 0;
      adFormShowPromoBanner = Boolean(ad.showPromoBanner);
      adFormHeadline = ad.headline || "";
      adFormTagline = ad.tagline || "";
      adFormLinkedProductId = ad.productId || null;
      adFormActive = ad.active !== false;
      bannerUploadError = null;
      bannerSaveError = null;
      bannerUploadStatusText = "";

      renderAdminAdsManager();

      setTimeout(() => {
        const form = document.getElementById("adminAdEditorCard");
        if (form) {
          form.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 50);
    }

    function toggleAdFormPromoBanner() {
      preserveAdFormState();
      adFormShowPromoBanner = !adFormShowPromoBanner;
      renderAdminAdsManager();
    }

    function setAdFormMediaType(type) {
      preserveAdFormState();
      adFormMediaType = type;
      renderAdminAdsManager();
    }

    function applyAdFormUrl() {
      const input = document.getElementById("adMediaUrlInput");
      if (!input || !input.value.trim()) {
        showToast("Please enter an image or video URL", 2000, true);
        return;
      }
      preserveAdFormState();
      adFormMediaUrl = input.value.trim();
      renderAdminAdsManager();
      showToast("Media URL applied ✅", 1600);
    }

    async function handleAdMediaFilePicked(event, type) {
      const file = event?.target?.files?.[0];
      if (!file) return;

      preserveAdFormState();
      try {
        await uploadBannerMediaFileToSupabase(file);
      } catch (e) {
        console.error("Banner media upload error:", e);
      } finally {
        if (event.target) event.target.value = "";
      }
    }

    async function handleAdReplaceMediaPicked(event) {
      const file = event?.target?.files?.[0];
      if (!file) return;

      preserveAdFormState();
      try {
        await uploadBannerMediaFileToSupabase(file);
      } catch (e) {
        console.error("Banner media replace upload error:", e);
      } finally {
        if (event.target) event.target.value = "";
      }
    }

    async function submitNewAd(event) {
      if (event) event.preventDefault();
      const headlineInput = document.getElementById("adHeadlineInput");
      const taglineInput = document.getElementById("adTaglineInput");
      const headline = headlineInput ? headlineInput.value.trim() : adFormHeadline.trim();
      const tagline = taglineInput ? taglineInput.value.trim() : adFormTagline.trim();

      if (adFormShowPromoBanner && !headline) {
        showToast("Please enter an Offer Headline for Promo Banner", 2200, true);
        return;
      }
      if (!adFormMediaUrl) {
        showToast("Please choose or upload an Image or Video for the ad", 2200, true);
        return;
      }
      if (isUploadingBannerMedia) {
        showToast("Please wait for media upload to finish before saving", 2200, true);
        return;
      }

      const prodSelect = document.getElementById("adLinkedProductSelect");
      const prodIdVal = prodSelect ? prodSelect.value : "";
      const productId = prodIdVal ? parseInt(prodIdVal, 10) : null;

      const activeCheck = document.getElementById("adActiveCheck");
      const active = activeCheck ? activeCheck.checked : true;

      isSavingBanner = true;
      bannerSaveError = null;
      renderAdminAdsManager();

      const adTitle = headline || (adFormMediaType === 'video' ? 'Store Video Offer' : 'Store Banner Offer');
      const sortOrder = editingAdId 
        ? ((storeAds.find(a => a.id === editingAdId) || {}).order ?? 0)
        : storeAds.length;

      const payload = {
        title: adTitle,
        media_url: adFormMediaUrl,
        media_type: adFormMediaType,
        sort_order: sortOrder,
        is_active: active,
        headline: headline || adTitle,
        tagline: tagline || "",
        show_promo_banner: Boolean(adFormShowPromoBanner),
        linked_product_id: isNaN(productId) ? null : productId,
        updated_at: new Date().toISOString()
      };

      const isNumericEditing = isNumericId(editingAdId);
      const numEditingId = isNumericEditing ? Number(editingAdId) : null;
      let cloudSuccess = false;
      let cloudId = numEditingId;

      if (sb) {
        try {
          if (isNumericEditing && numEditingId !== null) {
            const { data, error } = await sb.from("ad_banners").update(payload).eq("id", numEditingId).select();
            if (error) {
              bannerSaveError = error.message || String(error);
              console.warn("Supabase ad_banners update error:", error);
              showToast(`Supabase: ${bannerSaveError}`, 4000, true);
            } else {
              cloudSuccess = true;
              if (data && data[0] && isNumericId(data[0].id)) cloudId = Number(data[0].id);
            }
          } else {
            const insertPayload = {
              ...payload,
              created_at: new Date().toISOString()
            };
            const { data, error } = await sb.from("ad_banners").insert([insertPayload]).select();
            if (error) {
              bannerSaveError = error.message || String(error);
              console.warn("Supabase ad_banners insert error:", error);
              showToast(`Supabase: ${bannerSaveError}`, 4000, true);
            } else {
              cloudSuccess = true;
              if (data && data[0] && isNumericId(data[0].id)) cloudId = Number(data[0].id);
            }
          }
        } catch (err) {
          bannerSaveError = err.message || String(err);
          console.warn("Supabase ad_banners exception:", err);
          showToast(`Supabase Error: ${bannerSaveError}`, 4000, true);
        }
      }

      const assignedId = cloudId !== null && cloudId !== undefined
        ? cloudId
        : (isNumericEditing ? numEditingId : Date.now());

      const finalAdObj = {
        id: assignedId,
        type: adFormMediaType,
        mediaUrl: adFormMediaUrl,
        headline: headline || adTitle,
        tagline: tagline || "",
        showPromoBanner: Boolean(adFormShowPromoBanner),
        productId: isNaN(productId) ? null : productId,
        active: active,
        order: sortOrder,
        updatedAt: new Date().toISOString(),
        createdAt: new Date().toISOString()
      };

      if (editingAdId) {
        const adIndex = storeAds.findIndex(a => a.id === editingAdId || (isNumericEditing && Number(a.id) === numEditingId));
        if (adIndex !== -1) {
          storeAds[adIndex] = { ...storeAds[adIndex], ...finalAdObj };
        } else {
          storeAds.unshift(finalAdObj);
        }
      } else {
        storeAds.unshift(finalAdObj);
      }

      await saveStoreAds(storeAds);
      isSavingBanner = false;

      if (cloudSuccess) {
        showToast("Ad saved & synced with Supabase! ⚡", 2000);
      } else if (!bannerSaveError) {
        showToast("Ad saved successfully! ⚡", 2000);
      }

      editingAdId = null;
      isAdAddFormOpen = false;
      adFormMediaUrl = "";
      adFormMediaDuration = 0;
      adFormShowPromoBanner = false;
      adFormHeadline = "";
      adFormTagline = "";
      adFormLinkedProductId = null;
      adFormActive = true;

      renderAdminAdsManager();
      renderHomeAdCarousel();
    }

    async function toggleAdStatus(adId) {
      const ad = storeAds.find(a => a.id === adId);
      if (!ad) return;
      ad.active = !ad.active;
      await saveStoreAds(storeAds);
      showToast(ad.active ? "Ad is now LIVE on homepage 🟢" : "Ad paused (OFF) ⚪", 1800);
      renderAdminAdsManager();
      renderHomeAdCarousel();

      if (sb && isNumericId(adId)) {
        try {
          const numId = Number(adId);
          const { error } = await sb.from("ad_banners").update({
            is_active: ad.active,
            updated_at: new Date().toISOString()
          }).eq("id", numId);
          if (error) console.warn("Supabase toggleAdStatus error:", error);
        } catch (e) {
          console.warn("Supabase toggleAdStatus err:", e);
        }
      }
    }

    async function toggleAdPromoBannerStyle(adId) {
      const ad = storeAds.find(a => a.id === adId);
      if (!ad) return;
      ad.showPromoBanner = !ad.showPromoBanner;
      if (ad.showPromoBanner) {
        if (!ad.headline) ad.headline = "PREMIUM SPARES // BEST WHOLESALE PRICE";
        if (!ad.tagline) ad.tagline = "Bike parts ke liye kahi mat jao, Ghumo par aao";
      }
      await saveStoreAds(storeAds);
      showToast(ad.showPromoBanner ? "Promo banner overlay ENABLED ✨" : "Clean ad mode (no text) 🧼", 1800);
      renderAdminAdsManager();
      renderHomeAdCarousel();

      if (sb && isNumericId(adId)) {
        try {
          const numId = Number(adId);
          await sb.from("ad_banners").update({
            show_promo_banner: ad.showPromoBanner,
            headline: ad.headline,
            tagline: ad.tagline,
            updated_at: new Date().toISOString()
          }).eq("id", numId);
        } catch (e) {}
      }
    }

    async function deleteAd(adId, force = false) {
      if (!adId) return;
      if (!force && pendingDeleteAdId !== adId) {
        pendingDeleteAdId = adId;
        renderAdminAdsManager();
        return;
      }

      pendingDeleteAdId = null;
      if (editingAdId === adId) {
        editingAdId = null;
        isAdAddFormOpen = false;
      }
      const targetAd = storeAds.find(a => a.id === adId);
      storeAds = (storeAds || []).filter(a => a.id !== adId);
      await saveStoreAds(storeAds);
      showToast("Ad permanently deleted 🗑️", 1800);
      renderAdminAdsManager();
      renderHomeAdCarousel();

      if (sb && isNumericId(adId)) {
        try {
          const numId = Number(adId);
          await sb.from("ad_banners").delete().eq("id", numId);
          if (targetAd && targetAd.mediaUrl && targetAd.mediaUrl.includes("/banners/")) {
            try {
              const urlParts = targetAd.mediaUrl.split("/banners/");
              if (urlParts[1]) {
                const storagePath = `banners/${urlParts[1].split("?")[0]}`;
                await sb.storage.from(PHOTO_BUCKET).remove([storagePath]);
              }
            } catch (err) {}
          }
        } catch (e) {
          console.warn("Supabase deleteAd err:", e);
        }
      }
    }

    function cancelDeleteAd() {
      pendingDeleteAdId = null;
      renderAdminAdsManager();
    }

    async function moveAd(adId, direction) {
      const idx = storeAds.findIndex(a => a.id === adId);
      if (idx === -1) return;
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= storeAds.length) return;
      const temp = storeAds[idx];
      storeAds[idx] = storeAds[targetIdx];
      storeAds[targetIdx] = temp;

      storeAds.forEach((ad, i) => { ad.order = i; });
      await saveStoreAds(storeAds);
      renderAdminAdsManager();
      renderHomeAdCarousel();

      if (sb) {
        try {
          const updates = [];
          if (isNumericId(storeAds[idx].id)) {
            updates.push(sb.from("ad_banners").update({ sort_order: storeAds[idx].order }).eq("id", Number(storeAds[idx].id)));
          }
          if (isNumericId(storeAds[targetIdx].id)) {
            updates.push(sb.from("ad_banners").update({ sort_order: storeAds[targetIdx].order }).eq("id", Number(storeAds[targetIdx].id)));
          }
          if (updates.length > 0) {
            await Promise.all(updates);
          }
        } catch (e) {}
      }
    }

    // Initialize ads & fetch from Supabase
    loadStoreAds();
    if (typeof isAdmin === "undefined" || !isAdmin) {
      renderHomeAdCarousel();
    }
    fetchStoreAdsFromSupabase();

    // Global window exports
    window.renderHomeAdCarousel = renderHomeAdCarousel;
    window.renderAdminAdsManager = renderAdminAdsManager;
    window.toggleAddAdForm = toggleAddAdForm;
    window.startEditingAd = startEditingAd;
    window.toggleAdFormPromoBanner = toggleAdFormPromoBanner;
    window.toggleAdPromoBannerStyle = toggleAdPromoBannerStyle;
    window.goToAdSlide = goToAdSlide;
    window.setAdFormMediaType = setAdFormMediaType;
    window.applyAdFormUrl = applyAdFormUrl;
    window.handleAdMediaFilePicked = handleAdMediaFilePicked;
    window.handleAdReplaceMediaPicked = handleAdReplaceMediaPicked;
    window.submitNewAd = submitNewAd;
    window.toggleAdStatus = toggleAdStatus;
    window.deleteAd = deleteAd;
    window.cancelDeleteAd = cancelDeleteAd;
    window.moveAd = moveAd;
    window.nextAdSlide = nextAdSlide;
    window.prevAdSlide = prevAdSlide;
    window.handleAdTouchStart = handleAdTouchStart;
    window.handleAdTouchEnd = handleAdTouchEnd;
    window.toggleAdSound = toggleAdSound;
    window.handleAdVideoEnded = handleAdVideoEnded;
    window.handleAdDealClick = handleAdDealClick;
    window.renderBrandStrip = renderBrandStrip;
    window.selectBrand = selectBrand;
    window.viewAllProducts = viewAllProducts;
    window.handleCustomerNav = handleCustomerNav;
    window.updateCustomerBottomNav = updateCustomerBottomNav;
    window.handleCardQtyChange = handleCardQtyChange;
    window.handleCardAddToCart = handleCardAddToCart;
    window.toggleWishlist = toggleWishlist;
    window.handleLightboxSliderInput = handleLightboxSliderInput;
    window.brandCategories = brandCategories;
    window.DEFAULT_BRAND_CATEGORIES = DEFAULT_BRAND_CATEGORIES;
    window.loadBrandCategoriesFromSupabase = loadBrandCategoriesFromSupabase;
    window.saveBrandCategoriesCache = saveBrandCategoriesCache;
    window.getBrandCardSvg = getBrandCardSvg;

    window.openMyOrdersModal = openMyOrdersModal;
    window.closeMyOrdersModal = closeMyOrdersModal;
    window.renderMyOrdersList = renderMyOrdersList;
    window.clearMyOrderHistory = clearMyOrderHistory;
    window.clearOffersFilter = clearOffersFilter;
    window.renderOffersBanner = renderOffersBanner;
    window.hideOffersBanner = hideOffersBanner;

    window.getCustomerProfile = getCustomerProfile;
    window.saveCustomerProfile = saveCustomerProfile;
    window.copyCustomerId = copyCustomerId;
    window.openCustomerProfileModal = openCustomerProfileModal;
    window.closeCustomerProfileModal = closeCustomerProfileModal;
    window.handleSaveCustomerProfile = handleSaveCustomerProfile;
    window.handleSaveCustomerProfileDirect = handleSaveCustomerProfileDirect;
    window.openProfileSubView = openProfileSubView;
    window.openProfileAddressEdit = openProfileAddressEdit;
    window.backToProfileMain = backToProfileMain;
    window.toggleEditProfileName = toggleEditProfileName;
    window.saveProfileNameInline = saveProfileNameInline;
    window.handleProfileAvatarUpload = handleProfileAvatarUpload;
    window.renderProfileOrders = renderProfileOrders;
    window.sendProfileChatInquiry = sendProfileChatInquiry;
    window.toggleEditProfileAddress = toggleEditProfileAddress;
    window.saveProfileAddressFromSubPanel = saveProfileAddressFromSubPanel;
    window.toggleProfilePolicyBox = toggleProfilePolicyBox;
    window.handleProfileResetCache = handleProfileResetCache;
    window.handleProfileWishlistClick = handleProfileWishlistClick;
    window.setView = setView;
    window.downloadRateListPdf = downloadRateListPdf;

    // Initialize Unique Customer ID on boot
    getCustomerProfile();

    // Instant render cached Brand Categories on boot before background Supabase sync
    if (typeof isAdmin === "undefined" || !isAdmin) {
      renderBrandStrip();
    }
    loadBrandCategoriesFromSupabase();
