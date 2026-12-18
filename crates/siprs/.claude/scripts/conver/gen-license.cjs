'use strict';

const fs = require('fs');
const path = require('path');

const CLAUDE_DIR = path.resolve(__dirname, '..', '..'); // .claude
const PARENT_DIR = path.resolve(CLAUDE_DIR, '..');      // .claude の親ディレクトリ

const LICENSE_GIF_FILE_NAME = 'LICENSE.gif';
const LICENSE_TXT_FILE_NAME = 'LICENSE.txt';
const README_FILE_NAME = 'README.md';

const TREE_MANIFEST_FILE_NAME = 'WORKSPACIFY-TREE-MANIFEST.json';

const OUTPUT_PATHS = {
  gif: path.join(PARENT_DIR, LICENSE_GIF_FILE_NAME),
  txt: path.join(PARENT_DIR, LICENSE_TXT_FILE_NAME),
};

const LICENSE_IMAGE_ALT =
  'PROPRIETARY & CONFIDENTIAL — ALL RIGHTS RESERVED';

const REQUIRED_PACKAGES = ['@napi-rs/canvas', 'gifenc'];

function shellQuote(value) {
  if (/^[A-Za-z0-9_./:@+=-]+$/.test(value)) return value;
  return `'${value.replace(/'/g, "'\\''")}'`;
}

function loadRequiredDependencies(packages) {
  const loaded = {};
  const missing = [];

  for (const pkg of packages) {
    try {
      loaded[pkg] = require(pkg);
    } catch (err) {
      const msg = String(err && err.message ? err.message : err);
      const isDirectMissing =
        err &&
        err.code === 'MODULE_NOT_FOUND' &&
        (msg.includes(`'${pkg}'`) || msg.includes(`"${pkg}"`));

      if (isDirectMissing) {
        missing.push(pkg);
      } else {
        throw err;
      }
    }
  }

  if (missing.length > 0) {
    const scriptPath = path.resolve(__filename);
    const cmd = `npm --prefix ${shellQuote(CLAUDE_DIR)} install ${missing.join(' ')} && node ${shellQuote(scriptPath)}`;

    console.error(`依存パッケージが不足しています。以下をそのまま実行してください:\n\n${cmd}\n`);
    process.exit(1);
  }

  return loaded;
}

let createCanvas;
let GlobalFonts;
let GIFEncoder;
let quantize;
let applyPalette;

function initializeRenderingDependencies() {
  const loaded = loadRequiredDependencies(REQUIRED_PACKAGES);
  ({ createCanvas, GlobalFonts } = loaded['@napi-rs/canvas']);
  ({ GIFEncoder, quantize, applyPalette } = loaded.gifenc);
}

// ==================== 設定 ====================
const CONFIG = {
  // GitHub README.md 本文表示幅（約 896〜980px）に最適化した横幅（px）
  width: 920,

  // 赤枠の太さ（px）
  borderWidth: 5,

  // 枠線内側の最小余白（px）
  paddingX: 32,
  paddingY: 32,

  // 色設定（#CC0000 は白背景でコントラスト比 約5.89:1 の濃い警告赤）
  backgroundColor: '#FFFFFF',
  textColor: '#CC0000',
  borderColor: '#CC0000',

  // 文字の太さ（全文字を太字）
  fontWeight: 'bold',

  // 疑似太字の線幅（px）。null = 実フォントに太字が無い場合だけ自動適用、0 = 無効
  fauxBoldWidth: null,

  // 自動フィットさせるフォントサイズ範囲（px）
  maxFontSize: 18,
  minFontSize: 12,

  // 行の高さ倍率・空行の圧縮率
  lineHeightRatio: 1.5,
  emptyLineHeightRatio: 0.65,

  // 白→赤の線形パレット色数（2の累乗: 16色 = アンチエイリアス鮮明＋超軽量）
  paletteLevels: 16,
};

// ==================== 描画・出力する文書全文 ====================
const NOTICE_TEXT_FILE_NAME = 'gen-license-notice.txt';
// Keep the large legal text out of the script so reading the script does not load it into model context.
const NOTICE_TEXT = fs
  .readFileSync(path.join(__dirname, NOTICE_TEXT_FILE_NAME), 'utf8')
  .replace(/\r?\n$/, '');

