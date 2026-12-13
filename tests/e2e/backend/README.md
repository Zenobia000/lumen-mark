# tests/e2e/backend

`docs/bdd/features/*.feature` 的後端步驟定義（BDD 執行框架待確認，見 docs/08「待確認」）。MVP 驗收要求 MVP-01～18 的情境都跑過並標示真實服務或替身。
功能代號：C1–C3、S1–S4。啟用：W3–W4。目前 `scripts/test.sh` 不掃這一層；放入 `test_*.py` 時要一併加 `__init__.py` 並接進 test.sh。
