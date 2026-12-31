(() => {
  const contacts = document.querySelector(".author-contacts");
  if (!contacts) return;

  const copyButton = contacts.querySelector("[data-copy-qq]");
  const number = copyButton.querySelector(".contact-value").textContent;
  const feedback = contacts.querySelector(".contact-feedback");
  const copyLabel = `复制 QQ ${number}`;
  copyButton.title = copyLabel;
  copyButton.setAttribute("aria-label", copyLabel);
  copyButton.disabled = false;

  for (const link of contacts.querySelectorAll("a")) {
    const label = link.querySelector(".contact-label").textContent;
    const value = link.querySelector(".contact-value").textContent;
    link.title = `${label} · ${value}`;
  }

  copyButton.addEventListener("click", async () => {
    const digits = document.createElement("span");
    digits.textContent = number;
    try {
      await navigator.clipboard.writeText(number);
      feedback.replaceChildren("已复制 QQ ", digits);
    } catch {
      feedback.replaceChildren("可选中复制 QQ ", digits);
    }
  });
})();
