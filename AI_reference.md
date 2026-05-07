# AI_reference

## AI 工具

- 工具名稱：OpenAI ChatGPT / Codex
- 模型：GPT-5 系列
- 使用目的：協助整理作業需求、討論 React 與 Firebase 的實作方式、檢查可能的錯誤、協助改寫 README 與 AI reference。

## 使用原則與個人貢獻聲明

本專案以我對課程規格的整理、功能取捨、Firebase 專案設定、畫面整合與手動測試為主。AI 的角色主要是提供語法範例、除錯方向、文件潤飾與實作建議；我沒有把 AI 的回答直接當成最終版本提交，而是依照作業需求調整資料結構、UI 流程、Firestore 規則與 demo 說明。

我主要負責的工作包含：

- 將作業簡報中的基本功能、進階功能與 bonus 項目整理成實作 checklist。
- 設定 Firebase Authentication、Cloud Firestore、Firebase Hosting 與本機測試流程。
- 決定聊天室資料結構，例如 `users`、`rooms`、`messages` subcollection 與 `memberIds`。
- 手動檢查註冊、登入、建立聊天室、邀請成員、傳送訊息、圖片與自訂貼圖等流程。
- 依照實際 demo 需求調整 README，讓 TA 可以照步驟執行與評分。

AI 協助的部分沒有取代我對程式的理解。對於 AI 提出的程式片段，我會檢查是否符合本專案的資料格式、命名方式與使用者流程，再改寫成目前檔案中的版本。

## AI 使用範圍

| 區塊 | 檔案與行號 | AI 協助內容 | 我的修改與理解 |
| --- | --- | --- | --- |
| Firebase 初始化與設定提示 | `firebase-config.js` 全檔、`app.js` 第 1103-1138 行 | 參考 AI 對 Firebase web config、`initializeApp`、Auth 狀態監聽的說明。 | 我保留可直接由 TA 檢查的 `firebase-config.js`，並在 config 未填時顯示提示，避免網站空白。 |
| Email / Google 登入 | `app.js` 第 247-321 行 | 參考 AI 對 Firebase Authentication 的註冊、登入與 Google popup 流程建議。 | 我把登入與註冊整合在同一個 `LoginPage`，並加入 `busy` 與 `notice` 狀態，讓錯誤訊息可以直接顯示在畫面上。 |
| 使用者資料 modal | `app.js` 第 137-154 行、第 323-387 行 | 參考 AI 對使用者 profile 儲存欄位與 Firestore `setDoc` 的寫法。 | 我依作業要求加入大頭貼、使用者名稱、Email、電話、地址，並讓聊天畫面顯示名稱或大頭貼。 |
| 聊天室建立與成員邀請 | `app.js` 第 389-617 行 | 參考 AI 對私人聊天室、群組成員陣列與 Firestore 即時監聽的設計建議。 | 我使用 `memberIds` 控制聊天室可見範圍，並讓邀請功能只加入尚未在聊天室中的會員。 |
| 訊息傳送、編輯、收回與搜尋 | `app.js` 第 618-709 行、第 1046-1098 行 | 參考 AI 對訊息 CRUD、soft delete 與搜尋欄位的討論。 | 我選擇 soft delete，收回時保留文件但清空內容；搜尋則用簡單可解釋的文字比對，方便 demo 時說明。 |
| 圖片訊息 | `app.js` 第 155-179 行、第 646-673 行 | 參考 AI 對瀏覽器端圖片壓縮與 Data URL 的處理方式。 | 我限制圖片最大邊長並降低 JPEG 品質，避免 Firestore 訊息資料過大，同時讓圖片可和文字訊息共用列表。 |
| 自訂貼圖 bonus | `app.js` 第 716-817 行、第 933-980 行 | 參考 AI 對 canvas pointer event、畫筆大小、顏色與 PNG 匯出的建議。 | 我把貼圖做成聊天室上方的 overlay，記錄相對位置與繪圖範圍，送出後以 `type: "sticker"` 放進同一份訊息資料。 |
| Firestore 安全規則 | `firestore.rules` 第 1-44 行 | 參考 AI 對 authenticated read/write、聊天室成員檢查與訊息作者限制的建議。 | 我把使用者、聊天室與訊息分開設規則，讓只有登入者可讀資料、只有聊天室成員可讀寫聊天室訊息，且只有訊息作者能更新自己的訊息。 |
| README 與繳交說明 | `README.md` 全檔 | 使用 AI 協助把英文說明整理成繁體中文，並補齊本機設定、操作步驟、部署方式與繳交清單。 | 我依照簡報要求保留 setup step-by-step、功能列表與 demo 重點，避免 TA 找不到功能或無法本機執行。 |

## Prompt 與 Response 紀錄

以下紀錄以本專案開發時的實際用途整理。若需要完全逐字的對話紀錄或截圖，應以原始 ChatGPT / Codex 對話畫面補充。

