// 編輯頁的共用狀態。各模組都讀寫同一個物件，避免狀態分散在多個檔案的區域變數中。
//
// 編輯頁會做的事，大多是：修改 state 裡的資料 → 依照新資料重畫畫面。
// 想知道某個功能記住了什麼，看這個檔案就對了。

export const state = {
  // loaded：截圖是否已載入。busy：是否正在下載或截圖，此時按鈕會停用。
  loaded: false,
  busy: false,
  // "single"：單張截圖；"stitch"：長條截圖。
  mode: "single",
  // 單張模式的變化：null 為一般單張截圖；"pages" 為翻頁截圖（每頁一張圖，排在同一張畫布上）。
  variant: null,

  // 截圖來源（Canvas），以及其像素尺寸。所有座標都以這個像素為單位。
  source: null,
  width: 0,
  height: 0,

  // 檔名使用的網站名稱與截圖時間。
  meta: { site: "page", time: Date.now() },

  // 下載設定（輸出格式會影響合併長圖的高度上限）；設定頁修改時會即時更新。
  settings: null,

  // 預覽縮放：null 表示符合預覽區寬度，數字表示相對於實際大小的比例（1 = 100%）。
  zoom: null,

  // ---- 手動選取 ----
  // selection：框選的範圍 { x, y, width, height }；startPoint：開始拖曳的位置；
  // pointerDownClient：按下滑鼠時在視窗中的位置，用來分辨是「點一下」還是「拖曳」。
  selection: null,
  startPoint: null,
  pointerDownClient: null,
  isDragging: false,

  // ---- 單張截圖 ----
  // 偵測到的圖片，每一項有位置、尺寸、編號，以及是否勾選（selected）。
  // activeItemId 是目前點選的那一張的編號。
  detectedImages: [],
  activeItemId: null,
  // 正在拖曳調整的框（偵測框或手動選取框）。
  editDrag: null,

  // ---- 長條截圖 ----
  // session：長截圖的工作階段；jobId：目前這一批的編號。
  session: null,
  jobId: null,
  // 下一批的起點（捲動目標座標）；null 表示已到底部。
  nextStartY: null,
  stitchLayout: null, // { layouts, originScrollY, scale }
  // stitchInfo：顯示在狀態列的統計資訊。removedGapIds：要移除的間隔編號。
  stitchInfo: null,
  removedGapIds: new Set(),
  // 使用者拖曳調整過的移除範圍（間隔編號 → { startY, endY }）與手動新增的移除框。
  cutOverrides: new Map(),
  customCuts: [],
  // 以下由 recomputeStitch() 計算出來，不需要手動修改：
  // 間隔、組（移除區域隔開的內容）、實際移除的範圍、段（過長的組再切開，也就是輸出的圖片）、圖片位置。
  stitchGaps: [],
  stitchGroups: [],
  stitchCuts: [],
  stitchParts: [],
  stitchImageBoxes: [],
  stitchCutWarning: false,
  // 左右兩側的空白：width 為寬度（像素），removed 表示輸出時移除。detected 為自動偵測的結果。
  sides: {
    left: { width: 0, removed: false },
    right: { width: 0, removed: false },
    detected: { left: 0, right: 0 }
  },
  // 上下裁切：size 為從長圖最上方／最下方裁掉的高度（像素），removed 表示輸出時裁掉。
  // detected 為自動偵測的頂部、底部空間。
  trims: {
    top: { size: 0, removed: false },
    bottom: { size: 0, removed: false },
    detected: { top: 0, bottom: 0 }
  },
  // 目前點選的自訂移除框（customCuts 的索引），可按 Delete 刪除。
  activeCutIndex: null,
  // 不加入合併的段落範圍（{ startY, endY }）。段落會隨移除區域重新計算，
  // 因此記錄範圍而不是段落編號：新段落的中心落在這些範圍內，就維持「不加入合併」。
  excludedPartRanges: [],
  // 正在拖曳的移除框或側邊空白邊線。
  dragCut: null,
  // 是否正在「手動新增移除區域」。
  addCutMode: false,

  // ---- 結果清單 ----
  // 預覽圖的臨時網址，重新產生清單時要釋放，避免占用記憶體。
  previewUrls: [],
  // 結果清單的產生是非同步的（每張預覽都要等待圖片產生）。
  // 每次重新產生都遞增版本編號，舊的產生流程發現版本已過期就停止，避免卡片重複或錯亂。
  renderGeneration: 0
};
