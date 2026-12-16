// ego space switcher — background service worker
// 브릿지(127.0.0.1:7799)와의 모든 통신은 여기서만 (MV3 content script fetch 제약 회피)

const BRIDGE = "http://127.0.0.1:7799";

async function fetchJson(path, opts) {
  const res = await fetch(BRIDGE + path, opts);
  const text = await res.text();
  try { return { status: res.status, data: JSON.parse(text) }; }
  catch { return { status: res.status, data: { raw: text } }; }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      if (msg.type === "spaces") {
        sendResponse(await fetchJson("/spaces"));
      } else if (msg.type === "thumb") {
        const res = await fetch(`${BRIDGE}/thumb/${msg.targetId}`);
        if (!res.ok) return sendResponse({ error: "thumb fail " + res.status });
        const blob = await res.blob();
        const buf = await blob.arrayBuffer();
        let bin = "";
        const bytes = new Uint8Array(buf);
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk)
          bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        sendResponse({ dataUrl: "data:image/png;base64," + btoa(bin) });
      } else if (msg.type === "activate") {
        sendResponse(await fetchJson("/activate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetId: msg.targetId }),
        }));
      } else if (msg.type === "create") {
        sendResponse(await fetchJson("/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: msg.name }),
        }));
      }
    } catch (e) {
      sendResponse({ error: String(e) });
    }
  })();
  return true; // async sendResponse
});