// ==================== ユーティリティ ====================
function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean.split('').map((ch) => ch + ch).join('')
      : clean;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

// システム登録済みの日本語明朝体ファミリー候補（OS 標準の複数ウェイトをそのまま利用）
function getSystemMinchoFamilies() {
  return [
    // macOS（Hiragino Mincho ProN は W3 + W6 を内包）
    'Hiragino Mincho ProN',
    'ヒラギノ明朝 ProN',
    'YuMincho',
    'Toppan Bunkyu Mincho',
    'Hiragino Mincho Pro',
    // Windows
    'Yu Mincho',
    'BIZ UDMincho',
    'MS Mincho',
    'MS PMincho',
    // Linux / 共通
    'Noto Serif CJK JP',
    'Noto Serif JP',
    'Source Han Serif JP',
    'Source Han Serif',
    'IPAexMincho',
    'IPAMincho',
    'IPAex明朝',
    'IPA明朝',
    'TakaoMincho',
    'TakaoPMincho',
  ];
}

// ファイルパスから直接登録する場合の日本語明朝体候補（太字ファイルを優先）
function getFontCandidates() {
  return [
    // Linux
    '/usr/share/fonts/opentype/noto/NotoSerifCJKjp-Bold.otf',
    '/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc',
    '/usr/share/fonts/truetype/noto/NotoSerifCJKjp-Bold.otf',
    '/usr/share/fonts/truetype/noto/NotoSerifCJK-Bold.ttc',
    '/usr/share/fonts/opentype/noto/NotoSerifCJK-Regular.ttc',
    '/usr/share/fonts/opentype/noto/NotoSerifCJKjp-Regular.otf',
    '/usr/share/fonts/opentype/ipaexfont-mincho/ipaexm.ttf',
    '/usr/share/fonts/truetype/ipaexfont-mincho/ipaexm.ttf',
    '/usr/share/fonts/opentype/ipafont-mincho/ipam.ttf',
    '/usr/share/fonts/truetype/ipafont-mincho/ipam.ttf',
    '/usr/share/fonts/truetype/takao-mincho/TakaoMincho.ttf',
    // Windows（yumindb.ttf は Yu Mincho Demibold）
    'C:\\Windows\\Fonts\\yumindb.ttf',
    'C:\\Windows\\Fonts\\BIZ-UDMinchoM.ttc',
    'C:\\Windows\\Fonts\\msmincho.ttc',
    'C:\\Windows\\Fonts\\yumin.ttf',
    // macOS
    '/System/Library/Fonts/ヒラギノ明朝 ProN.ttc',
    '/System/Library/Fonts/Supplemental/Hiragino Mincho ProN.ttc',
  ];
}

function inspectFamilyWeights(familyName) {
  const target = familyName.toLowerCase();
  const families = Array.isArray(GlobalFonts.families) ? GlobalFonts.families : [];
  const entry = families.find((f) => f && String(f.family).toLowerCase() === target);
  if (!entry || !Array.isArray(entry.styles)) {
    return { hasBoldWeight: false, isBoldOnly: false };
  }
  const weights = entry.styles
    .map((s) => Number(s && s.weight))
    .filter((w) => Number.isFinite(w));
  const hasBoldWeight = weights.some((w) => w >= 600);
  const hasRegularOrLight = weights.some((w) => w < 600);
  return {
    hasBoldWeight,
    isBoldOnly: hasBoldWeight && !hasRegularOrLight,
  };
}

function isBoldOnlyFontPath(filePath) {
  const base = path.basename(filePath);
  return /(?:^|[-_.\s])(bold|semibold|demibold|heavy|black|w[6-9])(?:[-_.\s]|$)|db\.(?:ttf|otf|ttc)$/i.test(
    base
  );
}

function buildFontString(size, fontFamily, fontWeight) {
  return `${fontWeight ? `${fontWeight} ` : ''}${size}px ${fontFamily}`;
}

