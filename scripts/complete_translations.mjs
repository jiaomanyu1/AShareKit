import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const extraPath = path.join(root, "src", "i18n", "extraTranslations.ts");
const enPath = path.join(root, "src", "i18n", "locales", "en-US.ts");

const localeTargets = {
  "fr-FR": "fr",
  "it-IT": "it",
  "de-DE": "de",
  "es-ES": "es",
  "pt-BR": "pt",
  "pt-PT": "pt-PT",
  "da-DK": "da",
  "uk-UA": "uk",
  "ru-RU": "ru",
  "bg-BG": "bg",
  "hu-HU": "hu",
  "id-ID": "id",
  "tr-TR": "tr",
  "el-GR": "el",
  "no-NO": "nb",
  "cs-CZ": "cs",
  "ja-JP": "ja",
  "pl-PL": "pl",
  "th-TH": "th",
  "sv-SE": "sv",
  "zh-TW": "zh-Hant",
  "ro-RO": "ro",
  "fi-FI": "fi",
  "nl-NL": "nl",
  "es-419": "es",
  "vi-VN": "vi",
  "ar-SA": "ar",
  "ko-KR": "ko",
  "ms-MY": "ms"
};

const protectedPattern =
  /\{[A-Za-z0-9_]+\}|AShareKit|BaoStock|STAR Market|ChiNext|Steam|CSV|\bID\b|\b\d{4}-\d{2}-\d{2}\b/g;
const splitMarker = "@@@ASHAREKIT_SPLIT@@@";
const splitPattern = /\s*@@@ASHAREKIT_SPLIT@@@\s*/g;
const maxBatchLength = 3500;
const requestDelayMs = 250;

function loadTsDefault(filePath) {
  const source = fs.readFileSync(filePath, "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020
    }
  }).outputText;
  const module = { exports: {} };
  const execute = new Function("exports", "module", "require", output);
  execute(module.exports, module, require);
  return module.exports.default ?? module.exports;
}

function flatten(tree, prefix = "", result = {}) {
  for (const [key, value] of Object.entries(tree)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object") {
      flatten(value, fullKey, result);
    } else {
      result[fullKey] = value;
    }
  }
  return result;
}

function protectText(text, replacements) {
  return text.replace(protectedPattern, (value) => {
    const token = `__ASV${replacements.length}__`;
    replacements.push(value);
    return token;
  });
}

