// Generates public/search-index.json for STATIC_EXPORT builds: the same
// flattened book list /library and /search use, so the browser-side search in
// src/components/search/StaticBookSearch.tsx can rank with the identical
// searchBooks() scoring instead of a second, divergent implementation.
//
// Fails soft on purpose: a static build should still ship if Sefaria is having
// a bad moment — /search then reports "couldn't load the catalog" instead of
// the whole deploy failing.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { getIndex } from "../src/lib/sefaria";
import { flattenBooks, type FlatBook } from "../src/lib/library";

async function main() {
  let books: FlatBook[] = [];
  try {
    books = flattenBooks(await getIndex());
  } catch (err) {
    console.warn("search index: Sefaria index unavailable, writing an empty index —", String(err));
  }
  const target = join(process.cwd(), "public", "search-index.json");
  writeFileSync(target, JSON.stringify(books));
  console.log(`Wrote ${target} (${books.length} books, ${(JSON.stringify(books).length / 1024).toFixed(0)} KB)`);
}

void main();
