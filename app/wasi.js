// wasi.js: WASI preview1 for the browser, with a real directory tree in memory.
//
// PostgreSQL's data directory is a tree of files: base/<db>/<relfilenode>, pg_wal/, pg_xact/,
// global/pg_control. The COBOL under PostgreSQL (cobolc's wasi.cob) turns each of PostgreSQL's
// system calls into GnuCOBOL's byte-stream routines, which wasi-libc turns into these calls. So
// every page PostgreSQL writes arrives here, as bytes, and stays here between runs: the city is
// drawn from this tree.
//
// The preopen is "/" (fd 3), and the program runs with COBOLC_ROOT=1, so its absolute paths
// (/share/postgresql, /data) are paths in this tree.

export class Exit extends Error {
  constructor(code) { super(`exit(${code})`); this.code = code; }
}

const E = { SUCCESS: 0, ACCES: 2, BADF: 8, EXIST: 20, INVAL: 28, IO: 29, ISDIR: 31, MFILE: 33,
  NOENT: 44, NOSYS: 52, NOTDIR: 54, NOTEMPTY: 55, NOTSUP: 58, SPIPE: 70 };
const FT = { CHAR: 2, DIR: 3, FILE: 4 };
const enc = new TextEncoder(), dec = new TextDecoder();

/** A directory tree: { kind: "dir", kids: Map } and { kind: "file", data: Uint8Array, size }. */
export class Tree {
  constructor() { this.root = { kind: "dir", kids: new Map() }; this.writes = new Map(); }
  static parts(path) { return path.split("/").filter((p) => p && p !== "."); }
  /** The node at path, or null. ".." goes up, as the C library expects, and "file/." or
   *  "file/" is no path at all (ENOTDIR): GnuCOBOL tells a directory from a file that way. */
  find(path) {
    const stack = [this.root];
    const raw = path.split("/"), parts = raw.filter((p) => p && p !== ".");
    const wantsDir = raw.length > 1 && (raw[raw.length - 1] === "" || raw[raw.length - 1] === ".") && parts.length > 0;
    for (const p of parts) {
      if (p === "..") { if (stack.length > 1) stack.pop(); continue; }
      const top = stack[stack.length - 1];
      if (top.kind !== "dir") return null;
      const next = top.kids.get(p);
      if (!next) return null;
      stack.push(next);
    }
    const found = stack[stack.length - 1];
    return wantsDir && found.kind !== "dir" ? null : found;
  }
  /** The parent directory of path and the last name in it, or null. */
  parent(path) {
    const parts = Tree.parts(path), name = parts.pop();
    if (!name || name === "..") return null;
    const dir = this.find(parts.join("/"));
    return dir && dir.kind === "dir" ? { dir, name } : null;
  }
  mkdirs(path) {
    let d = this.root;
    for (const p of Tree.parts(path)) {
      let n = d.kids.get(p);
      if (!n) { n = { kind: "dir", kids: new Map() }; d.kids.set(p, n); }
      d = n;
    }
    return d;
  }
  write(path, bytes) {
    const parts = Tree.parts(path), name = parts.pop(), d = this.mkdirs(parts.join("/"));
    d.kids.set(name, { kind: "file", data: bytes, size: bytes.length });
  }
  read(path) { const f = this.find(path); return f && f.kind === "file" ? f.data.subarray(0, f.size) : null; }
  list(path) { const d = this.find(path); return d && d.kind === "dir" ? [...d.kids.keys()].sort() : []; }
  /** Every file, as [path, bytes], for a snapshot. */
  *files(node = this.root, at = "") {
    for (const [name, n] of node.kids) {
      const p = at ? `${at}/${name}` : name;
      if (n.kind === "dir") { yield [p + "/", null]; yield* this.files(n, p); }
      else yield [p, n.data.subarray(0, n.size)];
    }
  }
}

export class WASI {
  static inos = new WeakMap(); static lastIno = 0; static stdio = {};
  /** tree: a Tree; stdin: Uint8Array; stdout/stderr: (bytes) => void */
  constructor({ args = ["prog"], env = {}, tree = new Tree(), stdin = null, stdout = () => {}, stderr = () => {}, onTick = null } = {}) {
    this.onTick = onTick; this.tickAt = 0; this.total = 0;
    this.args = args;
    this.env = Object.entries(env).map(([k, v]) => `${k}=${v}`);
    this.tree = tree;
    this.stdin = stdin; this.stdinPos = 0;
    this.out = { 1: stdout, 2: stderr };
    this.fds = new Map([[0, { kind: "stdio" }], [1, { kind: "stdio" }], [2, { kind: "stdio" }], [3, { kind: "dir", node: tree.root, path: "" }]]);
    this.memory = null;
    this.calls = new Map();     // syscall -> count
    this.touched = new Map();   // path -> { reads, writes } of this run, for the city
  }

