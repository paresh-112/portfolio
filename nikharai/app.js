// NikharAI website: small enhancements only. Without JavaScript every page still works and shows everything.

// The demo's tabs (arrow keys, Home and End move between them, as in any tab list).
document.querySelectorAll("[data-demo]").forEach((demo) => {
  const tabs = Array.from(demo.querySelectorAll('[role="tab"]'));
  const select = (tab, focus) => {
    tabs.forEach((other) => {
      const selected = other === tab;
      other.setAttribute("aria-selected", String(selected));
      other.tabIndex = selected ? 0 : -1;
      const panel = document.getElementById(other.getAttribute("aria-controls"));
      panel.hidden = !selected;
      panel.tabIndex = 0; // a panel can be reached with Tab, as tab panels should
    });
    if (focus) tab.focus();
  };
  select(tabs.find((tab) => tab.getAttribute("aria-selected") === "true") || tabs[0], false);
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => select(tab, false));
    tab.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (event.key === "Home") { event.preventDefault(); select(tabs[0], true); }
      else if (event.key === "End") { event.preventDefault(); select(tabs[tabs.length - 1], true); }
      else if (step) { event.preventDefault(); select(tabs[(index + step + tabs.length) % tabs.length], true); }
    });
  });
});

// Tone and language buttons in the demo: one button per choice, showing that choice's real output. A plain-text
// reply streams in word by word, as it does in the app; an answer with a list fades in.
const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
document.querySelectorAll("[data-choices]").forEach((group) => {
  const choices = Array.from(group.querySelectorAll(".choice"));
  if (choices.length < 2) return;
  const bar = document.createElement("div");
  bar.className = "chips";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", group.dataset.choices);
  group.setAttribute("aria-live", "polite");
  group.classList.add("live");
  let timer;
  const show = (choice, animate) => {
    clearInterval(timer);
    group.setAttribute("aria-busy", "false");
    choices.forEach((other) => { other.hidden = other !== choice; });
    bar.querySelectorAll("button").forEach((button, index) => button.setAttribute("aria-pressed", String(choices[index] === choice)));
    const out = choice.querySelector(".out");
    out.classList.remove("streaming", "appear");
    if (!animate || calm) return;
    if (out.children.length) {
      void out.offsetWidth; // restart the animation
      out.classList.add("appear");
      return;
    }
    if (out.dataset.text === undefined) out.dataset.text = out.textContent;
    const parts = out.dataset.text.split(/(\s+)/);
    let shown = 0;
    out.textContent = "";
    out.classList.add("streaming");
    // Read out once it is complete, not every few words.
    group.setAttribute("aria-busy", "true");
    timer = setInterval(() => {
      shown += 2;
      out.textContent = parts.slice(0, shown).join("");
      if (shown >= parts.length) {
        clearInterval(timer);
        out.classList.remove("streaming");
        group.setAttribute("aria-busy", "false");
      }
    }, 45);
  };
  choices.forEach((choice) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chip";
    button.textContent = choice.querySelector("figcaption").textContent;
    button.addEventListener("click", () => show(choice, true));
    bar.appendChild(button);
  });
  group.prepend(bar);
  show(choices[0], false);
});

// A Copy button on each command block in the guide.
document.querySelectorAll("pre.code").forEach((block) => {
  if (!navigator.clipboard) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "copy";
  button.textContent = "Copy";
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(block.querySelector("code").textContent.trim());
      button.textContent = "Copied";
    } catch {
      button.textContent = "Select and copy";
    }
    setTimeout(() => { button.textContent = "Copy"; }, 1600);
  });
  block.appendChild(button);
});

// The guide's table of contents marks the section you are reading.
const tocLinks = Array.from(document.querySelectorAll(".toc a"));
if (tocLinks.length && "IntersectionObserver" in window) {
  const byId = new Map(tocLinks.map((link) => [link.getAttribute("href").slice(1), link]));
  const targets = Array.from(byId.keys()).map((id) => document.getElementById(id)).filter(Boolean);
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      tocLinks.forEach((link) => link.classList.remove("active"));
      byId.get(entry.target.id)?.classList.add("active");
    });
  }, { rootMargin: "-20% 0px -70% 0px" });
  targets.forEach((target) => observer.observe(target));
}

// Downloads for macOS, Windows and Ubuntu. The page lists all three; this puts the visitor's own system first and
// points the general Download buttons at it. The addresses are read from the page, so they are written only there.
(() => {
  const names = { mac: "Mac", windows: "Windows (beta)", ubuntu: "Ubuntu (beta)" };
  const ua = navigator.userAgent;
  const platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
  const isMac = /mac/i.test(platform); // "MacIntel" or "macOS"
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (isMac && navigator.maxTouchPoints > 1); // iPadOS says it is a Mac
  const isAndroid = /android/i.test(ua + platform);
  const isChromeOS = /CrOS|Chrome OS/.test(ua + platform);
  const system = isIOS || isAndroid || isChromeOS ? null
    : isMac ? "mac"
    : /win/i.test(platform) ? "windows"
    : /linux|x11/i.test(platform) ? "ubuntu"
    : null;

  if (system) {
    document.querySelectorAll("[data-systems]").forEach((list) => {
      const own = Array.from(list.children).find((item) => item.dataset.system === system);
      if (!own) return;
      list.prepend(own);
      own.classList.add("own");
      const label = own.querySelector("[data-own]");
      if (label) label.hidden = false;
    });
    // Moving a section may have moved the place a link points at.
    if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }

  const file = system && document.querySelector(`[data-file="${system}"]`);
  const choices = document.getElementById("start") ? "#start" : "index.html#start";
  document.querySelectorAll("[data-download]").forEach((link) => {
    link.href = file ? file.href : choices;
    // The header's button is short and says only "Download".
    if (link.dataset.download === "named") link.textContent = file ? `Download for ${names[system]}` : "See the downloads";
  });

  if (!system) {
    const where = isIOS ? "You're on an iPhone or iPad. " : isAndroid ? "You're on Android. " : isChromeOS ? "You're on ChromeOS. " : "";
    document.querySelectorAll("[data-platform-note]").forEach((note) => {
      note.textContent = `${where}NikharAI runs on Macs, Windows PCs and Ubuntu computers: open this page there to download it.`;
      note.hidden = false;
    });
  }
})();
