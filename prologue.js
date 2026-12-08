// =====================================================================
// prologue.js — 序章狀態機（12/8 Gemini 規格，總製作人與 GPT 確認）
// ---------------------------------------------------------------------
// 什麼時候播：只有在存檔選擇畫面「開新遊戲」（選空存檔、或重新開始覆蓋存檔）時播；繼續遊戲照舊。
//   存檔槽在序章開始前就由 startNewGameInSlot() 選好、保存在 saveSystemState，序章結束才真正開始遊戲。
// 六個階段：
//   1. PRELUDE_TEXT     前傳引子：星空字幕分頁（3 頁）→ 淡出
//   2. PLAYABLE_HOME    星夜之約：可操作小地圖（約 20 格），走到奶奶 Evida 身邊自動坐下 → 對話 → 轉暗
//   3. INVASION_COMIC   侵略爆發：全螢幕漫畫分頁（2 頁）
//   4. PLAYABLE_FOREST  深林逃亡：可操作小地圖（約 45 格），後方追兵逼近；被追到就從森林開頭重來（不扣命）；
//                       跑進盡頭山洞 → 下一段
//   5. AWAKENING_COMIC  祭壇覺醒：全螢幕漫畫分頁（4 頁）
//   6. TITLE_LOGO       標題 logo（沿用星火匯聚動畫），按下開始 → 正式進入 World 1-1
// 全程右上角「跳過 ▶▶」（TITLE_LOGO 除外）：結束序章、清掉序章狀態，進 TITLE_LOGO。正常看完與跳過結果一樣。
// 可操作段落：隱藏 HUD（血條、分數、計時）、禁止攻擊、不倒數；M／O／C／R 等按鍵不作用；ESC 等同跳過。
// 序章結束：resetProgressToDefaults() 把生命、分數、能力、關卡進度全部清回新遊戲預設（存檔槽保留），
//   再由大地圖的 1-1 正常進關（startLevel 重設地圖、敵人、計時）。
//
// 目前是佔位版：純色背景＋佔位文字＋佔位地圖（總製作人之後提供正式地圖、插畫、黑髮小艾莉亞圖）。
//
// 掛載點：ui_startup.js（開新遊戲改呼叫 startPrologue）、sketch.js（draw() 畫序章畫面／覆蓋層、隱藏計時、
//   鎖住輸入）、level_flow.js（startLevel 世界 1 第 90、91 關載入序章地圖）、input.js（按鍵、點擊、禁止攻擊）、
//   ui_hud.js（序章中不畫 HUD）、player.js（序章中死亡改成重來這一段）
// =====================================================================

const PROLOGUE_HOME_LEVEL = 90;     // 序章地圖用的內部關卡編號（世界 1）
const PROLOGUE_FOREST_LEVEL = 91;
const PROLOGUE_FADE_MS = 600;
const PROLOGUE_CHASER_DELAY_MS = 1500;   // 森林開始後多久追兵開始追
const PROLOGUE_CHASER_SPEED = 3.3;       // 主角走路每幀 4px
const PROLOGUE_CHASER_CATCHUP = 4.6;     // 離主角太遠（10 格以上）時加速，保持壓迫感
const PROLOGUE_CAUGHT_MS = 1100;         // 被追到後停多久重來

// ---- 佔位文字（之後替換）----
const PROLOGUE_PRELUDE_PAGES = [
  "（前傳引子 1／3：佔位文字）很久很久以前，星火核心守護著這片大地……",
  "（前傳引子 2／3：佔位文字）邊境小鎮裡，黑髮少女艾莉亞和奶奶 Evida 一起生活。",
  "（前傳引子 3／3：佔位文字）那一夜，星空格外明亮。"
];
const PROLOGUE_INVASION_PAGES = [
  "【漫畫 1／2・佔位】星海統治者的艦隊襲擊小鎮",
  "【漫畫 2／2・佔位】星火核心被擊碎"
];
const PROLOGUE_AWAKENING_PAGES = [
  "【漫畫 1／4・佔位】山洞裡祈禱，開啟時間靜止的密室",
  "【漫畫 2／4・佔位】發現粉筆、古代祭司服與古書",
  "【漫畫 3／4・佔位】站上粉筆魔法陣念出誓言，光芒托舉變身",
  "【漫畫 4／4・佔位】橘金漸層長髮、祭司服、星火燈籠，推開石門"
];
const PROLOGUE_HOME_DIALOG = [
  { who: "奶奶 Evida", text: "（佔位對話）艾莉亞，過來坐吧，今晚的星星好亮。" },
  { who: "艾莉亞", text: "（佔位對話）奶奶，星星為什麼會發光呀？" },
  { who: "奶奶 Evida", text: "（佔位對話）因為星火核心在守護我們喔。" }
];
const PROLOGUE_COMIC_COLORS = ["#3B1F2B", "#2B2440", "#1F3B36", "#3B2F1F"];

