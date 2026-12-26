// 設定頁（options.html）的程式：顯示目前的設定，使用者一修改就立刻儲存，不需要按儲存按鈕。
//
// 每個設定都是相同的做法：
//   1. 開啟頁面時，load() 讀取設定並填到畫面上
//   2. 使用者修改時（change 事件），呼叫 save() 儲存
//
// 想新增一個設定時：在 options.html 加上輸入欄位、在 lib/settings.js 加上預設值，
// 再到這裡的 load() 填入目前的值，並監聽它的 change 事件。

import { deleteHandle, getHandle, saveHandle } from "./lib/db.js";
import { FOLDER_HANDLE_KEY, sanitizeFolderPath } from "./lib/downloads.js";
import { DEFAULT_DOWNLOAD_SETTINGS, getDownloadSettings, updateDownloadSettings } from "./lib/settings.js";
import { applyTheme, initTheme } from "./lib/theme.js";

initTheme();

// 找到畫面上的元素。querySelector 找一個，querySelectorAll 找全部（例如一組單選按鈕）。
const modeInputs = document.querySelectorAll("input[name='mode']");
const subfolderInput = document.querySelector("#subfolderInput");
const saveAsInput = document.querySelector("#saveAsInput");
const perSiteInput = document.querySelector("#perSiteInput");
const folderName = document.querySelector("#folderName");
const pickFolderButton = document.querySelector("#pickFolderButton");
const clearFolderButton = document.querySelector("#clearFolderButton");
const shortcutList = document.querySelector("#shortcutList");
const shortcutsButton = document.querySelector("#shortcutsButton");
const status = document.querySelector("#status");
const formatInputs = document.querySelectorAll("input[name='format']");
const themeInputs = document.querySelectorAll("input[name='theme']");
const qualityRow = document.querySelector("#qualityRow");
const qualityInput = document.querySelector("#qualityInput");
const qualityValue = document.querySelector("#qualityValue");
const minSizeInput = document.querySelector("#minSizeInput");
const minSizeValue = document.querySelector("#minSizeValue");
const minSizeResetButton = document.querySelector("#minSizeResetButton");

// 快捷鍵的顯示名稱。左邊的名稱要與 manifest.json 的 commands 相同。
const COMMAND_LABELS = {
  _execute_action: "開啟截圖選單",
  "capture-visible": "擷取目前畫面",
  "capture-full": "自動捲動並拼接長圖",
  "capture-pages": "翻頁截圖"
};

// 訊息顯示 3 秒後自動消失；又有新訊息時，先取消上一次的計時。
let statusTimer = null;

function showStatus(text) {
  status.textContent = text;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => {
    status.textContent = "";
  }, 3000);
}

// 只有目前選擇的下載方式，底下的細項才可以使用，其他的變成灰色。
function applyModeUi(mode) {
  for (const sub of document.querySelectorAll(".sub[data-for]")) {
    sub.classList.toggle("disabled", sub.dataset.for !== mode);
  }
}

// 顯示選擇的資料夾名稱；沒有選擇時隱藏「清除」按鈕。
function showFolder(name) {
  folderName.textContent = name || "尚未選擇資料夾";
  folderName.classList.toggle("empty", !name);
  clearFolderButton.hidden = !name;
}

// 儲存設定並顯示訊息。message 有預設值，呼叫時可以省略。
async function save(patch, message = "已儲存設定。") {
  await updateDownloadSettings(patch);
  showStatus(message);
}

// 開啟設定頁時，把目前的設定填到畫面上。
async function load() {
  const settings = await getDownloadSettings();

  for (const input of modeInputs) {
    input.checked = input.value === settings.mode;
  }

  subfolderInput.value = settings.subfolder;
  saveAsInput.checked = settings.saveAs;
  perSiteInput.checked = settings.perSite;

  for (const input of formatInputs) {
    input.checked = input.value === settings.format;
  }

  qualityInput.value = String(Math.round(settings.quality * 100));
  qualityValue.textContent = qualityInput.value;
  applyFormatUi(settings.format);

  for (const input of themeInputs) {
    input.checked = input.value === (settings.theme || "system");
  }

  showMinSize(settings.minImageSize);
  applyModeUi(settings.mode);

  // 選過的資料夾存在資料庫中，與其他設定分開。
  const handle = await getHandle(FOLDER_HANDLE_KEY);
  showFolder(handle ? handle.name : "");
}