function restoreText(text, replacements) {
  return text.replace(/__ASV(\d+)__/g, (match, index) => {
    const value = replacements[Number(index)];
    return value === undefined ? match : value;
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class BingTranslator {
  constructor() {
    this.cookie = "";
    this.origin = "https://cn.bing.com";
    this.ig = "";
    this.key = "";
    this.token = "";
  }

  async authenticate() {
    const response = await fetch("https://www.bing.com/translator", {
      headers: {
        "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
      },
      redirect: "follow"
    });
    if (!response.ok) {
      throw new Error(`Bing translator page returned HTTP ${response.status}`);
    }
    const html = await response.text();
    const igMatch = html.match(/IG:"([A-F0-9]+)"/);
    const abuseMatch = html.match(
      /params_AbusePreventionHelper\s*=\s*\[(\d+),"([^"]+)",(\d+)\]/
    );
    if (!igMatch || !abuseMatch) {
      throw new Error("Could not parse Bing translator credentials");
    }
    const cookies =
      typeof response.headers.getSetCookie === "function"
        ? response.headers.getSetCookie()
        : [];
    this.cookie = cookies.map((value) => value.split(";", 1)[0]).join("; ");
    this.origin = new URL(response.url).origin;
    this.ig = igMatch[1];
    this.key = abuseMatch[1];
    this.token = abuseMatch[2];
  }

  async requestBatch(target, texts) {
    const replacements = [];
    const protectedTexts = texts.map((text) => protectText(text, replacements));
    const body = new URLSearchParams();
    body.set("fromLang", "en");
    body.set("to", target);
    body.set("token", this.token);
    body.set("key", this.key);
    body.set("text", protectedTexts.join(`\n${splitMarker}\n`));

    const url = `${this.origin}/ttranslatev3?isVertical=1&IG=${this.ig}&IID=translator.5028.1`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
        "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
        origin: this.origin,
        referer: `${this.origin}/translator`,
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        ...(this.cookie ? { cookie: this.cookie } : {})
      },
      body
    });
    if (!response.ok) {
      throw new Error(`Bing translate returned HTTP ${response.status}`);
    }
    const data = await response.json();
    const translated = data?.[0]?.translations?.[0]?.text;
    if (typeof translated !== "string" || !translated) {
      throw new Error(`Bing translate returned no text: ${JSON.stringify(data)}`);
    }
    return restoreText(translated, replacements);
  }

  async translate(target, texts) {
    let lastError;
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      try {
        await sleep(requestDelayMs);
        const translated = await this.requestBatch(target, texts);
        const parts = translated.split(splitPattern);
        if (parts.length !== texts.length) {
          throw new Error(
            `Segment count mismatch: expected ${texts.length}, received ${parts.length}`
          );
        }
        return parts;
      } catch (error) {
        lastError = error;
        if (attempt === 4) break;
        await sleep(800 * attempt);
        try {
          await this.authenticate();
        } catch {
          // Retry the translation request with the existing credentials first.
        }
      }
    }
    if (texts.length > 1) {
      const middle = Math.ceil(texts.length / 2);
      const left = await this.translate(target, texts.slice(0, middle));
      const right = await this.translate(target, texts.slice(middle));
      return [...left, ...right];
    }
    throw lastError;
  }
}

function batchesFor(entries, limit) {
  const batches = [];
  let current = [];
  let currentLength = 0;
  for (const entry of entries) {
    const length = entry.text.length + splitMarker.length + 2;
    if (current.length > 0 && currentLength + length > limit) {
      batches.push(current);
      current = [];
      currentLength = 0;
    }
    current.push(entry);
    currentLength += length;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

function renderSource(translations) {
  return [
    'import type { AppLocale } from "./types";',
    "",
    "const extraTranslations: Partial<Record<AppLocale, Record<string, string>>> = " +
      JSON.stringify(translations, null, 2) +
      ";",
    "",
    "export default extraTranslations;",
    ""
  ].join("\n");
}

async function main() {
  const english = flatten(loadTsDefault(enPath));
  const existing = loadTsDefault(extraPath);
  const translator = new BingTranslator();
  await translator.authenticate();

  const merged = {};
  for (const [locale, target] of Object.entries(localeTargets)) {
    const current = existing[locale] ?? {};
    const missingKeys = Object.keys(english).filter((key) => !(key in current));
    const entries = missingKeys.map((key) => ({
      key,
      text: String(english[key])
    }));
    const batches = batchesFor(entries, maxBatchLength);
    const translatedEntries = [];

    console.log(
      `${locale}: ${missingKeys.length} missing keys, ${batches.length} batches`
    );
    for (const [index, batch] of batches.entries()) {
      const translated = await translator.translate(
        target,
        batch.map((entry) => entry.text)
      );
      for (let position = 0; position < batch.length; position += 1) {
        translatedEntries.push([batch[position].key, translated[position]]);
      }
      console.log(`  batch ${index + 1}/${batches.length}`);
    }

    const localTranslations = { ...current };
    for (const [key, value] of translatedEntries) {
      localTranslations[key] = value;
    }
    merged[locale] = Object.fromEntries(
      Object.keys(english)
        .filter((key) => key in localTranslations)
        .map((key) => [key, localTranslations[key]])
    );
  }

  const source = renderSource(merged);
  const tempPath = `${extraPath}.tmp`;
  fs.writeFileSync(tempPath, source, "utf8");
  fs.renameSync(tempPath, extraPath);
  console.log(`Wrote ${extraPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
