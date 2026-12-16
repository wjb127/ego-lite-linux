// ego space switcher — content script
// 우상단 원형 버튼 + 클릭 시 스페이스 카드 그리드 오버레이 (원본 ego 앱 UX 재현)

(() => {
  if (window.top !== window) return;
  if (document.getElementById("ego-switcher-root")) return;

  const host = document.createElement("div");
  host.id = "ego-switcher-root";
  const shadow = host.attachShadow({ mode: "closed" });

  const style = document.createElement("style");
  style.textContent = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: -apple-system, 'Pretendard', 'Noto Sans KR', sans-serif; }

    .fab {
      position: fixed; top: 12px; right: 12px; z-index: 2147483646;
      width: 46px; height: 46px; border-radius: 50%;
      background: #1a1d21; border: 2px solid rgba(255,255,255,.25);
      box-shadow: 0 2px 10px rgba(0,0,0,.35);
      cursor: pointer; display: flex; align-items: center; justify-content: center;
      transition: transform .12s ease, background .12s ease;
    }
    .fab:hover { transform: scale(1.08); background: #2b3036; }
    .fab svg { width: 22px; height: 22px; fill: #fff; }
    .fab .badge {
      position: absolute; top: -4px; right: -4px; min-width: 18px; height: 18px;
      border-radius: 9px; background: #f0883e; color: #111; font-size: 11px;
      font-weight: 700; display: flex; align-items: center; justify-content: center;
      padding: 0 4px; border: 2px solid rgba(255,255,255,.9);
    }

    .panel {
      position: fixed; top: 68px; right: 12px; z-index: 2147483647;
      width: min(880px, calc(100vw - 24px)); max-height: calc(100vh - 90px);
      background: #f6f7f9; border-radius: 18px;
      box-shadow: 0 12px 48px rgba(0,0,0,.45);
      padding: 18px 20px 20px; overflow-y: auto; color: #1a1d21;
    }
    .panel h2 { margin: 0 0 14px; font-size: 15px; font-weight: 600; color: #555; text-align: center; }
    .grid { display: flex; flex-wrap: wrap; gap: 18px; }
    .card {
      width: 262px; border-radius: 14px; background: #fff; cursor: pointer;
      border: 1px solid #e3e5e8; overflow: hidden;
      transition: box-shadow .12s ease, transform .12s ease;
    }
    .card:hover { box-shadow: 0 6px 18px rgba(0,0,0,.14); transform: translateY(-2px); }
    .shot { width: 100%; height: 165px; background: #eef0f2; display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .shot img { width: 100%; display: block; }
    .shot .empty { color: #b6bcc2; font-size: 26px; }
    .card .meta { padding: 10px 12px 12px; }
    .card .name { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .card .sub { font-size: 11.5px; color: #8b949e; margin-top: 2px; }
    .add { display: flex; align-items: center; justify-content: center; min-height: 210px; border: 2px dashed #c9ced4; background: transparent; color: #9aa2aa; font-size: 44px; }
    .add:hover { border-color: #8f979f; color: #6d757d; }
    .status { font-size: 12px; color: #8b949e; text-align: center; margin-top: 10px; min-height: 16px; }
    .newname {
      width: 100%; margin-top: 8px; padding: 8px 10px; border-radius: 8px;
      border: 1px solid #d5d9dd; font-size: 13px; display: none;
    }
  `;
  shadow.appendChild(style);

  // ── 원형 버튼 ──
  const fab = document.createElement("div");
  fab.className = "fab";
  fab.innerHTML = `
    <svg viewBox="0 0 24 24"><path d="M5.5 3.2l13.6 7.7c.8.45.8 1.62 0 2.07l-5.1 2.9-2.9 5.1c-.45.8-1.62.8-2.07 0L5.5 3.2z"/></svg>
    <span class="badge" style="display:none">0</span>`;
  shadow.appendChild(fab);
  document.documentElement.appendChild(host);

  let panel = null;

  async function ask(msg) {
    return new Promise((resolve) => {
      const r = chrome.runtime.sendMessage(msg);
      if (r && r.then) r.then(resolve, () => resolve({ error: "no bg" }));
      else resolve({ error: "no bg" });
    });
  }

  async function openPanel() {
    if (panel) { closePanel(); return; }
    panel = document.createElement("div");
    panel.className = "panel";
    panel.innerHTML = `<h2>로딩 중…</h2>`;
    shadow.appendChild(panel);
    fab.style.background = "#2b3036";

    const res = await ask({ type: "spaces" });
    if (!panel) return;
    if (res.error || !res.data || res.data.error) {
      panel.innerHTML = `<h2>브릿지에 연결 못함</h2><div class="status">${
        (res.data && res.data.error) || res.error || "ego-bridge 서비스 확인"}</div>`;
      return;
    }
    const { spaces } = res.data;
    const badge = shadow.querySelector(".badge");
    badge.style.display = spaces.length ? "flex" : "none";
    badge.textContent = spaces.length;

    panel.innerHTML = `<h2>${spaces.length} space(s)</h2><div class="grid"></div>
      <input class="newname" placeholder="새 작업공간 이름 입력 후 Enter" />
      <div class="status"></div>`;
    const grid = panel.querySelector(".grid");
    const status = panel.querySelector(".status");
    const nameInput = panel.querySelector(".newname");

    for (const s of spaces) {
      const card = document.createElement("div");
      card.className = "card";
      const tab = (s.tabs && s.tabs[0]) || null;
      card.innerHTML = `
        <div class="shot"><span class="empty">▢</span></div>
        <div class="meta">
          <div class="name">${escapeHtml(s.name || "space-" + s.id)}</div>
          <div class="sub">${s.tabs ? s.tabs.length : 0}탭 · ${s.createdBy === "agent" ? "agent" : "user"}</div>
        </div>`;
      grid.appendChild(card);
      if (tab) {
        card.addEventListener("click", async () => {
          status.textContent = "전환 중…";
          const r = await ask({ type: "activate", targetId: tab.targetId });
          status.textContent = r.error ? "전환 실패: " + r.error : "";
          setTimeout(closePanel, 350);
        });
        const shot = card.querySelector(".shot");
        ask({ type: "thumb", targetId: tab.targetId }).then((t) => {
          if (t && t.dataUrl) {
            shot.innerHTML = "";
            const img = document.createElement("img");
            img.src = t.dataUrl;
            shot.appendChild(img);
          }
        });
      } else {
        card.querySelector(".shot .empty").textContent = "빈 스페이스";
      }
    }

    const add = document.createElement("div");
    add.className = "card add";
    add.textContent = "+";
    add.title = "새 작업공간";
    add.addEventListener("click", () => {
      nameInput.style.display = "block";
      nameInput.focus();
    });
    grid.appendChild(add);

    nameInput.addEventListener("keydown", async (e) => {
      if (e.key !== "Enter") return;
      const name = nameInput.value.trim();
      if (!name) return;
      status.textContent = "생성 중…";
      const r = await ask({ type: "create", name });
      if (r.error || (r.data && r.data.error)) {
        status.textContent = "생성 실패";
      } else {
        closePanel();
        openPanel();
      }
    });
  }

  function closePanel() {
    if (panel) { panel.remove(); panel = null; }
    fab.style.background = "#1a1d21";
  }

  function escapeHtml(s) {
    return s.replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  fab.addEventListener("click", openPanel);

  // 드래그로 버튼 위치 조정 (더블클릭하면 원위치)
  let drag = null;
  fab.addEventListener("mousedown", (e) => {
    drag = { x: e.clientX, y: e.clientY, moved: false, ox: fab.offsetLeft, oy: fab.offsetTop };
  });
  window.addEventListener("mousemove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 6) {
      drag.moved = true;
      fab.style.right = "auto";
      fab.style.left = (drag.ox + dx) + "px";
      fab.style.top = (drag.oy + dy) + "px";
    }
  });
  window.addEventListener("mouseup", () => { drag = null; });
  fab.addEventListener("dblclick", () => {
    fab.style.left = "auto"; fab.style.right = "12px"; fab.style.top = "12px";
  });

  // 브릿지 상태 확인해 뱃지 초기 표시 (조용히)
  ask({ type: "spaces" }).then((res) => {
    if (res && res.data && res.data.spaces) {
      const badge = shadow.querySelector(".badge");
      badge.style.display = res.data.spaces.length ? "flex" : "none";
      badge.textContent = res.data.spaces.length;
    }
  }).catch(() => {});
})();
