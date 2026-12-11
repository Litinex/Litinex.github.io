(() => {
  const uptimeValue = document.querySelector("[data-site-uptime]");
  if (!uptimeValue) return;

  const startRaw =
    uptimeValue.getAttribute("data-site-start") ||
    uptimeValue.getAttribute("data-start") ||
    "2026-04-25T20:42:08+08:00";
  const startMs = new Date(startRaw).getTime();

  if (!Number.isFinite(startMs)) {
    uptimeValue.textContent = "未设置";
    return;
  }

  const render = () => {
    const days = Math.max(1, Math.floor((Date.now() - startMs) / 86400000));
    uptimeValue.textContent = `${days} 日`;
  };

  render();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) render();
  }, { passive: true });
})();
