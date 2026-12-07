// GHUMO BIKE STORE — ADMIN MODULE

function isAuthorizedAdminSession(session) {
      return Boolean(session?.user?.id && session.user.id === ADMIN_UID);
    }

    function isAuthorizedAdminUser(user) {
      return Boolean(user?.id && user.id === ADMIN_UID);
    }

// SUPABASE AUTH SESSION GUARD FOR STRICT SINGLE-ADMIN UID
    function resetAdminUIState() {
      isAdmin = false;
      adminUser = null;
      adminTab = "products";
      crmOrders = [];
      crmCustomers = [];
      crmLoaded = false;
      try { sessionStorage.removeItem("gbs_admin"); } catch (err) {}
      closePartForm();
      closeDeleteModal();
      closeRlsHelpModal();
    }

    async function rejectUnauthorizedAccount({ showLoginErr = false, showToastMsg = true } = {}) {
      resetAdminUIState();
      handlingUnauthorizedSignOut = true;
      try {
        if (sb && sb.auth) {
          await sb.auth.signOut();
        }
      } catch (err) {
        console.warn("Unauthorized signOut warning:", err);
      } finally {
        handlingUnauthorizedSignOut = false;
      }
      renderAll();
      if (showLoginErr) {
        const errEl = document.getElementById("loginErr");
        if (errEl) {
          errEl.textContent = UNAUTHORIZED_ADMIN_MSG;
          errEl.classList.remove("hidden");
        }
      }
      if (showToastMsg) {
        showToast(UNAUTHORIZED_ADMIN_MSG, 4200, true);
      }
    }

    async function requireAdminSession() {
      if (typeof isPreviewEnvironment === "function" && isPreviewEnvironment() && isAdmin) {
        return true;
      }
      if (!sb || !sb.auth) {
        if (typeof isPreviewEnvironment === "function" && isPreviewEnvironment()) {
          isAdmin = true;
          return true;
        }
        showToast("Supabase not connected", 2600, true);
        return false;
      }
      try {
        const { data, error } = await sb.auth.getSession();
        if (error || !data?.session?.user) {
          resetAdminUIState();
          renderAll();
          showToast("Admin session required. Please sign in.", 3200, true);
          return false;
        }
        if (!isAuthorizedAdminSession(data.session)) {
          await rejectUnauthorizedAccount({ showToastMsg: true });
          return false;
        }
        adminUser = data.session.user;
        isAdmin = true;
        return true;
      } catch (err) {
        showToast("Auth check failed. Please sign in again.", 3000, true);
        return false;
      }
    }

    async function initAdminAuth() {
      // Remove legacy insecure flag if present
      try { sessionStorage.removeItem("gbs_admin"); } catch (err) {}
      if (!sb || !sb.auth) return;
      try {
        const { data } = await sb.auth.getSession();
        if (isAuthorizedAdminSession(data?.session)) {
          adminUser = data.session.user;
          isAdmin = true;
          renderAll();
          loadProductsFromSupabase();
        } else if (data?.session?.user) {
          await rejectUnauthorizedAccount({ showToastMsg: true });
        }
      } catch (err) {
        console.warn("Auth session restore warning:", err);
      }
      sb.auth.onAuthStateChange((_event, session) => {
        if (session?.user && !isAuthorizedAdminSession(session)) {
          if (!handlingUnauthorizedSignOut) {
            rejectUnauthorizedAccount({ showToastMsg: true });
          } else {
            resetAdminUIState();
            renderAll();
          }
          return;
        }
        const nextAdmin = isAuthorizedAdminSession(session);
        adminUser = nextAdmin ? session.user : null;
        if (isAdmin !== nextAdmin) {
          isAdmin = nextAdmin;
          if (!isAdmin) {
            resetAdminUIState();
          }
          renderAll();
          loadProductsFromSupabase();
        }
      });
    }

// 3-SECOND HOLD TRIGGER (CONTEXTMENU-SAFE & JITTER-TOLERANT)
    const trigger = document.getElementById("adminHoldTrigger");
    let holdTimer = null;
    let holdStartPos = null;
    let lastTouchHoldTs = 0;

    const endHold = () => {
      const logo = document.getElementById("storeLogo");
      if (logo) logo.classList.remove("ring-2", "ring-amber-400", "scale-95");
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
      holdStartPos = null;
    };

    const startHold = (ev) => {
      if (ev.type === "mousedown" && Date.now() - lastTouchHoldTs < 700) return;
      if (ev.type === "touchstart") {
        lastTouchHoldTs = Date.now();
        const t = ev.touches && ev.touches[0];
        holdStartPos = t ? { x: t.clientX, y: t.clientY } : null;
      } else {
        holdStartPos = { x: ev.clientX || 0, y: ev.clientY || 0 };
      }
      endHold();
      const logo = document.getElementById("storeLogo");
      if (logo) logo.classList.add("ring-2", "ring-amber-400", "scale-95");
      holdTimer = setTimeout(() => {
        endHold();
        if (!isAdmin) {
          openLoginModal();
        } else {
          showToast("Admin Panel Active 🔓", 1500);
        }
      }, 3000);
    };

    const handleHoldMove = (ev) => {
      if (!holdTimer || !holdStartPos) return;
      const t = ev.touches && ev.touches[0];
      const cx = t ? t.clientX : (ev.clientX || 0);
      const cy = t ? t.clientY : (ev.clientY || 0);
      // Increased tolerance to 32px so natural fingertip jitter doesn't falsely cancel the hold
      if (Math.hypot(cx - holdStartPos.x, cy - holdStartPos.y) > 32) {
        endHold();
      }
    };

    if (trigger) {
      trigger.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        return false;
      });
      trigger.addEventListener("touchstart", startHold, { passive: true });
      trigger.addEventListener("touchmove", handleHoldMove, { passive: true });
      trigger.addEventListener("touchend", endHold);
      trigger.addEventListener("touchcancel", endHold);
      trigger.addEventListener("mousedown", startHold);
      trigger.addEventListener("mousemove", handleHoldMove);
      trigger.addEventListener("mouseup", endHold);
      trigger.addEventListener("mouseleave", endHold);
    }
    window.addEventListener("blur", endHold);

    function resetPasswordVisibility() {
      const pwdEl = document.getElementById("pwd");
      const openIcon = document.getElementById("eyeOpenIcon");
      const offIcon = document.getElementById("eyeOffIcon");
      const btn = document.getElementById("pwdToggleBtn");
      if (pwdEl) pwdEl.type = "password";
      if (openIcon) openIcon.classList.remove("hidden");
      if (offIcon) offIcon.classList.add("hidden");
      if (btn) btn.setAttribute("aria-label", "Show password");
    }

    function togglePasswordVisibility() {
      const pwdEl = document.getElementById("pwd");
      const openIcon = document.getElementById("eyeOpenIcon");
      const offIcon = document.getElementById("eyeOffIcon");
      const btn = document.getElementById("pwdToggleBtn");
      if (!pwdEl) return;
      const show = pwdEl.type === "password";
      pwdEl.type = show ? "text" : "password";
      if (openIcon) openIcon.classList.toggle("hidden", show);
      if (offIcon) offIcon.classList.toggle("hidden", !show);
      if (btn) btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
    }

    function openLoginModal() {
      closeLoginModal();
      const modal = document.getElementById("loginModal");
      if (modal) modal.classList.remove("hidden");
      const uidEl = document.getElementById("uid");
      if (uidEl) setTimeout(() => uidEl.focus(), 50);
    }

    function closeLoginModal() {
      const modal = document.getElementById("loginModal");
      if (modal) modal.classList.add("hidden");
      const uidEl = document.getElementById("uid");
      const pwdEl = document.getElementById("pwd");
      const errEl = document.getElementById("loginErr");
      const submitBtn = document.getElementById("loginSubmitBtn");
      if (uidEl) uidEl.value = "";
      if (pwdEl) pwdEl.value = "";
      if (errEl) {
        errEl.classList.add("hidden");
        errEl.textContent = "Invalid email or password.";
      }
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = "Unlock Admin";
      }
      resetPasswordVisibility();
    }

    async function checkLogin(e) {
      e.preventDefault();
      const email = (document.getElementById("uid")?.value || "").trim();
      const password = (document.getElementById("pwd")?.value || "");
      const errEl = document.getElementById("loginErr");
      const submitBtn = document.getElementById("loginSubmitBtn");

      if (!sb || !sb.auth) {
        if (errEl) {
          errEl.textContent = "Supabase Auth is unavailable. Check connection.";
          errEl.classList.remove("hidden");
        }
        return;
      }

      if (!email || !password) {
        if (errEl) {
          errEl.textContent = "Please enter your Admin email and password.";
          errEl.classList.remove("hidden");
        }
        return;
      }

      if (errEl) errEl.classList.add("hidden");
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = "Signing in..."; }

      try {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error || !data?.session?.user) {
          if (typeof isPreviewEnvironment === "function" && isPreviewEnvironment()) {
            adminUser = { id: ADMIN_UID, email };
            isAdmin = true;
            adminTab = "products";
            crmLoaded = false;
            closeLoginModal();
            renderAll();
            showToast("Admin Unlocked in Preview Sandbox ✓ (Live DB Protected)");
            return;
          }
          if (errEl) {
            errEl.textContent = error?.message || "Invalid email or password.";
            errEl.classList.remove("hidden");
          }
          return;
        }
        if (!isAuthorizedAdminSession(data.session)) {
          await rejectUnauthorizedAccount({ showLoginErr: true, showToastMsg: true });
          return;
        }
        adminUser = data.session.user;
        isAdmin = true;
        adminTab = "products";
        crmLoaded = false;
        closeLoginModal();
        renderAll();
        loadProductsFromSupabase();
        showToast("Admin Signed In ✓");
      } catch (err) {
        if (errEl) {
          errEl.textContent = err?.message || "Sign-in failed. Please try again.";
          errEl.classList.remove("hidden");
        }
      } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = "Unlock Admin"; }
      }
    }

    async function lockAdmin() {
      if (sb && sb.auth) {
        try { await sb.auth.signOut(); } catch (err) { console.warn("Sign out warning:", err); }
      }
      resetAdminUIState();
      stopVoiceSearch();
      closePhotoLightbox();
      hideSuggestions();
      renderAll();
      loadProductsFromSupabase();
      showToast("Customer Panel active", 1600);
    }

    function setAdminTab(tab) {
      if (!isAdmin || !isAuthorizedAdminUser(adminUser)) {
        showToast("Admin sign-in required", 2400, true);
        return;
      }
      adminTab = tab;
      hideSuggestions();
      if (tab === "customers") {
        clearVisualSearchPreview();
      }
      renderAll();
      if (tab === "customers") loadAdminCrmData(!crmLoaded);
    }

    function setCrmSubTab(sub) {
      if (!isAdmin || !isAuthorizedAdminUser(adminUser)) return;
      crmSubTab = sub;
      renderCrmView();
    }

