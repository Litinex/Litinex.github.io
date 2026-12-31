(() => {
  const target = document.querySelector("[data-hero-poem]");
  if (!target) return;
  const sourceTarget = document.querySelector("[data-hero-poem-source]");
  const changeButton = document.querySelector("[data-change-poem]");

  const setTitle = (poem) => {
    const base = (document.title || "").split("|")[0].trim() || "风迁夏回";
    document.title = `${base} | ${poem}`;
  };

  const fallbackPoems = [
    { content: "行到水穷处，坐看云起时。", author: "王维", origin: "终南别业" },
    { content: "明月松间照，清泉石上流。", author: "王维", origin: "山居秋暝" },
    { content: "采菊东篱下，悠然见南山。", author: "陶渊明", origin: "饮酒·其五" },
    { content: "大漠孤烟直，长河落日圆。", author: "王维", origin: "使至塞上" },
    { content: "落霞与孤鹜齐飞，秋水共长天一色。", author: "王勃", origin: "滕王阁序" },
    { content: "浮云游子意，落日故人情。", author: "李白", origin: "送友人" },
    { content: "山重水复疑无路，柳暗花明又一村。", author: "陆游", origin: "游山西村" },
    { content: "长风破浪会有时，直挂云帆济沧海。", author: "李白", origin: "行路难·其一" },
    { content: "欲穷千里目，更上一层楼。", author: "王之涣", origin: "登鹳雀楼" },
    { content: "松风吹解带，山月照弹琴。", author: "王维", origin: "酬张少府" },
    { content: "人生如逆旅，我亦是行人。", author: "苏轼", origin: "临江仙·送钱穆父" },
  ];

  const maxDisplayLength = 16;

  const cleanText = (value) => String(value || "").replace(/\s+/g, "").trim();

  const isDisplayablePoem = (value) => {
    const poem = cleanText(value);
    return poem.length > 0 && poem.length <= maxDisplayLength;
  };

  const pickFallback = () =>
    fallbackPoems[Math.floor(Math.random() * fallbackPoems.length)];

  const renderPoemText = (poem) => {
    const parts = poem.split("，");
    target.classList.toggle("is-long-verse", poem.length > 12);
    if (parts.length === 2 && parts[0].length >= 4 && parts[1].length >= 4) {
      target.textContent = "";
      const secondLine = document.createElement("span");
      secondLine.textContent = parts[1];
      target.append(
        document.createTextNode(`${parts[0]}，`),
        document.createElement("br"),
        secondLine
      );
      return;
    }
    target.textContent = poem;
  };

  const setPoem = (entry) => {
    const normalized = typeof entry === "string" ? { content: entry } : (entry || {});
    const chosen = isDisplayablePoem(normalized.content) ? normalized : pickFallback();
    const displayPoem = cleanText(chosen.content);

    renderPoemText(displayPoem);
    setTitle(displayPoem);

    if (sourceTarget) {
      const author = cleanText(chosen.author);
      const origin = cleanText(chosen.origin);
      const attribution = [author, origin ? `《${origin}》` : ""].filter(Boolean).join(" · ");
      sourceTarget.textContent = attribution;
      sourceTarget.hidden = !attribution;
    }
  };

  const controller = new AbortController();
  let manualSelection = false;
  if (changeButton) {
    changeButton.hidden = false;
    changeButton.addEventListener("click", () => {
      manualSelection = true;
      controller.abort();
      const choices = fallbackPoems.filter(entry => entry.content !== target.textContent);
      setPoem(choices[Math.floor(Math.random() * choices.length)]);
    });
  }

  const requestPoem = async () => {
    const endpoint = "https://v1.jinrishici.com/all.json";
    const timeoutMs = 2500;
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(endpoint, {
        signal: controller.signal,
        cache: "no-store",
        headers: { Accept: "application/json" },
      });

      if (!response.ok) {
        throw new Error(`Request failed: ${response.status}`);
      }

      const data = await response.json();
      if (manualSelection) return;
      const content = (data && data.content ? String(data.content) : "").trim();
      if (!content) {
        throw new Error("Empty poem content");
      }

      setPoem({
        content,
        author: data && data.author ? String(data.author) : "",
        origin: data && data.origin ? String(data.origin) : "",
      });
    } catch (error) {
      if (!manualSelection) setPoem(pickFallback());
    } finally {
      window.clearTimeout(timer);
    }
  };

  requestPoem();
})();
