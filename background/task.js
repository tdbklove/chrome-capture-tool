// 目前進行中的截圖工作與停止要求。
//
// 同一時間只允許一項截圖工作，避免捲動與截圖互相干擾。
// 使用者要求停止長截圖或翻頁截圖時，擷取迴圈會在下一個檢查點結束，保留已擷取的部分。

// 這兩個變數沒有 export，別的檔案不能直接修改，只能透過下面的函式存取，比較不會改壞。
let busyTask = null;
let stopRequested = false;

// "single"（單張截圖）、"stitch"（長截圖）、"pages"（翻頁截圖）或 null。
export function getBusyTask() {
  return busyTask;
}

// 使用者是否要求停止。截圖迴圈會反覆詢問這個函式。
export function isStopRequested() {
  return stopRequested;
}

// 開始工作前「登記」。已經有別的工作在進行時會丟出錯誤，新的工作就不會開始。
// 呼叫後一定要在 finally 裡呼叫 endTask()，否則會一直被當成忙碌中。
export function beginTask(name) {
  if (busyTask) {
    throw new Error(
      busyTask === "stitch"
        ? "長截圖正在進行中，請等待完成後再試。"
        : busyTask === "pages"
        ? "翻頁截圖正在進行中，請等待完成後再試。"
        : "目前已有截圖工作正在執行。"
    );
  }

  busyTask = name;
  stopRequested = false;
}

// 工作結束，取消登記。
export function endTask() {
  busyTask = null;
  stopRequested = false;
}

// 要求停止。單張截圖一下子就完成，因此不支援停止。
export function requestStop() {
  if (busyTask !== "stitch" && busyTask !== "pages") {
    throw new Error("目前沒有進行中的長截圖或翻頁截圖。");
  }

  stopRequested = true;
}