for (const input of modeInputs) {
  input.addEventListener("change", async () => {
    applyModeUi(input.value);
    await save({ mode: input.value });

    if (input.value === "folder" && !(await getHandle(FOLDER_HANDLE_KEY))) {
      showStatus("請按「選擇資料夾」指定要存放截圖的位置。");
    }
  });
}

// 子資料夾名稱。
subfolderInput.addEventListener("change", async () => {
  // 顯示整理過的路徑，讓使用者知道實際會使用的資料夾名稱。
  const cleaned = sanitizeFolderPath(subfolderInput.value).join("/");
  subfolderInput.value = cleaned;
  await save({ subfolder: cleaned });
});

// 勾選框：checked 為 true 表示已勾選。
saveAsInput.addEventListener("change", () => save({ saveAs: saveAsInput.checked }));
perSiteInput.addEventListener("change", () => save({ perSite: perSiteInput.checked }));

// 外觀：選擇後立即套用到本頁，其他已開啟的頁面會透過設定變更同步更新。
for (const input of themeInputs) {
  input.addEventListener("change", async () => {
    applyTheme(input.value);
    await save({ theme: input.value });
  });
}

// PNG 是無損格式，沒有品質可以調整。
function applyFormatUi(format) {
  qualityRow.classList.toggle("disabled", format === "png");
}

for (const input of formatInputs) {
  input.addEventListener("change", async () => {
    applyFormatUi(input.value);
    await save({ format: input.value });
  });
}

// 拉桿有兩種事件：input 在拖曳途中不斷發生（只更新數字），change 在放開後發生一次（才儲存）。
qualityInput.addEventListener("input", () => {
  qualityValue.textContent = qualityInput.value;
});

qualityInput.addEventListener("change", () => save({ quality: Number(qualityInput.value) / 100 }));

// 同時更新拉桿位置與旁邊的數字。
function showMinSize(value) {
  minSizeInput.value = String(value);
  minSizeValue.textContent = String(value);
}

minSizeInput.addEventListener("input", () => {
  minSizeValue.textContent = minSizeInput.value;
});

minSizeInput.addEventListener("change", () =>
  save({ minImageSize: Number(minSizeInput.value) }, "已儲存設定，下次截圖時生效。"));

minSizeResetButton.addEventListener("click", async () => {
  showMinSize(DEFAULT_DOWNLOAD_SETTINGS.minImageSize);
  await save({ minImageSize: DEFAULT_DOWNLOAD_SETTINGS.minImageSize }, "已恢復預設值。");
});

// 跳出選擇資料夾的視窗，並記住選擇的結果。
pickFolderButton.addEventListener("click", async () => {
  try {
    const handle = await window.showDirectoryPicker({
      id: "screenshot-cropper",
      mode: "readwrite"
    });

    await saveHandle(FOLDER_HANDLE_KEY, handle);
    await updateDownloadSettings({ mode: "folder", folderName: handle.name });

    for (const input of modeInputs) {
      input.checked = input.value === "folder";
    }

    applyModeUi("folder");
    showFolder(handle.name);
    showStatus(`已選擇資料夾「${handle.name}」。`);
  } catch (error) {
    // 使用者按「取消」時不需要提示。
    if (error.name !== "AbortError") {
      console.error(error);
      showStatus(`無法使用這個資料夾：${error.message}`);
    }
  }
});

// 清除選擇的資料夾。
clearFolderButton.addEventListener("click", async () => {
  await deleteHandle(FOLDER_HANDLE_KEY);
  await updateDownloadSettings({ folderName: "" });
  showFolder("");
  showStatus("已清除資料夾。下載時會改存到「下載」資料夾。");
});

// Chrome 不允許擴充功能自己修改快捷鍵，只能帶使用者到 Chrome 的設定頁。
shortcutsButton.addEventListener("click", () => {
  chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
});

// 列出目前的快捷鍵。
async function loadShortcuts() {
  const commands = await chrome.commands.getAll();
  shortcutList.replaceChildren();

  for (const command of commands) {
    const item = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = COMMAND_LABELS[command.name] || command.description || command.name;

    const key = document.createElement("kbd");
    key.textContent = command.shortcut || "未設定";

    item.append(label, key);
    shortcutList.appendChild(item);
  }
}

// 以上都只是「準備好函式」，從這裡才開始執行。
load();
loadShortcuts();