// ---- 佔位地圖（只驗證流程、碰撞、操作、觸發點；正式地圖由總製作人設計）----
//   家園：40 格寬，奶奶坐在第 34 欄（12/8 總製作人實機：加長，畫面才不會缺一塊）
//   森林：80 格寬，中間三個小台階測試跳躍，第 76 欄起是山洞
function buildPrologueMap(cols, steps) {
  let rows = [];
  for (let r = 0; r < 15; r++) {
    let s = "";
    for (let c = 0; c < cols; c++) {
      let ch = " ";
      if (r >= 13 || c === 0 || c === cols - 1) ch = "G";
      for (let st of steps) if (c >= st.c0 && c <= st.c1 && r >= 13 - st.h) ch = "G";
      s += ch;
    }
    rows.push(s);
  }
  return rows;
}
const MAP_PROLOGUE_HOME = buildPrologueMap(40, []);
const MAP_PROLOGUE_FOREST = buildPrologueMap(80, [{ c0: 20, c1: 21, h: 1 }, { c0: 38, c1: 40, h: 2 }, { c0: 56, c1: 57, h: 1 }]);
const PROLOGUE_GRANDMA_COL = 34;
const PROLOGUE_CAVE_COL = 76;

let prologue = { active: false };

function isPrologueActive() { return !!prologue.active; }
function isProloguePlayableStage() { return prologue.active && (prologue.stage === "PLAYABLE_HOME" || prologue.stage === "PLAYABLE_FOREST"); }
function isPrologueMapLevel() { return prologue.active && currentWorld === 1 && (currentLevel === PROLOGUE_HOME_LEVEL || currentLevel === PROLOGUE_FOREST_LEVEL); }

// 可操作段落中，這些時候不能動：坐下對話、被追到、淡出入
function isPrologueInputLocked() {
  if (!isProloguePlayableStage()) return false;
  return !!(prologue.dialog || prologue.sitting || prologue.caughtT0 || (prologue.fade && prologue.fade.dir === "out"));
}

// ---------------------------------------------------------------------
// 開始、切換階段、結束
// ---------------------------------------------------------------------
// 由 ui_startup.js 在開新遊戲（存檔槽已選好）時呼叫
function startPrologue() {
  prologue = { active: true, stage: null, page: 0, t0: millis(), fade: null };
  if (typeof startupState !== "undefined") { startupState.dialog = null; startupState.showHelp = false; }
  goPrologueStage("PRELUDE_TEXT");
}

function goPrologueStage(stage) {
  prologue.stage = stage;
  prologue.page = 0;
  prologue.t0 = millis();
  prologue.dialog = null;
  prologue.sitting = false;
  prologue.caughtT0 = null;
  prologue.chaser = null;
  if (stage === "PLAYABLE_HOME") loadPrologueSegment(PROLOGUE_HOME_LEVEL);
  else if (stage === "PLAYABLE_FOREST") loadPrologueSegment(PROLOGUE_FOREST_LEVEL);
  else { clearPrologueGameplay(); gameState = "PROLOGUE"; }
  prologue.fade = { dir: "in", t0: millis() };
}

// 淡出後切到下一個階段
function fadeToPrologueStage(stage) {
  if (prologue.fade && prologue.fade.dir === "out") return;
  prologue.fade = { dir: "out", t0: millis(), next: stage };
}