### 1. Firebase 與登入流程

Prompt：

```text
我正在做一個 Firebase 聊天室期中專案，前端用 React CDN，不使用 build system。請提供 Firebase Authentication 的 Email 註冊、Email 登入、Google 登入，以及登入後建立基本 user profile 到 Firestore 的寫法。
```

AI Response 摘要：

```text
AI 建議使用 createUserWithEmailAndPassword、signInWithEmailAndPassword、signInWithPopup(new GoogleAuthProvider())，並在登入成功後用 setDoc 寫入 users/{uid}。AI 也提醒要監聽 onAuthStateChanged，讓頁面依登入狀態切換。
```

我的調整：

- 將登入與註冊整理在 `LoginPage`，用 `mode` 切換不同表單狀態。
- 新增 `saveBasicUserProfile`，讓 Email 與 Google 登入後都能補上基本使用者資料。
- 將錯誤訊息轉成較短的提示，避免 Firebase 原始錯誤訊息太長。

### 2. 聊天室與訊息資料結構

Prompt：

```text
請幫我設計 Firestore 聊天室資料結構，需求是使用者可以建立私人聊天室、邀請更多成員、即時載入目前聊天室所有歷史訊息，並且只有聊天室成員能看到房間。
```

AI Response 摘要：

```text
AI 建議用 rooms collection 儲存聊天室，使用 memberIds 陣列記錄成員，訊息放在 rooms/{roomId}/messages subcollection，並用 onSnapshot 即時監聽 rooms 與 messages。
```

我的調整：

- 使用 `array-contains` 只讀取包含目前登入者 uid 的聊天室。
- 加入 `lastMessageText`、`lastMessageAt` 與 `lastMessageSenderId`，讓聊天室列表能顯示最後訊息與未讀提醒。
- 邀請成員時使用 `arrayUnion`，避免覆蓋原本成員。

### 3. 訊息操作與安全顯示

Prompt：

```text
聊天室需要支援文字訊息傳送、編輯、收回，以及搜尋。使用者輸入像 <script>alert("x")</script> 時不能被執行，應該只顯示成文字。
```

AI Response 摘要：

```text
AI 建議文字訊息用 Firestore document 儲存 senderId、senderName、body、createdAt 等欄位；編輯時更新 body 與 editedAt；收回可以採 soft delete；React 直接渲染字串時不會執行 HTML。
```

我的調整：

- 只允許自己的文字訊息被編輯。
- 收回圖片、文字與貼圖時共用 `unsendMessage`，清空可見內容並標記 `deletedAt`。
- 搜尋使用 `searchText`，把訊息內容、發送者名稱與訊息類型整理成可比對文字。

### 4. 圖片與自訂貼圖

Prompt：

```text
我想讓聊天室支援圖片訊息，以及 bonus 的自訂手繪貼圖。圖片要先在瀏覽器壓縮；貼圖要可以畫在聊天室區域，送出後其他人能看到。
```

AI Response 摘要：

```text
AI 建議使用 FileReader 讀取圖片，再用 canvas 壓縮成 Data URL；自訂貼圖可以使用 canvas pointer events 繪圖，送出時轉成 PNG Data URL 並存進 Firestore。
```

我的調整：

- 圖片壓縮成最大邊長 900px、JPEG 品質 0.78，減少資料量。
- 貼圖記錄 `stickerBox` 的相對座標，讓視窗大小改變時仍能維持接近原本的位置。
- 貼圖傳送後和一般訊息共用同一份 messages collection，但用 `type` 區分顯示方式。

### 5. README 與文件整理

Prompt：

```text
請把 README 和 AI reference 改成繁體中文，README 要包含功能、設定、操作、部署與繳交說明。AI reference 請用誠實的方式描述 AI 協助範圍，並呈現我在整理需求、測試與修改上的貢獻。
```

AI Response 摘要：

```text
AI 將原本英文 README 改寫成繁體中文，整理功能列表、本機設定、操作方式、部署方式、繳交清單、分數對照與 demo 說明。AI reference 則整理工具、使用範圍、prompt/response 摘要，以及學生端的修改與理解。
```

我的調整：

- 保留課程簡報要求的 setup step-by-step。
- 將容易亂碼的範例壓縮檔名改成 `Midterm_Project_你的學號.zip`。
- 調整 AI reference 的語氣，讓文件反映「AI 輔助、我負責理解與整合」的實際工作方式。

## 總結

AI 在本專案中主要扮演輔助工具，協助我加快查詢語法、整理功能與檢查實作方向。最後提交的程式與文件仍由我依照作業規格進行選擇、整合、測試與說明。尤其是 Firebase 設定、聊天室資料流程、Firestore rules、訊息操作、圖片壓縮、自訂貼圖與 README，都需要我理解實作邏輯後才能完成 demo 與繳交。
