// 色彩主題：依設定套用「跟隨瀏覽器」「淺色」「深色」，設定改變時所有開著的頁面即時更新。
//
// 做法：在網頁最外層的 <html> 加上 data-theme="dark" 之類的標記，實際顏色寫在 theme.css。

import { STORAGE_KEYS } from "./constants.js";
import { getDownloadSettings } from "./settings.js";

// 可以選擇的主題：跟隨瀏覽器、淺色、深色。
export const THEMES = ["system", "light", "dark"];

// 把主題套用到目前的頁面。「跟隨瀏覽器」時移除標記，由 theme.css 依瀏覽器自動判斷。
export function applyTheme(theme) {
  const root = document.documentElement;

  if (theme === "light" || theme === "dark") {
    root.dataset.theme = theme;
  } else {
    delete root.dataset.theme;
  }

  // 記住目前的主題，下次開啟頁面時由 theme-init.js 在繪製前先套用。
  try {
    localStorage.setItem("scc-theme", theme === "light" || theme === "dark" ? theme : "system");
  } catch (error) {
    // 無法儲存時不影響使用。
  }
}

// 每個頁面開啟時呼叫一次：套用目前設定，並在設定改變時跟著更新。
export async function initTheme() {
  try {
    const settings = await getDownloadSettings();
    applyTheme(settings.theme);
  } catch (error) {
    applyTheme("system");
  }

  // 任何頁面修改設定時，所有開著的頁面都會收到通知。
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[STORAGE_KEYS.downloadSettings]) {
      applyTheme(changes[STORAGE_KEYS.downloadSettings].newValue?.theme);
    }
  });
}