// 載入可操作段落（startLevel 會重設地圖、敵人、計時器、主角位置等）
function loadPrologueSegment(levelNum) {
  powerLevel = 1; powerType = "mushroom"; reservedItem = null; activeCharacterId = 0;   // 黑髮小艾莉亞（目前先用小艾莉亞的圖）
  currentWorld = 1;
  startLevel(levelNum, false, true);
  gameState = "PLAYING";   // 不顯示「World x-x」關卡開頭
  invincibleTimer = 0; starTimer = 0; isCrouching = false; facingDirection = 1;
  levelTimer = 999;
  if (levelNum === PROLOGUE_FOREST_LEVEL) prologue.chaser = { x: characterX - 7 * TILE_SIZE, t0: millis() };
}

// startLevel() 世界 1 第 90、91 關呼叫
function loadPrologueMap(levelNum) {
  is1_2Intro = false;
  loadLevelMap(levelNum === PROLOGUE_HOME_LEVEL ? MAP_PROLOGUE_HOME : MAP_PROLOGUE_FOREST);
}

// 清掉序章遊玩中留下的東西（跳過、離開可操作段落時）
function clearPrologueGameplay() {
  enemies = []; playerFireballs = []; floatingTexts = []; movingPlatforms = [];
  if (typeof cactusNeedles !== "undefined") cactusNeedles = [];
  isCrouching = false; isAttacking = false; velocityY = 0; knockbackVX = 0;
  if (typeof touchControls !== "undefined") { touchControls.left = touchControls.right = touchControls.down = touchControls.jump = touchControls.fire = false; }
}

// 跳過：結束序章、清掉序章狀態，進 TITLE_LOGO
function skipPrologue() {
  if (!prologue.active || prologue.stage === "TITLE_LOGO") return;
  playSFX("mapMove");
  goPrologueStage("TITLE_LOGO");
}

// TITLE_LOGO 按下開始：恢復正常遊戲狀態，進 World 1-1
function finishPrologue() {
  clearPrologueGameplay();
  prologue = { active: false };
  resetProgressToDefaults();   // 生命、分數、能力、關卡進度清回新遊戲預設（存檔槽保留）
  if (typeof resetAllCheckpoints === "function") resetAllCheckpoints();
  currentWorld = 1;
  selectedMapNode = "1-1";
  if (typeof mapAvatarAtId !== "undefined") mapAvatarAtId = null;
  levelTimer = 400;
  // 跟原本「開新遊戲進大地圖會自動存一次」一樣：先把新遊戲寫進選好的存檔槽（無存檔模式、唯讀槽不寫）
  let slot = saveSystemState.currentSlot;
  if (slot && typeof canWriteSaveSlot === "function" && canWriteSaveSlot(slot) && !saveSystemState.disabledReason) saveGameToSlot(slot, "new_game");
  gameState = "WORLD_MAP";
  playSFX("powerup");
  enterSelectedMapNode();   // 跟從大地圖進 1-1 一樣（startLevel 會重設地圖、敵人、計時）
}

// 序章中死亡（正常不會發生）：不扣命，重來這一段
function handlePrologueDeath() {
  if (!isProloguePlayableStage()) return false;
  goPrologueStage(prologue.stage);
  return true;
}

// ---------------------------------------------------------------------
// 每幀：可操作段落的觸發點、追兵（由 drawPrologueOverlay 呼叫）
// ---------------------------------------------------------------------
function updateProloguePlayable() {
  if (gameState !== "PLAYING" || !isProloguePlayableStage()) return;
  if (prologue.stage === "PLAYABLE_HOME") {
    if (!prologue.sitting && characterX >= (PROLOGUE_GRANDMA_COL - 1.2) * TILE_SIZE) {
      prologue.sitting = true;   // 走到奶奶身邊：自動坐下、開始對話
      characterX = (PROLOGUE_GRANDMA_COL - 1.2) * TILE_SIZE; facingDirection = 1;
      prologue.dialog = { lines: PROLOGUE_HOME_DIALOG, i: 0, t0: millis() };
    }
    return;
  }
  // 森林
  let ch = prologue.chaser;
  if (prologue.caughtT0) {
    if (millis() - prologue.caughtT0 >= PROLOGUE_CAUGHT_MS) goPrologueStage("PLAYABLE_FOREST");   // 從森林開頭重來（不扣命）
    return;
  }
  if (characterX >= PROLOGUE_CAVE_COL * TILE_SIZE) { fadeToPrologueStage("AWAKENING_COMIC"); return; }
  if (ch && millis() - ch.t0 >= PROLOGUE_CHASER_DELAY_MS && !(prologue.fade && prologue.fade.dir === "out")) {
    let gap = characterX - ch.x;
    ch.x += (gap > 10 * TILE_SIZE) ? PROLOGUE_CHASER_CATCHUP : PROLOGUE_CHASER_SPEED;
    if (ch.x + 30 >= characterX - 12) { prologue.caughtT0 = millis(); playSFX("stomp"); }
  }
}

