"use strict";

const form = document.querySelector("#demo-form");
const interest = document.querySelector("#interest");
const workspace = document.querySelector("#result-workspace");
const tracePanel = document.querySelector("#trace-panel");
const status = document.querySelector("#status");
const labels = { novice: "初学者", intermediate: "进阶", expert: "专家" };
let samples = [];
let sample;
let variantKey;

function setStatus(message) {
  status.textContent = message;
}

function findVariant(mode, interested) {
  const entries = Object.entries(sample.variants).filter(([, value]) => value.mode === mode);
  return entries.find(([, value]) => value.interestSelected === interested)?.[0];
}

function syncControls() {
  const variant = sample.variants[variantKey];
  for (const radio of form.querySelectorAll('input[name="mode"]')) {
    const available = Object.values(sample.variants).some((value) => value.mode === radio.value);
    radio.closest("label").hidden = !available;
    radio.disabled = !available;
    radio.checked = radio.value === variant.mode;
  }
  const modeVariants = Object.values(sample.variants).filter((value) => value.mode === variant.mode);
  const canCompareInterest = new Set(modeVariants.map((value) => value.interestSelected)).size > 1;
  document.querySelector("#interest-field").hidden = !canCompareInterest;
  interest.disabled = !canCompareInterest;
  interest.checked = variant.interestSelected;
  document.querySelector("#interest-label").textContent = sample.community_interest_label || "兴趣推荐";
}

function withReferences(html, citations) {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  const walker = document.createTreeWalker(holder, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const expression = /\[(\d+)\]/g;
    const text = node.textContent;
    const fragment = document.createDocumentFragment();
    let end = 0;
    let match;
    while ((match = expression.exec(text))) {
      fragment.append(document.createTextNode(text.slice(end, match.index)));
      const number = Number(match[1]);
      if (citations.has(number)) {
        const link = document.createElement("a");
        link.className = "citation";
        link.href = "#paper-" + number;
        link.textContent = "[" + number + "]";
        link.setAttribute("aria-label", "查看参考论文 " + number + " 的摘要");
        fragment.append(link);
      } else {
        fragment.append(document.createTextNode(match[0]));
      }
      end = expression.lastIndex;
    }
    fragment.append(document.createTextNode(text.slice(end)));
    node.replaceWith(fragment);
  }
  return holder;
}

function renderAnswer(variant) {
  const answer = document.querySelector("#answer");
  answer.replaceChildren();
  const citations = new Set(variant.papers.map((paper) => paper.citation));
  for (const sentence of variant.conclusion_html.split(/(?<=。)\s*/).filter(Boolean)) {
    const rendered = withReferences(sentence, citations);
    const paragraph = document.createElement("p");
    paragraph.append(...rendered.childNodes);
    answer.append(paragraph);
  }
}

function renderPaper(paper) {
  const li = document.createElement("li");
  li.className = "paper";
  li.id = "paper-" + paper.citation;
  const number = document.createElement("span");
  number.className = "paper-number";
  number.textContent = "[" + paper.citation + "]";
  const body = document.createElement("div");
  const heading = document.createElement("h3");
  const link = document.createElement("a");
  link.href = paper.url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.innerHTML = paper.title_html;
  heading.append(link);
  const meta = document.createElement("p");
  meta.className = "paper-meta";
  if (paper.year) {
    const year = document.createElement("span");
    year.textContent = String(paper.year);
    meta.append(year);
  }
  if (paper.recommended) {
    const badge = document.createElement("span");
    badge.className = "recommended";
    badge.textContent = "推荐";
    meta.append(badge);
  }
  const excerpt = document.createElement("details");
  excerpt.className = "excerpt";
  const summary = document.createElement("summary");
  summary.textContent = "查看摘要";
  const text = document.createElement("p");
  text.className = "excerpt-body";
  text.lang = "en";
  text.innerHTML = paper.context_html;
  excerpt.append(summary, text);
  body.append(heading, meta, excerpt);
  li.append(number, body);
  return li;
}

function renderTrace(variant) {
  const trace = document.querySelector("#trace");
  trace.replaceChildren();
  tracePanel.open = false;
  tracePanel.hidden = !variant.steps?.length;
  for (const step of variant.steps || []) {
    const li = document.createElement("li");
    const heading = document.createElement("h3");
    heading.textContent = step.title;
    const detail = document.createElement("p");
    detail.textContent = step.detail;
    li.append(heading, detail);
    trace.append(li);
  }
}