  get view() { return new DataView(this.memory.buffer); }
  get bytes() { return new Uint8Array(this.memory.buffer); }
  str(ptr, len) { return dec.decode(this.bytes.subarray(ptr, ptr + len)); }
  /** A path relative to directory fd, as a path from the root. */
  resolve(dirfd, path) {
    const d = this.fds.get(dirfd);
    if (!d || d.kind !== "dir") return null;
    const p = path.startsWith("/") ? path : (d.path ? `${d.path}/${path}` : path);
    const out = [];
    for (const part of Tree.parts(p)) { if (part === "..") out.pop(); else out.push(part); }
    // keep a trailing "/" or "/.": it says the path must be a directory
    return out.join("/") + (out.length && /\/\.?$/.test(path) ? "/." : "");
  }
  note(path, what, n) {
    let t = this.touched.get(path);
    if (!t) this.touched.set(path, (t = { reads: 0, writes: 0, bytesRead: 0, bytesWritten: 0 }));
    t[what]++; t[what === "reads" ? "bytesRead" : "bytesWritten"] += n;
  }
  iovs(ptr, n) {
    const v = this.view, out = [];
    for (let i = 0; i < n; i++) out.push([v.getUint32(ptr + 8 * i, true), v.getUint32(ptr + 8 * i + 4, true)]);
    return out;
  }
  static grow(f, need) {
    if (need <= f.data.length) return;
    const d = new Uint8Array(Math.max(need, f.data.length * 2, 8192));
    d.set(f.data.subarray(0, f.size));
    f.data = d;
  }
  /** A node's inode number: its own, for life, so PostgreSQL can tell two files apart by it. */
  static ino(node) {
    let n = WASI.inos.get(node);
    if (!n) WASI.inos.set(node, (n = ++WASI.lastIno));
    return n;
  }
  filestat(ptr, node) {
    const ino = WASI.ino(node);
    const v = this.view;
    for (let i = 0; i < 64; i += 8) v.setBigUint64(ptr + i, 0n, true);
    v.setBigUint64(ptr + 8, BigInt(ino), true);
    v.setUint8(ptr + 16, node.kind === "dir" ? FT.DIR : node.kind === "file" ? FT.FILE : FT.CHAR);
    v.setBigUint64(ptr + 24, 1n, true);
    v.setBigUint64(ptr + 32, BigInt(node.kind === "file" ? node.size : 0), true);
    const now = BigInt(Date.now()) * 1000000n;
    v.setBigUint64(ptr + 40, now, true); v.setBigUint64(ptr + 48, now, true); v.setBigUint64(ptr + 56, now, true);
  }
  newFd(entry) { let fd = 4; while (this.fds.has(fd)) fd++; this.fds.set(fd, entry); return fd; }

  read(f, p, len) {
    const n = Math.max(0, Math.min(len, f.node.size - f.pos));
    this.bytes.set(f.node.data.subarray(f.pos, f.pos + n), p);
    f.pos += n;
    return n;
  }
  write(f, p, len) {
    const pos = f.append ? f.node.size : f.pos;
    WASI.grow(f.node, pos + len);
    f.node.data.set(this.bytes.subarray(p, p + len), pos);
    f.pos = pos + len;
    if (f.pos > f.node.size) f.node.size = f.pos;
    return len;
  }

