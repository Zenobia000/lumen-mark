---
name: sunnydata-wizard
description: Generate an interactive bash wizard that walks a human step by step through procedures only a human can do — provisioning services, entering API keys or CI secrets, clicking through an unfamiliar third-party console, a one-off migration. Do not use it for steps the agent can do itself.
---

# Wizard

**精靈**是一支 bash 腳本，一步步帶人走完一段手動程序——自己做很煩、每次重新跟 AI 解釋也很煩的那種。它打開每個 URL、說清楚要點哪裡、複製什麼，收下輸入的值、寫到該去的地方（`.env`、GitHub secrets），每一階段都確認，並顯示還剩幾階段。

本專案的典型用途：本機後端的模型 API 金鑰（OpenAI／Google／Anthropic）、M2 的 Supabase 專案開通、Chrome 擴充功能的「載入未封裝項目」步驟。

好用的 UX 已經由 [template.sh](template.sh) 解決——階段進度、確認閘、跨平台開 URL（含 WSL）、隱藏輸入秘密、冪等的 `.env` upsert、`gh secret`／`gh variable` 寫入、結尾摘要。**你的工作只有界定程序、撰寫各階段。** `STAGES` 標記以上的函式庫每支精靈都相同——一致性正是重點，絕不手改。

精靈預設是一次性的：為一次執行而建、放在 scratchpad 或 `scripts/`、事情辦完就刪。只有使用者要一條可重複的設定路徑時才 commit。

## 本專案的硬邊界

- **金鑰只在後端**（CLAUDE.md 設計約束 #4）：精靈只把值寫進 gitignored 的本機設定（`.env`），絕不寫進 `extension/` 或任何會被打包、會被 commit 的檔案。
- 寫入前確認目標檔已在 `.gitignore`；不在就停下來告訴使用者，不自行加。
- Agent 不讀、不印 `.env` 內容（`.claude/settings.json` 的 deny 規則）。驗證靠靜態追蹤腳本，不靠讀結果。

## 流程

### 1. 界定程序

找出人必須做的每一步、沿途要收的每一個值。先讀 repo，不要冷問：

- 設定類：`.env.example`、`.env.*.example`、`README`、`docker-compose*`、框架設定、`.github/workflows/*`（每個 `secrets.*`／`vars.*` 都是精靈要產出的值）。不讀真正的 `.env`。
- 遷移或切換類：目前狀態、目標狀態、以及兩者之間不可逆的動作。

把階段清單與每階段產出的值給使用者確認——他可能增刪或調整順序。

**完成條件：** 每個階段依序命名；每個要收的值都知道 (a) 人從哪裡拿到、(b) 寫到哪裡（`.env`、GitHub secret、兩者、或不寫——有些階段只是動作）、(c) 是否機密（隱藏輸入）。

### 2. 畫出每階段的路徑

為每個階段寫出人要走的精確路徑：開哪個 URL、在那裡做什麼、值顯示在哪、填入哪個變數。例如「Dashboard → Developers → API keys → Reveal test key → 複製」。不確定目前的 UI 或確切指令時，明說並問使用者或查文件——絕不編造可能不存在的步驟。

**完成條件：** 每個階段都對應到陌生人照著就能做的具體指示。

### 3. 寫精靈

把 `template.sh` 複製到目標路徑。把範例階段換成每步一個 `stage`，依相依順序排列。使用函式庫 helper——`stage`、`say`／`step`、`open_url`、`ask`／`ask_secret`、`write_env`、`set_secret`／`set_var`、`pause`／`confirm`——並把 `TOTAL_STAGES` 設成實際階段數（它驅動進度顯示）。

守住範本設下的標準：先開 URL 再要值、機密一律 `ask_secret`、每個要保存的值都 `write_env`、只有 CI 真的需要的值才 `set_secret`、任何不可逆動作前 `confirm`。每個 `stage` 會清畫面，只留當前步驟——一個階段只做一件事，讓人需要的資訊不會被捲走。標記以上的函式庫不要碰。

### 4. 驗證與交付

- `bash -n <script>`；有 `shellcheck` 就跑。
- `chmod +x <script>`（Windows Git Bash 下以 `bash <script>` 執行即可）。
- 不要自己端到端執行——它會開瀏覽器、卡在等人輸入。改用靜態追蹤：第 1 步的每個值都有被收下、而且落在第 1 步說的位置；每個 `set_secret` 名稱都和 CI 的 `secrets.*` 引用完全一致。
- 告訴使用者怎麼跑。若是可重複的設定路徑，commit 並從 README 連結，讓下一個人跑腳本而不是問 AI。