function advancePrologueDialog() {
  let d = prologue.dialog;
  if (!d || millis() - d.t0 < 250) return;
  d.i++; d.t0 = millis();
  playSFX("mapMove");
  if (d.i >= d.lines.length) { prologue.dialog = null; fadeToPrologueStage("INVASION_COMIC"); }
}

function getProloguePages() {
  if (prologue.stage === "PRELUDE_TEXT") return PROLOGUE_PRELUDE_PAGES;
  if (prologue.stage === "INVASION_COMIC") return PROLOGUE_INVASION_PAGES;
  if (prologue.stage === "AWAKENING_COMIC") return PROLOGUE_AWAKENING_PAGES;
  return null;
}
function advanceProloguePage() {
  let pages = getProloguePages();
  if (!pages || (prologue.fade && prologue.fade.dir === "out") || millis() - prologue.t0 < 250) return;
  if (prologue.page < pages.length - 1) { prologue.page++; prologue.t0 = millis(); playSFX("mapMove"); return; }
  let next = { PRELUDE_TEXT: "PLAYABLE_HOME", INVASION_COMIC: "PLAYABLE_FOREST", AWAKENING_COMIC: "TITLE_LOGO" }[prologue.stage];
  fadeToPrologueStage(next);
}

// ---------------------------------------------------------------------
// 輸入（input.js）
// ---------------------------------------------------------------------
const PROLOGUE_BLOCKED_KEYS = "oOmMcCrRbBiIfF";
function handlePrologueKey() {
  if (!prologue.active) return false;
  if (prologue.stage === "TITLE_LOGO") { handlePrologueLogoPress(); return true; }
  if (keyCode === ESCAPE) { skipPrologue(); return true; }
  if (gameState === "PROLOGUE") { advanceProloguePage(); return true; }   // 字幕、漫畫：任意鍵換頁
  if (prologue.dialog) { advancePrologueDialog(); return true; }
  if (isPrologueInputLocked()) return true;
  if (PROLOGUE_BLOCKED_KEYS.includes(key)) return true;   // 設定、大地圖、圖鑑、R 重來、道具、攻擊：序章中不作用
  return false;   // 移動、跳躍照常
}
function handleProloguePointer(px, py) {
  if (!prologue.active) return false;
  if (prologue.stage === "TITLE_LOGO") { handlePrologueLogoPress(); return true; }
  let r = getIntroSkipButtonRect();
  if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) { skipPrologue(); return true; }
  if (gameState === "PROLOGUE") { advanceProloguePage(); return true; }
  if (prologue.dialog) { advancePrologueDialog(); return true; }
  return true;   // 可操作段落：HUD 按鈕都不作用（手機十字鍵、跳躍另外讀取，不經過這裡）
}
function handlePrologueLogoPress() {
  let t = millis() - prologue.t0;
  if (t < INTRO_LOGO_MS) { prologue.t0 = millis() - INTRO_LOGO_MS; return; }   // 動畫中按一下：直接跳到結尾
  if (t < INTRO_LOGO_MS + 300) return;
  finishPrologue();
}

// ---------------------------------------------------------------------
// 畫面
// ---------------------------------------------------------------------
// sketch.js 的 applySkyBackground()：序章地圖的背景
function drawPrologueSky() {
  if (currentLevel === PROLOGUE_HOME_LEVEL) { background("#0B1230"); if (typeof drawStarField === "function") drawStarField(0.9); }
  else background("#1A2A22");
}

