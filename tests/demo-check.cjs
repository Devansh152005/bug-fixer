const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "demo", "app.js"), "utf8");
const elements = new Map();
const timers = [];

function makeElement() {
  const listeners = {};
  return {
    innerHTML: "",
    textContent: "",
    dataset: {},
    listeners,
    addEventListener(name, callback) { listeners[name] = callback; },
    setAttribute() {},
    classList: { toggle() {} },
    querySelectorAll() { return []; }
  };
}

for (const selector of ["#items", "#cart-count", "#cart-total", "#hide-completed", "#delivery-hint"]) {
  elements.set(selector, makeElement());
}

const document = {
  querySelector(selector) {
    if (!elements.has(selector)) throw new Error(`Unexpected selector: ${selector}`);
    return elements.get(selector);
  },
  querySelectorAll(selector) {
    if (selector !== "#items .completed") throw new Error(`Unexpected selector: ${selector}`);
    return [...elements.get("#items").innerHTML.matchAll(/<article class="item completed"[\s\S]*?<\/article>/g)]
      .map(([html]) => ({
        remove() {
          elements.get("#items").innerHTML =
            elements.get("#items").innerHTML.replace(html, "");
        }
      }));
  }
};

vm.runInNewContext(source, {
  document,
  window: { setTimeout(callback) { timers.push(callback); } }
});

const testCase = process.argv[2];
if (testCase === "count") {
  assert.equal(String(elements.get("#cart-count").textContent), "3",
    "Cart badge should total the units in uncompleted products.");
} else if (testCase === "total") {
  // Bread is 2 x $6.50 less 10%, so the basket is 11.70 + 8.00 + 4.25.
  assert.equal(elements.get("#cart-total").textContent, "$23.95",
    "The basket total should include the multi-buy discount.");
  assert.equal(elements.get("#delivery-hint").textContent, "Add $1.05 for free delivery",
    "The free delivery message should use the same discounted total.");
} else if (testCase === "filter") {
  const filter = elements.get("#hide-completed");
  filter.listeners.click({ currentTarget: filter });
  filter.listeners.click({ currentTarget: filter });
  timers.forEach((callback) => callback());
  assert.match(elements.get("#items").innerHTML, /Garden tomatoes/,
    "Completed products should be visible after turning the filter back off.");
} else if (testCase === "visual") {
  const css = fs.readFileSync(path.join(root, "demo", "styles.css"), "utf8");
  const rule = css.match(/\.fresh-label\s*\{([^}]+)\}/);
  assert.ok(rule, "The Fresh Today label needs a style rule.");
  const color = rule[1].match(/(?:^|;)\s*color:\s*(#[\da-f]{3,8}|rgba?\([^)]*\))/i);
  const background = rule[1].match(/(?:^|;)\s*background(?:-color)?:\s*(#[\da-f]{3,8}|rgba?\([^)]*\))/i);
  assert.ok(color && background, "Set explicit text and background colors for the label.");
  const ratio = contrastRatio(parseColor(color[1]), parseColor(background[1]));
  assert.ok(ratio >= 4.5, `Fresh Today contrast is ${ratio.toFixed(2)}:1; expected at least 4.5:1.`);
} else {
  throw new Error("Choose one demo check: visual, count, total, or filter.");
}

process.stdout.write(`${testCase} behavior check passed.\n`);

function parseColor(value) {
  if (value.startsWith("#")) {
    let hex = value.slice(1);
    if (hex.length === 3 || hex.length === 4) hex = [...hex].map((c) => c + c).join("");
    const parsed = Number.parseInt(hex.slice(0, 6), 16);
    return [(parsed >> 16) & 255, (parsed >> 8) & 255, parsed & 255];
  }
  const channels = value.match(/[\d.]+/g);
  if (channels && channels.length >= 3) return channels.slice(0, 3).map(Number);
  throw new Error(`Cannot evaluate color: ${value}`);
}

function luminance([r, g, b]) {
  const channel = (value) => {
    const normalized = value / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrastRatio(first, second) {
  const values = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
