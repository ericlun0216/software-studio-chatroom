# 期中專案聊天室

這是 CS2410 Software Studio 期中專案的聊天室網站，使用 Firebase Authentication、Cloud Firestore、Firebase Hosting，以及以 CDN 載入的 React 前端實作。專案目標是讓使用者可以註冊、登入、建立私人或群組聊天室，並在已驗證的狀態下讀寫聊天資料。

## 功能列表

- Email 註冊與 Email 登入。
- Google 帳號登入。
- 已登入使用者才能讀寫 Firestore 資料。
- 可選擇已註冊會員建立私人聊天室。
- 可在既有聊天室邀請更多成員，形成群組聊天。
- 進入聊天室後會載入目前聊天室的完整歷史訊息。
- 使用者資料 modal 可編輯並儲存大頭貼 URL、使用者名稱、Email、電話與地址。
- 聊天室中會顯示使用者名稱、Email 或大頭貼。
- 支援文字訊息傳送、編輯、收回與搜尋。
- 支援圖片傳送與收回，圖片會在瀏覽器端壓縮後以訊息資料儲存。
- 可開啟 Chrome 通知，提醒其他使用者傳來的新訊息。
- 新訊息與繪圖模式有 CSS 動畫效果。
- 安全顯示程式碼文字：例如 `<script>alert("x")</script>` 或 `<h1>title</h1>` 會被當成一般文字顯示，不會被瀏覽器執行。
- Bonus 功能：可在聊天室區域內手繪自訂貼圖。
  - 點擊繪圖按鈕後才會顯示繪圖介面。
  - 可選擇多種顏色與筆刷大小。
  - 已送出的貼圖不能編輯。
  - 貼圖會維持在使用者繪製時的相對位置。
  - 傳送者可以收回自己的自訂貼圖。

## 本機設定

1. 到 Firebase Console 建立一個 Firebase 專案。
2. 在 Authentication 中啟用登入方式：
   - Email/Password
   - Google
3. 建立 Cloud Firestore database。
4. 到 Firebase Console 的 Project settings 複製 Web app config。
5. 打開 `firebase-config.js`，把所有 `PASTE_...` 的值替換成自己的 Firebase 設定。
6. 如果尚未安裝 Firebase CLI，請先安裝：

   ```powershell
   npm install -g firebase-tools
   ```

7. 登入 Firebase 並選擇專案：

   ```powershell
   firebase login
   firebase use --add
   ```

8. 部署 Firestore rules：

   ```powershell
   firebase deploy --only firestore:rules
   ```

9. 在專案資料夾中啟動本機預覽：

   ```powershell
   firebase serve --only hosting
   ```

   如果環境沒有 Firebase CLI，也可以用靜態伺服器預覽：

   ```powershell
   python -m http.server 5500
   ```

10. 開啟 `http://localhost:5500`，或 Firebase CLI 印出的本機網址。

## 操作方式

1. 使用 Email 註冊，或用 Google 帳號登入。
2. 點擊左上角個人資料按鈕，打開 profile modal，填寫並儲存使用者名稱、Email、電話、地址與大頭貼 URL。
3. 切換到 People 分頁，至少選擇一位會員，可選擇性輸入聊天室名稱，然後建立聊天室。
4. 切換到 Rooms 分頁並選擇聊天室。
5. 在輸入框輸入文字並送出訊息。
6. 點擊圖片按鈕可以傳送圖片。
7. 自己傳送的文字訊息可以使用 Edit 編輯，也可以使用 Unsend 收回。
8. 聊天室上方的搜尋列可以搜尋目前聊天室的歷史訊息。
9. 聊天室標題列的邀請按鈕可以新增成員。
10. 點擊通知按鈕後，可允許 Chrome 顯示未讀訊息通知。
11. 點擊繪圖按鈕可打開自訂貼圖畫布，選擇顏色與筆刷大小後在聊天室區域繪圖，再送出貼圖。
12. 自己送出的貼圖旁會顯示 Unsend，可以用來收回自訂貼圖。

## 部署方式

部署到 Firebase Hosting：

```powershell
firebase deploy --only hosting
```

部署完成後，請確認 Firebase Hosting URL 可以正常開啟 `index.html`，並測試註冊、登入、建立聊天室、傳送訊息、儲存 profile、傳送圖片與傳送自訂貼圖等主要流程。

## 繳交清單

請確認壓縮檔中至少包含以下檔案：

- `index.html`
- `styles.css`
- `app.js`
- `firebase-config.js`
- `firebase.json`
- `firestore.rules`
- `README.md`
- `AI_reference.pdf`

請不要包含 `node_modules`。

壓縮檔名請依作業規定使用自己的學號，例如：

```powershell
Compress-Archive -Path index.html,styles.css,app.js,firebase-config.js,firebase.json,firestore.rules,README.md,AI_reference.pdf -DestinationPath Midterm_Project_你的學號.zip
```

產生 MD5 checksum：

```powershell
Get-FileHash .\Midterm_Project_你的學號.zip -Algorithm MD5
```

最後請將 MD5 checksum、Firebase 網站連結與 GitHub URL 繳交到 eeclass，並將 source zip 上傳到 FTP。

## 分數對照

- Basic components：會員機制、Firebase Hosting、已驗證的 Firestore 讀寫、RWD、Git-ready 原始碼、私人與群組聊天室、歷史訊息載入。
- Advanced components：React framework、Google 登入、Chrome 未讀通知、CSS animation、安全顯示程式碼文字、使用者資料 modal、訊息操作。
- Bonus：自訂貼圖訊息，對應 bonus 10%。

## Demo 說明

- 本專案沒有使用產生式 React build system，而是在 `index.html` 透過 CDN 載入 React 與 Firebase，因此 TA 可以直接檢查並執行檔案。
- `app.js` 使用簡單的資料模型：使用者存在 `users` collection，聊天室存在 `rooms` collection，每個聊天室底下有 `messages` subcollection。
- `app.js` 主要分成三個部分：小型 helper functions、頁面元件，以及 app 進入點。
- 主要頁面元件包含 `LoginPage`、`EditProfileModal`、`MainChatPage` 與 `ChatMessageItem`。
- 多數 Firestore 讀寫邏輯集中在 `MainChatPage`，因為聊天室與訊息功能都在主畫面處理。
- 聊天室成員以 `memberIds` 儲存，畫面只會顯示包含目前登入使用者 uid 的聊天室。
- 文字、圖片與自訂貼圖共用同一個訊息列表，透過 `type` 欄位決定顯示方式。
- Unsend 採用 soft delete：Firestore 文件仍然保留，但可見內容會被清空，UI 會顯示訊息已收回。
- 自訂貼圖功能使用覆蓋在聊天室區域上的 canvas。使用者送出後，畫布會被存成 PNG data，並記錄繪圖位置。
- 類似 HTML 或 JavaScript 的訊息會被 React 當成字串渲染，因此不會被當作 HTML 執行。
- 部分程式刻意使用較直覺的 `for` loop 與暫存變數，而不是更短的 JavaScript 寫法，方便 demo 時逐步說明。

## 備註

這個專案使用 plain React 與直接的 Firestore 呼叫，沒有套用大型模板。程式風格偏直接、稍微保留一些展開寫法，目的是讓登入、聊天室、訊息與貼圖流程在評分時更容易追蹤與解釋。