function buildStackWithPrimary(primaryFamily, fallbackStack) {
  const normalized = primaryFamily.toLowerCase();
  const rest = fallbackStack.filter(
    (item) => item.replace(/"/g, '').toLowerCase() !== normalized
  );
  return [`"${primaryFamily}"`, ...rest].join(', ');
}

function setupFontFamily() {
  const fallbackStack = [
    '"Hiragino Mincho ProN"',
    '"ヒラギノ明朝 ProN"',
    '"Noto Serif CJK JP"',
    '"Noto Serif JP"',
    '"YuMincho"',
    '"Yu Mincho"',
    '"BIZ UDMincho"',
    '"IPAexMincho"',
    '"IPAMincho"',
    '"TakaoMincho"',
    '"MS Mincho"',
    'serif',
  ];

  const tryRegister = (filePath, alias) => {
    if (!fs.existsSync(filePath)) return false;
    try {
      const ok = GlobalFonts.registerFromPath(filePath, alias);
      if (ok) {
        console.log(`フォント登録成功: ${filePath} (alias: ${alias})`);
        return true;
      }
    } catch (err) {
      console.warn(`フォント登録スキップ (${filePath}): ${err.message}`);
    }
    return false;
  };

  for (const family of getSystemMinchoFamilies()) {
    if (GlobalFonts.has(family)) {
      const info = inspectFamilyWeights(family);
      console.log(
        `システム明朝体を使用: ${family} (太字ウェイト: ${info.hasBoldWeight ? 'あり' : '未確認'})`
      );
      return {
        fontFamily: buildStackWithPrimary(family, fallbackStack),
        hasBoldWeight: info.hasBoldWeight,
        isBoldOnly: info.isBoldOnly,
      };
    }
  }

  for (const candidate of getFontCandidates()) {
    if (tryRegister(candidate, 'NoticeAutoFont')) {
      const info = inspectFamilyWeights('NoticeAutoFont');
      return {
        fontFamily: buildStackWithPrimary('NoticeAutoFont', fallbackStack),
        hasBoldWeight: info.hasBoldWeight,
        isBoldOnly: info.isBoldOnly || isBoldOnlyFontPath(candidate),
      };
    }
  }

  console.warn(
    '警告: 日本語明朝体フォントが見つかりませんでした。システムの serif フォントにフォールバックします。'
  );
  return {
    fontFamily: fallbackStack.join(', '),
    hasBoldWeight: false,
    isBoldOnly: false,
  };
}

// 実描画のインク量を通常 vs 太字で比較し、太字化されない単一ウェイトフォントを検出
function detectNeedsFauxBold(fontFamily, fontInfo, fontWeight) {
  if (fontInfo.isBoldOnly || fontInfo.hasBoldWeight) return false;

  const probeCanvas = createCanvas(160, 48);
  const probeCtx = probeCanvas.getContext('2d');
  const measureInk = (weight) => {
    probeCtx.fillStyle = '#FFFFFF';
    probeCtx.fillRect(0, 0, 160, 48);
    probeCtx.font = buildFontString(24, fontFamily, weight);
    probeCtx.fillStyle = '#000000';
    probeCtx.textAlign = 'left';
    probeCtx.textBaseline = 'top';
    probeCtx.fillText('永あAg', 8, 8);
    const data = probeCtx.getImageData(0, 0, 160, 48).data;
    let ink = 0;
    for (let i = 0; i < data.length; i += 4) {
      ink += 255 - data[i];
    }
    return ink;
  };

  const normalInk = measureInk('');
  const boldInk = measureInk(fontWeight);
  if (normalInk === 0) return false;
  return boldInk / normalInk < 1.12;
}

function measureMaxWidth(ctx, lines) {
  let max = 0;
  for (const line of lines) {
    if (line.length === 0) continue;
    const w = ctx.measureText(line).width;
    if (w > max) max = w;
  }
  return max;
}

function wrapLines(ctx, lines, maxWidth) {
  const result = [];
  for (const line of lines) {
    if (line.length === 0 || ctx.measureText(line).width <= maxWidth) {
      result.push(line);
      continue;
    }
    let current = '';
    for (const ch of line) {
      const next = current + ch;
      if (current.length > 0 && ctx.measureText(next).width > maxWidth) {
        result.push(current);
        current = ch;
      } else {
        current = next;
      }
    }
    if (current.length > 0) result.push(current);
  }
  return result;
}

function selectOptimalFontSize(
  ctx,
  lines,
  fontFamily,
  fontWeight,
  maxTextWidth,
  minSize,
  maxSize
) {
  for (let size = maxSize; size >= minSize; size--) {
    ctx.font = buildFontString(size, fontFamily, fontWeight);
    const maxW = measureMaxWidth(ctx, lines);
    if (maxW <= maxTextWidth) {
      return { fontSize: size, maxLineWidth: maxW, wrapped: false };
    }
  }
  ctx.font = buildFontString(minSize, fontFamily, fontWeight);
  return {
    fontSize: minSize,
    maxLineWidth: measureMaxWidth(ctx, lines),
    wrapped: true,
  };
}

// 背景色→文字色の線形補間パレット（GIF アンチエイリアス最適化用）
function buildLinearPalette(bgRgb, fgRgb, levels) {
  const palette = [];
  for (let i = 0; i < levels; i++) {
    const t = i / (levels - 1);
    palette.push([
      Math.round(bgRgb[0] + (fgRgb[0] - bgRgb[0]) * t),
      Math.round(bgRgb[1] + (fgRgb[1] - bgRgb[1]) * t),
      Math.round(bgRgb[2] + (fgRgb[2] - bgRgb[2]) * t),
    ]);
  }
  return palette;
}

function encodeRgbaToGif(rgba, width, height, cfg) {
  const gif = GIFEncoder();

  if (cfg.textColor.toLowerCase() === cfg.borderColor.toLowerCase()) {
    // 同一色（白背景＋赤文字＋赤枠）の最適 16 色インデックス化
    const bgRgb = hexToRgb(cfg.backgroundColor);
    const fgRgb = hexToRgb(cfg.textColor);
    const palette = buildLinearPalette(bgRgb, fgRgb, cfg.paletteLevels);

    const dr = fgRgb[0] - bgRgb[0];
    const dg = fgRgb[1] - bgRgb[1];
    const db = fgRgb[2] - bgRgb[2];
    const lenSq = dr * dr + dg * dg + db * db || 1;
    const maxIdx = cfg.paletteLevels - 1;

    const pixelCount = width * height;
    const indexed = new Uint8Array(pixelCount);

    for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
      const proj =
        ((rgba[p] - bgRgb[0]) * dr +
          (rgba[p + 1] - bgRgb[1]) * dg +
          (rgba[p + 2] - bgRgb[2]) * db) /
        lenSq;
      const clamped = proj <= 0 ? 0 : proj >= 1 ? 1 : proj;
      indexed[i] = Math.round(clamped * maxIdx);
    }

    gif.writeFrame(indexed, width, height, { palette });
  } else {
    // 枠線と文字色が異なる場合の汎用量子化フォールバック
    const palette = quantize(rgba, 32);
    const indexed = applyPalette(rgba, palette);
    gif.writeFrame(indexed, width, height, { palette });
  }

  gif.finish();
  return Buffer.from(gif.bytes());
}