  imports() {
    const w = this;
    const impl = {
      args_sizes_get(argc, size) {
        w.view.setUint32(argc, w.args.length, true);
        w.view.setUint32(size, w.args.reduce((n, a) => n + enc.encode(a).length + 1, 0), true);
        return E.SUCCESS;
      },
      args_get(argv, buf) { return w.strings(w.args, argv, buf); },
      environ_sizes_get(n, size) {
        w.view.setUint32(n, w.env.length, true);
        w.view.setUint32(size, w.env.reduce((s, a) => s + enc.encode(a).length + 1, 0), true);
        return E.SUCCESS;
      },
      environ_get(envp, buf) { return w.strings(w.env, envp, buf); },
      clock_res_get(id, res) { w.view.setBigUint64(res, 1000n, true); return E.SUCCESS; },
      clock_time_get(id, precision, time) {
        const ns = id === 0 ? BigInt(Date.now()) * 1000000n : BigInt(Math.round(performance.now() * 1e6));
        w.view.setBigUint64(time, ns, true);
        return E.SUCCESS;
      },
      fd_write(fd, iovs, n, nwritten) {
        const f = w.fds.get(fd);
        if (!f) return E.BADF;
        let total = 0;
        for (const [p, len] of w.iovs(iovs, n)) {
          if (f.kind === "stdio") (w.out[fd] || (() => {}))(w.bytes.slice(p, p + len));
          else if (f.kind === "file") w.write(f, p, len);
          else return E.BADF;
          total += len;
        }
        if (f.kind === "file") w.note(f.path, "writes", total);
        w.view.setUint32(nwritten, total, true);
        return E.SUCCESS;
      },
      fd_pwrite(fd, iovs, n, offset, nwritten) {
        const f = w.fds.get(fd);
        if (!f || f.kind !== "file") return E.BADF;
        const save = f.pos, app = f.append;
        f.pos = Number(offset); f.append = false;
        let total = 0;
        for (const [p, len] of w.iovs(iovs, n)) total += w.write(f, p, len);
        f.pos = save; f.append = app;
        w.note(f.path, "writes", total);
        w.view.setUint32(nwritten, total, true);
        return E.SUCCESS;
      },
      fd_read(fd, iovs, n, nread) {
        const f = w.fds.get(fd);
        if (!f) return E.BADF;
        let total = 0;
        for (const [p, len] of w.iovs(iovs, n)) {
          let got;
          if (f.kind === "stdio" && (fd === 0 || f.stdin)) {
            const src = w.stdin ? w.stdin.subarray(w.stdinPos, w.stdinPos + len) : new Uint8Array(0);
            w.bytes.set(src, p); w.stdinPos += src.length; got = src.length;
          } else if (f.kind === "file") got = w.read(f, p, len);
          else return f.kind === "dir" ? E.ISDIR : E.BADF;
          total += got;
          if (got < len) break;
        }
        if (f.kind === "file") w.note(f.path, "reads", total);
        w.view.setUint32(nread, total, true);
        return E.SUCCESS;
      },
      fd_pread(fd, iovs, n, offset, nread) {
        const f = w.fds.get(fd);
        if (!f || f.kind !== "file") return E.BADF;
        const save = f.pos; f.pos = Number(offset);
        let total = 0;
        for (const [p, len] of w.iovs(iovs, n)) { const got = w.read(f, p, len); total += got; if (got < len) break; }
        f.pos = save;
        w.note(f.path, "reads", total);
        w.view.setUint32(nread, total, true);
        return E.SUCCESS;
      },
      fd_seek(fd, offset, whence, newoff) {
        const f = w.fds.get(fd);
        if (!f) return E.BADF;
        if (f.kind !== "file") return E.SPIPE;
        const base = whence === 0 ? 0 : whence === 1 ? f.pos : f.node.size;
        const pos = base + Number(offset);
        if (pos < 0) return E.INVAL;
        f.pos = pos;
        w.view.setBigUint64(newoff, BigInt(pos), true);
        return E.SUCCESS;
      },
      fd_tell(fd, off) {
        const f = w.fds.get(fd);
        if (!f || f.kind !== "file") return E.BADF;
        w.view.setBigUint64(off, BigInt(f.pos), true);
        return E.SUCCESS;
      },
      fd_close(fd) { return fd > 3 && w.fds.delete(fd) ? E.SUCCESS : fd <= 3 ? E.SUCCESS : E.BADF; },
      fd_sync() { return E.SUCCESS; },
      fd_datasync() { return E.SUCCESS; },
      fd_advise() { return E.SUCCESS; },
      fd_allocate(fd, offset, len) {
        const f = w.fds.get(fd);
        if (!f || f.kind !== "file") return E.BADF;
        const end = Number(offset) + Number(len);
        if (end > f.node.size) { WASI.grow(f.node, end); f.node.data.fill(0, f.node.size, end); f.node.size = end; }
        return E.SUCCESS;
      },
      fd_fdstat_set_flags(fd, flags) { const f = w.fds.get(fd); if (f) f.append = !!(flags & 1); return E.SUCCESS; },
      fd_fdstat_get(fd, ptr) {
        const f = w.fds.get(fd);
        if (!f) return E.BADF;
        const v = w.view;
        for (let i = 0; i < 24; i += 8) v.setBigUint64(ptr + i, 0n, true);
        v.setUint8(ptr, f.kind === "stdio" ? FT.CHAR : f.kind === "dir" ? FT.DIR : FT.FILE);
        v.setUint16(ptr + 2, f.append ? 1 : 0, true);
        // standard input and output are terminals, with no seek or tell rights: so the C
        // library line-buffers stdout, and what is written to stdout and to stderr arrives in
        // the order it was written
        const rights = f.kind === "stdio" ? 0n : 0xffffffffffffffffn;
        v.setBigUint64(ptr + 8, rights, true);
        v.setBigUint64(ptr + 16, rights, true);
        return E.SUCCESS;
      },
      fd_filestat_get(fd, ptr) {
        const f = w.fds.get(fd);
        if (!f) return E.BADF;
        w.filestat(ptr, f.kind === "stdio" ? (WASI.stdio[fd] ||= { kind: "char" }) : f.node);
        return E.SUCCESS;
      },
      fd_filestat_set_size(fd, size) {
        const f = w.fds.get(fd);
        if (!f || f.kind !== "file") return E.BADF;
        const n = Number(size);
        WASI.grow(f.node, n);
        if (n > f.node.size) f.node.data.fill(0, f.node.size, n);
        f.node.size = n;
        w.note(f.path, "writes", 0);
        return E.SUCCESS;
      },
      fd_filestat_set_times() { return E.SUCCESS; },
      fd_prestat_get(fd, ptr) {
        if (fd !== 3) return E.BADF;
        w.view.setUint8(ptr, 0);
        w.view.setUint32(ptr + 4, 1, true);
        return E.SUCCESS;
      },
      fd_prestat_dir_name(fd, ptr, len) {
        if (fd !== 3) return E.BADF;
        w.bytes.set(enc.encode("/").subarray(0, len), ptr);
        return E.SUCCESS;
      },
      fd_readdir(fd, buf, len, cookie, used) {
        const f = w.fds.get(fd);
        if (!f || f.kind !== "dir") return E.BADF;
        const names = [".", "..", ...f.node.kids.keys()];
        let at = 0;
        const out = w.bytes, v = w.view;
        for (let i = Number(cookie); i < names.length && at < len; i++) {
          const name = enc.encode(names[i]), kid = i < 2 ? { kind: "dir" } : f.node.kids.get(names[i]);
          const ent = new Uint8Array(24 + name.length), ev = new DataView(ent.buffer);
          ev.setBigUint64(0, BigInt(i + 1), true);
          ev.setBigUint64(8, BigInt(i + 1), true);
          ev.setUint32(16, name.length, true);
          ev.setUint8(20, kid.kind === "dir" ? FT.DIR : FT.FILE);
          ent.set(name, 24);
          const n = Math.min(ent.length, len - at);
          out.set(ent.subarray(0, n), buf + at);
          at += n;
        }
        v.setUint32(used, at, true);
        return E.SUCCESS;
      },
      path_open(dirfd, dirflags, path, pathLen, oflags, rb, ri, fdflags, fdOut) {
        const p = w.resolve(dirfd, w.str(path, pathLen));
        if (p === null) return E.BADF;
        // cobolc's WASI layer reads its standard input as the file /dev/stdin
        if (p === "dev/stdin") { w.view.setUint32(fdOut, w.newFd({ kind: "stdio", stdin: true }), true); return E.SUCCESS; }
        let node = w.tree.find(p);
        if (node && (oflags & 1) && (oflags & 4)) return E.EXIST;
        if (!node) {
          if (!(oflags & 1)) return E.NOENT;
          const at = w.tree.parent(p);
          if (!at) return E.NOENT;
          node = { kind: "file", data: new Uint8Array(0), size: 0 };
          at.dir.kids.set(at.name, node);
        }
        if (node.kind === "dir") {
          const fd = w.newFd({ kind: "dir", node, path: p });
          w.view.setUint32(fdOut, fd, true);
          return E.SUCCESS;
        }
        if (oflags & 2) return E.NOTDIR;
        if (oflags & 8) node.size = 0;
        const fd = w.newFd({ kind: "file", node, pos: 0, append: !!(fdflags & 1), path: p });
        w.view.setUint32(fdOut, fd, true);
        return E.SUCCESS;
      },
      path_filestat_get(dirfd, flags, path, pathLen, ptr) {
        const p = w.resolve(dirfd, w.str(path, pathLen));
        const node = p === "dev/stdin" ? (WASI.stdio[0] ||= { kind: "char" }) : p === null ? null : w.tree.find(p);
        if (!node) return E.NOENT;
        w.filestat(ptr, node);
        return E.SUCCESS;
      },
      path_filestat_set_times() { return E.SUCCESS; },
      path_create_directory(dirfd, path, pathLen) {
        const p = w.resolve(dirfd, w.str(path, pathLen));
        if (p === null) return E.BADF;
        if (w.tree.find(p)) return E.EXIST;
        const at = w.tree.parent(p);
        if (!at) return E.NOENT;
        at.dir.kids.set(at.name, { kind: "dir", kids: new Map() });
        return E.SUCCESS;
      },
      path_remove_directory(dirfd, path, pathLen) {
        const p = w.resolve(dirfd, w.str(path, pathLen)), at = p === null ? null : w.tree.parent(p);
        const node = at && at.dir.kids.get(at.name);
        if (!node) return E.NOENT;
        if (node.kind !== "dir") return E.NOTDIR;
        if (node.kids.size) return E.NOTEMPTY;
        at.dir.kids.delete(at.name);
        return E.SUCCESS;
      },
      path_unlink_file(dirfd, path, pathLen) {
        const p = w.resolve(dirfd, w.str(path, pathLen)), at = p === null ? null : w.tree.parent(p);
        const node = at && at.dir.kids.get(at.name);
        if (!node) return E.NOENT;
        if (node.kind === "dir") return E.ISDIR;
        at.dir.kids.delete(at.name);
        w.note(p, "writes", 0);
        return E.SUCCESS;
      },
      path_rename(fd1, p1, l1, fd2, p2, l2) {
        const a = w.resolve(fd1, w.str(p1, l1)), b = w.resolve(fd2, w.str(p2, l2));
        const from = a === null ? null : w.tree.parent(a), to = b === null ? null : w.tree.parent(b);
        const node = from && from.dir.kids.get(from.name);
        if (!node || !to) return E.NOENT;
        from.dir.kids.delete(from.name);
        to.dir.kids.set(to.name, node);
        w.note(b, "writes", 0);
        return E.SUCCESS;
      },
      path_readlink() { return E.INVAL; },
      poll_oneoff(inp, out, n, nevents) {
        // only clock subscriptions matter here (pg_usleep): report them due at once
        const v = w.view;
        for (let i = 0; i < n; i++) {
          v.setBigUint64(out + 32 * i, v.getBigUint64(inp + 48 * i, true), true);
          v.setUint16(out + 32 * i + 8, 0, true);
          v.setUint8(out + 32 * i + 10, v.getUint8(inp + 48 * i + 8));
        }
        v.setUint32(nevents, n, true);
        return E.SUCCESS;
      },
      random_get(buf, len) {
        for (let i = 0; i < len; i += 65536) crypto.getRandomValues(w.bytes.subarray(buf + i, buf + Math.min(len, i + 65536)));
        return E.SUCCESS;
      },
      sched_yield() { return E.SUCCESS; },
      proc_exit(code) { throw new Exit(code); },
    };
    const counted = {};
    for (const [k, f] of Object.entries(impl)) counted[k] = (...a) => {
      w.calls.set(k, (w.calls.get(k) || 0) + 1);
      // every two seconds, say how far the program has got: the page shows it while a run is long
      if (w.onTick && (++w.total & 255) === 0) { const now = performance.now(); if (now - w.tickAt > 2000) { w.tickAt = now; w.onTick({ calls: w.total, call: k }); } }
      return f(...a);
    };
    return {
      wasi_snapshot_preview1: new Proxy(counted, {
        get(t, name) {
          if (name in t) return t[name];
          return (...a) => { console.warn(`WASI ${String(name)}(${a.join(", ")}): not here (ENOSYS)`); return E.NOSYS; };
        },
      }),
    };
  }

  strings(list, ptrs, buf) {
    const v = this.view;
    list.forEach((s, i) => {
      const b = enc.encode(s + "\0");
      v.setUint32(ptrs + 4 * i, buf, true);
      this.bytes.set(b, buf);
      buf += b.length;
    });
    return E.SUCCESS;
  }
}
