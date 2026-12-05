#!/usr/bin/env node
import { createRequire as __okfSkillCreateRequire } from 'node:module'; const require = __okfSkillCreateRequire(import.meta.url);

// okf-core/cli.mjs
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as join3 } from "node:path";
import { fileURLToPath } from "node:url";

// okf-core/vendor/okforest.mjs
import { createRequire as __okfCreateRequire } from "node:module";
import { readFile as bg, readdir as kg } from "node:fs/promises";
import { join as Eu } from "node:path";
var require2 = __okfCreateRequire(import.meta.url);
var Du = Object.create;
var Sr = Object.defineProperty;
var Mu = Object.getOwnPropertyDescriptor;
var Pu = Object.getOwnPropertyNames;
var Fu = Object.getPrototypeOf;
var _u = Object.prototype.hasOwnProperty;
var on = ((e) => typeof require2 < "u" ? require2 : typeof Proxy < "u" ? new Proxy(e, { get: (t, n) => (typeof require2 < "u" ? require2 : t)[n] }) : e)(function(e) {
  if (typeof require2 < "u") return require2.apply(this, arguments);
  throw Error('Dynamic require of "' + e + '" is not supported');
});
var L = (e, t) => () => (t || e((t = { exports: {} }).exports, t), t.exports);
var Bu = (e, t) => {
  for (var n in t) Sr(e, n, { get: t[n], enumerable: true });
};
var Ru = (e, t, n, r) => {
  if (t && typeof t == "object" || typeof t == "function") for (let i of Pu(t)) !_u.call(e, i) && i !== n && Sr(e, i, { get: () => t[i], enumerable: !(r = Mu(t, i)) || r.enumerable });
  return e;
};
var js = (e, t, n) => (n = e != null ? Du(Fu(e)) : {}, Ru(t || !e || !e.__esModule ? Sr(n, "default", { value: e, enumerable: true }) : n, e));
var z = L((Q) => {
  "use strict";
  var Kr = /* @__PURE__ */ Symbol.for("yaml.alias"), ko = /* @__PURE__ */ Symbol.for("yaml.document"), bn = /* @__PURE__ */ Symbol.for("yaml.map"), wo = /* @__PURE__ */ Symbol.for("yaml.pair"), Yr = /* @__PURE__ */ Symbol.for("yaml.scalar"), kn = /* @__PURE__ */ Symbol.for("yaml.seq"), qe = /* @__PURE__ */ Symbol.for("yaml.node.type"), If = (e) => !!e && typeof e == "object" && e[qe] === Kr, Of = (e) => !!e && typeof e == "object" && e[qe] === ko, Df = (e) => !!e && typeof e == "object" && e[qe] === bn, Mf = (e) => !!e && typeof e == "object" && e[qe] === wo, So = (e) => !!e && typeof e == "object" && e[qe] === Yr, Pf = (e) => !!e && typeof e == "object" && e[qe] === kn;
  function xo(e) {
    if (e && typeof e == "object") switch (e[qe]) {
      case bn:
      case kn:
        return true;
    }
    return false;
  }
  function Ff(e) {
    if (e && typeof e == "object") switch (e[qe]) {
      case Kr:
      case bn:
      case Yr:
      case kn:
        return true;
    }
    return false;
  }
  var _f = (e) => (So(e) || xo(e)) && !!e.anchor;
  Q.ALIAS = Kr;
  Q.DOC = ko;
  Q.MAP = bn;
  Q.NODE_TYPE = qe;
  Q.PAIR = wo;
  Q.SCALAR = Yr;
  Q.SEQ = kn;
  Q.hasAnchor = _f;
  Q.isAlias = If;
  Q.isCollection = xo;
  Q.isDocument = Of;
  Q.isMap = Df;
  Q.isNode = Ff;
  Q.isPair = Mf;
  Q.isScalar = So;
  Q.isSeq = Pf;
});
var qt = L((Hr) => {
  "use strict";
  var G = z(), se = /* @__PURE__ */ Symbol("break visit"), vo = /* @__PURE__ */ Symbol("skip children"), ke = /* @__PURE__ */ Symbol("remove node");
  function wn(e, t) {
    let n = Eo(t);
    G.isDocument(e) ? rt(null, e.contents, n, Object.freeze([e])) === ke && (e.contents = null) : rt(null, e, n, Object.freeze([]));
  }
  wn.BREAK = se;
  wn.SKIP = vo;
  wn.REMOVE = ke;
  function rt(e, t, n, r) {
    let i = qo(e, t, n, r);
    if (G.isNode(i) || G.isPair(i)) return Ao(e, r, i), rt(e, i, n, r);
    if (typeof i != "symbol") {
      if (G.isCollection(t)) {
        r = Object.freeze(r.concat(t));
        for (let s = 0; s < t.items.length; ++s) {
          let o = rt(s, t.items[s], n, r);
          if (typeof o == "number") s = o - 1;
          else {
            if (o === se) return se;
            o === ke && (t.items.splice(s, 1), s -= 1);
          }
        }
      } else if (G.isPair(t)) {
        r = Object.freeze(r.concat(t));
        let s = rt("key", t.key, n, r);
        if (s === se) return se;
        s === ke && (t.key = null);
        let o = rt("value", t.value, n, r);
        if (o === se) return se;
        o === ke && (t.value = null);
      }
    }
    return i;
  }
  async function Sn(e, t) {
    let n = Eo(t);
    G.isDocument(e) ? await it(null, e.contents, n, Object.freeze([e])) === ke && (e.contents = null) : await it(null, e, n, Object.freeze([]));
  }
  Sn.BREAK = se;
  Sn.SKIP = vo;
  Sn.REMOVE = ke;
  async function it(e, t, n, r) {
    let i = await qo(e, t, n, r);
    if (G.isNode(i) || G.isPair(i)) return Ao(e, r, i), it(e, i, n, r);
    if (typeof i != "symbol") {
      if (G.isCollection(t)) {
        r = Object.freeze(r.concat(t));
        for (let s = 0; s < t.items.length; ++s) {
          let o = await it(s, t.items[s], n, r);
          if (typeof o == "number") s = o - 1;
          else {
            if (o === se) return se;
            o === ke && (t.items.splice(s, 1), s -= 1);
          }
        }
      } else if (G.isPair(t)) {
        r = Object.freeze(r.concat(t));
        let s = await it("key", t.key, n, r);
        if (s === se) return se;
        s === ke && (t.key = null);
        let o = await it("value", t.value, n, r);
        if (o === se) return se;
        o === ke && (t.value = null);
      }
    }
    return i;
  }
  function Eo(e) {
    return typeof e == "object" && (e.Collection || e.Node || e.Value) ? Object.assign({ Alias: e.Node, Map: e.Node, Scalar: e.Node, Seq: e.Node }, e.Value && { Map: e.Value, Scalar: e.Value, Seq: e.Value }, e.Collection && { Map: e.Collection, Seq: e.Collection }, e) : e;
  }
  function qo(e, t, n, r) {
    if (typeof n == "function") return n(e, t, r);
    if (G.isMap(t)) return n.Map?.(e, t, r);
    if (G.isSeq(t)) return n.Seq?.(e, t, r);
    if (G.isPair(t)) return n.Pair?.(e, t, r);
    if (G.isScalar(t)) return n.Scalar?.(e, t, r);
    if (G.isAlias(t)) return n.Alias?.(e, t, r);
  }
  function Ao(e, t, n) {
    let r = t[t.length - 1];
    if (G.isCollection(r)) r.items[e] = n;
    else if (G.isPair(r)) e === "key" ? r.key = n : r.value = n;
    else if (G.isDocument(r)) r.contents = n;
    else {
      let i = G.isAlias(r) ? "alias" : "scalar";
      throw new Error(`Cannot replace node with ${i} parent`);
    }
  }
  Hr.visit = wn;
  Hr.visitAsync = Sn;
});
var Jr = L((To) => {
  "use strict";
  var Lo = z(), Bf = qt(), Rf = { "!": "%21", ",": "%2C", "[": "%5B", "]": "%5D", "{": "%7B", "}": "%7D" }, $f = (e) => e.replace(/[!,[\]{}]/g, (t) => Rf[t]), At = class e {
    constructor(t, n) {
      this.docStart = null, this.docEnd = false, this.yaml = Object.assign({}, e.defaultYaml, t), this.tags = Object.assign({}, e.defaultTags, n);
    }
    clone() {
      let t = new e(this.yaml, this.tags);
      return t.docStart = this.docStart, t;
    }
    atDocument() {
      let t = new e(this.yaml, this.tags);
      switch (this.yaml.version) {
        case "1.1":
          this.atNextDocument = true;
          break;
        case "1.2":
          this.atNextDocument = false, this.yaml = { explicit: e.defaultYaml.explicit, version: "1.2" }, this.tags = Object.assign({}, e.defaultTags);
          break;
      }
      return t;
    }
    add(t, n) {
      this.atNextDocument && (this.yaml = { explicit: e.defaultYaml.explicit, version: "1.1" }, this.tags = Object.assign({}, e.defaultTags), this.atNextDocument = false);
      let r = t.trim().split(/[ \t]+/), i = r.shift();
      switch (i) {
        case "%TAG": {
          if (r.length !== 2 && (n(0, "%TAG directive should contain exactly two parts"), r.length < 2)) return false;
          let [s, o] = r;
          return this.tags[s] = o, true;
        }
        case "%YAML": {
          if (this.yaml.explicit = true, r.length !== 1) return n(0, "%YAML directive should contain exactly one part"), false;
          let [s] = r;
          if (s === "1.1" || s === "1.2") return this.yaml.version = s, true;
          {
            let o = /^\d+\.\d+$/.test(s);
            return n(6, `Unsupported YAML version ${s}`, o), false;
          }
        }
        default:
          return n(0, `Unknown directive ${i}`, true), false;
      }
    }
    tagName(t, n) {
      if (t === "!") return "!";
      if (t[0] !== "!") return n(`Not a valid tag: ${t}`), null;
      if (t[1] === "<") {
        let o = t.slice(2, -1);
        return o === "!" || o === "!!" ? (n(`Verbatim tags aren't resolved, so ${t} is invalid.`), null) : (t[t.length - 1] !== ">" && n("Verbatim tags must end with a >"), o);
      }
      let [, r, i] = t.match(/^(.*!)([^!]*)$/s);
      i || n(`The ${t} tag has no suffix`);
      let s = this.tags[r];
      if (s) try {
        return s + decodeURIComponent(i);
      } catch (o) {
        return n(String(o)), null;
      }
      return r === "!" ? t : (n(`Could not resolve tag: ${t}`), null);
    }
    tagString(t) {
      for (let [n, r] of Object.entries(this.tags)) if (t.startsWith(r)) return n + $f(t.substring(r.length));
      return t[0] === "!" ? t : `!<${t}>`;
    }
    toString(t) {
      let n = this.yaml.explicit ? [`%YAML ${this.yaml.version || "1.2"}`] : [], r = Object.entries(this.tags), i;
      if (t && r.length > 0 && Lo.isNode(t.contents)) {
        let s = {};
        Bf.visit(t.contents, (o, a) => {
          Lo.isNode(a) && a.tag && (s[a.tag] = true);
        }), i = Object.keys(s);
      } else i = [];
      for (let [s, o] of r) s === "!!" && o === "tag:yaml.org,2002:" || (!t || i.some((a) => a.startsWith(o))) && n.push(`%TAG ${s} ${o}`);
      return n.join(`
`);
    }
  };
  At.defaultYaml = { explicit: false, version: "1.2" };
  At.defaultTags = { "!!": "tag:yaml.org,2002:" };
  To.Directives = At;
});
var xn = L((Lt) => {
  "use strict";
  var No = z(), zf = qt();
  function jf(e) {
    if (/[\x00-\x19\s,[\]{}]/.test(e)) {
      let n = `Anchor must not contain whitespace or control characters: ${JSON.stringify(e)}`;
      throw new Error(n);
    }
    return true;
  }
  function Co(e) {
    let t = /* @__PURE__ */ new Set();
    return zf.visit(e, { Value(n, r) {
      r.anchor && t.add(r.anchor);
    } }), t;
  }
  function Io(e, t) {
    for (let n = 1; ; ++n) {
      let r = `${e}${n}`;
      if (!t.has(r)) return r;
    }
  }
  function Vf(e, t) {
    let n = [], r = /* @__PURE__ */ new Map(), i = null;
    return { onAnchor: (s) => {
      n.push(s), i ?? (i = Co(e));
      let o = Io(t, i);
      return i.add(o), o;
    }, setAnchors: () => {
      for (let s of n) {
        let o = r.get(s);
        if (typeof o == "object" && o.anchor && (No.isScalar(o.node) || No.isCollection(o.node))) o.node.anchor = o.anchor;
        else {
          let a = new Error("Failed to resolve repeated object (this should not happen)");
          throw a.source = s, a;
        }
      }
    }, sourceObjects: r };
  }
  Lt.anchorIsValid = jf;
  Lt.anchorNames = Co;
  Lt.createNodeAnchors = Vf;
  Lt.findNewAnchor = Io;
});
var Gr = L((Oo) => {
  "use strict";
  function Tt(e, t, n, r) {
    if (r && typeof r == "object") if (Array.isArray(r)) for (let i = 0, s = r.length; i < s; ++i) {
      let o = r[i], a = Tt(e, r, String(i), o);
      a === void 0 ? delete r[i] : a !== o && (r[i] = a);
    }
    else if (r instanceof Map) for (let i of Array.from(r.keys())) {
      let s = r.get(i), o = Tt(e, r, i, s);
      o === void 0 ? r.delete(i) : o !== s && r.set(i, o);
    }
    else if (r instanceof Set) for (let i of Array.from(r)) {
      let s = Tt(e, r, i, i);
      s === void 0 ? r.delete(i) : s !== i && (r.delete(i), r.add(s));
    }
    else for (let [i, s] of Object.entries(r)) {
      let o = Tt(e, r, i, s);
      o === void 0 ? delete r[i] : o !== s && (r[i] = o);
    }
    return e.call(t, n, r);
  }
  Oo.applyReviver = Tt;
});
var Ie = L((Mo) => {
  "use strict";
  var Uf = z();
  function Do(e, t, n) {
    if (Array.isArray(e)) return e.map((r, i) => Do(r, String(i), n));
    if (e && typeof e.toJSON == "function") {
      if (!n || !Uf.hasAnchor(e)) return e.toJSON(t, n);
      let r = { aliasCount: 0, count: 1, res: void 0 };
      n.anchors.set(e, r), n.onCreate = (s) => {
        r.res = s, delete n.onCreate;
      };
      let i = e.toJSON(t, n);
      return n.onCreate && n.onCreate(i), i;
    }
    return typeof e == "bigint" && !n?.keep ? Number(e) : e;
  }
  Mo.toJS = Do;
});
var vn = L((Fo) => {
  "use strict";
  var Kf = Gr(), Po = z(), Yf = Ie(), Wr = class {
    constructor(t) {
      Object.defineProperty(this, Po.NODE_TYPE, { value: t });
    }
    clone() {
      let t = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
      return this.range && (t.range = this.range.slice()), t;
    }
    toJS(t, { mapAsMap: n, maxAliasCount: r, onAnchor: i, reviver: s } = {}) {
      if (!Po.isDocument(t)) throw new TypeError("A document argument is required");
      let o = { anchors: /* @__PURE__ */ new Map(), doc: t, keep: true, mapAsMap: n === true, mapKeyWarned: false, maxAliasCount: typeof r == "number" ? r : 100 }, a = Yf.toJS(this, "", o);
      if (typeof i == "function") for (let { count: l, res: u } of o.anchors.values()) i(u, l);
      return typeof s == "function" ? Kf.applyReviver(s, { "": a }, "", a) : a;
    }
  };
  Fo.NodeBase = Wr;
});
var Nt = L((_o) => {
  "use strict";
  var Hf = xn(), Jf = qt(), st = z(), Gf = vn(), Wf = Ie(), Qr = class extends Gf.NodeBase {
    constructor(t) {
      super(st.ALIAS), this.source = t, Object.defineProperty(this, "tag", { set() {
        throw new Error("Alias nodes cannot have tags");
      } });
    }
    resolve(t, n) {
      if (n?.maxAliasCount === 0) throw new ReferenceError("Alias resolution is disabled");
      let r;
      n?.aliasResolveCache ? r = n.aliasResolveCache : (r = [], Jf.visit(t, { Node: (s, o) => {
        (st.isAlias(o) || st.hasAnchor(o)) && r.push(o);
      } }), n && (n.aliasResolveCache = r));
      let i;
      for (let s of r) {
        if (s === this) break;
        s.anchor === this.source && (i = s);
      }
      if (i && n) {
        let { anchors: s, doc: o, maxAliasCount: a } = n, l = s.get(i);
        if (l || (Wf.toJS(i, null, n), l = s.get(i)), l?.res === void 0) {
          let u = "This should not happen: Alias anchor was not resolved?";
          throw new ReferenceError(u);
        }
        if (a >= 0 && (l.count += 1, l.aliasCount === 0 && (l.aliasCount = En(o, i, s)), l.count * l.aliasCount > a)) {
          let u = "Excessive alias count indicates a resource exhaustion attack";
          throw new ReferenceError(u);
        }
      }
      return i;
    }
    toJSON(t, n) {
      if (!n) return { source: this.source };
      let r = this.resolve(n.doc, n);
      if (!r) {
        let i = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
        throw new ReferenceError(i);
      }
      return n.anchors.get(r).res;
    }
    toString(t, n, r) {
      let i = `*${this.source}`;
      if (t) {
        if (Hf.anchorIsValid(this.source), t.options.verifyAliasOrder && !t.anchors.has(this.source)) {
          let s = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
          throw new Error(s);
        }
        if (t.implicitKey) return `${i} `;
      }
      return i;
    }
  };
  function En(e, t, n) {
    if (st.isAlias(t)) {
      let r = t.resolve(e), i = n && r && n.get(r);
      return i ? i.count * i.aliasCount : 0;
    } else if (st.isCollection(t)) {
      let r = 0;
      for (let i of t.items) {
        let s = En(e, i, n);
        s > r && (r = s);
      }
      return r;
    } else if (st.isPair(t)) {
      let r = En(e, t.key, n), i = En(e, t.value, n);
      return Math.max(r, i);
    }
    return 1;
  }
  _o.Alias = Qr;
});
var H = L((Xr) => {
  "use strict";
  var Qf = z(), Xf = vn(), Zf = Ie(), ep = (e) => !e || typeof e != "function" && typeof e != "object", Oe = class extends Xf.NodeBase {
    constructor(t) {
      super(Qf.SCALAR), this.value = t;
    }
    toJSON(t, n) {
      return n?.keep ? this.value : Zf.toJS(this.value, t, n);
    }
    toString() {
      return String(this.value);
    }
  };
  Oe.BLOCK_FOLDED = "BLOCK_FOLDED";
  Oe.BLOCK_LITERAL = "BLOCK_LITERAL";
  Oe.PLAIN = "PLAIN";
  Oe.QUOTE_DOUBLE = "QUOTE_DOUBLE";
  Oe.QUOTE_SINGLE = "QUOTE_SINGLE";
  Xr.Scalar = Oe;
  Xr.isScalarValue = ep;
});
var Ct = L((Ro) => {
  "use strict";
  var tp = Nt(), Ke = z(), Bo = H(), np = "tag:yaml.org,2002:";
  function rp(e, t, n) {
    if (t) {
      let r = n.filter((s) => s.tag === t), i = r.find((s) => !s.format) ?? r[0];
      if (!i) throw new Error(`Tag ${t} not found`);
      return i;
    }
    return n.find((r) => r.identify?.(e) && !r.format);
  }
  function ip(e, t, n) {
    if (Ke.isDocument(e) && (e = e.contents), Ke.isNode(e)) return e;
    if (Ke.isPair(e)) {
      let f = n.schema[Ke.MAP].createNode?.(n.schema, null, n);
      return f.items.push(e), f;
    }
    (e instanceof String || e instanceof Number || e instanceof Boolean || typeof BigInt < "u" && e instanceof BigInt) && (e = e.valueOf());
    let { aliasDuplicateObjects: r, onAnchor: i, onTagObj: s, schema: o, sourceObjects: a } = n, l;
    if (r && e && typeof e == "object") {
      if (l = a.get(e), l) return l.anchor ?? (l.anchor = i(e)), new tp.Alias(l.anchor);
      l = { anchor: null, node: null }, a.set(e, l);
    }
    t?.startsWith("!!") && (t = np + t.slice(2));
    let u = rp(e, t, o.tags);
    if (!u) {
      if (e && typeof e.toJSON == "function" && (e = e.toJSON()), !e || typeof e != "object") {
        let f = new Bo.Scalar(e);
        return l && (l.node = f), f;
      }
      u = e instanceof Map ? o[Ke.MAP] : Symbol.iterator in Object(e) ? o[Ke.SEQ] : o[Ke.MAP];
    }
    s && (s(u), delete n.onTagObj);
    let c = u?.createNode ? u.createNode(n.schema, e, n) : typeof u?.nodeClass?.from == "function" ? u.nodeClass.from(n.schema, e, n) : new Bo.Scalar(e);
    return t ? c.tag = t : u.default || (c.tag = u.tag), l && (l.node = c), c;
  }
  Ro.createNode = ip;
});
var An = L((qn) => {
  "use strict";
  var sp = Ct(), we = z(), op = vn();
  function Zr(e, t, n) {
    let r = n;
    for (let i = t.length - 1; i >= 0; --i) {
      let s = t[i];
      if (typeof s == "number" && Number.isInteger(s) && s >= 0) {
        let o = [];
        o[s] = r, r = o;
      } else r = /* @__PURE__ */ new Map([[s, r]]);
    }
    return sp.createNode(r, void 0, { aliasDuplicateObjects: false, keepUndefined: false, onAnchor: () => {
      throw new Error("This should not happen, please report a bug.");
    }, schema: e, sourceObjects: /* @__PURE__ */ new Map() });
  }
  var $o = (e) => e == null || typeof e == "object" && !!e[Symbol.iterator]().next().done, ei = class extends op.NodeBase {
    constructor(t, n) {
      super(t), Object.defineProperty(this, "schema", { value: n, configurable: true, enumerable: false, writable: true });
    }
    clone(t) {
      let n = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
      return t && (n.schema = t), n.items = n.items.map((r) => we.isNode(r) || we.isPair(r) ? r.clone(t) : r), this.range && (n.range = this.range.slice()), n;
    }
    addIn(t, n) {
      if ($o(t)) this.add(n);
      else {
        let [r, ...i] = t, s = this.get(r, true);
        if (we.isCollection(s)) s.addIn(i, n);
        else if (s === void 0 && this.schema) this.set(r, Zr(this.schema, i, n));
        else throw new Error(`Expected YAML collection at ${r}. Remaining path: ${i}`);
      }
    }
    deleteIn(t) {
      let [n, ...r] = t;
      if (r.length === 0) return this.delete(n);
      let i = this.get(n, true);
      if (we.isCollection(i)) return i.deleteIn(r);
      throw new Error(`Expected YAML collection at ${n}. Remaining path: ${r}`);
    }
    getIn(t, n) {
      let [r, ...i] = t, s = this.get(r, true);
      return i.length === 0 ? !n && we.isScalar(s) ? s.value : s : we.isCollection(s) ? s.getIn(i, n) : void 0;
    }
    hasAllNullValues(t) {
      return this.items.every((n) => {
        if (!we.isPair(n)) return false;
        let r = n.value;
        return r == null || t && we.isScalar(r) && r.value == null && !r.commentBefore && !r.comment && !r.tag;
      });
    }
    hasIn(t) {
      let [n, ...r] = t;
      if (r.length === 0) return this.has(n);
      let i = this.get(n, true);
      return we.isCollection(i) ? i.hasIn(r) : false;
    }
    setIn(t, n) {
      let [r, ...i] = t;
      if (i.length === 0) this.set(r, n);
      else {
        let s = this.get(r, true);
        if (we.isCollection(s)) s.setIn(i, n);
        else if (s === void 0 && this.schema) this.set(r, Zr(this.schema, i, n));
        else throw new Error(`Expected YAML collection at ${r}. Remaining path: ${i}`);
      }
    }
  };
  qn.Collection = ei;
  qn.collectionFromPath = Zr;
  qn.isEmptyPath = $o;
});
var It = L((Ln) => {
  "use strict";
  var ap = (e) => e.replace(/^(?!$)(?: $)?/gm, "#");
  function ti(e, t) {
    return /^\n+$/.test(e) ? e.substring(1) : t ? e.replace(/^(?! *$)/gm, t) : e;
  }
  var lp = (e, t, n) => e.endsWith(`
`) ? ti(n, t) : n.includes(`
`) ? `
` + ti(n, t) : (e.endsWith(" ") ? "" : " ") + n;
  Ln.indentComment = ti;
  Ln.lineComment = lp;
  Ln.stringifyComment = ap;
});
var jo = L((Ot) => {
  "use strict";
  var up = "flow", ni = "block", Tn = "quoted";
  function cp(e, t, n = "flow", { indentAtStart: r, lineWidth: i = 80, minContentWidth: s = 20, onFold: o, onOverflow: a } = {}) {
    if (!i || i < 0) return e;
    i < s && (s = 0);
    let l = Math.max(1 + s, 1 + i - t.length);
    if (e.length <= l) return e;
    let u = [], c = {}, f = i - t.length;
    typeof r == "number" && (r > i - Math.max(2, s) ? u.push(0) : f = i - r);
    let p, h, y = false, g = -1, b = -1, k = -1;
    n === ni && (g = zo(e, g, t.length), g !== -1 && (f = g + l));
    for (let x; x = e[g += 1]; ) {
      if (n === Tn && x === "\\") {
        switch (b = g, e[g + 1]) {
          case "x":
            g += 3;
            break;
          case "u":
            g += 5;
            break;
          case "U":
            g += 9;
            break;
          default:
            g += 1;
        }
        k = g;
      }
      if (x === `
`) n === ni && (g = zo(e, g, t.length)), f = g + t.length + l, p = void 0;
      else {
        if (x === " " && h && h !== " " && h !== `
` && h !== "	") {
          let A = e[g + 1];
          A && A !== " " && A !== `
` && A !== "	" && (p = g);
        }
        if (g >= f) if (p) u.push(p), f = p + l, p = void 0;
        else if (n === Tn) {
          for (; h === " " || h === "	"; ) h = x, x = e[g += 1], y = true;
          let A = g > k + 1 ? g - 2 : b - 1;
          if (c[A]) return e;
          u.push(A), c[A] = true, f = A + l, p = void 0;
        } else y = true;
      }
      h = x;
    }
    if (y && a && a(), u.length === 0) return e;
    o && o();
    let q = e.slice(0, u[0]);
    for (let x = 0; x < u.length; ++x) {
      let A = u[x], T = u[x + 1] || e.length;
      A === 0 ? q = `
${t}${e.slice(0, T)}` : (n === Tn && c[A] && (q += `${e[A]}\\`), q += `
${t}${e.slice(A + 1, T)}`);
    }
    return q;
  }
  function zo(e, t, n) {
    let r = t, i = t + 1, s = e[i];
    for (; s === " " || s === "	"; ) if (t < i + n) s = e[++t];
    else {
      do
        s = e[++t];
      while (s && s !== `
`);
      r = t, i = t + 1, s = e[i];
    }
    return r;
  }
  Ot.FOLD_BLOCK = ni;
  Ot.FOLD_FLOW = up;
  Ot.FOLD_QUOTED = Tn;
  Ot.foldFlowLines = cp;
});
var Mt = L((Vo) => {
  "use strict";
  var me = H(), De = jo(), Cn = (e, t) => ({ indentAtStart: t ? e.indent.length : e.indentAtStart, lineWidth: e.options.lineWidth, minContentWidth: e.options.minContentWidth }), In = (e) => /^(%|---|\.\.\.)/m.test(e);
  function fp(e, t, n) {
    if (!t || t < 0) return false;
    let r = t - n, i = e.length;
    if (i <= r) return false;
    for (let s = 0, o = 0; s < i; ++s) if (e[s] === `
`) {
      if (s - o > r) return true;
      if (o = s + 1, i - o <= r) return false;
    }
    return true;
  }
  function Dt(e, t) {
    let n = JSON.stringify(e);
    if (t.options.doubleQuotedAsJSON) return n;
    let { implicitKey: r } = t, i = t.options.doubleQuotedMinMultiLineLength, s = t.indent || (In(e) ? "  " : ""), o = "", a = 0;
    for (let l = 0, u = n[l]; u; u = n[++l]) if (u === " " && n[l + 1] === "\\" && n[l + 2] === "n" && (o += n.slice(a, l) + "\\ ", l += 1, a = l, u = "\\"), u === "\\") switch (n[l + 1]) {
      case "u":
        {
          o += n.slice(a, l);
          let c = n.substr(l + 2, 4);
          switch (c) {
            case "0000":
              o += "\\0";
              break;
            case "0007":
              o += "\\a";
              break;
            case "000b":
              o += "\\v";
              break;
            case "001b":
              o += "\\e";
              break;
            case "0085":
              o += "\\N";
              break;
            case "00a0":
              o += "\\_";
              break;
            case "2028":
              o += "\\L";
              break;
            case "2029":
              o += "\\P";
              break;
            default:
              c.substr(0, 2) === "00" ? o += "\\x" + c.substr(2) : o += n.substr(l, 6);
          }
          l += 5, a = l + 1;
        }
        break;
      case "n":
        if (r || n[l + 2] === '"' || n.length < i) l += 1;
        else {
          for (o += n.slice(a, l) + `

`; n[l + 2] === "\\" && n[l + 3] === "n" && n[l + 4] !== '"'; ) o += `
`, l += 2;
          o += s, n[l + 2] === " " && (o += "\\"), l += 1, a = l + 1;
        }
        break;
      default:
        l += 1;
    }
    return o = a ? o + n.slice(a) : n, r ? o : De.foldFlowLines(o, s, De.FOLD_QUOTED, Cn(t, false));
  }
  function ri(e, t) {
    if (t.options.singleQuote === false || t.implicitKey && e.includes(`
`) || /[ \t]\n|\n[ \t]/.test(e)) return Dt(e, t);
    let n = t.indent || (In(e) ? "  " : ""), r = "'" + e.replace(/'/g, "''").replace(/\n+/g, `$&
${n}`) + "'";
    return t.implicitKey ? r : De.foldFlowLines(r, n, De.FOLD_FLOW, Cn(t, false));
  }
  function ot(e, t) {
    let { singleQuote: n } = t.options, r;
    if (n === false) r = Dt;
    else {
      let i = e.includes('"'), s = e.includes("'");
      i && !s ? r = ri : s && !i ? r = Dt : r = n ? ri : Dt;
    }
    return r(e, t);
  }
  var ii;
  try {
    ii = new RegExp(`(^|(?<!
))
+(?!
|$)`, "g");
  } catch {
    ii = /\n+(?!\n|$)/g;
  }
  function Nn({ comment: e, type: t, value: n }, r, i, s) {
    let { blockQuote: o, commentString: a, lineWidth: l } = r.options;
    if (!o || /\n[\t ]+$/.test(n)) return ot(n, r);
    let u = r.indent || (r.forceBlockIndent || In(n) ? "  " : ""), c = o === "literal" ? true : o === "folded" || t === me.Scalar.BLOCK_FOLDED ? false : t === me.Scalar.BLOCK_LITERAL ? true : !fp(n, l, u.length);
    if (!n) return c ? `|
` : `>
`;
    let f, p;
    for (p = n.length; p > 0; --p) {
      let T = n[p - 1];
      if (T !== `
` && T !== "	" && T !== " ") break;
    }
    let h = n.substring(p), y = h.indexOf(`
`);
    y === -1 ? f = "-" : n === h || y !== h.length - 1 ? (f = "+", s && s()) : f = "", h && (n = n.slice(0, -h.length), h[h.length - 1] === `
` && (h = h.slice(0, -1)), h = h.replace(ii, `$&${u}`));
    let g = false, b, k = -1;
    for (b = 0; b < n.length; ++b) {
      let T = n[b];
      if (T === " ") g = true;
      else if (T === `
`) k = b;
      else break;
    }
    let q = n.substring(0, k < b ? k + 1 : b);
    q && (n = n.substring(q.length), q = q.replace(/\n+/g, `$&${u}`));
    let A = (g ? u ? "2" : "1" : "") + f;
    if (e && (A += " " + a(e.replace(/ ?[\r\n]+/g, " ")), i && i()), !c) {
      let T = n.replace(/\n+/g, `
$&`).replace(/(?:^|\n)([\t ].*)(?:([\n\t ]*)\n(?![\n\t ]))?/g, "$1$2").replace(/\n+/g, `$&${u}`), w = false, I = Cn(r, true);
      o !== "folded" && t !== me.Scalar.BLOCK_FOLDED && (I.onOverflow = () => {
        w = true;
      });
      let v = De.foldFlowLines(`${q}${T}${h}`, u, De.FOLD_BLOCK, I);
      if (!w) return `>${A}
${u}${v}`;
    }
    return n = n.replace(/\n+/g, `$&${u}`), `|${A}
${u}${q}${n}${h}`;
  }
  function pp(e, t, n, r) {
    let { type: i, value: s } = e, { actualString: o, implicitKey: a, indent: l, indentStep: u, inFlow: c } = t;
    if (a && s.includes(`
`) || c && /[[\]{},]/.test(s)) return ot(s, t);
    if (/^[\n\t ,[\]{}#&*!|>'"%@`]|^[?-]$|^[?-][ \t]|[\n:][ \t]|[ \t]\n|[\n\t ]#|[\n\t :]$/.test(s)) return a || c || !s.includes(`
`) ? ot(s, t) : Nn(e, t, n, r);
    if (!a && !c && i !== me.Scalar.PLAIN && s.includes(`
`)) return Nn(e, t, n, r);
    if (In(s)) {
      if (l === "") return t.forceBlockIndent = true, Nn(e, t, n, r);
      if (a && l === u) return ot(s, t);
    }
    let f = s.replace(/\n+/g, `$&
${l}`);
    if (o) {
      let p = (g) => g.default && g.tag !== "tag:yaml.org,2002:str" && g.test?.test(f), { compat: h, tags: y } = t.doc.schema;
      if (y.some(p) || h?.some(p)) return ot(s, t);
    }
    return a ? f : De.foldFlowLines(f, l, De.FOLD_FLOW, Cn(t, false));
  }
  function hp(e, t, n, r) {
    let { implicitKey: i, inFlow: s } = t, o = typeof e.value == "string" ? e : Object.assign({}, e, { value: String(e.value) }), { type: a } = e;
    a !== me.Scalar.QUOTE_DOUBLE && /[\x00-\x08\x0b-\x1f\x7f-\x9f\u{D800}-\u{DFFF}]/u.test(o.value) && (a = me.Scalar.QUOTE_DOUBLE);
    let l = (c) => {
      switch (c) {
        case me.Scalar.BLOCK_FOLDED:
        case me.Scalar.BLOCK_LITERAL:
          return i || s ? ot(o.value, t) : Nn(o, t, n, r);
        case me.Scalar.QUOTE_DOUBLE:
          return Dt(o.value, t);
        case me.Scalar.QUOTE_SINGLE:
          return ri(o.value, t);
        case me.Scalar.PLAIN:
          return pp(o, t, n, r);
        default:
          return null;
      }
    }, u = l(a);
    if (u === null) {
      let { defaultKeyType: c, defaultStringType: f } = t.options, p = i && c || f;
      if (u = l(p), u === null) throw new Error(`Unsupported default string type ${p}`);
    }
    return u;
  }
  Vo.stringifyString = hp;
});
var Pt = L((si) => {
  "use strict";
  var mp = xn(), Me = z(), dp = It(), gp = Mt();
  function yp(e, t) {
    let n = Object.assign({ blockQuote: true, commentString: dp.stringifyComment, defaultKeyType: null, defaultStringType: "PLAIN", directives: null, doubleQuotedAsJSON: false, doubleQuotedMinMultiLineLength: 40, falseStr: "false", flowCollectionPadding: true, indentSeq: true, lineWidth: 80, minContentWidth: 20, nullStr: "null", simpleKeys: false, singleQuote: null, trailingComma: false, trueStr: "true", verifyAliasOrder: true }, e.schema.toStringOptions, t), r;
    switch (n.collectionStyle) {
      case "block":
        r = false;
        break;
      case "flow":
        r = true;
        break;
      default:
        r = null;
    }
    return { anchors: /* @__PURE__ */ new Set(), doc: e, flowCollectionPadding: n.flowCollectionPadding ? " " : "", indent: "", indentStep: typeof n.indent == "number" ? " ".repeat(n.indent) : "  ", inFlow: r, options: n };
  }
  function bp(e, t) {
    if (t.tag) {
      let i = e.filter((s) => s.tag === t.tag);
      if (i.length > 0) return i.find((s) => s.format === t.format) ?? i[0];
    }
    let n, r;
    if (Me.isScalar(t)) {
      r = t.value;
      let i = e.filter((s) => s.identify?.(r));
      if (i.length > 1) {
        let s = i.filter((o) => o.test);
        s.length > 0 && (i = s);
      }
      n = i.find((s) => s.format === t.format) ?? i.find((s) => !s.format);
    } else r = t, n = e.find((i) => i.nodeClass && r instanceof i.nodeClass);
    if (!n) {
      let i = r?.constructor?.name ?? (r === null ? "null" : typeof r);
      throw new Error(`Tag not resolved for ${i} value`);
    }
    return n;
  }
  function kp(e, t, { anchors: n, doc: r }) {
    if (!r.directives) return "";
    let i = [], s = (Me.isScalar(e) || Me.isCollection(e)) && e.anchor;
    s && mp.anchorIsValid(s) && (n.add(s), i.push(`&${s}`));
    let o = e.tag ?? (t.default ? null : t.tag);
    return o && i.push(r.directives.tagString(o)), i.join(" ");
  }
  function wp(e, t, n, r) {
    if (Me.isPair(e)) return e.toString(t, n, r);
    if (Me.isAlias(e)) {
      if (t.doc.directives) return e.toString(t);
      if (t.resolvedAliases?.has(e)) throw new TypeError("Cannot stringify circular structure without alias nodes");
      t.resolvedAliases ? t.resolvedAliases.add(e) : t.resolvedAliases = /* @__PURE__ */ new Set([e]), e = e.resolve(t.doc);
    }
    let i, s = Me.isNode(e) ? e : t.doc.createNode(e, { onTagObj: (l) => i = l });
    i ?? (i = bp(t.doc.schema.tags, s));
    let o = kp(s, i, t);
    o.length > 0 && (t.indentAtStart = (t.indentAtStart ?? 0) + o.length + 1);
    let a = typeof i.stringify == "function" ? i.stringify(s, t, n, r) : Me.isScalar(s) ? gp.stringifyString(s, t, n, r) : s.toString(t, n, r);
    return o ? Me.isScalar(s) || a[0] === "{" || a[0] === "[" ? `${o} ${a}` : `${o}
${t.indent}${a}` : a;
  }
  si.createStringifyContext = yp;
  si.stringify = wp;
});
var Ho = L((Yo) => {
  "use strict";
  var Ae = z(), Uo = H(), Ko = Pt(), Ft = It();
  function Sp({ key: e, value: t }, n, r, i) {
    let { allNullValues: s, doc: o, indent: a, indentStep: l, options: { commentString: u, indentSeq: c, simpleKeys: f } } = n, p = Ae.isNode(e) && e.comment || null;
    if (f) {
      if (p) throw new Error("With simple keys, key nodes cannot have comments");
      if (Ae.isCollection(e) || !Ae.isNode(e) && typeof e == "object") {
        let I = "With simple keys, collection cannot be used as a key value";
        throw new Error(I);
      }
    }
    let h = !f && (!e || p && t == null && !n.inFlow || Ae.isCollection(e) || (Ae.isScalar(e) ? e.type === Uo.Scalar.BLOCK_FOLDED || e.type === Uo.Scalar.BLOCK_LITERAL : typeof e == "object"));
    n = Object.assign({}, n, { allNullValues: false, implicitKey: !h && (f || !s), indent: a + l });
    let y = false, g = false, b = Ko.stringify(e, n, () => y = true, () => g = true);
    if (!h && !n.inFlow && b.length > 1024) {
      if (f) throw new Error("With simple keys, single line scalar must not span more than 1024 characters");
      h = true;
    }
    if (n.inFlow) {
      if (s || t == null) return y && r && r(), b === "" ? "?" : h ? `? ${b}` : b;
    } else if (s && !f || t == null && h) return b = `? ${b}`, p && !y ? b += Ft.lineComment(b, n.indent, u(p)) : g && i && i(), b;
    y && (p = null), h ? (p && (b += Ft.lineComment(b, n.indent, u(p))), b = `? ${b}
${a}:`) : (b = `${b}:`, p && (b += Ft.lineComment(b, n.indent, u(p))));
    let k, q, x;
    Ae.isNode(t) ? (k = !!t.spaceBefore, q = t.commentBefore, x = t.comment) : (k = false, q = null, x = null, t && typeof t == "object" && (t = o.createNode(t))), n.implicitKey = false, !h && !p && Ae.isScalar(t) && (n.indentAtStart = b.length + 1), g = false, !c && l.length >= 2 && !n.inFlow && !h && Ae.isSeq(t) && !t.flow && !t.tag && !t.anchor && (n.indent = n.indent.substring(2));
    let A = false, T = Ko.stringify(t, n, () => A = true, () => g = true), w = " ";
    if (p || k || q) {
      if (w = k ? `
` : "", q) {
        let I = u(q);
        w += `
${Ft.indentComment(I, n.indent)}`;
      }
      T === "" && !n.inFlow ? w === `
` && x && (w = `

`) : w += `
${n.indent}`;
    } else if (!h && Ae.isCollection(t)) {
      let I = T[0], v = T.indexOf(`
`), F = v !== -1, R = n.inFlow ?? t.flow ?? t.items.length === 0;
      if (F || !R) {
        let j = false;
        if (F && (I === "&" || I === "!")) {
          let O = T.indexOf(" ");
          I === "&" && O !== -1 && O < v && T[O + 1] === "!" && (O = T.indexOf(" ", O + 1)), (O === -1 || v < O) && (j = true);
        }
        j || (w = `
${n.indent}`);
      }
    } else (T === "" || T[0] === `
`) && (w = "");
    return b += w + T, n.inFlow ? A && r && r() : x && !A ? b += Ft.lineComment(b, n.indent, u(x)) : g && i && i(), b;
  }
  Yo.stringifyPair = Sp;
});
var ai = L((oi) => {
  "use strict";
  var Jo = on("process");
  function xp(e, ...t) {
    e === "debug" && console.log(...t);
  }
  function vp(e, t) {
    (e === "debug" || e === "warn") && (typeof Jo.emitWarning == "function" ? Jo.emitWarning(t) : console.warn(t));
  }
  oi.debug = xp;
  oi.warn = vp;
});
var Fn = L((Pn) => {
  "use strict";
  var Mn = z(), Go = H(), On = "<<", Dn = { identify: (e) => e === On || typeof e == "symbol" && e.description === On, default: "key", tag: "tag:yaml.org,2002:merge", test: /^<<$/, resolve: () => Object.assign(new Go.Scalar(Symbol(On)), { addToJSMap: Wo }), stringify: () => On }, Ep = (e, t) => (Dn.identify(t) || Mn.isScalar(t) && (!t.type || t.type === Go.Scalar.PLAIN) && Dn.identify(t.value)) && e?.doc.schema.tags.some((n) => n.tag === Dn.tag && n.default);
  function Wo(e, t, n) {
    let r = Qo(e, n);
    if (Mn.isSeq(r)) for (let i of r.items) li(e, t, i);
    else if (Array.isArray(r)) for (let i of r) li(e, t, i);
    else li(e, t, r);
  }
  function li(e, t, n) {
    let r = Qo(e, n);
    if (!Mn.isMap(r)) throw new Error("Merge sources must be maps or map aliases");
    let i = r.toJSON(null, e, Map);
    for (let [s, o] of i) t instanceof Map ? t.has(s) || t.set(s, o) : t instanceof Set ? t.add(s) : Object.prototype.hasOwnProperty.call(t, s) || Object.defineProperty(t, s, { value: o, writable: true, enumerable: true, configurable: true });
    return t;
  }
  function Qo(e, t) {
    return e && Mn.isAlias(t) ? t.resolve(e.doc, e) : t;
  }
  Pn.addMergeToJSMap = Wo;
  Pn.isMergeKey = Ep;
  Pn.merge = Dn;
});
var ci = L((ea) => {
  "use strict";
  var qp = ai(), Xo = Fn(), Ap = Pt(), Zo = z(), ui = Ie();
  function Lp(e, t, { key: n, value: r }) {
    if (Zo.isNode(n) && n.addToJSMap) n.addToJSMap(e, t, r);
    else if (Xo.isMergeKey(e, n)) Xo.addMergeToJSMap(e, t, r);
    else {
      let i = ui.toJS(n, "", e);
      if (t instanceof Map) t.set(i, ui.toJS(r, i, e));
      else if (t instanceof Set) t.add(i);
      else {
        let s = Tp(n, i, e), o = ui.toJS(r, s, e);
        s in t ? Object.defineProperty(t, s, { value: o, writable: true, enumerable: true, configurable: true }) : t[s] = o;
      }
    }
    return t;
  }
  function Tp(e, t, n) {
    if (t === null) return "";
    if (typeof t != "object") return String(t);
    if (Zo.isNode(e) && n?.doc) {
      let r = Ap.createStringifyContext(n.doc, {});
      r.anchors = /* @__PURE__ */ new Set();
      for (let s of n.anchors.keys()) r.anchors.add(s.anchor);
      r.inFlow = true, r.inStringifyKey = true;
      let i = e.toString(r);
      if (!n.mapKeyWarned) {
        let s = JSON.stringify(i);
        s.length > 40 && (s = s.substring(0, 36) + '..."'), qp.warn(n.doc.options.logLevel, `Keys with collection values will be stringified due to JS Object restrictions: ${s}. Set mapAsMap: true to use object keys.`), n.mapKeyWarned = true;
      }
      return i;
    }
    return JSON.stringify(t);
  }
  ea.addPairToJSMap = Lp;
});
var Pe = L((fi) => {
  "use strict";
  var ta = Ct(), Np = Ho(), Cp = ci(), _n = z();
  function Ip(e, t, n) {
    let r = ta.createNode(e, void 0, n), i = ta.createNode(t, void 0, n);
    return new Bn(r, i);
  }
  var Bn = class e {
    constructor(t, n = null) {
      Object.defineProperty(this, _n.NODE_TYPE, { value: _n.PAIR }), this.key = t, this.value = n;
    }
    clone(t) {
      let { key: n, value: r } = this;
      return _n.isNode(n) && (n = n.clone(t)), _n.isNode(r) && (r = r.clone(t)), new e(n, r);
    }
    toJSON(t, n) {
      let r = n?.mapAsMap ? /* @__PURE__ */ new Map() : {};
      return Cp.addPairToJSMap(n, r, this);
    }
    toString(t, n, r) {
      return t?.doc ? Np.stringifyPair(this, t, n, r) : JSON.stringify(this);
    }
  };
  fi.Pair = Bn;
  fi.createPair = Ip;
});
var pi = L((ra) => {
  "use strict";
  var Ye = z(), na = Pt(), Rn = It();
  function Op(e, t, n) {
    return (t.inFlow ?? e.flow ? Mp : Dp)(e, t, n);
  }
  function Dp({ comment: e, items: t }, n, { blockItemPrefix: r, flowChars: i, itemIndent: s, onChompKeep: o, onComment: a }) {
    let { indent: l, options: { commentString: u } } = n, c = Object.assign({}, n, { indent: s, type: null }), f = false, p = [];
    for (let y = 0; y < t.length; ++y) {
      let g = t[y], b = null;
      if (Ye.isNode(g)) !f && g.spaceBefore && p.push(""), $n(n, p, g.commentBefore, f), g.comment && (b = g.comment);
      else if (Ye.isPair(g)) {
        let q = Ye.isNode(g.key) ? g.key : null;
        q && (!f && q.spaceBefore && p.push(""), $n(n, p, q.commentBefore, f));
      }
      f = false;
      let k = na.stringify(g, c, () => b = null, () => f = true);
      b && (k += Rn.lineComment(k, s, u(b))), f && b && (f = false), p.push(r + k);
    }
    let h;
    if (p.length === 0) h = i.start + i.end;
    else {
      h = p[0];
      for (let y = 1; y < p.length; ++y) {
        let g = p[y];
        h += g ? `
${l}${g}` : `
`;
      }
    }
    return e ? (h += `
` + Rn.indentComment(u(e), l), a && a()) : f && o && o(), h;
  }
  function Mp({ items: e }, t, { flowChars: n, itemIndent: r }) {
    let { indent: i, indentStep: s, flowCollectionPadding: o, options: { commentString: a } } = t;
    r += s;
    let l = Object.assign({}, t, { indent: r, inFlow: true, type: null }), u = false, c = 0, f = [];
    for (let y = 0; y < e.length; ++y) {
      let g = e[y], b = null;
      if (Ye.isNode(g)) g.spaceBefore && f.push(""), $n(t, f, g.commentBefore, false), g.comment && (b = g.comment);
      else if (Ye.isPair(g)) {
        let q = Ye.isNode(g.key) ? g.key : null;
        q && (q.spaceBefore && f.push(""), $n(t, f, q.commentBefore, false), q.comment && (u = true));
        let x = Ye.isNode(g.value) ? g.value : null;
        x ? (x.comment && (b = x.comment), x.commentBefore && (u = true)) : g.value == null && q?.comment && (b = q.comment);
      }
      b && (u = true);
      let k = na.stringify(g, l, () => b = null);
      u || (u = f.length > c || k.includes(`
`)), y < e.length - 1 ? k += "," : t.options.trailingComma && (t.options.lineWidth > 0 && (u || (u = f.reduce((q, x) => q + x.length + 2, 2) + (k.length + 2) > t.options.lineWidth)), u && (k += ",")), b && (k += Rn.lineComment(k, r, a(b))), f.push(k), c = f.length;
    }
    let { start: p, end: h } = n;
    if (f.length === 0) return p + h;
    if (!u) {
      let y = f.reduce((g, b) => g + b.length + 2, 2);
      u = t.options.lineWidth > 0 && y > t.options.lineWidth;
    }
    if (u) {
      let y = p;
      for (let g of f) y += g ? `
${s}${i}${g}` : `
`;
      return `${y}
${i}${h}`;
    } else return `${p}${o}${f.join(" ")}${o}${h}`;
  }
  function $n({ indent: e, options: { commentString: t } }, n, r, i) {
    if (r && i && (r = r.replace(/^\n+/, "")), r) {
      let s = Rn.indentComment(t(r), e);
      n.push(s.trimStart());
    }
  }
  ra.stringifyCollection = Op;
});
var _e = L((mi) => {
  "use strict";
  var Pp = pi(), Fp = ci(), _p = An(), Fe = z(), zn = Pe(), Bp = H();
  function _t(e, t) {
    let n = Fe.isScalar(t) ? t.value : t;
    for (let r of e) if (Fe.isPair(r) && (r.key === t || r.key === n || Fe.isScalar(r.key) && r.key.value === n)) return r;
  }
  var hi = class extends _p.Collection {
    static get tagName() {
      return "tag:yaml.org,2002:map";
    }
    constructor(t) {
      super(Fe.MAP, t), this.items = [];
    }
    static from(t, n, r) {
      let { keepUndefined: i, replacer: s } = r, o = new this(t), a = (l, u) => {
        if (typeof s == "function") u = s.call(n, l, u);
        else if (Array.isArray(s) && !s.includes(l)) return;
        (u !== void 0 || i) && o.items.push(zn.createPair(l, u, r));
      };
      if (n instanceof Map) for (let [l, u] of n) a(l, u);
      else if (n && typeof n == "object") for (let l of Object.keys(n)) a(l, n[l]);
      return typeof t.sortMapEntries == "function" && o.items.sort(t.sortMapEntries), o;
    }
    add(t, n) {
      let r;
      Fe.isPair(t) ? r = t : !t || typeof t != "object" || !("key" in t) ? r = new zn.Pair(t, t?.value) : r = new zn.Pair(t.key, t.value);
      let i = _t(this.items, r.key), s = this.schema?.sortMapEntries;
      if (i) {
        if (!n) throw new Error(`Key ${r.key} already set`);
        Fe.isScalar(i.value) && Bp.isScalarValue(r.value) ? i.value.value = r.value : i.value = r.value;
      } else if (s) {
        let o = this.items.findIndex((a) => s(r, a) < 0);
        o === -1 ? this.items.push(r) : this.items.splice(o, 0, r);
      } else this.items.push(r);
    }
    delete(t) {
      let n = _t(this.items, t);
      return n ? this.items.splice(this.items.indexOf(n), 1).length > 0 : false;
    }
    get(t, n) {
      let i = _t(this.items, t)?.value;
      return (!n && Fe.isScalar(i) ? i.value : i) ?? void 0;
    }
    has(t) {
      return !!_t(this.items, t);
    }
    set(t, n) {
      this.add(new zn.Pair(t, n), true);
    }
    toJSON(t, n, r) {
      let i = r ? new r() : n?.mapAsMap ? /* @__PURE__ */ new Map() : {};
      n?.onCreate && n.onCreate(i);
      for (let s of this.items) Fp.addPairToJSMap(n, i, s);
      return i;
    }
    toString(t, n, r) {
      if (!t) return JSON.stringify(this);
      for (let i of this.items) if (!Fe.isPair(i)) throw new Error(`Map items must all be pairs; found ${JSON.stringify(i)} instead`);
      return !t.allNullValues && this.hasAllNullValues(false) && (t = Object.assign({}, t, { allNullValues: true })), Pp.stringifyCollection(this, t, { blockItemPrefix: "", flowChars: { start: "{", end: "}" }, itemIndent: t.indent || "", onChompKeep: r, onComment: n });
    }
  };
  mi.YAMLMap = hi;
  mi.findPair = _t;
});
var at = L((sa) => {
  "use strict";
  var Rp = z(), ia = _e(), $p = { collection: "map", default: true, nodeClass: ia.YAMLMap, tag: "tag:yaml.org,2002:map", resolve(e, t) {
    return Rp.isMap(e) || t("Expected a mapping for this tag"), e;
  }, createNode: (e, t, n) => ia.YAMLMap.from(e, t, n) };
  sa.map = $p;
});
var Be = L((oa) => {
  "use strict";
  var zp = Ct(), jp = pi(), Vp = An(), Vn = z(), Up = H(), Kp = Ie(), di = class extends Vp.Collection {
    static get tagName() {
      return "tag:yaml.org,2002:seq";
    }
    constructor(t) {
      super(Vn.SEQ, t), this.items = [];
    }
    add(t) {
      this.items.push(t);
    }
    delete(t) {
      let n = jn(t);
      return typeof n != "number" ? false : this.items.splice(n, 1).length > 0;
    }
    get(t, n) {
      let r = jn(t);
      if (typeof r != "number") return;
      let i = this.items[r];
      return !n && Vn.isScalar(i) ? i.value : i;
    }
    has(t) {
      let n = jn(t);
      return typeof n == "number" && n < this.items.length;
    }
    set(t, n) {
      let r = jn(t);
      if (typeof r != "number") throw new Error(`Expected a valid index, not ${t}.`);
      let i = this.items[r];
      Vn.isScalar(i) && Up.isScalarValue(n) ? i.value = n : this.items[r] = n;
    }
    toJSON(t, n) {
      let r = [];
      n?.onCreate && n.onCreate(r);
      let i = 0;
      for (let s of this.items) r.push(Kp.toJS(s, String(i++), n));
      return r;
    }
    toString(t, n, r) {
      return t ? jp.stringifyCollection(this, t, { blockItemPrefix: "- ", flowChars: { start: "[", end: "]" }, itemIndent: (t.indent || "") + "  ", onChompKeep: r, onComment: n }) : JSON.stringify(this);
    }
    static from(t, n, r) {
      let { replacer: i } = r, s = new this(t);
      if (n && Symbol.iterator in Object(n)) {
        let o = 0;
        for (let a of n) {
          if (typeof i == "function") {
            let l = n instanceof Set ? a : String(o++);
            a = i.call(n, l, a);
          }
          s.items.push(zp.createNode(a, void 0, r));
        }
      }
      return s;
    }
  };
  function jn(e) {
    let t = Vn.isScalar(e) ? e.value : e;
    return t && typeof t == "string" && (t = Number(t)), typeof t == "number" && Number.isInteger(t) && t >= 0 ? t : null;
  }
  oa.YAMLSeq = di;
});
var lt = L((la) => {
  "use strict";
  var Yp = z(), aa = Be(), Hp = { collection: "seq", default: true, nodeClass: aa.YAMLSeq, tag: "tag:yaml.org,2002:seq", resolve(e, t) {
    return Yp.isSeq(e) || t("Expected a sequence for this tag"), e;
  }, createNode: (e, t, n) => aa.YAMLSeq.from(e, t, n) };
  la.seq = Hp;
});
var Bt = L((ua) => {
  "use strict";
  var Jp = Mt(), Gp = { identify: (e) => typeof e == "string", default: true, tag: "tag:yaml.org,2002:str", resolve: (e) => e, stringify(e, t, n, r) {
    return t = Object.assign({ actualString: true }, t), Jp.stringifyString(e, t, n, r);
  } };
  ua.string = Gp;
});
var Un = L((pa) => {
  "use strict";
  var ca = H(), fa = { identify: (e) => e == null, createNode: () => new ca.Scalar(null), default: true, tag: "tag:yaml.org,2002:null", test: /^(?:~|[Nn]ull|NULL)?$/, resolve: () => new ca.Scalar(null), stringify: ({ source: e }, t) => typeof e == "string" && fa.test.test(e) ? e : t.options.nullStr };
  pa.nullTag = fa;
});
var gi = L((ma) => {
  "use strict";
  var Wp = H(), ha = { identify: (e) => typeof e == "boolean", default: true, tag: "tag:yaml.org,2002:bool", test: /^(?:[Tt]rue|TRUE|[Ff]alse|FALSE)$/, resolve: (e) => new Wp.Scalar(e[0] === "t" || e[0] === "T"), stringify({ source: e, value: t }, n) {
    if (e && ha.test.test(e)) {
      let r = e[0] === "t" || e[0] === "T";
      if (t === r) return e;
    }
    return t ? n.options.trueStr : n.options.falseStr;
  } };
  ma.boolTag = ha;
});
var ut = L((da) => {
  "use strict";
  function Qp({ format: e, minFractionDigits: t, tag: n, value: r }) {
    if (typeof r == "bigint") return String(r);
    let i = typeof r == "number" ? r : Number(r);
    if (!isFinite(i)) return isNaN(i) ? ".nan" : i < 0 ? "-.inf" : ".inf";
    let s = Object.is(r, -0) ? "-0" : JSON.stringify(r);
    if (!e && t && (!n || n === "tag:yaml.org,2002:float") && /^-?\d/.test(s) && !s.includes("e")) {
      let o = s.indexOf(".");
      o < 0 && (o = s.length, s += ".");
      let a = t - (s.length - o - 1);
      for (; a-- > 0; ) s += "0";
    }
    return s;
  }
  da.stringifyNumber = Qp;
});
var bi = L((Kn) => {
  "use strict";
  var Xp = H(), yi = ut(), Zp = { identify: (e) => typeof e == "number", default: true, tag: "tag:yaml.org,2002:float", test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/, resolve: (e) => e.slice(-3).toLowerCase() === "nan" ? NaN : e[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY, stringify: yi.stringifyNumber }, eh = { identify: (e) => typeof e == "number", default: true, tag: "tag:yaml.org,2002:float", format: "EXP", test: /^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)[eE][-+]?[0-9]+$/, resolve: (e) => parseFloat(e), stringify(e) {
    let t = Number(e.value);
    return isFinite(t) ? t.toExponential() : yi.stringifyNumber(e);
  } }, th = { identify: (e) => typeof e == "number", default: true, tag: "tag:yaml.org,2002:float", test: /^[-+]?(?:\.[0-9]+|[0-9]+\.[0-9]*)$/, resolve(e) {
    let t = new Xp.Scalar(parseFloat(e)), n = e.indexOf(".");
    return n !== -1 && e[e.length - 1] === "0" && (t.minFractionDigits = e.length - n - 1), t;
  }, stringify: yi.stringifyNumber };
  Kn.float = th;
  Kn.floatExp = eh;
  Kn.floatNaN = Zp;
});
var wi = L((Hn) => {
  "use strict";
  var ga = ut(), Yn = (e) => typeof e == "bigint" || Number.isInteger(e), ki = (e, t, n, { intAsBigInt: r }) => r ? BigInt(e) : parseInt(e.substring(t), n);
  function ya(e, t, n) {
    let { value: r } = e;
    return Yn(r) && r >= 0 ? n + r.toString(t) : ga.stringifyNumber(e);
  }
  var nh = { identify: (e) => Yn(e) && e >= 0, default: true, tag: "tag:yaml.org,2002:int", format: "OCT", test: /^0o[0-7]+$/, resolve: (e, t, n) => ki(e, 2, 8, n), stringify: (e) => ya(e, 8, "0o") }, rh = { identify: Yn, default: true, tag: "tag:yaml.org,2002:int", test: /^[-+]?[0-9]+$/, resolve: (e, t, n) => ki(e, 0, 10, n), stringify: ga.stringifyNumber }, ih = { identify: (e) => Yn(e) && e >= 0, default: true, tag: "tag:yaml.org,2002:int", format: "HEX", test: /^0x[0-9a-fA-F]+$/, resolve: (e, t, n) => ki(e, 2, 16, n), stringify: (e) => ya(e, 16, "0x") };
  Hn.int = rh;
  Hn.intHex = ih;
  Hn.intOct = nh;
});
var ka = L((ba) => {
  "use strict";
  var sh = at(), oh = Un(), ah = lt(), lh = Bt(), uh = gi(), Si = bi(), xi = wi(), ch = [sh.map, ah.seq, lh.string, oh.nullTag, uh.boolTag, xi.intOct, xi.int, xi.intHex, Si.floatNaN, Si.floatExp, Si.float];
  ba.schema = ch;
});
var xa = L((Sa) => {
  "use strict";
  var fh = H(), ph = at(), hh = lt();
  function wa(e) {
    return typeof e == "bigint" || Number.isInteger(e);
  }
  var Jn = ({ value: e }) => JSON.stringify(e), mh = [{ identify: (e) => typeof e == "string", default: true, tag: "tag:yaml.org,2002:str", resolve: (e) => e, stringify: Jn }, { identify: (e) => e == null, createNode: () => new fh.Scalar(null), default: true, tag: "tag:yaml.org,2002:null", test: /^null$/, resolve: () => null, stringify: Jn }, { identify: (e) => typeof e == "boolean", default: true, tag: "tag:yaml.org,2002:bool", test: /^true$|^false$/, resolve: (e) => e === "true", stringify: Jn }, { identify: wa, default: true, tag: "tag:yaml.org,2002:int", test: /^-?(?:0|[1-9][0-9]*)$/, resolve: (e, t, { intAsBigInt: n }) => n ? BigInt(e) : parseInt(e, 10), stringify: ({ value: e }) => wa(e) ? e.toString() : JSON.stringify(e) }, { identify: (e) => typeof e == "number", default: true, tag: "tag:yaml.org,2002:float", test: /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]*)?(?:[eE][-+]?[0-9]+)?$/, resolve: (e) => parseFloat(e), stringify: Jn }], dh = { default: true, tag: "", test: /^/, resolve(e, t) {
    return t(`Unresolved plain scalar ${JSON.stringify(e)}`), e;
  } }, gh = [ph.map, hh.seq].concat(mh, dh);
  Sa.schema = gh;
});
var Ei = L((va) => {
  "use strict";
  var Rt = on("buffer"), vi = H(), yh = Mt(), bh = { identify: (e) => e instanceof Uint8Array, default: false, tag: "tag:yaml.org,2002:binary", resolve(e, t) {
    if (typeof Rt.Buffer == "function") return Rt.Buffer.from(e, "base64");
    if (typeof atob == "function") {
      let n = atob(e.replace(/[\n\r]/g, "")), r = new Uint8Array(n.length);
      for (let i = 0; i < n.length; ++i) r[i] = n.charCodeAt(i);
      return r;
    } else return t("This environment does not support reading binary tags; either Buffer or atob is required"), e;
  }, stringify({ comment: e, type: t, value: n }, r, i, s) {
    if (!n) return "";
    let o = n, a;
    if (typeof Rt.Buffer == "function") a = o instanceof Rt.Buffer ? o.toString("base64") : Rt.Buffer.from(o.buffer).toString("base64");
    else if (typeof btoa == "function") {
      let l = "";
      for (let u = 0; u < o.length; ++u) l += String.fromCharCode(o[u]);
      a = btoa(l);
    } else throw new Error("This environment does not support writing binary tags; either Buffer or btoa is required");
    if (t ?? (t = vi.Scalar.BLOCK_LITERAL), t !== vi.Scalar.QUOTE_DOUBLE) {
      let l = Math.max(r.options.lineWidth - r.indent.length, r.options.minContentWidth), u = Math.ceil(a.length / l), c = new Array(u);
      for (let f = 0, p = 0; f < u; ++f, p += l) c[f] = a.substr(p, l);
      a = c.join(t === vi.Scalar.BLOCK_LITERAL ? `
` : " ");
    }
    return yh.stringifyString({ comment: e, type: t, value: a }, r, i, s);
  } };
  va.binary = bh;
});
var Qn = L((Wn) => {
  "use strict";
  var Gn = z(), qi = Pe(), kh = H(), wh = Be();
  function Ea(e, t) {
    if (Gn.isSeq(e)) for (let n = 0; n < e.items.length; ++n) {
      let r = e.items[n];
      if (!Gn.isPair(r)) {
        if (Gn.isMap(r)) {
          r.items.length > 1 && t("Each pair must have its own sequence indicator");
          let i = r.items[0] || new qi.Pair(new kh.Scalar(null));
          if (r.commentBefore && (i.key.commentBefore = i.key.commentBefore ? `${r.commentBefore}
${i.key.commentBefore}` : r.commentBefore), r.comment) {
            let s = i.value ?? i.key;
            s.comment = s.comment ? `${r.comment}
${s.comment}` : r.comment;
          }
          r = i;
        }
        e.items[n] = Gn.isPair(r) ? r : new qi.Pair(r);
      }
    }
    else t("Expected a sequence for this tag");
    return e;
  }
  function qa(e, t, n) {
    let { replacer: r } = n, i = new wh.YAMLSeq(e);
    i.tag = "tag:yaml.org,2002:pairs";
    let s = 0;
    if (t && Symbol.iterator in Object(t)) for (let o of t) {
      typeof r == "function" && (o = r.call(t, String(s++), o));
      let a, l;
      if (Array.isArray(o)) if (o.length === 2) a = o[0], l = o[1];
      else throw new TypeError(`Expected [key, value] tuple: ${o}`);
      else if (o && o instanceof Object) {
        let u = Object.keys(o);
        if (u.length === 1) a = u[0], l = o[a];
        else throw new TypeError(`Expected tuple with one key, not ${u.length} keys`);
      } else a = o;
      i.items.push(qi.createPair(a, l, n));
    }
    return i;
  }
  var Sh = { collection: "seq", default: false, tag: "tag:yaml.org,2002:pairs", resolve: Ea, createNode: qa };
  Wn.createPairs = qa;
  Wn.pairs = Sh;
  Wn.resolvePairs = Ea;
});
var Ti = L((Li) => {
  "use strict";
  var Aa = z(), Ai = Ie(), $t = _e(), xh = Be(), La = Qn(), He = class e extends xh.YAMLSeq {
    constructor() {
      super(), this.add = $t.YAMLMap.prototype.add.bind(this), this.delete = $t.YAMLMap.prototype.delete.bind(this), this.get = $t.YAMLMap.prototype.get.bind(this), this.has = $t.YAMLMap.prototype.has.bind(this), this.set = $t.YAMLMap.prototype.set.bind(this), this.tag = e.tag;
    }
    toJSON(t, n) {
      if (!n) return super.toJSON(t);
      let r = /* @__PURE__ */ new Map();
      n?.onCreate && n.onCreate(r);
      for (let i of this.items) {
        let s, o;
        if (Aa.isPair(i) ? (s = Ai.toJS(i.key, "", n), o = Ai.toJS(i.value, s, n)) : s = Ai.toJS(i, "", n), r.has(s)) throw new Error("Ordered maps must not include duplicate keys");
        r.set(s, o);
      }
      return r;
    }
    static from(t, n, r) {
      let i = La.createPairs(t, n, r), s = new this();
      return s.items = i.items, s;
    }
  };
  He.tag = "tag:yaml.org,2002:omap";
  var vh = { collection: "seq", identify: (e) => e instanceof Map, nodeClass: He, default: false, tag: "tag:yaml.org,2002:omap", resolve(e, t) {
    let n = La.resolvePairs(e, t), r = [];
    for (let { key: i } of n.items) Aa.isScalar(i) && (r.includes(i.value) ? t(`Ordered maps must not include duplicate keys: ${i.value}`) : r.push(i.value));
    return Object.assign(new He(), n);
  }, createNode: (e, t, n) => He.from(e, t, n) };
  Li.YAMLOMap = He;
  Li.omap = vh;
});
var Oa = L((Ni) => {
  "use strict";
  var Ta = H();
  function Na({ value: e, source: t }, n) {
    return t && (e ? Ca : Ia).test.test(t) ? t : e ? n.options.trueStr : n.options.falseStr;
  }
  var Ca = { identify: (e) => e === true, default: true, tag: "tag:yaml.org,2002:bool", test: /^(?:Y|y|[Yy]es|YES|[Tt]rue|TRUE|[Oo]n|ON)$/, resolve: () => new Ta.Scalar(true), stringify: Na }, Ia = { identify: (e) => e === false, default: true, tag: "tag:yaml.org,2002:bool", test: /^(?:N|n|[Nn]o|NO|[Ff]alse|FALSE|[Oo]ff|OFF)$/, resolve: () => new Ta.Scalar(false), stringify: Na };
  Ni.falseTag = Ia;
  Ni.trueTag = Ca;
});
var Da = L((Xn) => {
  "use strict";
  var Eh = H(), Ci = ut(), qh = { identify: (e) => typeof e == "number", default: true, tag: "tag:yaml.org,2002:float", test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/, resolve: (e) => e.slice(-3).toLowerCase() === "nan" ? NaN : e[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY, stringify: Ci.stringifyNumber }, Ah = { identify: (e) => typeof e == "number", default: true, tag: "tag:yaml.org,2002:float", format: "EXP", test: /^[-+]?(?:[0-9][0-9_]*)?(?:\.[0-9_]*)?[eE][-+]?[0-9]+$/, resolve: (e) => parseFloat(e.replace(/_/g, "")), stringify(e) {
    let t = Number(e.value);
    return isFinite(t) ? t.toExponential() : Ci.stringifyNumber(e);
  } }, Lh = { identify: (e) => typeof e == "number", default: true, tag: "tag:yaml.org,2002:float", test: /^[-+]?(?:[0-9][0-9_]*)?\.[0-9_]*$/, resolve(e) {
    let t = new Eh.Scalar(parseFloat(e.replace(/_/g, ""))), n = e.indexOf(".");
    if (n !== -1) {
      let r = e.substring(n + 1).replace(/_/g, "");
      r[r.length - 1] === "0" && (t.minFractionDigits = r.length);
    }
    return t;
  }, stringify: Ci.stringifyNumber };
  Xn.float = Lh;
  Xn.floatExp = Ah;
  Xn.floatNaN = qh;
});
var Pa = L((jt) => {
  "use strict";
  var Ma = ut(), zt = (e) => typeof e == "bigint" || Number.isInteger(e);
  function Zn(e, t, n, { intAsBigInt: r }) {
    let i = e[0];
    if ((i === "-" || i === "+") && (t += 1), e = e.substring(t).replace(/_/g, ""), r) {
      switch (n) {
        case 2:
          e = `0b${e}`;
          break;
        case 8:
          e = `0o${e}`;
          break;
        case 16:
          e = `0x${e}`;
          break;
      }
      let o = BigInt(e);
      return i === "-" ? BigInt(-1) * o : o;
    }
    let s = parseInt(e, n);
    return i === "-" ? -1 * s : s;
  }
  function Ii(e, t, n) {
    let { value: r } = e;
    if (zt(r)) {
      let i = r.toString(t);
      return r < 0 ? "-" + n + i.substr(1) : n + i;
    }
    return Ma.stringifyNumber(e);
  }
  var Th = { identify: zt, default: true, tag: "tag:yaml.org,2002:int", format: "BIN", test: /^[-+]?0b[0-1_]+$/, resolve: (e, t, n) => Zn(e, 2, 2, n), stringify: (e) => Ii(e, 2, "0b") }, Nh = { identify: zt, default: true, tag: "tag:yaml.org,2002:int", format: "OCT", test: /^[-+]?0[0-7_]+$/, resolve: (e, t, n) => Zn(e, 1, 8, n), stringify: (e) => Ii(e, 8, "0") }, Ch = { identify: zt, default: true, tag: "tag:yaml.org,2002:int", test: /^[-+]?[0-9][0-9_]*$/, resolve: (e, t, n) => Zn(e, 0, 10, n), stringify: Ma.stringifyNumber }, Ih = { identify: zt, default: true, tag: "tag:yaml.org,2002:int", format: "HEX", test: /^[-+]?0x[0-9a-fA-F_]+$/, resolve: (e, t, n) => Zn(e, 2, 16, n), stringify: (e) => Ii(e, 16, "0x") };
  jt.int = Ch;
  jt.intBin = Th;
  jt.intHex = Ih;
  jt.intOct = Nh;
});
var Di = L((Oi) => {
  "use strict";
  var nr = z(), er = Pe(), tr = _e(), Je = class e extends tr.YAMLMap {
    constructor(t) {
      super(t), this.tag = e.tag;
    }
    add(t) {
      let n;
      nr.isPair(t) ? n = t : t && typeof t == "object" && "key" in t && "value" in t && t.value === null ? n = new er.Pair(t.key, null) : n = new er.Pair(t, null), tr.findPair(this.items, n.key) || this.items.push(n);
    }
    get(t, n) {
      let r = tr.findPair(this.items, t);
      return !n && nr.isPair(r) ? nr.isScalar(r.key) ? r.key.value : r.key : r;
    }
    set(t, n) {
      if (typeof n != "boolean") throw new Error(`Expected boolean value for set(key, value) in a YAML set, not ${typeof n}`);
      let r = tr.findPair(this.items, t);
      r && !n ? this.items.splice(this.items.indexOf(r), 1) : !r && n && this.items.push(new er.Pair(t));
    }
    toJSON(t, n) {
      return super.toJSON(t, n, Set);
    }
    toString(t, n, r) {
      if (!t) return JSON.stringify(this);
      if (this.hasAllNullValues(true)) return super.toString(Object.assign({}, t, { allNullValues: true }), n, r);
      throw new Error("Set items must all have null values");
    }
    static from(t, n, r) {
      let { replacer: i } = r, s = new this(t);
      if (n && Symbol.iterator in Object(n)) for (let o of n) typeof i == "function" && (o = i.call(n, o, o)), s.items.push(er.createPair(o, null, r));
      return s;
    }
  };
  Je.tag = "tag:yaml.org,2002:set";
  var Oh = { collection: "map", identify: (e) => e instanceof Set, nodeClass: Je, default: false, tag: "tag:yaml.org,2002:set", createNode: (e, t, n) => Je.from(e, t, n), resolve(e, t) {
    if (nr.isMap(e)) {
      if (e.hasAllNullValues(true)) return Object.assign(new Je(), e);
      t("Set items must all have null values");
    } else t("Expected a mapping for this tag");
    return e;
  } };
  Oi.YAMLSet = Je;
  Oi.set = Oh;
});
var Pi = L((rr) => {
  "use strict";
  var Dh = ut();
  function Mi(e, t) {
    let n = e[0], r = n === "-" || n === "+" ? e.substring(1) : e, i = (o) => t ? BigInt(o) : Number(o), s = r.replace(/_/g, "").split(":").reduce((o, a) => o * i(60) + i(a), i(0));
    return n === "-" ? i(-1) * s : s;
  }
  function Fa(e) {
    let { value: t } = e, n = (o) => o;
    if (typeof t == "bigint") n = (o) => BigInt(o);
    else if (isNaN(t) || !isFinite(t)) return Dh.stringifyNumber(e);
    let r = "";
    t < 0 && (r = "-", t *= n(-1));
    let i = n(60), s = [t % i];
    return t < 60 ? s.unshift(0) : (t = (t - s[0]) / i, s.unshift(t % i), t >= 60 && (t = (t - s[0]) / i, s.unshift(t))), r + s.map((o) => String(o).padStart(2, "0")).join(":").replace(/000000\d*$/, "");
  }
  var Mh = { identify: (e) => typeof e == "bigint" || Number.isInteger(e), default: true, tag: "tag:yaml.org,2002:int", format: "TIME", test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+$/, resolve: (e, t, { intAsBigInt: n }) => Mi(e, n), stringify: Fa }, Ph = { identify: (e) => typeof e == "number", default: true, tag: "tag:yaml.org,2002:float", format: "TIME", test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*$/, resolve: (e) => Mi(e, false), stringify: Fa }, _a = { identify: (e) => e instanceof Date, default: true, tag: "tag:yaml.org,2002:timestamp", test: RegExp("^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})(?:(?:t|T|[ \\t]+)([0-9]{1,2}):([0-9]{1,2}):([0-9]{1,2}(\\.[0-9]+)?)(?:[ \\t]*(Z|[-+][012]?[0-9](?::[0-9]{2})?))?)?$"), resolve(e) {
    let t = e.match(_a.test);
    if (!t) throw new Error("!!timestamp expects a date, starting with yyyy-mm-dd");
    let [, n, r, i, s, o, a] = t.map(Number), l = t[7] ? Number((t[7] + "00").substr(1, 3)) : 0, u = Date.UTC(n, r - 1, i, s || 0, o || 0, a || 0, l), c = t[8];
    if (c && c !== "Z") {
      let f = Mi(c, false);
      Math.abs(f) < 30 && (f *= 60), u -= 6e4 * f;
    }
    return new Date(u);
  }, stringify: ({ value: e }) => e?.toISOString().replace(/(T00:00:00)?\.000Z$/, "") ?? "" };
  rr.floatTime = Ph;
  rr.intTime = Mh;
  rr.timestamp = _a;
});
var $a = L((Ra) => {
  "use strict";
  var Fh = at(), _h = Un(), Bh = lt(), Rh = Bt(), $h = Ei(), Ba = Oa(), Fi = Da(), ir = Pa(), zh = Fn(), jh = Ti(), Vh = Qn(), Uh = Di(), _i = Pi(), Kh = [Fh.map, Bh.seq, Rh.string, _h.nullTag, Ba.trueTag, Ba.falseTag, ir.intBin, ir.intOct, ir.int, ir.intHex, Fi.floatNaN, Fi.floatExp, Fi.float, $h.binary, zh.merge, jh.omap, Vh.pairs, Uh.set, _i.intTime, _i.floatTime, _i.timestamp];
  Ra.schema = Kh;
});
var Wa = L(($i) => {
  "use strict";
  var Ua = at(), Yh = Un(), Ka = lt(), Hh = Bt(), Jh = gi(), Bi = bi(), Ri = wi(), Gh = ka(), Wh = xa(), Ya = Ei(), Vt = Fn(), Ha = Ti(), Ja = Qn(), za = $a(), Ga = Di(), sr = Pi(), ja = /* @__PURE__ */ new Map([["core", Gh.schema], ["failsafe", [Ua.map, Ka.seq, Hh.string]], ["json", Wh.schema], ["yaml11", za.schema], ["yaml-1.1", za.schema]]), Va = { binary: Ya.binary, bool: Jh.boolTag, float: Bi.float, floatExp: Bi.floatExp, floatNaN: Bi.floatNaN, floatTime: sr.floatTime, int: Ri.int, intHex: Ri.intHex, intOct: Ri.intOct, intTime: sr.intTime, map: Ua.map, merge: Vt.merge, null: Yh.nullTag, omap: Ha.omap, pairs: Ja.pairs, seq: Ka.seq, set: Ga.set, timestamp: sr.timestamp }, Qh = { "tag:yaml.org,2002:binary": Ya.binary, "tag:yaml.org,2002:merge": Vt.merge, "tag:yaml.org,2002:omap": Ha.omap, "tag:yaml.org,2002:pairs": Ja.pairs, "tag:yaml.org,2002:set": Ga.set, "tag:yaml.org,2002:timestamp": sr.timestamp };
  function Xh(e, t, n) {
    let r = ja.get(t);
    if (r && !e) return n && !r.includes(Vt.merge) ? r.concat(Vt.merge) : r.slice();
    let i = r;
    if (!i) if (Array.isArray(e)) i = [];
    else {
      let s = Array.from(ja.keys()).filter((o) => o !== "yaml11").map((o) => JSON.stringify(o)).join(", ");
      throw new Error(`Unknown schema "${t}"; use one of ${s} or define customTags array`);
    }
    if (Array.isArray(e)) for (let s of e) i = i.concat(s);
    else typeof e == "function" && (i = e(i.slice()));
    return n && (i = i.concat(Vt.merge)), i.reduce((s, o) => {
      let a = typeof o == "string" ? Va[o] : o;
      if (!a) {
        let l = JSON.stringify(o), u = Object.keys(Va).map((c) => JSON.stringify(c)).join(", ");
        throw new Error(`Unknown custom tag ${l}; use one of ${u}`);
      }
      return s.includes(a) || s.push(a), s;
    }, []);
  }
  $i.coreKnownTags = Qh;
  $i.getTags = Xh;
});
var Vi = L((Qa) => {
  "use strict";
  var zi = z(), Zh = at(), em = lt(), tm = Bt(), or = Wa(), nm = (e, t) => e.key < t.key ? -1 : e.key > t.key ? 1 : 0, ji = class e {
    constructor({ compat: t, customTags: n, merge: r, resolveKnownTags: i, schema: s, sortMapEntries: o, toStringDefaults: a }) {
      this.compat = Array.isArray(t) ? or.getTags(t, "compat") : t ? or.getTags(null, t) : null, this.name = typeof s == "string" && s || "core", this.knownTags = i ? or.coreKnownTags : {}, this.tags = or.getTags(n, this.name, r), this.toStringOptions = a ?? null, Object.defineProperty(this, zi.MAP, { value: Zh.map }), Object.defineProperty(this, zi.SCALAR, { value: tm.string }), Object.defineProperty(this, zi.SEQ, { value: em.seq }), this.sortMapEntries = typeof o == "function" ? o : o === true ? nm : null;
    }
    clone() {
      let t = Object.create(e.prototype, Object.getOwnPropertyDescriptors(this));
      return t.tags = this.tags.slice(), t;
    }
  };
  Qa.Schema = ji;
});
var Za = L((Xa) => {
  "use strict";
  var rm = z(), Ui = Pt(), Ut = It();
  function im(e, t) {
    let n = [], r = t.directives === true;
    if (t.directives !== false && e.directives) {
      let l = e.directives.toString(e);
      l ? (n.push(l), r = true) : e.directives.docStart && (r = true);
    }
    r && n.push("---");
    let i = Ui.createStringifyContext(e, t), { commentString: s } = i.options;
    if (e.commentBefore) {
      n.length !== 1 && n.unshift("");
      let l = s(e.commentBefore);
      n.unshift(Ut.indentComment(l, ""));
    }
    let o = false, a = null;
    if (e.contents) {
      if (rm.isNode(e.contents)) {
        if (e.contents.spaceBefore && r && n.push(""), e.contents.commentBefore) {
          let c = s(e.contents.commentBefore);
          n.push(Ut.indentComment(c, ""));
        }
        i.forceBlockIndent = !!e.comment, a = e.contents.comment;
      }
      let l = a ? void 0 : () => o = true, u = Ui.stringify(e.contents, i, () => a = null, l);
      a && (u += Ut.lineComment(u, "", s(a))), (u[0] === "|" || u[0] === ">") && n[n.length - 1] === "---" ? n[n.length - 1] = `--- ${u}` : n.push(u);
    } else n.push(Ui.stringify(e.contents, i));
    if (e.directives?.docEnd) if (e.comment) {
      let l = s(e.comment);
      l.includes(`
`) ? (n.push("..."), n.push(Ut.indentComment(l, ""))) : n.push(`... ${l}`);
    } else n.push("...");
    else {
      let l = e.comment;
      l && o && (l = l.replace(/^\n+/, "")), l && ((!o || a) && n[n.length - 1] !== "" && n.push(""), n.push(Ut.indentComment(s(l), "")));
    }
    return n.join(`
`) + `
`;
  }
  Xa.stringifyDocument = im;
});
var Kt = L((el) => {
  "use strict";
  var sm = Nt(), ct = An(), fe = z(), om = Pe(), am = Ie(), lm = Vi(), um = Za(), Ki = xn(), cm = Gr(), fm = Ct(), Yi = Jr(), Hi = class e {
    constructor(t, n, r) {
      this.commentBefore = null, this.comment = null, this.errors = [], this.warnings = [], Object.defineProperty(this, fe.NODE_TYPE, { value: fe.DOC });
      let i = null;
      typeof n == "function" || Array.isArray(n) ? i = n : r === void 0 && n && (r = n, n = void 0);
      let s = Object.assign({ intAsBigInt: false, keepSourceTokens: false, logLevel: "warn", prettyErrors: true, strict: true, stringKeys: false, uniqueKeys: true, version: "1.2" }, r);
      this.options = s;
      let { version: o } = s;
      r?._directives ? (this.directives = r._directives.atDocument(), this.directives.yaml.explicit && (o = this.directives.yaml.version)) : this.directives = new Yi.Directives({ version: o }), this.setSchema(o, r), this.contents = t === void 0 ? null : this.createNode(t, i, r);
    }
    clone() {
      let t = Object.create(e.prototype, { [fe.NODE_TYPE]: { value: fe.DOC } });
      return t.commentBefore = this.commentBefore, t.comment = this.comment, t.errors = this.errors.slice(), t.warnings = this.warnings.slice(), t.options = Object.assign({}, this.options), this.directives && (t.directives = this.directives.clone()), t.schema = this.schema.clone(), t.contents = fe.isNode(this.contents) ? this.contents.clone(t.schema) : this.contents, this.range && (t.range = this.range.slice()), t;
    }
    add(t) {
      ft(this.contents) && this.contents.add(t);
    }
    addIn(t, n) {
      ft(this.contents) && this.contents.addIn(t, n);
    }
    createAlias(t, n) {
      if (!t.anchor) {
        let r = Ki.anchorNames(this);
        t.anchor = !n || r.has(n) ? Ki.findNewAnchor(n || "a", r) : n;
      }
      return new sm.Alias(t.anchor);
    }
    createNode(t, n, r) {
      let i;
      if (typeof n == "function") t = n.call({ "": t }, "", t), i = n;
      else if (Array.isArray(n)) {
        let b = (q) => typeof q == "number" || q instanceof String || q instanceof Number, k = n.filter(b).map(String);
        k.length > 0 && (n = n.concat(k)), i = n;
      } else r === void 0 && n && (r = n, n = void 0);
      let { aliasDuplicateObjects: s, anchorPrefix: o, flow: a, keepUndefined: l, onTagObj: u, tag: c } = r ?? {}, { onAnchor: f, setAnchors: p, sourceObjects: h } = Ki.createNodeAnchors(this, o || "a"), y = { aliasDuplicateObjects: s ?? true, keepUndefined: l ?? false, onAnchor: f, onTagObj: u, replacer: i, schema: this.schema, sourceObjects: h }, g = fm.createNode(t, c, y);
      return a && fe.isCollection(g) && (g.flow = true), p(), g;
    }
    createPair(t, n, r = {}) {
      let i = this.createNode(t, null, r), s = this.createNode(n, null, r);
      return new om.Pair(i, s);
    }
    delete(t) {
      return ft(this.contents) ? this.contents.delete(t) : false;
    }
    deleteIn(t) {
      return ct.isEmptyPath(t) ? this.contents == null ? false : (this.contents = null, true) : ft(this.contents) ? this.contents.deleteIn(t) : false;
    }
    get(t, n) {
      return fe.isCollection(this.contents) ? this.contents.get(t, n) : void 0;
    }
    getIn(t, n) {
      return ct.isEmptyPath(t) ? !n && fe.isScalar(this.contents) ? this.contents.value : this.contents : fe.isCollection(this.contents) ? this.contents.getIn(t, n) : void 0;
    }
    has(t) {
      return fe.isCollection(this.contents) ? this.contents.has(t) : false;
    }
    hasIn(t) {
      return ct.isEmptyPath(t) ? this.contents !== void 0 : fe.isCollection(this.contents) ? this.contents.hasIn(t) : false;
    }
    set(t, n) {
      this.contents == null ? this.contents = ct.collectionFromPath(this.schema, [t], n) : ft(this.contents) && this.contents.set(t, n);
    }
    setIn(t, n) {
      ct.isEmptyPath(t) ? this.contents = n : this.contents == null ? this.contents = ct.collectionFromPath(this.schema, Array.from(t), n) : ft(this.contents) && this.contents.setIn(t, n);
    }
    setSchema(t, n = {}) {
      typeof t == "number" && (t = String(t));
      let r;
      switch (t) {
        case "1.1":
          this.directives ? this.directives.yaml.version = "1.1" : this.directives = new Yi.Directives({ version: "1.1" }), r = { resolveKnownTags: false, schema: "yaml-1.1" };
          break;
        case "1.2":
        case "next":
          this.directives ? this.directives.yaml.version = t : this.directives = new Yi.Directives({ version: t }), r = { resolveKnownTags: true, schema: "core" };
          break;
        case null:
          this.directives && delete this.directives, r = null;
          break;
        default: {
          let i = JSON.stringify(t);
          throw new Error(`Expected '1.1', '1.2' or null as first argument, but found: ${i}`);
        }
      }
      if (n.schema instanceof Object) this.schema = n.schema;
      else if (r) this.schema = new lm.Schema(Object.assign(r, n));
      else throw new Error("With a null YAML version, the { schema: Schema } option is required");
    }
    toJS({ json: t, jsonArg: n, mapAsMap: r, maxAliasCount: i, onAnchor: s, reviver: o } = {}) {
      let a = { anchors: /* @__PURE__ */ new Map(), doc: this, keep: !t, mapAsMap: r === true, mapKeyWarned: false, maxAliasCount: typeof i == "number" ? i : 100 }, l = am.toJS(this.contents, n ?? "", a);
      if (typeof s == "function") for (let { count: u, res: c } of a.anchors.values()) s(c, u);
      return typeof o == "function" ? cm.applyReviver(o, { "": l }, "", l) : l;
    }
    toJSON(t, n) {
      return this.toJS({ json: true, jsonArg: t, mapAsMap: false, onAnchor: n });
    }
    toString(t = {}) {
      if (this.errors.length > 0) throw new Error("Document with errors cannot be stringified");
      if ("indent" in t && (!Number.isInteger(t.indent) || Number(t.indent) <= 0)) {
        let n = JSON.stringify(t.indent);
        throw new Error(`"indent" option must be a positive integer, not ${n}`);
      }
      return um.stringifyDocument(this, t);
    }
  };
  function ft(e) {
    if (fe.isCollection(e)) return true;
    throw new Error("Expected a YAML collection as document contents");
  }
  el.Document = Hi;
});
var Jt = L((Ht) => {
  "use strict";
  var Yt = class extends Error {
    constructor(t, n, r, i) {
      super(), this.name = t, this.code = r, this.message = i, this.pos = n;
    }
  }, Ji = class extends Yt {
    constructor(t, n, r) {
      super("YAMLParseError", t, n, r);
    }
  }, Gi = class extends Yt {
    constructor(t, n, r) {
      super("YAMLWarning", t, n, r);
    }
  }, pm = (e, t) => (n) => {
    if (n.pos[0] === -1) return;
    n.linePos = n.pos.map((a) => t.linePos(a));
    let { line: r, col: i } = n.linePos[0];
    n.message += ` at line ${r}, column ${i}`;
    let s = i - 1, o = e.substring(t.lineStarts[r - 1], t.lineStarts[r]).replace(/[\n\r]+$/, "");
    if (s >= 60 && o.length > 80) {
      let a = Math.min(s - 39, o.length - 79);
      o = "\u2026" + o.substring(a), s -= a - 1;
    }
    if (o.length > 80 && (o = o.substring(0, 79) + "\u2026"), r > 1 && /^ *$/.test(o.substring(0, s))) {
      let a = e.substring(t.lineStarts[r - 2], t.lineStarts[r - 1]);
      a.length > 80 && (a = a.substring(0, 79) + `\u2026
`), o = a + o;
    }
    if (/[^ ]/.test(o)) {
      let a = 1, l = n.linePos[1];
      l?.line === r && l.col > i && (a = Math.max(1, Math.min(l.col - i, 80 - s)));
      let u = " ".repeat(s) + "^".repeat(a);
      n.message += `:

${o}
${u}
`;
    }
  };
  Ht.YAMLError = Yt;
  Ht.YAMLParseError = Ji;
  Ht.YAMLWarning = Gi;
  Ht.prettifyError = pm;
});
var Gt = L((tl) => {
  "use strict";
  function hm(e, { flow: t, indicator: n, next: r, offset: i, onError: s, parentIndent: o, startOnNewline: a }) {
    let l = false, u = a, c = a, f = "", p = "", h = false, y = false, g = null, b = null, k = null, q = null, x = null, A = null, T = null;
    for (let v of e) switch (y && (v.type !== "space" && v.type !== "newline" && v.type !== "comma" && s(v.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space"), y = false), g && (u && v.type !== "comment" && v.type !== "newline" && s(g, "TAB_AS_INDENT", "Tabs are not allowed as indentation"), g = null), v.type) {
      case "space":
        !t && (n !== "doc-start" || r?.type !== "flow-collection") && v.source.includes("	") && (g = v), c = true;
        break;
      case "comment": {
        c || s(v, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
        let F = v.source.substring(1) || " ";
        f ? f += p + F : f = F, p = "", u = false;
        break;
      }
      case "newline":
        u ? f ? f += v.source : (!A || n !== "seq-item-ind") && (l = true) : p += v.source, u = true, h = true, (b || k) && (q = v), c = true;
        break;
      case "anchor":
        b && s(v, "MULTIPLE_ANCHORS", "A node can have at most one anchor"), v.source.endsWith(":") && s(v.offset + v.source.length - 1, "BAD_ALIAS", "Anchor ending in : is ambiguous", true), b = v, T ?? (T = v.offset), u = false, c = false, y = true;
        break;
      case "tag": {
        k && s(v, "MULTIPLE_TAGS", "A node can have at most one tag"), k = v, T ?? (T = v.offset), u = false, c = false, y = true;
        break;
      }
      case n:
        (b || k) && s(v, "BAD_PROP_ORDER", `Anchors and tags must be after the ${v.source} indicator`), A && s(v, "UNEXPECTED_TOKEN", `Unexpected ${v.source} in ${t ?? "collection"}`), A = v, u = n === "seq-item-ind" || n === "explicit-key-ind", c = false;
        break;
      case "comma":
        if (t) {
          x && s(v, "UNEXPECTED_TOKEN", `Unexpected , in ${t}`), x = v, u = false, c = false;
          break;
        }
      default:
        s(v, "UNEXPECTED_TOKEN", `Unexpected ${v.type} token`), u = false, c = false;
    }
    let w = e[e.length - 1], I = w ? w.offset + w.source.length : i;
    return y && r && r.type !== "space" && r.type !== "newline" && r.type !== "comma" && (r.type !== "scalar" || r.source !== "") && s(r.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space"), g && (u && g.indent <= o || r?.type === "block-map" || r?.type === "block-seq") && s(g, "TAB_AS_INDENT", "Tabs are not allowed as indentation"), { comma: x, found: A, spaceBefore: l, comment: f, hasNewline: h, anchor: b, tag: k, newlineAfterProp: q, end: I, start: T ?? I };
  }
  tl.resolveProps = hm;
});
var ar = L((nl) => {
  "use strict";
  function Wi(e) {
    if (!e) return null;
    switch (e.type) {
      case "alias":
      case "scalar":
      case "double-quoted-scalar":
      case "single-quoted-scalar":
        if (e.source.includes(`
`)) return true;
        if (e.end) {
          for (let t of e.end) if (t.type === "newline") return true;
        }
        return false;
      case "flow-collection":
        for (let t of e.items) {
          for (let n of t.start) if (n.type === "newline") return true;
          if (t.sep) {
            for (let n of t.sep) if (n.type === "newline") return true;
          }
          if (Wi(t.key) || Wi(t.value)) return true;
        }
        return false;
      default:
        return true;
    }
  }
  nl.containsNewline = Wi;
});
var Qi = L((rl) => {
  "use strict";
  var mm = ar();
  function dm(e, t, n) {
    if (t?.type === "flow-collection") {
      let r = t.end[0];
      r.indent === e && (r.source === "]" || r.source === "}") && mm.containsNewline(t) && n(r, "BAD_INDENT", "Flow end indicator should be more indented than parent", true);
    }
  }
  rl.flowIndentCheck = dm;
});
var Xi = L((sl) => {
  "use strict";
  var il = z();
  function gm(e, t, n) {
    let { uniqueKeys: r } = e.options;
    if (r === false) return false;
    let i = typeof r == "function" ? r : (s, o) => s === o || il.isScalar(s) && il.isScalar(o) && s.value === o.value;
    return t.some((s) => i(s.key, n));
  }
  sl.mapIncludes = gm;
});
var fl = L((cl) => {
  "use strict";
  var ol = Pe(), ym = _e(), al = Gt(), bm = ar(), ll = Qi(), km = Xi(), ul = "All mapping items must start at the same column";
  function wm({ composeNode: e, composeEmptyNode: t }, n, r, i, s) {
    let o = s?.nodeClass ?? ym.YAMLMap, a = new o(n.schema);
    n.atRoot && (n.atRoot = false);
    let l = r.offset, u = null;
    for (let c of r.items) {
      let { start: f, key: p, sep: h, value: y } = c, g = al.resolveProps(f, { indicator: "explicit-key-ind", next: p ?? h?.[0], offset: l, onError: i, parentIndent: r.indent, startOnNewline: true }), b = !g.found;
      if (b) {
        if (p && (p.type === "block-seq" ? i(l, "BLOCK_AS_IMPLICIT_KEY", "A block sequence may not be used as an implicit map key") : "indent" in p && p.indent !== r.indent && i(l, "BAD_INDENT", ul)), !g.anchor && !g.tag && !h) {
          u = g.end, g.comment && (a.comment ? a.comment += `
` + g.comment : a.comment = g.comment);
          continue;
        }
        (g.newlineAfterProp || bm.containsNewline(p)) && i(p ?? f[f.length - 1], "MULTILINE_IMPLICIT_KEY", "Implicit keys need to be on a single line");
      } else g.found?.indent !== r.indent && i(l, "BAD_INDENT", ul);
      n.atKey = true;
      let k = g.end, q = p ? e(n, p, g, i) : t(n, k, f, null, g, i);
      n.schema.compat && ll.flowIndentCheck(r.indent, p, i), n.atKey = false, km.mapIncludes(n, a.items, q) && i(k, "DUPLICATE_KEY", "Map keys must be unique");
      let x = al.resolveProps(h ?? [], { indicator: "map-value-ind", next: y, offset: q.range[2], onError: i, parentIndent: r.indent, startOnNewline: !p || p.type === "block-scalar" });
      if (l = x.end, x.found) {
        b && (y?.type === "block-map" && !x.hasNewline && i(l, "BLOCK_AS_IMPLICIT_KEY", "Nested mappings are not allowed in compact mappings"), n.options.strict && g.start < x.found.offset - 1024 && i(q.range, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit block mapping key"));
        let A = y ? e(n, y, x, i) : t(n, l, h, null, x, i);
        n.schema.compat && ll.flowIndentCheck(r.indent, y, i), l = A.range[2];
        let T = new ol.Pair(q, A);
        n.options.keepSourceTokens && (T.srcToken = c), a.items.push(T);
      } else {
        b && i(q.range, "MISSING_CHAR", "Implicit map keys need to be followed by map values"), x.comment && (q.comment ? q.comment += `
` + x.comment : q.comment = x.comment);
        let A = new ol.Pair(q);
        n.options.keepSourceTokens && (A.srcToken = c), a.items.push(A);
      }
    }
    return u && u < l && i(u, "IMPOSSIBLE", "Map comment with trailing content"), a.range = [r.offset, l, u ?? l], a;
  }
  cl.resolveBlockMap = wm;
});
var hl = L((pl) => {
  "use strict";
  var Sm = Be(), xm = Gt(), vm = Qi();
  function Em({ composeNode: e, composeEmptyNode: t }, n, r, i, s) {
    let o = s?.nodeClass ?? Sm.YAMLSeq, a = new o(n.schema);
    n.atRoot && (n.atRoot = false), n.atKey && (n.atKey = false);
    let l = r.offset, u = null;
    for (let { start: c, value: f } of r.items) {
      let p = xm.resolveProps(c, { indicator: "seq-item-ind", next: f, offset: l, onError: i, parentIndent: r.indent, startOnNewline: true });
      if (!p.found) if (p.anchor || p.tag || f) f?.type === "block-seq" ? i(p.end, "BAD_INDENT", "All sequence items must start at the same column") : i(l, "MISSING_CHAR", "Sequence item without - indicator");
      else {
        u = p.end, p.comment && (a.comment = p.comment);
        continue;
      }
      let h = f ? e(n, f, p, i) : t(n, p.end, c, null, p, i);
      n.schema.compat && vm.flowIndentCheck(r.indent, f, i), l = h.range[2], a.items.push(h);
    }
    return a.range = [r.offset, l, u ?? l], a;
  }
  pl.resolveBlockSeq = Em;
});
var pt = L((ml) => {
  "use strict";
  function qm(e, t, n, r) {
    let i = "";
    if (e) {
      let s = false, o = "";
      for (let a of e) {
        let { source: l, type: u } = a;
        switch (u) {
          case "space":
            s = true;
            break;
          case "comment": {
            n && !s && r(a, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
            let c = l.substring(1) || " ";
            i ? i += o + c : i = c, o = "";
            break;
          }
          case "newline":
            i && (o += l), s = true;
            break;
          default:
            r(a, "UNEXPECTED_TOKEN", `Unexpected ${u} at node end`);
        }
        t += l.length;
      }
    }
    return { comment: i, offset: t };
  }
  ml.resolveEnd = qm;
});
var bl = L((yl) => {
  "use strict";
  var Am = z(), Lm = Pe(), dl = _e(), Tm = Be(), Nm = pt(), gl = Gt(), Cm = ar(), Im = Xi(), Zi = "Block collections are not allowed within flow collections", es = (e) => e && (e.type === "block-map" || e.type === "block-seq");
  function Om({ composeNode: e, composeEmptyNode: t }, n, r, i, s) {
    let o = r.start.source === "{", a = o ? "flow map" : "flow sequence", l = s?.nodeClass ?? (o ? dl.YAMLMap : Tm.YAMLSeq), u = new l(n.schema);
    u.flow = true;
    let c = n.atRoot;
    c && (n.atRoot = false), n.atKey && (n.atKey = false);
    let f = r.offset + r.start.source.length;
    for (let b = 0; b < r.items.length; ++b) {
      let k = r.items[b], { start: q, key: x, sep: A, value: T } = k, w = gl.resolveProps(q, { flow: a, indicator: "explicit-key-ind", next: x ?? A?.[0], offset: f, onError: i, parentIndent: r.indent, startOnNewline: false });
      if (!w.found) {
        if (!w.anchor && !w.tag && !A && !T) {
          b === 0 && w.comma ? i(w.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${a}`) : b < r.items.length - 1 && i(w.start, "UNEXPECTED_TOKEN", `Unexpected empty item in ${a}`), w.comment && (u.comment ? u.comment += `
` + w.comment : u.comment = w.comment), f = w.end;
          continue;
        }
        !o && n.options.strict && Cm.containsNewline(x) && i(x, "MULTILINE_IMPLICIT_KEY", "Implicit keys of flow sequence pairs need to be on a single line");
      }
      if (b === 0) w.comma && i(w.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${a}`);
      else if (w.comma || i(w.start, "MISSING_CHAR", `Missing , between ${a} items`), w.comment) {
        let I = "";
        e: for (let v of q) switch (v.type) {
          case "comma":
          case "space":
            break;
          case "comment":
            I = v.source.substring(1);
            break e;
          default:
            break e;
        }
        if (I) {
          let v = u.items[u.items.length - 1];
          Am.isPair(v) && (v = v.value ?? v.key), v.comment ? v.comment += `
` + I : v.comment = I, w.comment = w.comment.substring(I.length + 1);
        }
      }
      if (!o && !A && !w.found) {
        let I = T ? e(n, T, w, i) : t(n, w.end, A, null, w, i);
        u.items.push(I), f = I.range[2], es(T) && i(I.range, "BLOCK_IN_FLOW", Zi);
      } else {
        n.atKey = true;
        let I = w.end, v = x ? e(n, x, w, i) : t(n, I, q, null, w, i);
        es(x) && i(v.range, "BLOCK_IN_FLOW", Zi), n.atKey = false;
        let F = gl.resolveProps(A ?? [], { flow: a, indicator: "map-value-ind", next: T, offset: v.range[2], onError: i, parentIndent: r.indent, startOnNewline: false });
        if (F.found) {
          if (!o && !w.found && n.options.strict) {
            if (A) for (let O of A) {
              if (O === F.found) break;
              if (O.type === "newline") {
                i(O, "MULTILINE_IMPLICIT_KEY", "Implicit keys of flow sequence pairs need to be on a single line");
                break;
              }
            }
            w.start < F.found.offset - 1024 && i(F.found, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit flow sequence key");
          }
        } else T && ("source" in T && T.source?.[0] === ":" ? i(T, "MISSING_CHAR", `Missing space after : in ${a}`) : i(F.start, "MISSING_CHAR", `Missing , or : between ${a} items`));
        let R = T ? e(n, T, F, i) : F.found ? t(n, F.end, A, null, F, i) : null;
        R ? es(T) && i(R.range, "BLOCK_IN_FLOW", Zi) : F.comment && (v.comment ? v.comment += `
` + F.comment : v.comment = F.comment);
        let j = new Lm.Pair(v, R);
        if (n.options.keepSourceTokens && (j.srcToken = k), o) {
          let O = u;
          Im.mapIncludes(n, O.items, v) && i(I, "DUPLICATE_KEY", "Map keys must be unique"), O.items.push(j);
        } else {
          let O = new dl.YAMLMap(n.schema);
          O.flow = true, O.items.push(j);
          let C = (R ?? v).range;
          O.range = [v.range[0], C[1], C[2]], u.items.push(O);
        }
        f = R ? R.range[2] : F.end;
      }
    }
    let p = o ? "}" : "]", [h, ...y] = r.end, g = f;
    if (h?.source === p) g = h.offset + h.source.length;
    else {
      let b = a[0].toUpperCase() + a.substring(1), k = c ? `${b} must end with a ${p}` : `${b} in block collection must be sufficiently indented and end with a ${p}`;
      i(f, c ? "MISSING_CHAR" : "BAD_INDENT", k), h && h.source.length !== 1 && y.unshift(h);
    }
    if (y.length > 0) {
      let b = Nm.resolveEnd(y, g, n.options.strict, i);
      b.comment && (u.comment ? u.comment += `
` + b.comment : u.comment = b.comment), u.range = [r.offset, g, b.offset];
    } else u.range = [r.offset, g, g];
    return u;
  }
  yl.resolveFlowCollection = Om;
});
var wl = L((kl) => {
  "use strict";
  var Dm = z(), Mm = H(), Pm = _e(), Fm = Be(), _m = fl(), Bm = hl(), Rm = bl();
  function ts(e, t, n, r, i, s) {
    let o = n.type === "block-map" ? _m.resolveBlockMap(e, t, n, r, s) : n.type === "block-seq" ? Bm.resolveBlockSeq(e, t, n, r, s) : Rm.resolveFlowCollection(e, t, n, r, s), a = o.constructor;
    return i === "!" || i === a.tagName ? (o.tag = a.tagName, o) : (i && (o.tag = i), o);
  }
  function $m(e, t, n, r, i) {
    let s = r.tag, o = s ? t.directives.tagName(s.source, (p) => i(s, "TAG_RESOLVE_FAILED", p)) : null;
    if (n.type === "block-seq") {
      let { anchor: p, newlineAfterProp: h } = r, y = p && s ? p.offset > s.offset ? p : s : p ?? s;
      y && (!h || h.offset < y.offset) && i(y, "MISSING_CHAR", "Missing newline after block sequence props");
    }
    let a = n.type === "block-map" ? "map" : n.type === "block-seq" ? "seq" : n.start.source === "{" ? "map" : "seq";
    if (!s || !o || o === "!" || o === Pm.YAMLMap.tagName && a === "map" || o === Fm.YAMLSeq.tagName && a === "seq") return ts(e, t, n, i, o);
    let l = t.schema.tags.find((p) => p.tag === o && p.collection === a);
    if (!l) {
      let p = t.schema.knownTags[o];
      if (p?.collection === a) t.schema.tags.push(Object.assign({}, p, { default: false })), l = p;
      else return p ? i(s, "BAD_COLLECTION_TYPE", `${p.tag} used for ${a} collection, but expects ${p.collection ?? "scalar"}`, true) : i(s, "TAG_RESOLVE_FAILED", `Unresolved tag: ${o}`, true), ts(e, t, n, i, o);
    }
    let u = ts(e, t, n, i, o, l), c = l.resolve?.(u, (p) => i(s, "TAG_RESOLVE_FAILED", p), t.options) ?? u, f = Dm.isNode(c) ? c : new Mm.Scalar(c);
    return f.range = u.range, f.tag = o, l?.format && (f.format = l.format), f;
  }
  kl.composeCollection = $m;
});
var rs = L((Sl) => {
  "use strict";
  var ns = H();
  function zm(e, t, n) {
    let r = t.offset, i = jm(t, e.options.strict, n);
    if (!i) return { value: "", type: null, comment: "", range: [r, r, r] };
    let s = i.mode === ">" ? ns.Scalar.BLOCK_FOLDED : ns.Scalar.BLOCK_LITERAL, o = t.source ? Vm(t.source) : [], a = o.length;
    for (let g = o.length - 1; g >= 0; --g) {
      let b = o[g][1];
      if (b === "" || b === "\r") a = g;
      else break;
    }
    if (a === 0) {
      let g = i.chomp === "+" && o.length > 0 ? `
`.repeat(Math.max(1, o.length - 1)) : "", b = r + i.length;
      return t.source && (b += t.source.length), { value: g, type: s, comment: i.comment, range: [r, b, b] };
    }
    let l = t.indent + i.indent, u = t.offset + i.length, c = 0;
    for (let g = 0; g < a; ++g) {
      let [b, k] = o[g];
      if (k === "" || k === "\r") i.indent === 0 && b.length > l && (l = b.length);
      else {
        b.length < l && n(u + b.length, "MISSING_CHAR", "Block scalars with more-indented leading empty lines must use an explicit indentation indicator"), i.indent === 0 && (l = b.length), c = g, l === 0 && !e.atRoot && n(u, "BAD_INDENT", "Block scalar values in collections must be indented");
        break;
      }
      u += b.length + k.length + 1;
    }
    for (let g = o.length - 1; g >= a; --g) o[g][0].length > l && (a = g + 1);
    let f = "", p = "", h = false;
    for (let g = 0; g < c; ++g) f += o[g][0].slice(l) + `
`;
    for (let g = c; g < a; ++g) {
      let [b, k] = o[g];
      u += b.length + k.length + 1;
      let q = k[k.length - 1] === "\r";
      if (q && (k = k.slice(0, -1)), k && b.length < l) {
        let A = `Block scalar lines must not be less indented than their ${i.indent ? "explicit indentation indicator" : "first line"}`;
        n(u - k.length - (q ? 2 : 1), "BAD_INDENT", A), b = "";
      }
      s === ns.Scalar.BLOCK_LITERAL ? (f += p + b.slice(l) + k, p = `
`) : b.length > l || k[0] === "	" ? (p === " " ? p = `
` : !h && p === `
` && (p = `

`), f += p + b.slice(l) + k, p = `
`, h = true) : k === "" ? p === `
` ? f += `
` : p = `
` : (f += p + k, p = " ", h = false);
    }
    switch (i.chomp) {
      case "-":
        break;
      case "+":
        for (let g = a; g < o.length; ++g) f += `
` + o[g][0].slice(l);
        f[f.length - 1] !== `
` && (f += `
`);
        break;
      default:
        f += `
`;
    }
    let y = r + i.length + t.source.length;
    return { value: f, type: s, comment: i.comment, range: [r, y, y] };
  }
  function jm({ offset: e, props: t }, n, r) {
    if (t[0].type !== "block-scalar-header") return r(t[0], "IMPOSSIBLE", "Block scalar header not found"), null;
    let { source: i } = t[0], s = i[0], o = 0, a = "", l = -1;
    for (let p = 1; p < i.length; ++p) {
      let h = i[p];
      if (!a && (h === "-" || h === "+")) a = h;
      else {
        let y = Number(h);
        !o && y ? o = y : l === -1 && (l = e + p);
      }
    }
    l !== -1 && r(l, "UNEXPECTED_TOKEN", `Block scalar header includes extra characters: ${i}`);
    let u = false, c = "", f = i.length;
    for (let p = 1; p < t.length; ++p) {
      let h = t[p];
      switch (h.type) {
        case "space":
          u = true;
        case "newline":
          f += h.source.length;
          break;
        case "comment":
          n && !u && r(h, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters"), f += h.source.length, c = h.source.substring(1);
          break;
        case "error":
          r(h, "UNEXPECTED_TOKEN", h.message), f += h.source.length;
          break;
        default: {
          let y = `Unexpected token in block scalar header: ${h.type}`;
          r(h, "UNEXPECTED_TOKEN", y);
          let g = h.source;
          g && typeof g == "string" && (f += g.length);
        }
      }
    }
    return { mode: s, indent: o, chomp: a, comment: c, length: f };
  }
  function Vm(e) {
    let t = e.split(/\n( *)/), n = t[0], r = n.match(/^( *)/), s = [r?.[1] ? [r[1], n.slice(r[1].length)] : ["", n]];
    for (let o = 1; o < t.length; o += 2) s.push([t[o], t[o + 1]]);
    return s;
  }
  Sl.resolveBlockScalar = zm;
});
var ss = L((vl) => {
  "use strict";
  var is = H(), Um = pt();
  function Km(e, t, n) {
    let { offset: r, type: i, source: s, end: o } = e, a, l, u = (p, h, y) => n(r + p, h, y);
    switch (i) {
      case "scalar":
        a = is.Scalar.PLAIN, l = Ym(s, u);
        break;
      case "single-quoted-scalar":
        a = is.Scalar.QUOTE_SINGLE, l = Hm(s, u);
        break;
      case "double-quoted-scalar":
        a = is.Scalar.QUOTE_DOUBLE, l = Jm(s, u);
        break;
      default:
        return n(e, "UNEXPECTED_TOKEN", `Expected a flow scalar value, but found: ${i}`), { value: "", type: null, comment: "", range: [r, r + s.length, r + s.length] };
    }
    let c = r + s.length, f = Um.resolveEnd(o, c, t, n);
    return { value: l, type: a, comment: f.comment, range: [r, c, f.offset] };
  }
  function Ym(e, t) {
    let n = "";
    switch (e[0]) {
      case "	":
        n = "a tab character";
        break;
      case ",":
        n = "flow indicator character ,";
        break;
      case "%":
        n = "directive indicator character %";
        break;
      case "|":
      case ">": {
        n = `block scalar indicator ${e[0]}`;
        break;
      }
      case "@":
      case "`": {
        n = `reserved character ${e[0]}`;
        break;
      }
    }
    return n && t(0, "BAD_SCALAR_START", `Plain value cannot start with ${n}`), xl(e);
  }
  function Hm(e, t) {
    return (e[e.length - 1] !== "'" || e.length === 1) && t(e.length, "MISSING_CHAR", "Missing closing 'quote"), xl(e.slice(1, -1)).replace(/''/g, "'");
  }
  function xl(e) {
    let t = /(.*?)\r?\n/sy, n = t.exec(e);
    if (!n) return e;
    let r, i;
    try {
      r = new RegExp("(?<![ 	])[ 	]+$"), i = new RegExp("^[ 	]+|(?<![ 	])[ 	]+$", "g");
    } catch {
      r = /[ \t]+$/, i = /^[ \t]+|[ \t]+$/g;
    }
    let s = n[1].replace(r, ""), o = " ", a = t.lastIndex;
    for (; n = t.exec(e); ) {
      let u = n[1].replace(i, "");
      u === "" ? o === `
` ? s += o : o = `
` : (s += o + u, o = " "), a = t.lastIndex;
    }
    let l = /[ \t]*(.*)/sy;
    return l.lastIndex = a, n = l.exec(e), s + o + (n?.[1] ?? "");
  }
  function Jm(e, t) {
    let n = "";
    for (let r = 1; r < e.length - 1; ++r) {
      let i = e[r];
      if (!(i === "\r" && e[r + 1] === `
`)) if (i === `
`) {
        let { fold: s, offset: o } = Gm(e, r);
        n += s, r = o;
      } else if (i === "\\") {
        let s = e[++r], o = Wm[s];
        if (o) n += o;
        else if (s === `
`) for (s = e[r + 1]; s === " " || s === "	"; ) s = e[++r + 1];
        else if (s === "\r" && e[r + 1] === `
`) for (s = e[++r + 1]; s === " " || s === "	"; ) s = e[++r + 1];
        else if (s === "x" || s === "u" || s === "U") {
          let a = s === "x" ? 2 : s === "u" ? 4 : 8;
          n += Qm(e, r + 1, a, t), r += a;
        } else {
          let a = e.substr(r - 1, 2);
          t(r - 1, "BAD_DQ_ESCAPE", `Invalid escape sequence ${a}`), n += a;
        }
      } else if (i === " " || i === "	") {
        let s = r, o = e[r + 1];
        for (; o === " " || o === "	"; ) o = e[++r + 1];
        o !== `
` && !(o === "\r" && e[r + 2] === `
`) && (n += r > s ? e.slice(s, r + 1) : i);
      } else n += i;
    }
    return (e[e.length - 1] !== '"' || e.length === 1) && t(e.length, "MISSING_CHAR", 'Missing closing "quote'), n;
  }
  function Gm(e, t) {
    let n = "", r = e[t + 1];
    for (; (r === " " || r === "	" || r === `
` || r === "\r") && !(r === "\r" && e[t + 2] !== `
`); ) r === `
` && (n += `
`), t += 1, r = e[t + 1];
    return n || (n = " "), { fold: n, offset: t };
  }
  var Wm = { 0: "\0", a: "\x07", b: "\b", e: "\x1B", f: "\f", n: `
`, r: "\r", t: "	", v: "\v", N: "\x85", _: "\xA0", L: "\u2028", P: "\u2029", " ": " ", '"': '"', "/": "/", "\\": "\\", "	": "	" };
  function Qm(e, t, n, r) {
    let i = e.substr(t, n), o = i.length === n && /^[0-9a-fA-F]+$/.test(i) ? parseInt(i, 16) : NaN;
    try {
      return String.fromCodePoint(o);
    } catch {
      let a = e.substr(t - 2, n + 2);
      return r(t - 2, "BAD_DQ_ESCAPE", `Invalid escape sequence ${a}`), a;
    }
  }
  vl.resolveFlowScalar = Km;
});
var Al = L((ql) => {
  "use strict";
  var Ge = z(), El = H(), Xm = rs(), Zm = ss();
  function ed(e, t, n, r) {
    let { value: i, type: s, comment: o, range: a } = t.type === "block-scalar" ? Xm.resolveBlockScalar(e, t, r) : Zm.resolveFlowScalar(t, e.options.strict, r), l = n ? e.directives.tagName(n.source, (f) => r(n, "TAG_RESOLVE_FAILED", f)) : null, u;
    e.options.stringKeys && e.atKey ? u = e.schema[Ge.SCALAR] : l ? u = td(e.schema, i, l, n, r) : t.type === "scalar" ? u = nd(e, i, t, r) : u = e.schema[Ge.SCALAR];
    let c;
    try {
      let f = u.resolve(i, (p) => r(n ?? t, "TAG_RESOLVE_FAILED", p), e.options);
      c = Ge.isScalar(f) ? f : new El.Scalar(f);
    } catch (f) {
      let p = f instanceof Error ? f.message : String(f);
      r(n ?? t, "TAG_RESOLVE_FAILED", p), c = new El.Scalar(i);
    }
    return c.range = a, c.source = i, s && (c.type = s), l && (c.tag = l), u.format && (c.format = u.format), o && (c.comment = o), c;
  }
  function td(e, t, n, r, i) {
    if (n === "!") return e[Ge.SCALAR];
    let s = [];
    for (let a of e.tags) if (!a.collection && a.tag === n) if (a.default && a.test) s.push(a);
    else return a;
    for (let a of s) if (a.test?.test(t)) return a;
    let o = e.knownTags[n];
    return o && !o.collection ? (e.tags.push(Object.assign({}, o, { default: false, test: void 0 })), o) : (i(r, "TAG_RESOLVE_FAILED", `Unresolved tag: ${n}`, n !== "tag:yaml.org,2002:str"), e[Ge.SCALAR]);
  }
  function nd({ atKey: e, directives: t, schema: n }, r, i, s) {
    let o = n.tags.find((a) => (a.default === true || e && a.default === "key") && a.test?.test(r)) || n[Ge.SCALAR];
    if (n.compat) {
      let a = n.compat.find((l) => l.default && l.test?.test(r)) ?? n[Ge.SCALAR];
      if (o.tag !== a.tag) {
        let l = t.tagString(o.tag), u = t.tagString(a.tag), c = `Value may be parsed as either ${l} or ${u}`;
        s(i, "TAG_RESOLVE_FAILED", c, true);
      }
    }
    return o;
  }
  ql.composeScalar = ed;
});
var Tl = L((Ll) => {
  "use strict";
  function rd(e, t, n) {
    if (t) {
      n ?? (n = t.length);
      for (let r = n - 1; r >= 0; --r) {
        let i = t[r];
        switch (i.type) {
          case "space":
          case "comment":
          case "newline":
            e -= i.source.length;
            continue;
        }
        for (i = t[++r]; i?.type === "space"; ) e += i.source.length, i = t[++r];
        break;
      }
    }
    return e;
  }
  Ll.emptyScalarPosition = rd;
});
var Il = L((as) => {
  "use strict";
  var id = Nt(), sd = z(), od = wl(), Nl = Al(), ad = pt(), ld = Tl(), ud = { composeNode: Cl, composeEmptyNode: os };
  function Cl(e, t, n, r) {
    let i = e.atKey, { spaceBefore: s, comment: o, anchor: a, tag: l } = n, u, c = true;
    switch (t.type) {
      case "alias":
        u = cd(e, t, r), (a || l) && r(t, "ALIAS_PROPS", "An alias node must not specify any properties");
        break;
      case "scalar":
      case "single-quoted-scalar":
      case "double-quoted-scalar":
      case "block-scalar":
        u = Nl.composeScalar(e, t, l, r), a && (u.anchor = a.source.substring(1));
        break;
      case "block-map":
      case "block-seq":
      case "flow-collection":
        try {
          u = od.composeCollection(ud, e, t, n, r), a && (u.anchor = a.source.substring(1));
        } catch (f) {
          let p = f instanceof Error ? f.message : String(f);
          r(t, "RESOURCE_EXHAUSTION", p);
        }
        break;
      default: {
        let f = t.type === "error" ? t.message : `Unsupported token (type: ${t.type})`;
        r(t, "UNEXPECTED_TOKEN", f), c = false;
      }
    }
    return u ?? (u = os(e, t.offset, void 0, null, n, r)), a && u.anchor === "" && r(a, "BAD_ALIAS", "Anchor cannot be an empty string"), i && e.options.stringKeys && (!sd.isScalar(u) || typeof u.value != "string" || u.tag && u.tag !== "tag:yaml.org,2002:str") && r(l ?? t, "NON_STRING_KEY", "With stringKeys, all keys must be strings"), s && (u.spaceBefore = true), o && (t.type === "scalar" && t.source === "" ? u.comment = o : u.commentBefore = o), e.options.keepSourceTokens && c && (u.srcToken = t), u;
  }
  function os(e, t, n, r, { spaceBefore: i, comment: s, anchor: o, tag: a, end: l }, u) {
    let c = { type: "scalar", offset: ld.emptyScalarPosition(t, n, r), indent: -1, source: "" }, f = Nl.composeScalar(e, c, a, u);
    return o && (f.anchor = o.source.substring(1), f.anchor === "" && u(o, "BAD_ALIAS", "Anchor cannot be an empty string")), i && (f.spaceBefore = true), s && (f.comment = s, f.range[2] = l), f;
  }
  function cd({ options: e }, { offset: t, source: n, end: r }, i) {
    let s = new id.Alias(n.substring(1));
    s.source === "" && i(t, "BAD_ALIAS", "Alias cannot be an empty string"), s.source.endsWith(":") && i(t + n.length - 1, "BAD_ALIAS", "Alias ending in : is ambiguous", true);
    let o = t + n.length, a = ad.resolveEnd(r, o, e.strict, i);
    return s.range = [t, o, a.offset], a.comment && (s.comment = a.comment), s;
  }
  as.composeEmptyNode = os;
  as.composeNode = Cl;
});
var Ml = L((Dl) => {
  "use strict";
  var fd = Kt(), Ol = Il(), pd = pt(), hd = Gt();
  function md(e, t, { offset: n, start: r, value: i, end: s }, o) {
    let a = Object.assign({ _directives: t }, e), l = new fd.Document(void 0, a), u = { atKey: false, atRoot: true, directives: l.directives, options: l.options, schema: l.schema }, c = hd.resolveProps(r, { indicator: "doc-start", next: i ?? s?.[0], offset: n, onError: o, parentIndent: 0, startOnNewline: true });
    c.found && (l.directives.docStart = true, i && (i.type === "block-map" || i.type === "block-seq") && !c.hasNewline && o(c.end, "MISSING_CHAR", "Block collection cannot start on same line with directives-end marker")), l.contents = i ? Ol.composeNode(u, i, c, o) : Ol.composeEmptyNode(u, c.end, r, null, c, o);
    let f = l.contents.range[2], p = pd.resolveEnd(s, f, false, o);
    return p.comment && (l.comment = p.comment), l.range = [n, f, p.offset], l;
  }
  Dl.composeDoc = md;
});
var us = L((_l) => {
  "use strict";
  var dd = on("process"), gd = Jr(), yd = Kt(), Wt = Jt(), Pl = z(), bd = Ml(), kd = pt();
  function Qt(e) {
    if (typeof e == "number") return [e, e + 1];
    if (Array.isArray(e)) return e.length === 2 ? e : [e[0], e[1]];
    let { offset: t, source: n } = e;
    return [t, t + (typeof n == "string" ? n.length : 1)];
  }
  function Fl(e) {
    let t = "", n = false, r = false;
    for (let i = 0; i < e.length; ++i) {
      let s = e[i];
      switch (s[0]) {
        case "#":
          t += (t === "" ? "" : r ? `

` : `
`) + (s.substring(1) || " "), n = true, r = false;
          break;
        case "%":
          e[i + 1]?.[0] !== "#" && (i += 1), n = false;
          break;
        default:
          n || (r = true), n = false;
      }
    }
    return { comment: t, afterEmptyLine: r };
  }
  var ls = class {
    constructor(t = {}) {
      this.doc = null, this.atDirectives = false, this.prelude = [], this.errors = [], this.warnings = [], this.onError = (n, r, i, s) => {
        let o = Qt(n);
        s ? this.warnings.push(new Wt.YAMLWarning(o, r, i)) : this.errors.push(new Wt.YAMLParseError(o, r, i));
      }, this.directives = new gd.Directives({ version: t.version || "1.2" }), this.options = t;
    }
    decorate(t, n) {
      let { comment: r, afterEmptyLine: i } = Fl(this.prelude);
      if (r) {
        let s = t.contents;
        if (n) t.comment = t.comment ? `${t.comment}
${r}` : r;
        else if (i || t.directives.docStart || !s) t.commentBefore = r;
        else if (Pl.isCollection(s) && !s.flow && s.items.length > 0) {
          let o = s.items[0];
          Pl.isPair(o) && (o = o.key);
          let a = o.commentBefore;
          o.commentBefore = a ? `${r}
${a}` : r;
        } else {
          let o = s.commentBefore;
          s.commentBefore = o ? `${r}
${o}` : r;
        }
      }
      if (n) {
        for (let s = 0; s < this.errors.length; ++s) t.errors.push(this.errors[s]);
        for (let s = 0; s < this.warnings.length; ++s) t.warnings.push(this.warnings[s]);
      } else t.errors = this.errors, t.warnings = this.warnings;
      this.prelude = [], this.errors = [], this.warnings = [];
    }
    streamInfo() {
      return { comment: Fl(this.prelude).comment, directives: this.directives, errors: this.errors, warnings: this.warnings };
    }
    *compose(t, n = false, r = -1) {
      for (let i of t) yield* this.next(i);
      yield* this.end(n, r);
    }
    *next(t) {
      switch (dd.env.LOG_STREAM && console.dir(t, { depth: null }), t.type) {
        case "directive":
          this.directives.add(t.source, (n, r, i) => {
            let s = Qt(t);
            s[0] += n, this.onError(s, "BAD_DIRECTIVE", r, i);
          }), this.prelude.push(t.source), this.atDirectives = true;
          break;
        case "document": {
          let n = bd.composeDoc(this.options, this.directives, t, this.onError);
          this.atDirectives && !n.directives.docStart && this.onError(t, "MISSING_CHAR", "Missing directives-end/doc-start indicator line"), this.decorate(n, false), this.doc && (yield this.doc), this.doc = n, this.atDirectives = false;
          break;
        }
        case "byte-order-mark":
        case "space":
          break;
        case "comment":
        case "newline":
          this.prelude.push(t.source);
          break;
        case "error": {
          let n = t.source ? `${t.message}: ${JSON.stringify(t.source)}` : t.message, r = new Wt.YAMLParseError(Qt(t), "UNEXPECTED_TOKEN", n);
          this.atDirectives || !this.doc ? this.errors.push(r) : this.doc.errors.push(r);
          break;
        }
        case "doc-end": {
          if (!this.doc) {
            let r = "Unexpected doc-end without preceding document";
            this.errors.push(new Wt.YAMLParseError(Qt(t), "UNEXPECTED_TOKEN", r));
            break;
          }
          this.doc.directives.docEnd = true;
          let n = kd.resolveEnd(t.end, t.offset + t.source.length, this.doc.options.strict, this.onError);
          if (this.decorate(this.doc, true), n.comment) {
            let r = this.doc.comment;
            this.doc.comment = r ? `${r}
${n.comment}` : n.comment;
          }
          this.doc.range[2] = n.offset;
          break;
        }
        default:
          this.errors.push(new Wt.YAMLParseError(Qt(t), "UNEXPECTED_TOKEN", `Unsupported token ${t.type}`));
      }
    }
    *end(t = false, n = -1) {
      if (this.doc) this.decorate(this.doc, true), yield this.doc, this.doc = null;
      else if (t) {
        let r = Object.assign({ _directives: this.directives }, this.options), i = new yd.Document(void 0, r);
        this.atDirectives && this.onError(n, "MISSING_CHAR", "Missing directives-end indicator line"), i.range = [0, n, n], this.decorate(i, false), yield i;
      }
    }
  };
  _l.Composer = ls;
});
var $l = L((lr) => {
  "use strict";
  var wd = rs(), Sd = ss(), xd = Jt(), Bl = Mt();
  function vd(e, t = true, n) {
    if (e) {
      let r = (i, s, o) => {
        let a = typeof i == "number" ? i : Array.isArray(i) ? i[0] : i.offset;
        if (n) n(a, s, o);
        else throw new xd.YAMLParseError([a, a + 1], s, o);
      };
      switch (e.type) {
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
          return Sd.resolveFlowScalar(e, t, r);
        case "block-scalar":
          return wd.resolveBlockScalar({ options: { strict: t } }, e, r);
      }
    }
    return null;
  }
  function Ed(e, t) {
    let { implicitKey: n = false, indent: r, inFlow: i = false, offset: s = -1, type: o = "PLAIN" } = t, a = Bl.stringifyString({ type: o, value: e }, { implicitKey: n, indent: r > 0 ? " ".repeat(r) : "", inFlow: i, options: { blockQuote: true, lineWidth: -1 } }), l = t.end ?? [{ type: "newline", offset: -1, indent: r, source: `
` }];
    switch (a[0]) {
      case "|":
      case ">": {
        let u = a.indexOf(`
`), c = a.substring(0, u), f = a.substring(u + 1) + `
`, p = [{ type: "block-scalar-header", offset: s, indent: r, source: c }];
        return Rl(p, l) || p.push({ type: "newline", offset: -1, indent: r, source: `
` }), { type: "block-scalar", offset: s, indent: r, props: p, source: f };
      }
      case '"':
        return { type: "double-quoted-scalar", offset: s, indent: r, source: a, end: l };
      case "'":
        return { type: "single-quoted-scalar", offset: s, indent: r, source: a, end: l };
      default:
        return { type: "scalar", offset: s, indent: r, source: a, end: l };
    }
  }
  function qd(e, t, n = {}) {
    let { afterKey: r = false, implicitKey: i = false, inFlow: s = false, type: o } = n, a = "indent" in e ? e.indent : null;
    if (r && typeof a == "number" && (a += 2), !o) switch (e.type) {
      case "single-quoted-scalar":
        o = "QUOTE_SINGLE";
        break;
      case "double-quoted-scalar":
        o = "QUOTE_DOUBLE";
        break;
      case "block-scalar": {
        let u = e.props[0];
        if (u.type !== "block-scalar-header") throw new Error("Invalid block scalar header");
        o = u.source[0] === ">" ? "BLOCK_FOLDED" : "BLOCK_LITERAL";
        break;
      }
      default:
        o = "PLAIN";
    }
    let l = Bl.stringifyString({ type: o, value: t }, { implicitKey: i || a === null, indent: a !== null && a > 0 ? " ".repeat(a) : "", inFlow: s, options: { blockQuote: true, lineWidth: -1 } });
    switch (l[0]) {
      case "|":
      case ">":
        Ad(e, l);
        break;
      case '"':
        cs(e, l, "double-quoted-scalar");
        break;
      case "'":
        cs(e, l, "single-quoted-scalar");
        break;
      default:
        cs(e, l, "scalar");
    }
  }
  function Ad(e, t) {
    let n = t.indexOf(`
`), r = t.substring(0, n), i = t.substring(n + 1) + `
`;
    if (e.type === "block-scalar") {
      let s = e.props[0];
      if (s.type !== "block-scalar-header") throw new Error("Invalid block scalar header");
      s.source = r, e.source = i;
    } else {
      let { offset: s } = e, o = "indent" in e ? e.indent : -1, a = [{ type: "block-scalar-header", offset: s, indent: o, source: r }];
      Rl(a, "end" in e ? e.end : void 0) || a.push({ type: "newline", offset: -1, indent: o, source: `
` });
      for (let l of Object.keys(e)) l !== "type" && l !== "offset" && delete e[l];
      Object.assign(e, { type: "block-scalar", indent: o, props: a, source: i });
    }
  }
  function Rl(e, t) {
    if (t) for (let n of t) switch (n.type) {
      case "space":
      case "comment":
        e.push(n);
        break;
      case "newline":
        return e.push(n), true;
    }
    return false;
  }
  function cs(e, t, n) {
    switch (e.type) {
      case "scalar":
      case "double-quoted-scalar":
      case "single-quoted-scalar":
        e.type = n, e.source = t;
        break;
      case "block-scalar": {
        let r = e.props.slice(1), i = t.length;
        e.props[0].type === "block-scalar-header" && (i -= e.props[0].source.length);
        for (let s of r) s.offset += i;
        delete e.props, Object.assign(e, { type: n, source: t, end: r });
        break;
      }
      case "block-map":
      case "block-seq": {
        let i = { type: "newline", offset: e.offset + t.length, indent: e.indent, source: `
` };
        delete e.items, Object.assign(e, { type: n, source: t, end: [i] });
        break;
      }
      default: {
        let r = "indent" in e ? e.indent : -1, i = "end" in e && Array.isArray(e.end) ? e.end.filter((s) => s.type === "space" || s.type === "comment" || s.type === "newline") : [];
        for (let s of Object.keys(e)) s !== "type" && s !== "offset" && delete e[s];
        Object.assign(e, { type: n, indent: r, source: t, end: i });
      }
    }
  }
  lr.createScalarToken = Ed;
  lr.resolveAsScalar = vd;
  lr.setScalarValue = qd;
});
var jl = L((zl) => {
  "use strict";
  var Ld = (e) => "type" in e ? cr(e) : ur(e);
  function cr(e) {
    switch (e.type) {
      case "block-scalar": {
        let t = "";
        for (let n of e.props) t += cr(n);
        return t + e.source;
      }
      case "block-map":
      case "block-seq": {
        let t = "";
        for (let n of e.items) t += ur(n);
        return t;
      }
      case "flow-collection": {
        let t = e.start.source;
        for (let n of e.items) t += ur(n);
        for (let n of e.end) t += n.source;
        return t;
      }
      case "document": {
        let t = ur(e);
        if (e.end) for (let n of e.end) t += n.source;
        return t;
      }
      default: {
        let t = e.source;
        if ("end" in e && e.end) for (let n of e.end) t += n.source;
        return t;
      }
    }
  }
  function ur({ start: e, key: t, sep: n, value: r }) {
    let i = "";
    for (let s of e) i += s.source;
    if (t && (i += cr(t)), n) for (let s of n) i += s.source;
    return r && (i += cr(r)), i;
  }
  zl.stringify = Ld;
});
var Yl = L((Kl) => {
  "use strict";
  var fs = /* @__PURE__ */ Symbol("break visit"), Td = /* @__PURE__ */ Symbol("skip children"), Vl = /* @__PURE__ */ Symbol("remove item");
  function We(e, t) {
    "type" in e && e.type === "document" && (e = { start: e.start, value: e.value }), Ul(Object.freeze([]), e, t);
  }
  We.BREAK = fs;
  We.SKIP = Td;
  We.REMOVE = Vl;
  We.itemAtPath = (e, t) => {
    let n = e;
    for (let [r, i] of t) {
      let s = n?.[r];
      if (s && "items" in s) n = s.items[i];
      else return;
    }
    return n;
  };
  We.parentCollection = (e, t) => {
    let n = We.itemAtPath(e, t.slice(0, -1)), r = t[t.length - 1][0], i = n?.[r];
    if (i && "items" in i) return i;
    throw new Error("Parent collection not found");
  };
  function Ul(e, t, n) {
    let r = n(t, e);
    if (typeof r == "symbol") return r;
    for (let i of ["key", "value"]) {
      let s = t[i];
      if (s && "items" in s) {
        for (let o = 0; o < s.items.length; ++o) {
          let a = Ul(Object.freeze(e.concat([[i, o]])), s.items[o], n);
          if (typeof a == "number") o = a - 1;
          else {
            if (a === fs) return fs;
            a === Vl && (s.items.splice(o, 1), o -= 1);
          }
        }
        typeof r == "function" && i === "key" && (r = r(t, e));
      }
    }
    return typeof r == "function" ? r(t, e) : r;
  }
  Kl.visit = We;
});
var fr = L((oe) => {
  "use strict";
  var ps = $l(), Nd = jl(), Cd = Yl(), hs = "\uFEFF", ms = "", ds = "", gs = "", Id = (e) => !!e && "items" in e, Od = (e) => !!e && (e.type === "scalar" || e.type === "single-quoted-scalar" || e.type === "double-quoted-scalar" || e.type === "block-scalar");
  function Dd(e) {
    switch (e) {
      case hs:
        return "<BOM>";
      case ms:
        return "<DOC>";
      case ds:
        return "<FLOW_END>";
      case gs:
        return "<SCALAR>";
      default:
        return JSON.stringify(e);
    }
  }
  function Md(e) {
    switch (e) {
      case hs:
        return "byte-order-mark";
      case ms:
        return "doc-mode";
      case ds:
        return "flow-error-end";
      case gs:
        return "scalar";
      case "---":
        return "doc-start";
      case "...":
        return "doc-end";
      case "":
      case `
`:
      case `\r
`:
        return "newline";
      case "-":
        return "seq-item-ind";
      case "?":
        return "explicit-key-ind";
      case ":":
        return "map-value-ind";
      case "{":
        return "flow-map-start";
      case "}":
        return "flow-map-end";
      case "[":
        return "flow-seq-start";
      case "]":
        return "flow-seq-end";
      case ",":
        return "comma";
    }
    switch (e[0]) {
      case " ":
      case "	":
        return "space";
      case "#":
        return "comment";
      case "%":
        return "directive-line";
      case "*":
        return "alias";
      case "&":
        return "anchor";
      case "!":
        return "tag";
      case "'":
        return "single-quoted-scalar";
      case '"':
        return "double-quoted-scalar";
      case "|":
      case ">":
        return "block-scalar-header";
    }
    return null;
  }
  oe.createScalarToken = ps.createScalarToken;
  oe.resolveAsScalar = ps.resolveAsScalar;
  oe.setScalarValue = ps.setScalarValue;
  oe.stringify = Nd.stringify;
  oe.visit = Cd.visit;
  oe.BOM = hs;
  oe.DOCUMENT = ms;
  oe.FLOW_END = ds;
  oe.SCALAR = gs;
  oe.isCollection = Id;
  oe.isScalar = Od;
  oe.prettyToken = Dd;
  oe.tokenType = Md;
});
var ks = L((Jl) => {
  "use strict";
  var Xt = fr();
  function de(e) {
    switch (e) {
      case void 0:
      case " ":
      case `
`:
      case "\r":
      case "	":
        return true;
      default:
        return false;
    }
  }
  var Hl = new Set("0123456789ABCDEFabcdef"), Pd = new Set("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-#;/?:@&=+$_.!~*'()"), pr = new Set(",[]{}"), Fd = new Set(` ,[]{}
\r	`), ys = (e) => !e || Fd.has(e), bs = class {
    constructor() {
      this.atEnd = false, this.blockScalarIndent = -1, this.blockScalarKeep = false, this.buffer = "", this.flowKey = false, this.flowLevel = 0, this.indentNext = 0, this.indentValue = 0, this.lineEndPos = null, this.next = null, this.pos = 0;
    }
    *lex(t, n = false) {
      if (t) {
        if (typeof t != "string") throw TypeError("source is not a string");
        this.buffer = this.buffer ? this.buffer + t : t, this.lineEndPos = null;
      }
      this.atEnd = !n;
      let r = this.next ?? "stream";
      for (; r && (n || this.hasChars(1)); ) r = yield* this.parseNext(r);
    }
    atLineEnd() {
      let t = this.pos, n = this.buffer[t];
      for (; n === " " || n === "	"; ) n = this.buffer[++t];
      return !n || n === "#" || n === `
` ? true : n === "\r" ? this.buffer[t + 1] === `
` : false;
    }
    charAt(t) {
      return this.buffer[this.pos + t];
    }
    continueScalar(t) {
      let n = this.buffer[t];
      if (this.indentNext > 0) {
        let r = 0;
        for (; n === " "; ) n = this.buffer[++r + t];
        if (n === "\r") {
          let i = this.buffer[r + t + 1];
          if (i === `
` || !i && !this.atEnd) return t + r + 1;
        }
        return n === `
` || r >= this.indentNext || !n && !this.atEnd ? t + r : -1;
      }
      if (n === "-" || n === ".") {
        let r = this.buffer.substr(t, 3);
        if ((r === "---" || r === "...") && de(this.buffer[t + 3])) return -1;
      }
      return t;
    }
    getLine() {
      let t = this.lineEndPos;
      return (typeof t != "number" || t !== -1 && t < this.pos) && (t = this.buffer.indexOf(`
`, this.pos), this.lineEndPos = t), t === -1 ? this.atEnd ? this.buffer.substring(this.pos) : null : (this.buffer[t - 1] === "\r" && (t -= 1), this.buffer.substring(this.pos, t));
    }
    hasChars(t) {
      return this.pos + t <= this.buffer.length;
    }
    setNext(t) {
      return this.buffer = this.buffer.substring(this.pos), this.pos = 0, this.lineEndPos = null, this.next = t, null;
    }
    peek(t) {
      return this.buffer.substr(this.pos, t);
    }
    *parseNext(t) {
      switch (t) {
        case "stream":
          return yield* this.parseStream();
        case "line-start":
          return yield* this.parseLineStart();
        case "block-start":
          return yield* this.parseBlockStart();
        case "doc":
          return yield* this.parseDocument();
        case "flow":
          return yield* this.parseFlowCollection();
        case "quoted-scalar":
          return yield* this.parseQuotedScalar();
        case "block-scalar":
          return yield* this.parseBlockScalar();
        case "plain-scalar":
          return yield* this.parsePlainScalar();
      }
    }
    *parseStream() {
      let t = this.getLine();
      if (t === null) return this.setNext("stream");
      if (t[0] === Xt.BOM && (yield* this.pushCount(1), t = t.substring(1)), t[0] === "%") {
        let n = t.length, r = t.indexOf("#");
        for (; r !== -1; ) {
          let s = t[r - 1];
          if (s === " " || s === "	") {
            n = r - 1;
            break;
          } else r = t.indexOf("#", r + 1);
        }
        for (; ; ) {
          let s = t[n - 1];
          if (s === " " || s === "	") n -= 1;
          else break;
        }
        let i = (yield* this.pushCount(n)) + (yield* this.pushSpaces(true));
        return yield* this.pushCount(t.length - i), this.pushNewline(), "stream";
      }
      if (this.atLineEnd()) {
        let n = yield* this.pushSpaces(true);
        return yield* this.pushCount(t.length - n), yield* this.pushNewline(), "stream";
      }
      return yield Xt.DOCUMENT, yield* this.parseLineStart();
    }
    *parseLineStart() {
      let t = this.charAt(0);
      if (!t && !this.atEnd) return this.setNext("line-start");
      if (t === "-" || t === ".") {
        if (!this.atEnd && !this.hasChars(4)) return this.setNext("line-start");
        let n = this.peek(3);
        if ((n === "---" || n === "...") && de(this.charAt(3))) return yield* this.pushCount(3), this.indentValue = 0, this.indentNext = 0, n === "---" ? "doc" : "stream";
      }
      return this.indentValue = yield* this.pushSpaces(false), this.indentNext > this.indentValue && !de(this.charAt(1)) && (this.indentNext = this.indentValue), yield* this.parseBlockStart();
    }
    *parseBlockStart() {
      let [t, n] = this.peek(2);
      if (!n && !this.atEnd) return this.setNext("block-start");
      if ((t === "-" || t === "?" || t === ":") && de(n)) {
        let r = (yield* this.pushCount(1)) + (yield* this.pushSpaces(true));
        return this.indentNext = this.indentValue + 1, this.indentValue += r, "block-start";
      }
      return "doc";
    }
    *parseDocument() {
      yield* this.pushSpaces(true);
      let t = this.getLine();
      if (t === null) return this.setNext("doc");
      let n = yield* this.pushIndicators();
      switch (t[n]) {
        case "#":
          yield* this.pushCount(t.length - n);
        case void 0:
          return yield* this.pushNewline(), yield* this.parseLineStart();
        case "{":
        case "[":
          return yield* this.pushCount(1), this.flowKey = false, this.flowLevel = 1, "flow";
        case "}":
        case "]":
          return yield* this.pushCount(1), "doc";
        case "*":
          return yield* this.pushUntil(ys), "doc";
        case '"':
        case "'":
          return yield* this.parseQuotedScalar();
        case "|":
        case ">":
          return n += yield* this.parseBlockScalarHeader(), n += yield* this.pushSpaces(true), yield* this.pushCount(t.length - n), yield* this.pushNewline(), yield* this.parseBlockScalar();
        default:
          return yield* this.parsePlainScalar();
      }
    }
    *parseFlowCollection() {
      let t, n, r = -1;
      do
        t = yield* this.pushNewline(), t > 0 ? (n = yield* this.pushSpaces(false), this.indentValue = r = n) : n = 0, n += yield* this.pushSpaces(true);
      while (t + n > 0);
      let i = this.getLine();
      if (i === null) return this.setNext("flow");
      if ((r !== -1 && r < this.indentNext && i[0] !== "#" || r === 0 && (i.startsWith("---") || i.startsWith("...")) && de(i[3])) && !(r === this.indentNext - 1 && this.flowLevel === 1 && (i[0] === "]" || i[0] === "}"))) return this.flowLevel = 0, yield Xt.FLOW_END, yield* this.parseLineStart();
      let s = 0;
      for (; i[s] === ","; ) s += yield* this.pushCount(1), s += yield* this.pushSpaces(true), this.flowKey = false;
      switch (s += yield* this.pushIndicators(), i[s]) {
        case void 0:
          return "flow";
        case "#":
          return yield* this.pushCount(i.length - s), "flow";
        case "{":
        case "[":
          return yield* this.pushCount(1), this.flowKey = false, this.flowLevel += 1, "flow";
        case "}":
        case "]":
          return yield* this.pushCount(1), this.flowKey = true, this.flowLevel -= 1, this.flowLevel ? "flow" : "doc";
        case "*":
          return yield* this.pushUntil(ys), "flow";
        case '"':
        case "'":
          return this.flowKey = true, yield* this.parseQuotedScalar();
        case ":": {
          let o = this.charAt(1);
          if (this.flowKey || de(o) || o === ",") return this.flowKey = false, yield* this.pushCount(1), yield* this.pushSpaces(true), "flow";
        }
        default:
          return this.flowKey = false, yield* this.parsePlainScalar();
      }
    }
    *parseQuotedScalar() {
      let t = this.charAt(0), n = this.buffer.indexOf(t, this.pos + 1);
      if (t === "'") for (; n !== -1 && this.buffer[n + 1] === "'"; ) n = this.buffer.indexOf("'", n + 2);
      else for (; n !== -1; ) {
        let s = 0;
        for (; this.buffer[n - 1 - s] === "\\"; ) s += 1;
        if (s % 2 === 0) break;
        n = this.buffer.indexOf('"', n + 1);
      }
      let r = this.buffer.substring(0, n), i = r.indexOf(`
`, this.pos);
      if (i !== -1) {
        for (; i !== -1; ) {
          let s = this.continueScalar(i + 1);
          if (s === -1) break;
          i = r.indexOf(`
`, s);
        }
        i !== -1 && (n = i - (r[i - 1] === "\r" ? 2 : 1));
      }
      if (n === -1) {
        if (!this.atEnd) return this.setNext("quoted-scalar");
        n = this.buffer.length;
      }
      return yield* this.pushToIndex(n + 1, false), this.flowLevel ? "flow" : "doc";
    }
    *parseBlockScalarHeader() {
      this.blockScalarIndent = -1, this.blockScalarKeep = false;
      let t = this.pos;
      for (; ; ) {
        let n = this.buffer[++t];
        if (n === "+") this.blockScalarKeep = true;
        else if (n > "0" && n <= "9") this.blockScalarIndent = Number(n) - 1;
        else if (n !== "-") break;
      }
      return yield* this.pushUntil((n) => de(n) || n === "#");
    }
    *parseBlockScalar() {
      let t = this.pos - 1, n = 0, r;
      e: for (let s = this.pos; r = this.buffer[s]; ++s) switch (r) {
        case " ":
          n += 1;
          break;
        case `
`:
          t = s, n = 0;
          break;
        case "\r": {
          let o = this.buffer[s + 1];
          if (!o && !this.atEnd) return this.setNext("block-scalar");
          if (o === `
`) break;
        }
        default:
          break e;
      }
      if (!r && !this.atEnd) return this.setNext("block-scalar");
      if (n >= this.indentNext) {
        this.blockScalarIndent === -1 ? this.indentNext = n : this.indentNext = this.blockScalarIndent + (this.indentNext === 0 ? 1 : this.indentNext);
        do {
          let s = this.continueScalar(t + 1);
          if (s === -1) break;
          t = this.buffer.indexOf(`
`, s);
        } while (t !== -1);
        if (t === -1) {
          if (!this.atEnd) return this.setNext("block-scalar");
          t = this.buffer.length;
        }
      }
      let i = t + 1;
      for (r = this.buffer[i]; r === " "; ) r = this.buffer[++i];
      if (r === "	") {
        for (; r === "	" || r === " " || r === "\r" || r === `
`; ) r = this.buffer[++i];
        t = i - 1;
      } else if (!this.blockScalarKeep) do {
        let s = t - 1, o = this.buffer[s];
        o === "\r" && (o = this.buffer[--s]);
        let a = s;
        for (; o === " "; ) o = this.buffer[--s];
        if (o === `
` && s >= this.pos && s + 1 + n > a) t = s;
        else break;
      } while (true);
      return yield Xt.SCALAR, yield* this.pushToIndex(t + 1, true), yield* this.parseLineStart();
    }
    *parsePlainScalar() {
      let t = this.flowLevel > 0, n = this.pos - 1, r = this.pos - 1, i;
      for (; i = this.buffer[++r]; ) if (i === ":") {
        let s = this.buffer[r + 1];
        if (de(s) || t && pr.has(s)) break;
        n = r;
      } else if (de(i)) {
        let s = this.buffer[r + 1];
        if (i === "\r" && (s === `
` ? (r += 1, i = `
`, s = this.buffer[r + 1]) : n = r), s === "#" || t && pr.has(s)) break;
        if (i === `
`) {
          let o = this.continueScalar(r + 1);
          if (o === -1) break;
          r = Math.max(r, o - 2);
        }
      } else {
        if (t && pr.has(i)) break;
        n = r;
      }
      return !i && !this.atEnd ? this.setNext("plain-scalar") : (yield Xt.SCALAR, yield* this.pushToIndex(n + 1, true), t ? "flow" : "doc");
    }
    *pushCount(t) {
      return t > 0 ? (yield this.buffer.substr(this.pos, t), this.pos += t, t) : 0;
    }
    *pushToIndex(t, n) {
      let r = this.buffer.slice(this.pos, t);
      return r ? (yield r, this.pos += r.length, r.length) : (n && (yield ""), 0);
    }
    *pushIndicators() {
      let t = 0;
      e: for (; ; ) {
        switch (this.charAt(0)) {
          case "!":
            t += yield* this.pushTag(), t += yield* this.pushSpaces(true);
            continue e;
          case "&":
            t += yield* this.pushUntil(ys), t += yield* this.pushSpaces(true);
            continue e;
          case "-":
          case "?":
          case ":": {
            let n = this.flowLevel > 0, r = this.charAt(1);
            if (de(r) || n && pr.has(r)) {
              n ? this.flowKey && (this.flowKey = false) : this.indentNext = this.indentValue + 1, t += yield* this.pushCount(1), t += yield* this.pushSpaces(true);
              continue e;
            }
          }
        }
        break e;
      }
      return t;
    }
    *pushTag() {
      if (this.charAt(1) === "<") {
        let t = this.pos + 2, n = this.buffer[t];
        for (; !de(n) && n !== ">"; ) n = this.buffer[++t];
        return yield* this.pushToIndex(n === ">" ? t + 1 : t, false);
      } else {
        let t = this.pos + 1, n = this.buffer[t];
        for (; n; ) if (Pd.has(n)) n = this.buffer[++t];
        else if (n === "%" && Hl.has(this.buffer[t + 1]) && Hl.has(this.buffer[t + 2])) n = this.buffer[t += 3];
        else break;
        return yield* this.pushToIndex(t, false);
      }
    }
    *pushNewline() {
      let t = this.buffer[this.pos];
      return t === `
` ? yield* this.pushCount(1) : t === "\r" && this.charAt(1) === `
` ? yield* this.pushCount(2) : 0;
    }
    *pushSpaces(t) {
      let n = this.pos - 1, r;
      do
        r = this.buffer[++n];
      while (r === " " || t && r === "	");
      let i = n - this.pos;
      return i > 0 && (yield this.buffer.substr(this.pos, i), this.pos = n), i;
    }
    *pushUntil(t) {
      let n = this.pos, r = this.buffer[n];
      for (; !t(r); ) r = this.buffer[++n];
      return yield* this.pushToIndex(n, false);
    }
  };
  Jl.Lexer = bs;
});
var Ss = L((Gl) => {
  "use strict";
  var ws = class {
    constructor() {
      this.lineStarts = [], this.addNewLine = (t) => this.lineStarts.push(t), this.linePos = (t) => {
        let n = 0, r = this.lineStarts.length;
        for (; n < r; ) {
          let s = n + r >> 1;
          this.lineStarts[s] < t ? n = s + 1 : r = s;
        }
        if (this.lineStarts[n] === t) return { line: n + 1, col: 1 };
        if (n === 0) return { line: 0, col: t };
        let i = this.lineStarts[n - 1];
        return { line: n, col: t - i + 1 };
      };
    }
  };
  Gl.LineCounter = ws;
});
var vs = L((eu) => {
  "use strict";
  var _d = on("process"), Wl = fr(), Bd = ks();
  function Re(e, t) {
    for (let n = 0; n < e.length; ++n) if (e[n].type === t) return true;
    return false;
  }
  function Ql(e) {
    for (let t = 0; t < e.length; ++t) switch (e[t].type) {
      case "space":
      case "comment":
      case "newline":
        break;
      default:
        return t;
    }
    return -1;
  }
  function Zl(e) {
    switch (e?.type) {
      case "alias":
      case "scalar":
      case "single-quoted-scalar":
      case "double-quoted-scalar":
      case "flow-collection":
        return true;
      default:
        return false;
    }
  }
  function hr(e) {
    switch (e.type) {
      case "document":
        return e.start;
      case "block-map": {
        let t = e.items[e.items.length - 1];
        return t.sep ?? t.start;
      }
      case "block-seq":
        return e.items[e.items.length - 1].start;
      default:
        return [];
    }
  }
  function ht(e) {
    if (e.length === 0) return [];
    let t = e.length;
    e: for (; --t >= 0; ) switch (e[t].type) {
      case "doc-start":
      case "explicit-key-ind":
      case "map-value-ind":
      case "seq-item-ind":
      case "newline":
        break e;
    }
    for (; e[++t]?.type === "space"; ) ;
    return e.splice(t, e.length);
  }
  function mr(e, t) {
    if (t.length < 1e5) Array.prototype.push.apply(e, t);
    else for (let n = 0; n < t.length; ++n) e.push(t[n]);
  }
  function Xl(e) {
    if (e.start.type === "flow-seq-start") for (let t of e.items) t.sep && !t.value && !Re(t.start, "explicit-key-ind") && !Re(t.sep, "map-value-ind") && (t.key && (t.value = t.key), delete t.key, Zl(t.value) ? t.value.end ? mr(t.value.end, t.sep) : t.value.end = t.sep : mr(t.start, t.sep), delete t.sep);
  }
  var xs = class {
    constructor(t) {
      this.atNewLine = true, this.atScalar = false, this.indent = 0, this.offset = 0, this.onKeyLine = false, this.stack = [], this.source = "", this.type = "", this.lexer = new Bd.Lexer(), this.onNewLine = t;
    }
    *parse(t, n = false) {
      this.onNewLine && this.offset === 0 && this.onNewLine(0);
      for (let r of this.lexer.lex(t, n)) yield* this.next(r);
      n || (yield* this.end());
    }
    *next(t) {
      if (this.source = t, _d.env.LOG_TOKENS && console.log("|", Wl.prettyToken(t)), this.atScalar) {
        this.atScalar = false, yield* this.step(), this.offset += t.length;
        return;
      }
      let n = Wl.tokenType(t);
      if (n) if (n === "scalar") this.atNewLine = false, this.atScalar = true, this.type = "scalar";
      else {
        switch (this.type = n, yield* this.step(), n) {
          case "newline":
            this.atNewLine = true, this.indent = 0, this.onNewLine && this.onNewLine(this.offset + t.length);
            break;
          case "space":
            this.atNewLine && t[0] === " " && (this.indent += t.length);
            break;
          case "explicit-key-ind":
          case "map-value-ind":
          case "seq-item-ind":
            this.atNewLine && (this.indent += t.length);
            break;
          case "doc-mode":
          case "flow-error-end":
            return;
          default:
            this.atNewLine = false;
        }
        this.offset += t.length;
      }
      else {
        let r = `Not a YAML token: ${t}`;
        yield* this.pop({ type: "error", offset: this.offset, message: r, source: t }), this.offset += t.length;
      }
    }
    *end() {
      for (; this.stack.length > 0; ) yield* this.pop();
    }
    get sourceToken() {
      return { type: this.type, offset: this.offset, indent: this.indent, source: this.source };
    }
    *step() {
      let t = this.peek(1);
      if (this.type === "doc-end" && t?.type !== "doc-end") {
        for (; this.stack.length > 0; ) yield* this.pop();
        this.stack.push({ type: "doc-end", offset: this.offset, source: this.source });
        return;
      }
      if (!t) return yield* this.stream();
      switch (t.type) {
        case "document":
          return yield* this.document(t);
        case "alias":
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
          return yield* this.scalar(t);
        case "block-scalar":
          return yield* this.blockScalar(t);
        case "block-map":
          return yield* this.blockMap(t);
        case "block-seq":
          return yield* this.blockSequence(t);
        case "flow-collection":
          return yield* this.flowCollection(t);
        case "doc-end":
          return yield* this.documentEnd(t);
      }
      yield* this.pop();
    }
    peek(t) {
      return this.stack[this.stack.length - t];
    }
    *pop(t) {
      let n = t ?? this.stack.pop();
      if (!n) yield { type: "error", offset: this.offset, source: "", message: "Tried to pop an empty stack" };
      else if (this.stack.length === 0) yield n;
      else {
        let r = this.peek(1);
        switch (n.type === "block-scalar" ? n.indent = "indent" in r ? r.indent : 0 : n.type === "flow-collection" && r.type === "document" && (n.indent = 0), n.type === "flow-collection" && Xl(n), r.type) {
          case "document":
            r.value = n;
            break;
          case "block-scalar":
            r.props.push(n);
            break;
          case "block-map": {
            let i = r.items[r.items.length - 1];
            if (i.value) {
              r.items.push({ start: [], key: n, sep: [] }), this.onKeyLine = true;
              return;
            } else if (i.sep) i.value = n;
            else {
              Object.assign(i, { key: n, sep: [] }), this.onKeyLine = !i.explicitKey;
              return;
            }
            break;
          }
          case "block-seq": {
            let i = r.items[r.items.length - 1];
            i.value ? r.items.push({ start: [], value: n }) : i.value = n;
            break;
          }
          case "flow-collection": {
            let i = r.items[r.items.length - 1];
            !i || i.value ? r.items.push({ start: [], key: n, sep: [] }) : i.sep ? i.value = n : Object.assign(i, { key: n, sep: [] });
            return;
          }
          default:
            yield* this.pop(), yield* this.pop(n);
        }
        if ((r.type === "document" || r.type === "block-map" || r.type === "block-seq") && (n.type === "block-map" || n.type === "block-seq")) {
          let i = n.items[n.items.length - 1];
          i && !i.sep && !i.value && i.start.length > 0 && Ql(i.start) === -1 && (n.indent === 0 || i.start.every((s) => s.type !== "comment" || s.indent < n.indent)) && (r.type === "document" ? r.end = i.start : r.items.push({ start: i.start }), n.items.splice(-1, 1));
        }
      }
    }
    *stream() {
      switch (this.type) {
        case "directive-line":
          yield { type: "directive", offset: this.offset, source: this.source };
          return;
        case "byte-order-mark":
        case "space":
        case "comment":
        case "newline":
          yield this.sourceToken;
          return;
        case "doc-mode":
        case "doc-start": {
          let t = { type: "document", offset: this.offset, start: [] };
          this.type === "doc-start" && t.start.push(this.sourceToken), this.stack.push(t);
          return;
        }
      }
      yield { type: "error", offset: this.offset, message: `Unexpected ${this.type} token in YAML stream`, source: this.source };
    }
    *document(t) {
      if (t.value) return yield* this.lineEnd(t);
      switch (this.type) {
        case "doc-start": {
          Ql(t.start) !== -1 ? (yield* this.pop(), yield* this.step()) : t.start.push(this.sourceToken);
          return;
        }
        case "anchor":
        case "tag":
        case "space":
        case "comment":
        case "newline":
          t.start.push(this.sourceToken);
          return;
      }
      let n = this.startBlockValue(t);
      n ? this.stack.push(n) : yield { type: "error", offset: this.offset, message: `Unexpected ${this.type} token in YAML document`, source: this.source };
    }
    *scalar(t) {
      if (this.type === "map-value-ind") {
        let n = hr(this.peek(2)), r = ht(n), i;
        t.end ? (i = t.end, i.push(this.sourceToken), delete t.end) : i = [this.sourceToken];
        let s = { type: "block-map", offset: t.offset, indent: t.indent, items: [{ start: r, key: t, sep: i }] };
        this.onKeyLine = true, this.stack[this.stack.length - 1] = s;
      } else yield* this.lineEnd(t);
    }
    *blockScalar(t) {
      switch (this.type) {
        case "space":
        case "comment":
        case "newline":
          t.props.push(this.sourceToken);
          return;
        case "scalar":
          if (t.source = this.source, this.atNewLine = true, this.indent = 0, this.onNewLine) {
            let n = this.source.indexOf(`
`) + 1;
            for (; n !== 0; ) this.onNewLine(this.offset + n), n = this.source.indexOf(`
`, n) + 1;
          }
          yield* this.pop();
          break;
        default:
          yield* this.pop(), yield* this.step();
      }
    }
    *blockMap(t) {
      let n = t.items[t.items.length - 1];
      switch (this.type) {
        case "newline":
          if (this.onKeyLine = false, n.value) {
            let r = "end" in n.value ? n.value.end : void 0;
            (Array.isArray(r) ? r[r.length - 1] : void 0)?.type === "comment" ? r?.push(this.sourceToken) : t.items.push({ start: [this.sourceToken] });
          } else n.sep ? n.sep.push(this.sourceToken) : n.start.push(this.sourceToken);
          return;
        case "space":
        case "comment":
          if (n.value) t.items.push({ start: [this.sourceToken] });
          else if (n.sep) n.sep.push(this.sourceToken);
          else {
            if (this.atIndentedComment(n.start, t.indent)) {
              let i = t.items[t.items.length - 2]?.value?.end;
              if (Array.isArray(i)) {
                mr(i, n.start), i.push(this.sourceToken), t.items.pop();
                return;
              }
            }
            n.start.push(this.sourceToken);
          }
          return;
      }
      if (this.indent >= t.indent) {
        let r = !this.onKeyLine && this.indent === t.indent, i = r && (n.sep || n.explicitKey) && this.type !== "seq-item-ind", s = [];
        if (i && n.sep && !n.value) {
          let o = [];
          for (let a = 0; a < n.sep.length; ++a) {
            let l = n.sep[a];
            switch (l.type) {
              case "newline":
                o.push(a);
                break;
              case "space":
                break;
              case "comment":
                l.indent > t.indent && (o.length = 0);
                break;
              default:
                o.length = 0;
            }
          }
          o.length >= 2 && (s = n.sep.splice(o[1]));
        }
        switch (this.type) {
          case "anchor":
          case "tag":
            i || n.value ? (s.push(this.sourceToken), t.items.push({ start: s }), this.onKeyLine = true) : n.sep ? n.sep.push(this.sourceToken) : n.start.push(this.sourceToken);
            return;
          case "explicit-key-ind":
            !n.sep && !n.explicitKey ? (n.start.push(this.sourceToken), n.explicitKey = true) : i || n.value ? (s.push(this.sourceToken), t.items.push({ start: s, explicitKey: true })) : this.stack.push({ type: "block-map", offset: this.offset, indent: this.indent, items: [{ start: [this.sourceToken], explicitKey: true }] }), this.onKeyLine = true;
            return;
          case "map-value-ind":
            if (n.explicitKey) if (n.sep) if (n.value) t.items.push({ start: [], key: null, sep: [this.sourceToken] });
            else if (Re(n.sep, "map-value-ind")) this.stack.push({ type: "block-map", offset: this.offset, indent: this.indent, items: [{ start: s, key: null, sep: [this.sourceToken] }] });
            else if (Zl(n.key) && !Re(n.sep, "newline")) {
              let o = ht(n.start), a = n.key, l = n.sep;
              l.push(this.sourceToken), delete n.key, delete n.sep, this.stack.push({ type: "block-map", offset: this.offset, indent: this.indent, items: [{ start: o, key: a, sep: l }] });
            } else s.length > 0 ? n.sep = n.sep.concat(s, this.sourceToken) : n.sep.push(this.sourceToken);
            else if (Re(n.start, "newline")) Object.assign(n, { key: null, sep: [this.sourceToken] });
            else {
              let o = ht(n.start);
              this.stack.push({ type: "block-map", offset: this.offset, indent: this.indent, items: [{ start: o, key: null, sep: [this.sourceToken] }] });
            }
            else n.sep ? n.value || i ? t.items.push({ start: s, key: null, sep: [this.sourceToken] }) : Re(n.sep, "map-value-ind") ? this.stack.push({ type: "block-map", offset: this.offset, indent: this.indent, items: [{ start: [], key: null, sep: [this.sourceToken] }] }) : n.sep.push(this.sourceToken) : Object.assign(n, { key: null, sep: [this.sourceToken] });
            this.onKeyLine = true;
            return;
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar": {
            let o = this.flowScalar(this.type);
            i || n.value ? (t.items.push({ start: s, key: o, sep: [] }), this.onKeyLine = true) : n.sep ? this.stack.push(o) : (Object.assign(n, { key: o, sep: [] }), this.onKeyLine = true);
            return;
          }
          default: {
            let o = this.startBlockValue(t);
            if (o) {
              if (o.type === "block-seq") {
                if (!n.explicitKey && n.sep && !Re(n.sep, "newline")) {
                  yield* this.pop({ type: "error", offset: this.offset, message: "Unexpected block-seq-ind on same line with key", source: this.source });
                  return;
                }
              } else r && t.items.push({ start: s });
              this.stack.push(o);
              return;
            }
          }
        }
      }
      yield* this.pop(), yield* this.step();
    }
    *blockSequence(t) {
      let n = t.items[t.items.length - 1];
      switch (this.type) {
        case "newline":
          if (n.value) {
            let r = "end" in n.value ? n.value.end : void 0;
            (Array.isArray(r) ? r[r.length - 1] : void 0)?.type === "comment" ? r?.push(this.sourceToken) : t.items.push({ start: [this.sourceToken] });
          } else n.start.push(this.sourceToken);
          return;
        case "space":
        case "comment":
          if (n.value) t.items.push({ start: [this.sourceToken] });
          else {
            if (this.atIndentedComment(n.start, t.indent)) {
              let i = t.items[t.items.length - 2]?.value?.end;
              if (Array.isArray(i)) {
                mr(i, n.start), i.push(this.sourceToken), t.items.pop();
                return;
              }
            }
            n.start.push(this.sourceToken);
          }
          return;
        case "anchor":
        case "tag":
          if (n.value || this.indent <= t.indent) break;
          n.start.push(this.sourceToken);
          return;
        case "seq-item-ind":
          if (this.indent !== t.indent) break;
          n.value || Re(n.start, "seq-item-ind") ? t.items.push({ start: [this.sourceToken] }) : n.start.push(this.sourceToken);
          return;
      }
      if (this.indent > t.indent) {
        let r = this.startBlockValue(t);
        if (r) {
          this.stack.push(r);
          return;
        }
      }
      yield* this.pop(), yield* this.step();
    }
    *flowCollection(t) {
      let n = t.items[t.items.length - 1];
      if (this.type === "flow-error-end") {
        let r;
        do
          yield* this.pop(), r = this.peek(1);
        while (r?.type === "flow-collection");
      } else if (t.end.length === 0) {
        switch (this.type) {
          case "comma":
          case "explicit-key-ind":
            !n || n.sep ? t.items.push({ start: [this.sourceToken] }) : n.start.push(this.sourceToken);
            return;
          case "map-value-ind":
            !n || n.value ? t.items.push({ start: [], key: null, sep: [this.sourceToken] }) : n.sep ? n.sep.push(this.sourceToken) : Object.assign(n, { key: null, sep: [this.sourceToken] });
            return;
          case "space":
          case "comment":
          case "newline":
          case "anchor":
          case "tag":
            !n || n.value ? t.items.push({ start: [this.sourceToken] }) : n.sep ? n.sep.push(this.sourceToken) : n.start.push(this.sourceToken);
            return;
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar": {
            let i = this.flowScalar(this.type);
            !n || n.value ? t.items.push({ start: [], key: i, sep: [] }) : n.sep ? this.stack.push(i) : Object.assign(n, { key: i, sep: [] });
            return;
          }
          case "flow-map-end":
          case "flow-seq-end":
            t.end.push(this.sourceToken);
            return;
        }
        let r = this.startBlockValue(t);
        r ? this.stack.push(r) : (yield* this.pop(), yield* this.step());
      } else {
        let r = this.peek(2);
        if (r.type === "block-map" && (this.type === "map-value-ind" && r.indent === t.indent || this.type === "newline" && !r.items[r.items.length - 1].sep)) yield* this.pop(), yield* this.step();
        else if (this.type === "map-value-ind" && r.type !== "flow-collection") {
          let i = hr(r), s = ht(i);
          Xl(t);
          let o = t.end.splice(1, t.end.length);
          o.push(this.sourceToken);
          let a = { type: "block-map", offset: t.offset, indent: t.indent, items: [{ start: s, key: t, sep: o }] };
          this.onKeyLine = true, this.stack[this.stack.length - 1] = a;
        } else yield* this.lineEnd(t);
      }
    }
    flowScalar(t) {
      if (this.onNewLine) {
        let n = this.source.indexOf(`
`) + 1;
        for (; n !== 0; ) this.onNewLine(this.offset + n), n = this.source.indexOf(`
`, n) + 1;
      }
      return { type: t, offset: this.offset, indent: this.indent, source: this.source };
    }
    startBlockValue(t) {
      switch (this.type) {
        case "alias":
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
          return this.flowScalar(this.type);
        case "block-scalar-header":
          return { type: "block-scalar", offset: this.offset, indent: this.indent, props: [this.sourceToken], source: "" };
        case "flow-map-start":
        case "flow-seq-start":
          return { type: "flow-collection", offset: this.offset, indent: this.indent, start: this.sourceToken, items: [], end: [] };
        case "seq-item-ind":
          return { type: "block-seq", offset: this.offset, indent: this.indent, items: [{ start: [this.sourceToken] }] };
        case "explicit-key-ind": {
          this.onKeyLine = true;
          let n = hr(t), r = ht(n);
          return r.push(this.sourceToken), { type: "block-map", offset: this.offset, indent: this.indent, items: [{ start: r, explicitKey: true }] };
        }
        case "map-value-ind": {
          this.onKeyLine = true;
          let n = hr(t), r = ht(n);
          return { type: "block-map", offset: this.offset, indent: this.indent, items: [{ start: r, key: null, sep: [this.sourceToken] }] };
        }
      }
      return null;
    }
    atIndentedComment(t, n) {
      return this.type !== "comment" || this.indent <= n ? false : t.every((r) => r.type === "newline" || r.type === "space");
    }
    *documentEnd(t) {
      this.type !== "doc-mode" && (t.end ? t.end.push(this.sourceToken) : t.end = [this.sourceToken], this.type === "newline" && (yield* this.pop()));
    }
    *lineEnd(t) {
      switch (this.type) {
        case "comma":
        case "doc-start":
        case "doc-end":
        case "flow-seq-end":
        case "flow-map-end":
        case "map-value-ind":
          yield* this.pop(), yield* this.step();
          break;
        case "newline":
          this.onKeyLine = false;
        default:
          t.end ? t.end.push(this.sourceToken) : t.end = [this.sourceToken], this.type === "newline" && (yield* this.pop());
      }
    }
  };
  eu.Parser = xs;
});
var su = L((en) => {
  "use strict";
  var tu = us(), Rd = Kt(), Zt = Jt(), $d = ai(), zd = z(), jd = Ss(), nu = vs();
  function ru(e) {
    let t = e.prettyErrors !== false;
    return { lineCounter: e.lineCounter || t && new jd.LineCounter() || null, prettyErrors: t };
  }
  function Vd(e, t = {}) {
    let { lineCounter: n, prettyErrors: r } = ru(t), i = new nu.Parser(n?.addNewLine), s = new tu.Composer(t), o = Array.from(s.compose(i.parse(e)));
    if (r && n) for (let a of o) a.errors.forEach(Zt.prettifyError(e, n)), a.warnings.forEach(Zt.prettifyError(e, n));
    return o.length > 0 ? o : Object.assign([], { empty: true }, s.streamInfo());
  }
  function iu(e, t = {}) {
    let { lineCounter: n, prettyErrors: r } = ru(t), i = new nu.Parser(n?.addNewLine), s = new tu.Composer(t), o = null;
    for (let a of s.compose(i.parse(e), true, e.length)) if (!o) o = a;
    else if (o.options.logLevel !== "silent") {
      o.errors.push(new Zt.YAMLParseError(a.range.slice(0, 2), "MULTIPLE_DOCS", "Source contains multiple documents; please use YAML.parseAllDocuments()"));
      break;
    }
    return r && n && (o.errors.forEach(Zt.prettifyError(e, n)), o.warnings.forEach(Zt.prettifyError(e, n))), o;
  }
  function Ud(e, t, n) {
    let r;
    typeof t == "function" ? r = t : n === void 0 && t && typeof t == "object" && (n = t);
    let i = iu(e, n);
    if (!i) return null;
    if (i.warnings.forEach((s) => $d.warn(i.options.logLevel, s)), i.errors.length > 0) {
      if (i.options.logLevel !== "silent") throw i.errors[0];
      i.errors = [];
    }
    return i.toJS(Object.assign({ reviver: r }, n));
  }
  function Kd(e, t, n) {
    let r = null;
    if (typeof t == "function" || Array.isArray(t) ? r = t : n === void 0 && t && (n = t), typeof n == "string" && (n = n.length), typeof n == "number") {
      let i = Math.round(n);
      n = i < 1 ? void 0 : i > 8 ? { indent: 8 } : { indent: i };
    }
    if (e === void 0) {
      let { keepUndefined: i } = n ?? t ?? {};
      if (!i) return;
    }
    return zd.isDocument(e) && !r ? e.toString(n) : new Rd.Document(e, r, n).toString(n);
  }
  en.parse = Ud;
  en.parseAllDocuments = Vd;
  en.parseDocument = iu;
  en.stringify = Kd;
});
var qs = L((V) => {
  "use strict";
  var Yd = us(), Hd = Kt(), Jd = Vi(), Es = Jt(), Gd = Nt(), $e = z(), Wd = Pe(), Qd = H(), Xd = _e(), Zd = Be(), eg = fr(), tg = ks(), ng = Ss(), rg = vs(), dr = su(), ou = qt();
  V.Composer = Yd.Composer;
  V.Document = Hd.Document;
  V.Schema = Jd.Schema;
  V.YAMLError = Es.YAMLError;
  V.YAMLParseError = Es.YAMLParseError;
  V.YAMLWarning = Es.YAMLWarning;
  V.Alias = Gd.Alias;
  V.isAlias = $e.isAlias;
  V.isCollection = $e.isCollection;
  V.isDocument = $e.isDocument;
  V.isMap = $e.isMap;
  V.isNode = $e.isNode;
  V.isPair = $e.isPair;
  V.isScalar = $e.isScalar;
  V.isSeq = $e.isSeq;
  V.Pair = Wd.Pair;
  V.Scalar = Qd.Scalar;
  V.YAMLMap = Xd.YAMLMap;
  V.YAMLSeq = Zd.YAMLSeq;
  V.CST = eg;
  V.Lexer = tg.Lexer;
  V.LineCounter = ng.LineCounter;
  V.Parser = rg.Parser;
  V.parse = dr.parse;
  V.parseAllDocuments = dr.parseAllDocuments;
  V.parseDocument = dr.parseDocument;
  V.stringify = dr.stringify;
  V.visit = ou.visit;
  V.visitAsync = ou.visitAsync;
});
var $u = {};
function xr(e, t) {
  let n = t || $u, r = typeof n.includeImageAlt == "boolean" ? n.includeImageAlt : true, i = typeof n.includeHtml == "boolean" ? n.includeHtml : true;
  return Us(e, r, i);
}
function Us(e, t, n) {
  if (zu(e)) {
    if ("value" in e) return e.type === "html" && !n ? "" : e.value;
    if (t && "alt" in e && e.alt) return e.alt;
    if ("children" in e) return Vs(e.children, t, n);
  }
  return Array.isArray(e) ? Vs(e, t, n) : "";
}
function Vs(e, t, n) {
  let r = [], i = -1;
  for (; ++i < e.length; ) r[i] = Us(e[i], t, n);
  return r.join("");
}
function zu(e) {
  return !!(e && typeof e == "object");
}
var vr = { AElig: "\xC6", AMP: "&", Aacute: "\xC1", Abreve: "\u0102", Acirc: "\xC2", Acy: "\u0410", Afr: "\u{1D504}", Agrave: "\xC0", Alpha: "\u0391", Amacr: "\u0100", And: "\u2A53", Aogon: "\u0104", Aopf: "\u{1D538}", ApplyFunction: "\u2061", Aring: "\xC5", Ascr: "\u{1D49C}", Assign: "\u2254", Atilde: "\xC3", Auml: "\xC4", Backslash: "\u2216", Barv: "\u2AE7", Barwed: "\u2306", Bcy: "\u0411", Because: "\u2235", Bernoullis: "\u212C", Beta: "\u0392", Bfr: "\u{1D505}", Bopf: "\u{1D539}", Breve: "\u02D8", Bscr: "\u212C", Bumpeq: "\u224E", CHcy: "\u0427", COPY: "\xA9", Cacute: "\u0106", Cap: "\u22D2", CapitalDifferentialD: "\u2145", Cayleys: "\u212D", Ccaron: "\u010C", Ccedil: "\xC7", Ccirc: "\u0108", Cconint: "\u2230", Cdot: "\u010A", Cedilla: "\xB8", CenterDot: "\xB7", Cfr: "\u212D", Chi: "\u03A7", CircleDot: "\u2299", CircleMinus: "\u2296", CirclePlus: "\u2295", CircleTimes: "\u2297", ClockwiseContourIntegral: "\u2232", CloseCurlyDoubleQuote: "\u201D", CloseCurlyQuote: "\u2019", Colon: "\u2237", Colone: "\u2A74", Congruent: "\u2261", Conint: "\u222F", ContourIntegral: "\u222E", Copf: "\u2102", Coproduct: "\u2210", CounterClockwiseContourIntegral: "\u2233", Cross: "\u2A2F", Cscr: "\u{1D49E}", Cup: "\u22D3", CupCap: "\u224D", DD: "\u2145", DDotrahd: "\u2911", DJcy: "\u0402", DScy: "\u0405", DZcy: "\u040F", Dagger: "\u2021", Darr: "\u21A1", Dashv: "\u2AE4", Dcaron: "\u010E", Dcy: "\u0414", Del: "\u2207", Delta: "\u0394", Dfr: "\u{1D507}", DiacriticalAcute: "\xB4", DiacriticalDot: "\u02D9", DiacriticalDoubleAcute: "\u02DD", DiacriticalGrave: "`", DiacriticalTilde: "\u02DC", Diamond: "\u22C4", DifferentialD: "\u2146", Dopf: "\u{1D53B}", Dot: "\xA8", DotDot: "\u20DC", DotEqual: "\u2250", DoubleContourIntegral: "\u222F", DoubleDot: "\xA8", DoubleDownArrow: "\u21D3", DoubleLeftArrow: "\u21D0", DoubleLeftRightArrow: "\u21D4", DoubleLeftTee: "\u2AE4", DoubleLongLeftArrow: "\u27F8", DoubleLongLeftRightArrow: "\u27FA", DoubleLongRightArrow: "\u27F9", DoubleRightArrow: "\u21D2", DoubleRightTee: "\u22A8", DoubleUpArrow: "\u21D1", DoubleUpDownArrow: "\u21D5", DoubleVerticalBar: "\u2225", DownArrow: "\u2193", DownArrowBar: "\u2913", DownArrowUpArrow: "\u21F5", DownBreve: "\u0311", DownLeftRightVector: "\u2950", DownLeftTeeVector: "\u295E", DownLeftVector: "\u21BD", DownLeftVectorBar: "\u2956", DownRightTeeVector: "\u295F", DownRightVector: "\u21C1", DownRightVectorBar: "\u2957", DownTee: "\u22A4", DownTeeArrow: "\u21A7", Downarrow: "\u21D3", Dscr: "\u{1D49F}", Dstrok: "\u0110", ENG: "\u014A", ETH: "\xD0", Eacute: "\xC9", Ecaron: "\u011A", Ecirc: "\xCA", Ecy: "\u042D", Edot: "\u0116", Efr: "\u{1D508}", Egrave: "\xC8", Element: "\u2208", Emacr: "\u0112", EmptySmallSquare: "\u25FB", EmptyVerySmallSquare: "\u25AB", Eogon: "\u0118", Eopf: "\u{1D53C}", Epsilon: "\u0395", Equal: "\u2A75", EqualTilde: "\u2242", Equilibrium: "\u21CC", Escr: "\u2130", Esim: "\u2A73", Eta: "\u0397", Euml: "\xCB", Exists: "\u2203", ExponentialE: "\u2147", Fcy: "\u0424", Ffr: "\u{1D509}", FilledSmallSquare: "\u25FC", FilledVerySmallSquare: "\u25AA", Fopf: "\u{1D53D}", ForAll: "\u2200", Fouriertrf: "\u2131", Fscr: "\u2131", GJcy: "\u0403", GT: ">", Gamma: "\u0393", Gammad: "\u03DC", Gbreve: "\u011E", Gcedil: "\u0122", Gcirc: "\u011C", Gcy: "\u0413", Gdot: "\u0120", Gfr: "\u{1D50A}", Gg: "\u22D9", Gopf: "\u{1D53E}", GreaterEqual: "\u2265", GreaterEqualLess: "\u22DB", GreaterFullEqual: "\u2267", GreaterGreater: "\u2AA2", GreaterLess: "\u2277", GreaterSlantEqual: "\u2A7E", GreaterTilde: "\u2273", Gscr: "\u{1D4A2}", Gt: "\u226B", HARDcy: "\u042A", Hacek: "\u02C7", Hat: "^", Hcirc: "\u0124", Hfr: "\u210C", HilbertSpace: "\u210B", Hopf: "\u210D", HorizontalLine: "\u2500", Hscr: "\u210B", Hstrok: "\u0126", HumpDownHump: "\u224E", HumpEqual: "\u224F", IEcy: "\u0415", IJlig: "\u0132", IOcy: "\u0401", Iacute: "\xCD", Icirc: "\xCE", Icy: "\u0418", Idot: "\u0130", Ifr: "\u2111", Igrave: "\xCC", Im: "\u2111", Imacr: "\u012A", ImaginaryI: "\u2148", Implies: "\u21D2", Int: "\u222C", Integral: "\u222B", Intersection: "\u22C2", InvisibleComma: "\u2063", InvisibleTimes: "\u2062", Iogon: "\u012E", Iopf: "\u{1D540}", Iota: "\u0399", Iscr: "\u2110", Itilde: "\u0128", Iukcy: "\u0406", Iuml: "\xCF", Jcirc: "\u0134", Jcy: "\u0419", Jfr: "\u{1D50D}", Jopf: "\u{1D541}", Jscr: "\u{1D4A5}", Jsercy: "\u0408", Jukcy: "\u0404", KHcy: "\u0425", KJcy: "\u040C", Kappa: "\u039A", Kcedil: "\u0136", Kcy: "\u041A", Kfr: "\u{1D50E}", Kopf: "\u{1D542}", Kscr: "\u{1D4A6}", LJcy: "\u0409", LT: "<", Lacute: "\u0139", Lambda: "\u039B", Lang: "\u27EA", Laplacetrf: "\u2112", Larr: "\u219E", Lcaron: "\u013D", Lcedil: "\u013B", Lcy: "\u041B", LeftAngleBracket: "\u27E8", LeftArrow: "\u2190", LeftArrowBar: "\u21E4", LeftArrowRightArrow: "\u21C6", LeftCeiling: "\u2308", LeftDoubleBracket: "\u27E6", LeftDownTeeVector: "\u2961", LeftDownVector: "\u21C3", LeftDownVectorBar: "\u2959", LeftFloor: "\u230A", LeftRightArrow: "\u2194", LeftRightVector: "\u294E", LeftTee: "\u22A3", LeftTeeArrow: "\u21A4", LeftTeeVector: "\u295A", LeftTriangle: "\u22B2", LeftTriangleBar: "\u29CF", LeftTriangleEqual: "\u22B4", LeftUpDownVector: "\u2951", LeftUpTeeVector: "\u2960", LeftUpVector: "\u21BF", LeftUpVectorBar: "\u2958", LeftVector: "\u21BC", LeftVectorBar: "\u2952", Leftarrow: "\u21D0", Leftrightarrow: "\u21D4", LessEqualGreater: "\u22DA", LessFullEqual: "\u2266", LessGreater: "\u2276", LessLess: "\u2AA1", LessSlantEqual: "\u2A7D", LessTilde: "\u2272", Lfr: "\u{1D50F}", Ll: "\u22D8", Lleftarrow: "\u21DA", Lmidot: "\u013F", LongLeftArrow: "\u27F5", LongLeftRightArrow: "\u27F7", LongRightArrow: "\u27F6", Longleftarrow: "\u27F8", Longleftrightarrow: "\u27FA", Longrightarrow: "\u27F9", Lopf: "\u{1D543}", LowerLeftArrow: "\u2199", LowerRightArrow: "\u2198", Lscr: "\u2112", Lsh: "\u21B0", Lstrok: "\u0141", Lt: "\u226A", Map: "\u2905", Mcy: "\u041C", MediumSpace: "\u205F", Mellintrf: "\u2133", Mfr: "\u{1D510}", MinusPlus: "\u2213", Mopf: "\u{1D544}", Mscr: "\u2133", Mu: "\u039C", NJcy: "\u040A", Nacute: "\u0143", Ncaron: "\u0147", Ncedil: "\u0145", Ncy: "\u041D", NegativeMediumSpace: "\u200B", NegativeThickSpace: "\u200B", NegativeThinSpace: "\u200B", NegativeVeryThinSpace: "\u200B", NestedGreaterGreater: "\u226B", NestedLessLess: "\u226A", NewLine: `
`, Nfr: "\u{1D511}", NoBreak: "\u2060", NonBreakingSpace: "\xA0", Nopf: "\u2115", Not: "\u2AEC", NotCongruent: "\u2262", NotCupCap: "\u226D", NotDoubleVerticalBar: "\u2226", NotElement: "\u2209", NotEqual: "\u2260", NotEqualTilde: "\u2242\u0338", NotExists: "\u2204", NotGreater: "\u226F", NotGreaterEqual: "\u2271", NotGreaterFullEqual: "\u2267\u0338", NotGreaterGreater: "\u226B\u0338", NotGreaterLess: "\u2279", NotGreaterSlantEqual: "\u2A7E\u0338", NotGreaterTilde: "\u2275", NotHumpDownHump: "\u224E\u0338", NotHumpEqual: "\u224F\u0338", NotLeftTriangle: "\u22EA", NotLeftTriangleBar: "\u29CF\u0338", NotLeftTriangleEqual: "\u22EC", NotLess: "\u226E", NotLessEqual: "\u2270", NotLessGreater: "\u2278", NotLessLess: "\u226A\u0338", NotLessSlantEqual: "\u2A7D\u0338", NotLessTilde: "\u2274", NotNestedGreaterGreater: "\u2AA2\u0338", NotNestedLessLess: "\u2AA1\u0338", NotPrecedes: "\u2280", NotPrecedesEqual: "\u2AAF\u0338", NotPrecedesSlantEqual: "\u22E0", NotReverseElement: "\u220C", NotRightTriangle: "\u22EB", NotRightTriangleBar: "\u29D0\u0338", NotRightTriangleEqual: "\u22ED", NotSquareSubset: "\u228F\u0338", NotSquareSubsetEqual: "\u22E2", NotSquareSuperset: "\u2290\u0338", NotSquareSupersetEqual: "\u22E3", NotSubset: "\u2282\u20D2", NotSubsetEqual: "\u2288", NotSucceeds: "\u2281", NotSucceedsEqual: "\u2AB0\u0338", NotSucceedsSlantEqual: "\u22E1", NotSucceedsTilde: "\u227F\u0338", NotSuperset: "\u2283\u20D2", NotSupersetEqual: "\u2289", NotTilde: "\u2241", NotTildeEqual: "\u2244", NotTildeFullEqual: "\u2247", NotTildeTilde: "\u2249", NotVerticalBar: "\u2224", Nscr: "\u{1D4A9}", Ntilde: "\xD1", Nu: "\u039D", OElig: "\u0152", Oacute: "\xD3", Ocirc: "\xD4", Ocy: "\u041E", Odblac: "\u0150", Ofr: "\u{1D512}", Ograve: "\xD2", Omacr: "\u014C", Omega: "\u03A9", Omicron: "\u039F", Oopf: "\u{1D546}", OpenCurlyDoubleQuote: "\u201C", OpenCurlyQuote: "\u2018", Or: "\u2A54", Oscr: "\u{1D4AA}", Oslash: "\xD8", Otilde: "\xD5", Otimes: "\u2A37", Ouml: "\xD6", OverBar: "\u203E", OverBrace: "\u23DE", OverBracket: "\u23B4", OverParenthesis: "\u23DC", PartialD: "\u2202", Pcy: "\u041F", Pfr: "\u{1D513}", Phi: "\u03A6", Pi: "\u03A0", PlusMinus: "\xB1", Poincareplane: "\u210C", Popf: "\u2119", Pr: "\u2ABB", Precedes: "\u227A", PrecedesEqual: "\u2AAF", PrecedesSlantEqual: "\u227C", PrecedesTilde: "\u227E", Prime: "\u2033", Product: "\u220F", Proportion: "\u2237", Proportional: "\u221D", Pscr: "\u{1D4AB}", Psi: "\u03A8", QUOT: '"', Qfr: "\u{1D514}", Qopf: "\u211A", Qscr: "\u{1D4AC}", RBarr: "\u2910", REG: "\xAE", Racute: "\u0154", Rang: "\u27EB", Rarr: "\u21A0", Rarrtl: "\u2916", Rcaron: "\u0158", Rcedil: "\u0156", Rcy: "\u0420", Re: "\u211C", ReverseElement: "\u220B", ReverseEquilibrium: "\u21CB", ReverseUpEquilibrium: "\u296F", Rfr: "\u211C", Rho: "\u03A1", RightAngleBracket: "\u27E9", RightArrow: "\u2192", RightArrowBar: "\u21E5", RightArrowLeftArrow: "\u21C4", RightCeiling: "\u2309", RightDoubleBracket: "\u27E7", RightDownTeeVector: "\u295D", RightDownVector: "\u21C2", RightDownVectorBar: "\u2955", RightFloor: "\u230B", RightTee: "\u22A2", RightTeeArrow: "\u21A6", RightTeeVector: "\u295B", RightTriangle: "\u22B3", RightTriangleBar: "\u29D0", RightTriangleEqual: "\u22B5", RightUpDownVector: "\u294F", RightUpTeeVector: "\u295C", RightUpVector: "\u21BE", RightUpVectorBar: "\u2954", RightVector: "\u21C0", RightVectorBar: "\u2953", Rightarrow: "\u21D2", Ropf: "\u211D", RoundImplies: "\u2970", Rrightarrow: "\u21DB", Rscr: "\u211B", Rsh: "\u21B1", RuleDelayed: "\u29F4", SHCHcy: "\u0429", SHcy: "\u0428", SOFTcy: "\u042C", Sacute: "\u015A", Sc: "\u2ABC", Scaron: "\u0160", Scedil: "\u015E", Scirc: "\u015C", Scy: "\u0421", Sfr: "\u{1D516}", ShortDownArrow: "\u2193", ShortLeftArrow: "\u2190", ShortRightArrow: "\u2192", ShortUpArrow: "\u2191", Sigma: "\u03A3", SmallCircle: "\u2218", Sopf: "\u{1D54A}", Sqrt: "\u221A", Square: "\u25A1", SquareIntersection: "\u2293", SquareSubset: "\u228F", SquareSubsetEqual: "\u2291", SquareSuperset: "\u2290", SquareSupersetEqual: "\u2292", SquareUnion: "\u2294", Sscr: "\u{1D4AE}", Star: "\u22C6", Sub: "\u22D0", Subset: "\u22D0", SubsetEqual: "\u2286", Succeeds: "\u227B", SucceedsEqual: "\u2AB0", SucceedsSlantEqual: "\u227D", SucceedsTilde: "\u227F", SuchThat: "\u220B", Sum: "\u2211", Sup: "\u22D1", Superset: "\u2283", SupersetEqual: "\u2287", Supset: "\u22D1", THORN: "\xDE", TRADE: "\u2122", TSHcy: "\u040B", TScy: "\u0426", Tab: "	", Tau: "\u03A4", Tcaron: "\u0164", Tcedil: "\u0162", Tcy: "\u0422", Tfr: "\u{1D517}", Therefore: "\u2234", Theta: "\u0398", ThickSpace: "\u205F\u200A", ThinSpace: "\u2009", Tilde: "\u223C", TildeEqual: "\u2243", TildeFullEqual: "\u2245", TildeTilde: "\u2248", Topf: "\u{1D54B}", TripleDot: "\u20DB", Tscr: "\u{1D4AF}", Tstrok: "\u0166", Uacute: "\xDA", Uarr: "\u219F", Uarrocir: "\u2949", Ubrcy: "\u040E", Ubreve: "\u016C", Ucirc: "\xDB", Ucy: "\u0423", Udblac: "\u0170", Ufr: "\u{1D518}", Ugrave: "\xD9", Umacr: "\u016A", UnderBar: "_", UnderBrace: "\u23DF", UnderBracket: "\u23B5", UnderParenthesis: "\u23DD", Union: "\u22C3", UnionPlus: "\u228E", Uogon: "\u0172", Uopf: "\u{1D54C}", UpArrow: "\u2191", UpArrowBar: "\u2912", UpArrowDownArrow: "\u21C5", UpDownArrow: "\u2195", UpEquilibrium: "\u296E", UpTee: "\u22A5", UpTeeArrow: "\u21A5", Uparrow: "\u21D1", Updownarrow: "\u21D5", UpperLeftArrow: "\u2196", UpperRightArrow: "\u2197", Upsi: "\u03D2", Upsilon: "\u03A5", Uring: "\u016E", Uscr: "\u{1D4B0}", Utilde: "\u0168", Uuml: "\xDC", VDash: "\u22AB", Vbar: "\u2AEB", Vcy: "\u0412", Vdash: "\u22A9", Vdashl: "\u2AE6", Vee: "\u22C1", Verbar: "\u2016", Vert: "\u2016", VerticalBar: "\u2223", VerticalLine: "|", VerticalSeparator: "\u2758", VerticalTilde: "\u2240", VeryThinSpace: "\u200A", Vfr: "\u{1D519}", Vopf: "\u{1D54D}", Vscr: "\u{1D4B1}", Vvdash: "\u22AA", Wcirc: "\u0174", Wedge: "\u22C0", Wfr: "\u{1D51A}", Wopf: "\u{1D54E}", Wscr: "\u{1D4B2}", Xfr: "\u{1D51B}", Xi: "\u039E", Xopf: "\u{1D54F}", Xscr: "\u{1D4B3}", YAcy: "\u042F", YIcy: "\u0407", YUcy: "\u042E", Yacute: "\xDD", Ycirc: "\u0176", Ycy: "\u042B", Yfr: "\u{1D51C}", Yopf: "\u{1D550}", Yscr: "\u{1D4B4}", Yuml: "\u0178", ZHcy: "\u0416", Zacute: "\u0179", Zcaron: "\u017D", Zcy: "\u0417", Zdot: "\u017B", ZeroWidthSpace: "\u200B", Zeta: "\u0396", Zfr: "\u2128", Zopf: "\u2124", Zscr: "\u{1D4B5}", aacute: "\xE1", abreve: "\u0103", ac: "\u223E", acE: "\u223E\u0333", acd: "\u223F", acirc: "\xE2", acute: "\xB4", acy: "\u0430", aelig: "\xE6", af: "\u2061", afr: "\u{1D51E}", agrave: "\xE0", alefsym: "\u2135", aleph: "\u2135", alpha: "\u03B1", amacr: "\u0101", amalg: "\u2A3F", amp: "&", and: "\u2227", andand: "\u2A55", andd: "\u2A5C", andslope: "\u2A58", andv: "\u2A5A", ang: "\u2220", ange: "\u29A4", angle: "\u2220", angmsd: "\u2221", angmsdaa: "\u29A8", angmsdab: "\u29A9", angmsdac: "\u29AA", angmsdad: "\u29AB", angmsdae: "\u29AC", angmsdaf: "\u29AD", angmsdag: "\u29AE", angmsdah: "\u29AF", angrt: "\u221F", angrtvb: "\u22BE", angrtvbd: "\u299D", angsph: "\u2222", angst: "\xC5", angzarr: "\u237C", aogon: "\u0105", aopf: "\u{1D552}", ap: "\u2248", apE: "\u2A70", apacir: "\u2A6F", ape: "\u224A", apid: "\u224B", apos: "'", approx: "\u2248", approxeq: "\u224A", aring: "\xE5", ascr: "\u{1D4B6}", ast: "*", asymp: "\u2248", asympeq: "\u224D", atilde: "\xE3", auml: "\xE4", awconint: "\u2233", awint: "\u2A11", bNot: "\u2AED", backcong: "\u224C", backepsilon: "\u03F6", backprime: "\u2035", backsim: "\u223D", backsimeq: "\u22CD", barvee: "\u22BD", barwed: "\u2305", barwedge: "\u2305", bbrk: "\u23B5", bbrktbrk: "\u23B6", bcong: "\u224C", bcy: "\u0431", bdquo: "\u201E", becaus: "\u2235", because: "\u2235", bemptyv: "\u29B0", bepsi: "\u03F6", bernou: "\u212C", beta: "\u03B2", beth: "\u2136", between: "\u226C", bfr: "\u{1D51F}", bigcap: "\u22C2", bigcirc: "\u25EF", bigcup: "\u22C3", bigodot: "\u2A00", bigoplus: "\u2A01", bigotimes: "\u2A02", bigsqcup: "\u2A06", bigstar: "\u2605", bigtriangledown: "\u25BD", bigtriangleup: "\u25B3", biguplus: "\u2A04", bigvee: "\u22C1", bigwedge: "\u22C0", bkarow: "\u290D", blacklozenge: "\u29EB", blacksquare: "\u25AA", blacktriangle: "\u25B4", blacktriangledown: "\u25BE", blacktriangleleft: "\u25C2", blacktriangleright: "\u25B8", blank: "\u2423", blk12: "\u2592", blk14: "\u2591", blk34: "\u2593", block: "\u2588", bne: "=\u20E5", bnequiv: "\u2261\u20E5", bnot: "\u2310", bopf: "\u{1D553}", bot: "\u22A5", bottom: "\u22A5", bowtie: "\u22C8", boxDL: "\u2557", boxDR: "\u2554", boxDl: "\u2556", boxDr: "\u2553", boxH: "\u2550", boxHD: "\u2566", boxHU: "\u2569", boxHd: "\u2564", boxHu: "\u2567", boxUL: "\u255D", boxUR: "\u255A", boxUl: "\u255C", boxUr: "\u2559", boxV: "\u2551", boxVH: "\u256C", boxVL: "\u2563", boxVR: "\u2560", boxVh: "\u256B", boxVl: "\u2562", boxVr: "\u255F", boxbox: "\u29C9", boxdL: "\u2555", boxdR: "\u2552", boxdl: "\u2510", boxdr: "\u250C", boxh: "\u2500", boxhD: "\u2565", boxhU: "\u2568", boxhd: "\u252C", boxhu: "\u2534", boxminus: "\u229F", boxplus: "\u229E", boxtimes: "\u22A0", boxuL: "\u255B", boxuR: "\u2558", boxul: "\u2518", boxur: "\u2514", boxv: "\u2502", boxvH: "\u256A", boxvL: "\u2561", boxvR: "\u255E", boxvh: "\u253C", boxvl: "\u2524", boxvr: "\u251C", bprime: "\u2035", breve: "\u02D8", brvbar: "\xA6", bscr: "\u{1D4B7}", bsemi: "\u204F", bsim: "\u223D", bsime: "\u22CD", bsol: "\\", bsolb: "\u29C5", bsolhsub: "\u27C8", bull: "\u2022", bullet: "\u2022", bump: "\u224E", bumpE: "\u2AAE", bumpe: "\u224F", bumpeq: "\u224F", cacute: "\u0107", cap: "\u2229", capand: "\u2A44", capbrcup: "\u2A49", capcap: "\u2A4B", capcup: "\u2A47", capdot: "\u2A40", caps: "\u2229\uFE00", caret: "\u2041", caron: "\u02C7", ccaps: "\u2A4D", ccaron: "\u010D", ccedil: "\xE7", ccirc: "\u0109", ccups: "\u2A4C", ccupssm: "\u2A50", cdot: "\u010B", cedil: "\xB8", cemptyv: "\u29B2", cent: "\xA2", centerdot: "\xB7", cfr: "\u{1D520}", chcy: "\u0447", check: "\u2713", checkmark: "\u2713", chi: "\u03C7", cir: "\u25CB", cirE: "\u29C3", circ: "\u02C6", circeq: "\u2257", circlearrowleft: "\u21BA", circlearrowright: "\u21BB", circledR: "\xAE", circledS: "\u24C8", circledast: "\u229B", circledcirc: "\u229A", circleddash: "\u229D", cire: "\u2257", cirfnint: "\u2A10", cirmid: "\u2AEF", cirscir: "\u29C2", clubs: "\u2663", clubsuit: "\u2663", colon: ":", colone: "\u2254", coloneq: "\u2254", comma: ",", commat: "@", comp: "\u2201", compfn: "\u2218", complement: "\u2201", complexes: "\u2102", cong: "\u2245", congdot: "\u2A6D", conint: "\u222E", copf: "\u{1D554}", coprod: "\u2210", copy: "\xA9", copysr: "\u2117", crarr: "\u21B5", cross: "\u2717", cscr: "\u{1D4B8}", csub: "\u2ACF", csube: "\u2AD1", csup: "\u2AD0", csupe: "\u2AD2", ctdot: "\u22EF", cudarrl: "\u2938", cudarrr: "\u2935", cuepr: "\u22DE", cuesc: "\u22DF", cularr: "\u21B6", cularrp: "\u293D", cup: "\u222A", cupbrcap: "\u2A48", cupcap: "\u2A46", cupcup: "\u2A4A", cupdot: "\u228D", cupor: "\u2A45", cups: "\u222A\uFE00", curarr: "\u21B7", curarrm: "\u293C", curlyeqprec: "\u22DE", curlyeqsucc: "\u22DF", curlyvee: "\u22CE", curlywedge: "\u22CF", curren: "\xA4", curvearrowleft: "\u21B6", curvearrowright: "\u21B7", cuvee: "\u22CE", cuwed: "\u22CF", cwconint: "\u2232", cwint: "\u2231", cylcty: "\u232D", dArr: "\u21D3", dHar: "\u2965", dagger: "\u2020", daleth: "\u2138", darr: "\u2193", dash: "\u2010", dashv: "\u22A3", dbkarow: "\u290F", dblac: "\u02DD", dcaron: "\u010F", dcy: "\u0434", dd: "\u2146", ddagger: "\u2021", ddarr: "\u21CA", ddotseq: "\u2A77", deg: "\xB0", delta: "\u03B4", demptyv: "\u29B1", dfisht: "\u297F", dfr: "\u{1D521}", dharl: "\u21C3", dharr: "\u21C2", diam: "\u22C4", diamond: "\u22C4", diamondsuit: "\u2666", diams: "\u2666", die: "\xA8", digamma: "\u03DD", disin: "\u22F2", div: "\xF7", divide: "\xF7", divideontimes: "\u22C7", divonx: "\u22C7", djcy: "\u0452", dlcorn: "\u231E", dlcrop: "\u230D", dollar: "$", dopf: "\u{1D555}", dot: "\u02D9", doteq: "\u2250", doteqdot: "\u2251", dotminus: "\u2238", dotplus: "\u2214", dotsquare: "\u22A1", doublebarwedge: "\u2306", downarrow: "\u2193", downdownarrows: "\u21CA", downharpoonleft: "\u21C3", downharpoonright: "\u21C2", drbkarow: "\u2910", drcorn: "\u231F", drcrop: "\u230C", dscr: "\u{1D4B9}", dscy: "\u0455", dsol: "\u29F6", dstrok: "\u0111", dtdot: "\u22F1", dtri: "\u25BF", dtrif: "\u25BE", duarr: "\u21F5", duhar: "\u296F", dwangle: "\u29A6", dzcy: "\u045F", dzigrarr: "\u27FF", eDDot: "\u2A77", eDot: "\u2251", eacute: "\xE9", easter: "\u2A6E", ecaron: "\u011B", ecir: "\u2256", ecirc: "\xEA", ecolon: "\u2255", ecy: "\u044D", edot: "\u0117", ee: "\u2147", efDot: "\u2252", efr: "\u{1D522}", eg: "\u2A9A", egrave: "\xE8", egs: "\u2A96", egsdot: "\u2A98", el: "\u2A99", elinters: "\u23E7", ell: "\u2113", els: "\u2A95", elsdot: "\u2A97", emacr: "\u0113", empty: "\u2205", emptyset: "\u2205", emptyv: "\u2205", emsp13: "\u2004", emsp14: "\u2005", emsp: "\u2003", eng: "\u014B", ensp: "\u2002", eogon: "\u0119", eopf: "\u{1D556}", epar: "\u22D5", eparsl: "\u29E3", eplus: "\u2A71", epsi: "\u03B5", epsilon: "\u03B5", epsiv: "\u03F5", eqcirc: "\u2256", eqcolon: "\u2255", eqsim: "\u2242", eqslantgtr: "\u2A96", eqslantless: "\u2A95", equals: "=", equest: "\u225F", equiv: "\u2261", equivDD: "\u2A78", eqvparsl: "\u29E5", erDot: "\u2253", erarr: "\u2971", escr: "\u212F", esdot: "\u2250", esim: "\u2242", eta: "\u03B7", eth: "\xF0", euml: "\xEB", euro: "\u20AC", excl: "!", exist: "\u2203", expectation: "\u2130", exponentiale: "\u2147", fallingdotseq: "\u2252", fcy: "\u0444", female: "\u2640", ffilig: "\uFB03", fflig: "\uFB00", ffllig: "\uFB04", ffr: "\u{1D523}", filig: "\uFB01", fjlig: "fj", flat: "\u266D", fllig: "\uFB02", fltns: "\u25B1", fnof: "\u0192", fopf: "\u{1D557}", forall: "\u2200", fork: "\u22D4", forkv: "\u2AD9", fpartint: "\u2A0D", frac12: "\xBD", frac13: "\u2153", frac14: "\xBC", frac15: "\u2155", frac16: "\u2159", frac18: "\u215B", frac23: "\u2154", frac25: "\u2156", frac34: "\xBE", frac35: "\u2157", frac38: "\u215C", frac45: "\u2158", frac56: "\u215A", frac58: "\u215D", frac78: "\u215E", frasl: "\u2044", frown: "\u2322", fscr: "\u{1D4BB}", gE: "\u2267", gEl: "\u2A8C", gacute: "\u01F5", gamma: "\u03B3", gammad: "\u03DD", gap: "\u2A86", gbreve: "\u011F", gcirc: "\u011D", gcy: "\u0433", gdot: "\u0121", ge: "\u2265", gel: "\u22DB", geq: "\u2265", geqq: "\u2267", geqslant: "\u2A7E", ges: "\u2A7E", gescc: "\u2AA9", gesdot: "\u2A80", gesdoto: "\u2A82", gesdotol: "\u2A84", gesl: "\u22DB\uFE00", gesles: "\u2A94", gfr: "\u{1D524}", gg: "\u226B", ggg: "\u22D9", gimel: "\u2137", gjcy: "\u0453", gl: "\u2277", glE: "\u2A92", gla: "\u2AA5", glj: "\u2AA4", gnE: "\u2269", gnap: "\u2A8A", gnapprox: "\u2A8A", gne: "\u2A88", gneq: "\u2A88", gneqq: "\u2269", gnsim: "\u22E7", gopf: "\u{1D558}", grave: "`", gscr: "\u210A", gsim: "\u2273", gsime: "\u2A8E", gsiml: "\u2A90", gt: ">", gtcc: "\u2AA7", gtcir: "\u2A7A", gtdot: "\u22D7", gtlPar: "\u2995", gtquest: "\u2A7C", gtrapprox: "\u2A86", gtrarr: "\u2978", gtrdot: "\u22D7", gtreqless: "\u22DB", gtreqqless: "\u2A8C", gtrless: "\u2277", gtrsim: "\u2273", gvertneqq: "\u2269\uFE00", gvnE: "\u2269\uFE00", hArr: "\u21D4", hairsp: "\u200A", half: "\xBD", hamilt: "\u210B", hardcy: "\u044A", harr: "\u2194", harrcir: "\u2948", harrw: "\u21AD", hbar: "\u210F", hcirc: "\u0125", hearts: "\u2665", heartsuit: "\u2665", hellip: "\u2026", hercon: "\u22B9", hfr: "\u{1D525}", hksearow: "\u2925", hkswarow: "\u2926", hoarr: "\u21FF", homtht: "\u223B", hookleftarrow: "\u21A9", hookrightarrow: "\u21AA", hopf: "\u{1D559}", horbar: "\u2015", hscr: "\u{1D4BD}", hslash: "\u210F", hstrok: "\u0127", hybull: "\u2043", hyphen: "\u2010", iacute: "\xED", ic: "\u2063", icirc: "\xEE", icy: "\u0438", iecy: "\u0435", iexcl: "\xA1", iff: "\u21D4", ifr: "\u{1D526}", igrave: "\xEC", ii: "\u2148", iiiint: "\u2A0C", iiint: "\u222D", iinfin: "\u29DC", iiota: "\u2129", ijlig: "\u0133", imacr: "\u012B", image: "\u2111", imagline: "\u2110", imagpart: "\u2111", imath: "\u0131", imof: "\u22B7", imped: "\u01B5", in: "\u2208", incare: "\u2105", infin: "\u221E", infintie: "\u29DD", inodot: "\u0131", int: "\u222B", intcal: "\u22BA", integers: "\u2124", intercal: "\u22BA", intlarhk: "\u2A17", intprod: "\u2A3C", iocy: "\u0451", iogon: "\u012F", iopf: "\u{1D55A}", iota: "\u03B9", iprod: "\u2A3C", iquest: "\xBF", iscr: "\u{1D4BE}", isin: "\u2208", isinE: "\u22F9", isindot: "\u22F5", isins: "\u22F4", isinsv: "\u22F3", isinv: "\u2208", it: "\u2062", itilde: "\u0129", iukcy: "\u0456", iuml: "\xEF", jcirc: "\u0135", jcy: "\u0439", jfr: "\u{1D527}", jmath: "\u0237", jopf: "\u{1D55B}", jscr: "\u{1D4BF}", jsercy: "\u0458", jukcy: "\u0454", kappa: "\u03BA", kappav: "\u03F0", kcedil: "\u0137", kcy: "\u043A", kfr: "\u{1D528}", kgreen: "\u0138", khcy: "\u0445", kjcy: "\u045C", kopf: "\u{1D55C}", kscr: "\u{1D4C0}", lAarr: "\u21DA", lArr: "\u21D0", lAtail: "\u291B", lBarr: "\u290E", lE: "\u2266", lEg: "\u2A8B", lHar: "\u2962", lacute: "\u013A", laemptyv: "\u29B4", lagran: "\u2112", lambda: "\u03BB", lang: "\u27E8", langd: "\u2991", langle: "\u27E8", lap: "\u2A85", laquo: "\xAB", larr: "\u2190", larrb: "\u21E4", larrbfs: "\u291F", larrfs: "\u291D", larrhk: "\u21A9", larrlp: "\u21AB", larrpl: "\u2939", larrsim: "\u2973", larrtl: "\u21A2", lat: "\u2AAB", latail: "\u2919", late: "\u2AAD", lates: "\u2AAD\uFE00", lbarr: "\u290C", lbbrk: "\u2772", lbrace: "{", lbrack: "[", lbrke: "\u298B", lbrksld: "\u298F", lbrkslu: "\u298D", lcaron: "\u013E", lcedil: "\u013C", lceil: "\u2308", lcub: "{", lcy: "\u043B", ldca: "\u2936", ldquo: "\u201C", ldquor: "\u201E", ldrdhar: "\u2967", ldrushar: "\u294B", ldsh: "\u21B2", le: "\u2264", leftarrow: "\u2190", leftarrowtail: "\u21A2", leftharpoondown: "\u21BD", leftharpoonup: "\u21BC", leftleftarrows: "\u21C7", leftrightarrow: "\u2194", leftrightarrows: "\u21C6", leftrightharpoons: "\u21CB", leftrightsquigarrow: "\u21AD", leftthreetimes: "\u22CB", leg: "\u22DA", leq: "\u2264", leqq: "\u2266", leqslant: "\u2A7D", les: "\u2A7D", lescc: "\u2AA8", lesdot: "\u2A7F", lesdoto: "\u2A81", lesdotor: "\u2A83", lesg: "\u22DA\uFE00", lesges: "\u2A93", lessapprox: "\u2A85", lessdot: "\u22D6", lesseqgtr: "\u22DA", lesseqqgtr: "\u2A8B", lessgtr: "\u2276", lesssim: "\u2272", lfisht: "\u297C", lfloor: "\u230A", lfr: "\u{1D529}", lg: "\u2276", lgE: "\u2A91", lhard: "\u21BD", lharu: "\u21BC", lharul: "\u296A", lhblk: "\u2584", ljcy: "\u0459", ll: "\u226A", llarr: "\u21C7", llcorner: "\u231E", llhard: "\u296B", lltri: "\u25FA", lmidot: "\u0140", lmoust: "\u23B0", lmoustache: "\u23B0", lnE: "\u2268", lnap: "\u2A89", lnapprox: "\u2A89", lne: "\u2A87", lneq: "\u2A87", lneqq: "\u2268", lnsim: "\u22E6", loang: "\u27EC", loarr: "\u21FD", lobrk: "\u27E6", longleftarrow: "\u27F5", longleftrightarrow: "\u27F7", longmapsto: "\u27FC", longrightarrow: "\u27F6", looparrowleft: "\u21AB", looparrowright: "\u21AC", lopar: "\u2985", lopf: "\u{1D55D}", loplus: "\u2A2D", lotimes: "\u2A34", lowast: "\u2217", lowbar: "_", loz: "\u25CA", lozenge: "\u25CA", lozf: "\u29EB", lpar: "(", lparlt: "\u2993", lrarr: "\u21C6", lrcorner: "\u231F", lrhar: "\u21CB", lrhard: "\u296D", lrm: "\u200E", lrtri: "\u22BF", lsaquo: "\u2039", lscr: "\u{1D4C1}", lsh: "\u21B0", lsim: "\u2272", lsime: "\u2A8D", lsimg: "\u2A8F", lsqb: "[", lsquo: "\u2018", lsquor: "\u201A", lstrok: "\u0142", lt: "<", ltcc: "\u2AA6", ltcir: "\u2A79", ltdot: "\u22D6", lthree: "\u22CB", ltimes: "\u22C9", ltlarr: "\u2976", ltquest: "\u2A7B", ltrPar: "\u2996", ltri: "\u25C3", ltrie: "\u22B4", ltrif: "\u25C2", lurdshar: "\u294A", luruhar: "\u2966", lvertneqq: "\u2268\uFE00", lvnE: "\u2268\uFE00", mDDot: "\u223A", macr: "\xAF", male: "\u2642", malt: "\u2720", maltese: "\u2720", map: "\u21A6", mapsto: "\u21A6", mapstodown: "\u21A7", mapstoleft: "\u21A4", mapstoup: "\u21A5", marker: "\u25AE", mcomma: "\u2A29", mcy: "\u043C", mdash: "\u2014", measuredangle: "\u2221", mfr: "\u{1D52A}", mho: "\u2127", micro: "\xB5", mid: "\u2223", midast: "*", midcir: "\u2AF0", middot: "\xB7", minus: "\u2212", minusb: "\u229F", minusd: "\u2238", minusdu: "\u2A2A", mlcp: "\u2ADB", mldr: "\u2026", mnplus: "\u2213", models: "\u22A7", mopf: "\u{1D55E}", mp: "\u2213", mscr: "\u{1D4C2}", mstpos: "\u223E", mu: "\u03BC", multimap: "\u22B8", mumap: "\u22B8", nGg: "\u22D9\u0338", nGt: "\u226B\u20D2", nGtv: "\u226B\u0338", nLeftarrow: "\u21CD", nLeftrightarrow: "\u21CE", nLl: "\u22D8\u0338", nLt: "\u226A\u20D2", nLtv: "\u226A\u0338", nRightarrow: "\u21CF", nVDash: "\u22AF", nVdash: "\u22AE", nabla: "\u2207", nacute: "\u0144", nang: "\u2220\u20D2", nap: "\u2249", napE: "\u2A70\u0338", napid: "\u224B\u0338", napos: "\u0149", napprox: "\u2249", natur: "\u266E", natural: "\u266E", naturals: "\u2115", nbsp: "\xA0", nbump: "\u224E\u0338", nbumpe: "\u224F\u0338", ncap: "\u2A43", ncaron: "\u0148", ncedil: "\u0146", ncong: "\u2247", ncongdot: "\u2A6D\u0338", ncup: "\u2A42", ncy: "\u043D", ndash: "\u2013", ne: "\u2260", neArr: "\u21D7", nearhk: "\u2924", nearr: "\u2197", nearrow: "\u2197", nedot: "\u2250\u0338", nequiv: "\u2262", nesear: "\u2928", nesim: "\u2242\u0338", nexist: "\u2204", nexists: "\u2204", nfr: "\u{1D52B}", ngE: "\u2267\u0338", nge: "\u2271", ngeq: "\u2271", ngeqq: "\u2267\u0338", ngeqslant: "\u2A7E\u0338", nges: "\u2A7E\u0338", ngsim: "\u2275", ngt: "\u226F", ngtr: "\u226F", nhArr: "\u21CE", nharr: "\u21AE", nhpar: "\u2AF2", ni: "\u220B", nis: "\u22FC", nisd: "\u22FA", niv: "\u220B", njcy: "\u045A", nlArr: "\u21CD", nlE: "\u2266\u0338", nlarr: "\u219A", nldr: "\u2025", nle: "\u2270", nleftarrow: "\u219A", nleftrightarrow: "\u21AE", nleq: "\u2270", nleqq: "\u2266\u0338", nleqslant: "\u2A7D\u0338", nles: "\u2A7D\u0338", nless: "\u226E", nlsim: "\u2274", nlt: "\u226E", nltri: "\u22EA", nltrie: "\u22EC", nmid: "\u2224", nopf: "\u{1D55F}", not: "\xAC", notin: "\u2209", notinE: "\u22F9\u0338", notindot: "\u22F5\u0338", notinva: "\u2209", notinvb: "\u22F7", notinvc: "\u22F6", notni: "\u220C", notniva: "\u220C", notnivb: "\u22FE", notnivc: "\u22FD", npar: "\u2226", nparallel: "\u2226", nparsl: "\u2AFD\u20E5", npart: "\u2202\u0338", npolint: "\u2A14", npr: "\u2280", nprcue: "\u22E0", npre: "\u2AAF\u0338", nprec: "\u2280", npreceq: "\u2AAF\u0338", nrArr: "\u21CF", nrarr: "\u219B", nrarrc: "\u2933\u0338", nrarrw: "\u219D\u0338", nrightarrow: "\u219B", nrtri: "\u22EB", nrtrie: "\u22ED", nsc: "\u2281", nsccue: "\u22E1", nsce: "\u2AB0\u0338", nscr: "\u{1D4C3}", nshortmid: "\u2224", nshortparallel: "\u2226", nsim: "\u2241", nsime: "\u2244", nsimeq: "\u2244", nsmid: "\u2224", nspar: "\u2226", nsqsube: "\u22E2", nsqsupe: "\u22E3", nsub: "\u2284", nsubE: "\u2AC5\u0338", nsube: "\u2288", nsubset: "\u2282\u20D2", nsubseteq: "\u2288", nsubseteqq: "\u2AC5\u0338", nsucc: "\u2281", nsucceq: "\u2AB0\u0338", nsup: "\u2285", nsupE: "\u2AC6\u0338", nsupe: "\u2289", nsupset: "\u2283\u20D2", nsupseteq: "\u2289", nsupseteqq: "\u2AC6\u0338", ntgl: "\u2279", ntilde: "\xF1", ntlg: "\u2278", ntriangleleft: "\u22EA", ntrianglelefteq: "\u22EC", ntriangleright: "\u22EB", ntrianglerighteq: "\u22ED", nu: "\u03BD", num: "#", numero: "\u2116", numsp: "\u2007", nvDash: "\u22AD", nvHarr: "\u2904", nvap: "\u224D\u20D2", nvdash: "\u22AC", nvge: "\u2265\u20D2", nvgt: ">\u20D2", nvinfin: "\u29DE", nvlArr: "\u2902", nvle: "\u2264\u20D2", nvlt: "<\u20D2", nvltrie: "\u22B4\u20D2", nvrArr: "\u2903", nvrtrie: "\u22B5\u20D2", nvsim: "\u223C\u20D2", nwArr: "\u21D6", nwarhk: "\u2923", nwarr: "\u2196", nwarrow: "\u2196", nwnear: "\u2927", oS: "\u24C8", oacute: "\xF3", oast: "\u229B", ocir: "\u229A", ocirc: "\xF4", ocy: "\u043E", odash: "\u229D", odblac: "\u0151", odiv: "\u2A38", odot: "\u2299", odsold: "\u29BC", oelig: "\u0153", ofcir: "\u29BF", ofr: "\u{1D52C}", ogon: "\u02DB", ograve: "\xF2", ogt: "\u29C1", ohbar: "\u29B5", ohm: "\u03A9", oint: "\u222E", olarr: "\u21BA", olcir: "\u29BE", olcross: "\u29BB", oline: "\u203E", olt: "\u29C0", omacr: "\u014D", omega: "\u03C9", omicron: "\u03BF", omid: "\u29B6", ominus: "\u2296", oopf: "\u{1D560}", opar: "\u29B7", operp: "\u29B9", oplus: "\u2295", or: "\u2228", orarr: "\u21BB", ord: "\u2A5D", order: "\u2134", orderof: "\u2134", ordf: "\xAA", ordm: "\xBA", origof: "\u22B6", oror: "\u2A56", orslope: "\u2A57", orv: "\u2A5B", oscr: "\u2134", oslash: "\xF8", osol: "\u2298", otilde: "\xF5", otimes: "\u2297", otimesas: "\u2A36", ouml: "\xF6", ovbar: "\u233D", par: "\u2225", para: "\xB6", parallel: "\u2225", parsim: "\u2AF3", parsl: "\u2AFD", part: "\u2202", pcy: "\u043F", percnt: "%", period: ".", permil: "\u2030", perp: "\u22A5", pertenk: "\u2031", pfr: "\u{1D52D}", phi: "\u03C6", phiv: "\u03D5", phmmat: "\u2133", phone: "\u260E", pi: "\u03C0", pitchfork: "\u22D4", piv: "\u03D6", planck: "\u210F", planckh: "\u210E", plankv: "\u210F", plus: "+", plusacir: "\u2A23", plusb: "\u229E", pluscir: "\u2A22", plusdo: "\u2214", plusdu: "\u2A25", pluse: "\u2A72", plusmn: "\xB1", plussim: "\u2A26", plustwo: "\u2A27", pm: "\xB1", pointint: "\u2A15", popf: "\u{1D561}", pound: "\xA3", pr: "\u227A", prE: "\u2AB3", prap: "\u2AB7", prcue: "\u227C", pre: "\u2AAF", prec: "\u227A", precapprox: "\u2AB7", preccurlyeq: "\u227C", preceq: "\u2AAF", precnapprox: "\u2AB9", precneqq: "\u2AB5", precnsim: "\u22E8", precsim: "\u227E", prime: "\u2032", primes: "\u2119", prnE: "\u2AB5", prnap: "\u2AB9", prnsim: "\u22E8", prod: "\u220F", profalar: "\u232E", profline: "\u2312", profsurf: "\u2313", prop: "\u221D", propto: "\u221D", prsim: "\u227E", prurel: "\u22B0", pscr: "\u{1D4C5}", psi: "\u03C8", puncsp: "\u2008", qfr: "\u{1D52E}", qint: "\u2A0C", qopf: "\u{1D562}", qprime: "\u2057", qscr: "\u{1D4C6}", quaternions: "\u210D", quatint: "\u2A16", quest: "?", questeq: "\u225F", quot: '"', rAarr: "\u21DB", rArr: "\u21D2", rAtail: "\u291C", rBarr: "\u290F", rHar: "\u2964", race: "\u223D\u0331", racute: "\u0155", radic: "\u221A", raemptyv: "\u29B3", rang: "\u27E9", rangd: "\u2992", range: "\u29A5", rangle: "\u27E9", raquo: "\xBB", rarr: "\u2192", rarrap: "\u2975", rarrb: "\u21E5", rarrbfs: "\u2920", rarrc: "\u2933", rarrfs: "\u291E", rarrhk: "\u21AA", rarrlp: "\u21AC", rarrpl: "\u2945", rarrsim: "\u2974", rarrtl: "\u21A3", rarrw: "\u219D", ratail: "\u291A", ratio: "\u2236", rationals: "\u211A", rbarr: "\u290D", rbbrk: "\u2773", rbrace: "}", rbrack: "]", rbrke: "\u298C", rbrksld: "\u298E", rbrkslu: "\u2990", rcaron: "\u0159", rcedil: "\u0157", rceil: "\u2309", rcub: "}", rcy: "\u0440", rdca: "\u2937", rdldhar: "\u2969", rdquo: "\u201D", rdquor: "\u201D", rdsh: "\u21B3", real: "\u211C", realine: "\u211B", realpart: "\u211C", reals: "\u211D", rect: "\u25AD", reg: "\xAE", rfisht: "\u297D", rfloor: "\u230B", rfr: "\u{1D52F}", rhard: "\u21C1", rharu: "\u21C0", rharul: "\u296C", rho: "\u03C1", rhov: "\u03F1", rightarrow: "\u2192", rightarrowtail: "\u21A3", rightharpoondown: "\u21C1", rightharpoonup: "\u21C0", rightleftarrows: "\u21C4", rightleftharpoons: "\u21CC", rightrightarrows: "\u21C9", rightsquigarrow: "\u219D", rightthreetimes: "\u22CC", ring: "\u02DA", risingdotseq: "\u2253", rlarr: "\u21C4", rlhar: "\u21CC", rlm: "\u200F", rmoust: "\u23B1", rmoustache: "\u23B1", rnmid: "\u2AEE", roang: "\u27ED", roarr: "\u21FE", robrk: "\u27E7", ropar: "\u2986", ropf: "\u{1D563}", roplus: "\u2A2E", rotimes: "\u2A35", rpar: ")", rpargt: "\u2994", rppolint: "\u2A12", rrarr: "\u21C9", rsaquo: "\u203A", rscr: "\u{1D4C7}", rsh: "\u21B1", rsqb: "]", rsquo: "\u2019", rsquor: "\u2019", rthree: "\u22CC", rtimes: "\u22CA", rtri: "\u25B9", rtrie: "\u22B5", rtrif: "\u25B8", rtriltri: "\u29CE", ruluhar: "\u2968", rx: "\u211E", sacute: "\u015B", sbquo: "\u201A", sc: "\u227B", scE: "\u2AB4", scap: "\u2AB8", scaron: "\u0161", sccue: "\u227D", sce: "\u2AB0", scedil: "\u015F", scirc: "\u015D", scnE: "\u2AB6", scnap: "\u2ABA", scnsim: "\u22E9", scpolint: "\u2A13", scsim: "\u227F", scy: "\u0441", sdot: "\u22C5", sdotb: "\u22A1", sdote: "\u2A66", seArr: "\u21D8", searhk: "\u2925", searr: "\u2198", searrow: "\u2198", sect: "\xA7", semi: ";", seswar: "\u2929", setminus: "\u2216", setmn: "\u2216", sext: "\u2736", sfr: "\u{1D530}", sfrown: "\u2322", sharp: "\u266F", shchcy: "\u0449", shcy: "\u0448", shortmid: "\u2223", shortparallel: "\u2225", shy: "\xAD", sigma: "\u03C3", sigmaf: "\u03C2", sigmav: "\u03C2", sim: "\u223C", simdot: "\u2A6A", sime: "\u2243", simeq: "\u2243", simg: "\u2A9E", simgE: "\u2AA0", siml: "\u2A9D", simlE: "\u2A9F", simne: "\u2246", simplus: "\u2A24", simrarr: "\u2972", slarr: "\u2190", smallsetminus: "\u2216", smashp: "\u2A33", smeparsl: "\u29E4", smid: "\u2223", smile: "\u2323", smt: "\u2AAA", smte: "\u2AAC", smtes: "\u2AAC\uFE00", softcy: "\u044C", sol: "/", solb: "\u29C4", solbar: "\u233F", sopf: "\u{1D564}", spades: "\u2660", spadesuit: "\u2660", spar: "\u2225", sqcap: "\u2293", sqcaps: "\u2293\uFE00", sqcup: "\u2294", sqcups: "\u2294\uFE00", sqsub: "\u228F", sqsube: "\u2291", sqsubset: "\u228F", sqsubseteq: "\u2291", sqsup: "\u2290", sqsupe: "\u2292", sqsupset: "\u2290", sqsupseteq: "\u2292", squ: "\u25A1", square: "\u25A1", squarf: "\u25AA", squf: "\u25AA", srarr: "\u2192", sscr: "\u{1D4C8}", ssetmn: "\u2216", ssmile: "\u2323", sstarf: "\u22C6", star: "\u2606", starf: "\u2605", straightepsilon: "\u03F5", straightphi: "\u03D5", strns: "\xAF", sub: "\u2282", subE: "\u2AC5", subdot: "\u2ABD", sube: "\u2286", subedot: "\u2AC3", submult: "\u2AC1", subnE: "\u2ACB", subne: "\u228A", subplus: "\u2ABF", subrarr: "\u2979", subset: "\u2282", subseteq: "\u2286", subseteqq: "\u2AC5", subsetneq: "\u228A", subsetneqq: "\u2ACB", subsim: "\u2AC7", subsub: "\u2AD5", subsup: "\u2AD3", succ: "\u227B", succapprox: "\u2AB8", succcurlyeq: "\u227D", succeq: "\u2AB0", succnapprox: "\u2ABA", succneqq: "\u2AB6", succnsim: "\u22E9", succsim: "\u227F", sum: "\u2211", sung: "\u266A", sup1: "\xB9", sup2: "\xB2", sup3: "\xB3", sup: "\u2283", supE: "\u2AC6", supdot: "\u2ABE", supdsub: "\u2AD8", supe: "\u2287", supedot: "\u2AC4", suphsol: "\u27C9", suphsub: "\u2AD7", suplarr: "\u297B", supmult: "\u2AC2", supnE: "\u2ACC", supne: "\u228B", supplus: "\u2AC0", supset: "\u2283", supseteq: "\u2287", supseteqq: "\u2AC6", supsetneq: "\u228B", supsetneqq: "\u2ACC", supsim: "\u2AC8", supsub: "\u2AD4", supsup: "\u2AD6", swArr: "\u21D9", swarhk: "\u2926", swarr: "\u2199", swarrow: "\u2199", swnwar: "\u292A", szlig: "\xDF", target: "\u2316", tau: "\u03C4", tbrk: "\u23B4", tcaron: "\u0165", tcedil: "\u0163", tcy: "\u0442", tdot: "\u20DB", telrec: "\u2315", tfr: "\u{1D531}", there4: "\u2234", therefore: "\u2234", theta: "\u03B8", thetasym: "\u03D1", thetav: "\u03D1", thickapprox: "\u2248", thicksim: "\u223C", thinsp: "\u2009", thkap: "\u2248", thksim: "\u223C", thorn: "\xFE", tilde: "\u02DC", times: "\xD7", timesb: "\u22A0", timesbar: "\u2A31", timesd: "\u2A30", tint: "\u222D", toea: "\u2928", top: "\u22A4", topbot: "\u2336", topcir: "\u2AF1", topf: "\u{1D565}", topfork: "\u2ADA", tosa: "\u2929", tprime: "\u2034", trade: "\u2122", triangle: "\u25B5", triangledown: "\u25BF", triangleleft: "\u25C3", trianglelefteq: "\u22B4", triangleq: "\u225C", triangleright: "\u25B9", trianglerighteq: "\u22B5", tridot: "\u25EC", trie: "\u225C", triminus: "\u2A3A", triplus: "\u2A39", trisb: "\u29CD", tritime: "\u2A3B", trpezium: "\u23E2", tscr: "\u{1D4C9}", tscy: "\u0446", tshcy: "\u045B", tstrok: "\u0167", twixt: "\u226C", twoheadleftarrow: "\u219E", twoheadrightarrow: "\u21A0", uArr: "\u21D1", uHar: "\u2963", uacute: "\xFA", uarr: "\u2191", ubrcy: "\u045E", ubreve: "\u016D", ucirc: "\xFB", ucy: "\u0443", udarr: "\u21C5", udblac: "\u0171", udhar: "\u296E", ufisht: "\u297E", ufr: "\u{1D532}", ugrave: "\xF9", uharl: "\u21BF", uharr: "\u21BE", uhblk: "\u2580", ulcorn: "\u231C", ulcorner: "\u231C", ulcrop: "\u230F", ultri: "\u25F8", umacr: "\u016B", uml: "\xA8", uogon: "\u0173", uopf: "\u{1D566}", uparrow: "\u2191", updownarrow: "\u2195", upharpoonleft: "\u21BF", upharpoonright: "\u21BE", uplus: "\u228E", upsi: "\u03C5", upsih: "\u03D2", upsilon: "\u03C5", upuparrows: "\u21C8", urcorn: "\u231D", urcorner: "\u231D", urcrop: "\u230E", uring: "\u016F", urtri: "\u25F9", uscr: "\u{1D4CA}", utdot: "\u22F0", utilde: "\u0169", utri: "\u25B5", utrif: "\u25B4", uuarr: "\u21C8", uuml: "\xFC", uwangle: "\u29A7", vArr: "\u21D5", vBar: "\u2AE8", vBarv: "\u2AE9", vDash: "\u22A8", vangrt: "\u299C", varepsilon: "\u03F5", varkappa: "\u03F0", varnothing: "\u2205", varphi: "\u03D5", varpi: "\u03D6", varpropto: "\u221D", varr: "\u2195", varrho: "\u03F1", varsigma: "\u03C2", varsubsetneq: "\u228A\uFE00", varsubsetneqq: "\u2ACB\uFE00", varsupsetneq: "\u228B\uFE00", varsupsetneqq: "\u2ACC\uFE00", vartheta: "\u03D1", vartriangleleft: "\u22B2", vartriangleright: "\u22B3", vcy: "\u0432", vdash: "\u22A2", vee: "\u2228", veebar: "\u22BB", veeeq: "\u225A", vellip: "\u22EE", verbar: "|", vert: "|", vfr: "\u{1D533}", vltri: "\u22B2", vnsub: "\u2282\u20D2", vnsup: "\u2283\u20D2", vopf: "\u{1D567}", vprop: "\u221D", vrtri: "\u22B3", vscr: "\u{1D4CB}", vsubnE: "\u2ACB\uFE00", vsubne: "\u228A\uFE00", vsupnE: "\u2ACC\uFE00", vsupne: "\u228B\uFE00", vzigzag: "\u299A", wcirc: "\u0175", wedbar: "\u2A5F", wedge: "\u2227", wedgeq: "\u2259", weierp: "\u2118", wfr: "\u{1D534}", wopf: "\u{1D568}", wp: "\u2118", wr: "\u2240", wreath: "\u2240", wscr: "\u{1D4CC}", xcap: "\u22C2", xcirc: "\u25EF", xcup: "\u22C3", xdtri: "\u25BD", xfr: "\u{1D535}", xhArr: "\u27FA", xharr: "\u27F7", xi: "\u03BE", xlArr: "\u27F8", xlarr: "\u27F5", xmap: "\u27FC", xnis: "\u22FB", xodot: "\u2A00", xopf: "\u{1D569}", xoplus: "\u2A01", xotime: "\u2A02", xrArr: "\u27F9", xrarr: "\u27F6", xscr: "\u{1D4CD}", xsqcup: "\u2A06", xuplus: "\u2A04", xutri: "\u25B3", xvee: "\u22C1", xwedge: "\u22C0", yacute: "\xFD", yacy: "\u044F", ycirc: "\u0177", ycy: "\u044B", yen: "\xA5", yfr: "\u{1D536}", yicy: "\u0457", yopf: "\u{1D56A}", yscr: "\u{1D4CE}", yucy: "\u044E", yuml: "\xFF", zacute: "\u017A", zcaron: "\u017E", zcy: "\u0437", zdot: "\u017C", zeetrf: "\u2128", zeta: "\u03B6", zfr: "\u{1D537}", zhcy: "\u0436", zigrarr: "\u21DD", zopf: "\u{1D56B}", zscr: "\u{1D4CF}", zwj: "\u200D", zwnj: "\u200C" };
var ju = {}.hasOwnProperty;
function et(e) {
  return ju.call(vr, e) ? vr[e] : false;
}
function ie(e, t, n, r) {
  let i = e.length, s = 0, o;
  if (t < 0 ? t = -t > i ? 0 : i + t : t = t > i ? i : t, n = n > 0 ? n : 0, r.length < 1e4) o = Array.from(r), o.unshift(t, n), e.splice(...o);
  else for (n && e.splice(t, n); s < r.length; ) o = r.slice(s, s + 1e4), o.unshift(t, 0), e.splice(...o), s += 1e4, t += 1e4;
}
function ee(e, t) {
  return e.length > 0 ? (ie(e, e.length, 0, t), e) : t;
}
var Ks = {}.hasOwnProperty;
function Ys(e) {
  let t = {}, n = -1;
  for (; ++n < e.length; ) Vu(t, e[n]);
  return t;
}
function Vu(e, t) {
  let n;
  for (n in t) {
    let i = (Ks.call(e, n) ? e[n] : void 0) || (e[n] = {}), s = t[n], o;
    if (s) for (o in s) {
      Ks.call(i, o) || (i[o] = []);
      let a = s[o];
      Uu(i[o], Array.isArray(a) ? a : a ? [a] : []);
    }
  }
}
function Uu(e, t) {
  let n = -1, r = [];
  for (; ++n < t.length; ) (t[n].add === "after" ? e : r).push(t[n]);
  ie(e, 0, 0, r);
}
function an(e, t) {
  let n = Number.parseInt(e, t);
  return n < 9 || n === 11 || n > 13 && n < 32 || n > 126 && n < 160 || n > 55295 && n < 57344 || n > 64975 && n < 65008 || (n & 65535) === 65535 || (n & 65535) === 65534 || n > 1114111 ? "\uFFFD" : String.fromCodePoint(n);
}
function X(e) {
  return e.replace(/[\t\n\r ]+/g, " ").replace(/^ | $/g, "").toLowerCase().toUpperCase();
}
var ue = Ne(/[A-Za-z]/);
var te = Ne(/[\dA-Za-z]/);
var Hs = Ne(/[#-'*+\--9=?A-Z^-~]/);
function bt(e) {
  return e !== null && (e < 32 || e === 127);
}
var kt = Ne(/\d/);
var Js = Ne(/[\dA-Fa-f]/);
var Gs = Ne(/[!-/:-@[-`{-~]/);
function N(e) {
  return e !== null && e < -2;
}
function U(e) {
  return e !== null && (e < 0 || e === 32);
}
function D(e) {
  return e === -2 || e === -1 || e === 32;
}
var Ws = Ne(/\p{P}|\p{S}/u);
var Qs = Ne(/\s/);
function Ne(e) {
  return t;
  function t(n) {
    return n !== null && n > -1 && e.test(String.fromCharCode(n));
  }
}
function P(e, t, n, r) {
  let i = r ? r - 1 : 1 / 0, s = 0;
  return o;
  function o(l) {
    return D(l) ? (e.enter(n), a(l)) : t(l);
  }
  function a(l) {
    return D(l) && s++ < i ? (e.consume(l), a) : (e.exit(n), t(l));
  }
}
function Er(e, t, n, r, i, s) {
  let o = 0;
  return a;
  function a(c) {
    return s > 0 && D(c) ? (e.enter(r), l(c)) : u(c);
  }
  function l(c) {
    return D(c) && o < s ? (e.consume(c), o++, l) : (e.exit(r), u(c));
  }
  function u(c) {
    return o >= i ? t(c) : n(c);
  }
}
var Xs = { tokenize: Ku };
function Ku(e) {
  let t = e.attempt(this.parser.constructs.contentInitial, r, i), n;
  return t;
  function r(a) {
    if (a === null) {
      e.consume(a);
      return;
    }
    return e.enter("lineEnding"), e.consume(a), e.exit("lineEnding"), P(e, t, "linePrefix");
  }
  function i(a) {
    return e.enter("paragraph"), s(a);
  }
  function s(a) {
    let l = e.enter("chunkText", { contentType: "text", previous: n });
    return n && (n.next = l), n = l, o(a);
  }
  function o(a) {
    if (a === null) {
      e.exit("chunkText"), e.exit("paragraph"), e.consume(a);
      return;
    }
    return N(a) ? (e.consume(a), e.exit("chunkText"), s) : (e.consume(a), o);
  }
}
var Ee = class {
  constructor() {
    this.index = /* @__PURE__ */ new Map(), this.map = [];
  }
  add(t, n, r) {
    Zs(this, t, n, r, false);
  }
  addBefore(t, n, r) {
    Zs(this, t, n, r, true);
  }
  consume(t) {
    if (this.map.sort(function(s, o) {
      return s[0] - o[0];
    }), this.map.length === 0) return;
    let n = this.map.length, r = [];
    for (; n > 0; ) n -= 1, r.push(t.slice(this.map[n][0] + this.map[n][1]), this.map[n][2]), t.length = this.map[n][0];
    r.push(t.slice()), t.length = 0;
    let i = r.pop();
    for (; i; ) {
      for (let s of i) t.push(s);
      i = r.pop();
    }
    this.map.length = 0, this.index.clear();
  }
};
function Zs(e, t, n, r, i) {
  if (n === 0 && r.length === 0) return;
  let s = e.index.get(t);
  if (s) {
    s[1] += n, i ? (r.push(...s[2]), s[2] = r) : s[2].push(...r);
    return;
  }
  let o = [t, n, r];
  e.map.push(o), e.index.set(t, o);
}
var to = { tokenize: Yu };
var eo = { tokenize: Hu };
function Yu(e) {
  let t = this, n = [], r = 0, i, s, o;
  return a;
  function a(x) {
    if (r < n.length) {
      let A = n[r];
      return t.containerState = A[1], e.attempt(A[0].continuation, l, u)(x);
    }
    return u(x);
  }
  function l(x) {
    if (r++, t.containerState._closeFlow) {
      t.containerState._closeFlow = void 0, i && q();
      let A = t.events.length, T = A, w;
      for (; T--; ) if (t.events[T][0] === "exit" && t.events[T][1].type === "chunkFlow") {
        w = t.events[T][1].end;
        break;
      }
      k(r);
      let I = A;
      for (; I < t.events.length; ) t.events[I][1].end = { ...w }, I++;
      let v = new Ee();
      return v.add(T + 1, 0, t.events.slice(A)), v.add(A, I - A, []), v.consume(t.events), u(x);
    }
    return a(x);
  }
  function u(x) {
    if (r === n.length) {
      if (!i) return p(x);
      if (i.currentConstruct && i.currentConstruct.concrete) return y(x);
      t.interrupt = !!(i.currentConstruct && !i._gfmTableDynamicInterruptHack);
    }
    return t.containerState = {}, e.check(eo, c, f)(x);
  }
  function c(x) {
    return i && q(), k(r), p(x);
  }
  function f(x) {
    return t.parser.lazy[t.now().line] = r !== n.length, o = t.now().offset, y(x);
  }
  function p(x) {
    return t.containerState = {}, e.attempt(eo, h, y)(x);
  }
  function h(x) {
    return r++, n.push([t.currentConstruct, t.containerState]), p(x);
  }
  function y(x) {
    if (x === null) {
      i && q(), k(0), e.consume(x);
      return;
    }
    return i = i || t.parser.flow(t.now()), e.enter("chunkFlow", { _tokenizer: i, contentType: "flow", previous: s }), g(x);
  }
  function g(x) {
    if (x === null) {
      b(e.exit("chunkFlow"), true), k(0), e.consume(x);
      return;
    }
    return N(x) ? (e.consume(x), b(e.exit("chunkFlow")), r = 0, t.interrupt = void 0, a) : (e.consume(x), g);
  }
  function b(x, A) {
    let T = t.sliceStream(x);
    if (A && T.push(null), x.previous = s, s && (s.next = x), s = x, i.defineSkip(x.start), i.write(T), t.parser.lazy[x.start.line]) {
      let w = i.events.length;
      for (; w--; ) if (i.events[w][1].start.offset < o && (!i.events[w][1].end || i.events[w][1].end.offset > o)) return;
      let I = t.events.length, v = I, F, R;
      for (; v--; ) if (t.events[v][0] === "exit" && t.events[v][1].type === "chunkFlow") {
        if (F) {
          R = t.events[v][1].end;
          break;
        }
        F = true;
      }
      for (k(r), w = I; w < t.events.length; ) t.events[w][1].end = { ...R }, w++;
      let j = new Ee();
      j.add(v + 1, 0, t.events.slice(I)), j.add(I, w - I, []), j.consume(t.events);
    }
  }
  function k(x) {
    let A = n.length;
    for (; A-- > x; ) {
      let T = n[A];
      t.containerState = T[1], T[0].exit.call(t, e);
    }
    n.length = x;
  }
  function q() {
    i.write([null]), s = void 0, i = void 0, t.containerState._closeFlow = void 0;
  }
}
function Hu(e, t, n) {
  return P(e, e.attempt(this.parser.constructs.document, t, n), "linePrefix", this.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4);
}
function qr(e) {
  if (e === null || U(e) || Qs(e)) return 1;
  if (Ws(e)) return 2;
}
function tt(e, t, n) {
  let r = [], i = -1;
  for (; ++i < e.length; ) {
    let s = e[i].resolveAll;
    s && !r.includes(s) && (t = s(t, n), r.push(s));
  }
  return t;
}
var wt = { name: "attention", resolveAll: Ju, tokenize: Gu };
function Ju(e, t) {
  let n = -1, r;
  for (; ++n < e.length; ) if (e[n][0] === "enter" && e[n][1].type === "attentionSequence" && e[n][1]._close) {
    let i = n;
    for (; i--; ) if (e[i][0] === "exit" && e[i][1].type === "attentionSequence" && e[i][1]._open && t.sliceSerialize(e[i][1]).charCodeAt(0) === t.sliceSerialize(e[n][1]).charCodeAt(0)) {
      if ((e[i][1]._close || e[n][1]._open) && (e[n][1].end.offset - e[n][1].start.offset) % 3 && !((e[i][1].end.offset - e[i][1].start.offset + e[n][1].end.offset - e[n][1].start.offset) % 3)) continue;
      let s = e[i][1].end.offset - e[i][1].start.offset > 1 && e[n][1].end.offset - e[n][1].start.offset > 1 ? 2 : 1, o = { ...e[i][1].end }, a = { ...e[n][1].start };
      no(o, -s), no(a, s);
      let l = { type: s > 1 ? "strongSequence" : "emphasisSequence", start: o, end: { ...e[i][1].end } }, u = { type: s > 1 ? "strongSequence" : "emphasisSequence", start: { ...e[n][1].start }, end: a }, c = { type: s > 1 ? "strongText" : "emphasisText", start: { ...e[i][1].end }, end: { ...e[n][1].start } }, f = { type: s > 1 ? "strong" : "emphasis", start: { ...l.start }, end: { ...u.end } };
      e[i][1].end = { ...l.start }, e[n][1].start = { ...u.end }, r = [], e[i][1].end.offset - e[i][1].start.offset && (r = ee(r, [["enter", e[i][1], t], ["exit", e[i][1], t]])), r = ee(r, [["enter", f, t], ["enter", l, t], ["exit", l, t], ["enter", c, t]]), r = ee(r, tt(t.parser.constructs.insideSpan.null, e.slice(i + 1, n), t)), r = ee(r, [["exit", c, t], ["enter", u, t], ["exit", u, t], ["exit", f, t]]);
      let p = 0;
      e[n][1].end.offset - e[n][1].start.offset && (p = 2, r = ee(r, [["enter", e[n][1], t], ["exit", e[n][1], t]])), ie(e, i - 1, n - i + 3, r), n = i + r.length - p - 2;
      break;
    }
  }
  for (n = -1; ++n < e.length; ) e[n][1].type === "attentionSequence" && (e[n][1].type = "data");
  return e;
}
function Gu(e, t) {
  let n = this.parser.constructs.attentionMarkers.null, r = this.previous, i = qr(r), s;
  return o;
  function o(l) {
    return s = l, e.enter("attentionSequence"), a(l);
  }
  function a(l) {
    if (l === s) return e.consume(l), a;
    let u = e.exit("attentionSequence"), c = qr(l), f = !c || c === 2 && i || n.includes(l) && l !== 42 && l !== 95, p = !i || i === 2 && c || n.includes(r) && r !== 42 && r !== 95;
    return u._open = !!(s === 42 ? f : f && (i || !p)), u._close = !!(s === 42 ? p : p && (c || !f)), t(l);
  }
}
function no(e, t) {
  e.column += t, e.offset += t, e._bufferIndex += t;
}
var Ar = { name: "autolink", tokenize: Wu };
function Wu(e, t, n) {
  let r = 0;
  return i;
  function i(h) {
    return e.enter("autolink"), e.enter("autolinkMarker"), e.consume(h), e.exit("autolinkMarker"), e.enter("autolinkProtocol"), s;
  }
  function s(h) {
    return ue(h) ? (e.consume(h), o) : h === 64 ? n(h) : u(h);
  }
  function o(h) {
    return h === 43 || h === 45 || h === 46 || te(h) ? (r = 1, a(h)) : u(h);
  }
  function a(h) {
    return h === 58 ? (e.consume(h), r = 0, l) : (h === 43 || h === 45 || h === 46 || te(h)) && r++ < 32 ? (e.consume(h), a) : (r = 0, u(h));
  }
  function l(h) {
    return h === 62 ? (e.exit("autolinkProtocol"), e.enter("autolinkMarker"), e.consume(h), e.exit("autolinkMarker"), e.exit("autolink"), t) : h === null || h === 32 || h === 60 || bt(h) ? n(h) : (e.consume(h), l);
  }
  function u(h) {
    return h === 64 ? (e.consume(h), c) : Hs(h) ? (e.consume(h), u) : n(h);
  }
  function c(h) {
    return te(h) ? f(h) : n(h);
  }
  function f(h) {
    return h === 46 ? (e.consume(h), r = 0, c) : h === 62 ? (e.exit("autolinkProtocol").type = "autolinkEmail", e.enter("autolinkMarker"), e.consume(h), e.exit("autolinkMarker"), e.exit("autolink"), t) : p(h);
  }
  function p(h) {
    if ((h === 45 || te(h)) && r++ < 63) {
      let y = h === 45 ? p : f;
      return e.consume(h), y;
    }
    return n(h);
  }
}
var be = { partial: true, tokenize: Qu };
function Qu(e, t, n) {
  return r;
  function r(s) {
    return D(s) ? P(e, i, "linePrefix")(s) : i(s);
  }
  function i(s) {
    return s === null || N(s) ? t(s) : n(s);
  }
}
var ln = { continuation: { tokenize: Zu }, exit: ec, name: "blockQuote", tokenize: Xu };
function Xu(e, t, n) {
  let r = this;
  return i;
  function i(o) {
    if (o === 62) {
      let a = r.containerState;
      return a.open || (e.enter("blockQuote", { _container: true }), a.open = true), e.enter("blockQuotePrefix"), e.enter("blockQuoteMarker"), e.consume(o), e.exit("blockQuoteMarker"), s;
    }
    return n(o);
  }
  function s(o) {
    return D(o) ? (e.enter("blockQuotePrefixWhitespace"), e.consume(o), e.exit("blockQuotePrefixWhitespace"), e.exit("blockQuotePrefix"), t) : (e.exit("blockQuotePrefix"), t(o));
  }
}
function Zu(e, t, n) {
  let r = this;
  return i;
  function i(o) {
    return D(o) ? P(e, s, "linePrefix", r.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(o) : s(o);
  }
  function s(o) {
    return e.attempt(ln, t, n)(o);
  }
}
function ec(e) {
  e.exit("blockQuote");
}
var un = { name: "characterEscape", tokenize: tc };
function tc(e, t, n) {
  return r;
  function r(s) {
    return e.enter("characterEscape"), e.enter("escapeMarker"), e.consume(s), e.exit("escapeMarker"), i;
  }
  function i(s) {
    return Gs(s) ? (e.enter("characterEscapeValue"), e.consume(s), e.exit("characterEscapeValue"), e.exit("characterEscape"), t) : n(s);
  }
}
var cn = { name: "characterReference", tokenize: nc };
function nc(e, t, n) {
  let r = this, i = 0, s, o;
  return a;
  function a(f) {
    return e.enter("characterReference"), e.enter("characterReferenceMarker"), e.consume(f), e.exit("characterReferenceMarker"), l;
  }
  function l(f) {
    return f === 35 ? (e.enter("characterReferenceMarkerNumeric"), e.consume(f), e.exit("characterReferenceMarkerNumeric"), u) : (e.enter("characterReferenceValue"), s = 31, o = te, c(f));
  }
  function u(f) {
    return f === 88 || f === 120 ? (e.enter("characterReferenceMarkerHexadecimal"), e.consume(f), e.exit("characterReferenceMarkerHexadecimal"), e.enter("characterReferenceValue"), s = 6, o = Js, c) : (e.enter("characterReferenceValue"), s = 7, o = kt, c(f));
  }
  function c(f) {
    if (f === 59 && i) {
      let p = e.exit("characterReferenceValue");
      return o === te && !et(r.sliceSerialize(p)) ? n(f) : (e.enter("characterReferenceMarker"), e.consume(f), e.exit("characterReferenceMarker"), e.exit("characterReference"), t);
    }
    return o(f) && i++ < s ? (e.consume(f), c) : n(f);
  }
}
var St = { partial: true, tokenize: rc };
function rc(e, t, n) {
  let r = this;
  return i;
  function i(o) {
    return o === null ? n(o) : (e.enter("lineEnding"), e.consume(o), e.exit("lineEnding"), s);
  }
  function s(o) {
    return r.parser.lazy[r.now().line] ? n(o) : t(o);
  }
}
var fn = { concrete: true, name: "codeFenced", tokenize: ic };
function ic(e, t, n) {
  let r = this, i = { partial: true, tokenize: T }, s = 0, o = 0, a;
  return l;
  function l(w) {
    return u(w);
  }
  function u(w) {
    let I = r.events[r.events.length - 1];
    return s = I && I[1].type === "linePrefix" ? I[2].sliceSerialize(I[1], true).length : 0, a = w, e.enter("codeFenced"), e.enter("codeFencedFence"), e.enter("codeFencedFenceSequence"), c(w);
  }
  function c(w) {
    return w === a ? (o++, e.consume(w), c) : o < 3 ? n(w) : (e.exit("codeFencedFenceSequence"), D(w) ? P(e, f, "whitespace")(w) : f(w));
  }
  function f(w) {
    return w === null || N(w) ? (e.exit("codeFencedFence"), r.interrupt ? t(w) : e.check(St, g, A)(w)) : (e.enter("codeFencedFenceInfo"), e.enter("chunkString", { contentType: "string" }), p(w));
  }
  function p(w) {
    return w === null || N(w) ? (e.exit("chunkString"), e.exit("codeFencedFenceInfo"), f(w)) : D(w) ? (e.exit("chunkString"), e.exit("codeFencedFenceInfo"), P(e, h, "whitespace")(w)) : w === 96 && w === a ? n(w) : (e.consume(w), p);
  }
  function h(w) {
    return w === null || N(w) ? f(w) : (e.enter("codeFencedFenceMeta"), e.enter("chunkString", { contentType: "string" }), y(w));
  }
  function y(w) {
    return w === null || N(w) ? (e.exit("chunkString"), e.exit("codeFencedFenceMeta"), f(w)) : w === 96 && w === a ? n(w) : (e.consume(w), y);
  }
  function g(w) {
    return e.attempt(i, A, b)(w);
  }
  function b(w) {
    return e.enter("lineEnding"), e.consume(w), e.exit("lineEnding"), k;
  }
  function k(w) {
    return s > 0 && D(w) ? P(e, q, "linePrefix", s + 1)(w) : q(w);
  }
  function q(w) {
    return w === null || N(w) ? e.check(St, g, A)(w) : (e.enter("codeFlowValue"), x(w));
  }
  function x(w) {
    return w === null || N(w) ? (e.exit("codeFlowValue"), q(w)) : (e.consume(w), x);
  }
  function A(w) {
    return e.exit("codeFenced"), t(w);
  }
  function T(w, I, v) {
    let F = 0;
    return R;
    function R(B) {
      return w.enter("lineEnding"), w.consume(B), w.exit("lineEnding"), j;
    }
    function j(B) {
      return w.enter("codeFencedFence"), D(B) ? P(w, O, "linePrefix", r.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(B) : O(B);
    }
    function O(B) {
      return B === a ? (w.enter("codeFencedFenceSequence"), C(B)) : v(B);
    }
    function C(B) {
      return B === a ? (F++, w.consume(B), C) : F >= o ? (w.exit("codeFencedFenceSequence"), D(B) ? P(w, $, "whitespace")(B) : $(B)) : v(B);
    }
    function $(B) {
      return B === null || N(B) ? (w.exit("codeFencedFence"), I(B)) : v(B);
    }
  }
}
var xt = { name: "codeIndented", tokenize: oc };
var sc = { partial: true, tokenize: ac };
function oc(e, t, n) {
  return r;
  function r(a) {
    return e.enter("codeIndented"), Er(e, i, n, "linePrefix", 4, 4)(a);
  }
  function i(a) {
    return a === null ? o(a) : N(a) ? e.attempt(sc, i, o)(a) : (e.enter("codeFlowValue"), s(a));
  }
  function s(a) {
    return a === null || N(a) ? (e.exit("codeFlowValue"), i(a)) : (e.consume(a), s);
  }
  function o(a) {
    return e.exit("codeIndented"), t(a);
  }
}
function ac(e, t, n) {
  let r = this;
  return i;
  function i(o) {
    return r.parser.lazy[r.now().line] ? n(o) : N(o) ? (e.enter("lineEnding"), e.consume(o), e.exit("lineEnding"), i) : Er(e, t, s, "linePrefix", 4, 4)(o);
  }
  function s(o) {
    return N(o) ? i(o) : n(o);
  }
}
var Lr = { name: "codeText", previous: uc, resolve: lc, tokenize: cc };
function lc(e) {
  let t = e.length - 4, n = 3, r, i;
  if ((e[n][1].type === "lineEnding" || e[n][1].type === "space") && (e[t][1].type === "lineEnding" || e[t][1].type === "space")) {
    for (r = n; ++r < t; ) if (e[r][1].type === "codeTextData") {
      e[n][1].type = "codeTextPadding", e[t][1].type = "codeTextPadding", n += 2, t -= 2;
      break;
    }
  }
  for (r = n - 1, t++; ++r <= t; ) i === void 0 ? r !== t && e[r][1].type !== "lineEnding" && (i = r) : (r === t || e[r][1].type === "lineEnding") && (e[i][1].type = "codeTextData", r !== i + 2 && (e[i][1].end = e[r - 1][1].end, e.splice(i + 2, r - i - 2), t -= r - i - 2, r = i + 2), i = void 0);
  return e;
}
function uc(e) {
  return e !== 96 || this.events[this.events.length - 1][1].type === "characterEscape";
}
function cc(e, t, n) {
  let r = this, i = 0, s, o;
  return a;
  function a(p) {
    return e.enter("codeText"), e.enter("codeTextSequence"), l(p);
  }
  function l(p) {
    return p === 96 ? (e.consume(p), i++, l) : (e.exit("codeTextSequence"), u(p));
  }
  function u(p) {
    return p === null ? n(p) : p === 32 ? (e.enter("space"), e.consume(p), e.exit("space"), u) : p === 96 ? (o = e.enter("codeTextSequence"), s = 0, f(p)) : N(p) ? (e.enter("lineEnding"), e.consume(p), e.exit("lineEnding"), u) : (e.enter("codeTextData"), c(p));
  }
  function c(p) {
    return p === null || p === 32 || p === 96 || N(p) ? (e.exit("codeTextData"), u(p)) : (e.consume(p), c);
  }
  function f(p) {
    return p === 96 ? (e.consume(p), s++, f) : s === i ? (e.exit("codeTextSequence"), e.exit("codeText"), t(p)) : (o.type = "codeTextData", c(p));
  }
}
var pn = class {
  constructor(t) {
    this.left = t ? [...t] : [], this.right = [];
  }
  get(t) {
    if (t < 0 || t >= this.left.length + this.right.length) throw new RangeError("Cannot access index `" + t + "` in a splice buffer of size `" + (this.left.length + this.right.length) + "`");
    return t < this.left.length ? this.left[t] : this.right[this.right.length - t + this.left.length - 1];
  }
  get length() {
    return this.left.length + this.right.length;
  }
  shift() {
    return this.setCursor(0), this.right.pop();
  }
  slice(t, n) {
    let r = n ?? Number.POSITIVE_INFINITY;
    return r < this.left.length ? this.left.slice(t, r) : t > this.left.length ? this.right.slice(this.right.length - r + this.left.length, this.right.length - t + this.left.length).reverse() : this.left.slice(t).concat(this.right.slice(this.right.length - r + this.left.length).reverse());
  }
  splice(t, n, r) {
    let i = n || 0;
    this.setCursor(Math.trunc(t));
    let s = this.right.splice(this.right.length - i, Number.POSITIVE_INFINITY);
    return r && vt(this.left, r), s.reverse();
  }
  pop() {
    return this.setCursor(Number.POSITIVE_INFINITY), this.left.pop();
  }
  push(t) {
    this.setCursor(Number.POSITIVE_INFINITY), this.left.push(t);
  }
  pushMany(t) {
    this.setCursor(Number.POSITIVE_INFINITY), vt(this.left, t);
  }
  unshift(t) {
    this.setCursor(0), this.right.push(t);
  }
  unshiftMany(t) {
    this.setCursor(0), vt(this.right, t.reverse());
  }
  setCursor(t) {
    if (!(t === this.left.length || t > this.left.length && this.right.length === 0 || t < 0 && this.left.length === 0)) if (t < this.left.length) {
      let n = this.left.splice(t, Number.POSITIVE_INFINITY);
      vt(this.right, n.reverse());
    } else {
      let n = this.right.splice(this.left.length + this.right.length - t, Number.POSITIVE_INFINITY);
      vt(this.left, n.reverse());
    }
  }
};
function vt(e, t) {
  let n = 0;
  if (t.length < 1e4) e.push(...t);
  else for (; n < t.length; ) e.push(...t.slice(n, n + 1e4)), n += 1e4;
}
function hn(e) {
  let t = {}, n = -1, r, i, s, o, a, l, u, c = new pn(e);
  for (; ++n < c.length; ) {
    for (; n in t; ) n = t[n];
    if (r = c.get(n), n && r[1].type === "chunkFlow" && c.get(n - 1)[1].type === "listItemPrefix" && (l = r[1]._tokenizer.events, s = 0, s < l.length && l[s][1].type === "lineEndingBlank" && (s += 2), s < l.length && l[s][1].type === "content")) for (; ++s < l.length && l[s][1].type !== "content"; ) l[s][1].type === "chunkText" && (l[s][1]._isInFirstContentOfListItem = true, s++);
    if (r[0] === "enter") r[1].contentType && (Object.assign(t, fc(c, n)), n = t[n], u = true);
    else if (r[1]._container) {
      for (s = n, i = void 0; s--; ) if (o = c.get(s), o[1].type === "lineEnding" || o[1].type === "lineEndingBlank") o[0] === "enter" && (i && (c.get(i)[1].type = "lineEndingBlank"), o[1].type = "lineEnding", i = s);
      else if (!(o[1].type === "linePrefix" || o[1].type === "listItemIndent")) break;
      i && (r[1].end = { ...c.get(i)[1].start }, a = c.slice(i, n), a.unshift(r), c.splice(i, n - i + 1, a));
    }
  }
  return ie(e, 0, Number.POSITIVE_INFINITY, c.slice(0)), !u;
}
function fc(e, t) {
  let n = e.get(t)[1], r = e.get(t)[2], i = t - 1, s = [], o = n._tokenizer;
  o || (o = r.parser[n.contentType](n.start), n._contentTypeTextTrailing && (o._contentTypeTextTrailing = true));
  let a = o.events, l = [], u = {}, c, f, p = -1, h = n, y = 0, g = 0, b = [g];
  for (; h; ) {
    for (; e.get(++i)[1] !== h; ) ;
    s.push(i), h._tokenizer || (c = r.sliceStream(h), h.next || c.push(null), f && o.defineSkip(h.start), h._isInFirstContentOfListItem && (o._gfmTasklistFirstContentOfListItem = true), o.write(c), h._isInFirstContentOfListItem && (o._gfmTasklistFirstContentOfListItem = void 0)), f = h, h = h.next;
  }
  for (h = n; ++p < a.length; ) a[p][0] === "exit" && a[p - 1][0] === "enter" && a[p][1].type === a[p - 1][1].type && a[p][1].start.line !== a[p][1].end.line && (g = p + 1, b.push(g), h._tokenizer = void 0, h.previous = void 0, h = h.next);
  for (o.events = [], h ? (h._tokenizer = void 0, h.previous = void 0) : b.pop(), p = b.length; p--; ) {
    let k = a.slice(b[p], b[p + 1]), q = s.pop();
    l.push([q, q + k.length - 1]), e.splice(q, 2, k);
  }
  for (l.reverse(), p = -1; ++p < l.length; ) u[y + l[p][0]] = y + l[p][1], y += l[p][1] - l[p][0] - 1;
  return u;
}
var Tr = { resolve: hc, tokenize: mc };
var pc = { partial: true, tokenize: dc };
function hc(e) {
  return hn(e), e;
}
function mc(e, t) {
  let n;
  return r;
  function r(a) {
    return e.enter("content"), n = e.enter("chunkContent", { contentType: "content" }), i(a);
  }
  function i(a) {
    return a === null ? s(a) : N(a) ? e.check(pc, o, s)(a) : (e.consume(a), i);
  }
  function s(a) {
    return e.exit("chunkContent"), e.exit("content"), t(a);
  }
  function o(a) {
    return e.consume(a), e.exit("chunkContent"), n.next = e.enter("chunkContent", { contentType: "content", previous: n }), n = n.next, i;
  }
}
function dc(e, t, n) {
  let r = this;
  return i;
  function i(o) {
    return e.exit("chunkContent"), e.enter("lineEnding"), e.consume(o), e.exit("lineEnding"), P(e, s, "linePrefix");
  }
  function s(o) {
    if (o === null || N(o)) return n(o);
    let a = r.events[r.events.length - 1];
    return !r.parser.constructs.disable.null.includes("codeIndented") && a && a[1].type === "linePrefix" && a[2].sliceSerialize(a[1], true).length >= 4 ? t(o) : e.interrupt(r.parser.constructs.flow, n, t)(o);
  }
}
function mn(e, t, n, r, i, s, o, a, l) {
  let u = l || Number.POSITIVE_INFINITY, c = 0;
  return f;
  function f(k) {
    return k === 60 ? (e.enter(r), e.enter(i), e.enter(s), e.consume(k), e.exit(s), p) : k === null || k === 32 || k === 41 || bt(k) ? n(k) : (e.enter(r), e.enter(o), e.enter(a), e.enter("chunkString", { contentType: "string" }), g(k));
  }
  function p(k) {
    return k === 62 ? (e.enter(s), e.consume(k), e.exit(s), e.exit(i), e.exit(r), t) : (e.enter(a), e.enter("chunkString", { contentType: "string" }), h(k));
  }
  function h(k) {
    return k === 62 ? (e.exit("chunkString"), e.exit(a), p(k)) : k === null || k === 60 || N(k) ? n(k) : (e.consume(k), k === 92 ? y : h);
  }
  function y(k) {
    return k === 60 || k === 62 || k === 92 ? (e.consume(k), h) : h(k);
  }
  function g(k) {
    return !c && (k === null || k === 41 || U(k)) ? (e.exit("chunkString"), e.exit(a), e.exit(o), e.exit(r), t(k)) : c < u && k === 40 ? (e.consume(k), c++, g) : k === 41 ? (e.consume(k), c--, g) : k === null || k === 32 || k === 40 || bt(k) ? n(k) : (e.consume(k), k === 92 ? b : g);
  }
  function b(k) {
    return k === 40 || k === 41 || k === 92 ? (e.consume(k), g) : g(k);
  }
}
function dn(e, t, n, r, i, s) {
  let o = this, a = 0, l;
  return u;
  function u(h) {
    return e.enter(r), e.enter(i), e.consume(h), e.exit(i), e.enter(s), c;
  }
  function c(h) {
    return a > 999 || h === null || h === 91 || h === 93 && !l || h === 94 && !a && "_hiddenFootnoteSupport" in o.parser.constructs ? n(h) : h === 93 ? (e.exit(s), e.enter(i), e.consume(h), e.exit(i), e.exit(r), t) : N(h) ? (e.enter("lineEnding"), e.consume(h), e.exit("lineEnding"), c) : (e.enter("chunkString", { contentType: "string" }), f(h));
  }
  function f(h) {
    return h === null || h === 91 || h === 93 || N(h) || a++ > 999 ? (e.exit("chunkString"), c(h)) : (e.consume(h), l || (l = !D(h)), h === 92 ? p : f);
  }
  function p(h) {
    return h === 91 || h === 92 || h === 93 ? (e.consume(h), a++, f) : f(h);
  }
}
function gn(e, t, n, r, i, s) {
  let o;
  return a;
  function a(p) {
    return p === 34 || p === 39 || p === 40 ? (e.enter(r), e.enter(i), e.consume(p), e.exit(i), o = p === 40 ? 41 : p, l) : n(p);
  }
  function l(p) {
    return p === o ? (e.enter(i), e.consume(p), e.exit(i), e.exit(r), t) : (e.enter(s), u(p));
  }
  function u(p) {
    return p === o ? (e.exit(s), l(o)) : p === null ? n(p) : N(p) ? (e.enter("lineEnding"), e.consume(p), e.exit("lineEnding"), P(e, u, "linePrefix")) : (e.enter("chunkString", { contentType: "string" }), c(p));
  }
  function c(p) {
    return p === o || p === null || N(p) ? (e.exit("chunkString"), u(p)) : (e.consume(p), p === 92 ? f : c);
  }
  function f(p) {
    return p === o || p === 92 ? (e.consume(p), c) : c(p);
  }
}
function je(e, t) {
  let n;
  return r;
  function r(i) {
    return N(i) ? (e.enter("lineEnding"), e.consume(i), e.exit("lineEnding"), n = true, r) : D(i) ? P(e, r, n ? "linePrefix" : "lineSuffix")(i) : t(i);
  }
}
var Nr = { name: "definition", tokenize: yc };
var gc = { partial: true, tokenize: bc };
function yc(e, t, n) {
  let r = this, i;
  return s;
  function s(h) {
    return e.enter("definition"), o(h);
  }
  function o(h) {
    return dn.call(r, e, a, n, "definitionLabel", "definitionLabelMarker", "definitionLabelString")(h);
  }
  function a(h) {
    return i = X(r.sliceSerialize(r.events[r.events.length - 1][1]).slice(1, -1)), h === 58 ? (e.enter("definitionMarker"), e.consume(h), e.exit("definitionMarker"), l) : n(h);
  }
  function l(h) {
    return U(h) ? je(e, u)(h) : u(h);
  }
  function u(h) {
    return mn(e, c, n, "definitionDestination", "definitionDestinationLiteral", "definitionDestinationLiteralMarker", "definitionDestinationRaw", "definitionDestinationString")(h);
  }
  function c(h) {
    return e.attempt(gc, f, f)(h);
  }
  function f(h) {
    return D(h) ? P(e, p, "whitespace")(h) : p(h);
  }
  function p(h) {
    return h === null || N(h) ? (e.exit("definition"), r.parser.defined.push(i), t(h)) : n(h);
  }
}
function bc(e, t, n) {
  return r;
  function r(a) {
    return U(a) ? je(e, i)(a) : n(a);
  }
  function i(a) {
    return gn(e, s, n, "definitionTitle", "definitionTitleMarker", "definitionTitleString")(a);
  }
  function s(a) {
    return D(a) ? P(e, o, "whitespace")(a) : o(a);
  }
  function o(a) {
    return a === null || N(a) ? t(a) : n(a);
  }
}
var Cr = { name: "hardBreakEscape", tokenize: kc };
function kc(e, t, n) {
  return r;
  function r(s) {
    return e.enter("hardBreakEscape"), e.consume(s), i;
  }
  function i(s) {
    return N(s) ? (e.exit("hardBreakEscape"), t(s)) : n(s);
  }
}
var Ir = { name: "headingAtx", resolve: wc, tokenize: Sc };
function wc(e, t) {
  let n = e.length - 2, r = 3;
  if (e[r][1].type === "whitespace" && (r += 2), n - 2 > r && e[n][1].type === "whitespace" && (n -= 2), e[n][1].type === "atxHeadingSequence" && (r === n - 1 || n - 4 > r && e[n - 2][1].type === "whitespace") && (n -= r + 1 === n ? 2 : 4), n > r) {
    let i = { type: "atxHeadingText", start: e[r][1].start, end: e[n][1].end }, s = { type: "chunkText", start: e[r][1].start, end: e[n][1].end, contentType: "text" };
    ie(e, r, n - r + 1, [["enter", i, t], ["enter", s, t], ["exit", s, t], ["exit", i, t]]);
  }
  return e;
}
function Sc(e, t, n) {
  let r = 0;
  return i;
  function i(c) {
    return e.enter("atxHeading"), s(c);
  }
  function s(c) {
    return e.enter("atxHeadingSequence"), o(c);
  }
  function o(c) {
    return c === 35 && r++ < 6 ? (e.consume(c), o) : c === null || U(c) ? (e.exit("atxHeadingSequence"), a(c)) : n(c);
  }
  function a(c) {
    return c === 35 ? (e.enter("atxHeadingSequence"), l(c)) : c === null || N(c) ? (e.exit("atxHeading"), t(c)) : D(c) ? P(e, a, "whitespace")(c) : (e.enter("atxHeadingText"), u(c));
  }
  function l(c) {
    return c === 35 ? (e.consume(c), l) : (e.exit("atxHeadingSequence"), a(c));
  }
  function u(c) {
    return c === null || c === 35 || U(c) ? (e.exit("atxHeadingText"), a(c)) : (e.consume(c), u);
  }
}
var ro = ["address", "article", "aside", "base", "basefont", "blockquote", "body", "caption", "center", "col", "colgroup", "dd", "details", "dialog", "dir", "div", "dl", "dt", "fieldset", "figcaption", "figure", "footer", "form", "frame", "frameset", "h1", "h2", "h3", "h4", "h5", "h6", "head", "header", "hr", "html", "iframe", "legend", "li", "link", "main", "menu", "menuitem", "nav", "noframes", "ol", "optgroup", "option", "p", "param", "search", "section", "summary", "table", "tbody", "td", "tfoot", "th", "thead", "title", "tr", "track", "ul"];
var Or = ["pre", "script", "style", "textarea"];
var Dr = { concrete: true, name: "htmlFlow", resolveTo: vc, tokenize: Ec };
var xc = { partial: true, tokenize: qc };
function vc(e) {
  let t = e.length;
  for (; t-- && !(e[t][0] === "enter" && e[t][1].type === "htmlFlow"); ) ;
  return t > 1 && e[t - 2][1].type === "linePrefix" && (e[t][1].start = e[t - 2][1].start, e[t + 1][1].start = e[t - 2][1].start, e.splice(t - 2, 2)), e;
}
function Ec(e, t, n) {
  let r = this, i, s, o, a, l;
  return u;
  function u(d) {
    return c(d);
  }
  function c(d) {
    return e.enter("htmlFlow"), e.enter("htmlFlowData"), e.consume(d), f;
  }
  function f(d) {
    return d === 33 ? (e.consume(d), p) : d === 47 ? (e.consume(d), s = true, g) : d === 63 ? (e.consume(d), i = 3, r.interrupt ? t : m) : ue(d) ? (e.consume(d), o = String.fromCharCode(d), b) : n(d);
  }
  function p(d) {
    return d === 45 ? (e.consume(d), i = 2, h) : d === 91 ? (e.consume(d), i = 5, a = 0, y) : ue(d) ? (e.consume(d), i = 4, r.interrupt ? t : m) : n(d);
  }
  function h(d) {
    return d === 45 ? (e.consume(d), r.interrupt ? t : m) : n(d);
  }
  function y(d) {
    let ae = "CDATA[";
    return d === ae.charCodeAt(a++) ? (e.consume(d), a === ae.length ? r.interrupt ? t : O : y) : n(d);
  }
  function g(d) {
    return ue(d) ? (e.consume(d), o = String.fromCharCode(d), b) : n(d);
  }
  function b(d) {
    if (d === null || d === 47 || d === 62 || U(d)) {
      let ae = d === 47, Qe = o.toLowerCase();
      return !ae && !s && Or.includes(Qe) ? (i = 1, r.interrupt ? t(d) : O(d)) : ro.includes(o.toLowerCase()) ? (i = 6, ae ? (e.consume(d), k) : r.interrupt ? t(d) : O(d)) : (i = 7, r.interrupt && !r.parser.lazy[r.now().line] ? n(d) : s ? q(d) : x(d));
    }
    return d === 45 || te(d) ? (e.consume(d), o += String.fromCharCode(d), b) : n(d);
  }
  function k(d) {
    return d === 62 ? (e.consume(d), r.interrupt ? t : O) : n(d);
  }
  function q(d) {
    return D(d) ? (e.consume(d), q) : R(d);
  }
  function x(d) {
    return d === 47 ? (e.consume(d), R) : d === 58 || d === 95 || ue(d) ? (e.consume(d), A) : D(d) ? (e.consume(d), x) : R(d);
  }
  function A(d) {
    return d === 45 || d === 46 || d === 58 || d === 95 || te(d) ? (e.consume(d), A) : T(d);
  }
  function T(d) {
    return d === 61 ? (e.consume(d), w) : D(d) ? (e.consume(d), T) : x(d);
  }
  function w(d) {
    return d === null || d === 60 || d === 61 || d === 62 || d === 96 ? n(d) : d === 34 || d === 39 ? (e.consume(d), l = d, I) : D(d) ? (e.consume(d), w) : v(d);
  }
  function I(d) {
    return d === l ? (e.consume(d), l = null, F) : d === null || N(d) ? n(d) : (e.consume(d), I);
  }
  function v(d) {
    return d === null || d === 34 || d === 39 || d === 47 || d === 60 || d === 61 || d === 62 || d === 96 || U(d) ? T(d) : (e.consume(d), v);
  }
  function F(d) {
    return d === 47 || d === 62 || D(d) ? x(d) : n(d);
  }
  function R(d) {
    return d === 62 ? (e.consume(d), j) : n(d);
  }
  function j(d) {
    return d === null || N(d) ? O(d) : D(d) ? (e.consume(d), j) : n(d);
  }
  function O(d) {
    return d === 45 && i === 2 ? (e.consume(d), Y) : d === 60 && i === 1 ? (e.consume(d), J) : d === 62 && i === 4 ? (e.consume(d), ce) : d === 63 && i === 3 ? (e.consume(d), m) : d === 93 && i === 5 ? (e.consume(d), ge) : N(d) && (i === 6 || i === 7) ? (e.exit("htmlFlowData"), e.check(xc, Se, C)(d)) : d === null || N(d) ? (e.exit("htmlFlowData"), C(d)) : (e.consume(d), O);
  }
  function C(d) {
    return e.check(St, $, Se)(d);
  }
  function $(d) {
    return e.enter("lineEnding"), e.consume(d), e.exit("lineEnding"), B;
  }
  function B(d) {
    return d === null || N(d) ? C(d) : (e.enter("htmlFlowData"), O(d));
  }
  function Y(d) {
    return d === 45 ? (e.consume(d), m) : O(d);
  }
  function J(d) {
    return d === 47 ? (e.consume(d), o = "", he) : O(d);
  }
  function he(d) {
    if (d === 62) {
      let ae = o.toLowerCase();
      return Or.includes(ae) ? (e.consume(d), ce) : O(d);
    }
    return ue(d) && o.length < 8 ? (e.consume(d), o += String.fromCharCode(d), he) : O(d);
  }
  function ge(d) {
    return d === 93 ? (e.consume(d), m) : O(d);
  }
  function m(d) {
    return d === 62 ? (e.consume(d), ce) : d === 45 && i === 2 ? (e.consume(d), m) : O(d);
  }
  function ce(d) {
    return d === null || N(d) ? (e.exit("htmlFlowData"), Se(d)) : (e.consume(d), ce);
  }
  function Se(d) {
    return e.exit("htmlFlow"), t(d);
  }
}
function qc(e, t, n) {
  return r;
  function r(i) {
    return e.enter("lineEnding"), e.consume(i), e.exit("lineEnding"), e.attempt(be, t, n);
  }
}
var Mr = { name: "htmlText", tokenize: Ac };
function Ac(e, t, n) {
  let r = this, i, s, o;
  return a;
  function a(m) {
    return e.enter("htmlText"), e.enter("htmlTextData"), e.consume(m), l;
  }
  function l(m) {
    return m === 33 ? (e.consume(m), u) : m === 47 ? (e.consume(m), T) : m === 63 ? (e.consume(m), x) : ue(m) ? (e.consume(m), v) : n(m);
  }
  function u(m) {
    return m === 45 ? (e.consume(m), c) : m === 91 ? (e.consume(m), s = 0, y) : ue(m) ? (e.consume(m), q) : n(m);
  }
  function c(m) {
    return m === 45 ? (e.consume(m), h) : n(m);
  }
  function f(m) {
    return m === null ? n(m) : m === 45 ? (e.consume(m), p) : N(m) ? (o = f, J(m)) : (e.consume(m), f);
  }
  function p(m) {
    return m === 45 ? (e.consume(m), h) : f(m);
  }
  function h(m) {
    return m === 62 ? Y(m) : m === 45 ? p(m) : f(m);
  }
  function y(m) {
    let ce = "CDATA[";
    return m === ce.charCodeAt(s++) ? (e.consume(m), s === ce.length ? g : y) : n(m);
  }
  function g(m) {
    return m === null ? n(m) : m === 93 ? (e.consume(m), b) : N(m) ? (o = g, J(m)) : (e.consume(m), g);
  }
  function b(m) {
    return m === 93 ? (e.consume(m), k) : g(m);
  }
  function k(m) {
    return m === 62 ? Y(m) : m === 93 ? (e.consume(m), k) : g(m);
  }
  function q(m) {
    return m === null || m === 62 ? Y(m) : N(m) ? (o = q, J(m)) : (e.consume(m), q);
  }
  function x(m) {
    return m === null ? n(m) : m === 63 ? (e.consume(m), A) : N(m) ? (o = x, J(m)) : (e.consume(m), x);
  }
  function A(m) {
    return m === 62 ? Y(m) : x(m);
  }
  function T(m) {
    return ue(m) ? (e.consume(m), w) : n(m);
  }
  function w(m) {
    return m === 45 || te(m) ? (e.consume(m), w) : I(m);
  }
  function I(m) {
    return N(m) ? (o = I, J(m)) : D(m) ? (e.consume(m), I) : Y(m);
  }
  function v(m) {
    return m === 45 || te(m) ? (e.consume(m), v) : m === 47 || m === 62 || U(m) ? F(m) : n(m);
  }
  function F(m) {
    return m === 47 ? (e.consume(m), Y) : m === 58 || m === 95 || ue(m) ? (e.consume(m), R) : N(m) ? (o = F, J(m)) : D(m) ? (e.consume(m), F) : Y(m);
  }
  function R(m) {
    return m === 45 || m === 46 || m === 58 || m === 95 || te(m) ? (e.consume(m), R) : j(m);
  }
  function j(m) {
    return m === 61 ? (e.consume(m), O) : N(m) ? (o = j, J(m)) : D(m) ? (e.consume(m), j) : F(m);
  }
  function O(m) {
    return m === null || m === 60 || m === 61 || m === 62 || m === 96 ? n(m) : m === 34 || m === 39 ? (e.consume(m), i = m, C) : N(m) ? (o = O, J(m)) : D(m) ? (e.consume(m), O) : (e.consume(m), $);
  }
  function C(m) {
    return m === i ? (e.consume(m), i = void 0, B) : m === null ? n(m) : N(m) ? (o = C, J(m)) : (e.consume(m), C);
  }
  function $(m) {
    return m === null || m === 34 || m === 39 || m === 60 || m === 61 || m === 96 ? n(m) : m === 47 || m === 62 || U(m) ? F(m) : (e.consume(m), $);
  }
  function B(m) {
    return m === 47 || m === 62 || U(m) ? F(m) : n(m);
  }
  function Y(m) {
    return m === 62 ? (e.consume(m), e.exit("htmlTextData"), e.exit("htmlText"), t) : n(m);
  }
  function J(m) {
    return e.exit("htmlTextData"), e.enter("lineEnding"), e.consume(m), e.exit("lineEnding"), he;
  }
  function he(m) {
    return D(m) ? P(e, ge, "linePrefix", r.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(m) : ge(m);
  }
  function ge(m) {
    return e.enter("htmlTextData"), o(m);
  }
}
var Ve = { name: "labelEnd", resolveAll: Cc, resolveTo: Ic, tokenize: Oc };
var Lc = { tokenize: Dc };
var Tc = { tokenize: Mc };
var Nc = { tokenize: Pc };
function Cc(e) {
  let t = -1, n = [];
  for (; ++t < e.length; ) {
    let r = e[t][1];
    if (n.push(e[t]), r.type === "labelImage" || r.type === "labelLink" || r.type === "labelEnd") {
      let i = r.type === "labelImage" ? 4 : 2;
      r.type = "data", t += i;
    }
  }
  return e.length !== n.length && ie(e, 0, e.length, n), e;
}
function Ic(e, t) {
  let n = e.length, r = 0, i, s, o;
  for (; n--; ) {
    let c = e[n][1];
    if (i) {
      if (c.type === "link" || c.type === "labelLink" && c._inactive) break;
      e[n][0] === "enter" && c.type === "labelLink" && (c._inactive = true);
    } else if (s) {
      if (e[n][0] === "enter" && (c.type === "labelImage" || c.type === "labelLink") && !c._balanced && (i = n, c.type !== "labelLink")) {
        r = 2;
        break;
      }
    } else c.type === "labelEnd" && (s = n);
  }
  let a = { type: e[i][1].type === "labelLink" ? "link" : "image", start: { ...e[i][1].start }, end: { ...e[e.length - 1][1].end } }, l = { type: "label", start: { ...e[i][1].start }, end: { ...e[s][1].end } }, u = { type: "labelText", start: { ...e[i + r + 2][1].end }, end: { ...e[s - 2][1].start } };
  return o = [["enter", a, t], ["enter", l, t]], o = ee(o, e.slice(i + 1, i + r + 3)), o = ee(o, [["enter", u, t]]), o = ee(o, tt(t.parser.constructs.insideSpan.null, e.slice(i + r + 4, s - 3), t)), o = ee(o, [["exit", u, t], e[s - 2], e[s - 1], ["exit", l, t]]), o = ee(o, e.slice(s + 1)), o = ee(o, [["exit", a, t]]), ie(e, i, e.length, o), e;
}
function Oc(e, t, n) {
  let r = this, i = r._labelStarts, s, o;
  if (i) {
    for (; i.length > 0 && i[i.length - 1]._balanced; ) i.pop();
    s = i[i.length - 1];
  }
  return a;
  function a(p) {
    return s ? s._inactive ? f(p) : (o = r.parser.defined.includes(X(r.sliceSerialize({ start: s.end, end: r.now() }))), e.enter("labelEnd"), e.enter("labelMarker"), e.consume(p), e.exit("labelMarker"), e.exit("labelEnd"), l) : n(p);
  }
  function l(p) {
    return p === 40 ? e.attempt(Lc, c, o ? c : f)(p) : p === 91 ? e.attempt(Tc, c, o ? u : f)(p) : o ? c(p) : f(p);
  }
  function u(p) {
    return e.attempt(Nc, c, f)(p);
  }
  function c(p) {
    return i.pop(), t(p);
  }
  function f(p) {
    return s._balanced = true, n(p);
  }
}
function Dc(e, t, n) {
  return r;
  function r(f) {
    return e.enter("resource"), e.enter("resourceMarker"), e.consume(f), e.exit("resourceMarker"), i;
  }
  function i(f) {
    return U(f) ? je(e, s)(f) : s(f);
  }
  function s(f) {
    return f === 41 ? c(f) : mn(e, o, a, "resourceDestination", "resourceDestinationLiteral", "resourceDestinationLiteralMarker", "resourceDestinationRaw", "resourceDestinationString", 32)(f);
  }
  function o(f) {
    return U(f) ? je(e, l)(f) : c(f);
  }
  function a(f) {
    return n(f);
  }
  function l(f) {
    return f === 34 || f === 39 || f === 40 ? gn(e, u, n, "resourceTitle", "resourceTitleMarker", "resourceTitleString")(f) : c(f);
  }
  function u(f) {
    return U(f) ? je(e, c)(f) : c(f);
  }
  function c(f) {
    return f === 41 ? (e.enter("resourceMarker"), e.consume(f), e.exit("resourceMarker"), e.exit("resource"), t) : n(f);
  }
}
function Mc(e, t, n) {
  let r = this;
  return i;
  function i(a) {
    return dn.call(r, e, s, o, "reference", "referenceMarker", "referenceString")(a);
  }
  function s(a) {
    return r.parser.defined.includes(X(r.sliceSerialize(r.events[r.events.length - 1][1]).slice(1, -1))) ? t(a) : n(a);
  }
  function o(a) {
    return n(a);
  }
}
function Pc(e, t, n) {
  return r;
  function r(s) {
    return e.enter("reference"), e.enter("referenceMarker"), e.consume(s), e.exit("referenceMarker"), i;
  }
  function i(s) {
    return s === 93 ? (e.enter("referenceMarker"), e.consume(s), e.exit("referenceMarker"), e.exit("reference"), t) : n(s);
  }
}
var Pr = { name: "labelStartImage", resolveAll: Ve.resolveAll, tokenize: Fc };
function Fc(e, t, n) {
  let r = this, i;
  return s;
  function s(l) {
    return e.enter("labelImage"), e.enter("labelImageMarker"), e.consume(l), e.exit("labelImageMarker"), o;
  }
  function o(l) {
    return l === 91 ? (e.enter("labelMarker"), e.consume(l), e.exit("labelMarker"), i = e.exit("labelImage"), a) : n(l);
  }
  function a(l) {
    return l === 94 && "_hiddenFootnoteSupport" in r.parser.constructs ? n(l) : (r._labelStarts = r._labelStarts || [], r._labelStarts.push(i), t(l));
  }
}
var Fr = { name: "labelStartLink", resolveAll: Ve.resolveAll, tokenize: _c };
function _c(e, t, n) {
  let r = this, i;
  return s;
  function s(a) {
    return e.enter("labelLink"), e.enter("labelMarker"), e.consume(a), e.exit("labelMarker"), i = e.exit("labelLink"), o;
  }
  function o(a) {
    return a === 94 && "_hiddenFootnoteSupport" in r.parser.constructs ? n(a) : (r._labelStarts = r._labelStarts || [], r._labelStarts.push(i), t(a));
  }
}
var Et = { name: "lineEnding", tokenize: Bc };
function Bc(e, t) {
  return n;
  function n(r) {
    return e.enter("lineEnding"), e.consume(r), e.exit("lineEnding"), P(e, t, "linePrefix");
  }
}
var Ue = { name: "thematicBreak", tokenize: Rc };
function Rc(e, t, n) {
  let r = 0, i;
  return s;
  function s(u) {
    return e.enter("thematicBreak"), o(u);
  }
  function o(u) {
    return i = u, a(u);
  }
  function a(u) {
    return u === i ? (e.enter("thematicBreakSequence"), l(u)) : r >= 3 && (u === null || N(u)) ? (e.exit("thematicBreak"), t(u)) : n(u);
  }
  function l(u) {
    return u === i ? (e.consume(u), r++, l) : (e.exit("thematicBreakSequence"), D(u) ? P(e, a, "whitespace")(u) : a(u));
  }
}
var Z = { continuation: { tokenize: Vc }, exit: Kc, name: "list", tokenize: jc };
var $c = { partial: true, tokenize: Yc };
var zc = { partial: true, tokenize: Uc };
function jc(e, t, n) {
  let r = this, i = r.events[r.events.length - 1], s = i && i[1].type === "linePrefix" ? i[2].sliceSerialize(i[1], true).length : 0, o = 0;
  return a;
  function a(h) {
    let y = r.containerState.type || (h === 42 || h === 43 || h === 45 ? "listUnordered" : "listOrdered");
    if (y === "listUnordered" ? !r.containerState.marker || h === r.containerState.marker : kt(h)) {
      if (r.containerState.type || (r.containerState.type = y, e.enter(y, { _container: true })), y === "listUnordered") return e.enter("listItemPrefix"), h === 42 || h === 45 ? e.check(Ue, n, u)(h) : u(h);
      if (!r.interrupt || h === 49) return e.enter("listItemPrefix"), e.enter("listItemValue"), l(h);
    }
    return n(h);
  }
  function l(h) {
    return kt(h) && ++o < 10 ? (e.consume(h), l) : (!r.interrupt || o < 2) && (r.containerState.marker ? h === r.containerState.marker : h === 41 || h === 46) ? (e.exit("listItemValue"), u(h)) : n(h);
  }
  function u(h) {
    return e.enter("listItemMarker"), e.consume(h), e.exit("listItemMarker"), r.containerState.marker = r.containerState.marker || h, e.check(be, r.interrupt ? n : c, e.attempt($c, p, f));
  }
  function c(h) {
    return r.containerState.initialBlankLine = true, s++, p(h);
  }
  function f(h) {
    return D(h) ? (e.enter("listItemPrefixWhitespace"), e.consume(h), e.exit("listItemPrefixWhitespace"), p) : n(h);
  }
  function p(h) {
    return r.containerState.size = s + r.sliceSerialize(e.exit("listItemPrefix"), true).length, t(h);
  }
}
function Vc(e, t, n) {
  let r = this;
  return r.containerState._closeFlow = void 0, e.check(be, i, s);
  function i(a) {
    return r.containerState.furtherBlankLines = r.containerState.furtherBlankLines || r.containerState.initialBlankLine, P(e, t, "listItemIndent", r.containerState.size + 1)(a);
  }
  function s(a) {
    return r.containerState.furtherBlankLines || !D(a) ? (r.containerState.furtherBlankLines = void 0, r.containerState.initialBlankLine = void 0, o(a)) : (r.containerState.furtherBlankLines = void 0, r.containerState.initialBlankLine = void 0, e.attempt(zc, t, o)(a));
  }
  function o(a) {
    return r.containerState._closeFlow = true, r.interrupt = void 0, P(e, e.attempt(Z, t, n), "linePrefix", r.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(a);
  }
}
function Uc(e, t, n) {
  let r = this;
  return P(e, i, "listItemIndent", r.containerState.size + 1);
  function i(s) {
    let o = r.events[r.events.length - 1];
    return o && o[1].type === "listItemIndent" && o[2].sliceSerialize(o[1], true).length === r.containerState.size ? t(s) : n(s);
  }
}
function Kc(e) {
  e.exit(this.containerState.type);
}
function Yc(e, t, n) {
  let r = this;
  return P(e, i, "listItemPrefixWhitespace", r.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 5);
  function i(s) {
    let o = r.events[r.events.length - 1];
    return !D(s) && o && o[1].type === "listItemPrefixWhitespace" ? t(s) : n(s);
  }
}
var yn = { name: "setextUnderline", resolveTo: Hc, tokenize: Jc };
function Hc(e, t) {
  let n = new Ee(), r = e.length, i, s, o;
  for (; r--; ) if (e[r][0] === "enter") {
    if (e[r][1].type === "content") {
      i = r;
      break;
    }
    e[r][1].type === "paragraph" && (s = r);
  } else e[r][1].type === "content" && n.add(r, 1, []), !o && e[r][1].type === "definition" && (o = r);
  let a = { type: "setextHeading", start: { ...e[i][1].start }, end: { ...e[e.length - 1][1].end } };
  return e[s][1].type = "setextHeadingText", o ? (n.add(s, 0, [["enter", a, t]]), n.add(o + 1, 0, [["exit", e[i][1], t]]), e[i][1].end = { ...e[o][1].end }) : e[i][1] = a, n.add(e.length, 0, [["exit", a, t]]), n.consume(e), e;
}
function Jc(e, t, n) {
  let r = this, i;
  return s;
  function s(u) {
    let c = r.events.length, f;
    for (; c--; ) if (r.events[c][1].type !== "lineEnding" && r.events[c][1].type !== "linePrefix" && r.events[c][1].type !== "content") {
      f = r.events[c][1].type === "paragraph";
      break;
    }
    return !r.parser.lazy[r.now().line] && (r.interrupt || f) ? (e.enter("setextHeadingLine"), i = u, o(u)) : n(u);
  }
  function o(u) {
    return e.enter("setextHeadingLineSequence"), a(u);
  }
  function a(u) {
    return u === i ? (e.consume(u), a) : (e.exit("setextHeadingLineSequence"), D(u) ? P(e, l, "lineSuffix")(u) : l(u));
  }
  function l(u) {
    return u === null || N(u) ? (e.exit("setextHeadingLine"), t(u)) : n(u);
  }
}
var io = { tokenize: Gc };
function Gc(e) {
  let t = this, n = e.attempt(be, r, e.attempt(this.parser.constructs.flowInitial, i, P(e, e.attempt(this.parser.constructs.flow, i, e.attempt(Tr, i)), "linePrefix")));
  return n;
  function r(s) {
    if (s === null) {
      e.consume(s);
      return;
    }
    return e.enter("lineEndingBlank"), e.consume(s), e.exit("lineEndingBlank"), t.currentConstruct = void 0, n;
  }
  function i(s) {
    if (s === null) {
      e.consume(s);
      return;
    }
    return e.enter("lineEnding"), e.consume(s), e.exit("lineEnding"), t.currentConstruct = void 0, n;
  }
}
var so = { resolveAll: uo() };
var oo = lo("string");
var ao = lo("text");
function lo(e) {
  return { resolveAll: uo(e === "text" ? Wc : void 0), tokenize: t };
  function t(n) {
    let r = this, i = this.parser.constructs[e], s = n.attempt(i, o, a);
    return o;
    function o(c) {
      return u(c) ? s(c) : a(c);
    }
    function a(c) {
      if (c === null) {
        n.consume(c);
        return;
      }
      return n.enter("data"), n.consume(c), l;
    }
    function l(c) {
      return u(c) ? (n.exit("data"), s(c)) : (n.consume(c), l);
    }
    function u(c) {
      if (c === null) return true;
      let f = i[c], p = -1;
      if (f) for (; ++p < f.length; ) {
        let h = f[p];
        if (!h.previous || h.previous.call(r, r.previous)) return true;
      }
      return false;
    }
  }
}
function uo(e) {
  return t;
  function t(n, r) {
    let i = -1, s;
    for (; ++i <= n.length; ) s === void 0 ? n[i] && n[i][1].type === "data" && (s = i, i++) : (!n[i] || n[i][1].type !== "data") && (i !== s + 2 && (n[s][1].end = n[i - 1][1].end, n.splice(s + 2, i - s - 2), i = s + 2), s = void 0);
    return e ? e(n, r) : n;
  }
}
function Wc(e, t) {
  let n = new Ee(), r = 0;
  for (; ++r <= e.length; ) if ((r === e.length || e[r][1].type === "lineEnding") && e[r - 1][1].type === "data") {
    let i = e[r - 1][1], s = t.sliceStream(i), o = s.length, a = -1, l = 0, u;
    for (; o--; ) {
      let c = s[o];
      if (typeof c == "string") {
        for (a = c.length; c.charCodeAt(a - 1) === 32; ) l++, a--;
        if (a) break;
        a = -1;
      } else if (c === -2) u = true, l++;
      else if (c !== -1) {
        o++;
        break;
      }
    }
    if (t._contentTypeTextTrailing && r === e.length && (l = 0), l) {
      let c = { type: r === e.length || u || l < 2 ? "lineSuffix" : "hardBreakTrailing", start: { _bufferIndex: o ? a : i.start._bufferIndex + a, _index: i.start._index + o, line: i.end.line, column: i.end.column - l, offset: i.end.offset - l }, end: { ...i.end } };
      i.end = { ...c.start }, i.start.offset === i.end.offset ? Object.assign(i, c) : n.add(r, 0, [["enter", c, t], ["exit", c, t]]);
    }
    r++;
  }
  return n.consume(e), e;
}
var _r = {};
Bu(_r, { attentionMarkers: () => sf, contentInitial: () => Xc, disable: () => of, document: () => Qc, flow: () => ef, flowInitial: () => Zc, insideSpan: () => rf, string: () => tf, text: () => nf });
var Qc = { 42: Z, 43: Z, 45: Z, 48: Z, 49: Z, 50: Z, 51: Z, 52: Z, 53: Z, 54: Z, 55: Z, 56: Z, 57: Z, 62: ln };
var Xc = { 91: Nr };
var Zc = { [-2]: xt, [-1]: xt, 32: xt };
var ef = { 35: Ir, 42: Ue, 45: [yn, Ue], 60: Dr, 61: yn, 95: Ue, 96: fn, 126: fn };
var tf = { 38: cn, 92: un };
var nf = { [-5]: Et, [-4]: Et, [-3]: Et, 33: Pr, 38: cn, 42: wt, 60: [Ar, Mr], 91: Fr, 92: [Cr, un], 93: Ve, 95: wt, 96: Lr };
var rf = { null: [wt, so] };
var sf = { null: [42, 95] };
var of = { null: [] };
function co(e, t, n) {
  let r = { _bufferIndex: -1, _index: 0, line: n && n.line || 1, column: n && n.column || 1, offset: n && n.offset || 0 }, i = {}, s = [], o = [], a = [], l = true, u = { attempt: F(I), check: F(v), consume: A, enter: T, exit: w, interrupt: F(v, { interrupt: true }) }, c = { code: null, containerState: {}, defineSkip: k, events: [], now: b, parser: e, previous: null, sliceSerialize: y, sliceStream: g, write: h }, f = t.tokenize.call(c, u), p;
  return t.resolveAll && s.push(t), c;
  function h(C) {
    return o = ee(o, C), q(), o[o.length - 1] !== null ? [] : (R(t, 0), c.events = tt(s, c.events, c), c.events);
  }
  function y(C, $) {
    return lf(g(C), $);
  }
  function g(C) {
    return af(o, C);
  }
  function b() {
    let { _bufferIndex: C, _index: $, line: B, column: Y, offset: J } = r;
    return { _bufferIndex: C, _index: $, line: B, column: Y, offset: J };
  }
  function k(C) {
    i[C.line] = C.column, O();
  }
  function q() {
    for (; r._index < o.length; ) {
      let C = o[r._index];
      if (typeof C == "string") {
        let $ = r._index;
        for (r._bufferIndex < 0 && (r._bufferIndex = 0); r._index === $ && r._bufferIndex < C.length; ) x(C.charCodeAt(r._bufferIndex));
      } else x(C);
    }
  }
  function x(C) {
    l = void 0, p = C, f = f(C);
  }
  function A(C) {
    N(C) ? (r.line++, r.column = 1, r.offset += C === -3 ? 2 : 1, O()) : C !== -1 && (r.column++, r.offset++), r._bufferIndex < 0 ? r._index++ : (r._bufferIndex++, r._bufferIndex === o[r._index].length && (r._bufferIndex = -1, r._index++)), c.previous = C, l = true;
  }
  function T(C, $) {
    let B = $ || {};
    return B.type = C, B.start = b(), c.events.push(["enter", B, c]), a.push(B), B;
  }
  function w(C) {
    let $ = a.pop();
    return $.end = b(), c.events.push(["exit", $, c]), $;
  }
  function I(C, $) {
    R(C, $.from);
  }
  function v(C, $) {
    $.restore();
  }
  function F(C, $) {
    return B;
    function B(Y, J, he) {
      let ge, m, ce, Se;
      return Array.isArray(Y) ? ae(Y) : "tokenize" in Y ? ae([Y]) : d(Y);
      function d(W) {
        return mt;
        function mt(xe) {
          let Xe = xe !== null && W[xe], ze = xe !== null && W.null, kr = [...Array.isArray(Xe) ? Xe : Xe ? [Xe] : [], ...Array.isArray(ze) ? ze : ze ? [ze] : []];
          return ae(kr)(xe);
        }
      }
      function ae(W) {
        return ge = W, m = 0, W.length === 0 ? he : Qe(W[m]);
      }
      function Qe(W) {
        return mt;
        function mt(xe) {
          return Se = j(), ce = W, W.partial || (c.currentConstruct = W), W.name && c.parser.constructs.disable.null.includes(W.name) ? sn(xe) : W.tokenize.call($ ? Object.assign(Object.create(c), $) : c, u, rn, sn)(xe);
        }
      }
      function rn(W) {
        return l = true, C(ce, Se), J;
      }
      function sn(W) {
        return l = true, Se.restore(), ++m < ge.length ? Qe(ge[m]) : he;
      }
    }
  }
  function R(C, $) {
    C.resolveAll && !s.includes(C) && s.push(C), C.resolve && ie(c.events, $, c.events.length - $, C.resolve(c.events.slice($), c)), C.resolveTo && (c.events = C.resolveTo(c.events, c));
  }
  function j() {
    let C = b(), $ = c.previous, B = c.currentConstruct, Y = c.events.length, J = Array.from(a);
    return { from: Y, restore: he };
    function he() {
      r = C, c.previous = $, c.currentConstruct = B, c.events.length = Y, a = J, O();
    }
  }
  function O() {
    r.line in i && r.column < 2 && (r.column = i[r.line], r.offset += i[r.line] - 1);
  }
}
function af(e, t) {
  let n = t.start._index, r = t.start._bufferIndex, i = t.end._index, s = t.end._bufferIndex, o;
  if (n === i) o = [e[n].slice(r, s)];
  else {
    if (o = e.slice(n, i), r > -1) {
      let a = o[0];
      typeof a == "string" ? o[0] = a.slice(r) : o.shift();
    }
    s > 0 && o.push(e[i].slice(0, s));
  }
  return o;
}
function lf(e, t) {
  let n = -1, r = [], i;
  for (; ++n < e.length; ) {
    let s = e[n], o;
    if (typeof s == "string") o = s;
    else switch (s) {
      case -5: {
        o = "\r";
        break;
      }
      case -4: {
        o = `
`;
        break;
      }
      case -3: {
        o = `\r
`;
        break;
      }
      case -2: {
        o = t ? " " : "	";
        break;
      }
      case -1: {
        if (!t && i) continue;
        o = " ";
        break;
      }
      default:
        o = String.fromCharCode(s);
    }
    i = s === -2, r.push(o);
  }
  return r.join("");
}
function Br(e) {
  let r = { constructs: Ys([_r, ...(e || {}).extensions || []]), content: i(Xs), defined: [], document: i(to), flow: i(io), lazy: {}, string: i(oo), text: i(ao) };
  return r;
  function i(s) {
    return o;
    function o(a) {
      return co(r, s, a);
    }
  }
}
function Rr(e) {
  for (; !hn(e); ) ;
  return e;
}
var fo = /[\0\t\n\r]/g;
function $r() {
  let e = 1, t = "", n = true, r;
  return i;
  function i(s, o, a) {
    s = t + (typeof s == "string" ? s.toString() : new TextDecoder(o || void 0).decode(s));
    let l = [], u = 0;
    for (t = "", n && (s.charCodeAt(0) === 65279 && u++, n = void 0); u < s.length; ) {
      fo.lastIndex = u;
      let c = fo.exec(s), f = c && c.index !== void 0 ? c.index : s.length, p = s.charCodeAt(f);
      if (!c) {
        t = s.slice(u);
        break;
      }
      if (p === 10 && u === f && r) l.push(-3), r = void 0;
      else switch (r && (l.push(-5), r = void 0), u < f && (l.push(s.slice(u, f)), e += f - u), p) {
        case 0: {
          l.push(65533), e++;
          break;
        }
        case 9: {
          let h = Math.ceil(e / 4) * 4;
          for (l.push(-2); e++ < h; ) l.push(-1);
          break;
        }
        case 10: {
          l.push(-4), e = 1;
          break;
        }
        default:
          r = true, e = 1;
      }
      u = f + 1;
    }
    return a && (r && l.push(-5), t && l.push(t), l.push(null)), l;
  }
}
var uf = /\\([!-/:-@[-`{-~])|&(#(?:\d{1,7}|x[\da-f]{1,6})|[\da-z]{1,31});/gi;
function po(e) {
  return e.replace(uf, cf);
}
function cf(e, t, n) {
  if (t) return t;
  if (n.charCodeAt(0) === 35) {
    let i = n.charCodeAt(1), s = i === 120 || i === 88;
    return an(n.slice(s ? 2 : 1), s ? 16 : 10);
  }
  return et(n) || e;
}
function nt(e) {
  return !e || typeof e != "object" ? "" : "position" in e || "type" in e ? ho(e.position) : "start" in e || "end" in e ? ho(e) : "line" in e || "column" in e ? zr(e) : "";
}
function zr(e) {
  return mo(e && e.line) + ":" + mo(e && e.column);
}
function ho(e) {
  return zr(e && e.start) + "-" + zr(e && e.end);
}
function mo(e) {
  return e && typeof e == "number" ? e : 1;
}
var yo = {}.hasOwnProperty;
function jr(e, t, n) {
  return t && typeof t == "object" && (n = t, t = void 0), ff(n)(Rr(Br(n).document().write($r()(e, t, true))));
}
function ff(e) {
  let t = { afterExit: [], beforeEnter: [], transforms: [], canContainEols: ["emphasis", "fragment", "heading", "paragraph", "strong"], enter: { autolink: o(Rs), autolinkProtocol: R, autolinkEmail: R, atxHeading: o(Fs), blockQuote: o(Xe), characterEscape: R, characterReference: R, codeFenced: o(ze), codeFencedFenceInfo: a, codeFencedFenceMeta: a, codeIndented: o(ze, a), codeText: o(kr, a), codeTextData: R, data: R, codeFlowValue: R, definition: o(qu), definitionDestinationString: a, definitionLabelString: a, definitionTitleString: a, emphasis: o(Au), hardBreakEscape: o(_s), hardBreakTrailing: o(_s), htmlFlow: o(Bs, a), htmlFlowData: R, htmlText: o(Bs, a), htmlTextData: R, image: o(Lu), label: a, link: o(Rs), listItem: o(Tu), listItemValue: h, listOrdered: o($s, p), listUnordered: o($s), paragraph: o(Nu), reference: ae, referenceString: a, resourceDestinationString: a, resourceTitleString: a, setextHeading: o(Fs), strong: o(Cu), thematicBreak: o(Ou) }, exit: { atxHeading: u(), atxHeadingSequence: w, autolink: u(), autolinkEmail: xe, autolinkProtocol: mt, blockQuote: u(), characterEscapeValue: j, characterReferenceMarkerHexadecimal: rn, characterReferenceMarkerNumeric: rn, characterReferenceValue: sn, characterReference: W, codeFenced: u(k), codeFencedFence: b, codeFencedFenceInfo: y, codeFencedFenceMeta: g, codeFlowValue: j, codeIndented: u(q), codeText: u(Y), codeTextData: j, data: j, definition: u(), definitionDestinationString: T, definitionLabelString: x, definitionTitleString: A, emphasis: u(), hardBreakEscape: u(C), hardBreakTrailing: u(C), htmlFlow: u($), htmlFlowData: j, htmlText: u(B), htmlTextData: j, image: u(he), label: m, labelText: ge, lineEnding: O, link: u(J), listItem: u(), listOrdered: u(), listUnordered: u(), paragraph: u(), referenceString: Qe, resourceDestinationString: ce, resourceTitleString: Se, resource: d, setextHeading: u(F), setextHeadingLineSequence: v, setextHeadingText: I, strong: u(), thematicBreak: u() } };
  bo(t, (e || {}).mdastExtensions || []);
  let n = {};
  return r;
  function r(S) {
    let E = { type: "root", children: [], position: void 0 }, M = { stack: [E], tokenStack: [], config: t, enter: l, exit: c, buffer: a, resume: f, data: n }, _ = [], ne = [], K = -1;
    for (; ++K < S.length; ) if (ne.push(S[K]), S[K][1].type === "listOrdered" || S[K][1].type === "listUnordered") if (S[K][0] === "enter") _.push(ne.length - 1);
    else {
      let re = _.pop();
      s(ne, re);
    }
    for (S = ne, K = -1; ++K < S.length; ) {
      let re = t[S[K][0]];
      S[K][0] === "enter" && t.beforeEnter.length > 0 && i(t.beforeEnter, { ...M, sliceSerialize: S[K][2].sliceSerialize }, S[K][1]), yo.call(re, S[K][1].type) && re[S[K][1].type].call({ ...M, sliceSerialize: S[K][2].sliceSerialize }, S[K][1]), S[K][0] === "exit" && t.afterExit.length > 0 && i(t.afterExit, { ...M, sliceSerialize: S[K][2].sliceSerialize }, S[K][1]);
    }
    if (M.tokenStack.length > 0) {
      let re = M.tokenStack[M.tokenStack.length - 1];
      (re[1] || go).call(M, void 0, re[0]);
    }
    for (E.position = { start: Ce(S.length > 0 ? S[0][1].start : { line: 1, column: 1, offset: 0 }), end: Ce(S.length > 0 ? S[S.length - 2][1].end : { line: 1, column: 1, offset: 0 }) }, K = -1; ++K < t.transforms.length; ) E = t.transforms[K](E) || E;
    return E;
  }
  function i(S, E, M) {
    let _ = -1;
    for (; ++_ < S.length; ) S[_].call(E, M);
  }
  function s(S, E) {
    let M = S.length - 1, _ = E - 1, ne = -1, K = false, re, ye, dt, gt, yt = [];
    for (; ++_ <= M; ) {
      let le = S[_];
      switch (le[1].type) {
        case "listUnordered":
        case "listOrdered":
        case "blockQuote": {
          le[0] === "enter" ? ne++ : ne--, gt = void 0;
          break;
        }
        case "lineEndingBlank": {
          le[0] === "enter" && (re && !gt && !ne && !dt && (dt = _), gt = void 0);
          break;
        }
        case "linePrefix":
        case "listItemValue":
        case "listItemMarker":
        case "listItemPrefix":
        case "listItemPrefixWhitespace":
          break;
        default:
          gt = void 0;
      }
      if (!ne && le[0] === "enter" && le[1].type === "listItemPrefix" || ne === -1 && le[0] === "exit" && (le[1].type === "listUnordered" || le[1].type === "listOrdered")) {
        if (re) {
          let Ze = _;
          for (ye = void 0; Ze--; ) {
            let ve = S[Ze];
            if (ve[1].type === "lineEnding" || ve[1].type === "lineEndingBlank") {
              if (ve[0] === "exit") continue;
              ye && (S[ye][1].type = "lineEndingBlank", K = true), ve[1].type = "lineEnding", ye = Ze;
            } else if (!(ve[1].type === "linePrefix" || ve[1].type === "blockQuotePrefix" || ve[1].type === "blockQuotePrefixWhitespace" || ve[1].type === "blockQuoteMarker" || ve[1].type === "listItemIndent")) break;
          }
          dt && (!ye || dt < ye) && (re._spread = true), re.end = Object.assign({}, ye ? S[ye][1].start : le[1].end), yt.push({ at: ye || _, event: ["exit", re, le[2]] });
        }
        if (le[1].type === "listItemPrefix") {
          let Ze = { type: "listItem", _spread: false, start: Object.assign({}, le[1].start), end: void 0 };
          re = Ze, yt.push({ at: _, event: ["enter", Ze, le[2]] }), dt = void 0, gt = true;
        }
      }
    }
    let zs = S.splice(E), wr = 0;
    for (_ = -1; ++_ < zs.length; ) {
      for (; wr < yt.length && yt[wr].at === E + _; ) S.push(yt[wr++].event);
      S.push(zs[_]);
    }
    S[E][1]._spread = K;
  }
  function o(S, E) {
    return M;
    function M(_) {
      l.call(this, S(_), _), E && E.call(this, _);
    }
  }
  function a() {
    this.stack.push({ type: "fragment", children: [] });
  }
  function l(S, E, M) {
    this.stack[this.stack.length - 1].children.push(S), this.stack.push(S), this.tokenStack.push([E, M || void 0]), S.position = { start: Ce(E.start), end: void 0 };
  }
  function u(S) {
    return E;
    function E(M) {
      S && S.call(this, M), c.call(this, M);
    }
  }
  function c(S, E) {
    let M = this.stack.pop(), _ = this.tokenStack.pop();
    if (!_) throw new Error("Cannot close `" + S.type + "` (" + nt({ start: S.start, end: S.end }) + "): it\u2019s not open");
    _[0].type !== S.type && (E ? E.call(this, S, _[0]) : (_[1] || go).call(this, S, _[0])), M.position.end = Ce(S.end);
  }
  function f() {
    return xr(this.stack.pop());
  }
  function p() {
    this.data.expectingFirstListItemValue = true;
  }
  function h(S) {
    if (this.data.expectingFirstListItemValue) {
      let E = this.stack[this.stack.length - 2];
      E.start = Number.parseInt(this.sliceSerialize(S), 10), this.data.expectingFirstListItemValue = void 0;
    }
  }
  function y() {
    let S = this.resume(), E = this.stack[this.stack.length - 1];
    E.lang = S;
  }
  function g() {
    let S = this.resume(), E = this.stack[this.stack.length - 1];
    E.meta = S;
  }
  function b() {
    this.data.flowCodeInside || (this.buffer(), this.data.flowCodeInside = true);
  }
  function k() {
    let S = this.resume(), E = this.stack[this.stack.length - 1];
    E.value = S.replace(/^(\r?\n|\r)|(\r?\n|\r)$/g, ""), this.data.flowCodeInside = void 0;
  }
  function q() {
    let S = this.resume(), E = this.stack[this.stack.length - 1];
    E.value = S.replace(/(\r?\n|\r)$/g, "");
  }
  function x(S) {
    let E = this.resume(), M = this.stack[this.stack.length - 1];
    M.label = E, M.identifier = X(this.sliceSerialize(S)).toLowerCase();
  }
  function A() {
    let S = this.resume(), E = this.stack[this.stack.length - 1];
    E.title = S;
  }
  function T() {
    let S = this.resume(), E = this.stack[this.stack.length - 1];
    E.url = S;
  }
  function w(S) {
    let E = this.stack[this.stack.length - 1];
    if (!E.depth) {
      let M = this.sliceSerialize(S).length;
      E.depth = M;
    }
  }
  function I() {
    this.data.setextHeadingSlurpLineEnding = true;
  }
  function v(S) {
    let E = this.stack[this.stack.length - 1];
    E.depth = this.sliceSerialize(S).codePointAt(0) === 61 ? 1 : 2;
  }
  function F() {
    this.data.setextHeadingSlurpLineEnding = void 0;
  }
  function R(S) {
    let M = this.stack[this.stack.length - 1].children, _ = M[M.length - 1];
    (!_ || _.type !== "text") && (_ = Iu(), _.position = { start: Ce(S.start), end: void 0 }, M.push(_)), this.stack.push(_);
  }
  function j(S) {
    let E = this.stack.pop();
    E.value += this.sliceSerialize(S), E.position.end = Ce(S.end);
  }
  function O(S) {
    let E = this.stack[this.stack.length - 1];
    if (this.data.atHardBreak) {
      let M = E.children[E.children.length - 1];
      M.position.end = Ce(S.end), this.data.atHardBreak = void 0;
      return;
    }
    !this.data.setextHeadingSlurpLineEnding && t.canContainEols.includes(E.type) && (R.call(this, S), j.call(this, S));
  }
  function C() {
    this.data.atHardBreak = true;
  }
  function $() {
    let S = this.resume(), E = this.stack[this.stack.length - 1];
    E.value = S;
  }
  function B() {
    let S = this.resume(), E = this.stack[this.stack.length - 1];
    E.value = S;
  }
  function Y() {
    let S = this.resume(), E = this.stack[this.stack.length - 1];
    E.value = S;
  }
  function J() {
    let S = this.stack[this.stack.length - 1];
    if (this.data.inReference) {
      let E = this.data.referenceType || "shortcut";
      S.type += "Reference", S.referenceType = E, delete S.url, delete S.title;
    } else delete S.identifier, delete S.label;
    this.data.referenceType = void 0;
  }
  function he() {
    let S = this.stack[this.stack.length - 1];
    if (this.data.inReference) {
      let E = this.data.referenceType || "shortcut";
      S.type += "Reference", S.referenceType = E, delete S.url, delete S.title;
    } else delete S.identifier, delete S.label;
    this.data.referenceType = void 0;
  }
  function ge(S) {
    let E = this.sliceSerialize(S), M = this.stack[this.stack.length - 2];
    M.label = po(E), M.identifier = X(E).toLowerCase();
  }
  function m() {
    let S = this.stack[this.stack.length - 1], E = this.resume(), M = this.stack[this.stack.length - 1];
    if (this.data.inReference = true, M.type === "link") {
      let _ = S.children;
      M.children = _;
    } else M.alt = E;
  }
  function ce() {
    let S = this.resume(), E = this.stack[this.stack.length - 1];
    E.url = S;
  }
  function Se() {
    let S = this.resume(), E = this.stack[this.stack.length - 1];
    E.title = S;
  }
  function d() {
    this.data.inReference = void 0;
  }
  function ae() {
    this.data.referenceType = "collapsed";
  }
  function Qe(S) {
    let E = this.resume(), M = this.stack[this.stack.length - 1];
    M.label = E, M.identifier = X(this.sliceSerialize(S)).toLowerCase(), this.data.referenceType = "full";
  }
  function rn(S) {
    this.data.characterReferenceType = S.type;
  }
  function sn(S) {
    let E = this.sliceSerialize(S), M = this.data.characterReferenceType, _;
    M ? (_ = an(E, M === "characterReferenceMarkerNumeric" ? 10 : 16), this.data.characterReferenceType = void 0) : _ = et(E);
    let ne = this.stack[this.stack.length - 1];
    ne.value += _;
  }
  function W(S) {
    let E = this.stack.pop();
    E.position.end = Ce(S.end);
  }
  function mt(S) {
    j.call(this, S);
    let E = this.stack[this.stack.length - 1];
    E.url = this.sliceSerialize(S);
  }
  function xe(S) {
    j.call(this, S);
    let E = this.stack[this.stack.length - 1];
    E.url = "mailto:" + this.sliceSerialize(S);
  }
  function Xe() {
    return { type: "blockquote", children: [], position: void 0 };
  }
  function ze() {
    return { type: "code", lang: null, meta: null, value: "", position: void 0 };
  }
  function kr() {
    return { type: "inlineCode", value: "", position: void 0 };
  }
  function qu() {
    return { type: "definition", identifier: "", label: null, title: null, url: "", position: void 0 };
  }
  function Au() {
    return { type: "emphasis", children: [], position: void 0 };
  }
  function Fs() {
    return { type: "heading", depth: 0, children: [], position: void 0 };
  }
  function _s() {
    return { type: "break", position: void 0 };
  }
  function Bs() {
    return { type: "html", value: "", position: void 0 };
  }
  function Lu() {
    return { type: "image", title: null, url: "", alt: null, position: void 0 };
  }
  function Rs() {
    return { type: "link", title: null, url: "", children: [], position: void 0 };
  }
  function $s(S) {
    return { type: "list", ordered: S.type === "listOrdered", start: null, spread: S._spread, children: [], position: void 0 };
  }
  function Tu(S) {
    return { type: "listItem", spread: S._spread, checked: null, children: [], position: void 0 };
  }
  function Nu() {
    return { type: "paragraph", children: [], position: void 0 };
  }
  function Cu() {
    return { type: "strong", children: [], position: void 0 };
  }
  function Iu() {
    return { type: "text", value: "", position: void 0 };
  }
  function Ou() {
    return { type: "thematicBreak", position: void 0 };
  }
}
function Ce(e) {
  return { line: e.line, column: e.column, offset: e.offset };
}
function bo(e, t) {
  let n = -1;
  for (; ++n < t.length; ) {
    let r = t[n];
    Array.isArray(r) ? bo(e, r) : pf(e, r);
  }
}
function pf(e, t) {
  let n;
  for (n in t) if (yo.call(t, n)) switch (n) {
    case "canContainEols": {
      let r = t[n];
      r && e[n].push(...r);
      break;
    }
    case "transforms": {
      let r = t[n];
      r && e[n].push(...r);
      break;
    }
    case "afterExit":
    case "beforeEnter": {
      let r = t[n];
      r && e[n].push(r);
      break;
    }
    case "enter":
    case "exit": {
      let r = t[n];
      r && Object.assign(e[n], r);
      break;
    }
  }
}
function go(e, t) {
  throw e ? new Error("Cannot close `" + e.type + "` (" + nt({ start: e.start, end: e.end }) + "): a different token (`" + t.type + "`, " + nt({ start: t.start, end: t.end }) + ") is open") : new Error("Cannot close document, a token (`" + t.type + "`, " + nt({ start: t.start, end: t.end }) + ") is still open");
}
xf.peek = Sf;
function hf() {
  this.buffer();
}
function mf(e) {
  this.enter({ type: "footnoteReference", identifier: "", label: "" }, e);
}
function df() {
  this.buffer();
}
function gf(e) {
  this.enter({ type: "footnoteDefinition", identifier: "", label: "", children: [] }, e);
}
function yf(e) {
  let t = this.resume(), n = this.stack[this.stack.length - 1];
  n.type, n.identifier = X(this.sliceSerialize(e)).toLowerCase(), n.label = t;
}
function bf(e) {
  this.exit(e);
}
function kf(e) {
  let t = this.resume(), n = this.stack[this.stack.length - 1];
  n.type, n.identifier = X(this.sliceSerialize(e)).toLowerCase(), n.label = t;
}
function wf(e) {
  this.exit(e);
}
function Sf() {
  return "[";
}
function xf(e, t, n, r) {
  let i = n.createTracker(r), s = i.move("[^"), o = n.enter("footnoteReference"), a = n.enter("reference");
  return s += i.move(n.safe(n.associationId(e), { after: "]", before: s })), a(), o(), s += i.move("]"), s;
}
function Vr() {
  return { enter: { gfmFootnoteCallString: hf, gfmFootnoteCall: mf, gfmFootnoteDefinitionLabelString: df, gfmFootnoteDefinition: gf }, exit: { gfmFootnoteCallString: yf, gfmFootnoteCall: bf, gfmFootnoteDefinitionLabelString: kf, gfmFootnoteDefinition: wf } };
}
var vf = { tokenize: Cf, partial: true };
function Ur() {
  return { document: { 91: { name: "gfmFootnoteDefinition", tokenize: Lf, continuation: { tokenize: Tf }, exit: Nf } }, text: { 91: { name: "gfmFootnoteCall", tokenize: Af }, 93: { name: "gfmPotentialFootnoteCall", add: "after", tokenize: Ef, resolveTo: qf } } };
}
function Ef(e, t, n) {
  let r = this, i = r.events.length, s = r.parser.gfmFootnotes || (r.parser.gfmFootnotes = []), o;
  for (; i--; ) {
    let l = r.events[i][1];
    if (l.type === "labelImage") {
      o = l;
      break;
    }
    if (l.type === "gfmFootnoteCall" || l.type === "labelLink" || l.type === "label" || l.type === "image" || l.type === "link") break;
  }
  return a;
  function a(l) {
    if (!o || !o._balanced) return n(l);
    let u = X(r.sliceSerialize({ start: o.end, end: r.now() }));
    return u.codePointAt(0) !== 94 || !s.includes(u.slice(1)) ? n(l) : (e.enter("gfmFootnoteCallLabelMarker"), e.consume(l), e.exit("gfmFootnoteCallLabelMarker"), t(l));
  }
}
function qf(e, t) {
  let n = e.length, r;
  for (; n--; ) if (e[n][1].type === "labelImage" && e[n][0] === "enter") {
    r = e[n][1];
    break;
  }
  e[n + 1][1].type = "data", e[n + 3][1].type = "gfmFootnoteCallLabelMarker";
  let i = { type: "gfmFootnoteCall", start: Object.assign({}, e[n + 3][1].start), end: Object.assign({}, e[e.length - 1][1].end) }, s = { type: "gfmFootnoteCallMarker", start: Object.assign({}, e[n + 3][1].end), end: Object.assign({}, e[n + 3][1].end) };
  s.end.column++, s.end.offset++, s.end._bufferIndex++;
  let o = { type: "gfmFootnoteCallString", start: Object.assign({}, s.end), end: Object.assign({}, e[e.length - 1][1].start) }, a = { type: "chunkString", contentType: "string", start: Object.assign({}, o.start), end: Object.assign({}, o.end) }, l = [e[n + 1], e[n + 2], ["enter", i, t], e[n + 3], e[n + 4], ["enter", s, t], ["exit", s, t], ["enter", o, t], ["enter", a, t], ["exit", a, t], ["exit", o, t], e[e.length - 2], e[e.length - 1], ["exit", i, t]];
  return e.splice(n, e.length - n + 1, ...l), e;
}
function Af(e, t, n) {
  let r = this, i = r.parser.gfmFootnotes || (r.parser.gfmFootnotes = []), s = 0, o;
  return a;
  function a(f) {
    return e.enter("gfmFootnoteCall"), e.enter("gfmFootnoteCallLabelMarker"), e.consume(f), e.exit("gfmFootnoteCallLabelMarker"), l;
  }
  function l(f) {
    return f !== 94 ? n(f) : (e.enter("gfmFootnoteCallMarker"), e.consume(f), e.exit("gfmFootnoteCallMarker"), e.enter("gfmFootnoteCallString"), e.enter("chunkString").contentType = "string", u);
  }
  function u(f) {
    if (s > 999 || f === 93 && !o || f === null || f === 91 || U(f)) return n(f);
    if (f === 93) {
      e.exit("chunkString");
      let p = e.exit("gfmFootnoteCallString");
      return i.includes(X(r.sliceSerialize(p))) ? (e.enter("gfmFootnoteCallLabelMarker"), e.consume(f), e.exit("gfmFootnoteCallLabelMarker"), e.exit("gfmFootnoteCall"), t) : n(f);
    }
    return U(f) || (o = true), s++, e.consume(f), f === 92 ? c : u;
  }
  function c(f) {
    return f === 91 || f === 92 || f === 93 ? (e.consume(f), s++, u) : u(f);
  }
}
function Lf(e, t, n) {
  let r = this, i = r.parser.gfmFootnotes || (r.parser.gfmFootnotes = []), s, o = 0, a;
  return l;
  function l(y) {
    return e.enter("gfmFootnoteDefinition")._container = true, e.enter("gfmFootnoteDefinitionLabel"), e.enter("gfmFootnoteDefinitionLabelMarker"), e.consume(y), e.exit("gfmFootnoteDefinitionLabelMarker"), u;
  }
  function u(y) {
    return y === 94 ? (e.enter("gfmFootnoteDefinitionMarker"), e.consume(y), e.exit("gfmFootnoteDefinitionMarker"), e.enter("gfmFootnoteDefinitionLabelString"), e.enter("chunkString").contentType = "string", c) : n(y);
  }
  function c(y) {
    if (o > 999 || y === 93 && !a || y === null || y === 91 || U(y)) return n(y);
    if (y === 93) {
      e.exit("chunkString");
      let g = e.exit("gfmFootnoteDefinitionLabelString");
      return s = X(r.sliceSerialize(g)), e.enter("gfmFootnoteDefinitionLabelMarker"), e.consume(y), e.exit("gfmFootnoteDefinitionLabelMarker"), e.exit("gfmFootnoteDefinitionLabel"), p;
    }
    return U(y) || (a = true), o++, e.consume(y), y === 92 ? f : c;
  }
  function f(y) {
    return y === 91 || y === 92 || y === 93 ? (e.consume(y), o++, c) : c(y);
  }
  function p(y) {
    return y === 58 ? (e.enter("definitionMarker"), e.consume(y), e.exit("definitionMarker"), i.includes(s) || i.push(s), P(e, h, "gfmFootnoteDefinitionWhitespace")) : n(y);
  }
  function h(y) {
    return t(y);
  }
}
function Tf(e, t, n) {
  return e.check(be, t, e.attempt(vf, t, n));
}
function Nf(e) {
  e.exit("gfmFootnoteDefinition");
}
function Cf(e, t, n) {
  let r = this;
  return P(e, i, "gfmFootnoteDefinitionIndent", 5);
  function i(s) {
    let o = r.events[r.events.length - 1];
    return o && o[1].type === "gfmFootnoteDefinitionIndent" && o[2].sliceSerialize(o[1], true).length === 4 ? t(s) : n(s);
  }
}
var pe = js(qs(), 1);
function ig(e) {
  let t = jr(e, { extensions: [Ur()], mdastExtensions: [Vr()] }), n = e.split(`
`), r = /* @__PURE__ */ new Map();
  yr(t, (a) => {
    a.type === "definition" && r.set(a.identifier, a);
  });
  let i = [], s = [], o = [];
  return yr(t, (a) => {
    let l = a.position?.start;
    if (l) switch (a.type) {
      case "link":
      case "image":
        i.push({ target: a.url, line: l.line, column: l.column, image: a.type === "image" });
        break;
      case "linkReference":
      case "imageReference": {
        let u = r.get(a.identifier);
        u && i.push({ target: u.url, line: l.line, column: l.column, image: a.type === "imageReference" });
        break;
      }
      case "footnoteReference":
        s.push({ label: a.label ?? a.identifier, line: l.line, column: l.column });
        break;
      case "code": {
        let u = /^\s*(`{3,}|~{3,})/.test(n[l.line - 1] ?? "");
        o.push({ ...a.lang ? { lang: a.lang } : {}, value: a.value, line: l.line, contentLine: u ? l.line + 1 : l.line });
        break;
      }
    }
  }), { ast: t, links: i, footnotes: s, codeBlocks: o };
}
function yr(e, t) {
  if (t(e), "children" in e) for (let n of e.children) yr(n, t);
}
function As(e, t) {
  let n = new pe.LineCounter(), r = (0, pe.parseDocument)(e, { lineCounter: n, prettyErrors: false, uniqueKeys: true, version: "1.2", schema: "core" }), i = (a) => {
    let { line: l, col: u } = n.linePos(a);
    return { line: l + t - 1, column: u };
  }, s = (a) => {
    let l = r.contents, u;
    for (let c of a) {
      if ((0, pe.isAlias)(l) && (l = l.resolve(r)), typeof c == "number" && (0, pe.isSeq)(l)) l = l.items[c], u = l?.range?.[0];
      else if ((0, pe.isMap)(l)) {
        let f = l.items.find((p) => (0, pe.isScalar)(p.key) && String(p.key.value) === String(c));
        if (!f) return;
        u = f.key.range?.[0], l = f.value;
      } else return;
      if (l === void 0 && u === void 0) return;
    }
    return u === void 0 ? void 0 : i(u);
  }, o = r.errors[0];
  if (o) {
    let { line: a, column: l } = i(o.pos[0]);
    return { value: void 0, error: { message: o.message, line: a, column: l }, locate: s };
  }
  return { value: r.toJS({ maxAliasCount: 100 }), locate: s };
}
function Le(e) {
  return typeof e == "object" && e !== null && !Array.isArray(e);
}
var au = /^---[ \t]*$/;
function Ls(e) {
  return e.replace(/^﻿/, "").replace(/\r\n?/g, `
`);
}
function cu(e, t) {
  let n = Ls(t), r = n.split(`
`), i = false, s, o, a = 1, l = () => {
  };
  if (au.test(r[0] ?? "")) {
    i = true;
    let h = r.findIndex((y, g) => g > 0 && au.test(y));
    if (h === -1) o = { message: "Frontmatter block is not closed: add a `---` line after the last key.", line: 1, column: 1 }, a = r.length + 1;
    else {
      a = h + 2;
      let y = As(r.slice(1, h).join(`
`), 2);
      l = y.locate, y.error ? o = { ...y.error, message: `Invalid YAML: ${y.error.message}` } : y.value === null || y.value === void 0 ? s = {} : Le(y.value) ? s = y.value : o = { message: "Frontmatter must be a YAML mapping of keys to values.", line: 2, column: 1 };
    }
  }
  let { ast: u, links: c, footnotes: f, codeBlocks: p } = ig(r.map((h, y) => y < a - 1 ? "" : h).join(`
`));
  return { path: e, text: n, frontmatter: s, hasFrontmatter: i, ...o ? { frontmatterError: o } : {}, bodyStartLine: a, ast: u, rawLinks: c, footnotes: f, codeBlocks: p, locate: l };
}
function gr(e) {
  let t = e.lastIndexOf("/");
  return t === -1 ? "" : e.slice(0, t);
}
function lu(e) {
  return e.slice(e.lastIndexOf("/") + 1);
}
function tn(...e) {
  let t = [];
  for (let n of e.join("/").split("/")) if (!(n === "" || n === ".")) if (n === "..") {
    if (t.length === 0) return;
    t.pop();
  } else t.push(n);
  return t.join("/");
}
function sg(e) {
  return /^[a-z][a-z0-9+.-]*:/i.test(e) || e.startsWith("//");
}
function fu(e) {
  let t = e.replace(/^\.?\//, "").replace(/\/$/, "/**"), n = "";
  for (let r = 0; r < t.length; r++) {
    let i = t[r];
    if (i === "*" && t[r + 1] === "*") {
      let s = t[r + 2] === "/";
      n += s ? "(?:.*/)?" : ".*", r += s ? 2 : 1;
    } else i === "*" ? n += "[^/]*" : i === "?" ? n += "[^/]" : n += i.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${n}$`);
}
var pu = ["draft", "stable", "deprecated"];
function hu(e) {
  return pu.includes(e) ? e : "stable";
}
function mu(e) {
  return (Array.isArray(e) ? e : e === void 0 ? [] : [e]).flatMap((t) => Le(t) && typeof t.by == "string" && t.by !== "" ? [{ by: t.by, ...typeof t.at == "string" ? { at: t.at } : {} }] : []);
}
function du(e) {
  return e.some((t) => t.by.startsWith("human:")) ? "human-reviewed" : e.length > 0 ? "machine-confirmed" : "unverified";
}
function gu(e, t) {
  if (e === void 0) return false;
  let n = Date.parse(e);
  return !Number.isNaN(n) && t.getTime() >= n;
}
function yu(e) {
  return Array.isArray(e) ? e.filter(Le).map((t) => {
    let n = {};
    return typeof t.id == "string" && (n.id = t.id), typeof t.resource == "string" && (n.resource = t.resource), typeof t.title == "string" && (n.title = t.title), typeof t.author == "string" && (n.author = t.author), typeof t.usage_count == "number" && (n.usageCount = t.usage_count), typeof t.last_modified == "string" && (n.lastModified = t.last_modified), n;
  }) : [];
}
var nn = ".okforest/settings.yaml";
var bu = ["mermaid", "pele"];
function Ts(e) {
  return e.startsWith(".okforest/types/") && e.endsWith(".schema.json");
}
function Ns(e) {
  return e.startsWith(".okforest/types/") && e.endsWith(".template.md");
}
function br(e) {
  return Ts(e) || Ns(e);
}
var lg = /* @__PURE__ */ new Set([".okforest", ".git"]);
var uu = /* @__PURE__ */ new Set(["index.md", "log.md"]);
function Cs(e) {
  let t = /* @__PURE__ */ new Map();
  for (let u of e) {
    let c = tn(u.path.replaceAll("\\", "/"));
    c && t.set(c, u.text);
  }
  let n = /* @__PURE__ */ new Map();
  for (let [u, c] of t) c !== void 0 && br(u) && n.set(u, c);
  let r = ku(t.keys(), t.get(nn), n), i = [], s = [];
  for (let u of r.markdown) {
    let c = r.read(u, t.get(u) ?? "");
    c.kind === "concept" ? i.push(c) : s.push(c);
  }
  let o = new Map(i.map((u) => [u.id, u])), a = /* @__PURE__ */ new Map();
  for (let u of i) for (let c of u.links) {
    if (!c.concept) continue;
    let f = a.get(c.concept) ?? [];
    f.push(c), a.set(c.concept, f);
  }
  let l = s.find((u) => u.path === "index.md");
  return { files: r.files, concepts: i, reserved: s, ignored: r.ignored, ...r.settings ? { settings: r.settings } : {}, types: r.types, templates: r.templates, ...l?.frontmatter && "okf_version" in l.frontmatter ? { okfVersion: l.frontmatter.okf_version } : {}, links: [...i, ...s].sort((u, c) => u.path < c.path ? -1 : u.path > c.path ? 1 : 0).flatMap((u) => u.links), concept: (u) => o.get(u), backlinks: (u) => a.get(u) ?? [] };
}
function ku(e, t, n = /* @__PURE__ */ new Map()) {
  let r = /* @__PURE__ */ new Set();
  for (let b of e) {
    let k = tn(b.replaceAll("\\", "/"));
    k && r.add(k);
  }
  let i = [...r].sort(), s = new Set(i), o = /* @__PURE__ */ new Set([""]);
  for (let b of i) for (let k = gr(b); k !== ""; k = gr(k)) o.add(k);
  let a = Os(t), l = Is(a?.ignore ?? []), u = [], c = [];
  for (let b of i) b.endsWith(".md") && (b.split("/").some((k) => lg.has(k)) || (l(b) ? u.push(b) : c.push(b)));
  let f = new Set(c), p = new Set(c.filter((b) => !uu.has(lu(b))).map((b) => b.slice(0, -3))), h = new Map([...n].map(([b, k]) => [tn(b.replaceAll("\\", "/")), k])), y = i.flatMap((b) => {
    let k = h.get(b);
    return k !== void 0 && Ts(b) ? [wu(b, k)] : [];
  }), g = i.flatMap((b) => {
    let k = h.get(b);
    return k !== void 0 && Ns(b) ? [Su(b, k)] : [];
  });
  return { files: i, markdown: c, ignored: u, ...a ? { settings: a } : {}, types: y, templates: g, read(b, k) {
    if (!f.has(b)) throw new Error(`${b} is not one of the tree's markdown files.`);
    let { rawLinks: q, ...x } = cu(b, k), A = q.map((w) => cg(w, b, s, o, p)), T = lu(b);
    return uu.has(T) ? { ...x, links: A, kind: T === "index.md" ? "index" : "log", directory: gr(b) } : ug({ ...x, links: A });
  } };
}
function ug(e) {
  let t = e.frontmatter ?? {}, n = (l) => {
    let u = t[l];
    return typeof u == "string" && u.trim() !== "" ? u : void 0;
  }, r = mu(t.verified), i = n("stale_after"), s = Le(t.generated) ? { ...typeof t.generated.by == "string" ? { by: t.generated.by } : {}, ...typeof t.generated.at == "string" ? { at: t.generated.at } : {} } : void 0, o = Array.isArray(t.tags) ? t.tags.filter((l) => typeof l == "string") : typeof t.tags == "string" ? [t.tags] : [], a = { kind: "concept", id: e.path.slice(0, -3), tags: o, status: hu(t.status), verified: r, trustTier: du(r), sources: yu(t.sources), isStale: (l = /* @__PURE__ */ new Date()) => gu(i, l) };
  for (let l of ["type", "title", "description", "resource"]) {
    let u = n(l);
    u !== void 0 && (a[l] = u);
  }
  return i !== void 0 && (a.staleAfter = i), s && (a.generated = s), { ...e, ...a };
}
function cg(e, t, n, r, i) {
  let s = { from: t, target: e.target, line: e.line, column: e.column, image: e.image }, o = e.target.trim();
  if (sg(o)) return { ...s, kind: "external" };
  let a = o.replace(/[?#].*$/, "");
  if (a === "") return { ...s, kind: "anchor" };
  try {
    a = decodeURIComponent(a);
  } catch {
  }
  let l = a.startsWith("/") ? "absolute" : "relative", u = l === "absolute" ? tn(a) : tn(gr(t), a);
  if (u === void 0) return { ...s, kind: "internal", form: l, exists: false, outside: true };
  let c = n.has(u), f = !c && r.has(u), p = u.endsWith(".md") ? u.slice(0, -3) : void 0;
  return { ...s, kind: "internal", form: l, resolved: u, exists: c || f, ...f ? { directory: true } : {}, ...p !== void 0 && i.has(p) ? { concept: p } : {} };
}
function Is(e) {
  let t = e.map(fu);
  return (n) => t.some((r) => r.test(n));
}
function Os(e) {
  if (e === void 0) return;
  let t = As(e.replace(/^\uFEFF/, "").replace(/\r\n?/g, `
`), 1), n = t.value === null ? {} : Le(t.value) ? t.value : void 0, r = Array.isArray(n?.ignore) ? n.ignore.filter((u) => typeof u == "string" && u.trim() !== "") : [], i = (u) => {
    let c = n?.[u];
    return typeof c == "string" && c.trim() !== "" ? c : void 0;
  }, s = i("name"), o = i("description"), a = fg(n?.diagrams), l = t.error ?? (n === void 0 ? { message: "Settings must be a YAML mapping.", line: 1, column: 1 } : void 0);
  return { path: nn, text: e, data: n, ...l ? { error: l } : {}, ignore: r, ...s !== void 0 ? { name: s } : {}, ...o !== void 0 ? { description: o } : {}, ...a ? { diagrams: a } : {}, locate: t.locate };
}
function fg(e) {
  let t = Le(e) ? e.mermaid : void 0, n = Le(t) ? t.renderer : void 0;
  return bu.includes(n) ? { mermaid: { renderer: n } } : void 0;
}
function wu(e, t) {
  let n = t.replace(/^﻿/, ""), { locate: r } = As(n.replace(/\r\n?/g, `
`), 1), i, s;
  try {
    i = JSON.parse(n);
  } catch (l) {
    s = pg(n, l);
  }
  let o = Le(i) ? i.title : void 0, a = typeof o == "string" && o.trim() !== "" ? o : void 0;
  return { path: e, text: t, data: i, ...s ? { error: s } : {}, ...a !== void 0 ? { name: a } : {}, locate: r };
}
function Su(e, t) {
  let n = cu(e, t), r = n.frontmatter?.type;
  return { path: e, text: n.text, frontmatter: n.frontmatter, hasFrontmatter: n.hasFrontmatter, ...n.frontmatterError ? { frontmatterError: n.frontmatterError } : {}, ...typeof r == "string" && r.trim() !== "" ? { name: r } : {}, locate: n.locate };
}
function pg(e, t) {
  let n = t instanceof Error ? t.message : String(t), r = n.replace(/\s+in JSON at position \d+.*$/, "").replace(/\.?$/, "."), i = /at position (\d+)/.exec(n), s = i ? hg(e, Number(i[1])) : { line: 1, column: 1 };
  return { message: `Not valid JSON: ${r}`, ...s };
}
function hg(e, t) {
  let n = e.slice(0, t).split(`
`);
  return { line: n.length, column: (n.at(-1)?.length ?? 0) + 1 };
}
var Te = js(qs(), 1);
async function wg(e) {
  return Cs(await Sg(e));
}
async function Sg(e) {
  let t = [], n = async (a, l) => {
    let u = await kg(a, { withFileTypes: true });
    u.sort((c, f) => c.name < f.name ? -1 : c.name > f.name ? 1 : 0);
    for (let c of u) {
      let f = l ? `${l}/${c.name}` : c.name;
      c.isDirectory() ? c.name !== ".git" && await n(Eu(a, c.name), f) : c.isFile() && t.push(f);
    }
  };
  await n(e, "");
  let r = (a) => bg(Eu(e, a), "utf8"), i = t.includes(".okforest/settings.yaml") ? await r(nn) : void 0, s = Is(Os(i)?.ignore ?? []), o = [];
  for (let a of t) a === ".okforest/settings.yaml" ? o.push({ path: a, text: i }) : br(a) ? o.push({ path: a, text: await r(a) }) : a.endsWith(".md") && !s(a) ? o.push({ path: a, text: await r(a) }) : o.push({ path: a });
  return o;
}

// okf-core/adapters/okforest.mjs
import { posix } from "node:path";

// okf-core/graph/build.mjs
function mapLinkState(link) {
  if (link.kind === "external") return "external";
  if (link.kind === "anchor") return "fragment-only";
  if (link.outside === true) return "blocked";
  if (link.directory === true) return "directory";
  if (link.exists === true && link.concept) return "resolved";
  if (link.exists === true) return "non-concept";
  return "missing";
}
function mapLinkToEdge(link) {
  return {
    from: conceptIdOf(link.from),
    rawTarget: link.target,
    resolvedPath: link.resolved ?? null,
    to: link.concept ?? null,
    origin: "body-link",
    state: mapLinkState(link),
    line: link.line,
    column: link.column
  };
}
function conceptIdOf(path) {
  return String(path).endsWith(".md") ? String(path).slice(0, -3) : String(path);
}

// okf-core/adapters/okforest.mjs
async function loadBundle(root) {
  const tree = await wg(root);
  const directories = collectDirectories(tree.files);
  return {
    root,
    tree,
    concepts: tree.concepts,
    byId: new Map(tree.concepts.map((concept) => [concept.id, concept])),
    dependents: buildDependentsIndex(tree.concepts),
    reserved: tree.reserved,
    files: tree.files,
    directories,
    diagnostics: collectLibraryDiagnostics(tree)
  };
}
function buildDependentsIndex(concepts) {
  const dependents = /* @__PURE__ */ new Map();
  for (const concept of concepts) {
    for (const requiredId of concept.frontmatter?.["x-requires"] ?? []) {
      if (!dependents.has(requiredId)) dependents.set(requiredId, []);
      dependents.get(requiredId).push(concept.id);
    }
  }
  for (const ids of dependents.values()) ids.sort();
  return dependents;
}
function getDependents(bundle, id) {
  const ids = bundle.dependents?.get(id) ?? [];
  return ids.map((dependentId) => getConcept(bundle, dependentId)).filter(Boolean);
}
function collectLibraryDiagnostics(tree) {
  const diagnostics = [];
  for (const concept of tree.concepts) {
    if (concept.frontmatterError) {
      diagnostics.push({
        code: "FRONTMATTER_INVALID",
        path: concept.path,
        line: concept.frontmatterError.line,
        column: concept.frontmatterError.column,
        message: concept.frontmatterError.message
      });
    }
  }
  return diagnostics;
}
function getConcept(bundle, id) {
  return bundle.byId.get(id) ?? bundle.tree.concept(id) ?? null;
}
function getOutgoing(bundle, id) {
  const concept = getConcept(bundle, id);
  return (concept?.links ?? []).map(mapLinkToEdge);
}
function getIncoming(bundle, id) {
  const backlinks = bundle.tree.backlinks(id).map(mapLinkToEdge).map((edge) => ({ ...edge, kind: "backlink" }));
  const dependents = getDependents(bundle, id).map((concept) => ({
    from: concept.id,
    to: id,
    rawTarget: id,
    resolvedPath: concept.path,
    origin: "x-requires",
    state: "resolved",
    kind: "dependent"
  }));
  return [...backlinks, ...dependents];
}
function listDirectory(bundle, directory = "") {
  const normalized = normalizeDirectory(directory);
  const entries2 = [];
  for (const child of directChildren(bundle, normalized)) {
    entries2.push(child);
  }
  return entries2.sort((left, right) => left.path.localeCompare(right.path));
}
function directChildren(bundle, directory) {
  const prefix = directory === "" ? "" : `${directory}/`;
  const children = /* @__PURE__ */ new Map();
  for (const path of bundle.files) {
    if (!path.startsWith(prefix)) continue;
    const rest = path.slice(prefix.length);
    if (rest.length === 0) continue;
    const slash = rest.indexOf("/");
    if (slash >= 0) {
      const child = `${prefix}${rest.slice(0, slash)}`;
      children.set(child, { path: child, kind: "directory" });
      continue;
    }
    children.set(path, entryFor(bundle, path));
  }
  return [...children.values()];
}
function entryFor(bundle, path) {
  if (path.endsWith("/index.md") || path.endsWith("/log.md") || path === "index.md" || path === "log.md") {
    return { path, kind: "reserved" };
  }
  if (path.endsWith(".md")) {
    return { path, kind: "concept", id: path.replace(/\.md$/, "") };
  }
  return { path, kind: "asset" };
}
function collectDirectories(files) {
  const directories = /* @__PURE__ */ new Set([""]);
  for (const path of files) {
    let directory = posix.dirname(path);
    while (directory !== "." && directory !== "") {
      directories.add(directory);
      directory = posix.dirname(directory);
    }
  }
  return [...directories].sort();
}
function normalizeDirectory(directory) {
  return String(directory ?? "").replace(/^\/+|\/+$/g, "");
}

// okf-core/context/assemble.mjs
import { createHash } from "node:crypto";
var DEFAULT_BUDGET_BYTES = 1e6;
var EDGE_SUMMARY_LIMIT = 50;
function buildContext({ bundle, requiredSet: requiredSet2, budgetBytes = DEFAULT_BUDGET_BYTES, now = /* @__PURE__ */ new Date() }) {
  const concepts = [];
  const hashes = [];
  for (const id of requiredSet2.context) {
    const concept = getConcept(bundle, id);
    if (!concept) continue;
    const body = conceptBody(concept);
    const outgoing = getOutgoing(bundle, id);
    const incoming = getIncoming(bundle, id);
    concepts.push({
      id,
      body,
      outgoing: outgoing.slice(0, EDGE_SUMMARY_LIMIT).map(summarizeEdge),
      outgoingCount: outgoing.length,
      incoming: incoming.slice(0, EDGE_SUMMARY_LIMIT).map(summarizeEdge),
      incomingCount: incoming.length,
      sources: concept.sources,
      trustTier: concept.trustTier,
      freshness: {
        status: concept.status,
        stale: concept.isStale(now),
        staleAfter: concept.staleAfter ?? null
      }
    });
    hashes.push([id, hashText(body)]);
  }
  const bytes = Buffer.byteLength(JSON.stringify(concepts), "utf8");
  if (bytes > budgetBytes) {
    throw Object.assign(new Error(`BUDGET_EXCEEDED: ${bytes} > ${budgetBytes}`), {
      code: "BUDGET_EXCEEDED",
      limit: budgetBytes,
      actual: bytes
    });
  }
  return {
    concepts,
    manifest: { ids: concepts.map((concept) => concept.id), hashes, bytes, limit: budgetBytes },
    bytes
  };
}
function conceptBody(concept) {
  const lines = String(concept.text ?? "").split("\n");
  return lines.slice(Math.max(0, (concept.bodyStartLine ?? 1) - 1)).join("\n");
}
function hashText(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}
function summarizeEdge(edge) {
  return {
    from: edge.from ?? null,
    to: edge.to ?? null,
    kind: edge.kind ?? null,
    origin: edge.origin ?? null
  };
}

// okf-core/profiles/default.json
var default_default = {
  id: "default",
  requiredFacets: ["body"],
  facetKinds: {},
  maxHops: 3,
  commandPrefix: 'node "$OKF"',
  expandTemplate: "{prefix} expand --id {id}",
  contextTemplate: "{prefix} context --entry {id}",
  actions: []
};

// okf-core/profiles/law-implement.json
var law_implement_default = {
  id: "law-implement",
  requiredFacets: [
    "requirement",
    "applies_to",
    "verification",
    "enforcement",
    "source",
    "prerequisites"
  ],
  facetKinds: {
    requirement: [
      "source-section"
    ],
    source: [
      "source-section"
    ],
    prerequisites: [
      "prerequisite"
    ]
  },
  maxHops: 3,
  commandPrefix: 'node "$LAW"',
  expandTemplate: "{prefix} expand --id {id}",
  contextTemplate: "{prefix} context --rule {ruleId}",
  actions: [
    {
      id: "template",
      kind: "action",
      why: "render the interface template for this rule",
      command: "{prefix} template --interface {interface} --unit {ruleId}"
    },
    {
      id: "implementation-check",
      kind: "action",
      why: "check the implementation against the rule",
      command: "{prefix} implementation-check --rule {ruleId}"
    },
    {
      id: "gate",
      kind: "action",
      why: "run the gate before completion",
      command: "{prefix} gate --implementation"
    }
  ],
  completeTemplate: "{prefix} context --rule {ruleId}"
};

// okf-core/profiles/law-review.json
var law_review_default = {
  id: "law-review",
  requiredFacets: [
    "requirement",
    "verification",
    "source"
  ],
  facetKinds: {
    requirement: [
      "source-section"
    ],
    source: [
      "source-section"
    ]
  },
  maxHops: 2,
  commandPrefix: 'node "$LAW"',
  expandTemplate: "{prefix} expand --id {id}",
  contextTemplate: "{prefix} context --rule {ruleId}",
  actions: [],
  completeTemplate: "{prefix} context --rule {ruleId}"
};

// okf-core/profiles/law-wiki.json
var law_wiki_default = {
  id: "law-wiki",
  requiredFacets: [
    "body",
    "provenance",
    "hierarchy",
    "siblings"
  ],
  facetKinds: {
    hierarchy: [
      "parent",
      "child",
      "directory"
    ],
    siblings: [
      "sibling-rule",
      "backlink"
    ]
  },
  maxHops: 3,
  commandPrefix: 'node "$LAW"',
  expandTemplate: "{prefix} expand --id {id}",
  contextTemplate: "{prefix} context --entry {id}",
  actions: []
};

// okf-core/profiles/okf-wiki.json
var okf_wiki_default = {
  id: "okf-wiki",
  requiredFacets: [
    "body",
    "provenance",
    "hierarchy",
    "siblings"
  ],
  facetKinds: {
    hierarchy: [
      "parent",
      "child",
      "directory"
    ],
    siblings: [
      "sibling-rule",
      "backlink"
    ]
  },
  maxHops: 3,
  commandPrefix: 'node "$OKF"',
  expandTemplate: "{prefix} expand --id {id}",
  contextTemplate: "{prefix} context --entry {id}",
  actions: []
};

// okf-core/profiles/index.mjs
var PROFILES = /* @__PURE__ */ new Map([
  ["default", default_default],
  ["law-implement", law_implement_default],
  ["law-review", law_review_default],
  ["law-wiki", law_wiki_default],
  ["okf-wiki", okf_wiki_default]
]);
function loadProfile(name = "default") {
  if (typeof name === "object" && name !== null) return name;
  const profile = PROFILES.get(String(name));
  if (!profile) throw Object.assign(new Error(`unknown profile: ${name}`), { code: "UNKNOWN_PROFILE" });
  return profile;
}

// okf-core/commands/traverse.mjs
var PROTOCOL = "okf-traversal/v1";
var DEFAULT_MAX_HOPS = 3;
var CANDIDATE_LIMIT = 5;
var RELATED_PRIORITY = 2;
var DEPENDENT_LIMIT = 50;
function buildTraversal({
  bundle,
  id,
  profile = "default",
  hop = 0,
  stack = [],
  payloadIds = null,
  budgetBytes = null,
  now = /* @__PURE__ */ new Date()
} = {}) {
  const concept = getConcept(bundle, id);
  if (!concept) throw unknownConcept(bundle, id);
  const resolvedProfile = loadProfile(profile);
  const node = nodeOf(concept, now);
  const frontier = frontierFor({ bundle, concept, profile: resolvedProfile });
  const ids = new Set(payloadIds ?? [id]);
  const coverage = coverageFor({
    bundle,
    concept,
    profile: resolvedProfile,
    payloadIds: ids,
    frontier,
    budgetBytes
  });
  const guidance = guidanceFor({
    concept,
    coverage,
    frontier,
    hop,
    profile: resolvedProfile,
    budgetBytes,
    stack
  });
  return {
    protocol: PROTOCOL,
    node,
    coverage,
    frontier,
    guidance,
    backTo: stack.length > 0 ? stack[stack.length - 1] : null
  };
}
function unknownConcept(bundle, id) {
  const candidates = candidateIds(bundle, id);
  return Object.assign(
    new Error(`unknown concept: ${id}; candidates: ${candidates.join(", ") || "none"}`),
    { code: "UNKNOWN_CONCEPT", requested: id, candidates }
  );
}
function candidateIds(bundle, id) {
  const requested = String(id ?? "");
  const directory = requested.includes("/") ? requested.slice(0, requested.lastIndexOf("/")) : "";
  const ids = bundle.concepts.map((concept) => concept.id);
  const sameDirectory = ids.filter((entry) => entry.startsWith(`${directory}/`));
  const pool = sameDirectory.length > 0 ? sameDirectory : ids;
  const leaf = requested.slice(requested.lastIndexOf("/") + 1);
  const ranked = pool.map((entry) => ({ entry, score: sharedPrefixLength(entry, requested) + (entry.includes(leaf) ? 2 : 0) })).sort((left, right) => right.score - left.score || left.entry.localeCompare(right.entry));
  return ranked.slice(0, CANDIDATE_LIMIT).map((row) => row.entry);
}
function sharedPrefixLength(left, right) {
  let index = 0;
  while (index < left.length && index < right.length && left[index] === right[index]) index += 1;
  return index;
}
function nodeOf(concept, now) {
  return {
    id: concept.id,
    path: concept.path,
    type: concept.type,
    title: concept.title,
    description: concept.description ?? "",
    body: conceptBody(concept),
    sources: concept.sources ?? [],
    trustTier: concept.trustTier,
    freshness: {
      status: concept.status,
      stale: concept.isStale(now),
      staleAfter: concept.staleAfter ?? null
    }
  };
}
function frontierFor({ bundle, concept, profile }) {
  const entries2 = [];
  const push = (target, kind, why, priority) => {
    if (!target || target.id === concept.id) return;
    entries2.push({
      id: target.id,
      title: target.title,
      type: target.type,
      kind,
      why,
      command: commandFor(profile, kind, target),
      estBytes: Buffer.byteLength(conceptBody(target), "utf8"),
      priority
    });
  };
  const frontmatter = concept.frontmatter ?? {};
  for (const requiredId of frontmatter["x-requires"] ?? []) {
    push(getConcept(bundle, requiredId), "prerequisite", "x-requires", 0);
  }
  for (const dependent of getDependents(bundle, concept.id).slice(0, DEPENDENT_LIMIT)) {
    push(dependent, "dependent", "requires this concept", 1);
  }
  for (const edge of getOutgoing(bundle, concept.id)) {
    if (edge.state !== "resolved" || !edge.to) continue;
    const target = bundle.byId.get(edge.to);
    if (!target) continue;
    push(target, edgeKind(target), "body link", edgeKind(target) === "source-section" ? 1 : RELATED_PRIORITY);
  }
  for (const edge of getIncoming(bundle, concept.id)) {
    push(bundle.byId.get(edge.from), "backlink", "body backlink", RELATED_PRIORITY);
  }
  for (const sibling of directorySiblings(bundle, concept, entries2)) {
    push(sibling, "sibling-rule", "same directory", RELATED_PRIORITY + 1);
  }
  for (const source of concept.sources ?? []) {
    const resource = String(source.resource ?? "").replace(/\.md$/, "");
    push(bundle.byId.get(resource), "source", "sources[]", 3);
  }
  const parentId = parentOf(concept.id);
  if (parentId) {
    const parentConcept = bundle.byId.get(parentId);
    if (parentConcept) push(parentConcept, "parent", "path parent", 3);
    else {
      entries2.push({
        id: parentId,
        title: parentId,
        type: "Directory",
        kind: "directory",
        why: "parent directory holds sibling concepts",
        command: `${profile.commandPrefix ?? 'node "$OKF"'} list --path ${parentId}`,
        estBytes: 0,
        priority: 3
      });
    }
  }
  const appliesTo = String(concept.frontmatter?.["x-applies-to"] ?? "");
  const templateInterfaces = /* @__PURE__ */ new Set(["rest", "websocket", "cli", "grpc", "mcp", "a2a"]);
  for (const action of profile.actions ?? []) {
    if (action.id === "template" && !templateInterfaces.has(appliesTo)) continue;
    entries2.push({
      id: `${concept.id}#${action.id}`,
      title: action.id,
      type: "action",
      kind: "action",
      why: action.why,
      command: fillCommand(action.command, profile, concept),
      estBytes: 0,
      priority: 4
    });
  }
  return dedupe(entries2);
}
function edgeKind(target) {
  if (target.type === "Section") return "source-section";
  if (target.type === "Rule") return "sibling-rule";
  return "source";
}
function commandFor(profile, kind, target) {
  if (kind === "action") return target.command ?? "";
  return fillCommand(profile.expandTemplate, profile, target);
}
function fillCommand(template, profile, concept) {
  const ruleId = concept.frontmatter?.["x-rule-id"] ?? concept.id;
  const interfaceName = String(concept.frontmatter?.["x-applies-to"] ?? "");
  return String(template ?? "{prefix} expand --id {id}").replaceAll("{prefix}", profile.commandPrefix ?? 'node "$OKF"').replaceAll("{id}", concept.id).replaceAll("{ruleId}", ruleId).replaceAll("{interface}", interfaceName);
}
function dedupe(entries2) {
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  for (const entry of entries2) {
    const key = `${entry.kind}:${entry.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(entry);
  }
  return result.sort((left, right) => left.priority - right.priority || left.id.localeCompare(right.id));
}
function siblingsOf(bundle, concept) {
  const directory = concept.id.includes("/") ? concept.id.slice(0, concept.id.lastIndexOf("/")) : "";
  return bundle.concepts.filter((entry) => entry.id !== concept.id && entry.type === concept.type && (entry.id.includes("/") ? entry.id.slice(0, entry.id.lastIndexOf("/")) : "") === directory);
}
function directorySiblings(bundle, concept, entries2) {
  if (entries2.some((entry) => entry.kind === "sibling-rule")) return [];
  return siblingsOf(bundle, concept).slice(0, 5);
}
function parentOf(id) {
  const index = String(id).lastIndexOf("/");
  return index > 0 ? id.slice(0, index) : null;
}
function coverageFor({ bundle, concept, profile, payloadIds, frontier, budgetBytes }) {
  const requiredFacets = [...profile.requiredFacets ?? []];
  const present = requiredFacets.filter((facet) => facetPresent({ bundle, concept, facet, payloadIds }));
  const missing = requiredFacets.filter((facet) => !present.includes(facet));
  const estimatedBytes = estimateBytes(bundle, payloadIds);
  const insufficient = Boolean(budgetBytes && estimatedBytes > budgetBytes);
  const relevantKinds = new Set(missing.flatMap((facet) => profile.facetKinds?.[facet] ?? []));
  const relevant = frontier.filter((entry) => relevantKinds.has(entry.kind)).length;
  const overfetchRatio = frontier.length === 0 ? 0 : Number(((frontier.length - relevant) / frontier.length).toFixed(3));
  return {
    profile: profile.id,
    requiredFacets,
    present,
    missing,
    sufficient: missing.length === 0 && !insufficient,
    insufficient,
    estimatedBytes,
    overfetchRatio
  };
}
function facetPresent({ bundle, concept, facet, payloadIds }) {
  const frontmatter = concept.frontmatter ?? {};
  const body = conceptBody(concept);
  if (facet === "body" || facet === "requirement") return body.trim().length > 0;
  if (facet === "applies_to") return frontmatter["x-applies-to"] !== void 0;
  if (facet === "verification") return frontmatter["x-verification"] !== void 0;
  if (facet === "enforcement") return frontmatter["x-enforcement"] !== void 0;
  if (facet === "provenance") return (concept.sources ?? []).length > 0;
  if (facet === "hierarchy") return concept.id.includes("/");
  if (facet === "index") return concept.id === "index" || concept.id.endsWith("/index");
  if (facet === "siblings") return siblingsOf(bundle, concept).length > 0 || false;
  if (facet === "source") {
    const targets = sourceTargetIds(bundle, concept);
    if (targets.length === 0) return (concept.sources ?? []).length > 0;
    return targets.every((id) => payloadIds.has(id));
  }
  if (facet === "prerequisites") {
    const required = frontmatter["x-requires"] ?? [];
    return required.every((id) => payloadIds.has(id));
  }
  if (facet === "actions") return true;
  return true;
}
function sourceTargetIds(bundle, concept) {
  return getOutgoing(bundle, concept.id).filter((edge) => edge.state === "resolved" && edge.to && !edge.to.startsWith("sources/15-rule-registry/") && bundle.byId.get(edge.to)?.type === "Section").map((edge) => edge.to);
}
function estimateBytes(bundle, payloadIds) {
  let bytes = 0;
  for (const id of payloadIds) {
    const concept = getConcept(bundle, id);
    if (concept) bytes += Buffer.byteLength(conceptBody(concept), "utf8");
  }
  return bytes;
}
function guidanceFor({ concept, coverage, frontier, hop, profile, budgetBytes, stack }) {
  const maxHops = profile.maxHops ?? DEFAULT_MAX_HOPS;
  const base = {
    decideAfter: "this response",
    mustRun: null,
    stopWhen: "coverage.missing is empty",
    hop,
    maxHops,
    budget: { bytesUsed: coverage.estimatedBytes, bytesLimit: budgetBytes ?? null }
  };
  const ifBack = backCommand(profile, stack);
  if (coverage.insufficient) {
    return {
      ...base,
      state: "expand",
      reason: "BUDGET_INSUFFICIENT",
      mustRun: contextCommand(profile, concept, coverage.estimatedBytes),
      ifBack,
      stopWhen: "after the required facets fit the budget"
    };
  }
  if (coverage.missing.length === 0) {
    return { ...base, state: "stop", reason: "every required facet is present", stopWhen: "now", ifBack };
  }
  if (hop >= maxHops) {
    return { ...base, state: "back", reason: "maximum hop reached", ifBack };
  }
  if (profile.completeTemplate) {
    return {
      ...base,
      state: "expand",
      reason: `missing facet: ${coverage.missing.join(",")}`,
      mustRun: fillCommand(profile.completeTemplate, profile, concept),
      ifBack
    };
  }
  const missingKinds = new Set(coverage.missing.flatMap((facet) => profile.facetKinds?.[facet] ?? []));
  const candidate = frontier.find((entry) => missingKinds.has(entry.kind));
  if (candidate) {
    return {
      ...base,
      state: "expand",
      reason: `missing facet: ${coverage.missing.join(",")}`,
      mustRun: candidate.command,
      ifBack
    };
  }
  return { ...base, state: "back", reason: `no frontier entry fills ${coverage.missing.join(",")}`, ifBack };
}
function backCommand(profile, stack) {
  const prefix = profile.commandPrefix ?? 'node "$OKF"';
  const previous = stack.length > 0 ? stack[stack.length - 1] : null;
  return previous ? `${prefix} expand --id ${previous}` : `${prefix} list`;
}
function contextCommand(profile, concept, neededBytes) {
  const template = profile.contextTemplate ?? "{prefix} context --entry {id}";
  const filled = fillCommand(template, profile, concept);
  return `${filled} --budget ${neededBytes}`;
}

// okf-core/paths/resolve.mjs
function resolveReference({ fromPath, rawTarget, files = [] }) {
  if (isEncodedTraversal(rawTarget)) {
    return { fromPath, rawTarget, resolvedPath: null, to: null, state: "blocked" };
  }
  const others = files.filter((path) => path !== fromPath).map((path) => ({ path }));
  const sourcePath = fromPath.endsWith(".md") ? fromPath : `${fromPath}.md`;
  const tree = Cs([
    ...others,
    { path: sourcePath, text: `---
type: Concept
---
[x](${rawTarget})
` }
  ]);
  const concept = tree.concepts.find((entry) => entry.path === sourcePath);
  const link = concept?.links[0];
  if (!link) {
    return { fromPath: sourcePath, rawTarget, resolvedPath: null, to: null, state: "missing" };
  }
  return mapLinkToEdge(link);
}
function isEncodedTraversal(rawTarget) {
  const text = String(rawTarget ?? "");
  if (/%2e/i.test(text) && /%2f|%5c/i.test(text)) return true;
  try {
    const decoded = decodeURIComponent(text);
    return decoded !== text && /(^|\/)\.\.(\/|$)/.test(decoded);
  } catch {
    return false;
  }
}

// okf-core/context/resolve-required.mjs
function resolveRequired({ bundle, entryIds = [], additionalRequires = {}, reachDepth = 1 } = {}) {
  const required = [];
  const findings = [];
  const cycles = [];
  const visiting = /* @__PURE__ */ new Set();
  const visited = /* @__PURE__ */ new Set();
  const cycleKeys = /* @__PURE__ */ new Set();
  for (const entryId of entryIds) {
    visit(entryId);
  }
  const reachable = /* @__PURE__ */ new Set();
  for (const id of required) {
    for (const edge of getOutgoing(bundle, id)) {
      if (edge.state === "resolved" && edge.to && !required.includes(edge.to)) reachable.add(edge.to);
    }
  }
  const context = [.../* @__PURE__ */ new Set([...required, ...reachable])].sort();
  return { entry: [...entryIds], required: [...required].sort(), reachable: [...reachable].sort(), context, cycles, findings };
  function visit(id) {
    if (visited.has(id)) return;
    const concept = getConcept(bundle, id);
    if (!concept) {
      findings.push({ code: "REQUIREMENT_MISSING", id, message: `required concept ${id} is absent` });
      return;
    }
    if (visiting.has(id)) {
      const key = `${id}`;
      if (!cycleKeys.has(key)) {
        cycleKeys.add(key);
        cycles.push({ from: id, to: id });
      }
      return;
    }
    visiting.add(id);
    if (!required.includes(id)) required.push(id);
    const requires = Object.hasOwn(additionalRequires, id) ? additionalRequires[id] : concept.frontmatter?.["x-requires"] ?? [];
    for (const dependency of requires) visit(dependency);
    visiting.delete(id);
    visited.add(id);
  }
}

// okf-core/validation/conformance.mjs
function validateConformance(bundle) {
  const findings = [];
  for (const concept of bundle.concepts) {
    if (!concept.hasFrontmatter) {
      findings.push(finding("FRONTMATTER_MISSING", concept.path, "non-reserved .md has no frontmatter"));
      continue;
    }
    if (concept.frontmatterError) {
      findings.push(finding("FRONTMATTER_INVALID", concept.path, concept.frontmatterError.message, concept.frontmatterError));
      continue;
    }
    if (typeof concept.type !== "string" || concept.type.trim().length === 0) {
      findings.push(finding("TYPE_EMPTY", concept.path, "frontmatter type is empty"));
    }
  }
  for (const reserved of bundle.reserved) {
    if (reserved.kind === "index" && !isIndexStructure(reserved)) {
      findings.push(finding("INDEX_STRUCTURE_INVALID", reserved.path, "index must be a heading plus a linked list"));
    }
    if (reserved.kind === "log" && !isLogStructure(reserved)) {
      findings.push(finding("LOG_STRUCTURE_INVALID", reserved.path, "log headings must be YYYY-MM-DD in descending order"));
    }
  }
  return findings;
}
function finding(code, path, message, position) {
  return { code, path, message, line: position?.line, column: position?.column };
}
function bodyLines(file) {
  const lines = String(file.text ?? "").split("\n");
  return lines.slice(Math.max(0, (file.bodyStartLine ?? 1) - 1));
}
function isIndexStructure(file) {
  const lines = bodyLines(file);
  const hasHeading = lines.some((line) => /^#{1,6}\s+\S/.test(line));
  const hasLinkedItem = lines.some((line) => /^\s*[-*+]\s+.*\[[^\]]+\]\([^)]+\)/.test(line));
  return hasHeading && hasLinkedItem;
}
function isLogStructure(file) {
  const headingLines = bodyLines(file).filter((line) => /^##\s+/.test(line));
  const dates = [];
  for (const line of headingLines) {
    const match = line.match(/^##\s+(\d{4}-\d{2}-\d{2})\s*$/);
    if (!match) return false;
    dates.push(match[1]);
  }
  for (let index = 1; index < dates.length; index += 1) {
    if (dates[index] > dates[index - 1]) return false;
  }
  return true;
}

// okf-core/metadata/provenance.mjs
function sourceIds(concept) {
  return (concept?.sources ?? []).map((source) => source.id).filter((id) => typeof id === "string" && id.length > 0);
}
function footnoteLabels(concept) {
  return (concept?.footnotes ?? []).map((footnote) => footnote.label).filter((label) => typeof label === "string" && label.length > 0);
}

// okf-core/paths/directory.mjs
function directoryOf(path) {
  const slash = path.lastIndexOf("/");
  return slash < 0 ? "" : path.slice(0, slash);
}
function baseName(path) {
  const slash = path.lastIndexOf("/");
  return slash < 0 ? path : path.slice(slash + 1);
}
function relativeLink(fromDirectory, targetPath) {
  if (fromDirectory === "") return `./${targetPath}`;
  const prefix = `${fromDirectory}/`;
  if (targetPath.startsWith(prefix)) return `./${targetPath.slice(prefix.length)}`;
  const fromParts = fromDirectory.split("/");
  const targetParts = targetPath.split("/");
  let shared = 0;
  while (shared < fromParts.length && shared < targetParts.length && fromParts[shared] === targetParts[shared]) shared += 1;
  const up = fromParts.length - shared;
  return `${"../".repeat(up)}${targetParts.slice(shared).join("/")}`;
}

// okf-core/validation/lint.mjs
var DEFAULT_ALLOWED_TYPES = Object.freeze(/* @__PURE__ */ new Set([
  "Rule",
  "Page",
  "Identity",
  "Concept",
  "Claim",
  "Entity",
  "Procedure",
  "Reference",
  "Section",
  "Documentation"
]));
var DEFAULT_ALLOWED_KEYS = Object.freeze(/* @__PURE__ */ new Set([
  "type",
  "title",
  "description",
  "resource",
  "tags",
  "status",
  "generated",
  "verified",
  "stale_after",
  "sources"
]));
function lintBundle(bundle, options = {}) {
  const now = options.now ?? /* @__PURE__ */ new Date();
  const allowedTypes = options.allowedTypes ?? DEFAULT_ALLOWED_TYPES;
  const allowedKeys = options.allowedKeys ?? DEFAULT_ALLOWED_KEYS;
  const findings = [];
  findings.push(...brokenLinks(bundle));
  findings.push(...missingIndexes(bundle));
  findings.push(...indexOrphans(bundle));
  findings.push(...unknownTypes(bundle, allowedTypes));
  findings.push(...unknownKeys(bundle, allowedKeys));
  findings.push(...caseCollisions(bundle));
  findings.push(...staleConcepts(bundle, now));
  findings.push(...sourceMismatches(bundle));
  return findings;
}
function finding2(code, path, message, extra = {}) {
  return { code, path, message, ...extra };
}
function brokenLinks(bundle) {
  return bundle.tree.links.filter((link) => link.kind === "internal" && link.exists === false).map((link) => finding2("LINK_BROKEN", link.from, `${link.target} does not exist`, { target: link.target, line: link.line }));
}
function missingIndexes(bundle) {
  const concepts = /* @__PURE__ */ new Map();
  for (const concept of bundle.concepts) concepts.set(directoryOf(concept.path), true);
  const indexed = new Set(bundle.reserved.filter((file) => file.kind === "index").map((file) => file.directory));
  const findings = [];
  for (const directory of concepts.keys()) {
    if (indexed.has(directory)) continue;
    findings.push(finding2("INDEX_MISSING", directory === "" ? "index.md" : `${directory}/index.md`, "directory has concepts but no index.md"));
  }
  return findings;
}
function indexOrphans(bundle) {
  const indexByDirectory = new Map(
    bundle.reserved.filter((file) => file.kind === "index").map((file) => [file.directory, file])
  );
  const findings = [];
  for (const concept of bundle.concepts) {
    const index = indexByDirectory.get(directoryOf(concept.path));
    if (!index) continue;
    const linked = index.links.some((link) => link.concept === concept.id);
    if (!linked) findings.push(finding2("INDEX_ORPHAN", concept.path, "concept is absent from its directory index"));
  }
  return findings;
}
function unknownTypes(bundle, allowedTypes) {
  return bundle.concepts.filter((concept) => concept.type && !allowedTypes.has(concept.type)).map((concept) => finding2("UNKNOWN_TYPE", concept.path, `unknown type: ${concept.type}`, { type: concept.type }));
}
function unknownKeys(bundle, allowedKeys) {
  const findings = [];
  for (const concept of bundle.concepts) {
    for (const key of Object.keys(concept.frontmatter ?? {})) {
      if (allowedKeys.has(key) || key.startsWith("x-")) continue;
      findings.push(finding2("UNKNOWN_KEY", concept.path, `unknown key: ${key}`, { key }));
    }
  }
  return findings;
}
function caseCollisions(bundle) {
  const seen = /* @__PURE__ */ new Map();
  const findings = [];
  for (const path of bundle.files) {
    const key = path.toLowerCase();
    if (seen.has(key) && seen.get(key) !== path) {
      findings.push(finding2("CASE_COLLISION", path, `case-colliding path with ${seen.get(key)}`));
    } else {
      seen.set(key, path);
    }
  }
  return findings;
}
function staleConcepts(bundle, now) {
  return bundle.concepts.filter((concept) => concept.isStale(now)).map((concept) => finding2("STALE_CONCEPT", concept.path, "concept is stale or deprecated"));
}
function sourceMismatches(bundle) {
  const findings = [];
  for (const concept of bundle.concepts) {
    const ids = new Set(sourceIds(concept));
    for (const label of footnoteLabels(concept)) {
      if (!ids.has(label)) findings.push(finding2("SOURCE_ID_MISMATCH", concept.path, `footnote ${label} has no sources entry`));
    }
  }
  return findings;
}

// okf-core/validation/profile.mjs
function checkProfile(bundle, profile = {}) {
  const findings = [];
  for (const id of profile.requiredConcepts ?? []) {
    if (!getConcept(bundle, id)) findings.push(finding3("MISSING_REQUIRED_CONCEPT", id, "required concept is absent"));
  }
  for (const type of profile.requiredTypes ?? []) {
    if (!bundle.concepts.some((concept) => concept.type === type)) {
      findings.push(finding3("MISSING_REQUIRED_TYPE", type, "required type is absent"));
    }
  }
  for (const ruleId of profile.requiredRules ?? []) {
    const found = bundle.concepts.some((concept) => concept.frontmatter?.["x-rule-id"] === ruleId);
    if (!found) findings.push(finding3("MISSING_REQUIRED_RULE", ruleId, "required rule is absent"));
  }
  if (profile.allowDeprecated === false) {
    for (const concept of bundle.concepts) {
      if (concept.status === "deprecated") {
        findings.push(finding3("DEPRECATED_PRESENTED", concept.path, "deprecated concept is present in the profile context"));
      }
    }
  }
  findings.push(...missingRequirements(bundle, profile.requiredConcepts ?? []));
  return findings;
}
function missingRequirements(bundle, entryIds) {
  const findings = [];
  for (const id of entryIds) {
    const concept = getConcept(bundle, id);
    for (const required of concept?.frontmatter?.["x-requires"] ?? []) {
      if (!getConcept(bundle, required)) {
        findings.push(finding3("REQUIREMENT_MISSING", id, `required concept ${required} is absent`));
      }
    }
  }
  return findings;
}
function finding3(code, path, message) {
  return { code, path, message };
}

// okf-core/commands/navigation.mjs
function showConcept({ bundle, id, now = /* @__PURE__ */ new Date(), profile = "okf-wiki", hop = 0, stack = [] }) {
  const concept = requireConcept(bundle, id);
  const page = buildTraversal({ bundle, id, profile, hop, stack, now });
  return {
    id: concept.id,
    path: concept.path,
    type: concept.type,
    title: concept.title,
    description: concept.description,
    body: conceptBody(concept),
    outgoing: getOutgoing(bundle, id),
    incoming: getIncoming(bundle, id),
    sources: concept.sources,
    trustTier: concept.trustTier,
    freshness: {
      status: concept.status,
      stale: concept.isStale(now),
      staleAfter: concept.staleAfter ?? null
    },
    ...page
  };
}
function outgoingEdges({ bundle, id }) {
  requireConcept(bundle, id);
  return getOutgoing(bundle, id);
}
function incomingEdges({ bundle, id }) {
  requireConcept(bundle, id);
  return getIncoming(bundle, id);
}
function neighborEdges({ bundle, id }) {
  requireConcept(bundle, id);
  return [...getOutgoing(bundle, id), ...getIncoming(bundle, id)];
}
function requireConcept(bundle, id) {
  const concept = getConcept(bundle, id);
  if (!concept) throw unknownConcept(bundle, id);
  return concept;
}

// okf-core/commands/validation.mjs
function runValidation({ bundle, mode = "conformance", profile = {}, now = /* @__PURE__ */ new Date() }) {
  if (mode === "conformance") return validateConformance(bundle);
  if (mode === "lint") return lintBundle(bundle, { now });
  if (mode === "profile") return checkProfile(bundle, profile);
  throw Object.assign(new Error(`unknown validation mode: ${mode}`), { code: "UNKNOWN_MODE" });
}

// okf-core/commands/context.mjs
function requiredSet({ bundle, entryIds, additionalRequires, profile }) {
  return resolveRequired({ bundle, entryIds, additionalRequires, profile });
}
function contextArtifact({ bundle, entryIds, budgetBytes, now, additionalRequires, profile }) {
  const required = resolveRequired({ bundle, entryIds, additionalRequires, profile });
  return { required, artifact: buildContext({ bundle, requiredSet: required, budgetBytes, now }) };
}

// okf-core/commands/search.mjs
var TITLE_WEIGHT = 3;
var DESCRIPTION_WEIGHT = 2;
var BODY_WEIGHT = 1;
var BODY_TERM_CAP = 3;
function searchConcepts({ bundle, query, limit = 20, commandPrefix = 'node "$OKF"' }) {
  const terms = tokenize(query);
  if (terms.length === 0) return [];
  const documents = bundle.concepts.map((concept) => ({
    concept,
    title: String(concept.title ?? "").toLowerCase(),
    description: String(concept.description ?? "").toLowerCase(),
    body: conceptBody(concept).toLowerCase()
  }));
  const idf = inverseDocumentFrequency(documents, terms);
  const rows = [];
  for (const document of documents) {
    let score = 0;
    let whyMatched = null;
    for (const term of terms) {
      const titleHits = countOccurrences(document.title, term);
      const descriptionHits = countOccurrences(document.description, term);
      const bodyHits = Math.min(countOccurrences(document.body, term), BODY_TERM_CAP);
      const weighted = titleHits * TITLE_WEIGHT + descriptionHits * DESCRIPTION_WEIGHT + bodyHits * BODY_WEIGHT;
      if (weighted === 0) continue;
      score += weighted * idf.get(term);
      if (!whyMatched || titleHits > 0) whyMatched = whyMatched ?? fieldOf(titleHits, descriptionHits, bodyHits);
    }
    if (score > 0) {
      rows.push({
        id: document.concept.id,
        type: document.concept.type,
        title: document.concept.title,
        score: Number(score.toFixed(3)),
        why_matched: whyMatched,
        snippet: snippet(document.description || document.body, terms),
        expand_command: `${commandPrefix} expand --id ${document.concept.id}`
      });
    }
  }
  return rows.sort((left, right) => right.score - left.score || left.id.localeCompare(right.id)).slice(0, limit);
}
function inverseDocumentFrequency(documents, terms) {
  const idf = /* @__PURE__ */ new Map();
  for (const term of terms) {
    const matches = documents.filter((document) => document.title.includes(term) || document.description.includes(term) || document.body.includes(term)).length;
    idf.set(term, Math.log(1 + documents.length / (1 + matches)));
  }
  return idf;
}
function fieldOf(titleHits, descriptionHits, bodyHits) {
  if (titleHits > 0) return "title";
  if (descriptionHits > 0) return "description";
  return bodyHits > 0 ? "body" : "none";
}
function countOccurrences(text, term) {
  if (!term) return 0;
  let count = 0;
  let index = text.indexOf(term);
  while (index >= 0) {
    count += 1;
    index = text.indexOf(term, index + term.length);
  }
  return count;
}
function tokenize(query) {
  return String(query ?? "").toLowerCase().split(/\s+/).filter((term) => term.length > 0);
}
function snippet(text, terms) {
  const term = terms.find((entry) => text.includes(entry));
  if (!term) return text.slice(0, 120);
  const at2 = text.indexOf(term);
  return text.slice(Math.max(0, at2 - 40), at2 + 80).trim();
}

// okf-core/authoring/index.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
function writeDirectoryIndexes({ bundle, outDir }) {
  const conceptsByDirectory = groupConcepts(bundle);
  const childDirectories = groupChildDirectories(bundle);
  for (const directory of bundle.directories) {
    const lines = [`# ${directory === "" ? "Knowledge" : baseName(directory)}`, ""];
    for (const child of childDirectories.get(directory) ?? []) {
      lines.push(`- [${baseName(child)}](${relativeLink(directory, `${child}/index.md`)})`);
    }
    for (const concept of conceptsByDirectory.get(directory) ?? []) {
      lines.push(`- [${concept.title ?? baseName(concept.path)}](${relativeLink(directory, concept.path)})`);
    }
    lines.push("");
    const path = join(outDir, directory, "index.md");
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, `${lines.join("\n").replace(/\n+$/, "")}
`);
  }
}
function groupConcepts(bundle) {
  const groups = /* @__PURE__ */ new Map();
  for (const concept of bundle.concepts) {
    const directory = directoryOf(concept.path);
    if (!groups.has(directory)) groups.set(directory, []);
    groups.get(directory).push(concept);
  }
  for (const concepts of groups.values()) concepts.sort((left, right) => left.path.localeCompare(right.path));
  return groups;
}
function groupChildDirectories(bundle) {
  const groups = /* @__PURE__ */ new Map();
  for (const directory of bundle.directories) {
    if (directory === "") continue;
    const parent = directoryOf(directory);
    if (!groups.has(parent)) groups.set(parent, []);
    groups.get(parent).push(directory);
  }
  for (const directories of groups.values()) directories.sort();
  return groups;
}

// okf-core/authoring/log.mjs
import { mkdirSync as mkdirSync2, writeFileSync as writeFileSync2 } from "node:fs";
import { join as join2 } from "node:path";
function writeLog({ outDir, entries: entries2 = [] }) {
  const byDate = /* @__PURE__ */ new Map();
  for (const entry of entries2) {
    if (!isDate(entry.date)) throw new Error(`invalid log date: ${entry.date}`);
    if (!byDate.has(entry.date)) byDate.set(entry.date, []);
    byDate.get(entry.date).push(entry.text);
  }
  const dates = [...byDate.keys()].sort((left, right) => right.localeCompare(left));
  const lines = ["# Knowledge Log", ""];
  for (const date of dates) {
    lines.push(`## ${date}`);
    for (const text of byDate.get(date)) lines.push(`- ${text}`);
    lines.push("");
  }
  mkdirSync2(outDir, { recursive: true });
  writeFileSync2(join2(outDir, "log.md"), `${lines.join("\n").replace(/\n+$/, "")}
`);
}
function isDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

// okf-core/render/markdown.mjs
var FORMAT_MARKDOWN = "markdown";
var FORMAT_JSON = "json";
var PAGE_HEADING = "## Page";
var PAGE_TITLE = "# OKF Page";
var BODY_HEADING = "### Body";
var COVERAGE_HEADING = "## Coverage";
var FRONTIER_HEADING = "## Frontier";
var DECISION_HEADING = "## Decision";
var REQUIRED_HEADING = "## Required";
var ARTIFACT_HEADING = "## Artifact";
var EDGES_HEADING = "## Edges";
var ADDITIONAL_HEADING = "## Additional fields";
var ENTRIES_HEADING = "## Entries";
var RESULTS_HEADING = "## Results";
var GENERIC_TITLE = "# OKF Response";
var MIN_FENCE_LENGTH = 3;
var PAGE_DESCRIPTION = "Page identity and body. What this concept is, and the source text the AI must read.";
var COVERAGE_DESCRIPTION = "Facet coverage for the active profile. Whether the response is sufficient, and what is missing if not.";
var FRONTIER_DESCRIPTION = "Every next-hop target. Each line is executable; reason and cost are included.";
var DECISION_DESCRIPTION = "Decision timing and means. When to decide, when to stop, what to run next, and how to go back.";
var REQUIRED_DESCRIPTION = "The complete required closure. Every entry is listed; nothing is truncated.";
var ARTIFACT_DESCRIPTION = "Delivered context. Concepts, byte count, and manifest hashes.";
var EDGES_DESCRIPTION = "Outgoing and incoming links. Each line names the other concept and the relation.";
var ADDITIONAL_DESCRIPTION = "Remaining response fields. Every field is listed so no envelope data is lost.";
var ENTRIES_DESCRIPTION = "Directory entries. Each line carries the command that enters it.";
var RESULTS_DESCRIPTION = "Search results. Each line carries the command that expands it.";
var CORE_KEYS = /* @__PURE__ */ new Set(["protocol", "node", "coverage", "frontier", "guidance", "backTo"]);
var NODE_KEYS = /* @__PURE__ */ new Set(["id", "path", "type", "title", "description", "body", "sources", "trustTier", "freshness"]);
var HANDLED_KEYS = /* @__PURE__ */ new Set([
  ...CORE_KEYS,
  ...NODE_KEYS,
  "required",
  "artifact",
  "outgoing",
  "incoming",
  "edges"
]);
function formatValue(value, format = FORMAT_MARKDOWN) {
  if (format === FORMAT_JSON) return `${JSON.stringify(value)}
`;
  if (format === FORMAT_MARKDOWN) return `${renderValueMarkdown(value)}
`;
  throw Object.assign(
    new Error(`unknown format: ${format}; allowed: ${FORMAT_MARKDOWN}, ${FORMAT_JSON}`),
    { code: "UNKNOWN_FORMAT" }
  );
}
function renderEnvelopeMarkdown(envelope) {
  return [
    renderPage(envelope.node),
    renderCoverage(envelope.coverage),
    renderFrontier(envelope.frontier),
    renderDecision(envelope.guidance, envelope.backTo)
  ].join("\n\n");
}
function renderValueMarkdown(value) {
  if (isTraversalEnvelope(value)) return renderTraversalDocument(value);
  if (Array.isArray(value?.entries)) return renderEntriesDocument(value);
  if (Array.isArray(value?.rows)) return renderResultsDocument(value);
  if (value && Array.isArray(value.required)) return renderRequiredDocument(value);
  return renderGenericDocument(value);
}
function isTraversalEnvelope(value) {
  return Boolean(value && value.protocol === "okf-traversal/v1" && value.coverage && value.guidance);
}
function renderTraversalDocument(envelope) {
  const sections = [];
  if (envelope.required) sections.push(renderRequired(envelope.required));
  if (envelope.artifact) sections.push(renderArtifact(envelope.artifact));
  sections.push(renderEnvelopeMarkdown(envelope));
  const edgeSection = renderEdges(envelope);
  if (edgeSection) sections.push(edgeSection);
  const additionalSection = renderAdditionalFields(envelope);
  if (additionalSection) sections.push(additionalSection);
  return `${PAGE_TITLE} \u2014 \`${envelope.node?.id ?? envelope.id ?? ""}\`

${sections.join("\n\n")}`;
}
function renderPage(node) {
  return [
    PAGE_HEADING,
    "",
    PAGE_DESCRIPTION,
    "",
    `- id: \`${node.id}\``,
    `- type: ${node.type}`,
    `- title: ${node.title}`,
    ...node.description ? [`- description: ${node.description}`] : [],
    `- trustTier: ${renderValueOrNone(node.trustTier)}`,
    `- freshness: ${renderFreshness(node.freshness)}`,
    `- sources: ${renderValueOrNone(collectSourceNames(node.sources))}`,
    "",
    BODY_HEADING,
    "",
    "Verbatim source text the AI must read.",
    "",
    wrapInFence(node.body)
  ].join("\n");
}
function renderCoverage(coverage) {
  return [
    COVERAGE_HEADING,
    "",
    COVERAGE_DESCRIPTION,
    "",
    `- profile: ${coverage.profile}`,
    `- required: ${renderValueOrNone(coverage.requiredFacets)}`,
    `- present: ${renderValueOrNone(coverage.present)}`,
    `- missing: ${renderValueOrNone(coverage.missing)}`,
    `- sufficient: ${coverage.sufficient}`,
    `- insufficient: ${coverage.insufficient}`,
    `- estimatedBytes: ${coverage.estimatedBytes}`,
    `- overfetchRatio: ${coverage.overfetchRatio}`
  ].join("\n");
}
function renderFrontier(frontier) {
  const lines = frontier.length === 0 ? ["none"] : frontier.map((entry, index) => [
    `${index + 1}. \`${entry.id}\``,
    entry.type,
    entry.kind,
    entry.why,
    `\`${entry.command}\``,
    `${entry.estBytes} B`,
    `priority ${entry.priority}`
  ].join(" \u2014 "));
  return [FRONTIER_HEADING, "", FRONTIER_DESCRIPTION, "", ...lines].join("\n");
}
function renderDecision(guidance, backTo) {
  return [
    DECISION_HEADING,
    "",
    DECISION_DESCRIPTION,
    "",
    `- state: ${guidance.state} \u2014 ${guidance.reason}`,
    `- decideAfter: ${guidance.decideAfter}`,
    `- stopWhen: ${guidance.stopWhen}`,
    `- mustRun: ${guidance.mustRun ? `\`${guidance.mustRun}\`` : "none"}`,
    `- hop: ${guidance.hop} / maxHops: ${guidance.maxHops}`,
    `- budget: ${guidance.budget.bytesUsed} B used / ${guidance.budget.bytesLimit ?? "no limit"}`,
    `- ifBack: \`${guidance.ifBack}\``,
    `- backTo: ${renderValueOrNone(backTo)}`
  ].join("\n");
}
function renderRequired(required) {
  const lines = [REQUIRED_HEADING, "", REQUIRED_DESCRIPTION, ""];
  for (const [key, value] of Object.entries(required)) {
    if (key === "records") continue;
    lines.push(`- ${key}: ${renderValueOrNone(value)}`);
  }
  const records = required.records ?? [];
  lines.push(`- records: ${records.length === 0 ? "none" : records.length}`);
  records.forEach((record, index) => {
    lines.push("", `### Record ${index + 1}`, "");
    for (const [key, value] of Object.entries(record)) {
      lines.push(...renderField(key, value));
    }
  });
  return lines.join("\n");
}
function renderArtifact(artifact) {
  const lines = [ARTIFACT_HEADING, "", ARTIFACT_DESCRIPTION, ""];
  if (Array.isArray(artifact.concepts)) lines.push(`- concepts: ${renderValueOrNone(artifact.concepts)}`);
  if (artifact.bytes !== void 0) lines.push(`- bytes: ${artifact.bytes}`);
  if (artifact.manifest) {
    lines.push(`- manifest bytes: ${artifact.manifest.bytes}`);
    lines.push(`- manifest limit: ${artifact.manifest.limit}`);
    for (const [id, hash] of artifact.manifest.hashes ?? []) {
      lines.push(`- \`${id}\`: ${hash}`);
    }
  }
  return lines.join("\n");
}
function renderEdges(envelope) {
  const groups = [];
  if (Array.isArray(envelope.outgoing)) groups.push(["outgoing", envelope.outgoing]);
  if (Array.isArray(envelope.incoming)) groups.push(["incoming", envelope.incoming]);
  if (Array.isArray(envelope.edges)) groups.push(["edges", envelope.edges]);
  if (groups.length === 0) return null;
  const lines = [EDGES_HEADING, "", EDGES_DESCRIPTION, ""];
  for (const [label, edges] of groups) {
    lines.push(`- ${label}: ${edges.length === 0 ? "none" : edges.length}`);
    for (const edge of edges) lines.push(`  - ${renderInline(edge)}`);
  }
  return lines.join("\n");
}
function renderAdditionalFields(envelope) {
  const extraKeys = Object.keys(envelope).filter((key) => !HANDLED_KEYS.has(key));
  if (extraKeys.length === 0) return null;
  const lines = [ADDITIONAL_HEADING, "", ADDITIONAL_DESCRIPTION, ""];
  for (const key of extraKeys) lines.push(...renderField(key, envelope[key]));
  return lines.join("\n");
}
function renderEntriesDocument(value) {
  const lines = [ENTRIES_HEADING, "", ENTRIES_DESCRIPTION, ""];
  if (value.path !== void 0) lines.push(`- path: ${value.path}`);
  lines.push(`- count: ${value.entries.length}`);
  value.entries.forEach((entry, index) => {
    const trailing = [entry.kind, `\`${entry.command}\``].filter(Boolean).join(" \u2014 ");
    lines.push(`${index + 1}. \`${entry.path}\` \u2014 ${trailing}`);
  });
  return `${PAGE_TITLE} \u2014 Directory

${lines.join("\n")}`;
}
function renderResultsDocument(value) {
  const lines = [RESULTS_HEADING, "", RESULTS_DESCRIPTION, ""];
  if (value.query !== void 0) lines.push(`- query: ${value.query}`);
  lines.push(`- count: ${value.rows.length}`);
  value.rows.forEach((row, index) => {
    const trailing = [row.title, `\`${row.expand_command}\``].filter(Boolean).join(" \u2014 ");
    lines.push(`${index + 1}. \`${row.id}\` \u2014 ${trailing}`);
  });
  return `${PAGE_TITLE} \u2014 Search

${lines.join("\n")}`;
}
function renderRequiredDocument(value) {
  return `${PAGE_TITLE} \u2014 Required

${renderRequired(value)}`;
}
function renderGenericDocument(value) {
  const sections = [];
  for (const [key, item] of Object.entries(value ?? {})) {
    sections.push(...renderField(key, item));
  }
  return `${GENERIC_TITLE}

${sections.join("\n")}`;
}
function renderField(key, value) {
  if (typeof value === "string" && value.includes("\n")) {
    return [`- ${key}:`, "", wrapInFence(value)];
  }
  if (Array.isArray(value)) {
    const lines = [`- ${key}: ${value.length === 0 ? "none" : value.length}`];
    value.forEach((item, index) => lines.push(`  ${index + 1}. ${renderInline(item)}`));
    return lines;
  }
  if (value && typeof value === "object") {
    return [`- ${key}: ${renderInline(value)}`];
  }
  return [`- ${key}: ${renderValueOrNone(value)}`];
}
function renderInline(value) {
  if (value === null || value === void 0) return "none";
  if (Array.isArray(value)) return value.length === 0 ? "none" : value.map((item) => renderInline(item)).join(", ");
  if (typeof value === "object") {
    return Object.entries(value).map(([key, item]) => `${key}=${renderInline(item)}`).join("; ");
  }
  return String(value);
}
function renderFreshness(freshness) {
  if (!freshness) return "none";
  return `status=${freshness.status}, stale=${freshness.stale}, staleAfter=${renderValueOrNone(freshness.staleAfter)}`;
}
function collectSourceNames(sources) {
  return (sources ?? []).map((source) => source?.resource ?? source);
}
function renderValueOrNone(value) {
  if (value === null || value === void 0) return "none";
  if (Array.isArray(value)) return value.length === 0 ? "none" : value.map((item) => renderInline(item)).join(", ");
  if (typeof value === "object") return renderInline(value);
  return String(value);
}
function wrapInFence(text) {
  const content = String(text ?? "");
  const longestRun = Math.max(0, ...(content.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(Math.max(MIN_FENCE_LENGTH, longestRun + 1));
  return `${fence}markdown
${content}
${fence}`;
}

// okf-core/cli.mjs
async function main(argv = process.argv.slice(2)) {
  const [command, ...rest] = argv;
  const options = parseArgs(rest);
  if (!command) return fail("MISSING_COMMAND", void 0, 2);
  options.root = options.root ?? defaultRoot();
  try {
    const bundle = await loadBundle(options.root);
    return runCommand(command, options, bundle);
  } catch (error) {
    const exitCode = error.code === "UNKNOWN_CONCEPT" ? 2 : 1;
    return fail(error.code ?? "OKF_ERROR", error.message, exitCode);
  }
}
function defaultRoot() {
  return join3(fileURLToPath(new URL("..", import.meta.url)), "okf");
}
function runCommand(command, options, bundle) {
  const now = parseNow(options.now);
  const profile = options.profile ?? "okf-wiki";
  const stack = entries(options.from);
  const format = options.format ?? resolveDefaultFormat(command);
  if (command === "list") return print({ entries: listCommandEntries(listDirectory(bundle, options.path ?? "")) }, format);
  if (command === "show" || command === "page" || command === "expand") {
    return print(showConcept({
      bundle,
      id: options.id ?? options._[0],
      now,
      profile,
      hop: Number(options.hop ?? 0),
      stack
    }), format);
  }
  if (command === "outgoing") {
    const id = options.id ?? options._[0];
    return print(withEnvelope({ id, edges: outgoingEdges({ bundle, id }), page: buildTraversal({ bundle, id, profile }) }), format);
  }
  if (command === "incoming") {
    const id = options.id ?? options._[0];
    return print(withEnvelope({ id, edges: incomingEdges({ bundle, id }), page: buildTraversal({ bundle, id, profile }) }), format);
  }
  if (command === "neighbors") {
    const id = options.id ?? options._[0];
    return print(withEnvelope({ id, edges: neighborEdges({ bundle, id }), page: buildTraversal({ bundle, id, profile }) }), format);
  }
  if (command === "resolve") {
    return print(resolveReference({ fromPath: options._[0], rawTarget: options._[1], root: options.root, files: bundle.files }), format);
  }
  if (command === "search" || command === "ask") {
    return print({ query: options.query ?? "", rows: searchConcepts({ bundle, query: options.query ?? "" }) }, format);
  }
  if (command === "required") return print(requiredSet({ bundle, entryIds: entries(options.entry) }), format);
  if (command === "context") {
    const entryIds = entries(options.entry);
    const result = contextArtifact({
      bundle,
      entryIds,
      budgetBytes: options.budget ? Number(options.budget) : void 0,
      now
    });
    const page = entryIds.length === 1 ? buildTraversal({ bundle, id: entryIds[0], profile, payloadIds: result.artifact.concepts.map((concept) => concept.id), now }) : null;
    return print(page ? {
      ...result,
      protocol: page.protocol,
      node: page.node,
      coverage: page.coverage,
      frontier: page.frontier,
      guidance: page.guidance,
      backTo: page.backTo
    } : result, format);
  }
  if (command === "validate" || command === "lint") {
    const mode = command === "lint" ? "lint" : options.mode ?? "conformance";
    const findings = runValidation({ bundle, mode, now });
    print({ mode, findings }, format);
    return findings.length === 0 ? 0 : 1;
  }
  if (command === "trust") {
    const rows = bundle.concepts.filter((concept) => !options.tier || concept.trustTier === options.tier).map((concept) => ({ id: concept.id, tier: concept.trustTier }));
    return print({ rows }, format);
  }
  if (command === "freshness") {
    const rows = bundle.concepts.filter((concept) => concept.isStale(now)).map((concept) => ({ id: concept.id, status: concept.status, staleAfter: concept.staleAfter ?? null }));
    return print({ rows }, format);
  }
  if (command === "sources") {
    const concept = requireConcept(bundle, options.id ?? options._[0]);
    return print({ id: concept.id, sources: concept.sources }, format);
  }
  if (command === "rebuild") return rebuild({ bundle, root: options.root, date: options.date, format });
  return fail("UNKNOWN_COMMAND", void 0, 2);
}
function rebuild({ bundle, root, date, format }) {
  const temporary = mkdtempSync(join3(tmpdir(), "okf-rebuild-"));
  try {
    writeDirectoryIndexes({ bundle, outDir: temporary });
    const logPath = join3(root, "..", "source", "okf-log.json");
    const entries2 = existsSync(logPath) ? JSON.parse(readFileSync(logPath, "utf8")).entries : [{ date: date ?? "1970-01-01", text: "rebuild" }];
    writeLog({ outDir: temporary, entries: entries2 });
    for (const file of ["index.md", "log.md"]) {
      const actual = readFileSync(join3(root, file), "utf8");
      const rebuilt = readFileSync(join3(temporary, file), "utf8");
      if (actual !== rebuilt) {
        return fail("NON_DETERMINISTIC", `${file} differs from rebuild`);
      }
    }
    return print({ ok: true, rebuilt: ["index.md", "log.md"] }, format);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}
function parseArgs(args) {
  const options = { _: [] };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (!argument.startsWith("--")) {
      options._.push(argument);
      continue;
    }
    const body = argument.slice(2);
    const equals = body.indexOf("=");
    if (equals >= 0) options[body.slice(0, equals)] = body.slice(equals + 1);
    else if (index + 1 < args.length && !args[index + 1].startsWith("--")) options[body] = args[++index];
    else options[body] = true;
  }
  return options;
}
function entries(value) {
  return String(value ?? "").split(",").map((entry) => entry.trim()).filter(Boolean);
}
function parseNow(value) {
  if (!value || value === true) return /* @__PURE__ */ new Date();
  return /* @__PURE__ */ new Date(`${value}T00:00:00Z`);
}
var MACHINE_COMMANDS = /* @__PURE__ */ new Set(["validate", "lint", "trust", "freshness", "sources", "rebuild"]);
function resolveDefaultFormat(command) {
  return MACHINE_COMMANDS.has(command) ? FORMAT_JSON : FORMAT_MARKDOWN;
}
function print(value, format) {
  try {
    process.stdout.write(formatValue(value, format));
    return 0;
  } catch (error) {
    if (error.code === "UNKNOWN_FORMAT") return fail("UNKNOWN_FORMAT", error.message, 1);
    throw error;
  }
}
function listCommandEntries(entries2, prefix = 'node "$OKF"') {
  return entries2.map((entry) => ({ ...entry, command: entryCommand(entry, prefix) }));
}
function entryCommand(entry, prefix) {
  if (entry.kind === "concept") return `${prefix} expand --id ${entry.id}`;
  if (entry.kind === "directory") return `${prefix} list --path ${entry.path}`;
  const parentDirectory = entry.path.includes("/") ? entry.path.slice(0, entry.path.lastIndexOf("/")) : "/";
  return `${prefix} list --path ${parentDirectory}`;
}
function withEnvelope({ id, edges, page }) {
  return {
    id,
    edges,
    protocol: page.protocol,
    node: page.node,
    coverage: page.coverage,
    frontier: page.frontier,
    guidance: page.guidance,
    backTo: page.backTo
  };
}
function fail(code, message = code, exitCode = 1) {
  process.stderr.write(`${JSON.stringify({ code, message })}
`);
  return exitCode;
}
if (process.argv[1] && process.argv[1].endsWith("/okf-core/cli.mjs") && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  main().then((code) => {
    process.exitCode = code;
  });
}

// scripts/cli.mjs
process.exitCode = await main();