// gameState === "PROLOGUE"（字幕、漫畫、標題 logo）
function drawPrologueScreen() {
  let pages = getProloguePages();
  if (prologue.stage === "TITLE_LOGO") {
    let t = millis() - prologue.t0;
    background("#070A14");
    drawIntroRebirth(Math.min(t, INTRO_LOGO_MS));
    if (t >= INTRO_LOGO_MS) {
      push(); textAlign(CENTER, CENTER); textStyle(BOLD); textSize(min(26, width * 0.05));
      fill(255, 230, 160, 140 + 115 * Math.abs(Math.sin(millis() * 0.004)));
      text(controlMode === "MOBILE" ? "點擊畫面開始" : "按任意鍵開始", width / 2, height * 0.84);
      pop();
    }
    drawPrologueFade();
    return;
  }
  if (prologue.stage === "PRELUDE_TEXT") {
    background("#070A14");
    if (typeof drawStarField === "function") drawStarField(0.6);
  } else {
    background(PROLOGUE_COMIC_COLORS[prologue.page % PROLOGUE_COMIC_COLORS.length]);
    push(); noFill(); stroke(255, 255, 255, 60); strokeWeight(3); rect(width * 0.06, height * 0.08, width * 0.88, height * 0.72, 10); pop();   // 插畫框（佔位）
  }
  let a = constrain((millis() - prologue.t0) / 450, 0, 1);
  push();
  textAlign(CENTER, CENTER); textSize(min(24, width * 0.045)); fill(240, 240, 250, 255 * a);
  let lines = (typeof wrapCjkLines === "function") ? wrapCjkLines(pages[prologue.page], min(width * 0.8, 560)) : [pages[prologue.page]];
  let lh = min(24, width * 0.045) * 1.6, y0 = height * 0.44 - (lines.length - 1) * lh / 2;
  lines.forEach((ln, i) => text(ln, width / 2, y0 + i * lh));
  textSize(min(15, width * 0.034)); fill(200, 210, 230, 120 + 100 * Math.abs(Math.sin(millis() * 0.004)));
  text(`${prologue.page + 1} / ${pages.length}　　` + (controlMode === "MOBILE" ? "點擊畫面繼續 ▶" : "點擊或按任意鍵繼續 ▶"), width / 2, height - 30);
  pop();
  startupButton(getIntroSkipButtonRect(), "跳過 ▶▶", { size: 15 });
  drawPrologueFade();
}