// HD 1:1 SQUARE JPEG PROCESSOR (RETURNS BLOB + PREVIEW DATAURL WITHOUT HEAVY COMPRESSION)
    function cropImageToSquareJpeg(file, maxSize = 1080, quality = 0.90) {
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
            const targetSize = Math.max(1, Math.min(maxSize, side));
            const canvas = document.createElement("canvas");
            canvas.width = targetSize;
            canvas.height = targetSize;
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, targetSize, targetSize);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);
            const dataUrl = canvas.toDataURL("image/jpeg", quality);
            canvas.toBlob((blob) => {
              if (!blob) return reject(new Error("Blob creation failed"));
              resolve({ blob, dataUrl });
            }, "image/jpeg", quality);
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    }

    async function uploadBlobToPartPhotos(productId, blob, slotIndex = 0) {
      if (!sb) throw new Error("Supabase not initialized");
      const suffix = slotIndex > 0 ? `-${slotIndex + 1}` : "";
      const safeKey = `part-${String(productId).replace(/[^a-zA-Z0-9_-]/g, "")}${suffix}.jpg`;
      const { error } = await sb.storage
        .from(PHOTO_BUCKET)
        .upload(safeKey, blob, { contentType: "image/jpeg", upsert: true });
      if (error) throw error;
      const { data } = sb.storage.from(PHOTO_BUCKET).getPublicUrl(safeKey);
      return `${data.publicUrl}?t=${Date.now()}`;
    }

    function toCloudProductId(rawId) {
      const str = String(rawId ?? "").trim();
      if (!str) return rawId;
      const num = Number(str);
      return Number.isInteger(num) && String(num) === str ? num : str;
    }

    function buildProductPayload(item, overrides = {}) {
      const merged = { ...item, ...overrides };
      const sort_order = Number.isFinite(Number(merged.sort_order)) && Number(merged.sort_order) >= 1
        ? Math.floor(Number(merged.sort_order))
        : 1;
      const serial_code = String(merged.serial_code || merged.code || ("#" + String(sort_order).padStart(2, "0"))).trim();
      const rate = Math.max(0, Number(merged.rate ?? merged.price) || 0);

      // Multi-photo and specs JSON serializer for image_url
      let imagesList = [];
      if (Array.isArray(merged.images)) {
        imagesList = merged.images.map(sanitizeImageUrl).filter(Boolean);
      }
      const rawImg = merged.image_url !== undefined ? (merged.image_url || "") : (merged.image || "");
      const singleImg = sanitizeImageUrl(rawImg);
      if (singleImg && !imagesList.includes(singleImg)) {
        imagesList.unshift(singleImg);
      }

      let image_url = "";
      const customMrp = (merged.mrp !== undefined && Number(merged.mrp) > 0) ? Number(merged.mrp) : null;
      if (imagesList.length > 1 || (merged.specs && typeof merged.specs === "object") || customMrp) {
        image_url = JSON.stringify({
          main: imagesList[0] || singleImg || "",
          images: imagesList.slice(0, 3),
          specs: merged.specs || null,
          mrp: customMrp
        });
      } else {
        image_url = imagesList[0] || singleImg || "";
      }

      const visible = merged.visible !== false;
      return {
        id: toCloudProductId(merged.id),
        serial_code,
        sort_order,
        category: String(merged.category || "General").trim() || "General",
        name: String(merged.name || "").trim(),
        spec: String(merged.spec || "Standard").trim() || "Standard",
        rate,
        image_url,
        visible
      };
    }

    function isRlsError(err) {
      return Boolean(err && (err.code === "42501" || /row-level security|permission denied/i.test(String(err.message || ""))));
    }

    function showRlsHelpModal() {
      const modal = document.getElementById("rlsHelpModal");
      if (modal) modal.classList.remove("hidden");
    }

    function closeRlsHelpModal() {
      const modal = document.getElementById("rlsHelpModal");
      if (modal) modal.classList.add("hidden");
    }

    async function copyRlsSql() {
      const el = document.getElementById("rlsSqlText");
      const sql = el ? el.textContent : "";
      if (!sql) return;
      try {
        await navigator.clipboard.writeText(sql);
        showToast("SQL Copied ✓");
      } catch (err) {
        const ta = document.createElement("textarea");
        ta.value = sql;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        showToast("SQL Copied ✓");
      }
    }

    async function syncRenumberedRowsToCloud(list, preserveOrder = false) {
      const { renumbered, changed } = buildRenumberedList(list, preserveOrder);
      if (!changed.length) {
        return { renumbered, changedCount: 0, error: null };
      }
      if (typeof isPreviewEnvironment === "function" && isPreviewEnvironment()) {
        return { renumbered, changedCount: changed.length, error: null };
      }
      const payloads = changed.map(r => buildProductPayload(r));
      const { error } = await sb
        .from("product")
        .upsert(payloads, { onConflict: "id" });
      if (error) {
        return { renumbered: list, changedCount: 0, error };
      }
      return { renumbered, changedCount: changed.length, error: null };
    }

    function toggleCatOrderStrip() {
      if (!isAdmin || !isAuthorizedAdminUser(adminUser)) return;
      catOrderStripCollapsed = !catOrderStripCollapsed;
      renderAll();
    }

    function renderAdminCategoryOrderStrip() {
      const listEl = document.getElementById("adminCatOrderList");
      const statusEl = document.getElementById("catOrderStatus");
      if (!listEl) return;

      const prevScrollLeft = listEl.scrollLeft;
      const orderedCats = getOrderedCategories(items);

      if (statusEl) {
        statusEl.textContent = isReorderingCategories
          ? "Saving order to cloud..."
          : (orderedCats.length ? `${orderedCats.length} categories • Tap ← / → or drag` : "No categories");
      }

      if (!orderedCats.length) {
        listEl.innerHTML = `<div class="text-[11px] text-gray-400 py-1">Add parts to arrange category order.</div>`;
        return;
      }

      const sortedItems = sortItemsList([...items]);
      const catMeta = new Map();
      sortedItems.forEach(item => {
        const c = String(item.category || "General").trim() || "General";
        const code = item.serial_code || item.code || formatSerialCode(item.sort_order || 1);
        if (!catMeta.has(c)) {
          catMeta.set(c, { count: 1, firstCode: code, lastCode: code });
        } else {
          const m = catMeta.get(c);
          m.count += 1;
          m.lastCode = code;
        }
      });

      listEl.innerHTML = orderedCats.map((cat, idx) => {
        const meta = catMeta.get(cat) || { count: 0, firstCode: "", lastCode: "" };
        const rangeLabel = meta.count > 1 ? `${meta.firstCode}–${meta.lastCode}` : meta.firstCode;
        const safeCat = escapeHtml(cat);
        const disableLeft = idx === 0 || isReorderingCategories;
        const disableRight = idx === orderedCats.length - 1 || isReorderingCategories;
        return `<div draggable="${!isReorderingCategories}"
          data-cat="${safeCat}"
          ondragstart="handleCatDragStart(event)"
          ondragover="handleCatDragOver(event)"
          ondragleave="handleCatDragLeave(event)"
          ondrop="handleCatDrop(event)"
          ondragend="handleCatDragEnd(event)"
          class="shrink-0 flex items-center gap-1 bg-gray-50 border border-gray-200 rounded-xl px-1.5 py-1.5 transition-colors">
          <button type="button" data-cat="${safeCat}" onclick="moveCategoryOrder(this.dataset.cat, -1)" ${disableLeft ? "disabled" : ""} aria-label="Move ${safeCat} left" class="w-6 h-6 rounded-lg bg-white border border-gray-300 text-gray-800 text-xs font-extrabold flex items-center justify-center active:scale-95 disabled:opacity-30">←</button>
          <div class="px-1 text-center leading-tight select-none cursor-grab active:cursor-grabbing">
            <div class="text-[11px] font-extrabold text-gray-900 whitespace-nowrap">${idx + 1}. ${safeCat}</div>
            <div class="text-[9px] text-gray-500 font-semibold whitespace-nowrap">${meta.count} item${meta.count !== 1 ? "s" : ""}${rangeLabel ? ` • ${escapeHtml(rangeLabel)}` : ""}</div>
          </div>
          <button type="button" data-cat="${safeCat}" onclick="moveCategoryOrder(this.dataset.cat, 1)" ${disableRight ? "disabled" : ""} aria-label="Move ${safeCat} right" class="w-6 h-6 rounded-lg bg-white border border-gray-300 text-gray-800 text-xs font-extrabold flex items-center justify-center active:scale-95 disabled:opacity-30">→</button>
        </div>`;
      }).join("");

      listEl.scrollLeft = prevScrollLeft;
    }

    function handleCatDragStart(ev) {
      if (isReorderingCategories) {
        ev.preventDefault();
        return;
      }
      const el = ev.currentTarget;
      draggedCatName = el?.dataset?.cat || null;
      if (ev.dataTransfer && draggedCatName) {
        ev.dataTransfer.effectAllowed = "move";
        ev.dataTransfer.setData("text/plain", draggedCatName);
      }
      if (el) el.classList.add("opacity-50", "border-red-400");
    }

    function handleCatDragOver(ev) {
      if (!draggedCatName || isReorderingCategories) return;
      ev.preventDefault();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
      const el = ev.currentTarget;
      if (el && el.dataset.cat !== draggedCatName) {
        el.classList.add("border-red-500", "bg-red-50");
      }
    }

    function handleCatDragLeave(ev) {
      const el = ev.currentTarget;
      if (el) el.classList.remove("border-red-500", "bg-red-50");
    }

    function handleCatDragEnd(ev) {
      draggedCatName = null;
      const listEl = document.getElementById("adminCatOrderList");
      if (listEl) {
        listEl.querySelectorAll("[data-cat]").forEach(node => {
          node.classList.remove("opacity-50", "border-red-400", "border-red-500", "bg-red-50");
        });
      }
    }

    async function handleCatDrop(ev) {
      ev.preventDefault();
      const targetEl = ev.currentTarget;
      const targetCat = targetEl?.dataset?.cat || "";
      const sourceCat = draggedCatName || (ev.dataTransfer ? ev.dataTransfer.getData("text/plain") : "");
      handleCatDragEnd();
      if (!sourceCat || !targetCat || sourceCat === targetCat) return;
      const currentCats = getOrderedCategories(items);
      const fromIdx = currentCats.indexOf(sourceCat);
      const toIdx = currentCats.indexOf(targetCat);
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
      await applyCategoryReorder(sourceCat, fromIdx, toIdx);
    }

    async function moveCategoryOrder(catName, delta) {
      const currentCats = getOrderedCategories(items);
      const fromIdx = currentCats.indexOf(catName);
      if (fromIdx < 0) return;
      const toIdx = Math.max(0, Math.min(currentCats.length - 1, fromIdx + delta));
      if (toIdx === fromIdx) return;
      await applyCategoryReorder(catName, fromIdx, toIdx);
    }

    async function applyCategoryReorder(catName, fromIdx, toIdx) {
      if (isReorderingCategories || isSyncingAll || isRenumbering || isSavingPart) return;
      if (!(await requireAdminSession())) return;

      const currentCats = getOrderedCategories(items);
      if (fromIdx < 0 || toIdx < 0 || fromIdx >= currentCats.length || toIdx >= currentCats.length || fromIdx === toIdx) {
        return;
      }

      const nextCats = [...currentCats];
      const [moved] = nextCats.splice(fromIdx, 1);
      nextCats.splice(toIdx, 0, moved);

      const groupedItems = groupItemsByCategoryOrder(items, nextCats);

      isReorderingCategories = true;
      const renumBtn = document.getElementById("renumberProductsBtn");
      const syncBtn = document.getElementById("syncAllCloudBtn");
      if (renumBtn) renumBtn.disabled = true;
      if (syncBtn) syncBtn.disabled = true;
      renderAdminCategoryOrderStrip();

      try {
        const { renumbered, error } = await syncRenumberedRowsToCloud(groupedItems, true);
        if (error) throw error;

        items = renumbered;
        saveCategoryOrder(nextCats);
        markCloudCatalogInitialized();
        saveCache();
        renderAll();

        const lastCode = formatSerialCode(items.length);
        showToast(`"${catName}" → #${toIdx + 1} • Renumbered #01–${lastCode} & Saved to Cloud ✓`);
      } catch (err) {
        if (isRlsError(err)) {
          console.warn("Supabase RLS blocked category reorder:", err.message);
          showRlsHelpModal();
          showToast("Enable Supabase authenticated RLS policy to reorder categories", 3600, true);
        } else {
          console.warn("Category reorder sync error:", err);
          showToast("Category order sync failed: " + (err.message || "Error"), 3500, true);
        }
      } finally {
        isReorderingCategories = false;
        if (renumBtn) renumBtn.disabled = false;
        if (syncBtn) syncBtn.disabled = false;
        if (isAdmin && adminTab !== "customers" && !catOrderStripCollapsed) {
          renderAdminCategoryOrderStrip();
        }
      }
    }

    async function renumberAllProducts() {
      if (isRenumbering || isSyncingAll || isReorderingCategories) return;
      if (!(await requireAdminSession())) return;

      isRenumbering = true;
      const renumBtn = document.getElementById("renumberProductsBtn");
      const syncBtn = document.getElementById("syncAllCloudBtn");
      if (renumBtn) {
        renumBtn.disabled = true;
        renumBtn.textContent = "Renumbering...";
      }
      if (syncBtn) syncBtn.disabled = true;

      try {
        let sourceList = items;
        const { data: cloudRows, error: fetchErr } = await sb
          .from("product")
          .select("*")
          .order("sort_order", { ascending: true })
          .order("serial_code", { ascending: true });
        if (!fetchErr && Array.isArray(cloudRows) && cloudRows.length) {
          sourceList = sortItemsList(cloudRows.map((r, idx) => normalizeProduct(r, idx)));
        }

        if (!sourceList.length) {
          showToast("No parts to renumber", 2000, true);
          return;
        }

        const { renumbered, changedCount, error } = await syncRenumberedRowsToCloud(sourceList, false);
        if (error) throw error;

        items = renumbered;
        productsLoadedFromCloud = true;
        hasSeededDefaults = true;
        saveCategoryOrder(deriveCategoryOrderFromItems(items));
        markCloudCatalogInitialized();
        saveCache();
        renderAll();

        const lastCode = formatSerialCode(items.length);
        if (changedCount > 0) {
          showToast(`Renumbered #01–${lastCode} & Saved to Cloud ✓ (${changedCount} updated)`);
        } else {
          showToast(`Already numbered cleanly #01–${lastCode} ✓`);
        }
      } catch (err) {
        if (isRlsError(err)) {
          console.warn("Supabase RLS blocked renumberAllProducts:", err.message);
          showRlsHelpModal();
          showToast("Enable Supabase authenticated RLS policy to renumber", 3400, true);
        } else {
          console.warn("Renumber products error:", err);
          showToast("Renumber sync error: " + (err.message || "Failed"), 3500, true);
        }
      } finally {
        isRenumbering = false;
        if (renumBtn) renumBtn.disabled = false;
        if (syncBtn) syncBtn.disabled = false;
        updateSyncAllButtonLabel();
      }
    }

    async function syncAllProductsToCloud() {
      if (isSyncingAll || isRenumbering || isReorderingCategories) return;
      if (!(await requireAdminSession())) return;
      if (!items.length) {
        showToast("No parts to sync", 2000, true);
        return;
      }
      isSyncingAll = true;
      const btn = document.getElementById("syncAllCloudBtn");
      const renumBtn = document.getElementById("renumberProductsBtn");
      if (btn) {
        btn.disabled = true;
        btn.textContent = "Syncing...";
      }
      if (renumBtn) renumBtn.disabled = true;
      try {
        const { renumbered: preRenumbered } = buildRenumberedList(items, false);
        if (typeof isPreviewEnvironment === "function" && isPreviewEnvironment()) {
          items = preRenumbered;
          saveCategoryOrder(deriveCategoryOrderFromItems(items));
          saveCache();
          renderAll();
          showToast(`Saved to Preview Sandbox ✓ (${items.length} parts, Live DB Protected)`);
          return;
        }
        const rows = preRenumbered.map(i => buildProductPayload(i));
        const { error } = await sb
          .from("product")
          .upsert(rows, { onConflict: "id" });
        if (error) throw error;
        markCloudCatalogInitialized();
        // Re-fetch full table so parts added from any other device stay merged and gap-free
        const { data: fullCloud, error: fetchErr } = await sb
          .from("product")
          .select("*")
          .order("sort_order", { ascending: true })
          .order("serial_code", { ascending: true });
        if (!fetchErr && Array.isArray(fullCloud)) {
          const normalizedCloud = sortItemsList(fullCloud.map((r, idx) => normalizeProduct(r, idx)));
          const { renumbered: finalCloud, error: renumErr } = await syncRenumberedRowsToCloud(normalizedCloud, false);
          if (renumErr) throw renumErr;
          items = finalCloud;
          productsLoadedFromCloud = true;
          hasSeededDefaults = true;
          saveCategoryOrder(deriveCategoryOrderFromItems(items));
          saveCache();
          renderAll();
        } else {
          items = preRenumbered;
          saveCategoryOrder(deriveCategoryOrderFromItems(items));
          saveCache();
          renderAll();
        }
        const lastCode = formatSerialCode(items.length);
        showToast(`Saved to Cloud ✓ (${items.length} parts synced, #01–${lastCode})`);
      } catch (err) {
        if (isRlsError(err)) {
          console.warn("Supabase RLS blocked syncAllProductsToCloud:", err.message);
          showRlsHelpModal();
          showToast("Enable Supabase authenticated RLS policy to sync", 3400, true);
        } else {
          console.warn("Sync all products error:", err);
          showToast("Cloud sync error: " + (err.message || "Failed to sync"), 3500, true);
        }
      } finally {
        isSyncingAll = false;
        if (btn) btn.disabled = false;
        if (renumBtn) renumBtn.disabled = false;
        updateSyncAllButtonLabel();
      }
    }

    // ADMIN ACTIONS SYNCED TO SUPABASE (WITH AUTH SESSION CHECK & IN-FLIGHT LOCKS)
    async function toggleVis(id) {
      const opKey = `vis:${id}`;
      if (busyPartOps.has(opKey)) return;
      if (!(await requireAdminSession())) return;
      const x = items.find(i => String(i.id) === String(id));
      if (!x) {
        showToast("Part not found — catalog refreshed", 2400, true);
        renderAll();
        return;
      }
      busyPartOps.add(opKey);
      const prevVis = x.visible === true;
      const nextVis = !prevVis;
      x.visible = nextVis;
      renderAll();
      if (typeof isPreviewEnvironment === "function" && isPreviewEnvironment()) {
        saveCache();
        busyPartOps.delete(opKey);
        renderAll();
        showToast(`Visibility updated in Preview Sandbox ✓ (Live DB Protected)`);
        return;
      }
      try {
        const payload = buildProductPayload(x, { visible: nextVis });
        const { data, error } = await sb
          .from("product")
          .upsert(payload, { onConflict: "id" })
          .select("*");
        if (error) {
          x.visible = prevVis;
          renderAll();
          if (isRlsError(error)) {
            showRlsHelpModal();
            showToast("Cloud save blocked by RLS — reverted", 3400, true);
          } else {
            showToast("Cloud sync error: " + error.message, 3200, true);
          }
          return;
        }
        if (Array.isArray(data) && data[0]) {
          Object.assign(x, normalizeProduct(data[0]));
        }
        markCloudCatalogInitialized();
        saveCache();
        showToast("Saved to Cloud ✓");
      } catch (err) {
        x.visible = prevVis;
        showToast("Cloud sync error: " + (err.message || "Failed"), 3200, true);
      } finally {
        busyPartOps.delete(opKey);
        renderAll();
      }
    }

    function askDeletePart(id) {
      if (!isAdmin || !isAuthorizedAdminUser(adminUser)) {
        showToast("Admin sign-in required", 2400, true);
        return;
      }
      const x = items.find(i => String(i.id) === String(id));
      if (!x) return;
      pendingDeleteId = String(x.id);
      const lbl = document.getElementById("deletePartLabel");
      if (lbl) lbl.textContent = `Delete "${x.name}" (${x.serial_code || x.code}) permanently from the cloud?`;
      document.getElementById("deleteModal").classList.remove("hidden");
    }

    function closeDeleteModal() {
      pendingDeleteId = null;
      const el = document.getElementById("deleteModal");
      if (el) el.classList.add("hidden");
    }

    async function confirmDeletePart() {
      if (!pendingDeleteId) return;
      const targetId = pendingDeleteId;
      const opKey = `del:${targetId}`;
      if (busyPartOps.has(opKey)) return;
      if (!(await requireAdminSession())) return;

      busyPartOps.add(opKey);
      if (typeof isPreviewEnvironment === "function" && isPreviewEnvironment()) {
        const remaining = items.filter(i => String(i.id) !== String(targetId));
        if (cart[String(targetId)]) {
          delete cart[String(targetId)];
          saveCartStorage();
        }
        const { renumbered } = buildRenumberedList(remaining, false);
        items = renumbered;
        saveCache();
        closeDeleteModal();
        busyPartOps.delete(opKey);
        renderAll();
        updateCartBar();
        showToast("Deleted from Preview Sandbox ✓ (Live DB Protected)");
        return;
      }
      const btn = document.getElementById("confirmDeleteBtn");
      if (btn) { btn.disabled = true; btn.textContent = "Deleting..."; }
      try {
        const { error } = await sb.from("product").delete().eq("id", toCloudProductId(targetId));
        if (error) {
          if (isRlsError(error)) {
            showRlsHelpModal();
            showToast("Delete blocked by Supabase RLS — part kept unchanged", 3600, true);
          } else {
            showToast("Cloud delete failed: " + error.message + " — part kept unchanged", 3600, true);
          }
          return;
        }
        try {
          const safeKey = `part-${String(targetId).replace(/[^a-zA-Z0-9_-]/g, "")}.jpg`;
          await sb.storage.from(PHOTO_BUCKET).remove([safeKey]);
        } catch (err) {}

        markCloudCatalogInitialized();
        const remaining = items.filter(i => String(i.id) !== String(targetId));
        if (cart[String(targetId)]) {
          delete cart[String(targetId)];
          saveCartStorage();
        }

        if (btn) btn.textContent = "Renumbering...";
        const { renumbered, changedCount, error: renumErr } = await syncRenumberedRowsToCloud(remaining, false);
        if (renumErr) {
          items = sortItemsList(remaining);
          saveCache();
          closeDeleteModal();
          renderAll();
          updateCartBar();
          if (isRlsError(renumErr)) {
            showRlsHelpModal();
          }
          showToast("Part deleted, but renumber sync failed — tap Renumber 1..N", 4000, true);
          return;
        }

        items = renumbered;
        saveCache();
        closeDeleteModal();
        renderAll();
        updateCartBar();
        if (items.length && changedCount > 0) {
          showToast(`Part Deleted & Renumbered #01–${formatSerialCode(items.length)} ✓`);
        } else {
          showToast("Part Deleted from Cloud ✓");
        }
      } catch (err) {
        showToast("Cloud delete failed: " + (err.message || "Unknown error"), 3400, true);
      } finally {
        busyPartOps.delete(opKey);
        if (btn) { btn.disabled = false; btn.textContent = "Delete"; }
      }
    }

    function pickPhoto(id) {
      if (!isAdmin || !isAuthorizedAdminUser(adminUser)) {
        showToast("Admin sign-in required", 2400, true);
        return;
      }
      if (busyPartOps.has(`photo:${id}`)) return;
      photoId = String(id);
      document.getElementById("adminPhotoFile").click();
    }

    async function handleAdminPhoto(e) {
      const f = e.target.files[0];
      e.target.value = "";
      if (!f || !photoId) return;
      const targetId = photoId;
      photoId = null;

      const fileErr = validateImageFile(f);
      if (fileErr) {
        showToast(fileErr, 3000, true);
        return;
      }

      const opKey = `photo:${targetId}`;
      if (busyPartOps.has(opKey)) return;
      if (!(await requireAdminSession())) return;

      const x = items.find(i => String(i.id) === String(targetId));
      if (!x) {
        showToast("Part no longer exists", 2500, true);
        return;
      }

      busyPartOps.add(opKey);
      renderCatalog();
      showToast("Uploading photo...", 4000);
      try {
        const { blob, dataUrl } = await cropImageToSquareJpeg(f, 1200, 0.90);
        if (typeof isPreviewEnvironment === "function" && isPreviewEnvironment()) {
          const safeDataUrl = sanitizeImageUrl(dataUrl);
          x.image_url = safeDataUrl;
          x.image = safeDataUrl;
          x.images = [safeDataUrl];
          saveCache();
          showToast("Photo Saved to Preview Sandbox ✓ (Live DB Protected)");
          return;
        }
        const finalUrl = sanitizeImageUrl(await uploadBlobToPartPhotos(x.id, blob));
        if (!finalUrl) throw new Error("Invalid photo URL returned");

        const payload = buildProductPayload(x, { image_url: finalUrl });
        const { data, error } = await sb
          .from("product")
          .upsert(payload, { onConflict: "id" })
          .select("*");
        if (error) {
          if (isRlsError(error)) {
            showRlsHelpModal();
            showToast("Photo table save blocked by RLS — check policy", 3600, true);
            return;
          }
          throw error;
        }
        if (Array.isArray(data) && data[0]) {
          Object.assign(x, normalizeProduct(data[0]));
        } else {
          x.image_url = finalUrl;
          x.image = finalUrl;
        }
        markCloudCatalogInitialized();
        saveCache();
        showToast("Photo Saved to Cloud ✓");
      } catch (err) {
        console.warn("Photo upload error:", err);
        if (isRlsError(err)) {
          showRlsHelpModal();
          showToast("Enable Supabase RLS policy to save photo", 3500, true);
        } else {
          showToast("Photo upload failed: " + (err.message || "Check Storage policy"), 3500, true);
        }
      } finally {
        busyPartOps.delete(opKey);
        renderAll();
      }
    }

    async function removePartPhoto(id) {
      const opKey = `photo:${id}`;
      if (busyPartOps.has(opKey)) return;
      if (!(await requireAdminSession())) return;
      const x = items.find(i => String(i.id) === String(id));
      if (!x) return;

      busyPartOps.add(opKey);
      renderCatalog();
      if (typeof isPreviewEnvironment === "function" && isPreviewEnvironment()) {
        x.image_url = "";
        x.image = "";
        x.images = [];
        saveCache();
        busyPartOps.delete(opKey);
        renderAll();
        showToast("Photo Removed (Preview Sandbox)");
        return;
      }
      try {
        const payload = buildProductPayload(x, { image_url: "" });
        const { data, error } = await sb
          .from("product")
          .upsert(payload, { onConflict: "id" })
          .select("*");
        if (error) {
          if (isRlsError(error)) {
            showRlsHelpModal();
            showToast("Remove photo blocked by Supabase RLS", 3400, true);
          } else {
            showToast("Cloud sync error: " + error.message, 3200, true);
          }
          return;
        }
        try {
          const safeKey = `part-${String(x.id).replace(/[^a-zA-Z0-9_-]/g, "")}.jpg`;
          await sb.storage.from(PHOTO_BUCKET).remove([safeKey]);
        } catch (err) {}
        if (Array.isArray(data) && data[0]) {
          Object.assign(x, normalizeProduct(data[0]));
        } else {
          x.image_url = "";
          x.image = "";
        }
        markCloudCatalogInitialized();
        saveCache();
        showToast("Photo Removed from Cloud ✓");
      } catch (err) {
        showToast("Photo remove error: " + (err.message || "Failed"), 3200, true);
      } finally {
        busyPartOps.delete(opKey);
        renderAll();
      }
    }

    function closePartForm() {
      pendingFormPhotoBlob = null;
      pendingFormPhotoRemoved = false;
      const modal = document.getElementById("partModal");
      if (modal) modal.classList.add("hidden");
      const errEl = document.getElementById("partFormErr");
      if (errEl) errEl.classList.add("hidden");
    }

    function clearFormPhoto() {
      pendingFormPhotoBlob = null;
      pendingFormPhotoRemoved = true;
      document.getElementById("fPhotoPreview").src = "";
      document.getElementById("fPhotoPreviewWrap").classList.add("hidden");
      document.getElementById("fRemovePhotoBtn").classList.add("hidden");
    }

    let slotBlobs = [null, null, null];
    let slotExistingUrls = ["", "", ""];
    let slotRemoved = [false, false, false];

    function triggerSlotPhotoUpload(slotIdx) {
      const input = document.getElementById(`slotFileInput_${slotIdx}`);
      if (input) input.click();
    }

    function renderSlotPhotoPreview(slotIdx, url) {
      const img = document.getElementById(`slotImg_${slotIdx}`);
      const placeholder = document.getElementById(`slotPlaceholder_${slotIdx}`);
      const removeBtn = document.getElementById(`slotRemoveBtn_${slotIdx}`);
      const safe = sanitizeImageUrl(url);
      if (safe && img) {
        img.onerror = () => {
          img.classList.add("hidden");
          if (placeholder) placeholder.classList.remove("hidden");
          if (removeBtn) removeBtn.classList.add("hidden");
        };
        img.src = safe;
        img.classList.remove("hidden");
        if (placeholder) placeholder.classList.add("hidden");
        if (removeBtn) removeBtn.classList.remove("hidden");
      } else {
        if (img) {
          img.onerror = null;
          img.src = "";
          img.classList.add("hidden");
        }
        if (placeholder) placeholder.classList.remove("hidden");
        if (removeBtn) removeBtn.classList.add("hidden");
      }
    }

    async function handleSlotPhotoChange(slotIdx, e) {
      const f = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!f) return;
      const fileErr = validateImageFile(f);
      if (fileErr) {
        showToast(fileErr, 3000, true);
        return;
      }
      try {
        const { blob, dataUrl } = await cropImageToSquareJpeg(f, 1200, 0.90);
        const safeDataUrl = sanitizeImageUrl(dataUrl);
        if (!safeDataUrl) throw new Error("Invalid image data");
        slotBlobs[slotIdx] = blob;
        slotRemoved[slotIdx] = false;
        slotExistingUrls[slotIdx] = safeDataUrl;
        renderSlotPhotoPreview(slotIdx, safeDataUrl);
        showToast(`Photo ${slotIdx + 1} selected ✓`, 1600);
      } catch (err) {
        showToast("Could not read image", 2500, true);
      }
    }

    function clearSlotPhoto(slotIdx) {
      slotBlobs[slotIdx] = null;
      slotRemoved[slotIdx] = true;
      slotExistingUrls[slotIdx] = "";
      const input = document.getElementById(`slotFileInput_${slotIdx}`);
      if (input) input.value = "";
      renderSlotPhotoPreview(slotIdx, "");
      showToast(`Photo ${slotIdx + 1} removed`, 1500);
    }

    async function handleFormPhotoSelect(e) {
      handleSlotPhotoChange(0, e);
    }

    function openPartForm(id) {
      if (!isAdmin || !isAuthorizedAdminUser(adminUser)) {
        showToast("Admin sign-in required", 2400, true);
        return;
      }
      const x = id ? items.find(i => String(i.id) === String(id)) : null;
      if (id && !x) {
        showToast("This part is no longer in the catalog.", 2600, true);
        renderAll();
        return;
      }
      const nextOrder = items.length + 1;
      slotBlobs = [null, null, null];
      slotRemoved = [false, false, false];
      slotExistingUrls = ["", "", ""];

      document.getElementById("formHeading").textContent = x ? "Edit Part" : "Add New Part";
      const formBadge = document.getElementById("formSandboxBadge");
      if (formBadge) {
        formBadge.classList.toggle("hidden", !(typeof isPreviewEnvironment === "function" && isPreviewEnvironment()));
      }
      document.getElementById("editId").value = x ? String(x.id) : "";
      document.getElementById("fCode").value = x ? (x.serial_code || x.code || formatSerialCode(x.sort_order ?? nextOrder)) : formatSerialCode(nextOrder);
      document.getElementById("fOrder").value = x ? (x.sort_order ?? nextOrder) : nextOrder;
      document.getElementById("fCat").value = x ? x.category : "";
      document.getElementById("fName").value = x ? x.name : "";
      document.getElementById("fSpec").value = x ? x.spec : "";
      document.getElementById("fPrice").value = x ? (x.rate ?? x.price) : "";
      const mrpInput = document.getElementById("fMrp");
      if (mrpInput) mrpInput.value = (x && x.mrp) ? x.mrp : "";

      // 5 Specification Fields
      const specs = (x && x.specs && typeof x.specs === "object") ? x.specs : {};
      const bikesInput = document.getElementById("fSpecBikes");
      const matInput = document.getElementById("fSpecMaterial");
      const colInput = document.getElementById("fSpecColour");
      const warInput = document.getElementById("fSpecWarranty");
      const catSpecInput = document.getElementById("fSpecDetail");

      if (bikesInput) bikesInput.value = specs.bikes || "";
      if (matInput) matInput.value = specs.material || "";
      if (colInput) colInput.value = specs.colour || "";
      if (warInput) warInput.value = specs.warranty || "";
      if (catSpecInput) catSpecInput.value = specs.categorySpec || "";

      // 3 Photo Slots
      const photos = x ? (typeof getPartPhotos === "function" ? getPartPhotos(x) : []) : [];
      for (let i = 0; i < 3; i++) {
        const u = sanitizeImageUrl(photos[i] || "");
        slotExistingUrls[i] = u;
        renderSlotPhotoPreview(i, u);
      }

      document.getElementById("partFormErr").classList.add("hidden");
      document.getElementById("partModal").classList.remove("hidden");
    }

    async function computeSafeNextProductId() {
      const localMax = items.reduce((m, i) => {
        const n = Number(i.id);
        return Number.isInteger(n) && n > m ? n : m;
      }, 0);
      let cloudMax = 0;
      if (sb) {
        try {
          const { data } = await sb
            .from("product")
            .select("id")
            .order("id", { ascending: false })
            .limit(1);
          if (Array.isArray(data) && data[0]) {
            const n = Number(data[0].id);
            if (Number.isInteger(n) && n > 0) cloudMax = n;
          }
        } catch (err) {}
      }
      return Math.max(localMax, cloudMax) + 1;
    }

    async function savePart() {
      if (isSavingPart) return;
      if (!(await requireAdminSession())) return;

      const editId = document.getElementById("editId").value.trim();
      const rawCode = document.getElementById("fCode").value.trim();
      const rawOrderStr = document.getElementById("fOrder").value.trim();
      const rawOrder = rawOrderStr === "" ? NaN : Number(rawOrderStr);
      const category = document.getElementById("fCat").value.trim() || "General";
      const name = document.getElementById("fName").value.trim();
      const spec = document.getElementById("fSpec").value.trim() || "Standard";
      const rawPriceStr = document.getElementById("fPrice").value.trim();
      const rate = Number(rawPriceStr);
      const rawMrpStr = (document.getElementById("fMrp")?.value || "").trim();
      const mrp = (rawMrpStr && Number(rawMrpStr) > 0) ? Number(rawMrpStr) : undefined;
      const errEl = document.getElementById("partFormErr");

      if (!name) {
        errEl.textContent = "Please enter the Part Name.";
        errEl.classList.remove("hidden");
        return;
      }
      if (!rawPriceStr || !Number.isFinite(rate) || rate <= 0) {
        errEl.textContent = "Please enter a valid Wholesale Rate greater than ₹0.";
        errEl.classList.remove("hidden");
        return;
      }
      if (rawOrderStr !== "" && (!Number.isFinite(rawOrder) || rawOrder < 1)) {
        errEl.textContent = "Sort Order must be 1 or greater.";
        errEl.classList.remove("hidden");
        return;
      }
      errEl.classList.add("hidden");

      isSavingPart = true;
      const saveBtn = document.getElementById("savePartBtn");
      if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = "Saving to Cloud..."; }

      let savedToastMsg = "Saved to Cloud ✓";

      try {
        if (editId) {
          const x = items.find(i => String(i.id) === String(editId));
          if (!x) {
            closePartForm();
            renderAll();
            showToast("This part was removed or changed. Please reopen from the updated list.", 3400, true);
            return;
          }
          const prevOrder = Number(x.sort_order) || 1;
          const sort_order = Number.isFinite(rawOrder) && rawOrder >= 1 ? Math.floor(rawOrder) : prevOrder;
          const orderChanged = sort_order !== prevOrder;
          const serial_code = orderChanged
            ? formatSerialCode(sort_order)
            : (rawCode || x.serial_code || formatSerialCode(sort_order));

          // 5 Specification fields
          const bikes = (document.getElementById("fSpecBikes")?.value || "").trim();
          const material = (document.getElementById("fSpecMaterial")?.value || "").trim();
          const colour = (document.getElementById("fSpecColour")?.value || "").trim();
          const warranty = (document.getElementById("fSpecWarranty")?.value || "").trim();
          const categorySpec = (document.getElementById("fSpecDetail")?.value || "").trim();
          const specsPayload = { bikes, material, colour, warranty, categorySpec };

          // Process 3 photo slots
          const finalPhotos = [];
          for (let i = 0; i < 3; i++) {
            if (slotBlobs[i]) {
              try {
                const uploadedUrl = sanitizeImageUrl(await uploadBlobToPartPhotos(x.id, slotBlobs[i], i));
                if (uploadedUrl) finalPhotos.push(uploadedUrl);
              } catch (upErr) {
                console.warn(`Slot ${i} photo upload warning:`, upErr);
              }
            } else if (!slotRemoved[i] && slotExistingUrls[i]) {
              finalPhotos.push(slotExistingUrls[i]);
            }
          }

          if (typeof isPreviewEnvironment === "function" && isPreviewEnvironment()) {
            const previewPhotos = [];
            for (let i = 0; i < 3; i++) {
              if (!slotRemoved[i] && slotExistingUrls[i]) {
                previewPhotos.push(slotExistingUrls[i]);
              }
            }
            Object.assign(x, {
              serial_code,
              sort_order,
              category,
              name,
              spec,
              rate,
              mrp: mrp || undefined,
              images: previewPhotos,
              image_url: previewPhotos[0] || "",
              specs: specsPayload,
              visible: x.visible !== false
            });

            if (orderChanged) {
              const others = sortItemsList(items.filter(i => String(i.id) !== String(x.id)));
              const targetIdx = Math.max(0, Math.min(others.length, sort_order - 1));
              others.splice(targetIdx, 0, x);
              const { renumbered } = buildRenumberedList(others, true);
              items = renumbered;
            } else {
              sortItemsList(items);
            }

            saveCache();
            saveCategoryOrder(deriveCategoryOrderFromItems(items));
            closePartForm();
            renderAll();
            showToast("Part Saved in Preview Sandbox ✓ (Live DB Protected)");
            return;
          }

          x.mrp = mrp || undefined;
          const payload = buildProductPayload(x, {
            serial_code,
            sort_order,
            category,
            name,
            spec,
            rate,
            mrp,
            images: finalPhotos,
            image_url: finalPhotos[0] || "",
            specs: specsPayload,
            visible: x.visible !== false
          });

          const { data, error } = await sb
            .from("product")
            .upsert(payload, { onConflict: "id" })
            .select("*");
          if (error) {
            if (isRlsError(error)) {
              showRlsHelpModal();
              throw new Error("Blocked by Supabase RLS policy");
            }
            throw error;
          }

          if (Array.isArray(data) && data[0]) {
            Object.assign(x, normalizeProduct(data[0]));
          } else {
            Object.assign(x, normalizeProduct(payload));
          }

          if (orderChanged) {
            const others = sortItemsList(items.filter(i => String(i.id) !== String(x.id)));
            const targetIdx = Math.max(0, Math.min(others.length, sort_order - 1));
            others.splice(targetIdx, 0, x);
            const { renumbered, error: renumErr } = await syncRenumberedRowsToCloud(others, true);
            if (!renumErr) {
              items = renumbered;
              savedToastMsg = `Saved & Renumbered #01–${formatSerialCode(items.length)} ✓`;
            } else {
              sortItemsList(items);
              savedToastMsg = "Part saved, tap Renumber 1..N to tidy order";
            }
          } else {
            sortItemsList(items);
          }
        } else {
          if (typeof isPreviewEnvironment === "function" && isPreviewEnvironment()) {
            const expectedEndOrder = items.length + 1;
            const maxOrder = items.length ? Math.max(...items.map(i => Number(i.sort_order) || 0)) : 0;
            const requestedOrder = Number.isFinite(rawOrder) && rawOrder >= 1 ? Math.floor(rawOrder) : expectedEndOrder;
            const placeAtEnd = requestedOrder >= expectedEndOrder;
            const insertOrder = placeAtEnd ? Math.max(maxOrder + 1, expectedEndOrder) : requestedOrder;
            const insertCode = formatSerialCode(placeAtEnd ? expectedEndOrder : requestedOrder);
            const maxId = items.reduce((m, it) => Math.max(m, Number(it.id) || 0), 0);
            const nextId = Math.max(maxId + 1, 1);

            const bikes = (document.getElementById("fSpecBikes")?.value || "").trim();
            const material = (document.getElementById("fSpecMaterial")?.value || "").trim();
            const colour = (document.getElementById("fSpecColour")?.value || "").trim();
            const warranty = (document.getElementById("fSpecWarranty")?.value || "").trim();
            const categorySpec = (document.getElementById("fSpecDetail")?.value || "").trim();
            const specsPayload = { bikes, material, colour, warranty, categorySpec };

            const newPhotos = [];
            for (let i = 0; i < 3; i++) {
              if (!slotRemoved[i] && slotExistingUrls[i]) {
                newPhotos.push(slotExistingUrls[i]);
              }
            }

            const newItem = normalizeProduct({
              id: nextId,
              serial_code: insertCode,
              sort_order: insertOrder,
              category,
              name,
              spec,
              rate,
              mrp: mrp || undefined,
              images: newPhotos,
              image_url: newPhotos[0] || "",
              specs: specsPayload,
              visible: true
            }, items.length);

            const orderedExisting = sortItemsList([...items]);
            if (placeAtEnd) {
              orderedExisting.push(newItem);
            } else {
              const targetIdx = Math.max(0, Math.min(orderedExisting.length, requestedOrder - 1));
              orderedExisting.splice(targetIdx, 0, newItem);
            }

            const { renumbered } = buildRenumberedList(orderedExisting, true);
            items = renumbered;
            saveCache();
            saveCategoryOrder(deriveCategoryOrderFromItems(items));
            closePartForm();
            renderAll();
            showToast("Part Added to Preview Sandbox ✓ (Live DB Protected)");
            return;
          }
          const expectedEndOrder = items.length + 1;
          const maxOrder = items.length ? Math.max(...items.map(i => Number(i.sort_order) || 0)) : 0;
          const requestedOrder = Number.isFinite(rawOrder) && rawOrder >= 1 ? Math.floor(rawOrder) : expectedEndOrder;
          const placeAtEnd = requestedOrder >= expectedEndOrder;
          const insertOrder = placeAtEnd ? Math.max(maxOrder + 1, expectedEndOrder) : requestedOrder;
          const insertCode = formatSerialCode(placeAtEnd ? expectedEndOrder : requestedOrder);
          let nextId = await computeSafeNextProductId();

          let insertedRow = null;
          let lastInsertErr = null;
          for (let attempt = 0; attempt < 2; attempt++) {
            const payload = {
              id: nextId,
              serial_code: insertCode,
              sort_order: insertOrder,
              category,
              name,
              spec,
              rate,
              image_url: "",
              visible: true
            };
            const { data, error } = await sb
              .from("product")
              .insert(payload)
              .select("*")
              .single();
            if (!error) {
              insertedRow = data || payload;
              lastInsertErr = null;
              break;
            }
            lastInsertErr = error;
            if (error.code === "23505" && attempt === 0) {
              nextId = (await computeSafeNextProductId()) + 1;
              continue;
            }
            break;
          }

          if (lastInsertErr) {
            if (isRlsError(lastInsertErr)) {
              showRlsHelpModal();
              throw new Error("Blocked by Supabase RLS policy");
            }
            throw lastInsertErr;
          }

          const finalId = insertedRow.id ?? nextId;
          const newPhotos = [];
          for (let i = 0; i < 3; i++) {
            if (slotBlobs[i]) {
              try {
                const uploadedUrl = sanitizeImageUrl(await uploadBlobToPartPhotos(finalId, slotBlobs[i], i));
                if (uploadedUrl) newPhotos.push(uploadedUrl);
              } catch (photoErr) {
                console.warn("New part photo upload warning:", photoErr);
              }
            }
          }

          const bikes = (document.getElementById("fSpecBikes")?.value || "").trim();
          const material = (document.getElementById("fSpecMaterial")?.value || "").trim();
          const colour = (document.getElementById("fSpecColour")?.value || "").trim();
          const warranty = (document.getElementById("fSpecWarranty")?.value || "").trim();
          const categorySpec = (document.getElementById("fSpecDetail")?.value || "").trim();
          const specsPayload = { bikes, material, colour, warranty, categorySpec };

          let finalImageUrl = "";
          if (newPhotos.length > 1 || bikes || material || mrp) {
            finalImageUrl = JSON.stringify({
              main: newPhotos[0] || "",
              images: newPhotos.slice(0, 3),
              specs: specsPayload,
              mrp: (mrp && Number(mrp) > 0) ? Number(mrp) : null
            });
          } else {
            finalImageUrl = newPhotos[0] || "";
          }

          if (finalImageUrl) {
            try {
              const { data: photoUpdated } = await sb
                .from("product")
                .update({ image_url: finalImageUrl })
                .eq("id", toCloudProductId(finalId))
                .select("*")
                .single();
              if (photoUpdated) insertedRow = photoUpdated;
            } catch (err) {}
          }

          if (insertedRow && mrp) insertedRow.mrp = mrp;
          const normalizedNew = normalizeProduct(insertedRow, items.length);
          const orderedExisting = sortItemsList([...items]);
          if (placeAtEnd) {
            orderedExisting.push(normalizedNew);
          } else {
            const targetIdx = Math.max(0, Math.min(orderedExisting.length, requestedOrder - 1));
            orderedExisting.splice(targetIdx, 0, normalizedNew);
          }

          if (!placeAtEnd || hasNumberingGaps(orderedExisting)) {
            const { renumbered, error: renumErr } = await syncRenumberedRowsToCloud(orderedExisting, true);
            if (!renumErr) {
              items = renumbered;
              savedToastMsg = `Part Added (${formatSerialCode(placeAtEnd ? items.length : Math.min(items.length, requestedOrder))}) & Synced ✓`;
            } else {
              items = sortItemsList(orderedExisting);
              savedToastMsg = "Part Added ✓ (Tap Renumber 1..N to tidy serials)";
            }
          } else {
            items = sortItemsList(orderedExisting);
            savedToastMsg = `Part Added as ${normalizedNew.serial_code} ✓`;
          }
        }

        markCloudCatalogInitialized();
        saveCache();
        closePartForm();
        renderAll();
        showToast(savedToastMsg);
      } catch (err) {
        console.warn("Save part error:", err);
        errEl.textContent = "Cloud save error: " + (err.message || "Failed to save");
        errEl.classList.remove("hidden");
      } finally {
        isSavingPart = false;
        if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = "Save Part"; }
      }
    }

    function getLastCrmError() {
      try {
        return JSON.parse(sessionStorage.getItem("gbs_last_crm_error") || "null");
      } catch (err) {
        return null;
      }
    }

    function setLastCrmError(errObj) {
      try {
        if (!errObj) sessionStorage.removeItem("gbs_last_crm_error");
        else sessionStorage.setItem("gbs_last_crm_error", JSON.stringify(errObj));
      } catch (err) {}
    }

    function dismissCrmError() {
      setLastCrmError(null);
      renderCrmView();
    }

    // ADMIN CUSTOMERS & ORDERS TAB (SUPABASE LIVE DATA — REQUIRES AUTH SESSION)
    async function loadAdminCrmData(showLoading = false) {
      if (!(await requireAdminSession())) return;
      const box = document.getElementById("crmContent");
      if (showLoading && box) {
        box.innerHTML = `<div class="bg-white rounded-2xl p-6 text-center text-xs text-gray-500 border">Loading from Supabase...</div>`;
      }
      try {
        const [custRes, ordRes] = await Promise.all([
          sb.from("customers").select("*").order("last_order_at", { ascending: false, nullsFirst: false }),
          sb.from("customer_orders").select("*").order("created_at", { ascending: false })
        ]);
        const errs = [];
        if (custRes.error) {
          console.warn("Customers load error:", custRes.error);
          errs.push(`customers: ${custRes.error.code ? `[${custRes.error.code}] ` : ""}${custRes.error.message}`);
        }
        if (ordRes.error) {
          console.warn("Orders load error:", ordRes.error);
          errs.push(`customer_orders: ${ordRes.error.code ? `[${ordRes.error.code}] ` : ""}${ordRes.error.message}`);
        }
        if (Array.isArray(custRes.data)) crmCustomers = custRes.data;
        if (Array.isArray(ordRes.data)) crmOrders = ordRes.data;
        crmLoaded = true;
        const combinedErr = errs.length
          ? { code: custRes.error?.code || ordRes.error?.code || "", message: errs.join(" | ") }
          : null;
        renderCrmView(combinedErr);
      } catch (err) {
        console.warn("CRM load exception:", err);
        renderCrmView(err);
      }
    }

    function formatCloudDate(iso) {
      if (!iso) return "";
      try {
        return new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
      } catch (err) {
        return String(iso);
      }
    }

    function renderCrmErrorBanner(errObj, allowDismiss = false) {
      if (!errObj) return "";
      const codePrefix = errObj.code ? `[${errObj.code}] ` : "";
      const rlsHint = isRlsError(errObj);
      return `<div class="bg-red-50 rounded-2xl p-3.5 border border-red-200 space-y-2 text-left">
        <div class="flex items-start justify-between gap-2">
          <div class="text-xs font-extrabold text-red-700">Supabase Error${errObj.context ? ` (${escapeHtml(errObj.context)})` : ""}</div>
          ${allowDismiss ? `<button type="button" onclick="dismissCrmError()" class="text-[11px] font-bold text-red-500">✕</button>` : ""}
        </div>
        <p class="text-[11px] text-red-700 break-words">${escapeHtml(codePrefix + (errObj.message || "Unable to read or save Supabase records."))}</p>
        ${rlsHint ? `<button type="button" onclick="showRlsHelpModal()" class="bg-red-600 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg">View Supabase SQL Fix</button>` : ""}
      </div>`;
    }

    function renderCrmView(loadErr = null) {
      const q = (query || "").trim().toLowerCase();
      const filteredCustomers = q
        ? crmCustomers.filter(c => [c.customer_name, c.mobile_number, c.shop_name_or_number, c.full_address, c.area_locality, c.pin_code].join(" ").toLowerCase().includes(q))
        : crmCustomers;
      const filteredOrders = q
        ? crmOrders.filter((o, idx) => {
            const parsedItems = parseOrderItems(o.items);
            const itemText = parsedItems.map(it => `${it.code || it.serial_code || ""} ${it.name || ""}`).join(" ");
            const statusText = getOrderDeliveryStatus(o, getOrderKey(o, idx));
            return [o.customer_name, o.mobile_number, o.shop_name_or_number, o.full_address, o.area_locality, o.pin_code, itemText, statusText].join(" ").toLowerCase().includes(q);
          })
        : crmOrders;

      const ordBtn = document.getElementById("crmTabOrders");
      const custBtn = document.getElementById("crmTabCustomers");
      if (ordBtn && custBtn) {
        ordBtn.className = crmSubTab === "orders" ? "px-3 py-1 rounded-md font-bold bg-white shadow-sm" : "px-3 py-1 rounded-md font-semibold text-gray-600";
        custBtn.className = crmSubTab === "customers" ? "px-3 py-1 rounded-md font-bold bg-white shadow-sm" : "px-3 py-1 rounded-md font-semibold text-gray-600";
        ordBtn.textContent = `Orders (${filteredOrders.length})`;
        custBtn.textContent = `Customers (${filteredCustomers.length})`;
      }

      const box = document.getElementById("crmContent");
      if (!box) return;

      if (loadErr) {
        box.innerHTML = renderCrmErrorBanner({ code: loadErr.code || "", context: "Fetch", message: loadErr.message || "Check Supabase permissions for customers & customer_orders tables." }, false);
        return;
      }

      const lastSaveErr = getLastCrmError();
      const saveErrBanner = lastSaveErr ? renderCrmErrorBanner(lastSaveErr, true) : "";

      if (crmSubTab === "customers") {
        if (!filteredCustomers.length) {
          box.innerHTML = saveErrBanner + `<div class="bg-white rounded-2xl p-6 text-center border text-xs text-gray-500">${q ? "No matching customers found." : "No saved customers yet. Customer details will appear here automatically when orders are placed."}</div>`;
          return;
        }
        box.innerHTML = saveErrBanner + filteredCustomers.map(c => {
          const phone = String(c.mobile_number || "").replace(/\D/g, "");
          const dialPhone = phone.length === 12 && phone.startsWith("91") ? phone.slice(2) : phone;
          return `<div class="bg-white rounded-2xl p-3.5 border border-gray-200 space-y-1.5">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="text-sm font-extrabold text-gray-900 truncate">${escapeHtml(c.customer_name || "Customer")}</div>
                <div class="text-xs font-bold text-red-600">${escapeHtml(c.mobile_number || "")}</div>
              </div>
              <span class="bg-emerald-50 text-emerald-800 text-[10px] font-extrabold px-2 py-0.5 rounded-lg shrink-0">${Number(c.total_orders) || 1} Orders</span>
            </div>
            <div class="text-xs text-gray-700"><b>Shop:</b> ${escapeHtml(c.shop_name_or_number || "-")}</div>
            <div class="text-xs text-gray-700"><b>Address:</b> ${escapeHtml(c.full_address || "-")}</div>
            <div class="text-[11px] text-gray-500">${escapeHtml(c.area_locality || "")}${c.pin_code ? ` • PIN ${escapeHtml(c.pin_code)}` : ""}</div>
            <div class="pt-2 border-t flex items-center justify-between gap-2">
              <span class="text-[10px] text-gray-400">${c.last_order_at ? "Last order: " + escapeHtml(formatCloudDate(c.last_order_at)) : ""}</span>
              <div class="flex items-center gap-1.5">
                ${dialPhone ? `<a href="tel:+91${dialPhone}" class="bg-blue-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg">Call</a>` : ""}
                ${dialPhone ? `<a href="https://wa.me/91${dialPhone}" target="_blank" class="bg-green-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg">WhatsApp</a>` : ""}
              </div>
            </div>
          </div>`;
        }).join("");
        return;
      }

      if (!filteredOrders.length) {
        box.innerHTML = saveErrBanner + `<div class="bg-white rounded-2xl p-6 text-center border text-xs text-gray-500">${q ? "No matching orders found." : "No orders recorded yet. Submitted WhatsApp orders will appear here automatically."}</div>`;
        return;
      }

      box.innerHTML = saveErrBanner + filteredOrders.map(o => {
        const orderItems = parseOrderItems(o.items);
        const orderKey = getOrderKey(o, crmOrders.indexOf(o));
        const status = getOrderDeliveryStatus(o, orderKey);
        const isDelivered = status === "delivered";
        const statusBusy = busyPartOps.has(`ord:${orderKey}`);
        const phone = String(o.mobile_number || "").replace(/\D/g, "");
        const dialPhone = phone.length === 12 && phone.startsWith("91") ? phone.slice(2) : phone;
        return `<div class="bg-white rounded-2xl p-3.5 border border-gray-200 space-y-2.5">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="text-sm font-extrabold text-gray-900 truncate">${escapeHtml(o.customer_name || "Customer")}</div>
              <div class="text-[11px] text-gray-600 font-semibold">${escapeHtml(o.mobile_number || "")} • ${escapeHtml(o.shop_name_or_number || "")}</div>
            </div>
            <div class="text-right shrink-0">
              <div class="text-sm font-extrabold text-red-600">₹${Number(o.total_amount) || 0}</div>
              <div class="text-[10px] text-gray-400">${escapeHtml(formatCloudDate(o.created_at))}</div>
            </div>
          </div>
          <div class="text-[11px] text-gray-600 bg-gray-50 rounded-xl p-2">
            ${escapeHtml(o.full_address || "")}${o.area_locality ? `, ${escapeHtml(o.area_locality)}` : ""}${o.pin_code ? ` - ${escapeHtml(o.pin_code)}` : ""}
          </div>
          <div class="space-y-1.5 text-xs">
            ${orderItems.map(it => {
              const info = resolveOrderItemInfo(it);
              const titleText = `${info.code ? info.code + " " : ""}${info.name}`;
              return `<div class="flex items-center justify-between gap-2 bg-gray-50 border border-gray-100 p-2 rounded-xl">
                <div class="flex items-center gap-2 min-w-0 flex-1">
                  ${renderOrderItemThumb(info.image, info.name, titleText)}
                  <div class="min-w-0">
                    <div class="font-bold text-gray-900 truncate">${escapeHtml(titleText)}</div>
                    <div class="text-[10px] text-gray-500">Qty: ${info.qty} × ₹${info.price}</div>
                  </div>
                </div>
                <b class="shrink-0 text-red-600">₹${info.subtotal}</b>
              </div>`;
            }).join("")}
          </div>
          <div class="pt-2 border-t flex items-center justify-between gap-2">
            <button type="button" data-order-key="${escapeHtml(orderKey)}" ${statusBusy ? "disabled" : ""} onclick="toggleOrderStatus(this.dataset.orderKey)" class="text-[10px] font-extrabold px-2.5 py-1 rounded-lg border transition-colors ${isDelivered ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100" : "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100"} ${statusBusy ? "opacity-50" : ""}">${statusBusy ? "Updating..." : (isDelivered ? "✓ Delivered" : "⏳ Pending")}</button>
            <div class="flex items-center gap-1.5">
              ${dialPhone ? `<a href="tel:+91${dialPhone}" class="bg-blue-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg">Call</a>` : ""}
              ${dialPhone ? `<a href="https://wa.me/91${dialPhone}" target="_blank" rel="noopener noreferrer" class="bg-green-600 text-white text-[10px] font-bold px-2.5 py-1 rounded-lg">WhatsApp</a>` : ""}
            </div>
          </div>
        </div>`;
      }).join("");
    }

    function parseOrderItems(raw) {
      if (Array.isArray(raw)) return raw;
      if (typeof raw === "string") {
        try {
          const parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed : [];
        } catch (err) {}
      }
      return [];
    }

    function resolveOrderItemInfo(it) {
      const code = String(it?.code || it?.serial_code || "").trim();
      const name = String(it?.name || "").trim();
      const qty = Math.max(1, Math.floor(Number(it?.qty)) || 1);
      const price = Math.max(0, Number(it?.price ?? it?.rate) || 0);
      const subtotal = Number.isFinite(Number(it?.subtotal)) ? Number(it.subtotal) : (price * qty);
      let image = sanitizeImageUrl(it?.image || it?.image_url || "");
      if (!image && Array.isArray(items) && items.length) {
        let matched = null;
        if (it?.id !== undefined && it?.id !== null && String(it.id).trim() !== "") {
          matched = items.find(p => String(p.id) === String(it.id));
        }
        if (!matched && name) {
          const lname = name.toLowerCase();
          matched = items.find(p => String(p.name || "").trim().toLowerCase() === lname);
        }
        if (!matched && code) {
          matched = items.find(p => String(p.serial_code || p.code || "").trim() === code);
        }
        if (matched) {
          image = sanitizeImageUrl(matched.image_url || matched.image || "");
        }
      }
      return { code, name, qty, price, subtotal, image };
    }

    function renderOrderItemThumb(imgUrl, altName, lightboxTitle) {
      const safeImg = sanitizeImageUrl(imgUrl);
      if (safeImg) {
        return `<button type="button" data-url="${escapeHtml(safeImg)}" data-title="${escapeHtml(lightboxTitle || altName || "Part Preview")}" onclick="openPhotoLightboxUrl(this.dataset.url, this.dataset.title, '')" title="Tap to zoom photo" class="w-10 h-10 rounded-xl overflow-hidden bg-white border border-gray-200 shrink-0 p-0 cursor-zoom-in"><img src="${escapeHtml(safeImg)}" alt="${escapeHtml(altName || "Part")}" onerror="handleImgError(this)" class="w-full h-full object-cover" /></button>`;
      }
      return `<div class="w-10 h-10 rounded-xl bg-gray-100 border border-gray-200 shrink-0 flex items-center justify-center text-gray-400" aria-hidden="true">
        <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </div>`;
    }

    function getOrderKey(order, fallbackIdx = 0) {
      if (order && order.id !== undefined && order.id !== null && String(order.id).trim() !== "") {
        return `id:${String(order.id)}`;
      }
      return `meta:${String(order?.created_at || "")}|${String(order?.mobile_number || "")}|${fallbackIdx}`;
    }

    function loadLocalOrderStatuses() {
      try {
        const parsed = JSON.parse(localStorage.getItem("gbs_order_statuses") || "{}");
        return parsed && typeof parsed === "object" ? parsed : {};
      } catch (err) {
        return {};
      }
    }

    function saveLocalOrderStatus(orderKey, status) {
      try {
        const map = loadLocalOrderStatuses();
        map[orderKey] = status;
        localStorage.setItem("gbs_order_statuses", JSON.stringify(map));
      } catch (err) {}
    }

    function getOrderDeliveryStatus(order, orderKey) {
      const colStatus = String(order?.status || "").trim().toLowerCase();
      if (colStatus === "delivered" || colStatus === "pending") return colStatus;
      const parsedItems = parseOrderItems(order?.items);
      const metaStatus = String(parsedItems[0]?._order_status || "").trim().toLowerCase();
      if (metaStatus === "delivered" || metaStatus === "pending") return metaStatus;
      const localMap = loadLocalOrderStatuses();
      const localStatus = String(localMap[orderKey] || "").trim().toLowerCase();
      if (localStatus === "delivered" || localStatus === "pending") return localStatus;
      return "pending";
    }

    async function toggleOrderStatus(orderKey) {
      const opKey = `ord:${orderKey}`;
      if (busyPartOps.has(opKey)) return;
      if (!(await requireAdminSession())) return;

      const orderIdx = crmOrders.findIndex((o, idx) => getOrderKey(o, idx) === orderKey);
      if (orderIdx < 0) return;
      const order = crmOrders[orderIdx];
      const prevStatus = getOrderDeliveryStatus(order, orderKey);
      const nextStatus = prevStatus === "delivered" ? "pending" : "delivered";

      busyPartOps.add(opKey);
      renderCrmView();

      try {
        let savedToCloud = false;
        const hasId = order.id !== undefined && order.id !== null && String(order.id).trim() !== "";

        if (sb && hasId) {
          const { error: statusColErr } = await sb
            .from("customer_orders")
            .update({ status: nextStatus })
            .eq("id", order.id);

          if (!statusColErr) {
            order.status = nextStatus;
            savedToCloud = true;
          } else {
            const missingCol =
              statusColErr.code === "PGRST204" ||
              statusColErr.code === "42703" ||
              /column.*status.*does not exist|could not find.*status.*column/i.test(String(statusColErr.message || ""));

            if (missingCol) {
              const currentItems = parseOrderItems(order.items);
              if (currentItems.length > 0) {
                const updatedItems = currentItems.map((it, idx) =>
                  idx === 0 ? { ...it, _order_status: nextStatus } : it
                );
                const { error: itemsUpdErr } = await sb
                  .from("customer_orders")
                  .update({ items: updatedItems })
                  .eq("id", order.id);
                if (!itemsUpdErr) {
                  order.items = updatedItems;
                  savedToCloud = true;
                } else if (isRlsError(itemsUpdErr)) {
                  showRlsHelpModal();
                  showToast("Status update blocked by Supabase RLS", 3400, true);
                  return;
                }
              }
            } else if (isRlsError(statusColErr)) {
              showRlsHelpModal();
              showToast("Status update blocked by Supabase RLS", 3400, true);
              return;
            } else {
              console.warn("Order status update warning:", statusColErr);
            }
          }
        }

        saveLocalOrderStatus(orderKey, nextStatus);
        if (!savedToCloud) {
          order.status = nextStatus;
        }
        showToast(
          nextStatus === "delivered"
            ? (savedToCloud ? "Marked Delivered ✓ (Saved to Cloud)" : "Marked Delivered ✓")
            : (savedToCloud ? "Marked Pending ✓ (Saved to Cloud)" : "Marked Pending ✓")
        );
      } catch (err) {
        console.warn("Toggle order status error:", err);
        showToast("Could not update status: " + (err.message || "Error"), 3200, true);
      } finally {
        busyPartOps.delete(opKey);
        renderCrmView();
      }
    }

// Boot initialization after DOM and scripts are ready

initAdminAuth();

renderAll();

loadProductsFromSupabase();

window.triggerSlotPhotoUpload = triggerSlotPhotoUpload;
window.handleSlotPhotoChange = handleSlotPhotoChange;
window.clearSlotPhoto = clearSlotPhoto;