// ==================== README.md 自動更新 ====================
function detectConverWorkspace(root) {
  return fs.existsSync(path.join(root, TREE_MANIFEST_FILE_NAME));
}

function findAncestorDirectory(startDirectory, predicate) {
  let directory = path.resolve(startDirectory);
  for (;;) {
    if (predicate(directory)) return directory;
    const parent = path.dirname(directory);
    if (parent === directory) return null;
    directory = parent;
  }
}

function findLicenseRoot(startDirectory) {
  const workspaceRoot = findAncestorDirectory(startDirectory, (directory) =>
    fs.existsSync(path.join(directory, TREE_MANIFEST_FILE_NAME))
  );
  if (workspaceRoot !== null) return workspaceRoot;
  return findAncestorDirectory(startDirectory, (directory) =>
    fs.existsSync(
      path.join(directory, '.claude', 'scripts', 'conver', 'gen-license.cjs')
    )
  );
}

function readWorkspacePackagePaths(root) {
  const manifestPath = path.join(root, TREE_MANIFEST_FILE_NAME);
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Cannot read ${manifestPath}: ${reason}`);
  }

  const packages = manifest && manifest.workspace && manifest.workspace.packages;
  if (!Array.isArray(packages)) {
    throw new Error(
      `Cannot read ${manifestPath}: workspace.packages must be an array`
    );
  }

  return packages.map((entry, index) => {
    if (!entry || typeof entry.path !== 'string' || entry.path.trim() === '') {
      throw new Error(
        `Cannot read ${manifestPath}: workspace.packages[${index}].path must be a non-empty string`
      );
    }
    return entry.path;
  });
}

function isInsideDirectory(root, candidate) {
  const relative = path.relative(root, candidate);
  return (
    relative === '' ||
    (relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative))
  );
}

function resolvePackageDirectory(root, packagePath) {
  const resolved = path.resolve(root, packagePath);
  return isInsideDirectory(root, resolved) ? resolved : null;
}

function collectReadmeTargets(root) {
  const resolvedRoot = path.resolve(root);
  const targets = [
    {
      kind: 'workspace',
      directory: resolvedRoot,
      readmePath: path.join(resolvedRoot, README_FILE_NAME),
    },
  ];
  if (!detectConverWorkspace(resolvedRoot)) return targets;

  const seenDirectories = new Set([resolvedRoot]);
  for (const packagePath of readWorkspacePackagePaths(resolvedRoot)) {
    const directory = resolvePackageDirectory(resolvedRoot, packagePath);
    if (directory === null) {
      console.warn(`スキップ: ワークスペース外のパッケージパス: ${packagePath}`);
      continue;
    }
    if (seenDirectories.has(directory)) continue;
    if (!fs.existsSync(directory) || !fs.statSync(directory).isDirectory()) {
      console.warn(`スキップ: パッケージディレクトリが存在しません: ${directory}`);
      continue;
    }
    seenDirectories.add(directory);
    targets.push({
      kind: 'package',
      directory,
      readmePath: path.join(directory, README_FILE_NAME),
    });
  }
  return targets;
}

function toMarkdownHref(fromDirectory, targetPath) {
  const relative = path.relative(fromDirectory, targetPath).split(path.sep).join('/');
  return relative.startsWith('../') ? relative : `./${relative}`;
}

function buildLicenseLinks(root, readmeDirectory) {
  return {
    gifHref: toMarkdownHref(
      readmeDirectory,
      path.join(root, LICENSE_GIF_FILE_NAME)
    ),
    txtHref: toMarkdownHref(
      readmeDirectory,
      path.join(root, LICENSE_TXT_FILE_NAME)
    ),
  };
}

function upsertLicenseHeader(content, { gifHref, txtHref }) {
  const raw = String(content);
  const bom = raw.startsWith('\uFEFF') ? '\uFEFF' : '';
  const body = raw.slice(bom.length);
  const eol = body.includes('\r\n') ? '\r\n' : '\n';

  const expectedGifLine = `![${LICENSE_IMAGE_ALT}](${gifHref})`;
  const expectedTxtLine = `[${LICENSE_TXT_FILE_NAME}](${txtHref})`;
  const header = `${expectedGifLine}${eol}${eol}${expectedTxtLine}`;

  const gifRe = /^!\[[^\]]*\]\(\s*<?(?:\.{1,2}\/)*LICENSE\.gif>?\s*\)$/;
  const txtRe = /^\[[^\]]*\]\(\s*<?(?:\.{1,2}\/)*LICENSE\.txt>?\s*\)$/;

  const lineParts = body.match(/[^\r\n]*\r?\n|[^\r\n]+/g) || [];
  let idx = 0;
  while (idx < lineParts.length && lineParts[idx].trim() === '') {
    idx++;
  }

  const gifLines = [];
  const txtLines = [];
  let scan = idx;
  while (scan < lineParts.length) {
    const trimmed = lineParts[scan].trim();
    if (trimmed === '') {
      scan++;
      continue;
    }
    if (gifRe.test(trimmed)) {
      gifLines.push({ index: scan, line: trimmed });
      scan++;
      continue;
    }
    if (txtRe.test(trimmed)) {
      txtLines.push({ index: scan, line: trimmed });
      scan++;
      continue;
    }
    break;
  }

  const hasExactHeader =
    idx === 0 &&
    gifLines.length === 1 &&
    txtLines.length === 1 &&
    gifLines[0].line === expectedGifLine &&
    txtLines[0].line === expectedTxtLine &&
    gifLines[0].index < txtLines[0].index;
  if (hasExactHeader) {
    return { content: raw, changed: false };
  }

  const hasExistingHeader = gifLines.length > 0 || txtLines.length > 0;
  const restIdx = hasExistingHeader ? scan : idx;
  const rest = lineParts.slice(restIdx).join('');
  const updated = rest
    ? `${bom}${header}${eol}${eol}${rest}`
    : `${bom}${header}${eol}`;

  return { content: updated, changed: true };
}

function checkLicenseHeaderAtTop(content, { gifHref, txtHref }) {
  const raw = String(content);
  const body = raw.startsWith('\uFEFF') ? raw.slice(1) : raw;
  const lines = body.split(/\r?\n/);
  const expectedGifLine = `![${LICENSE_IMAGE_ALT}](${gifHref})`;
  const expectedTxtLine = `[${LICENSE_TXT_FILE_NAME}](${txtHref})`;
  return (
    lines[0] === expectedGifLine &&
    lines[1] === '' &&
    lines[2] === expectedTxtLine
  );
}

function licenseHeaderStatus(readmePath, content, options = {}) {
  const resolvedReadme = path.resolve(readmePath);
  const readmeDirectory = path.dirname(resolvedReadme);
  const licenseRoot = options.licenseRoot
    ? path.resolve(options.licenseRoot)
    : findLicenseRoot(readmeDirectory);
  if (licenseRoot === null) {
    return {
      ok: false,
      reason: 'conver license root not found in ancestors',
      root: null,
    };
  }
  const links = buildLicenseLinks(licenseRoot, readmeDirectory);
  const assetsPresent =
    fs.existsSync(path.join(licenseRoot, LICENSE_GIF_FILE_NAME)) &&
    fs.existsSync(path.join(licenseRoot, LICENSE_TXT_FILE_NAME));
  const headerPresent = checkLicenseHeaderAtTop(content, links);
  const ok = assetsPresent && headerPresent;
  let reason = null;
  if (!assetsPresent) reason = 'license artifacts are missing';
  else if (!headerPresent) reason = 'license header is missing or not at the top';
  return {
    ok,
    reason,
    root: licenseRoot,
    ...links,
  };
}

function stampLicenseOnReadme(readmePath, content, options = {}) {
  const resolvedReadme = path.resolve(readmePath);
  const readmeDirectory = path.dirname(resolvedReadme);
  const licenseRoot = options.licenseRoot
    ? path.resolve(options.licenseRoot)
    : findLicenseRoot(readmeDirectory);
  if (licenseRoot === null) {
    throw new Error(
      `Cannot determine license root for ${resolvedReadme}: no ${TREE_MANIFEST_FILE_NAME} or conver harness found in its ancestors`
    );
  }

  ensureLicenseArtifacts(licenseRoot);
  const links = buildLicenseLinks(licenseRoot, readmeDirectory);
  const next = upsertLicenseHeader(content, links).content;
  if (!checkLicenseHeaderAtTop(next, links)) {
    throw new Error(
      `Failed to place the license header at the top of ${resolvedReadme}`
    );
  }
  return next;
}

function updateReadme(
  readmePath,
  links = {
    gifHref: `./${LICENSE_GIF_FILE_NAME}`,
    txtHref: `./${LICENSE_TXT_FILE_NAME}`,
  }
) {
  if (!fs.existsSync(readmePath)) {
    const { content } = upsertLicenseHeader('', links);
    fs.writeFileSync(readmePath, content, 'utf8');
    console.log(`作成完了: ${readmePath}`);
    return;
  }

  const raw = fs.readFileSync(readmePath, 'utf8');
  const result = upsertLicenseHeader(raw, links);
  if (!result.changed) {
    console.log(`更新不要: ${readmePath}（最上部に LICENSE.gif と LICENSE.txt が設置済み）`);
    return;
  }

  fs.writeFileSync(readmePath, result.content, 'utf8');
  console.log(`更新完了: ${readmePath}`);
}

function updateWorkspaceReadmes(root) {
  const resolvedRoot = path.resolve(root);
  const targets = collectReadmeTargets(resolvedRoot);
  for (const target of targets) {
    const links = buildLicenseLinks(resolvedRoot, target.directory);
    updateReadme(target.readmePath, links);
  }
  return targets.map((target) => target.readmePath);
}

// ==================== メイン処理 ====================
function generateLicenseArtifacts(root) {
  initializeRenderingDependencies();
  const fontInfo = setupFontFamily();
  const { fontFamily } = fontInfo;
  const isBoldRequest = CONFIG.fontWeight === 'bold' || Number(CONFIG.fontWeight) >= 600;
  const autoFauxBold =
    CONFIG.fauxBoldWidth === null && isBoldRequest
      ? detectNeedsFauxBold(fontFamily, fontInfo, CONFIG.fontWeight)
      : false;

  const rawLines = NOTICE_TEXT.split('\n');

  // 計測用ダミーキャンバス
  const measureCanvas = createCanvas(16, 16);
  const measureCtx = measureCanvas.getContext('2d');

  const maxTextWidth = CONFIG.width - CONFIG.borderWidth * 2 - CONFIG.paddingX * 2;
  const preliminaryStroke =
    typeof CONFIG.fauxBoldWidth === 'number' && CONFIG.fauxBoldWidth > 0
      ? CONFIG.fauxBoldWidth
      : autoFauxBold
        ? Math.max(0.5, CONFIG.maxFontSize * 0.04)
        : 0;

  const fit = selectOptimalFontSize(
    measureCtx,
    rawLines,
    fontFamily,
    CONFIG.fontWeight,
    maxTextWidth - preliminaryStroke,
    CONFIG.minFontSize,
    CONFIG.maxFontSize
  );

  const fauxBoldWidth =
    typeof CONFIG.fauxBoldWidth === 'number' && CONFIG.fauxBoldWidth > 0
      ? CONFIG.fauxBoldWidth
      : autoFauxBold
        ? Math.max(0.5, fit.fontSize * 0.04)
        : 0;

  measureCtx.font = buildFontString(fit.fontSize, fontFamily, CONFIG.fontWeight);
  const lines = fit.wrapped
    ? wrapLines(measureCtx, rawLines, maxTextWidth - fauxBoldWidth)
    : rawLines;
  const finalMaxLineWidth = measureMaxWidth(measureCtx, lines);

  const lineHeight = Math.round(fit.fontSize * CONFIG.lineHeightRatio);
  const emptyLineHeight = Math.round(lineHeight * CONFIG.emptyLineHeightRatio);

  let contentHeight = 0;
  for (const line of lines) {
    contentHeight += line.length === 0 ? emptyLineHeight : lineHeight;
  }

  const canvasWidth = CONFIG.width;
  const canvasHeight = contentHeight + CONFIG.paddingY * 2 + CONFIG.borderWidth * 2;

  // 左揃え（インデント維持）のまま文書ブロックを左右中央に配置
  const minX = CONFIG.borderWidth + CONFIG.paddingX;
  const textStartX = Math.max(
    minX,
    Math.floor((canvasWidth - (finalMaxLineWidth + fauxBoldWidth)) / 2)
  );

  console.log(`レイアウト計算完了:`);
  console.log(
    `  フォントサイズ : ${fit.fontSize}px (太さ: ${CONFIG.fontWeight} / 行間: ${lineHeight}px / 空行: ${emptyLineHeight}px)`
  );
  console.log(
    `  太字方式       : ${fauxBoldWidth > 0 ? `疑似太字 (stroke: ${fauxBoldWidth.toFixed(2)}px)` : '実フォント太字'}`
  );
  console.log(`  最大行幅       : ${finalMaxLineWidth.toFixed(1)}px / 描画上限: ${maxTextWidth}px`);
  console.log(`  総行数         : ${lines.length}行`);
  console.log(`  画像サイズ     : ${canvasWidth} x ${canvasHeight} px (赤枠: ${CONFIG.borderWidth}px)`);

  // 本描画
  const canvas = createCanvas(canvasWidth, canvasHeight);
  const ctx = canvas.getContext('2d');

  // 白背景で全面塗りつぶし
  ctx.fillStyle = CONFIG.backgroundColor;
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  // 太い赤枠を正確に 5px で描画
  const b = CONFIG.borderWidth;
  ctx.fillStyle = CONFIG.borderColor;
  ctx.fillRect(0, 0, canvasWidth, b);
  ctx.fillRect(0, canvasHeight - b, canvasWidth, b);
  ctx.fillRect(0, 0, b, canvasHeight);
  ctx.fillRect(canvasWidth - b, 0, b, canvasHeight);

  // 本文描画（太字・赤字）
  ctx.font = buildFontString(fit.fontSize, fontFamily, CONFIG.fontWeight);
  ctx.fillStyle = CONFIG.textColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  if (fauxBoldWidth > 0) {
    ctx.strokeStyle = CONFIG.textColor;
    ctx.lineWidth = fauxBoldWidth;
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
  }

  let y = CONFIG.borderWidth + CONFIG.paddingY;
  for (const line of lines) {
    if (line.length === 0) {
      y += emptyLineHeight;
      continue;
    }
    if (fauxBoldWidth > 0) {
      ctx.strokeText(line, textStartX, y);
    }
    ctx.fillText(line, textStartX, y);
    y += lineHeight;
  }

  // 1. root/LICENSE.gif を出力
  const resolvedRoot = path.resolve(root);
  const gifPath = path.join(resolvedRoot, LICENSE_GIF_FILE_NAME);
  const txtPath = path.join(resolvedRoot, LICENSE_TXT_FILE_NAME);
  const rgba = ctx.getImageData(0, 0, canvasWidth, canvasHeight).data;
  const gifBuffer = encodeRgbaToGif(rgba, canvasWidth, canvasHeight, CONFIG);
  fs.writeFileSync(gifPath, gifBuffer);
  console.log(`生成完了: ${gifPath} (${(gifBuffer.length / 1024).toFixed(1)} KB)`);

  // 2. root/LICENSE.txt を出力
  fs.writeFileSync(txtPath, `${NOTICE_TEXT}\n`, 'utf8');
  console.log(`生成完了: ${txtPath}`);

  return { gifPath, txtPath };
}

function hasGifSignature(filePath) {
  let descriptor;
  try {
    if (!fs.statSync(filePath).isFile() || fs.statSync(filePath).size < 6) {
      return false;
    }
    const header = Buffer.alloc(6);
    descriptor = fs.openSync(filePath, 'r');
    const bytesRead = fs.readSync(descriptor, header, 0, 6, 0);
    if (bytesRead !== 6) return false;
    const signature = header.toString('ascii');
    return signature === 'GIF87a' || signature === 'GIF89a';
  } catch {
    return false;
  } finally {
    if (descriptor !== undefined) fs.closeSync(descriptor);
  }
}

function hasCurrentNoticeText(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8') === `${NOTICE_TEXT}\n`;
  } catch {
    return false;
  }
}

function ensureLicenseArtifacts(root) {
  const resolvedRoot = path.resolve(root);
  const gifPath = path.join(resolvedRoot, LICENSE_GIF_FILE_NAME);
  const txtPath = path.join(resolvedRoot, LICENSE_TXT_FILE_NAME);
  if (hasGifSignature(gifPath) && hasCurrentNoticeText(txtPath)) {
    return { generated: false, gifPath, txtPath };
  }
  generateLicenseArtifacts(resolvedRoot);
  return { generated: true, gifPath, txtPath };
}

function main() {
  generateLicenseArtifacts(PARENT_DIR);
  // workspace root と全パッケージの README.md 最上部に画像とリンクを自動設置
  updateWorkspaceReadmes(PARENT_DIR);
}

module.exports = {
  NOTICE_TEXT,
  buildLicenseLinks,
  checkLicenseHeaderAtTop,
  collectReadmeTargets,
  detectConverWorkspace,
  ensureLicenseArtifacts,
  findLicenseRoot,
  generateLicenseArtifacts,
  licenseHeaderStatus,
  stampLicenseOnReadme,
  upsertLicenseHeader,
  updateReadme,
  updateWorkspaceReadmes,
};

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