function renderVariant() {
  const variant = sample.variants[variantKey];
  syncControls();
  renderAnswer(variant);
  document.querySelector("#papers").replaceChildren(...variant.papers.map(renderPaper));
  renderTrace(variant);
  document.querySelector("#paper-count").textContent = variant.papers.length + " 篇";
  const recommendations = variant.papers.filter((paper) => paper.recommended).length;
  const recommendationLabel = document.querySelector("#recommendation-count");
  recommendationLabel.textContent = recommendations ? recommendations + " 篇推荐" : "";
  recommendationLabel.hidden = recommendations === 0;
  document.querySelector("#question-title").textContent = sample.displayQuestion || sample.question;
  workspace.hidden = false;
  setStatus(sample.question + "，" + labels[variant.mode] + "，" + variant.papers.length + " 篇论文");
}

function chooseSample(id) {
  const chosen = samples.find((value) => value.id === id);
  if (!chosen) return;
  const previousMode = sample?.variants[variantKey]?.mode || "expert";
  const previousInterest = sample?.variants[variantKey]?.interestSelected ?? true;
  sample = chosen;
  variantKey = findVariant(previousMode, previousInterest);
  if (!variantKey) throw new Error("Sample settings unavailable");
  if (location.hash.startsWith("#paper-")) history.replaceState(null, "", location.pathname + location.search);
  for (const button of document.querySelectorAll(".case-button")) {
    button.setAttribute("aria-pressed", String(button.dataset.sample === sample.id));
  }
  document.querySelector("#case-select").value = sample.id;
  renderVariant();
}

function renderCases() {
  const cases = document.querySelector("#cases");
  const select = document.querySelector("#case-select");
  cases.replaceChildren();
  select.replaceChildren();
  for (const item of samples) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "case-button";
    button.dataset.sample = item.id;
    button.textContent = item.title;
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => {
      chooseSample(item.id);
      document.querySelector(".reading-pane").scrollIntoView({ block: "start" });
    });
    cases.append(button);
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = item.title;
    select.append(option);
  }
}

form.addEventListener("submit", (event) => event.preventDefault());
document.querySelector("#case-select").addEventListener("change", (event) => chooseSample(event.target.value));
form.addEventListener("change", (event) => {
  if (!sample) return;
  if (event.target.name === "mode") {
    variantKey = findVariant(event.target.value, interest.checked);
  } else if (event.target === interest) {
    variantKey = findVariant(sample.variants[variantKey].mode, interest.checked);
  }
  renderVariant();
});

document.querySelector("#answer").addEventListener("click", (event) => {
  const link = event.target.closest(".citation");
  if (!link) return;
  const paper = document.querySelector(link.getAttribute("href"));
  if (!paper) return;
  const details = paper.querySelector("details");
  if (details) details.open = true;
  document.querySelectorAll(".paper.is-highlighted").forEach((item) => item.classList.remove("is-highlighted"));
  paper.classList.add("is-highlighted");
});

async function loadSamples() {
  setStatus("正在加载问题");
  document.querySelector("#load-error").hidden = true;
  try {
    const response = await fetch("./assets/samples.json?v=4");
    if (!response.ok) throw new Error("Sample download failed");
    const data = await response.json();
    for (const entry of data.samples) {
      if (!entry.id || !entry.question || !Object.keys(entry.variants).length) throw new Error("Incomplete sample");
      for (const mode of Object.keys(labels)) {
        for (const selected of [true, false]) {
          const matches = Object.values(entry.variants).filter((value) => value.mode === mode && value.interestSelected === selected);
          if (matches.length !== 1) throw new Error("Incomplete sample settings");
        }
      }
      for (const value of Object.values(entry.variants)) {
        if (!Array.isArray(value.papers) || !value.conclusion_html || !labels[value.mode]) throw new Error("Incomplete variant");
      }
    }
    samples = data.samples;
    renderCases();
    chooseSample(samples[0].id);
  } catch (error) {
    sample = undefined;
    workspace.hidden = true;
    document.querySelector("#question-title").textContent = "选择问题";
    document.querySelector("#load-error").hidden = false;
    setStatus("页面加载失败");
  }
}

document.querySelector("#retry").addEventListener("click", loadSamples);
loadSamples();



