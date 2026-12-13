# migrations

DS2 本機 SQLite 的表結構版本（切段、向量、索引狀態；鍵帶 `account_id`、`chunker_version`、`embed_model_version`，見 ADR-009）。
功能代號：B1、S2（MVP-09）。啟用：W2，隨 `POST /index`（缺口 G-2）建立第一支 migration。
