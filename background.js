// 背景程式進入點：接收彈出視窗、編輯頁的訊息與快捷鍵，交給各截圖模式處理。
//
//   background/task.js     目前進行中的截圖工作與停止要求
//   background/common.js   共用工具（截圖、執行網頁腳本、進度與錯誤提示、開啟編輯頁）
//   background/single.js   單張截圖
//   background/stitch.js   長條截圖
//   background/pages.js    翻頁截圖
//   background/cleanup.js  暫存自動清除
//
// 【新手導讀】這是最適合開始看的檔案。
// 背景程式（Service Worker）在瀏覽器背後執行，沒有畫面；有事件發生（按快捷鍵、收到訊息）時才被叫醒。
// 整個流程：使用者按按鈕或快捷鍵 → 這裡判斷要做哪一種截圖 → 截圖存進暫存 → 開啟編輯頁顯示結果。
//
// 【看程式前先認識的語法】其他檔案也會一直用到：
//   import { a } from "檔案"   從別的檔案借用 a；對方要先用 export 公開它
//   const／let                 宣告變數；const 之後不能改指向別的值，let 可以
//   async／await               await 表示「等這件事做完再往下走」，寫在 async 函式裡
//   (x) => ...                 箭頭函式，function 的簡短寫法，常用來「交給別人之後再執行」
//   a?.b                       a 不存在（null 或 undefined）時得到 undefined，不會出錯
//   a ?? b                     a 是 null 或 undefined 時改用 b
//   { ...a, x: 1 }             複製 a 的所有內容，再把 x 設為 1
//   `文字 ${變數}`             把變數的值放進文字裡
//   try／catch／finally        try 出錯時跳到 catch；不論成功失敗，最後都會執行 finally
//   throw new Error("...")     主動回報錯誤，由外層的 catch 接住

import { MESSAGES } from "./lib/constants.js";
import { clearLeftovers, handleTabRemoved } from "./background/cleanup.js";
import { friendlyError, setProgress, showBadgeError } from "./background/common.js";
import { capturePages } from "./background/pages.js";
import { captureVisible } from "./background/single.js";
import { continueStitch, finishStitch, startStitch } from "./background/stitch.js";
import { getBusyTask, requestStop } from "./background/task.js";

// ---- 暫存自動清除 ----

// addListener（監聽）的意思是：「這件事發生時，請執行我給你的函式」。
// 分頁被關閉時執行。
chrome.tabs.onRemoved.addListener(handleTabRemoved);

// 瀏覽器啟動時執行。
chrome.runtime.onStartup.addListener(clearLeftovers);

// 擴充功能安裝或更新時執行。
chrome.runtime.onInstalled.addListener((details) => {
  // 更新後暫存格式可能不同，清除舊版本的暫存。
  if (details.reason === "install" || details.reason === "update") {
    clearLeftovers();
  }
});

// ---- 停止截圖 ----

// 只是「舉手說要停」，真正停下來的是截圖迴圈：它每一輪都會檢查有沒有人要求停止。
async function stopCapture() {
  requestStop();
  await setProgress("正在停止，已擷取的部分會保留……", "■");
}

// ---- 快捷鍵 ----

// 使用者按下快捷鍵時執行。command 是 manifest.json 的 commands 裡取的名稱，tab 是目前的分頁。
chrome.commands.onCommand.addListener(async (command, tab) => {
  try {
    if (!tab?.id || tab.windowId == null) {
      throw new Error("找不到目前的分頁。");
    }

    // 長截圖或翻頁截圖進行中，再按一次同一個快捷鍵：停止並保留已擷取的部分。
    const busyTask = getBusyTask();

    if (
      (command === "capture-full" && busyTask === "stitch") ||
      (command === "capture-pages" && busyTask === "pages")
    ) {
      await stopCapture();
      return;
    }

    if (command === "capture-visible") {
      await captureVisible(tab);
    } else if (command === "capture-full") {
      await startStitch(tab.id, tab.windowId);
    } else if (command === "capture-pages") {
      await capturePages(tab);
    }
  } catch (error) {
    console.error("快捷鍵截圖失敗：", error);
    await showBadgeError(friendlyError(error, "截圖失敗。"));
  }
});

// ---- 訊息 ----

// 等工作（promise）做完後，把結果回覆給傳訊息的頁面：
//   成功 → { ok: true, ...結果 }；失敗 → { ok: false, error: 錯誤說明 }
// 最後的 return true 是 Chrome 的規定，表示「我稍後才會回覆，請先不要關閉通道」。
function respond(promise, sendResponse, fallbackMessage) {
  promise
    .then((result) => sendResponse({ ok: true, ...(result || {}) }))
    .catch((error) => {
      console.error(fallbackMessage, error);
      sendResponse({ ok: false, error: friendlyError(error, fallbackMessage) });
    });

  return true;
}

// 選單或編輯頁用 chrome.runtime.sendMessage() 傳訊息時執行。
// 依 message.type（訊息種類，定義在 lib/constants.js）決定要做什麼。
// 想新增功能時，在這裡多加一個 case 即可。
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message?.type) {
    case MESSAGES.captureVisible:
      return respond(
        chrome.tabs.get(message.tabId).then(captureVisible),
        sendResponse,
        "截圖失敗。"
      );

    case MESSAGES.capturePages:
      return respond(
        chrome.tabs.get(message.tabId).then(capturePages),
        sendResponse,
        "翻頁截圖失敗。"
      );

    case MESSAGES.startStitch:
      return respond(
        startStitch(message.tabId, message.windowId),
        sendResponse,
        "長圖擷取失敗。"
      );

    case MESSAGES.continueStitch:
      return respond(
        continueStitch(message.jobId, message.nextStartY),
        sendResponse,
        "繼續截圖失敗。"
      );

    case MESSAGES.stopCapture:
      return respond(Promise.resolve().then(stopCapture), sendResponse, "無法停止截圖。");

    case MESSAGES.getStatus:
      sendResponse({ ok: true, busyTask: getBusyTask() });
      return false;

    case MESSAGES.finishStitch:
      return respond(finishStitch(message.jobId), sendResponse, "清除暫存失敗。");

    default:
      return false;
  }
});
