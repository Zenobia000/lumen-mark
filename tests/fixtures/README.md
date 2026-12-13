# Wikipedia test fixtures

The JSON snapshots contain text by Chinese Wikipedia contributors. Source text and the extracted text are available under [Creative Commons Attribution-ShareAlike 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

| Fixture | Source revision | Contributor history |
| --- | --- | --- |
| [`baguo.json`](snapshots/baguo.json) | [八國聯軍, revision 94637400](https://zh.wikipedia.org/wiki/Special:PermanentLink/94637400) | [八國聯軍 revision history](https://zh.wikipedia.org/w/index.php?title=%E5%85%AB%E5%9C%8B%E8%81%AF%E8%BB%8D&action=history) |
| [`maguan.json`](snapshots/maguan.json) | [馬關條約, revision 94965154](https://zh.wikipedia.org/wiki/Special:PermanentLink/94965154) | [馬關條約 revision history](https://zh.wikipedia.org/w/index.php?title=%E9%A6%AC%E9%97%9C%E6%A2%9D%E7%B4%84&action=history) |

[`scripts/tools/fetch_wiki.py`](../../scripts/tools/fetch_wiki.py) extracts article paragraphs and section headings, removes citation and annotation markup, and normalizes whitespace. The JSON adds source, revision and paragraph identifiers. The [W1-07 evidence](https://github.com/Gigizzzzzzzz/SmartHighlight/blob/842b0df/docs/archive/project/evidence/w1-07-source-retrieval.md) reproduces selected extracted paragraphs with retrieval annotations. The [Dashboard demo](https://github.com/Gigizzzzzzzz/SmartHighlight/blob/842b0df/extension/dashboard/demo_data.js) reuses one extracted paragraph from 八國聯軍 alongside synthetic material. The [snapshot contract example](https://github.com/Gigizzzzzzzz/SmartHighlight/blob/842b0df/docs/reference/snapshot-contract.md#收藏與知識組) uses excerpts from the same paragraph.
