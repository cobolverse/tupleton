// pack.js: tupleton.pack (written by tools/pack.mjs) back into a directory tree.
import { Tree } from "./wasi.js";

/** bytes: the gzipped pack. Returns a Tree with /data and /share. */
export async function unpack(bytes) {
  const raw = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
  return readPack(raw);
}

/** The pack, already unzipped. */
export function readPack(raw) {
  const v = new DataView(raw.buffer, raw.byteOffset, raw.byteLength), dec = new TextDecoder();
  if (dec.decode(raw.subarray(0, 4)) !== "TUPL") throw new Error("not a Tupleton pack");
  const n = v.getUint32(4, true), tree = new Tree();
  let at = 8;
  for (let i = 0; i < n; i++) {
    const pl = v.getUint32(at, true); at += 4;
    const path = dec.decode(raw.subarray(at, at + pl)); at += pl;
    const size = v.getUint32(at, true); at += 4;
    if (path.endsWith("/")) tree.mkdirs(path);
    else { tree.write(path, raw.slice(at, at + size)); at += size; }
  }
  return tree;
}
