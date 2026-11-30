/*
  Downloads every Marvel Machine item image into marvel2/assets/items so the simulator doesn't depend on Nexon's CDN.
  Run it from the repo root after updating gacha_db (marvel.html) or the prize list (marvel2/marvel_prizelist.html):

    node marvel2/tools/fetch-item-images.js

  Only images that aren't already downloaded are fetched. Requires Node 18+.
  File names must match MarvelCustom.itemImageFile in MarvelMachine.js.
*/
const fs = require("fs");
const path = require("path");

const repo = path.join(__dirname, "..", "..");
const outDir = path.join(repo, "marvel2", "assets", "items");
const read = (file) => fs.readFileSync(path.join(repo, file), "utf8");

const itemImageFile = (name) => name.replace(/\s/g, "-").replace(/[^A-Za-z0-9.\-]/g, "_") + ".png";
const cdnUrl = (name) =>
  "https://nxcache.nexon.net/maplestory/shop/gachapon/img/items/" +
  encodeURIComponent(name.replace(/\s/g, "-")).replace(/\(/g, "%28").replace(/\)/g, "%29").replace(/'/g, "%27") +
  ".png";

// every name the page can ask an image for: rates, prize list, and both sides of ItemNameEquivalents
const names = new Set();
const gachaDb = JSON.parse(read("marvel.html").match(/gacha_db = (\[.*\]);?\s*$/m)[1]);
gachaDb.forEach((tier) => Object.keys(tier).forEach((name) => names.add(name)));
for (const m of read("marvel2/marvel_prizelist.html").matchAll(/class="mavel-machine-prizes-list__item"[^>]*>([^<]*)</g)) {
  names.add(m[1].trim());
}
const equivalents = read("marvel2/MarvelMachine.js").match(/createTwoWayEnum\(\{([\s\S]*?)\}\)/)[1];
for (const m of equivalents.matchAll(/"([^"]+)":\s*"([^"]+)"/g)) {
  names.add(m[1]);
  names.add(m[2]);
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const todo = [...names].filter((name) => !fs.existsSync(path.join(outDir, itemImageFile(name))));
  const missing = [];
  let downloaded = 0;

  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (todo.length) {
        const name = todo.shift();
        try {
          const res = await fetch(cdnUrl(name));
          if (!res.ok || !/^image\//.test(res.headers.get("content-type") || "")) {
            missing.push(`${name} (HTTP ${res.status})`);
            continue;
          }
          fs.writeFileSync(path.join(outDir, itemImageFile(name)), Buffer.from(await res.arrayBuffer()));
          downloaded++;
        } catch (err) {
          missing.push(`${name} (${err.message})`);
        }
      }
    })
  );

  console.log(`${names.size} item names, ${downloaded} images downloaded, ${names.size - downloaded - missing.length} already present.`);
  if (missing.length) {
    console.log(`Not on Nexon's CDN either (a different spelling may exist, see ItemNameEquivalents):\n  ${missing.sort().join("\n  ")}`);
  }
})();
