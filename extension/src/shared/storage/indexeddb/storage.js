/*
 * W1-03 收藏儲存：IndexedDB
 *
 * 資料庫建在「擴充功能」的 origin（chrome-extension://<id>），
 * 因此只能由 background 與 Dashboard 使用，不要在 content script 裡呼叫。
 * （content script 開 IndexedDB 會存到網頁自己的 origin，Dashboard 讀不到。）
 *
 *   snapshots  主鍵 snapshot_id   ：文章快照，同一版本只存一次
 *                                    paragraphs：RAG 段落（給 RAG 建索引、對位置）
 *                                    blocks / full_text：完整正文（標題、清單、表格…），原文備份
 *   knowledge  主鍵 knowledge_id  ：知識組（三張小卡），同一個詞只存一次，多篇文章共用
 *   highlights 主鍵 highlight_id  ：收藏位置（同位置同主鍵 → 天然去重）
 *                                    同時是「文章 ↔ 知識組」的連結：
 *                                    index source_id    → 這篇文章有哪些知識組
 *                                    index knowledge_id → 這組知識出現在哪些文章（反向索引）
 */
(function (root) {
  "use strict";

  const DB_NAME = "smart-highlight";
  const DB_VERSION = 2;   // 2：新增 knowledge store 與 highlights 的 source_id / knowledge_id 索引

  const STORES = Object.freeze({
    SNAPSHOTS: "snapshots",
    KNOWLEDGE: "knowledge",
    HIGHLIGHTS: "highlights"
  });

  const SAVE_STATUS = Object.freeze({
    CREATED: "created",      // 新增一筆
    DUPLICATE: "duplicate"   // 同位置已收藏過，未新增
  });

  const KNOWLEDGE_STATUS = Object.freeze({
    CREATED: "created",      // 新的知識組
    LINKED: "linked"         // 知識組已存在（同一篇或其他文章存過），只加上連結
  });

  let dbPromise = null;

  // ─────────────────────────────────────────────
  // 連線
  // ─────────────────────────────────────────────

  /** 取得 store（沒有就建立），再補上缺少的索引。版本 1 → 2 升級時舊資料保留。 */
  function ensureStore(db, tx, name, keyPath, indexes) {
    const store = db.objectStoreNames.contains(name)
      ? tx.objectStore(name)
      : db.createObjectStore(name, { keyPath });

    for (const index of indexes) {
      if (!store.indexNames.contains(index)) store.createIndex(index, index);
    }
  }

  function upgradeSchema(db, tx) {
    ensureStore(db, tx, STORES.SNAPSHOTS, "snapshot_id", ["source_id"]);
    ensureStore(db, tx, STORES.KNOWLEDGE, "knowledge_id", ["term"]);
    ensureStore(db, tx, STORES.HIGHLIGHTS, "highlight_id",
      ["snapshot_id", "created_at", "source_id", "knowledge_id"]);
  }

  function openDb() {
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => upgradeSchema(request.result, request.transaction);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {   // 別處要升級或刪除資料庫：讓出連線，下次使用時再重開
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        dbPromise = null;
        reject(request.error);
      };
    });

    return dbPromise;
  }

  /** 關閉連線（測試「重新開啟後仍能讀到」時使用）。 */
  async function close() {
    if (!dbPromise) return;
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }

  // ─────────────────────────────────────────────
  // 共用：交易與請求包裝
  // ─────────────────────────────────────────────

  /**
   * 開一個交易，work(tx) 在交易內排入請求並回傳結果收集器。
   * 交易 complete（真正寫入磁碟）後才 resolve，確保「儲存成功後再顯示成功」。
   */
  async function withTransaction(storeNames, mode, work) {
    const db = await openDb();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeNames, mode);
      const collect = work(tx);

      tx.oncomplete = () => resolve(collect());
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("交易已中止"));
    });
  }

  /** 讀取單筆。 */
  function readOne(storeName, key) {
    return withTransaction([storeName], "readonly", (tx) => {
      const request = tx.objectStore(storeName).get(key);
      return () => request.result ?? null;
    });
  }

  /** 讀取整個 store。 */
  function readAll(storeName) {
    return withTransaction([storeName], "readonly", (tx) => {
      const request = tx.objectStore(storeName).getAll();
      return () => request.result ?? [];
    });
  }

  /**
   * 在交易內「不存在才新增」，回傳一個查詢結果的函式（已存在時回傳那一筆）。
   * 已存在時保留原本那筆（不覆蓋 created_at）；
   * 有給 fill 時，fill(existing) 可以回傳「補上缺少欄位」後的新紀錄，回傳 null 表示不用補。
   */
  function addIfMissing(tx, storeName, record, key, fill = null) {
    const store = tx.objectStore(storeName);
    const outcome = { existing: null };

    const lookup = store.get(key);
    lookup.onsuccess = () => {
      const existing = lookup.result;
      if (!existing) {
        store.add(record);
        return;
      }

      const filled = fill?.(existing);
      if (filled) store.put(filled);
      outcome.existing = filled || existing;
    };

    return () => outcome.existing;
  }

  /** 舊快照（版本 3 以前）沒有完整正文：這次有就補上。 */
  function fillSnapshotContent(snapshot) {
    return (existing) => (!existing.blocks && snapshot.blocks
      ? { ...existing, blocks: snapshot.blocks, full_text: snapshot.full_text }
      : null);
  }

  /** 知識組當初沒有卡片內容、這次有：補上卡片。已有卡片時保留第一次的內容。 */
  function fillKnowledgeCards(knowledge) {
    return (existing) => (!existing.cards && knowledge.cards
      ? { ...existing, cards: knowledge.cards, analysis_source: knowledge.analysis_source }
      : null);
  }

  // ─────────────────────────────────────────────
  // 對外操作
  // ─────────────────────────────────────────────

  /** 交易內讀出「這組知識已連到哪些文章」（寫入前的狀態）。 */
  function readLinkedSources(tx, knowledgeId) {
    const request = tx.objectStore(STORES.HIGHLIGHTS).index("knowledge_id").getAll(knowledgeId);
    return () => new Set((request.result || []).map((h) => h.source_id));
  }

  /**
   * 收藏：文章快照、知識組、收藏位置在同一個交易內寫入（要嘛都成功，要嘛都不寫）。
   *   文章：同一版本只存一次
   *   知識組：同一個詞只存一次；其他文章再收藏同一個詞 → 連到已存在的知識組
   * 回傳 { status, highlight, knowledge, knowledge_status, article_count }。
   */
  function saveHighlight(snapshot, highlight, knowledge) {
    const storeNames = [STORES.SNAPSHOTS, STORES.KNOWLEDGE, STORES.HIGHLIGHTS];

    return withTransaction(storeNames, "readwrite", (tx) => {
      const linkedSources = knowledge ? readLinkedSources(tx, knowledge.knowledge_id) : () => new Set();
      addIfMissing(tx, STORES.SNAPSHOTS, snapshot, snapshot.snapshot_id, fillSnapshotContent(snapshot));
      const existingKnowledge = knowledge
        ? addIfMissing(tx, STORES.KNOWLEDGE, knowledge, knowledge.knowledge_id, fillKnowledgeCards(knowledge))
        : () => null;
      const existingHighlight = addIfMissing(tx, STORES.HIGHLIGHTS, highlight, highlight.highlight_id);

      return () => {
        const duplicate = existingHighlight();
        const sources = linkedSources().add(highlight.source_id);
        const keptKnowledge = existingKnowledge();

        return {
          status: duplicate ? SAVE_STATUS.DUPLICATE : SAVE_STATUS.CREATED,
          highlight: duplicate || highlight,
          knowledge: keptKnowledge || knowledge || null,
          knowledge_status: keptKnowledge ? KNOWLEDGE_STATUS.LINKED : KNOWLEDGE_STATUS.CREATED,
          article_count: sources.size
        };
      };
    });
  }

  /** 全部收藏，新的在前。 */
  async function listHighlights() {
    const highlights = await readAll(STORES.HIGHLIGHTS);
    return highlights.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  }

  function listSnapshots() {
    return readAll(STORES.SNAPSHOTS);
  }

  function getSnapshot(snapshotId) {
    return readOne(STORES.SNAPSHOTS, snapshotId);
  }

  function getHighlight(highlightId) {
    return readOne(STORES.HIGHLIGHTS, highlightId);
  }

  function listKnowledge() {
    return readAll(STORES.KNOWLEDGE);
  }

  function getKnowledge(knowledgeId) {
    return readOne(STORES.KNOWLEDGE, knowledgeId);
  }

  /** 補上知識組的三張小卡；已經有卡片，或知識組已被刪除時不動。 */
  function fillCards(knowledgeId, cards, source) {
    return withTransaction([STORES.KNOWLEDGE], "readwrite", (tx) => {
      const store = tx.objectStore(STORES.KNOWLEDGE);
      const lookup = store.get(knowledgeId);
      lookup.onsuccess = () => {
        const filled = lookup.result && fillKnowledgeCards({ cards, analysis_source: source })(lookup.result);
        if (filled) store.put(filled);
      };
      return () => true;
    });
  }

  /** 用索引查：某篇文章的所有收藏（source_id），或某組知識的所有收藏（knowledge_id，反向索引）。 */
  function listHighlightsBy(indexName, key) {
    return withTransaction([STORES.HIGHLIGHTS], "readonly", (tx) => {
      const request = tx.objectStore(STORES.HIGHLIGHTS).index(indexName).getAll(key);
      return () => request.result ?? [];
    });
  }

  /**
   * 刪除收藏。快照保留（RAG 索引仍可用）；
   * 知識組若已沒有任何文章連到它，一併刪除，避免留下孤兒。
   */
  function deleteHighlight(highlightId) {
    const storeNames = [STORES.KNOWLEDGE, STORES.HIGHLIGHTS];

    return withTransaction(storeNames, "readwrite", (tx) => {
      const highlights = tx.objectStore(STORES.HIGHLIGHTS);
      const lookup = highlights.get(highlightId);

      lookup.onsuccess = () => {
        const knowledgeId = lookup.result?.knowledge_id;
        highlights.delete(highlightId);
        if (!knowledgeId) return;

        const remaining = highlights.index("knowledge_id").count(knowledgeId);
        remaining.onsuccess = () => {
          if (remaining.result === 0) tx.objectStore(STORES.KNOWLEDGE).delete(knowledgeId);
        };
      };

      return () => true;
    });
  }

  root.SmartHighlightStorage = Object.freeze({
    DB_NAME,
    STORES,
    SAVE_STATUS,
    KNOWLEDGE_STATUS,
    close,
    saveHighlight,
    listHighlights,
    listSnapshots,
    getSnapshot,
    getHighlight,
    listKnowledge,
    getKnowledge,
    fillCards,
    listHighlightsBy,
    deleteHighlight
  });
})(typeof globalThis !== "undefined" ? globalThis : self);