// 可操作段落：drawGameFrame() 之後由 sketch.js 呼叫（螢幕座標）
function drawPrologueOverlay() {
  updateProloguePlayable();
  if (!isProloguePlayableStage()) { drawPrologueFade(); return; }
  let z = getEffectiveViewZoom();
  const S = (wx, wy) => [(wx - cameraX) * z, (wy - cameraY) * z];
  let groundY = 13 * TILE_SIZE;
  push(); noStroke();
  if (prologue.stage === "PLAYABLE_HOME") {
    // 奶奶 Evida（佔位）：坐在長椅上
    let [bx, by] = S(PROLOGUE_GRANDMA_COL * TILE_SIZE, groundY);
    fill("#6B4A2E"); rect(bx - 40 * z, by - 22 * z, 80 * z, 8 * z); rect(bx - 34 * z, by - 14 * z, 6 * z, 14 * z); rect(bx + 28 * z, by - 14 * z, 6 * z, 14 * z);
    fill("#7C5CBF"); rect(bx - 2 * z, by - 52 * z, 26 * z, 32 * z, 6 * z);
    fill("#F2D2B6"); circle(bx + 11 * z, by - 62 * z, 20 * z);
    fill("#D8D8E0"); circle(bx + 13 * z, by - 72 * z, 12 * z); arc(bx + 11 * z, by - 64 * z, 22 * z, 18 * z, PI, TWO_PI);
    fill(255); textAlign(CENTER, BOTTOM); textSize(12); text("奶奶 Evida（佔位）", bx + 10 * z, by - 82 * z);
    if (!prologue.sitting) { fill(255, 230, 160, 160 + 90 * Math.sin(millis() * 0.006)); textSize(14); text("→ 走到奶奶身邊", bx - 80 * z, by - 110 * z); }
  } else {
    // 山洞（佔位）
    let [cx, cy] = S(PROLOGUE_CAVE_COL * TILE_SIZE, groundY);
    fill("#2E2A26"); rect(cx, cy - 140 * z, 160 * z, 140 * z, 60 * z, 60 * z, 0, 0);
    fill("#0A0807"); rect(cx + 24 * z, cy - 100 * z, 90 * z, 100 * z, 45 * z, 45 * z, 0, 0);
    fill(255); textAlign(CENTER, BOTTOM); textSize(12); text("山洞（佔位）", cx + 70 * z, cy - 146 * z);
    // 追兵（佔位）：黑霧牆＋紅眼
    let ch = prologue.chaser;
    if (ch) {
      let [hx] = S(ch.x, 0);
      // 追兵走過的地方整片黑壓壓（12/8 總製作人實機）：左邊全暗，交界處漸層
      fill(6, 4, 12, 235); rect(0, 0, Math.max(0, hx - 200 * z), height);
      for (let k = 0; k < 6; k++) { fill(10, 6, 20, 70 + k * 25); rect(hx - (200 - k * 30) * z, 0, (200 - k * 30) * z + 20 * z, height); }
      fill(255, 40, 40, 200 + 55 * Math.sin(millis() * 0.02));
      for (let k = 0; k < 3; k++) { let ey = height * (0.3 + k * 0.2); ellipse(hx - 6 * z, ey, 14 * z, 6 * z); ellipse(hx + 10 * z, ey, 14 * z, 6 * z); }
      fill(255); textAlign(CENTER, TOP); textSize(12); text("追兵（佔位）", hx - 40 * z, 12);
      if (millis() - ch.t0 < PROLOGUE_CHASER_DELAY_MS + 1500 && !prologue.caughtT0) { fill(255, 230, 160); textSize(18); textAlign(CENTER, CENTER); text("快逃！往右跑進山洞！", width / 2, height * 0.25); }
    }
    if (prologue.caughtT0) {
      fill(0, 0, 0, 150); rect(0, 0, width, height);
      fill(255, 120, 120); textAlign(CENTER, CENTER); textStyle(BOLD); textSize(min(30, width * 0.06)); text("被追上了！重新開始", width / 2, height / 2);
    }
  }
  pop();
  if (prologue.dialog) drawPrologueDialogBox();
  startupButton(getIntroSkipButtonRect(), "跳過 ▶▶", { size: 15 });
  drawPrologueFade();
}

function drawPrologueDialogBox() {
  let d = prologue.dialog, L = d.lines[Math.min(d.i, d.lines.length - 1)];
  let bw = min(760, width * 0.9), bh = min(130, height * 0.26), bx = width / 2 - bw / 2, by = height - bh - 24;
  push();
  stroke("#FFD166"); strokeWeight(4); fill(20, 28, 48, 235); rect(bx, by, bw, bh, 14);
  noStroke(); textAlign(LEFT, TOP); textStyle(BOLD); fill("#FFD166"); textSize(min(20, bw * 0.03)); text(L.who, bx + 24, by + 14);
  textStyle(NORMAL); fill("#F1F5F9"); textSize(min(21, bw * 0.031)); text(L.text, bx + 24, by + 48, bw - 48, bh - 56);
  if ((millis() % 900) < 500) { fill("#FFD166"); textAlign(RIGHT, BOTTOM); textSize(14); text(controlMode === "MOBILE" ? "點一下繼續 ▼" : "按任意鍵繼續 ▼", bx + bw - 18, by + bh - 10); }
  pop();
}

// 淡入淡出（淡出結束時切到下一個階段）
function drawPrologueFade() {
  let f = prologue.fade;
  if (!f) return;
  let p = constrain((millis() - f.t0) / PROLOGUE_FADE_MS, 0, 1);
  let a = (f.dir === "out") ? p : 1 - p;
  push(); resetMatrix(); noStroke(); fill(0, 0, 0, 255 * a); rect(0, 0, width, height); pop();
  if (p >= 1) {
    if (f.dir === "out") { prologue.fade = null; goPrologueStage(f.next); }
    else prologue.fade = null;
  }
}
