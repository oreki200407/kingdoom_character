/**
 * Splits an exported modification.json into the per-topic files under data/.
 * Usage: npm run split -- [path/to/modification.json]
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
    DOCUMENT_DATA_FILES,
    splitDocument,
    validateDocument,
} from "../js/data/model.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourceArg = process.argv[2];
const source = sourceArg
    ? resolve(process.cwd(), sourceArg)
    : join(root, "modification.json");

let parsed;
try {
    parsed = JSON.parse(readFileSync(source, "utf8"));
} catch (error) {
    console.error(
        `無法讀取或解析 ${source}：${error instanceof Error ? error.message : error}`,
    );
    process.exit(1);
}
const problem = validateDocument(parsed);
if (problem) {
    console.error(`文件格式不符：${problem}`);
    process.exit(1);
}

const parts = splitDocument(parsed);
const dataDir = join(root, "data");
mkdirSync(dataDir, { recursive: true });
for (const { key, file } of DOCUMENT_DATA_FILES) {
    writeFileSync(
        join(dataDir, file),
        `${JSON.stringify(parts[key], null, 2)}\n`,
    );
}
console.log(
    `已更新 data/ 內的 ${DOCUMENT_DATA_FILES.length} 個資料檔（來源：${source}）。`,
);
