#!/usr/bin/env node
import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});
var __commonJS = (cb, mod) => function __require2() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// ../node_modules/yaml/dist/nodes/identity.js
var require_identity = __commonJS({
  "../node_modules/yaml/dist/nodes/identity.js"(exports) {
    "use strict";
    var ALIAS = /* @__PURE__ */ Symbol.for("yaml.alias");
    var DOC = /* @__PURE__ */ Symbol.for("yaml.document");
    var MAP = /* @__PURE__ */ Symbol.for("yaml.map");
    var PAIR = /* @__PURE__ */ Symbol.for("yaml.pair");
    var SCALAR = /* @__PURE__ */ Symbol.for("yaml.scalar");
    var SEQ = /* @__PURE__ */ Symbol.for("yaml.seq");
    var NODE_TYPE = /* @__PURE__ */ Symbol.for("yaml.node.type");
    var isAlias = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === ALIAS;
    var isDocument = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === DOC;
    var isMap = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === MAP;
    var isPair = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === PAIR;
    var isScalar = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SCALAR;
    var isSeq = (node) => !!node && typeof node === "object" && node[NODE_TYPE] === SEQ;
    function isCollection(node) {
      if (node && typeof node === "object")
        switch (node[NODE_TYPE]) {
          case MAP:
          case SEQ:
            return true;
        }
      return false;
    }
    function isNode(node) {
      if (node && typeof node === "object")
        switch (node[NODE_TYPE]) {
          case ALIAS:
          case MAP:
          case SCALAR:
          case SEQ:
            return true;
        }
      return false;
    }
    var hasAnchor = (node) => (isScalar(node) || isCollection(node)) && !!node.anchor;
    exports.ALIAS = ALIAS;
    exports.DOC = DOC;
    exports.MAP = MAP;
    exports.NODE_TYPE = NODE_TYPE;
    exports.PAIR = PAIR;
    exports.SCALAR = SCALAR;
    exports.SEQ = SEQ;
    exports.hasAnchor = hasAnchor;
    exports.isAlias = isAlias;
    exports.isCollection = isCollection;
    exports.isDocument = isDocument;
    exports.isMap = isMap;
    exports.isNode = isNode;
    exports.isPair = isPair;
    exports.isScalar = isScalar;
    exports.isSeq = isSeq;
  }
});

// ../node_modules/yaml/dist/visit.js
var require_visit = __commonJS({
  "../node_modules/yaml/dist/visit.js"(exports) {
    "use strict";
    var identity = require_identity();
    var BREAK = /* @__PURE__ */ Symbol("break visit");
    var SKIP = /* @__PURE__ */ Symbol("skip children");
    var REMOVE = /* @__PURE__ */ Symbol("remove node");
    function visit(node, visitor) {
      const visitor_ = initVisitor(visitor);
      if (identity.isDocument(node)) {
        const cd = visit_(null, node.contents, visitor_, Object.freeze([node]));
        if (cd === REMOVE)
          node.contents = null;
      } else
        visit_(null, node, visitor_, Object.freeze([]));
    }
    visit.BREAK = BREAK;
    visit.SKIP = SKIP;
    visit.REMOVE = REMOVE;
    function visit_(key, node, visitor, path) {
      const ctrl = callVisitor(key, node, visitor, path);
      if (identity.isNode(ctrl) || identity.isPair(ctrl)) {
        replaceNode(key, path, ctrl);
        return visit_(key, ctrl, visitor, path);
      }
      if (typeof ctrl !== "symbol") {
        if (identity.isCollection(node)) {
          path = Object.freeze(path.concat(node));
          for (let i = 0; i < node.items.length; ++i) {
            const ci = visit_(i, node.items[i], visitor, path);
            if (typeof ci === "number")
              i = ci - 1;
            else if (ci === BREAK)
              return BREAK;
            else if (ci === REMOVE) {
              node.items.splice(i, 1);
              i -= 1;
            }
          }
        } else if (identity.isPair(node)) {
          path = Object.freeze(path.concat(node));
          const ck = visit_("key", node.key, visitor, path);
          if (ck === BREAK)
            return BREAK;
          else if (ck === REMOVE)
            node.key = null;
          const cv = visit_("value", node.value, visitor, path);
          if (cv === BREAK)
            return BREAK;
          else if (cv === REMOVE)
            node.value = null;
        }
      }
      return ctrl;
    }
    async function visitAsync(node, visitor) {
      const visitor_ = initVisitor(visitor);
      if (identity.isDocument(node)) {
        const cd = await visitAsync_(null, node.contents, visitor_, Object.freeze([node]));
        if (cd === REMOVE)
          node.contents = null;
      } else
        await visitAsync_(null, node, visitor_, Object.freeze([]));
    }
    visitAsync.BREAK = BREAK;
    visitAsync.SKIP = SKIP;
    visitAsync.REMOVE = REMOVE;
    async function visitAsync_(key, node, visitor, path) {
      const ctrl = await callVisitor(key, node, visitor, path);
      if (identity.isNode(ctrl) || identity.isPair(ctrl)) {
        replaceNode(key, path, ctrl);
        return visitAsync_(key, ctrl, visitor, path);
      }
      if (typeof ctrl !== "symbol") {
        if (identity.isCollection(node)) {
          path = Object.freeze(path.concat(node));
          for (let i = 0; i < node.items.length; ++i) {
            const ci = await visitAsync_(i, node.items[i], visitor, path);
            if (typeof ci === "number")
              i = ci - 1;
            else if (ci === BREAK)
              return BREAK;
            else if (ci === REMOVE) {
              node.items.splice(i, 1);
              i -= 1;
            }
          }
        } else if (identity.isPair(node)) {
          path = Object.freeze(path.concat(node));
          const ck = await visitAsync_("key", node.key, visitor, path);
          if (ck === BREAK)
            return BREAK;
          else if (ck === REMOVE)
            node.key = null;
          const cv = await visitAsync_("value", node.value, visitor, path);
          if (cv === BREAK)
            return BREAK;
          else if (cv === REMOVE)
            node.value = null;
        }
      }
      return ctrl;
    }
    function initVisitor(visitor) {
      if (typeof visitor === "object" && (visitor.Collection || visitor.Node || visitor.Value)) {
        return Object.assign({
          Alias: visitor.Node,
          Map: visitor.Node,
          Scalar: visitor.Node,
          Seq: visitor.Node
        }, visitor.Value && {
          Map: visitor.Value,
          Scalar: visitor.Value,
          Seq: visitor.Value
        }, visitor.Collection && {
          Map: visitor.Collection,
          Seq: visitor.Collection
        }, visitor);
      }
      return visitor;
    }
    function callVisitor(key, node, visitor, path) {
      if (typeof visitor === "function")
        return visitor(key, node, path);
      if (identity.isMap(node))
        return visitor.Map?.(key, node, path);
      if (identity.isSeq(node))
        return visitor.Seq?.(key, node, path);
      if (identity.isPair(node))
        return visitor.Pair?.(key, node, path);
      if (identity.isScalar(node))
        return visitor.Scalar?.(key, node, path);
      if (identity.isAlias(node))
        return visitor.Alias?.(key, node, path);
      return void 0;
    }
    function replaceNode(key, path, node) {
      const parent = path[path.length - 1];
      if (identity.isCollection(parent)) {
        parent.items[key] = node;
      } else if (identity.isPair(parent)) {
        if (key === "key")
          parent.key = node;
        else
          parent.value = node;
      } else if (identity.isDocument(parent)) {
        parent.contents = node;
      } else {
        const pt = identity.isAlias(parent) ? "alias" : "scalar";
        throw new Error(`Cannot replace node with ${pt} parent`);
      }
    }
    exports.visit = visit;
    exports.visitAsync = visitAsync;
  }
});

// ../node_modules/yaml/dist/doc/directives.js
var require_directives = __commonJS({
  "../node_modules/yaml/dist/doc/directives.js"(exports) {
    "use strict";
    var identity = require_identity();
    var visit = require_visit();
    var escapeChars = {
      "!": "%21",
      ",": "%2C",
      "[": "%5B",
      "]": "%5D",
      "{": "%7B",
      "}": "%7D"
    };
    var escapeTagName = (tn) => tn.replace(/[!,[\]{}]/g, (ch) => escapeChars[ch]);
    var Directives = class _Directives {
      constructor(yaml, tags) {
        this.docStart = null;
        this.docEnd = false;
        this.yaml = Object.assign({}, _Directives.defaultYaml, yaml);
        this.tags = Object.assign({}, _Directives.defaultTags, tags);
      }
      clone() {
        const copy = new _Directives(this.yaml, this.tags);
        copy.docStart = this.docStart;
        return copy;
      }
      /**
       * During parsing, get a Directives instance for the current document and
       * update the stream state according to the current version's spec.
       */
      atDocument() {
        const res = new _Directives(this.yaml, this.tags);
        switch (this.yaml.version) {
          case "1.1":
            this.atNextDocument = true;
            break;
          case "1.2":
            this.atNextDocument = false;
            this.yaml = {
              explicit: _Directives.defaultYaml.explicit,
              version: "1.2"
            };
            this.tags = Object.assign({}, _Directives.defaultTags);
            break;
        }
        return res;
      }
      /**
       * @param onError - May be called even if the action was successful
       * @returns `true` on success
       */
      add(line, onError) {
        if (this.atNextDocument) {
          this.yaml = { explicit: _Directives.defaultYaml.explicit, version: "1.1" };
          this.tags = Object.assign({}, _Directives.defaultTags);
          this.atNextDocument = false;
        }
        const parts = line.trim().split(/[ \t]+/);
        const name = parts.shift();
        switch (name) {
          case "%TAG": {
            if (parts.length !== 2) {
              onError(0, "%TAG directive should contain exactly two parts");
              if (parts.length < 2)
                return false;
            }
            const [handle, prefix] = parts;
            this.tags[handle] = prefix;
            return true;
          }
          case "%YAML": {
            this.yaml.explicit = true;
            if (parts.length !== 1) {
              onError(0, "%YAML directive should contain exactly one part");
              return false;
            }
            const [version] = parts;
            if (version === "1.1" || version === "1.2") {
              this.yaml.version = version;
              return true;
            } else {
              const isValid = /^\d+\.\d+$/.test(version);
              onError(6, `Unsupported YAML version ${version}`, isValid);
              return false;
            }
          }
          default:
            onError(0, `Unknown directive ${name}`, true);
            return false;
        }
      }
      /**
       * Resolves a tag, matching handles to those defined in %TAG directives.
       *
       * @returns Resolved tag, which may also be the non-specific tag `'!'` or a
       *   `'!local'` tag, or `null` if unresolvable.
       */
      tagName(source, onError) {
        if (source === "!")
          return "!";
        if (source[0] !== "!") {
          onError(`Not a valid tag: ${source}`);
          return null;
        }
        if (source[1] === "<") {
          const verbatim = source.slice(2, -1);
          if (verbatim === "!" || verbatim === "!!") {
            onError(`Verbatim tags aren't resolved, so ${source} is invalid.`);
            return null;
          }
          if (source[source.length - 1] !== ">")
            onError("Verbatim tags must end with a >");
          return verbatim;
        }
        const [, handle, suffix] = source.match(/^(.*!)([^!]*)$/s);
        if (!suffix)
          onError(`The ${source} tag has no suffix`);
        const prefix = this.tags[handle];
        if (prefix) {
          try {
            return prefix + decodeURIComponent(suffix);
          } catch (error) {
            onError(String(error));
            return null;
          }
        }
        if (handle === "!")
          return source;
        onError(`Could not resolve tag: ${source}`);
        return null;
      }
      /**
       * Given a fully resolved tag, returns its printable string form,
       * taking into account current tag prefixes and defaults.
       */
      tagString(tag) {
        for (const [handle, prefix] of Object.entries(this.tags)) {
          if (tag.startsWith(prefix))
            return handle + escapeTagName(tag.substring(prefix.length));
        }
        return tag[0] === "!" ? tag : `!<${tag}>`;
      }
      toString(doc) {
        const lines = this.yaml.explicit ? [`%YAML ${this.yaml.version || "1.2"}`] : [];
        const tagEntries = Object.entries(this.tags);
        let tagNames;
        if (doc && tagEntries.length > 0 && identity.isNode(doc.contents)) {
          const tags = {};
          visit.visit(doc.contents, (_key, node) => {
            if (identity.isNode(node) && node.tag)
              tags[node.tag] = true;
          });
          tagNames = Object.keys(tags);
        } else
          tagNames = [];
        for (const [handle, prefix] of tagEntries) {
          if (handle === "!!" && prefix === "tag:yaml.org,2002:")
            continue;
          if (!doc || tagNames.some((tn) => tn.startsWith(prefix)))
            lines.push(`%TAG ${handle} ${prefix}`);
        }
        return lines.join("\n");
      }
    };
    Directives.defaultYaml = { explicit: false, version: "1.2" };
    Directives.defaultTags = { "!!": "tag:yaml.org,2002:" };
    exports.Directives = Directives;
  }
});

// ../node_modules/yaml/dist/doc/anchors.js
var require_anchors = __commonJS({
  "../node_modules/yaml/dist/doc/anchors.js"(exports) {
    "use strict";
    var identity = require_identity();
    var visit = require_visit();
    function anchorIsValid(anchor) {
      if (/[\x00-\x19\s,[\]{}]/.test(anchor)) {
        const sa = JSON.stringify(anchor);
        const msg = `Anchor must not contain whitespace or control characters: ${sa}`;
        throw new Error(msg);
      }
      return true;
    }
    function anchorNames(root) {
      const anchors = /* @__PURE__ */ new Set();
      visit.visit(root, {
        Value(_key, node) {
          if (node.anchor)
            anchors.add(node.anchor);
        }
      });
      return anchors;
    }
    function findNewAnchor(prefix, exclude) {
      for (let i = 1; true; ++i) {
        const name = `${prefix}${i}`;
        if (!exclude.has(name))
          return name;
      }
    }
    function createNodeAnchors(doc, prefix) {
      const aliasObjects = [];
      const sourceObjects = /* @__PURE__ */ new Map();
      let prevAnchors = null;
      return {
        onAnchor: (source) => {
          aliasObjects.push(source);
          prevAnchors ?? (prevAnchors = anchorNames(doc));
          const anchor = findNewAnchor(prefix, prevAnchors);
          prevAnchors.add(anchor);
          return anchor;
        },
        /**
         * With circular references, the source node is only resolved after all
         * of its child nodes are. This is why anchors are set only after all of
         * the nodes have been created.
         */
        setAnchors: () => {
          for (const source of aliasObjects) {
            const ref = sourceObjects.get(source);
            if (typeof ref === "object" && ref.anchor && (identity.isScalar(ref.node) || identity.isCollection(ref.node))) {
              ref.node.anchor = ref.anchor;
            } else {
              const error = new Error("Failed to resolve repeated object (this should not happen)");
              error.source = source;
              throw error;
            }
          }
        },
        sourceObjects
      };
    }
    exports.anchorIsValid = anchorIsValid;
    exports.anchorNames = anchorNames;
    exports.createNodeAnchors = createNodeAnchors;
    exports.findNewAnchor = findNewAnchor;
  }
});

// ../node_modules/yaml/dist/doc/applyReviver.js
var require_applyReviver = __commonJS({
  "../node_modules/yaml/dist/doc/applyReviver.js"(exports) {
    "use strict";
    function applyReviver(reviver, obj, key, val) {
      if (val && typeof val === "object") {
        if (Array.isArray(val)) {
          for (let i = 0, len = val.length; i < len; ++i) {
            const v0 = val[i];
            const v1 = applyReviver(reviver, val, String(i), v0);
            if (v1 === void 0)
              delete val[i];
            else if (v1 !== v0)
              val[i] = v1;
          }
        } else if (val instanceof Map) {
          for (const k of Array.from(val.keys())) {
            const v0 = val.get(k);
            const v1 = applyReviver(reviver, val, k, v0);
            if (v1 === void 0)
              val.delete(k);
            else if (v1 !== v0)
              val.set(k, v1);
          }
        } else if (val instanceof Set) {
          for (const v0 of Array.from(val)) {
            const v1 = applyReviver(reviver, val, v0, v0);
            if (v1 === void 0)
              val.delete(v0);
            else if (v1 !== v0) {
              val.delete(v0);
              val.add(v1);
            }
          }
        } else {
          for (const [k, v0] of Object.entries(val)) {
            const v1 = applyReviver(reviver, val, k, v0);
            if (v1 === void 0)
              delete val[k];
            else if (v1 !== v0)
              val[k] = v1;
          }
        }
      }
      return reviver.call(obj, key, val);
    }
    exports.applyReviver = applyReviver;
  }
});

// ../node_modules/yaml/dist/nodes/toJS.js
var require_toJS = __commonJS({
  "../node_modules/yaml/dist/nodes/toJS.js"(exports) {
    "use strict";
    var identity = require_identity();
    function toJS(value, arg, ctx) {
      if (Array.isArray(value))
        return value.map((v, i) => toJS(v, String(i), ctx));
      if (value && typeof value.toJSON === "function") {
        if (!ctx || !identity.hasAnchor(value))
          return value.toJSON(arg, ctx);
        const data = { aliasCount: 0, count: 1, res: void 0 };
        ctx.anchors.set(value, data);
        ctx.onCreate = (res2) => {
          data.res = res2;
          delete ctx.onCreate;
        };
        const res = value.toJSON(arg, ctx);
        if (ctx.onCreate)
          ctx.onCreate(res);
        return res;
      }
      if (typeof value === "bigint" && !ctx?.keep)
        return Number(value);
      return value;
    }
    exports.toJS = toJS;
  }
});

// ../node_modules/yaml/dist/nodes/Node.js
var require_Node = __commonJS({
  "../node_modules/yaml/dist/nodes/Node.js"(exports) {
    "use strict";
    var applyReviver = require_applyReviver();
    var identity = require_identity();
    var toJS = require_toJS();
    var NodeBase = class {
      constructor(type) {
        Object.defineProperty(this, identity.NODE_TYPE, { value: type });
      }
      /** Create a copy of this node.  */
      clone() {
        const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
        if (this.range)
          copy.range = this.range.slice();
        return copy;
      }
      /** A plain JavaScript representation of this node. */
      toJS(doc, { mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
        if (!identity.isDocument(doc))
          throw new TypeError("A document argument is required");
        const ctx = {
          anchors: /* @__PURE__ */ new Map(),
          doc,
          keep: true,
          mapAsMap: mapAsMap === true,
          mapKeyWarned: false,
          maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
        };
        const res = toJS.toJS(this, "", ctx);
        if (typeof onAnchor === "function")
          for (const { count, res: res2 } of ctx.anchors.values())
            onAnchor(res2, count);
        return typeof reviver === "function" ? applyReviver.applyReviver(reviver, { "": res }, "", res) : res;
      }
    };
    exports.NodeBase = NodeBase;
  }
});

// ../node_modules/yaml/dist/nodes/Alias.js
var require_Alias = __commonJS({
  "../node_modules/yaml/dist/nodes/Alias.js"(exports) {
    "use strict";
    var anchors = require_anchors();
    var visit = require_visit();
    var identity = require_identity();
    var Node = require_Node();
    var toJS = require_toJS();
    var Alias = class extends Node.NodeBase {
      constructor(source) {
        super(identity.ALIAS);
        this.source = source;
        Object.defineProperty(this, "tag", {
          set() {
            throw new Error("Alias nodes cannot have tags");
          }
        });
      }
      /**
       * Resolve the value of this alias within `doc`, finding the last
       * instance of the `source` anchor before this node.
       */
      resolve(doc, ctx) {
        if (ctx?.maxAliasCount === 0)
          throw new ReferenceError("Alias resolution is disabled");
        let nodes;
        if (ctx?.aliasResolveCache) {
          nodes = ctx.aliasResolveCache;
        } else {
          nodes = [];
          visit.visit(doc, {
            Node: (_key, node) => {
              if (identity.isAlias(node) || identity.hasAnchor(node))
                nodes.push(node);
            }
          });
          if (ctx)
            ctx.aliasResolveCache = nodes;
        }
        let found = void 0;
        for (const node of nodes) {
          if (node === this)
            break;
          if (node.anchor === this.source)
            found = node;
        }
        if (found && ctx) {
          const { anchors: anchors2, doc: doc2, maxAliasCount } = ctx;
          let data = anchors2.get(found);
          if (!data) {
            toJS.toJS(found, null, ctx);
            data = anchors2.get(found);
          }
          if (data?.res === void 0) {
            const msg = "This should not happen: Alias anchor was not resolved?";
            throw new ReferenceError(msg);
          }
          if (maxAliasCount >= 0) {
            data.count += 1;
            if (data.aliasCount === 0)
              data.aliasCount = getAliasCount(doc2, found, anchors2);
            if (data.count * data.aliasCount > maxAliasCount) {
              const msg = "Excessive alias count indicates a resource exhaustion attack";
              throw new ReferenceError(msg);
            }
          }
        }
        return found;
      }
      toJSON(_arg, ctx) {
        if (!ctx)
          return { source: this.source };
        const source = this.resolve(ctx.doc, ctx);
        if (!source) {
          const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
          throw new ReferenceError(msg);
        }
        return ctx.anchors.get(source).res;
      }
      toString(ctx, _onComment, _onChompKeep) {
        const src = `*${this.source}`;
        if (ctx) {
          anchors.anchorIsValid(this.source);
          if (ctx.options.verifyAliasOrder && !ctx.anchors.has(this.source)) {
            const msg = `Unresolved alias (the anchor must be set before the alias): ${this.source}`;
            throw new Error(msg);
          }
          if (ctx.implicitKey)
            return `${src} `;
        }
        return src;
      }
    };
    function getAliasCount(doc, node, anchors2) {
      if (identity.isAlias(node)) {
        const source = node.resolve(doc);
        const anchor = anchors2 && source && anchors2.get(source);
        return anchor ? anchor.count * anchor.aliasCount : 0;
      } else if (identity.isCollection(node)) {
        let count = 0;
        for (const item of node.items) {
          const c = getAliasCount(doc, item, anchors2);
          if (c > count)
            count = c;
        }
        return count;
      } else if (identity.isPair(node)) {
        const kc = getAliasCount(doc, node.key, anchors2);
        const vc = getAliasCount(doc, node.value, anchors2);
        return Math.max(kc, vc);
      }
      return 1;
    }
    exports.Alias = Alias;
  }
});

// ../node_modules/yaml/dist/nodes/Scalar.js
var require_Scalar = __commonJS({
  "../node_modules/yaml/dist/nodes/Scalar.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Node = require_Node();
    var toJS = require_toJS();
    var isScalarValue = (value) => !value || typeof value !== "function" && typeof value !== "object";
    var Scalar = class extends Node.NodeBase {
      constructor(value) {
        super(identity.SCALAR);
        this.value = value;
      }
      toJSON(arg, ctx) {
        return ctx?.keep ? this.value : toJS.toJS(this.value, arg, ctx);
      }
      toString() {
        return String(this.value);
      }
    };
    Scalar.BLOCK_FOLDED = "BLOCK_FOLDED";
    Scalar.BLOCK_LITERAL = "BLOCK_LITERAL";
    Scalar.PLAIN = "PLAIN";
    Scalar.QUOTE_DOUBLE = "QUOTE_DOUBLE";
    Scalar.QUOTE_SINGLE = "QUOTE_SINGLE";
    exports.Scalar = Scalar;
    exports.isScalarValue = isScalarValue;
  }
});

// ../node_modules/yaml/dist/doc/createNode.js
var require_createNode = __commonJS({
  "../node_modules/yaml/dist/doc/createNode.js"(exports) {
    "use strict";
    var Alias = require_Alias();
    var identity = require_identity();
    var Scalar = require_Scalar();
    var defaultTagPrefix = "tag:yaml.org,2002:";
    function findTagObject(value, tagName, tags) {
      if (tagName) {
        const match = tags.filter((t) => t.tag === tagName);
        const tagObj = match.find((t) => !t.format) ?? match[0];
        if (!tagObj)
          throw new Error(`Tag ${tagName} not found`);
        return tagObj;
      }
      return tags.find((t) => t.identify?.(value) && !t.format);
    }
    function createNode(value, tagName, ctx) {
      if (identity.isDocument(value))
        value = value.contents;
      if (identity.isNode(value))
        return value;
      if (identity.isPair(value)) {
        const map = ctx.schema[identity.MAP].createNode?.(ctx.schema, null, ctx);
        map.items.push(value);
        return map;
      }
      if (value instanceof String || value instanceof Number || value instanceof Boolean || typeof BigInt !== "undefined" && value instanceof BigInt) {
        value = value.valueOf();
      }
      const { aliasDuplicateObjects, onAnchor, onTagObj, schema, sourceObjects } = ctx;
      let ref = void 0;
      if (aliasDuplicateObjects && value && typeof value === "object") {
        ref = sourceObjects.get(value);
        if (ref) {
          ref.anchor ?? (ref.anchor = onAnchor(value));
          return new Alias.Alias(ref.anchor);
        } else {
          ref = { anchor: null, node: null };
          sourceObjects.set(value, ref);
        }
      }
      if (tagName?.startsWith("!!"))
        tagName = defaultTagPrefix + tagName.slice(2);
      let tagObj = findTagObject(value, tagName, schema.tags);
      if (!tagObj) {
        if (value && typeof value.toJSON === "function") {
          value = value.toJSON();
        }
        if (!value || typeof value !== "object") {
          const node2 = new Scalar.Scalar(value);
          if (ref)
            ref.node = node2;
          return node2;
        }
        tagObj = value instanceof Map ? schema[identity.MAP] : Symbol.iterator in Object(value) ? schema[identity.SEQ] : schema[identity.MAP];
      }
      if (onTagObj) {
        onTagObj(tagObj);
        delete ctx.onTagObj;
      }
      const node = tagObj?.createNode ? tagObj.createNode(ctx.schema, value, ctx) : typeof tagObj?.nodeClass?.from === "function" ? tagObj.nodeClass.from(ctx.schema, value, ctx) : new Scalar.Scalar(value);
      if (tagName)
        node.tag = tagName;
      else if (!tagObj.default)
        node.tag = tagObj.tag;
      if (ref)
        ref.node = node;
      return node;
    }
    exports.createNode = createNode;
  }
});

// ../node_modules/yaml/dist/nodes/Collection.js
var require_Collection = __commonJS({
  "../node_modules/yaml/dist/nodes/Collection.js"(exports) {
    "use strict";
    var createNode = require_createNode();
    var identity = require_identity();
    var Node = require_Node();
    function collectionFromPath(schema, path, value) {
      let v = value;
      for (let i = path.length - 1; i >= 0; --i) {
        const k = path[i];
        if (typeof k === "number" && Number.isInteger(k) && k >= 0) {
          const a = [];
          a[k] = v;
          v = a;
        } else {
          v = /* @__PURE__ */ new Map([[k, v]]);
        }
      }
      return createNode.createNode(v, void 0, {
        aliasDuplicateObjects: false,
        keepUndefined: false,
        onAnchor: () => {
          throw new Error("This should not happen, please report a bug.");
        },
        schema,
        sourceObjects: /* @__PURE__ */ new Map()
      });
    }
    var isEmptyPath = (path) => path == null || typeof path === "object" && !!path[Symbol.iterator]().next().done;
    var Collection = class extends Node.NodeBase {
      constructor(type, schema) {
        super(type);
        Object.defineProperty(this, "schema", {
          value: schema,
          configurable: true,
          enumerable: false,
          writable: true
        });
      }
      /**
       * Create a copy of this collection.
       *
       * @param schema - If defined, overwrites the original's schema
       */
      clone(schema) {
        const copy = Object.create(Object.getPrototypeOf(this), Object.getOwnPropertyDescriptors(this));
        if (schema)
          copy.schema = schema;
        copy.items = copy.items.map((it) => identity.isNode(it) || identity.isPair(it) ? it.clone(schema) : it);
        if (this.range)
          copy.range = this.range.slice();
        return copy;
      }
      /**
       * Adds a value to the collection. For `!!map` and `!!omap` the value must
       * be a Pair instance or a `{ key, value }` object, which may not have a key
       * that already exists in the map.
       */
      addIn(path, value) {
        if (isEmptyPath(path))
          this.add(value);
        else {
          const [key, ...rest] = path;
          const node = this.get(key, true);
          if (identity.isCollection(node))
            node.addIn(rest, value);
          else if (node === void 0 && this.schema)
            this.set(key, collectionFromPath(this.schema, rest, value));
          else
            throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
        }
      }
      /**
       * Removes a value from the collection.
       * @returns `true` if the item was found and removed.
       */
      deleteIn(path) {
        const [key, ...rest] = path;
        if (rest.length === 0)
          return this.delete(key);
        const node = this.get(key, true);
        if (identity.isCollection(node))
          return node.deleteIn(rest);
        else
          throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
      }
      /**
       * Returns item at `key`, or `undefined` if not found. By default unwraps
       * scalar values from their surrounding node; to disable set `keepScalar` to
       * `true` (collections are always returned intact).
       */
      getIn(path, keepScalar) {
        const [key, ...rest] = path;
        const node = this.get(key, true);
        if (rest.length === 0)
          return !keepScalar && identity.isScalar(node) ? node.value : node;
        else
          return identity.isCollection(node) ? node.getIn(rest, keepScalar) : void 0;
      }
      hasAllNullValues(allowScalar) {
        return this.items.every((node) => {
          if (!identity.isPair(node))
            return false;
          const n = node.value;
          return n == null || allowScalar && identity.isScalar(n) && n.value == null && !n.commentBefore && !n.comment && !n.tag;
        });
      }
      /**
       * Checks if the collection includes a value with the key `key`.
       */
      hasIn(path) {
        const [key, ...rest] = path;
        if (rest.length === 0)
          return this.has(key);
        const node = this.get(key, true);
        return identity.isCollection(node) ? node.hasIn(rest) : false;
      }
      /**
       * Sets a value in this collection. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       */
      setIn(path, value) {
        const [key, ...rest] = path;
        if (rest.length === 0) {
          this.set(key, value);
        } else {
          const node = this.get(key, true);
          if (identity.isCollection(node))
            node.setIn(rest, value);
          else if (node === void 0 && this.schema)
            this.set(key, collectionFromPath(this.schema, rest, value));
          else
            throw new Error(`Expected YAML collection at ${key}. Remaining path: ${rest}`);
        }
      }
    };
    exports.Collection = Collection;
    exports.collectionFromPath = collectionFromPath;
    exports.isEmptyPath = isEmptyPath;
  }
});

// ../node_modules/yaml/dist/stringify/stringifyComment.js
var require_stringifyComment = __commonJS({
  "../node_modules/yaml/dist/stringify/stringifyComment.js"(exports) {
    "use strict";
    var stringifyComment = (str) => str.replace(/^(?!$)(?: $)?/gm, "#");
    function indentComment(comment, indent) {
      if (/^\n+$/.test(comment))
        return comment.substring(1);
      return indent ? comment.replace(/^(?! *$)/gm, indent) : comment;
    }
    var lineComment = (str, indent, comment) => str.endsWith("\n") ? indentComment(comment, indent) : comment.includes("\n") ? "\n" + indentComment(comment, indent) : (str.endsWith(" ") ? "" : " ") + comment;
    exports.indentComment = indentComment;
    exports.lineComment = lineComment;
    exports.stringifyComment = stringifyComment;
  }
});

// ../node_modules/yaml/dist/stringify/foldFlowLines.js
var require_foldFlowLines = __commonJS({
  "../node_modules/yaml/dist/stringify/foldFlowLines.js"(exports) {
    "use strict";
    var FOLD_FLOW = "flow";
    var FOLD_BLOCK = "block";
    var FOLD_QUOTED = "quoted";
    function foldFlowLines(text, indent, mode = "flow", { indentAtStart, lineWidth = 80, minContentWidth = 20, onFold, onOverflow } = {}) {
      if (!lineWidth || lineWidth < 0)
        return text;
      if (lineWidth < minContentWidth)
        minContentWidth = 0;
      const endStep = Math.max(1 + minContentWidth, 1 + lineWidth - indent.length);
      if (text.length <= endStep)
        return text;
      const folds = [];
      const escapedFolds = {};
      let end = lineWidth - indent.length;
      if (typeof indentAtStart === "number") {
        if (indentAtStart > lineWidth - Math.max(2, minContentWidth))
          folds.push(0);
        else
          end = lineWidth - indentAtStart;
      }
      let split = void 0;
      let prev = void 0;
      let overflow = false;
      let i = -1;
      let escStart = -1;
      let escEnd = -1;
      if (mode === FOLD_BLOCK) {
        i = consumeMoreIndentedLines(text, i, indent.length);
        if (i !== -1)
          end = i + endStep;
      }
      for (let ch; ch = text[i += 1]; ) {
        if (mode === FOLD_QUOTED && ch === "\\") {
          escStart = i;
          switch (text[i + 1]) {
            case "x":
              i += 3;
              break;
            case "u":
              i += 5;
              break;
            case "U":
              i += 9;
              break;
            default:
              i += 1;
          }
          escEnd = i;
        }
        if (ch === "\n") {
          if (mode === FOLD_BLOCK)
            i = consumeMoreIndentedLines(text, i, indent.length);
          end = i + indent.length + endStep;
          split = void 0;
        } else {
          if (ch === " " && prev && prev !== " " && prev !== "\n" && prev !== "	") {
            const next = text[i + 1];
            if (next && next !== " " && next !== "\n" && next !== "	")
              split = i;
          }
          if (i >= end) {
            if (split) {
              folds.push(split);
              end = split + endStep;
              split = void 0;
            } else if (mode === FOLD_QUOTED) {
              while (prev === " " || prev === "	") {
                prev = ch;
                ch = text[i += 1];
                overflow = true;
              }
              const j = i > escEnd + 1 ? i - 2 : escStart - 1;
              if (escapedFolds[j])
                return text;
              folds.push(j);
              escapedFolds[j] = true;
              end = j + endStep;
              split = void 0;
            } else {
              overflow = true;
            }
          }
        }
        prev = ch;
      }
      if (overflow && onOverflow)
        onOverflow();
      if (folds.length === 0)
        return text;
      if (onFold)
        onFold();
      let res = text.slice(0, folds[0]);
      for (let i2 = 0; i2 < folds.length; ++i2) {
        const fold = folds[i2];
        const end2 = folds[i2 + 1] || text.length;
        if (fold === 0)
          res = `
${indent}${text.slice(0, end2)}`;
        else {
          if (mode === FOLD_QUOTED && escapedFolds[fold])
            res += `${text[fold]}\\`;
          res += `
${indent}${text.slice(fold + 1, end2)}`;
        }
      }
      return res;
    }
    function consumeMoreIndentedLines(text, i, indent) {
      let end = i;
      let start = i + 1;
      let ch = text[start];
      while (ch === " " || ch === "	") {
        if (i < start + indent) {
          ch = text[++i];
        } else {
          do {
            ch = text[++i];
          } while (ch && ch !== "\n");
          end = i;
          start = i + 1;
          ch = text[start];
        }
      }
      return end;
    }
    exports.FOLD_BLOCK = FOLD_BLOCK;
    exports.FOLD_FLOW = FOLD_FLOW;
    exports.FOLD_QUOTED = FOLD_QUOTED;
    exports.foldFlowLines = foldFlowLines;
  }
});

// ../node_modules/yaml/dist/stringify/stringifyString.js
var require_stringifyString = __commonJS({
  "../node_modules/yaml/dist/stringify/stringifyString.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var foldFlowLines = require_foldFlowLines();
    var getFoldOptions = (ctx, isBlock) => ({
      indentAtStart: isBlock ? ctx.indent.length : ctx.indentAtStart,
      lineWidth: ctx.options.lineWidth,
      minContentWidth: ctx.options.minContentWidth
    });
    var containsDocumentMarker = (str) => /^(%|---|\.\.\.)/m.test(str);
    function lineLengthOverLimit(str, lineWidth, indentLength) {
      if (!lineWidth || lineWidth < 0)
        return false;
      const limit = lineWidth - indentLength;
      const strLen = str.length;
      if (strLen <= limit)
        return false;
      for (let i = 0, start = 0; i < strLen; ++i) {
        if (str[i] === "\n") {
          if (i - start > limit)
            return true;
          start = i + 1;
          if (strLen - start <= limit)
            return false;
        }
      }
      return true;
    }
    function doubleQuotedString(value, ctx) {
      const json = JSON.stringify(value);
      if (ctx.options.doubleQuotedAsJSON)
        return json;
      const { implicitKey } = ctx;
      const minMultiLineLength = ctx.options.doubleQuotedMinMultiLineLength;
      const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
      let str = "";
      let start = 0;
      for (let i = 0, ch = json[i]; ch; ch = json[++i]) {
        if (ch === " " && json[i + 1] === "\\" && json[i + 2] === "n") {
          str += json.slice(start, i) + "\\ ";
          i += 1;
          start = i;
          ch = "\\";
        }
        if (ch === "\\")
          switch (json[i + 1]) {
            case "u":
              {
                str += json.slice(start, i);
                const code = json.substr(i + 2, 4);
                switch (code) {
                  case "0000":
                    str += "\\0";
                    break;
                  case "0007":
                    str += "\\a";
                    break;
                  case "000b":
                    str += "\\v";
                    break;
                  case "001b":
                    str += "\\e";
                    break;
                  case "0085":
                    str += "\\N";
                    break;
                  case "00a0":
                    str += "\\_";
                    break;
                  case "2028":
                    str += "\\L";
                    break;
                  case "2029":
                    str += "\\P";
                    break;
                  default:
                    if (code.substr(0, 2) === "00")
                      str += "\\x" + code.substr(2);
                    else
                      str += json.substr(i, 6);
                }
                i += 5;
                start = i + 1;
              }
              break;
            case "n":
              if (implicitKey || json[i + 2] === '"' || json.length < minMultiLineLength) {
                i += 1;
              } else {
                str += json.slice(start, i) + "\n\n";
                while (json[i + 2] === "\\" && json[i + 3] === "n" && json[i + 4] !== '"') {
                  str += "\n";
                  i += 2;
                }
                str += indent;
                if (json[i + 2] === " ")
                  str += "\\";
                i += 1;
                start = i + 1;
              }
              break;
            default:
              i += 1;
          }
      }
      str = start ? str + json.slice(start) : json;
      return implicitKey ? str : foldFlowLines.foldFlowLines(str, indent, foldFlowLines.FOLD_QUOTED, getFoldOptions(ctx, false));
    }
    function singleQuotedString(value, ctx) {
      if (ctx.options.singleQuote === false || ctx.implicitKey && value.includes("\n") || /[ \t]\n|\n[ \t]/.test(value))
        return doubleQuotedString(value, ctx);
      const indent = ctx.indent || (containsDocumentMarker(value) ? "  " : "");
      const res = "'" + value.replace(/'/g, "''").replace(/\n+/g, `$&
${indent}`) + "'";
      return ctx.implicitKey ? res : foldFlowLines.foldFlowLines(res, indent, foldFlowLines.FOLD_FLOW, getFoldOptions(ctx, false));
    }
    function quotedString(value, ctx) {
      const { singleQuote } = ctx.options;
      let qs3;
      if (singleQuote === false)
        qs3 = doubleQuotedString;
      else {
        const hasDouble = value.includes('"');
        const hasSingle = value.includes("'");
        if (hasDouble && !hasSingle)
          qs3 = singleQuotedString;
        else if (hasSingle && !hasDouble)
          qs3 = doubleQuotedString;
        else
          qs3 = singleQuote ? singleQuotedString : doubleQuotedString;
      }
      return qs3(value, ctx);
    }
    var blockEndNewlines;
    try {
      blockEndNewlines = new RegExp("(^|(?<!\n))\n+(?!\n|$)", "g");
    } catch {
      blockEndNewlines = /\n+(?!\n|$)/g;
    }
    function blockString({ comment, type, value }, ctx, onComment, onChompKeep) {
      const { blockQuote, commentString, lineWidth } = ctx.options;
      if (!blockQuote || /\n[\t ]+$/.test(value)) {
        return quotedString(value, ctx);
      }
      const indent = ctx.indent || (ctx.forceBlockIndent || containsDocumentMarker(value) ? "  " : "");
      const literal = blockQuote === "literal" ? true : blockQuote === "folded" || type === Scalar.Scalar.BLOCK_FOLDED ? false : type === Scalar.Scalar.BLOCK_LITERAL ? true : !lineLengthOverLimit(value, lineWidth, indent.length);
      if (!value)
        return literal ? "|\n" : ">\n";
      let chomp;
      let endStart;
      for (endStart = value.length; endStart > 0; --endStart) {
        const ch = value[endStart - 1];
        if (ch !== "\n" && ch !== "	" && ch !== " ")
          break;
      }
      let end = value.substring(endStart);
      const endNlPos = end.indexOf("\n");
      if (endNlPos === -1) {
        chomp = "-";
      } else if (value === end || endNlPos !== end.length - 1) {
        chomp = "+";
        if (onChompKeep)
          onChompKeep();
      } else {
        chomp = "";
      }
      if (end) {
        value = value.slice(0, -end.length);
        if (end[end.length - 1] === "\n")
          end = end.slice(0, -1);
        end = end.replace(blockEndNewlines, `$&${indent}`);
      }
      let startWithSpace = false;
      let startEnd;
      let startNlPos = -1;
      for (startEnd = 0; startEnd < value.length; ++startEnd) {
        const ch = value[startEnd];
        if (ch === " ")
          startWithSpace = true;
        else if (ch === "\n")
          startNlPos = startEnd;
        else
          break;
      }
      let start = value.substring(0, startNlPos < startEnd ? startNlPos + 1 : startEnd);
      if (start) {
        value = value.substring(start.length);
        start = start.replace(/\n+/g, `$&${indent}`);
      }
      const indentSize = indent ? "2" : "1";
      let header = (startWithSpace ? indentSize : "") + chomp;
      if (comment) {
        header += " " + commentString(comment.replace(/ ?[\r\n]+/g, " "));
        if (onComment)
          onComment();
      }
      if (!literal) {
        const foldedValue = value.replace(/\n+/g, "\n$&").replace(/(?:^|\n)([\t ].*)(?:([\n\t ]*)\n(?![\n\t ]))?/g, "$1$2").replace(/\n+/g, `$&${indent}`);
        let literalFallback = false;
        const foldOptions = getFoldOptions(ctx, true);
        if (blockQuote !== "folded" && type !== Scalar.Scalar.BLOCK_FOLDED) {
          foldOptions.onOverflow = () => {
            literalFallback = true;
          };
        }
        const body = foldFlowLines.foldFlowLines(`${start}${foldedValue}${end}`, indent, foldFlowLines.FOLD_BLOCK, foldOptions);
        if (!literalFallback)
          return `>${header}
${indent}${body}`;
      }
      value = value.replace(/\n+/g, `$&${indent}`);
      return `|${header}
${indent}${start}${value}${end}`;
    }
    function plainString(item, ctx, onComment, onChompKeep) {
      const { type, value } = item;
      const { actualString, implicitKey, indent, indentStep, inFlow } = ctx;
      if (implicitKey && value.includes("\n") || inFlow && /[[\]{},]/.test(value)) {
        return quotedString(value, ctx);
      }
      if (/^[\n\t ,[\]{}#&*!|>'"%@`]|^[?-]$|^[?-][ \t]|[\n:][ \t]|[ \t]\n|[\n\t ]#|[\n\t :]$/.test(value)) {
        return implicitKey || inFlow || !value.includes("\n") ? quotedString(value, ctx) : blockString(item, ctx, onComment, onChompKeep);
      }
      if (!implicitKey && !inFlow && type !== Scalar.Scalar.PLAIN && value.includes("\n")) {
        return blockString(item, ctx, onComment, onChompKeep);
      }
      if (containsDocumentMarker(value)) {
        if (indent === "") {
          ctx.forceBlockIndent = true;
          return blockString(item, ctx, onComment, onChompKeep);
        } else if (implicitKey && indent === indentStep) {
          return quotedString(value, ctx);
        }
      }
      const str = value.replace(/\n+/g, `$&
${indent}`);
      if (actualString) {
        const test = (tag) => tag.default && tag.tag !== "tag:yaml.org,2002:str" && tag.test?.test(str);
        const { compat, tags } = ctx.doc.schema;
        if (tags.some(test) || compat?.some(test))
          return quotedString(value, ctx);
      }
      return implicitKey ? str : foldFlowLines.foldFlowLines(str, indent, foldFlowLines.FOLD_FLOW, getFoldOptions(ctx, false));
    }
    function stringifyString(item, ctx, onComment, onChompKeep) {
      const { implicitKey, inFlow } = ctx;
      const ss = typeof item.value === "string" ? item : Object.assign({}, item, { value: String(item.value) });
      let { type } = item;
      if (type !== Scalar.Scalar.QUOTE_DOUBLE) {
        if (/[\x00-\x08\x0b-\x1f\x7f-\x9f\u{D800}-\u{DFFF}]/u.test(ss.value))
          type = Scalar.Scalar.QUOTE_DOUBLE;
      }
      const _stringify = (_type) => {
        switch (_type) {
          case Scalar.Scalar.BLOCK_FOLDED:
          case Scalar.Scalar.BLOCK_LITERAL:
            return implicitKey || inFlow ? quotedString(ss.value, ctx) : blockString(ss, ctx, onComment, onChompKeep);
          case Scalar.Scalar.QUOTE_DOUBLE:
            return doubleQuotedString(ss.value, ctx);
          case Scalar.Scalar.QUOTE_SINGLE:
            return singleQuotedString(ss.value, ctx);
          case Scalar.Scalar.PLAIN:
            return plainString(ss, ctx, onComment, onChompKeep);
          default:
            return null;
        }
      };
      let res = _stringify(type);
      if (res === null) {
        const { defaultKeyType, defaultStringType } = ctx.options;
        const t = implicitKey && defaultKeyType || defaultStringType;
        res = _stringify(t);
        if (res === null)
          throw new Error(`Unsupported default string type ${t}`);
      }
      return res;
    }
    exports.stringifyString = stringifyString;
  }
});

// ../node_modules/yaml/dist/stringify/stringify.js
var require_stringify = __commonJS({
  "../node_modules/yaml/dist/stringify/stringify.js"(exports) {
    "use strict";
    var anchors = require_anchors();
    var identity = require_identity();
    var stringifyComment = require_stringifyComment();
    var stringifyString = require_stringifyString();
    function createStringifyContext(doc, options) {
      const opt = Object.assign({
        blockQuote: true,
        commentString: stringifyComment.stringifyComment,
        defaultKeyType: null,
        defaultStringType: "PLAIN",
        directives: null,
        doubleQuotedAsJSON: false,
        doubleQuotedMinMultiLineLength: 40,
        falseStr: "false",
        flowCollectionPadding: true,
        indentSeq: true,
        lineWidth: 80,
        minContentWidth: 20,
        nullStr: "null",
        simpleKeys: false,
        singleQuote: null,
        trailingComma: false,
        trueStr: "true",
        verifyAliasOrder: true
      }, doc.schema.toStringOptions, options);
      let inFlow;
      switch (opt.collectionStyle) {
        case "block":
          inFlow = false;
          break;
        case "flow":
          inFlow = true;
          break;
        default:
          inFlow = null;
      }
      return {
        anchors: /* @__PURE__ */ new Set(),
        doc,
        flowCollectionPadding: opt.flowCollectionPadding ? " " : "",
        indent: "",
        indentStep: typeof opt.indent === "number" ? " ".repeat(opt.indent) : "  ",
        inFlow,
        options: opt
      };
    }
    function getTagObject(tags, item) {
      if (item.tag) {
        const match = tags.filter((t) => t.tag === item.tag);
        if (match.length > 0)
          return match.find((t) => t.format === item.format) ?? match[0];
      }
      let tagObj = void 0;
      let obj;
      if (identity.isScalar(item)) {
        obj = item.value;
        let match = tags.filter((t) => t.identify?.(obj));
        if (match.length > 1) {
          const testMatch = match.filter((t) => t.test);
          if (testMatch.length > 0)
            match = testMatch;
        }
        tagObj = match.find((t) => t.format === item.format) ?? match.find((t) => !t.format);
      } else {
        obj = item;
        tagObj = tags.find((t) => t.nodeClass && obj instanceof t.nodeClass);
      }
      if (!tagObj) {
        const name = obj?.constructor?.name ?? (obj === null ? "null" : typeof obj);
        throw new Error(`Tag not resolved for ${name} value`);
      }
      return tagObj;
    }
    function stringifyProps(node, tagObj, { anchors: anchors$1, doc }) {
      if (!doc.directives)
        return "";
      const props = [];
      const anchor = (identity.isScalar(node) || identity.isCollection(node)) && node.anchor;
      if (anchor && anchors.anchorIsValid(anchor)) {
        anchors$1.add(anchor);
        props.push(`&${anchor}`);
      }
      const tag = node.tag ?? (tagObj.default ? null : tagObj.tag);
      if (tag)
        props.push(doc.directives.tagString(tag));
      return props.join(" ");
    }
    function stringify(item, ctx, onComment, onChompKeep) {
      if (identity.isPair(item))
        return item.toString(ctx, onComment, onChompKeep);
      if (identity.isAlias(item)) {
        if (ctx.doc.directives)
          return item.toString(ctx);
        if (ctx.resolvedAliases?.has(item)) {
          throw new TypeError(`Cannot stringify circular structure without alias nodes`);
        } else {
          if (ctx.resolvedAliases)
            ctx.resolvedAliases.add(item);
          else
            ctx.resolvedAliases = /* @__PURE__ */ new Set([item]);
          item = item.resolve(ctx.doc);
        }
      }
      let tagObj = void 0;
      const node = identity.isNode(item) ? item : ctx.doc.createNode(item, { onTagObj: (o) => tagObj = o });
      tagObj ?? (tagObj = getTagObject(ctx.doc.schema.tags, node));
      const props = stringifyProps(node, tagObj, ctx);
      if (props.length > 0)
        ctx.indentAtStart = (ctx.indentAtStart ?? 0) + props.length + 1;
      const str = typeof tagObj.stringify === "function" ? tagObj.stringify(node, ctx, onComment, onChompKeep) : identity.isScalar(node) ? stringifyString.stringifyString(node, ctx, onComment, onChompKeep) : node.toString(ctx, onComment, onChompKeep);
      if (!props)
        return str;
      return identity.isScalar(node) || str[0] === "{" || str[0] === "[" ? `${props} ${str}` : `${props}
${ctx.indent}${str}`;
    }
    exports.createStringifyContext = createStringifyContext;
    exports.stringify = stringify;
  }
});

// ../node_modules/yaml/dist/stringify/stringifyPair.js
var require_stringifyPair = __commonJS({
  "../node_modules/yaml/dist/stringify/stringifyPair.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Scalar = require_Scalar();
    var stringify = require_stringify();
    var stringifyComment = require_stringifyComment();
    function stringifyPair({ key, value }, ctx, onComment, onChompKeep) {
      const { allNullValues, doc, indent, indentStep, options: { commentString, indentSeq, simpleKeys } } = ctx;
      let keyComment = identity.isNode(key) && key.comment || null;
      if (simpleKeys) {
        if (keyComment) {
          throw new Error("With simple keys, key nodes cannot have comments");
        }
        if (identity.isCollection(key) || !identity.isNode(key) && typeof key === "object") {
          const msg = "With simple keys, collection cannot be used as a key value";
          throw new Error(msg);
        }
      }
      let explicitKey = !simpleKeys && (!key || keyComment && value == null && !ctx.inFlow || identity.isCollection(key) || (identity.isScalar(key) ? key.type === Scalar.Scalar.BLOCK_FOLDED || key.type === Scalar.Scalar.BLOCK_LITERAL : typeof key === "object"));
      ctx = Object.assign({}, ctx, {
        allNullValues: false,
        implicitKey: !explicitKey && (simpleKeys || !allNullValues),
        indent: indent + indentStep
      });
      let keyCommentDone = false;
      let chompKeep = false;
      let str = stringify.stringify(key, ctx, () => keyCommentDone = true, () => chompKeep = true);
      if (!explicitKey && !ctx.inFlow && str.length > 1024) {
        if (simpleKeys)
          throw new Error("With simple keys, single line scalar must not span more than 1024 characters");
        explicitKey = true;
      }
      if (ctx.inFlow) {
        if (allNullValues || value == null) {
          if (keyCommentDone && onComment)
            onComment();
          return str === "" ? "?" : explicitKey ? `? ${str}` : str;
        }
      } else if (allNullValues && !simpleKeys || value == null && explicitKey) {
        str = `? ${str}`;
        if (keyComment && !keyCommentDone) {
          str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
        } else if (chompKeep && onChompKeep)
          onChompKeep();
        return str;
      }
      if (keyCommentDone)
        keyComment = null;
      if (explicitKey) {
        if (keyComment)
          str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
        str = `? ${str}
${indent}:`;
      } else {
        str = `${str}:`;
        if (keyComment)
          str += stringifyComment.lineComment(str, ctx.indent, commentString(keyComment));
      }
      let vsb, vcb, valueComment;
      if (identity.isNode(value)) {
        vsb = !!value.spaceBefore;
        vcb = value.commentBefore;
        valueComment = value.comment;
      } else {
        vsb = false;
        vcb = null;
        valueComment = null;
        if (value && typeof value === "object")
          value = doc.createNode(value);
      }
      ctx.implicitKey = false;
      if (!explicitKey && !keyComment && identity.isScalar(value))
        ctx.indentAtStart = str.length + 1;
      chompKeep = false;
      if (!indentSeq && indentStep.length >= 2 && !ctx.inFlow && !explicitKey && identity.isSeq(value) && !value.flow && !value.tag && !value.anchor) {
        ctx.indent = ctx.indent.substring(2);
      }
      let valueCommentDone = false;
      const valueStr = stringify.stringify(value, ctx, () => valueCommentDone = true, () => chompKeep = true);
      let ws = " ";
      if (keyComment || vsb || vcb) {
        ws = vsb ? "\n" : "";
        if (vcb) {
          const cs = commentString(vcb);
          ws += `
${stringifyComment.indentComment(cs, ctx.indent)}`;
        }
        if (valueStr === "" && !ctx.inFlow) {
          if (ws === "\n" && valueComment)
            ws = "\n\n";
        } else {
          ws += `
${ctx.indent}`;
        }
      } else if (!explicitKey && identity.isCollection(value)) {
        const vs0 = valueStr[0];
        const nl0 = valueStr.indexOf("\n");
        const hasNewline = nl0 !== -1;
        const flow = ctx.inFlow ?? value.flow ?? value.items.length === 0;
        if (hasNewline || !flow) {
          let hasPropsLine = false;
          if (hasNewline && (vs0 === "&" || vs0 === "!")) {
            let sp0 = valueStr.indexOf(" ");
            if (vs0 === "&" && sp0 !== -1 && sp0 < nl0 && valueStr[sp0 + 1] === "!") {
              sp0 = valueStr.indexOf(" ", sp0 + 1);
            }
            if (sp0 === -1 || nl0 < sp0)
              hasPropsLine = true;
          }
          if (!hasPropsLine)
            ws = `
${ctx.indent}`;
        }
      } else if (valueStr === "" || valueStr[0] === "\n") {
        ws = "";
      }
      str += ws + valueStr;
      if (ctx.inFlow) {
        if (valueCommentDone && onComment)
          onComment();
      } else if (valueComment && !valueCommentDone) {
        str += stringifyComment.lineComment(str, ctx.indent, commentString(valueComment));
      } else if (chompKeep && onChompKeep) {
        onChompKeep();
      }
      return str;
    }
    exports.stringifyPair = stringifyPair;
  }
});

// ../node_modules/yaml/dist/log.js
var require_log = __commonJS({
  "../node_modules/yaml/dist/log.js"(exports) {
    "use strict";
    var node_process = __require("process");
    function debug(logLevel, ...messages) {
      if (logLevel === "debug")
        console.log(...messages);
    }
    function warn(logLevel, warning) {
      if (logLevel === "debug" || logLevel === "warn") {
        if (typeof node_process.emitWarning === "function")
          node_process.emitWarning(warning);
        else
          console.warn(warning);
      }
    }
    exports.debug = debug;
    exports.warn = warn;
  }
});

// ../node_modules/yaml/dist/schema/yaml-1.1/merge.js
var require_merge = __commonJS({
  "../node_modules/yaml/dist/schema/yaml-1.1/merge.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Scalar = require_Scalar();
    var MERGE_KEY = "<<";
    var merge = {
      identify: (value) => value === MERGE_KEY || typeof value === "symbol" && value.description === MERGE_KEY,
      default: "key",
      tag: "tag:yaml.org,2002:merge",
      test: /^<<$/,
      resolve: () => Object.assign(new Scalar.Scalar(Symbol(MERGE_KEY)), {
        addToJSMap: addMergeToJSMap
      }),
      stringify: () => MERGE_KEY
    };
    var isMergeKey = (ctx, key) => (merge.identify(key) || identity.isScalar(key) && (!key.type || key.type === Scalar.Scalar.PLAIN) && merge.identify(key.value)) && ctx?.doc.schema.tags.some((tag) => tag.tag === merge.tag && tag.default);
    function addMergeToJSMap(ctx, map, value) {
      const source = resolveAliasValue(ctx, value);
      if (identity.isSeq(source))
        for (const it of source.items)
          mergeValue(ctx, map, it);
      else if (Array.isArray(source))
        for (const it of source)
          mergeValue(ctx, map, it);
      else
        mergeValue(ctx, map, source);
    }
    function mergeValue(ctx, map, value) {
      const source = resolveAliasValue(ctx, value);
      if (!identity.isMap(source))
        throw new Error("Merge sources must be maps or map aliases");
      const srcMap = source.toJSON(null, ctx, Map);
      for (const [key, value2] of srcMap) {
        if (map instanceof Map) {
          if (!map.has(key))
            map.set(key, value2);
        } else if (map instanceof Set) {
          map.add(key);
        } else if (!Object.prototype.hasOwnProperty.call(map, key)) {
          Object.defineProperty(map, key, {
            value: value2,
            writable: true,
            enumerable: true,
            configurable: true
          });
        }
      }
      return map;
    }
    function resolveAliasValue(ctx, value) {
      return ctx && identity.isAlias(value) ? value.resolve(ctx.doc, ctx) : value;
    }
    exports.addMergeToJSMap = addMergeToJSMap;
    exports.isMergeKey = isMergeKey;
    exports.merge = merge;
  }
});

// ../node_modules/yaml/dist/nodes/addPairToJSMap.js
var require_addPairToJSMap = __commonJS({
  "../node_modules/yaml/dist/nodes/addPairToJSMap.js"(exports) {
    "use strict";
    var log = require_log();
    var merge = require_merge();
    var stringify = require_stringify();
    var identity = require_identity();
    var toJS = require_toJS();
    function addPairToJSMap(ctx, map, { key, value }) {
      if (identity.isNode(key) && key.addToJSMap)
        key.addToJSMap(ctx, map, value);
      else if (merge.isMergeKey(ctx, key))
        merge.addMergeToJSMap(ctx, map, value);
      else {
        const jsKey = toJS.toJS(key, "", ctx);
        if (map instanceof Map) {
          map.set(jsKey, toJS.toJS(value, jsKey, ctx));
        } else if (map instanceof Set) {
          map.add(jsKey);
        } else {
          const stringKey = stringifyKey(key, jsKey, ctx);
          const jsValue = toJS.toJS(value, stringKey, ctx);
          if (stringKey in map)
            Object.defineProperty(map, stringKey, {
              value: jsValue,
              writable: true,
              enumerable: true,
              configurable: true
            });
          else
            map[stringKey] = jsValue;
        }
      }
      return map;
    }
    function stringifyKey(key, jsKey, ctx) {
      if (jsKey === null)
        return "";
      if (typeof jsKey !== "object")
        return String(jsKey);
      if (identity.isNode(key) && ctx?.doc) {
        const strCtx = stringify.createStringifyContext(ctx.doc, {});
        strCtx.anchors = /* @__PURE__ */ new Set();
        for (const node of ctx.anchors.keys())
          strCtx.anchors.add(node.anchor);
        strCtx.inFlow = true;
        strCtx.inStringifyKey = true;
        const strKey = key.toString(strCtx);
        if (!ctx.mapKeyWarned) {
          let jsonStr = JSON.stringify(strKey);
          if (jsonStr.length > 40)
            jsonStr = jsonStr.substring(0, 36) + '..."';
          log.warn(ctx.doc.options.logLevel, `Keys with collection values will be stringified due to JS Object restrictions: ${jsonStr}. Set mapAsMap: true to use object keys.`);
          ctx.mapKeyWarned = true;
        }
        return strKey;
      }
      return JSON.stringify(jsKey);
    }
    exports.addPairToJSMap = addPairToJSMap;
  }
});

// ../node_modules/yaml/dist/nodes/Pair.js
var require_Pair = __commonJS({
  "../node_modules/yaml/dist/nodes/Pair.js"(exports) {
    "use strict";
    var createNode = require_createNode();
    var stringifyPair = require_stringifyPair();
    var addPairToJSMap = require_addPairToJSMap();
    var identity = require_identity();
    function createPair(key, value, ctx) {
      const k = createNode.createNode(key, void 0, ctx);
      const v = createNode.createNode(value, void 0, ctx);
      return new Pair(k, v);
    }
    var Pair = class _Pair {
      constructor(key, value = null) {
        Object.defineProperty(this, identity.NODE_TYPE, { value: identity.PAIR });
        this.key = key;
        this.value = value;
      }
      clone(schema) {
        let { key, value } = this;
        if (identity.isNode(key))
          key = key.clone(schema);
        if (identity.isNode(value))
          value = value.clone(schema);
        return new _Pair(key, value);
      }
      toJSON(_, ctx) {
        const pair = ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
        return addPairToJSMap.addPairToJSMap(ctx, pair, this);
      }
      toString(ctx, onComment, onChompKeep) {
        return ctx?.doc ? stringifyPair.stringifyPair(this, ctx, onComment, onChompKeep) : JSON.stringify(this);
      }
    };
    exports.Pair = Pair;
    exports.createPair = createPair;
  }
});

// ../node_modules/yaml/dist/stringify/stringifyCollection.js
var require_stringifyCollection = __commonJS({
  "../node_modules/yaml/dist/stringify/stringifyCollection.js"(exports) {
    "use strict";
    var identity = require_identity();
    var stringify = require_stringify();
    var stringifyComment = require_stringifyComment();
    function stringifyCollection(collection, ctx, options) {
      const flow = ctx.inFlow ?? collection.flow;
      const stringify2 = flow ? stringifyFlowCollection : stringifyBlockCollection;
      return stringify2(collection, ctx, options);
    }
    function stringifyBlockCollection({ comment, items }, ctx, { blockItemPrefix, flowChars, itemIndent, onChompKeep, onComment }) {
      const { indent, options: { commentString } } = ctx;
      const itemCtx = Object.assign({}, ctx, { indent: itemIndent, type: null });
      let chompKeep = false;
      const lines = [];
      for (let i = 0; i < items.length; ++i) {
        const item = items[i];
        let comment2 = null;
        if (identity.isNode(item)) {
          if (!chompKeep && item.spaceBefore)
            lines.push("");
          addCommentBefore(ctx, lines, item.commentBefore, chompKeep);
          if (item.comment)
            comment2 = item.comment;
        } else if (identity.isPair(item)) {
          const ik = identity.isNode(item.key) ? item.key : null;
          if (ik) {
            if (!chompKeep && ik.spaceBefore)
              lines.push("");
            addCommentBefore(ctx, lines, ik.commentBefore, chompKeep);
          }
        }
        chompKeep = false;
        let str2 = stringify.stringify(item, itemCtx, () => comment2 = null, () => chompKeep = true);
        if (comment2)
          str2 += stringifyComment.lineComment(str2, itemIndent, commentString(comment2));
        if (chompKeep && comment2)
          chompKeep = false;
        lines.push(blockItemPrefix + str2);
      }
      let str;
      if (lines.length === 0) {
        str = flowChars.start + flowChars.end;
      } else {
        str = lines[0];
        for (let i = 1; i < lines.length; ++i) {
          const line = lines[i];
          str += line ? `
${indent}${line}` : "\n";
        }
      }
      if (comment) {
        str += "\n" + stringifyComment.indentComment(commentString(comment), indent);
        if (onComment)
          onComment();
      } else if (chompKeep && onChompKeep)
        onChompKeep();
      return str;
    }
    function stringifyFlowCollection({ items }, ctx, { flowChars, itemIndent }) {
      const { indent, indentStep, flowCollectionPadding: fcPadding, options: { commentString } } = ctx;
      itemIndent += indentStep;
      const itemCtx = Object.assign({}, ctx, {
        indent: itemIndent,
        inFlow: true,
        type: null
      });
      let reqNewline = false;
      let linesAtValue = 0;
      const lines = [];
      for (let i = 0; i < items.length; ++i) {
        const item = items[i];
        let comment = null;
        if (identity.isNode(item)) {
          if (item.spaceBefore)
            lines.push("");
          addCommentBefore(ctx, lines, item.commentBefore, false);
          if (item.comment)
            comment = item.comment;
        } else if (identity.isPair(item)) {
          const ik = identity.isNode(item.key) ? item.key : null;
          if (ik) {
            if (ik.spaceBefore)
              lines.push("");
            addCommentBefore(ctx, lines, ik.commentBefore, false);
            if (ik.comment)
              reqNewline = true;
          }
          const iv = identity.isNode(item.value) ? item.value : null;
          if (iv) {
            if (iv.comment)
              comment = iv.comment;
            if (iv.commentBefore)
              reqNewline = true;
          } else if (item.value == null && ik?.comment) {
            comment = ik.comment;
          }
        }
        if (comment)
          reqNewline = true;
        let str = stringify.stringify(item, itemCtx, () => comment = null);
        reqNewline || (reqNewline = lines.length > linesAtValue || str.includes("\n"));
        if (i < items.length - 1) {
          str += ",";
        } else if (ctx.options.trailingComma) {
          if (ctx.options.lineWidth > 0) {
            reqNewline || (reqNewline = lines.reduce((sum, line) => sum + line.length + 2, 2) + (str.length + 2) > ctx.options.lineWidth);
          }
          if (reqNewline) {
            str += ",";
          }
        }
        if (comment)
          str += stringifyComment.lineComment(str, itemIndent, commentString(comment));
        lines.push(str);
        linesAtValue = lines.length;
      }
      const { start, end } = flowChars;
      if (lines.length === 0) {
        return start + end;
      } else {
        if (!reqNewline) {
          const len = lines.reduce((sum, line) => sum + line.length + 2, 2);
          reqNewline = ctx.options.lineWidth > 0 && len > ctx.options.lineWidth;
        }
        if (reqNewline) {
          let str = start;
          for (const line of lines)
            str += line ? `
${indentStep}${indent}${line}` : "\n";
          return `${str}
${indent}${end}`;
        } else {
          return `${start}${fcPadding}${lines.join(" ")}${fcPadding}${end}`;
        }
      }
    }
    function addCommentBefore({ indent, options: { commentString } }, lines, comment, chompKeep) {
      if (comment && chompKeep)
        comment = comment.replace(/^\n+/, "");
      if (comment) {
        const ic = stringifyComment.indentComment(commentString(comment), indent);
        lines.push(ic.trimStart());
      }
    }
    exports.stringifyCollection = stringifyCollection;
  }
});

// ../node_modules/yaml/dist/nodes/YAMLMap.js
var require_YAMLMap = __commonJS({
  "../node_modules/yaml/dist/nodes/YAMLMap.js"(exports) {
    "use strict";
    var stringifyCollection = require_stringifyCollection();
    var addPairToJSMap = require_addPairToJSMap();
    var Collection = require_Collection();
    var identity = require_identity();
    var Pair = require_Pair();
    var Scalar = require_Scalar();
    function findPair(items, key) {
      const k = identity.isScalar(key) ? key.value : key;
      for (const it of items) {
        if (identity.isPair(it)) {
          if (it.key === key || it.key === k)
            return it;
          if (identity.isScalar(it.key) && it.key.value === k)
            return it;
        }
      }
      return void 0;
    }
    var YAMLMap = class extends Collection.Collection {
      static get tagName() {
        return "tag:yaml.org,2002:map";
      }
      constructor(schema) {
        super(identity.MAP, schema);
        this.items = [];
      }
      /**
       * A generic collection parsing method that can be extended
       * to other node classes that inherit from YAMLMap
       */
      static from(schema, obj, ctx) {
        const { keepUndefined, replacer } = ctx;
        const map = new this(schema);
        const add = (key, value) => {
          if (typeof replacer === "function")
            value = replacer.call(obj, key, value);
          else if (Array.isArray(replacer) && !replacer.includes(key))
            return;
          if (value !== void 0 || keepUndefined)
            map.items.push(Pair.createPair(key, value, ctx));
        };
        if (obj instanceof Map) {
          for (const [key, value] of obj)
            add(key, value);
        } else if (obj && typeof obj === "object") {
          for (const key of Object.keys(obj))
            add(key, obj[key]);
        }
        if (typeof schema.sortMapEntries === "function") {
          map.items.sort(schema.sortMapEntries);
        }
        return map;
      }
      /**
       * Adds a value to the collection.
       *
       * @param overwrite - If not set `true`, using a key that is already in the
       *   collection will throw. Otherwise, overwrites the previous value.
       */
      add(pair, overwrite) {
        let _pair;
        if (identity.isPair(pair))
          _pair = pair;
        else if (!pair || typeof pair !== "object" || !("key" in pair)) {
          _pair = new Pair.Pair(pair, pair?.value);
        } else
          _pair = new Pair.Pair(pair.key, pair.value);
        const prev = findPair(this.items, _pair.key);
        const sortEntries = this.schema?.sortMapEntries;
        if (prev) {
          if (!overwrite)
            throw new Error(`Key ${_pair.key} already set`);
          if (identity.isScalar(prev.value) && Scalar.isScalarValue(_pair.value))
            prev.value.value = _pair.value;
          else
            prev.value = _pair.value;
        } else if (sortEntries) {
          const i = this.items.findIndex((item) => sortEntries(_pair, item) < 0);
          if (i === -1)
            this.items.push(_pair);
          else
            this.items.splice(i, 0, _pair);
        } else {
          this.items.push(_pair);
        }
      }
      delete(key) {
        const it = findPair(this.items, key);
        if (!it)
          return false;
        const del = this.items.splice(this.items.indexOf(it), 1);
        return del.length > 0;
      }
      get(key, keepScalar) {
        const it = findPair(this.items, key);
        const node = it?.value;
        return (!keepScalar && identity.isScalar(node) ? node.value : node) ?? void 0;
      }
      has(key) {
        return !!findPair(this.items, key);
      }
      set(key, value) {
        this.add(new Pair.Pair(key, value), true);
      }
      /**
       * @param ctx - Conversion context, originally set in Document#toJS()
       * @param {Class} Type - If set, forces the returned collection type
       * @returns Instance of Type, Map, or Object
       */
      toJSON(_, ctx, Type) {
        const map = Type ? new Type() : ctx?.mapAsMap ? /* @__PURE__ */ new Map() : {};
        if (ctx?.onCreate)
          ctx.onCreate(map);
        for (const item of this.items)
          addPairToJSMap.addPairToJSMap(ctx, map, item);
        return map;
      }
      toString(ctx, onComment, onChompKeep) {
        if (!ctx)
          return JSON.stringify(this);
        for (const item of this.items) {
          if (!identity.isPair(item))
            throw new Error(`Map items must all be pairs; found ${JSON.stringify(item)} instead`);
        }
        if (!ctx.allNullValues && this.hasAllNullValues(false))
          ctx = Object.assign({}, ctx, { allNullValues: true });
        return stringifyCollection.stringifyCollection(this, ctx, {
          blockItemPrefix: "",
          flowChars: { start: "{", end: "}" },
          itemIndent: ctx.indent || "",
          onChompKeep,
          onComment
        });
      }
    };
    exports.YAMLMap = YAMLMap;
    exports.findPair = findPair;
  }
});

// ../node_modules/yaml/dist/schema/common/map.js
var require_map = __commonJS({
  "../node_modules/yaml/dist/schema/common/map.js"(exports) {
    "use strict";
    var identity = require_identity();
    var YAMLMap = require_YAMLMap();
    var map = {
      collection: "map",
      default: true,
      nodeClass: YAMLMap.YAMLMap,
      tag: "tag:yaml.org,2002:map",
      resolve(map2, onError) {
        if (!identity.isMap(map2))
          onError("Expected a mapping for this tag");
        return map2;
      },
      createNode: (schema, obj, ctx) => YAMLMap.YAMLMap.from(schema, obj, ctx)
    };
    exports.map = map;
  }
});

// ../node_modules/yaml/dist/nodes/YAMLSeq.js
var require_YAMLSeq = __commonJS({
  "../node_modules/yaml/dist/nodes/YAMLSeq.js"(exports) {
    "use strict";
    var createNode = require_createNode();
    var stringifyCollection = require_stringifyCollection();
    var Collection = require_Collection();
    var identity = require_identity();
    var Scalar = require_Scalar();
    var toJS = require_toJS();
    var YAMLSeq = class extends Collection.Collection {
      static get tagName() {
        return "tag:yaml.org,2002:seq";
      }
      constructor(schema) {
        super(identity.SEQ, schema);
        this.items = [];
      }
      add(value) {
        this.items.push(value);
      }
      /**
       * Removes a value from the collection.
       *
       * `key` must contain a representation of an integer for this to succeed.
       * It may be wrapped in a `Scalar`.
       *
       * @returns `true` if the item was found and removed.
       */
      delete(key) {
        const idx = asItemIndex(key);
        if (typeof idx !== "number")
          return false;
        const del = this.items.splice(idx, 1);
        return del.length > 0;
      }
      get(key, keepScalar) {
        const idx = asItemIndex(key);
        if (typeof idx !== "number")
          return void 0;
        const it = this.items[idx];
        return !keepScalar && identity.isScalar(it) ? it.value : it;
      }
      /**
       * Checks if the collection includes a value with the key `key`.
       *
       * `key` must contain a representation of an integer for this to succeed.
       * It may be wrapped in a `Scalar`.
       */
      has(key) {
        const idx = asItemIndex(key);
        return typeof idx === "number" && idx < this.items.length;
      }
      /**
       * Sets a value in this collection. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       *
       * If `key` does not contain a representation of an integer, this will throw.
       * It may be wrapped in a `Scalar`.
       */
      set(key, value) {
        const idx = asItemIndex(key);
        if (typeof idx !== "number")
          throw new Error(`Expected a valid index, not ${key}.`);
        const prev = this.items[idx];
        if (identity.isScalar(prev) && Scalar.isScalarValue(value))
          prev.value = value;
        else
          this.items[idx] = value;
      }
      toJSON(_, ctx) {
        const seq = [];
        if (ctx?.onCreate)
          ctx.onCreate(seq);
        let i = 0;
        for (const item of this.items)
          seq.push(toJS.toJS(item, String(i++), ctx));
        return seq;
      }
      toString(ctx, onComment, onChompKeep) {
        if (!ctx)
          return JSON.stringify(this);
        return stringifyCollection.stringifyCollection(this, ctx, {
          blockItemPrefix: "- ",
          flowChars: { start: "[", end: "]" },
          itemIndent: (ctx.indent || "") + "  ",
          onChompKeep,
          onComment
        });
      }
      static from(schema, obj, ctx) {
        const { replacer } = ctx;
        const seq = new this(schema);
        if (obj && Symbol.iterator in Object(obj)) {
          let i = 0;
          for (let it of obj) {
            if (typeof replacer === "function") {
              const key = obj instanceof Set ? it : String(i++);
              it = replacer.call(obj, key, it);
            }
            seq.items.push(createNode.createNode(it, void 0, ctx));
          }
        }
        return seq;
      }
    };
    function asItemIndex(key) {
      let idx = identity.isScalar(key) ? key.value : key;
      if (idx && typeof idx === "string")
        idx = Number(idx);
      return typeof idx === "number" && Number.isInteger(idx) && idx >= 0 ? idx : null;
    }
    exports.YAMLSeq = YAMLSeq;
  }
});

// ../node_modules/yaml/dist/schema/common/seq.js
var require_seq = __commonJS({
  "../node_modules/yaml/dist/schema/common/seq.js"(exports) {
    "use strict";
    var identity = require_identity();
    var YAMLSeq = require_YAMLSeq();
    var seq = {
      collection: "seq",
      default: true,
      nodeClass: YAMLSeq.YAMLSeq,
      tag: "tag:yaml.org,2002:seq",
      resolve(seq2, onError) {
        if (!identity.isSeq(seq2))
          onError("Expected a sequence for this tag");
        return seq2;
      },
      createNode: (schema, obj, ctx) => YAMLSeq.YAMLSeq.from(schema, obj, ctx)
    };
    exports.seq = seq;
  }
});

// ../node_modules/yaml/dist/schema/common/string.js
var require_string = __commonJS({
  "../node_modules/yaml/dist/schema/common/string.js"(exports) {
    "use strict";
    var stringifyString = require_stringifyString();
    var string = {
      identify: (value) => typeof value === "string",
      default: true,
      tag: "tag:yaml.org,2002:str",
      resolve: (str) => str,
      stringify(item, ctx, onComment, onChompKeep) {
        ctx = Object.assign({ actualString: true }, ctx);
        return stringifyString.stringifyString(item, ctx, onComment, onChompKeep);
      }
    };
    exports.string = string;
  }
});

// ../node_modules/yaml/dist/schema/common/null.js
var require_null = __commonJS({
  "../node_modules/yaml/dist/schema/common/null.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var nullTag = {
      identify: (value) => value == null,
      createNode: () => new Scalar.Scalar(null),
      default: true,
      tag: "tag:yaml.org,2002:null",
      test: /^(?:~|[Nn]ull|NULL)?$/,
      resolve: () => new Scalar.Scalar(null),
      stringify: ({ source }, ctx) => typeof source === "string" && nullTag.test.test(source) ? source : ctx.options.nullStr
    };
    exports.nullTag = nullTag;
  }
});

// ../node_modules/yaml/dist/schema/core/bool.js
var require_bool = __commonJS({
  "../node_modules/yaml/dist/schema/core/bool.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var boolTag = {
      identify: (value) => typeof value === "boolean",
      default: true,
      tag: "tag:yaml.org,2002:bool",
      test: /^(?:[Tt]rue|TRUE|[Ff]alse|FALSE)$/,
      resolve: (str) => new Scalar.Scalar(str[0] === "t" || str[0] === "T"),
      stringify({ source, value }, ctx) {
        if (source && boolTag.test.test(source)) {
          const sv = source[0] === "t" || source[0] === "T";
          if (value === sv)
            return source;
        }
        return value ? ctx.options.trueStr : ctx.options.falseStr;
      }
    };
    exports.boolTag = boolTag;
  }
});

// ../node_modules/yaml/dist/stringify/stringifyNumber.js
var require_stringifyNumber = __commonJS({
  "../node_modules/yaml/dist/stringify/stringifyNumber.js"(exports) {
    "use strict";
    function stringifyNumber({ format, minFractionDigits, tag, value }) {
      if (typeof value === "bigint")
        return String(value);
      const num = typeof value === "number" ? value : Number(value);
      if (!isFinite(num))
        return isNaN(num) ? ".nan" : num < 0 ? "-.inf" : ".inf";
      let n = Object.is(value, -0) ? "-0" : JSON.stringify(value);
      if (!format && minFractionDigits && (!tag || tag === "tag:yaml.org,2002:float") && /^-?\d/.test(n) && !n.includes("e")) {
        let i = n.indexOf(".");
        if (i < 0) {
          i = n.length;
          n += ".";
        }
        let d = minFractionDigits - (n.length - i - 1);
        while (d-- > 0)
          n += "0";
      }
      return n;
    }
    exports.stringifyNumber = stringifyNumber;
  }
});

// ../node_modules/yaml/dist/schema/core/float.js
var require_float = __commonJS({
  "../node_modules/yaml/dist/schema/core/float.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var stringifyNumber = require_stringifyNumber();
    var floatNaN = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
      resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
      stringify: stringifyNumber.stringifyNumber
    };
    var floatExp = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      format: "EXP",
      test: /^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)[eE][-+]?[0-9]+$/,
      resolve: (str) => parseFloat(str),
      stringify(node) {
        const num = Number(node.value);
        return isFinite(num) ? num.toExponential() : stringifyNumber.stringifyNumber(node);
      }
    };
    var float = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^[-+]?(?:\.[0-9]+|[0-9]+\.[0-9]*)$/,
      resolve(str) {
        const node = new Scalar.Scalar(parseFloat(str));
        const dot = str.indexOf(".");
        if (dot !== -1 && str[str.length - 1] === "0")
          node.minFractionDigits = str.length - dot - 1;
        return node;
      },
      stringify: stringifyNumber.stringifyNumber
    };
    exports.float = float;
    exports.floatExp = floatExp;
    exports.floatNaN = floatNaN;
  }
});

// ../node_modules/yaml/dist/schema/core/int.js
var require_int = __commonJS({
  "../node_modules/yaml/dist/schema/core/int.js"(exports) {
    "use strict";
    var stringifyNumber = require_stringifyNumber();
    var intIdentify = (value) => typeof value === "bigint" || Number.isInteger(value);
    var intResolve = (str, offset, radix, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str.substring(offset), radix);
    function intStringify(node, radix, prefix) {
      const { value } = node;
      if (intIdentify(value) && value >= 0)
        return prefix + value.toString(radix);
      return stringifyNumber.stringifyNumber(node);
    }
    var intOct = {
      identify: (value) => intIdentify(value) && value >= 0,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "OCT",
      test: /^0o[0-7]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 2, 8, opt),
      stringify: (node) => intStringify(node, 8, "0o")
    };
    var int = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      test: /^[-+]?[0-9]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 0, 10, opt),
      stringify: stringifyNumber.stringifyNumber
    };
    var intHex = {
      identify: (value) => intIdentify(value) && value >= 0,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "HEX",
      test: /^0x[0-9a-fA-F]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 2, 16, opt),
      stringify: (node) => intStringify(node, 16, "0x")
    };
    exports.int = int;
    exports.intHex = intHex;
    exports.intOct = intOct;
  }
});

// ../node_modules/yaml/dist/schema/core/schema.js
var require_schema = __commonJS({
  "../node_modules/yaml/dist/schema/core/schema.js"(exports) {
    "use strict";
    var map = require_map();
    var _null = require_null();
    var seq = require_seq();
    var string = require_string();
    var bool2 = require_bool();
    var float = require_float();
    var int = require_int();
    var schema = [
      map.map,
      seq.seq,
      string.string,
      _null.nullTag,
      bool2.boolTag,
      int.intOct,
      int.int,
      int.intHex,
      float.floatNaN,
      float.floatExp,
      float.float
    ];
    exports.schema = schema;
  }
});

// ../node_modules/yaml/dist/schema/json/schema.js
var require_schema2 = __commonJS({
  "../node_modules/yaml/dist/schema/json/schema.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var map = require_map();
    var seq = require_seq();
    function intIdentify(value) {
      return typeof value === "bigint" || Number.isInteger(value);
    }
    var stringifyJSON = ({ value }) => JSON.stringify(value);
    var jsonScalars = [
      {
        identify: (value) => typeof value === "string",
        default: true,
        tag: "tag:yaml.org,2002:str",
        resolve: (str) => str,
        stringify: stringifyJSON
      },
      {
        identify: (value) => value == null,
        createNode: () => new Scalar.Scalar(null),
        default: true,
        tag: "tag:yaml.org,2002:null",
        test: /^null$/,
        resolve: () => null,
        stringify: stringifyJSON
      },
      {
        identify: (value) => typeof value === "boolean",
        default: true,
        tag: "tag:yaml.org,2002:bool",
        test: /^true$|^false$/,
        resolve: (str) => str === "true",
        stringify: stringifyJSON
      },
      {
        identify: intIdentify,
        default: true,
        tag: "tag:yaml.org,2002:int",
        test: /^-?(?:0|[1-9][0-9]*)$/,
        resolve: (str, _onError, { intAsBigInt }) => intAsBigInt ? BigInt(str) : parseInt(str, 10),
        stringify: ({ value }) => intIdentify(value) ? value.toString() : JSON.stringify(value)
      },
      {
        identify: (value) => typeof value === "number",
        default: true,
        tag: "tag:yaml.org,2002:float",
        test: /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]*)?(?:[eE][-+]?[0-9]+)?$/,
        resolve: (str) => parseFloat(str),
        stringify: stringifyJSON
      }
    ];
    var jsonError = {
      default: true,
      tag: "",
      test: /^/,
      resolve(str, onError) {
        onError(`Unresolved plain scalar ${JSON.stringify(str)}`);
        return str;
      }
    };
    var schema = [map.map, seq.seq].concat(jsonScalars, jsonError);
    exports.schema = schema;
  }
});

// ../node_modules/yaml/dist/schema/yaml-1.1/binary.js
var require_binary = __commonJS({
  "../node_modules/yaml/dist/schema/yaml-1.1/binary.js"(exports) {
    "use strict";
    var node_buffer = __require("buffer");
    var Scalar = require_Scalar();
    var stringifyString = require_stringifyString();
    var binary = {
      identify: (value) => value instanceof Uint8Array,
      // Buffer inherits from Uint8Array
      default: false,
      tag: "tag:yaml.org,2002:binary",
      /**
       * Returns a Buffer in node and an Uint8Array in browsers
       *
       * To use the resulting buffer as an image, you'll want to do something like:
       *
       *   const blob = new Blob([buffer], { type: 'image/jpeg' })
       *   document.querySelector('#photo').src = URL.createObjectURL(blob)
       */
      resolve(src, onError) {
        if (typeof node_buffer.Buffer === "function") {
          return node_buffer.Buffer.from(src, "base64");
        } else if (typeof atob === "function") {
          const str = atob(src.replace(/[\n\r]/g, ""));
          const buffer = new Uint8Array(str.length);
          for (let i = 0; i < str.length; ++i)
            buffer[i] = str.charCodeAt(i);
          return buffer;
        } else {
          onError("This environment does not support reading binary tags; either Buffer or atob is required");
          return src;
        }
      },
      stringify({ comment, type, value }, ctx, onComment, onChompKeep) {
        if (!value)
          return "";
        const buf = value;
        let str;
        if (typeof node_buffer.Buffer === "function") {
          str = buf instanceof node_buffer.Buffer ? buf.toString("base64") : node_buffer.Buffer.from(buf.buffer).toString("base64");
        } else if (typeof btoa === "function") {
          let s = "";
          for (let i = 0; i < buf.length; ++i)
            s += String.fromCharCode(buf[i]);
          str = btoa(s);
        } else {
          throw new Error("This environment does not support writing binary tags; either Buffer or btoa is required");
        }
        type ?? (type = Scalar.Scalar.BLOCK_LITERAL);
        if (type !== Scalar.Scalar.QUOTE_DOUBLE) {
          const lineWidth = Math.max(ctx.options.lineWidth - ctx.indent.length, ctx.options.minContentWidth);
          const n = Math.ceil(str.length / lineWidth);
          const lines = new Array(n);
          for (let i = 0, o = 0; i < n; ++i, o += lineWidth) {
            lines[i] = str.substr(o, lineWidth);
          }
          str = lines.join(type === Scalar.Scalar.BLOCK_LITERAL ? "\n" : " ");
        }
        return stringifyString.stringifyString({ comment, type, value: str }, ctx, onComment, onChompKeep);
      }
    };
    exports.binary = binary;
  }
});

// ../node_modules/yaml/dist/schema/yaml-1.1/pairs.js
var require_pairs = __commonJS({
  "../node_modules/yaml/dist/schema/yaml-1.1/pairs.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Pair = require_Pair();
    var Scalar = require_Scalar();
    var YAMLSeq = require_YAMLSeq();
    function resolvePairs(seq, onError) {
      if (identity.isSeq(seq)) {
        for (let i = 0; i < seq.items.length; ++i) {
          let item = seq.items[i];
          if (identity.isPair(item))
            continue;
          else if (identity.isMap(item)) {
            if (item.items.length > 1)
              onError("Each pair must have its own sequence indicator");
            const pair = item.items[0] || new Pair.Pair(new Scalar.Scalar(null));
            if (item.commentBefore)
              pair.key.commentBefore = pair.key.commentBefore ? `${item.commentBefore}
${pair.key.commentBefore}` : item.commentBefore;
            if (item.comment) {
              const cn = pair.value ?? pair.key;
              cn.comment = cn.comment ? `${item.comment}
${cn.comment}` : item.comment;
            }
            item = pair;
          }
          seq.items[i] = identity.isPair(item) ? item : new Pair.Pair(item);
        }
      } else
        onError("Expected a sequence for this tag");
      return seq;
    }
    function createPairs(schema, iterable, ctx) {
      const { replacer } = ctx;
      const pairs2 = new YAMLSeq.YAMLSeq(schema);
      pairs2.tag = "tag:yaml.org,2002:pairs";
      let i = 0;
      if (iterable && Symbol.iterator in Object(iterable))
        for (let it of iterable) {
          if (typeof replacer === "function")
            it = replacer.call(iterable, String(i++), it);
          let key, value;
          if (Array.isArray(it)) {
            if (it.length === 2) {
              key = it[0];
              value = it[1];
            } else
              throw new TypeError(`Expected [key, value] tuple: ${it}`);
          } else if (it && it instanceof Object) {
            const keys = Object.keys(it);
            if (keys.length === 1) {
              key = keys[0];
              value = it[key];
            } else {
              throw new TypeError(`Expected tuple with one key, not ${keys.length} keys`);
            }
          } else {
            key = it;
          }
          pairs2.items.push(Pair.createPair(key, value, ctx));
        }
      return pairs2;
    }
    var pairs = {
      collection: "seq",
      default: false,
      tag: "tag:yaml.org,2002:pairs",
      resolve: resolvePairs,
      createNode: createPairs
    };
    exports.createPairs = createPairs;
    exports.pairs = pairs;
    exports.resolvePairs = resolvePairs;
  }
});

// ../node_modules/yaml/dist/schema/yaml-1.1/omap.js
var require_omap = __commonJS({
  "../node_modules/yaml/dist/schema/yaml-1.1/omap.js"(exports) {
    "use strict";
    var identity = require_identity();
    var toJS = require_toJS();
    var YAMLMap = require_YAMLMap();
    var YAMLSeq = require_YAMLSeq();
    var pairs = require_pairs();
    var YAMLOMap = class _YAMLOMap extends YAMLSeq.YAMLSeq {
      constructor() {
        super();
        this.add = YAMLMap.YAMLMap.prototype.add.bind(this);
        this.delete = YAMLMap.YAMLMap.prototype.delete.bind(this);
        this.get = YAMLMap.YAMLMap.prototype.get.bind(this);
        this.has = YAMLMap.YAMLMap.prototype.has.bind(this);
        this.set = YAMLMap.YAMLMap.prototype.set.bind(this);
        this.tag = _YAMLOMap.tag;
      }
      /**
       * If `ctx` is given, the return type is actually `Map<unknown, unknown>`,
       * but TypeScript won't allow widening the signature of a child method.
       */
      toJSON(_, ctx) {
        if (!ctx)
          return super.toJSON(_);
        const map = /* @__PURE__ */ new Map();
        if (ctx?.onCreate)
          ctx.onCreate(map);
        for (const pair of this.items) {
          let key, value;
          if (identity.isPair(pair)) {
            key = toJS.toJS(pair.key, "", ctx);
            value = toJS.toJS(pair.value, key, ctx);
          } else {
            key = toJS.toJS(pair, "", ctx);
          }
          if (map.has(key))
            throw new Error("Ordered maps must not include duplicate keys");
          map.set(key, value);
        }
        return map;
      }
      static from(schema, iterable, ctx) {
        const pairs$1 = pairs.createPairs(schema, iterable, ctx);
        const omap2 = new this();
        omap2.items = pairs$1.items;
        return omap2;
      }
    };
    YAMLOMap.tag = "tag:yaml.org,2002:omap";
    var omap = {
      collection: "seq",
      identify: (value) => value instanceof Map,
      nodeClass: YAMLOMap,
      default: false,
      tag: "tag:yaml.org,2002:omap",
      resolve(seq, onError) {
        const pairs$1 = pairs.resolvePairs(seq, onError);
        const seenKeys = [];
        for (const { key } of pairs$1.items) {
          if (identity.isScalar(key)) {
            if (seenKeys.includes(key.value)) {
              onError(`Ordered maps must not include duplicate keys: ${key.value}`);
            } else {
              seenKeys.push(key.value);
            }
          }
        }
        return Object.assign(new YAMLOMap(), pairs$1);
      },
      createNode: (schema, iterable, ctx) => YAMLOMap.from(schema, iterable, ctx)
    };
    exports.YAMLOMap = YAMLOMap;
    exports.omap = omap;
  }
});

// ../node_modules/yaml/dist/schema/yaml-1.1/bool.js
var require_bool2 = __commonJS({
  "../node_modules/yaml/dist/schema/yaml-1.1/bool.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    function boolStringify({ value, source }, ctx) {
      const boolObj = value ? trueTag : falseTag;
      if (source && boolObj.test.test(source))
        return source;
      return value ? ctx.options.trueStr : ctx.options.falseStr;
    }
    var trueTag = {
      identify: (value) => value === true,
      default: true,
      tag: "tag:yaml.org,2002:bool",
      test: /^(?:Y|y|[Yy]es|YES|[Tt]rue|TRUE|[Oo]n|ON)$/,
      resolve: () => new Scalar.Scalar(true),
      stringify: boolStringify
    };
    var falseTag = {
      identify: (value) => value === false,
      default: true,
      tag: "tag:yaml.org,2002:bool",
      test: /^(?:N|n|[Nn]o|NO|[Ff]alse|FALSE|[Oo]ff|OFF)$/,
      resolve: () => new Scalar.Scalar(false),
      stringify: boolStringify
    };
    exports.falseTag = falseTag;
    exports.trueTag = trueTag;
  }
});

// ../node_modules/yaml/dist/schema/yaml-1.1/float.js
var require_float2 = __commonJS({
  "../node_modules/yaml/dist/schema/yaml-1.1/float.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var stringifyNumber = require_stringifyNumber();
    var floatNaN = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^(?:[-+]?\.(?:inf|Inf|INF)|\.nan|\.NaN|\.NAN)$/,
      resolve: (str) => str.slice(-3).toLowerCase() === "nan" ? NaN : str[0] === "-" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY,
      stringify: stringifyNumber.stringifyNumber
    };
    var floatExp = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      format: "EXP",
      test: /^[-+]?(?:[0-9][0-9_]*)?(?:\.[0-9_]*)?[eE][-+]?[0-9]+$/,
      resolve: (str) => parseFloat(str.replace(/_/g, "")),
      stringify(node) {
        const num = Number(node.value);
        return isFinite(num) ? num.toExponential() : stringifyNumber.stringifyNumber(node);
      }
    };
    var float = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      test: /^[-+]?(?:[0-9][0-9_]*)?\.[0-9_]*$/,
      resolve(str) {
        const node = new Scalar.Scalar(parseFloat(str.replace(/_/g, "")));
        const dot = str.indexOf(".");
        if (dot !== -1) {
          const f = str.substring(dot + 1).replace(/_/g, "");
          if (f[f.length - 1] === "0")
            node.minFractionDigits = f.length;
        }
        return node;
      },
      stringify: stringifyNumber.stringifyNumber
    };
    exports.float = float;
    exports.floatExp = floatExp;
    exports.floatNaN = floatNaN;
  }
});

// ../node_modules/yaml/dist/schema/yaml-1.1/int.js
var require_int2 = __commonJS({
  "../node_modules/yaml/dist/schema/yaml-1.1/int.js"(exports) {
    "use strict";
    var stringifyNumber = require_stringifyNumber();
    var intIdentify = (value) => typeof value === "bigint" || Number.isInteger(value);
    function intResolve(str, offset, radix, { intAsBigInt }) {
      const sign = str[0];
      if (sign === "-" || sign === "+")
        offset += 1;
      str = str.substring(offset).replace(/_/g, "");
      if (intAsBigInt) {
        switch (radix) {
          case 2:
            str = `0b${str}`;
            break;
          case 8:
            str = `0o${str}`;
            break;
          case 16:
            str = `0x${str}`;
            break;
        }
        const n2 = BigInt(str);
        return sign === "-" ? BigInt(-1) * n2 : n2;
      }
      const n = parseInt(str, radix);
      return sign === "-" ? -1 * n : n;
    }
    function intStringify(node, radix, prefix) {
      const { value } = node;
      if (intIdentify(value)) {
        const str = value.toString(radix);
        return value < 0 ? "-" + prefix + str.substr(1) : prefix + str;
      }
      return stringifyNumber.stringifyNumber(node);
    }
    var intBin = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "BIN",
      test: /^[-+]?0b[0-1_]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 2, 2, opt),
      stringify: (node) => intStringify(node, 2, "0b")
    };
    var intOct = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "OCT",
      test: /^[-+]?0[0-7_]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 1, 8, opt),
      stringify: (node) => intStringify(node, 8, "0")
    };
    var int = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      test: /^[-+]?[0-9][0-9_]*$/,
      resolve: (str, _onError, opt) => intResolve(str, 0, 10, opt),
      stringify: stringifyNumber.stringifyNumber
    };
    var intHex = {
      identify: intIdentify,
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "HEX",
      test: /^[-+]?0x[0-9a-fA-F_]+$/,
      resolve: (str, _onError, opt) => intResolve(str, 2, 16, opt),
      stringify: (node) => intStringify(node, 16, "0x")
    };
    exports.int = int;
    exports.intBin = intBin;
    exports.intHex = intHex;
    exports.intOct = intOct;
  }
});

// ../node_modules/yaml/dist/schema/yaml-1.1/set.js
var require_set = __commonJS({
  "../node_modules/yaml/dist/schema/yaml-1.1/set.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Pair = require_Pair();
    var YAMLMap = require_YAMLMap();
    var YAMLSet = class _YAMLSet extends YAMLMap.YAMLMap {
      constructor(schema) {
        super(schema);
        this.tag = _YAMLSet.tag;
      }
      add(key) {
        let pair;
        if (identity.isPair(key))
          pair = key;
        else if (key && typeof key === "object" && "key" in key && "value" in key && key.value === null)
          pair = new Pair.Pair(key.key, null);
        else
          pair = new Pair.Pair(key, null);
        const prev = YAMLMap.findPair(this.items, pair.key);
        if (!prev)
          this.items.push(pair);
      }
      /**
       * If `keepPair` is `true`, returns the Pair matching `key`.
       * Otherwise, returns the value of that Pair's key.
       */
      get(key, keepPair) {
        const pair = YAMLMap.findPair(this.items, key);
        return !keepPair && identity.isPair(pair) ? identity.isScalar(pair.key) ? pair.key.value : pair.key : pair;
      }
      set(key, value) {
        if (typeof value !== "boolean")
          throw new Error(`Expected boolean value for set(key, value) in a YAML set, not ${typeof value}`);
        const prev = YAMLMap.findPair(this.items, key);
        if (prev && !value) {
          this.items.splice(this.items.indexOf(prev), 1);
        } else if (!prev && value) {
          this.items.push(new Pair.Pair(key));
        }
      }
      toJSON(_, ctx) {
        return super.toJSON(_, ctx, Set);
      }
      toString(ctx, onComment, onChompKeep) {
        if (!ctx)
          return JSON.stringify(this);
        if (this.hasAllNullValues(true))
          return super.toString(Object.assign({}, ctx, { allNullValues: true }), onComment, onChompKeep);
        else
          throw new Error("Set items must all have null values");
      }
      static from(schema, iterable, ctx) {
        const { replacer } = ctx;
        const set2 = new this(schema);
        if (iterable && Symbol.iterator in Object(iterable))
          for (let value of iterable) {
            if (typeof replacer === "function")
              value = replacer.call(iterable, value, value);
            set2.items.push(Pair.createPair(value, null, ctx));
          }
        return set2;
      }
    };
    YAMLSet.tag = "tag:yaml.org,2002:set";
    var set = {
      collection: "map",
      identify: (value) => value instanceof Set,
      nodeClass: YAMLSet,
      default: false,
      tag: "tag:yaml.org,2002:set",
      createNode: (schema, iterable, ctx) => YAMLSet.from(schema, iterable, ctx),
      resolve(map, onError) {
        if (identity.isMap(map)) {
          if (map.hasAllNullValues(true))
            return Object.assign(new YAMLSet(), map);
          else
            onError("Set items must all have null values");
        } else
          onError("Expected a mapping for this tag");
        return map;
      }
    };
    exports.YAMLSet = YAMLSet;
    exports.set = set;
  }
});

// ../node_modules/yaml/dist/schema/yaml-1.1/timestamp.js
var require_timestamp = __commonJS({
  "../node_modules/yaml/dist/schema/yaml-1.1/timestamp.js"(exports) {
    "use strict";
    var stringifyNumber = require_stringifyNumber();
    function parseSexagesimal(str, asBigInt) {
      const sign = str[0];
      const parts = sign === "-" || sign === "+" ? str.substring(1) : str;
      const num = (n) => asBigInt ? BigInt(n) : Number(n);
      const res = parts.replace(/_/g, "").split(":").reduce((res2, p) => res2 * num(60) + num(p), num(0));
      return sign === "-" ? num(-1) * res : res;
    }
    function stringifySexagesimal(node) {
      let { value } = node;
      let num = (n) => n;
      if (typeof value === "bigint")
        num = (n) => BigInt(n);
      else if (isNaN(value) || !isFinite(value))
        return stringifyNumber.stringifyNumber(node);
      let sign = "";
      if (value < 0) {
        sign = "-";
        value *= num(-1);
      }
      const _60 = num(60);
      const parts = [value % _60];
      if (value < 60) {
        parts.unshift(0);
      } else {
        value = (value - parts[0]) / _60;
        parts.unshift(value % _60);
        if (value >= 60) {
          value = (value - parts[0]) / _60;
          parts.unshift(value);
        }
      }
      return sign + parts.map((n) => String(n).padStart(2, "0")).join(":").replace(/000000\d*$/, "");
    }
    var intTime = {
      identify: (value) => typeof value === "bigint" || Number.isInteger(value),
      default: true,
      tag: "tag:yaml.org,2002:int",
      format: "TIME",
      test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+$/,
      resolve: (str, _onError, { intAsBigInt }) => parseSexagesimal(str, intAsBigInt),
      stringify: stringifySexagesimal
    };
    var floatTime = {
      identify: (value) => typeof value === "number",
      default: true,
      tag: "tag:yaml.org,2002:float",
      format: "TIME",
      test: /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*$/,
      resolve: (str) => parseSexagesimal(str, false),
      stringify: stringifySexagesimal
    };
    var timestamp = {
      identify: (value) => value instanceof Date,
      default: true,
      tag: "tag:yaml.org,2002:timestamp",
      // If the time zone is omitted, the timestamp is assumed to be specified in UTC. The time part
      // may be omitted altogether, resulting in a date format. In such a case, the time part is
      // assumed to be 00:00:00Z (start of day, UTC).
      test: RegExp("^([0-9]{4})-([0-9]{1,2})-([0-9]{1,2})(?:(?:t|T|[ \\t]+)([0-9]{1,2}):([0-9]{1,2}):([0-9]{1,2}(\\.[0-9]+)?)(?:[ \\t]*(Z|[-+][012]?[0-9](?::[0-9]{2})?))?)?$"),
      resolve(str) {
        const match = str.match(timestamp.test);
        if (!match)
          throw new Error("!!timestamp expects a date, starting with yyyy-mm-dd");
        const [, year, month, day, hour, minute, second] = match.map(Number);
        const millisec = match[7] ? Number((match[7] + "00").substr(1, 3)) : 0;
        let date = Date.UTC(year, month - 1, day, hour || 0, minute || 0, second || 0, millisec);
        const tz = match[8];
        if (tz && tz !== "Z") {
          let d = parseSexagesimal(tz, false);
          if (Math.abs(d) < 30)
            d *= 60;
          date -= 6e4 * d;
        }
        return new Date(date);
      },
      stringify: ({ value }) => value?.toISOString().replace(/(T00:00:00)?\.000Z$/, "") ?? ""
    };
    exports.floatTime = floatTime;
    exports.intTime = intTime;
    exports.timestamp = timestamp;
  }
});

// ../node_modules/yaml/dist/schema/yaml-1.1/schema.js
var require_schema3 = __commonJS({
  "../node_modules/yaml/dist/schema/yaml-1.1/schema.js"(exports) {
    "use strict";
    var map = require_map();
    var _null = require_null();
    var seq = require_seq();
    var string = require_string();
    var binary = require_binary();
    var bool2 = require_bool2();
    var float = require_float2();
    var int = require_int2();
    var merge = require_merge();
    var omap = require_omap();
    var pairs = require_pairs();
    var set = require_set();
    var timestamp = require_timestamp();
    var schema = [
      map.map,
      seq.seq,
      string.string,
      _null.nullTag,
      bool2.trueTag,
      bool2.falseTag,
      int.intBin,
      int.intOct,
      int.int,
      int.intHex,
      float.floatNaN,
      float.floatExp,
      float.float,
      binary.binary,
      merge.merge,
      omap.omap,
      pairs.pairs,
      set.set,
      timestamp.intTime,
      timestamp.floatTime,
      timestamp.timestamp
    ];
    exports.schema = schema;
  }
});

// ../node_modules/yaml/dist/schema/tags.js
var require_tags = __commonJS({
  "../node_modules/yaml/dist/schema/tags.js"(exports) {
    "use strict";
    var map = require_map();
    var _null = require_null();
    var seq = require_seq();
    var string = require_string();
    var bool2 = require_bool();
    var float = require_float();
    var int = require_int();
    var schema = require_schema();
    var schema$1 = require_schema2();
    var binary = require_binary();
    var merge = require_merge();
    var omap = require_omap();
    var pairs = require_pairs();
    var schema$2 = require_schema3();
    var set = require_set();
    var timestamp = require_timestamp();
    var schemas = /* @__PURE__ */ new Map([
      ["core", schema.schema],
      ["failsafe", [map.map, seq.seq, string.string]],
      ["json", schema$1.schema],
      ["yaml11", schema$2.schema],
      ["yaml-1.1", schema$2.schema]
    ]);
    var tagsByName = {
      binary: binary.binary,
      bool: bool2.boolTag,
      float: float.float,
      floatExp: float.floatExp,
      floatNaN: float.floatNaN,
      floatTime: timestamp.floatTime,
      int: int.int,
      intHex: int.intHex,
      intOct: int.intOct,
      intTime: timestamp.intTime,
      map: map.map,
      merge: merge.merge,
      null: _null.nullTag,
      omap: omap.omap,
      pairs: pairs.pairs,
      seq: seq.seq,
      set: set.set,
      timestamp: timestamp.timestamp
    };
    var coreKnownTags = {
      "tag:yaml.org,2002:binary": binary.binary,
      "tag:yaml.org,2002:merge": merge.merge,
      "tag:yaml.org,2002:omap": omap.omap,
      "tag:yaml.org,2002:pairs": pairs.pairs,
      "tag:yaml.org,2002:set": set.set,
      "tag:yaml.org,2002:timestamp": timestamp.timestamp
    };
    function getTags(customTags, schemaName, addMergeTag) {
      const schemaTags = schemas.get(schemaName);
      if (schemaTags && !customTags) {
        return addMergeTag && !schemaTags.includes(merge.merge) ? schemaTags.concat(merge.merge) : schemaTags.slice();
      }
      let tags = schemaTags;
      if (!tags) {
        if (Array.isArray(customTags))
          tags = [];
        else {
          const keys = Array.from(schemas.keys()).filter((key) => key !== "yaml11").map((key) => JSON.stringify(key)).join(", ");
          throw new Error(`Unknown schema "${schemaName}"; use one of ${keys} or define customTags array`);
        }
      }
      if (Array.isArray(customTags)) {
        for (const tag of customTags)
          tags = tags.concat(tag);
      } else if (typeof customTags === "function") {
        tags = customTags(tags.slice());
      }
      if (addMergeTag)
        tags = tags.concat(merge.merge);
      return tags.reduce((tags2, tag) => {
        const tagObj = typeof tag === "string" ? tagsByName[tag] : tag;
        if (!tagObj) {
          const tagName = JSON.stringify(tag);
          const keys = Object.keys(tagsByName).map((key) => JSON.stringify(key)).join(", ");
          throw new Error(`Unknown custom tag ${tagName}; use one of ${keys}`);
        }
        if (!tags2.includes(tagObj))
          tags2.push(tagObj);
        return tags2;
      }, []);
    }
    exports.coreKnownTags = coreKnownTags;
    exports.getTags = getTags;
  }
});

// ../node_modules/yaml/dist/schema/Schema.js
var require_Schema = __commonJS({
  "../node_modules/yaml/dist/schema/Schema.js"(exports) {
    "use strict";
    var identity = require_identity();
    var map = require_map();
    var seq = require_seq();
    var string = require_string();
    var tags = require_tags();
    var sortMapEntriesByKey = (a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
    var Schema = class _Schema {
      constructor({ compat, customTags, merge, resolveKnownTags, schema, sortMapEntries, toStringDefaults }) {
        this.compat = Array.isArray(compat) ? tags.getTags(compat, "compat") : compat ? tags.getTags(null, compat) : null;
        this.name = typeof schema === "string" && schema || "core";
        this.knownTags = resolveKnownTags ? tags.coreKnownTags : {};
        this.tags = tags.getTags(customTags, this.name, merge);
        this.toStringOptions = toStringDefaults ?? null;
        Object.defineProperty(this, identity.MAP, { value: map.map });
        Object.defineProperty(this, identity.SCALAR, { value: string.string });
        Object.defineProperty(this, identity.SEQ, { value: seq.seq });
        this.sortMapEntries = typeof sortMapEntries === "function" ? sortMapEntries : sortMapEntries === true ? sortMapEntriesByKey : null;
      }
      clone() {
        const copy = Object.create(_Schema.prototype, Object.getOwnPropertyDescriptors(this));
        copy.tags = this.tags.slice();
        return copy;
      }
    };
    exports.Schema = Schema;
  }
});

// ../node_modules/yaml/dist/stringify/stringifyDocument.js
var require_stringifyDocument = __commonJS({
  "../node_modules/yaml/dist/stringify/stringifyDocument.js"(exports) {
    "use strict";
    var identity = require_identity();
    var stringify = require_stringify();
    var stringifyComment = require_stringifyComment();
    function stringifyDocument(doc, options) {
      const lines = [];
      let hasDirectives = options.directives === true;
      if (options.directives !== false && doc.directives) {
        const dir = doc.directives.toString(doc);
        if (dir) {
          lines.push(dir);
          hasDirectives = true;
        } else if (doc.directives.docStart)
          hasDirectives = true;
      }
      if (hasDirectives)
        lines.push("---");
      const ctx = stringify.createStringifyContext(doc, options);
      const { commentString } = ctx.options;
      if (doc.commentBefore) {
        if (lines.length !== 1)
          lines.unshift("");
        const cs = commentString(doc.commentBefore);
        lines.unshift(stringifyComment.indentComment(cs, ""));
      }
      let chompKeep = false;
      let contentComment = null;
      if (doc.contents) {
        if (identity.isNode(doc.contents)) {
          if (doc.contents.spaceBefore && hasDirectives)
            lines.push("");
          if (doc.contents.commentBefore) {
            const cs = commentString(doc.contents.commentBefore);
            lines.push(stringifyComment.indentComment(cs, ""));
          }
          ctx.forceBlockIndent = !!doc.comment;
          contentComment = doc.contents.comment;
        }
        const onChompKeep = contentComment ? void 0 : () => chompKeep = true;
        let body = stringify.stringify(doc.contents, ctx, () => contentComment = null, onChompKeep);
        if (contentComment)
          body += stringifyComment.lineComment(body, "", commentString(contentComment));
        if ((body[0] === "|" || body[0] === ">") && lines[lines.length - 1] === "---") {
          lines[lines.length - 1] = `--- ${body}`;
        } else
          lines.push(body);
      } else {
        lines.push(stringify.stringify(doc.contents, ctx));
      }
      if (doc.directives?.docEnd) {
        if (doc.comment) {
          const cs = commentString(doc.comment);
          if (cs.includes("\n")) {
            lines.push("...");
            lines.push(stringifyComment.indentComment(cs, ""));
          } else {
            lines.push(`... ${cs}`);
          }
        } else {
          lines.push("...");
        }
      } else {
        let dc = doc.comment;
        if (dc && chompKeep)
          dc = dc.replace(/^\n+/, "");
        if (dc) {
          if ((!chompKeep || contentComment) && lines[lines.length - 1] !== "")
            lines.push("");
          lines.push(stringifyComment.indentComment(commentString(dc), ""));
        }
      }
      return lines.join("\n") + "\n";
    }
    exports.stringifyDocument = stringifyDocument;
  }
});

// ../node_modules/yaml/dist/doc/Document.js
var require_Document = __commonJS({
  "../node_modules/yaml/dist/doc/Document.js"(exports) {
    "use strict";
    var Alias = require_Alias();
    var Collection = require_Collection();
    var identity = require_identity();
    var Pair = require_Pair();
    var toJS = require_toJS();
    var Schema = require_Schema();
    var stringifyDocument = require_stringifyDocument();
    var anchors = require_anchors();
    var applyReviver = require_applyReviver();
    var createNode = require_createNode();
    var directives = require_directives();
    var Document = class _Document {
      constructor(value, replacer, options) {
        this.commentBefore = null;
        this.comment = null;
        this.errors = [];
        this.warnings = [];
        Object.defineProperty(this, identity.NODE_TYPE, { value: identity.DOC });
        let _replacer = null;
        if (typeof replacer === "function" || Array.isArray(replacer)) {
          _replacer = replacer;
        } else if (options === void 0 && replacer) {
          options = replacer;
          replacer = void 0;
        }
        const opt = Object.assign({
          intAsBigInt: false,
          keepSourceTokens: false,
          logLevel: "warn",
          prettyErrors: true,
          strict: true,
          stringKeys: false,
          uniqueKeys: true,
          version: "1.2"
        }, options);
        this.options = opt;
        let { version } = opt;
        if (options?._directives) {
          this.directives = options._directives.atDocument();
          if (this.directives.yaml.explicit)
            version = this.directives.yaml.version;
        } else
          this.directives = new directives.Directives({ version });
        this.setSchema(version, options);
        this.contents = value === void 0 ? null : this.createNode(value, _replacer, options);
      }
      /**
       * Create a deep copy of this Document and its contents.
       *
       * Custom Node values that inherit from `Object` still refer to their original instances.
       */
      clone() {
        const copy = Object.create(_Document.prototype, {
          [identity.NODE_TYPE]: { value: identity.DOC }
        });
        copy.commentBefore = this.commentBefore;
        copy.comment = this.comment;
        copy.errors = this.errors.slice();
        copy.warnings = this.warnings.slice();
        copy.options = Object.assign({}, this.options);
        if (this.directives)
          copy.directives = this.directives.clone();
        copy.schema = this.schema.clone();
        copy.contents = identity.isNode(this.contents) ? this.contents.clone(copy.schema) : this.contents;
        if (this.range)
          copy.range = this.range.slice();
        return copy;
      }
      /** Adds a value to the document. */
      add(value) {
        if (assertCollection(this.contents))
          this.contents.add(value);
      }
      /** Adds a value to the document. */
      addIn(path, value) {
        if (assertCollection(this.contents))
          this.contents.addIn(path, value);
      }
      /**
       * Create a new `Alias` node, ensuring that the target `node` has the required anchor.
       *
       * If `node` already has an anchor, `name` is ignored.
       * Otherwise, the `node.anchor` value will be set to `name`,
       * or if an anchor with that name is already present in the document,
       * `name` will be used as a prefix for a new unique anchor.
       * If `name` is undefined, the generated anchor will use 'a' as a prefix.
       */
      createAlias(node, name) {
        if (!node.anchor) {
          const prev = anchors.anchorNames(this);
          node.anchor = // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
          !name || prev.has(name) ? anchors.findNewAnchor(name || "a", prev) : name;
        }
        return new Alias.Alias(node.anchor);
      }
      createNode(value, replacer, options) {
        let _replacer = void 0;
        if (typeof replacer === "function") {
          value = replacer.call({ "": value }, "", value);
          _replacer = replacer;
        } else if (Array.isArray(replacer)) {
          const keyToStr = (v) => typeof v === "number" || v instanceof String || v instanceof Number;
          const asStr = replacer.filter(keyToStr).map(String);
          if (asStr.length > 0)
            replacer = replacer.concat(asStr);
          _replacer = replacer;
        } else if (options === void 0 && replacer) {
          options = replacer;
          replacer = void 0;
        }
        const { aliasDuplicateObjects, anchorPrefix, flow, keepUndefined, onTagObj, tag } = options ?? {};
        const { onAnchor, setAnchors, sourceObjects } = anchors.createNodeAnchors(
          this,
          // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
          anchorPrefix || "a"
        );
        const ctx = {
          aliasDuplicateObjects: aliasDuplicateObjects ?? true,
          keepUndefined: keepUndefined ?? false,
          onAnchor,
          onTagObj,
          replacer: _replacer,
          schema: this.schema,
          sourceObjects
        };
        const node = createNode.createNode(value, tag, ctx);
        if (flow && identity.isCollection(node))
          node.flow = true;
        setAnchors();
        return node;
      }
      /**
       * Convert a key and a value into a `Pair` using the current schema,
       * recursively wrapping all values as `Scalar` or `Collection` nodes.
       */
      createPair(key, value, options = {}) {
        const k = this.createNode(key, null, options);
        const v = this.createNode(value, null, options);
        return new Pair.Pair(k, v);
      }
      /**
       * Removes a value from the document.
       * @returns `true` if the item was found and removed.
       */
      delete(key) {
        return assertCollection(this.contents) ? this.contents.delete(key) : false;
      }
      /**
       * Removes a value from the document.
       * @returns `true` if the item was found and removed.
       */
      deleteIn(path) {
        if (Collection.isEmptyPath(path)) {
          if (this.contents == null)
            return false;
          this.contents = null;
          return true;
        }
        return assertCollection(this.contents) ? this.contents.deleteIn(path) : false;
      }
      /**
       * Returns item at `key`, or `undefined` if not found. By default unwraps
       * scalar values from their surrounding node; to disable set `keepScalar` to
       * `true` (collections are always returned intact).
       */
      get(key, keepScalar) {
        return identity.isCollection(this.contents) ? this.contents.get(key, keepScalar) : void 0;
      }
      /**
       * Returns item at `path`, or `undefined` if not found. By default unwraps
       * scalar values from their surrounding node; to disable set `keepScalar` to
       * `true` (collections are always returned intact).
       */
      getIn(path, keepScalar) {
        if (Collection.isEmptyPath(path))
          return !keepScalar && identity.isScalar(this.contents) ? this.contents.value : this.contents;
        return identity.isCollection(this.contents) ? this.contents.getIn(path, keepScalar) : void 0;
      }
      /**
       * Checks if the document includes a value with the key `key`.
       */
      has(key) {
        return identity.isCollection(this.contents) ? this.contents.has(key) : false;
      }
      /**
       * Checks if the document includes a value at `path`.
       */
      hasIn(path) {
        if (Collection.isEmptyPath(path))
          return this.contents !== void 0;
        return identity.isCollection(this.contents) ? this.contents.hasIn(path) : false;
      }
      /**
       * Sets a value in this document. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       */
      set(key, value) {
        if (this.contents == null) {
          this.contents = Collection.collectionFromPath(this.schema, [key], value);
        } else if (assertCollection(this.contents)) {
          this.contents.set(key, value);
        }
      }
      /**
       * Sets a value in this document. For `!!set`, `value` needs to be a
       * boolean to add/remove the item from the set.
       */
      setIn(path, value) {
        if (Collection.isEmptyPath(path)) {
          this.contents = value;
        } else if (this.contents == null) {
          this.contents = Collection.collectionFromPath(this.schema, Array.from(path), value);
        } else if (assertCollection(this.contents)) {
          this.contents.setIn(path, value);
        }
      }
      /**
       * Change the YAML version and schema used by the document.
       * A `null` version disables support for directives, explicit tags, anchors, and aliases.
       * It also requires the `schema` option to be given as a `Schema` instance value.
       *
       * Overrides all previously set schema options.
       */
      setSchema(version, options = {}) {
        if (typeof version === "number")
          version = String(version);
        let opt;
        switch (version) {
          case "1.1":
            if (this.directives)
              this.directives.yaml.version = "1.1";
            else
              this.directives = new directives.Directives({ version: "1.1" });
            opt = { resolveKnownTags: false, schema: "yaml-1.1" };
            break;
          case "1.2":
          case "next":
            if (this.directives)
              this.directives.yaml.version = version;
            else
              this.directives = new directives.Directives({ version });
            opt = { resolveKnownTags: true, schema: "core" };
            break;
          case null:
            if (this.directives)
              delete this.directives;
            opt = null;
            break;
          default: {
            const sv = JSON.stringify(version);
            throw new Error(`Expected '1.1', '1.2' or null as first argument, but found: ${sv}`);
          }
        }
        if (options.schema instanceof Object)
          this.schema = options.schema;
        else if (opt)
          this.schema = new Schema.Schema(Object.assign(opt, options));
        else
          throw new Error(`With a null YAML version, the { schema: Schema } option is required`);
      }
      // json & jsonArg are only used from toJSON()
      toJS({ json, jsonArg, mapAsMap, maxAliasCount, onAnchor, reviver } = {}) {
        const ctx = {
          anchors: /* @__PURE__ */ new Map(),
          doc: this,
          keep: !json,
          mapAsMap: mapAsMap === true,
          mapKeyWarned: false,
          maxAliasCount: typeof maxAliasCount === "number" ? maxAliasCount : 100
        };
        const res = toJS.toJS(this.contents, jsonArg ?? "", ctx);
        if (typeof onAnchor === "function")
          for (const { count, res: res2 } of ctx.anchors.values())
            onAnchor(res2, count);
        return typeof reviver === "function" ? applyReviver.applyReviver(reviver, { "": res }, "", res) : res;
      }
      /**
       * A JSON representation of the document `contents`.
       *
       * @param jsonArg Used by `JSON.stringify` to indicate the array index or
       *   property name.
       */
      toJSON(jsonArg, onAnchor) {
        return this.toJS({ json: true, jsonArg, mapAsMap: false, onAnchor });
      }
      /** A YAML representation of the document. */
      toString(options = {}) {
        if (this.errors.length > 0)
          throw new Error("Document with errors cannot be stringified");
        if ("indent" in options && (!Number.isInteger(options.indent) || Number(options.indent) <= 0)) {
          const s = JSON.stringify(options.indent);
          throw new Error(`"indent" option must be a positive integer, not ${s}`);
        }
        return stringifyDocument.stringifyDocument(this, options);
      }
    };
    function assertCollection(contents) {
      if (identity.isCollection(contents))
        return true;
      throw new Error("Expected a YAML collection as document contents");
    }
    exports.Document = Document;
  }
});

// ../node_modules/yaml/dist/errors.js
var require_errors = __commonJS({
  "../node_modules/yaml/dist/errors.js"(exports) {
    "use strict";
    var YAMLError = class extends Error {
      constructor(name, pos, code, message) {
        super();
        this.name = name;
        this.code = code;
        this.message = message;
        this.pos = pos;
      }
    };
    var YAMLParseError = class extends YAMLError {
      constructor(pos, code, message) {
        super("YAMLParseError", pos, code, message);
      }
    };
    var YAMLWarning = class extends YAMLError {
      constructor(pos, code, message) {
        super("YAMLWarning", pos, code, message);
      }
    };
    var prettifyError = (src, lc) => (error) => {
      if (error.pos[0] === -1)
        return;
      error.linePos = error.pos.map((pos) => lc.linePos(pos));
      const { line, col } = error.linePos[0];
      error.message += ` at line ${line}, column ${col}`;
      let ci = col - 1;
      let lineStr = src.substring(lc.lineStarts[line - 1], lc.lineStarts[line]).replace(/[\n\r]+$/, "");
      if (ci >= 60 && lineStr.length > 80) {
        const trimStart = Math.min(ci - 39, lineStr.length - 79);
        lineStr = "\u2026" + lineStr.substring(trimStart);
        ci -= trimStart - 1;
      }
      if (lineStr.length > 80)
        lineStr = lineStr.substring(0, 79) + "\u2026";
      if (line > 1 && /^ *$/.test(lineStr.substring(0, ci))) {
        let prev = src.substring(lc.lineStarts[line - 2], lc.lineStarts[line - 1]);
        if (prev.length > 80)
          prev = prev.substring(0, 79) + "\u2026\n";
        lineStr = prev + lineStr;
      }
      if (/[^ ]/.test(lineStr)) {
        let count = 1;
        const end = error.linePos[1];
        if (end?.line === line && end.col > col) {
          count = Math.max(1, Math.min(end.col - col, 80 - ci));
        }
        const pointer = " ".repeat(ci) + "^".repeat(count);
        error.message += `:

${lineStr}
${pointer}
`;
      }
    };
    exports.YAMLError = YAMLError;
    exports.YAMLParseError = YAMLParseError;
    exports.YAMLWarning = YAMLWarning;
    exports.prettifyError = prettifyError;
  }
});

// ../node_modules/yaml/dist/compose/resolve-props.js
var require_resolve_props = __commonJS({
  "../node_modules/yaml/dist/compose/resolve-props.js"(exports) {
    "use strict";
    function resolveProps(tokens, { flow, indicator, next, offset, onError, parentIndent, startOnNewline }) {
      let spaceBefore = false;
      let atNewline = startOnNewline;
      let hasSpace = startOnNewline;
      let comment = "";
      let commentSep = "";
      let hasNewline = false;
      let reqSpace = false;
      let tab = null;
      let anchor = null;
      let tag = null;
      let newlineAfterProp = null;
      let comma = null;
      let found = null;
      let start = null;
      for (const token of tokens) {
        if (reqSpace) {
          if (token.type !== "space" && token.type !== "newline" && token.type !== "comma")
            onError(token.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
          reqSpace = false;
        }
        if (tab) {
          if (atNewline && token.type !== "comment" && token.type !== "newline") {
            onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
          }
          tab = null;
        }
        switch (token.type) {
          case "space":
            if (!flow && (indicator !== "doc-start" || next?.type !== "flow-collection") && token.source.includes("	")) {
              tab = token;
            }
            hasSpace = true;
            break;
          case "comment": {
            if (!hasSpace)
              onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
            const cb = token.source.substring(1) || " ";
            if (!comment)
              comment = cb;
            else
              comment += commentSep + cb;
            commentSep = "";
            atNewline = false;
            break;
          }
          case "newline":
            if (atNewline) {
              if (comment)
                comment += token.source;
              else if (!found || indicator !== "seq-item-ind")
                spaceBefore = true;
            } else
              commentSep += token.source;
            atNewline = true;
            hasNewline = true;
            if (anchor || tag)
              newlineAfterProp = token;
            hasSpace = true;
            break;
          case "anchor":
            if (anchor)
              onError(token, "MULTIPLE_ANCHORS", "A node can have at most one anchor");
            if (token.source.endsWith(":"))
              onError(token.offset + token.source.length - 1, "BAD_ALIAS", "Anchor ending in : is ambiguous", true);
            anchor = token;
            start ?? (start = token.offset);
            atNewline = false;
            hasSpace = false;
            reqSpace = true;
            break;
          case "tag": {
            if (tag)
              onError(token, "MULTIPLE_TAGS", "A node can have at most one tag");
            tag = token;
            start ?? (start = token.offset);
            atNewline = false;
            hasSpace = false;
            reqSpace = true;
            break;
          }
          case indicator:
            if (anchor || tag)
              onError(token, "BAD_PROP_ORDER", `Anchors and tags must be after the ${token.source} indicator`);
            if (found)
              onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.source} in ${flow ?? "collection"}`);
            found = token;
            atNewline = indicator === "seq-item-ind" || indicator === "explicit-key-ind";
            hasSpace = false;
            break;
          case "comma":
            if (flow) {
              if (comma)
                onError(token, "UNEXPECTED_TOKEN", `Unexpected , in ${flow}`);
              comma = token;
              atNewline = false;
              hasSpace = false;
              break;
            }
          // else fallthrough
          default:
            onError(token, "UNEXPECTED_TOKEN", `Unexpected ${token.type} token`);
            atNewline = false;
            hasSpace = false;
        }
      }
      const last = tokens[tokens.length - 1];
      const end = last ? last.offset + last.source.length : offset;
      if (reqSpace && next && next.type !== "space" && next.type !== "newline" && next.type !== "comma" && (next.type !== "scalar" || next.source !== "")) {
        onError(next.offset, "MISSING_CHAR", "Tags and anchors must be separated from the next token by white space");
      }
      if (tab && (atNewline && tab.indent <= parentIndent || next?.type === "block-map" || next?.type === "block-seq"))
        onError(tab, "TAB_AS_INDENT", "Tabs are not allowed as indentation");
      return {
        comma,
        found,
        spaceBefore,
        comment,
        hasNewline,
        anchor,
        tag,
        newlineAfterProp,
        end,
        start: start ?? end
      };
    }
    exports.resolveProps = resolveProps;
  }
});

// ../node_modules/yaml/dist/compose/util-contains-newline.js
var require_util_contains_newline = __commonJS({
  "../node_modules/yaml/dist/compose/util-contains-newline.js"(exports) {
    "use strict";
    function containsNewline(key) {
      if (!key)
        return null;
      switch (key.type) {
        case "alias":
        case "scalar":
        case "double-quoted-scalar":
        case "single-quoted-scalar":
          if (key.source.includes("\n"))
            return true;
          if (key.end) {
            for (const st of key.end)
              if (st.type === "newline")
                return true;
          }
          return false;
        case "flow-collection":
          for (const it of key.items) {
            for (const st of it.start)
              if (st.type === "newline")
                return true;
            if (it.sep) {
              for (const st of it.sep)
                if (st.type === "newline")
                  return true;
            }
            if (containsNewline(it.key) || containsNewline(it.value))
              return true;
          }
          return false;
        default:
          return true;
      }
    }
    exports.containsNewline = containsNewline;
  }
});

// ../node_modules/yaml/dist/compose/util-flow-indent-check.js
var require_util_flow_indent_check = __commonJS({
  "../node_modules/yaml/dist/compose/util-flow-indent-check.js"(exports) {
    "use strict";
    var utilContainsNewline = require_util_contains_newline();
    function flowIndentCheck(indent, fc, onError) {
      if (fc?.type === "flow-collection") {
        const end = fc.end[0];
        if (end.indent === indent && (end.source === "]" || end.source === "}") && utilContainsNewline.containsNewline(fc)) {
          const msg = "Flow end indicator should be more indented than parent";
          onError(end, "BAD_INDENT", msg, true);
        }
      }
    }
    exports.flowIndentCheck = flowIndentCheck;
  }
});

// ../node_modules/yaml/dist/compose/util-map-includes.js
var require_util_map_includes = __commonJS({
  "../node_modules/yaml/dist/compose/util-map-includes.js"(exports) {
    "use strict";
    var identity = require_identity();
    function mapIncludes(ctx, items, search) {
      const { uniqueKeys } = ctx.options;
      if (uniqueKeys === false)
        return false;
      const isEqual = typeof uniqueKeys === "function" ? uniqueKeys : (a, b) => a === b || identity.isScalar(a) && identity.isScalar(b) && a.value === b.value;
      return items.some((pair) => isEqual(pair.key, search));
    }
    exports.mapIncludes = mapIncludes;
  }
});

// ../node_modules/yaml/dist/compose/resolve-block-map.js
var require_resolve_block_map = __commonJS({
  "../node_modules/yaml/dist/compose/resolve-block-map.js"(exports) {
    "use strict";
    var Pair = require_Pair();
    var YAMLMap = require_YAMLMap();
    var resolveProps = require_resolve_props();
    var utilContainsNewline = require_util_contains_newline();
    var utilFlowIndentCheck = require_util_flow_indent_check();
    var utilMapIncludes = require_util_map_includes();
    var startColMsg = "All mapping items must start at the same column";
    function resolveBlockMap({ composeNode, composeEmptyNode }, ctx, bm, onError, tag) {
      const NodeClass = tag?.nodeClass ?? YAMLMap.YAMLMap;
      const map = new NodeClass(ctx.schema);
      if (ctx.atRoot)
        ctx.atRoot = false;
      let offset = bm.offset;
      let commentEnd = null;
      for (const collItem of bm.items) {
        const { start, key, sep: sep2, value } = collItem;
        const keyProps = resolveProps.resolveProps(start, {
          indicator: "explicit-key-ind",
          next: key ?? sep2?.[0],
          offset,
          onError,
          parentIndent: bm.indent,
          startOnNewline: true
        });
        const implicitKey = !keyProps.found;
        if (implicitKey) {
          if (key) {
            if (key.type === "block-seq")
              onError(offset, "BLOCK_AS_IMPLICIT_KEY", "A block sequence may not be used as an implicit map key");
            else if ("indent" in key && key.indent !== bm.indent)
              onError(offset, "BAD_INDENT", startColMsg);
          }
          if (!keyProps.anchor && !keyProps.tag && !sep2) {
            commentEnd = keyProps.end;
            if (keyProps.comment) {
              if (map.comment)
                map.comment += "\n" + keyProps.comment;
              else
                map.comment = keyProps.comment;
            }
            continue;
          }
          if (keyProps.newlineAfterProp || utilContainsNewline.containsNewline(key)) {
            onError(key ?? start[start.length - 1], "MULTILINE_IMPLICIT_KEY", "Implicit keys need to be on a single line");
          }
        } else if (keyProps.found?.indent !== bm.indent) {
          onError(offset, "BAD_INDENT", startColMsg);
        }
        ctx.atKey = true;
        const keyStart = keyProps.end;
        const keyNode = key ? composeNode(ctx, key, keyProps, onError) : composeEmptyNode(ctx, keyStart, start, null, keyProps, onError);
        if (ctx.schema.compat)
          utilFlowIndentCheck.flowIndentCheck(bm.indent, key, onError);
        ctx.atKey = false;
        if (utilMapIncludes.mapIncludes(ctx, map.items, keyNode))
          onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
        const valueProps = resolveProps.resolveProps(sep2 ?? [], {
          indicator: "map-value-ind",
          next: value,
          offset: keyNode.range[2],
          onError,
          parentIndent: bm.indent,
          startOnNewline: !key || key.type === "block-scalar"
        });
        offset = valueProps.end;
        if (valueProps.found) {
          if (implicitKey) {
            if (value?.type === "block-map" && !valueProps.hasNewline)
              onError(offset, "BLOCK_AS_IMPLICIT_KEY", "Nested mappings are not allowed in compact mappings");
            if (ctx.options.strict && keyProps.start < valueProps.found.offset - 1024)
              onError(keyNode.range, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit block mapping key");
          }
          const valueNode = value ? composeNode(ctx, value, valueProps, onError) : composeEmptyNode(ctx, offset, sep2, null, valueProps, onError);
          if (ctx.schema.compat)
            utilFlowIndentCheck.flowIndentCheck(bm.indent, value, onError);
          offset = valueNode.range[2];
          const pair = new Pair.Pair(keyNode, valueNode);
          if (ctx.options.keepSourceTokens)
            pair.srcToken = collItem;
          map.items.push(pair);
        } else {
          if (implicitKey)
            onError(keyNode.range, "MISSING_CHAR", "Implicit map keys need to be followed by map values");
          if (valueProps.comment) {
            if (keyNode.comment)
              keyNode.comment += "\n" + valueProps.comment;
            else
              keyNode.comment = valueProps.comment;
          }
          const pair = new Pair.Pair(keyNode);
          if (ctx.options.keepSourceTokens)
            pair.srcToken = collItem;
          map.items.push(pair);
        }
      }
      if (commentEnd && commentEnd < offset)
        onError(commentEnd, "IMPOSSIBLE", "Map comment with trailing content");
      map.range = [bm.offset, offset, commentEnd ?? offset];
      return map;
    }
    exports.resolveBlockMap = resolveBlockMap;
  }
});

// ../node_modules/yaml/dist/compose/resolve-block-seq.js
var require_resolve_block_seq = __commonJS({
  "../node_modules/yaml/dist/compose/resolve-block-seq.js"(exports) {
    "use strict";
    var YAMLSeq = require_YAMLSeq();
    var resolveProps = require_resolve_props();
    var utilFlowIndentCheck = require_util_flow_indent_check();
    function resolveBlockSeq({ composeNode, composeEmptyNode }, ctx, bs, onError, tag) {
      const NodeClass = tag?.nodeClass ?? YAMLSeq.YAMLSeq;
      const seq = new NodeClass(ctx.schema);
      if (ctx.atRoot)
        ctx.atRoot = false;
      if (ctx.atKey)
        ctx.atKey = false;
      let offset = bs.offset;
      let commentEnd = null;
      for (const { start, value } of bs.items) {
        const props = resolveProps.resolveProps(start, {
          indicator: "seq-item-ind",
          next: value,
          offset,
          onError,
          parentIndent: bs.indent,
          startOnNewline: true
        });
        if (!props.found) {
          if (props.anchor || props.tag || value) {
            if (value?.type === "block-seq")
              onError(props.end, "BAD_INDENT", "All sequence items must start at the same column");
            else
              onError(offset, "MISSING_CHAR", "Sequence item without - indicator");
          } else {
            commentEnd = props.end;
            if (props.comment)
              seq.comment = props.comment;
            continue;
          }
        }
        const node = value ? composeNode(ctx, value, props, onError) : composeEmptyNode(ctx, props.end, start, null, props, onError);
        if (ctx.schema.compat)
          utilFlowIndentCheck.flowIndentCheck(bs.indent, value, onError);
        offset = node.range[2];
        seq.items.push(node);
      }
      seq.range = [bs.offset, offset, commentEnd ?? offset];
      return seq;
    }
    exports.resolveBlockSeq = resolveBlockSeq;
  }
});

// ../node_modules/yaml/dist/compose/resolve-end.js
var require_resolve_end = __commonJS({
  "../node_modules/yaml/dist/compose/resolve-end.js"(exports) {
    "use strict";
    function resolveEnd(end, offset, reqSpace, onError) {
      let comment = "";
      if (end) {
        let hasSpace = false;
        let sep2 = "";
        for (const token of end) {
          const { source, type } = token;
          switch (type) {
            case "space":
              hasSpace = true;
              break;
            case "comment": {
              if (reqSpace && !hasSpace)
                onError(token, "MISSING_CHAR", "Comments must be separated from other tokens by white space characters");
              const cb = source.substring(1) || " ";
              if (!comment)
                comment = cb;
              else
                comment += sep2 + cb;
              sep2 = "";
              break;
            }
            case "newline":
              if (comment)
                sep2 += source;
              hasSpace = true;
              break;
            default:
              onError(token, "UNEXPECTED_TOKEN", `Unexpected ${type} at node end`);
          }
          offset += source.length;
        }
      }
      return { comment, offset };
    }
    exports.resolveEnd = resolveEnd;
  }
});

// ../node_modules/yaml/dist/compose/resolve-flow-collection.js
var require_resolve_flow_collection = __commonJS({
  "../node_modules/yaml/dist/compose/resolve-flow-collection.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Pair = require_Pair();
    var YAMLMap = require_YAMLMap();
    var YAMLSeq = require_YAMLSeq();
    var resolveEnd = require_resolve_end();
    var resolveProps = require_resolve_props();
    var utilContainsNewline = require_util_contains_newline();
    var utilMapIncludes = require_util_map_includes();
    var blockMsg = "Block collections are not allowed within flow collections";
    var isBlock = (token) => token && (token.type === "block-map" || token.type === "block-seq");
    function resolveFlowCollection({ composeNode, composeEmptyNode }, ctx, fc, onError, tag) {
      const isMap = fc.start.source === "{";
      const fcName = isMap ? "flow map" : "flow sequence";
      const NodeClass = tag?.nodeClass ?? (isMap ? YAMLMap.YAMLMap : YAMLSeq.YAMLSeq);
      const coll = new NodeClass(ctx.schema);
      coll.flow = true;
      const atRoot = ctx.atRoot;
      if (atRoot)
        ctx.atRoot = false;
      if (ctx.atKey)
        ctx.atKey = false;
      let offset = fc.offset + fc.start.source.length;
      for (let i = 0; i < fc.items.length; ++i) {
        const collItem = fc.items[i];
        const { start, key, sep: sep2, value } = collItem;
        const props = resolveProps.resolveProps(start, {
          flow: fcName,
          indicator: "explicit-key-ind",
          next: key ?? sep2?.[0],
          offset,
          onError,
          parentIndent: fc.indent,
          startOnNewline: false
        });
        if (!props.found) {
          if (!props.anchor && !props.tag && !sep2 && !value) {
            if (i === 0 && props.comma)
              onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
            else if (i < fc.items.length - 1)
              onError(props.start, "UNEXPECTED_TOKEN", `Unexpected empty item in ${fcName}`);
            if (props.comment) {
              if (coll.comment)
                coll.comment += "\n" + props.comment;
              else
                coll.comment = props.comment;
            }
            offset = props.end;
            continue;
          }
          if (!isMap && ctx.options.strict && utilContainsNewline.containsNewline(key))
            onError(
              key,
              // checked by containsNewline()
              "MULTILINE_IMPLICIT_KEY",
              "Implicit keys of flow sequence pairs need to be on a single line"
            );
        }
        if (i === 0) {
          if (props.comma)
            onError(props.comma, "UNEXPECTED_TOKEN", `Unexpected , in ${fcName}`);
        } else {
          if (!props.comma)
            onError(props.start, "MISSING_CHAR", `Missing , between ${fcName} items`);
          if (props.comment) {
            let prevItemComment = "";
            loop: for (const st of start) {
              switch (st.type) {
                case "comma":
                case "space":
                  break;
                case "comment":
                  prevItemComment = st.source.substring(1);
                  break loop;
                default:
                  break loop;
              }
            }
            if (prevItemComment) {
              let prev = coll.items[coll.items.length - 1];
              if (identity.isPair(prev))
                prev = prev.value ?? prev.key;
              if (prev.comment)
                prev.comment += "\n" + prevItemComment;
              else
                prev.comment = prevItemComment;
              props.comment = props.comment.substring(prevItemComment.length + 1);
            }
          }
        }
        if (!isMap && !sep2 && !props.found) {
          const valueNode = value ? composeNode(ctx, value, props, onError) : composeEmptyNode(ctx, props.end, sep2, null, props, onError);
          coll.items.push(valueNode);
          offset = valueNode.range[2];
          if (isBlock(value))
            onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
        } else {
          ctx.atKey = true;
          const keyStart = props.end;
          const keyNode = key ? composeNode(ctx, key, props, onError) : composeEmptyNode(ctx, keyStart, start, null, props, onError);
          if (isBlock(key))
            onError(keyNode.range, "BLOCK_IN_FLOW", blockMsg);
          ctx.atKey = false;
          const valueProps = resolveProps.resolveProps(sep2 ?? [], {
            flow: fcName,
            indicator: "map-value-ind",
            next: value,
            offset: keyNode.range[2],
            onError,
            parentIndent: fc.indent,
            startOnNewline: false
          });
          if (valueProps.found) {
            if (!isMap && !props.found && ctx.options.strict) {
              if (sep2)
                for (const st of sep2) {
                  if (st === valueProps.found)
                    break;
                  if (st.type === "newline") {
                    onError(st, "MULTILINE_IMPLICIT_KEY", "Implicit keys of flow sequence pairs need to be on a single line");
                    break;
                  }
                }
              if (props.start < valueProps.found.offset - 1024)
                onError(valueProps.found, "KEY_OVER_1024_CHARS", "The : indicator must be at most 1024 chars after the start of an implicit flow sequence key");
            }
          } else if (value) {
            if ("source" in value && value.source?.[0] === ":")
              onError(value, "MISSING_CHAR", `Missing space after : in ${fcName}`);
            else
              onError(valueProps.start, "MISSING_CHAR", `Missing , or : between ${fcName} items`);
          }
          const valueNode = value ? composeNode(ctx, value, valueProps, onError) : valueProps.found ? composeEmptyNode(ctx, valueProps.end, sep2, null, valueProps, onError) : null;
          if (valueNode) {
            if (isBlock(value))
              onError(valueNode.range, "BLOCK_IN_FLOW", blockMsg);
          } else if (valueProps.comment) {
            if (keyNode.comment)
              keyNode.comment += "\n" + valueProps.comment;
            else
              keyNode.comment = valueProps.comment;
          }
          const pair = new Pair.Pair(keyNode, valueNode);
          if (ctx.options.keepSourceTokens)
            pair.srcToken = collItem;
          if (isMap) {
            const map = coll;
            if (utilMapIncludes.mapIncludes(ctx, map.items, keyNode))
              onError(keyStart, "DUPLICATE_KEY", "Map keys must be unique");
            map.items.push(pair);
          } else {
            const map = new YAMLMap.YAMLMap(ctx.schema);
            map.flow = true;
            map.items.push(pair);
            const endRange = (valueNode ?? keyNode).range;
            map.range = [keyNode.range[0], endRange[1], endRange[2]];
            coll.items.push(map);
          }
          offset = valueNode ? valueNode.range[2] : valueProps.end;
        }
      }
      const expectedEnd = isMap ? "}" : "]";
      const [ce, ...ee] = fc.end;
      let cePos = offset;
      if (ce?.source === expectedEnd)
        cePos = ce.offset + ce.source.length;
      else {
        const name = fcName[0].toUpperCase() + fcName.substring(1);
        const msg = atRoot ? `${name} must end with a ${expectedEnd}` : `${name} in block collection must be sufficiently indented and end with a ${expectedEnd}`;
        onError(offset, atRoot ? "MISSING_CHAR" : "BAD_INDENT", msg);
        if (ce && ce.source.length !== 1)
          ee.unshift(ce);
      }
      if (ee.length > 0) {
        const end = resolveEnd.resolveEnd(ee, cePos, ctx.options.strict, onError);
        if (end.comment) {
          if (coll.comment)
            coll.comment += "\n" + end.comment;
          else
            coll.comment = end.comment;
        }
        coll.range = [fc.offset, cePos, end.offset];
      } else {
        coll.range = [fc.offset, cePos, cePos];
      }
      return coll;
    }
    exports.resolveFlowCollection = resolveFlowCollection;
  }
});

// ../node_modules/yaml/dist/compose/compose-collection.js
var require_compose_collection = __commonJS({
  "../node_modules/yaml/dist/compose/compose-collection.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Scalar = require_Scalar();
    var YAMLMap = require_YAMLMap();
    var YAMLSeq = require_YAMLSeq();
    var resolveBlockMap = require_resolve_block_map();
    var resolveBlockSeq = require_resolve_block_seq();
    var resolveFlowCollection = require_resolve_flow_collection();
    function resolveCollection(CN, ctx, token, onError, tagName, tag) {
      const coll = token.type === "block-map" ? resolveBlockMap.resolveBlockMap(CN, ctx, token, onError, tag) : token.type === "block-seq" ? resolveBlockSeq.resolveBlockSeq(CN, ctx, token, onError, tag) : resolveFlowCollection.resolveFlowCollection(CN, ctx, token, onError, tag);
      const Coll = coll.constructor;
      if (tagName === "!" || tagName === Coll.tagName) {
        coll.tag = Coll.tagName;
        return coll;
      }
      if (tagName)
        coll.tag = tagName;
      return coll;
    }
    function composeCollection(CN, ctx, token, props, onError) {
      const tagToken = props.tag;
      const tagName = !tagToken ? null : ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg));
      if (token.type === "block-seq") {
        const { anchor, newlineAfterProp: nl } = props;
        const lastProp = anchor && tagToken ? anchor.offset > tagToken.offset ? anchor : tagToken : anchor ?? tagToken;
        if (lastProp && (!nl || nl.offset < lastProp.offset)) {
          const message = "Missing newline after block sequence props";
          onError(lastProp, "MISSING_CHAR", message);
        }
      }
      const expType = token.type === "block-map" ? "map" : token.type === "block-seq" ? "seq" : token.start.source === "{" ? "map" : "seq";
      if (!tagToken || !tagName || tagName === "!" || tagName === YAMLMap.YAMLMap.tagName && expType === "map" || tagName === YAMLSeq.YAMLSeq.tagName && expType === "seq") {
        return resolveCollection(CN, ctx, token, onError, tagName);
      }
      let tag = ctx.schema.tags.find((t) => t.tag === tagName && t.collection === expType);
      if (!tag) {
        const kt = ctx.schema.knownTags[tagName];
        if (kt?.collection === expType) {
          ctx.schema.tags.push(Object.assign({}, kt, { default: false }));
          tag = kt;
        } else {
          if (kt) {
            onError(tagToken, "BAD_COLLECTION_TYPE", `${kt.tag} used for ${expType} collection, but expects ${kt.collection ?? "scalar"}`, true);
          } else {
            onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, true);
          }
          return resolveCollection(CN, ctx, token, onError, tagName);
        }
      }
      const coll = resolveCollection(CN, ctx, token, onError, tagName, tag);
      const res = tag.resolve?.(coll, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg), ctx.options) ?? coll;
      const node = identity.isNode(res) ? res : new Scalar.Scalar(res);
      node.range = coll.range;
      node.tag = tagName;
      if (tag?.format)
        node.format = tag.format;
      return node;
    }
    exports.composeCollection = composeCollection;
  }
});

// ../node_modules/yaml/dist/compose/resolve-block-scalar.js
var require_resolve_block_scalar = __commonJS({
  "../node_modules/yaml/dist/compose/resolve-block-scalar.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    function resolveBlockScalar(ctx, scalar, onError) {
      const start = scalar.offset;
      const header = parseBlockScalarHeader(scalar, ctx.options.strict, onError);
      if (!header)
        return { value: "", type: null, comment: "", range: [start, start, start] };
      const type = header.mode === ">" ? Scalar.Scalar.BLOCK_FOLDED : Scalar.Scalar.BLOCK_LITERAL;
      const lines = scalar.source ? splitLines(scalar.source) : [];
      let chompStart = lines.length;
      for (let i = lines.length - 1; i >= 0; --i) {
        const content = lines[i][1];
        if (content === "" || content === "\r")
          chompStart = i;
        else
          break;
      }
      if (chompStart === 0) {
        const value2 = header.chomp === "+" && lines.length > 0 ? "\n".repeat(Math.max(1, lines.length - 1)) : "";
        let end2 = start + header.length;
        if (scalar.source)
          end2 += scalar.source.length;
        return { value: value2, type, comment: header.comment, range: [start, end2, end2] };
      }
      let trimIndent = scalar.indent + header.indent;
      let offset = scalar.offset + header.length;
      let contentStart = 0;
      for (let i = 0; i < chompStart; ++i) {
        const [indent, content] = lines[i];
        if (content === "" || content === "\r") {
          if (header.indent === 0 && indent.length > trimIndent)
            trimIndent = indent.length;
        } else {
          if (indent.length < trimIndent) {
            const message = "Block scalars with more-indented leading empty lines must use an explicit indentation indicator";
            onError(offset + indent.length, "MISSING_CHAR", message);
          }
          if (header.indent === 0)
            trimIndent = indent.length;
          contentStart = i;
          if (trimIndent === 0 && !ctx.atRoot) {
            const message = "Block scalar values in collections must be indented";
            onError(offset, "BAD_INDENT", message);
          }
          break;
        }
        offset += indent.length + content.length + 1;
      }
      for (let i = lines.length - 1; i >= chompStart; --i) {
        if (lines[i][0].length > trimIndent)
          chompStart = i + 1;
      }
      let value = "";
      let sep2 = "";
      let prevMoreIndented = false;
      for (let i = 0; i < contentStart; ++i)
        value += lines[i][0].slice(trimIndent) + "\n";
      for (let i = contentStart; i < chompStart; ++i) {
        let [indent, content] = lines[i];
        offset += indent.length + content.length + 1;
        const crlf = content[content.length - 1] === "\r";
        if (crlf)
          content = content.slice(0, -1);
        if (content && indent.length < trimIndent) {
          const src = header.indent ? "explicit indentation indicator" : "first line";
          const message = `Block scalar lines must not be less indented than their ${src}`;
          onError(offset - content.length - (crlf ? 2 : 1), "BAD_INDENT", message);
          indent = "";
        }
        if (type === Scalar.Scalar.BLOCK_LITERAL) {
          value += sep2 + indent.slice(trimIndent) + content;
          sep2 = "\n";
        } else if (indent.length > trimIndent || content[0] === "	") {
          if (sep2 === " ")
            sep2 = "\n";
          else if (!prevMoreIndented && sep2 === "\n")
            sep2 = "\n\n";
          value += sep2 + indent.slice(trimIndent) + content;
          sep2 = "\n";
          prevMoreIndented = true;
        } else if (content === "") {
          if (sep2 === "\n")
            value += "\n";
          else
            sep2 = "\n";
        } else {
          value += sep2 + content;
          sep2 = " ";
          prevMoreIndented = false;
        }
      }
      switch (header.chomp) {
        case "-":
          break;
        case "+":
          for (let i = chompStart; i < lines.length; ++i)
            value += "\n" + lines[i][0].slice(trimIndent);
          if (value[value.length - 1] !== "\n")
            value += "\n";
          break;
        default:
          value += "\n";
      }
      const end = start + header.length + scalar.source.length;
      return { value, type, comment: header.comment, range: [start, end, end] };
    }
    function parseBlockScalarHeader({ offset, props }, strict, onError) {
      if (props[0].type !== "block-scalar-header") {
        onError(props[0], "IMPOSSIBLE", "Block scalar header not found");
        return null;
      }
      const { source } = props[0];
      const mode = source[0];
      let indent = 0;
      let chomp = "";
      let error = -1;
      for (let i = 1; i < source.length; ++i) {
        const ch = source[i];
        if (!chomp && (ch === "-" || ch === "+"))
          chomp = ch;
        else {
          const n = Number(ch);
          if (!indent && n)
            indent = n;
          else if (error === -1)
            error = offset + i;
        }
      }
      if (error !== -1)
        onError(error, "UNEXPECTED_TOKEN", `Block scalar header includes extra characters: ${source}`);
      let hasSpace = false;
      let comment = "";
      let length = source.length;
      for (let i = 1; i < props.length; ++i) {
        const token = props[i];
        switch (token.type) {
          case "space":
            hasSpace = true;
          // fallthrough
          case "newline":
            length += token.source.length;
            break;
          case "comment":
            if (strict && !hasSpace) {
              const message = "Comments must be separated from other tokens by white space characters";
              onError(token, "MISSING_CHAR", message);
            }
            length += token.source.length;
            comment = token.source.substring(1);
            break;
          case "error":
            onError(token, "UNEXPECTED_TOKEN", token.message);
            length += token.source.length;
            break;
          /* istanbul ignore next should not happen */
          default: {
            const message = `Unexpected token in block scalar header: ${token.type}`;
            onError(token, "UNEXPECTED_TOKEN", message);
            const ts = token.source;
            if (ts && typeof ts === "string")
              length += ts.length;
          }
        }
      }
      return { mode, indent, chomp, comment, length };
    }
    function splitLines(source) {
      const split = source.split(/\n( *)/);
      const first = split[0];
      const m = first.match(/^( *)/);
      const line0 = m?.[1] ? [m[1], first.slice(m[1].length)] : ["", first];
      const lines = [line0];
      for (let i = 1; i < split.length; i += 2)
        lines.push([split[i], split[i + 1]]);
      return lines;
    }
    exports.resolveBlockScalar = resolveBlockScalar;
  }
});

// ../node_modules/yaml/dist/compose/resolve-flow-scalar.js
var require_resolve_flow_scalar = __commonJS({
  "../node_modules/yaml/dist/compose/resolve-flow-scalar.js"(exports) {
    "use strict";
    var Scalar = require_Scalar();
    var resolveEnd = require_resolve_end();
    function resolveFlowScalar(scalar, strict, onError) {
      const { offset, type, source, end } = scalar;
      let _type;
      let value;
      const _onError = (rel, code, msg) => onError(offset + rel, code, msg);
      switch (type) {
        case "scalar":
          _type = Scalar.Scalar.PLAIN;
          value = plainValue(source, _onError);
          break;
        case "single-quoted-scalar":
          _type = Scalar.Scalar.QUOTE_SINGLE;
          value = singleQuotedValue(source, _onError);
          break;
        case "double-quoted-scalar":
          _type = Scalar.Scalar.QUOTE_DOUBLE;
          value = doubleQuotedValue(source, _onError);
          break;
        /* istanbul ignore next should not happen */
        default:
          onError(scalar, "UNEXPECTED_TOKEN", `Expected a flow scalar value, but found: ${type}`);
          return {
            value: "",
            type: null,
            comment: "",
            range: [offset, offset + source.length, offset + source.length]
          };
      }
      const valueEnd = offset + source.length;
      const re = resolveEnd.resolveEnd(end, valueEnd, strict, onError);
      return {
        value,
        type: _type,
        comment: re.comment,
        range: [offset, valueEnd, re.offset]
      };
    }
    function plainValue(source, onError) {
      let badChar = "";
      switch (source[0]) {
        /* istanbul ignore next should not happen */
        case "	":
          badChar = "a tab character";
          break;
        case ",":
          badChar = "flow indicator character ,";
          break;
        case "%":
          badChar = "directive indicator character %";
          break;
        case "|":
        case ">": {
          badChar = `block scalar indicator ${source[0]}`;
          break;
        }
        case "@":
        case "`": {
          badChar = `reserved character ${source[0]}`;
          break;
        }
      }
      if (badChar)
        onError(0, "BAD_SCALAR_START", `Plain value cannot start with ${badChar}`);
      return unfoldLines(source);
    }
    function singleQuotedValue(source, onError) {
      if (source[source.length - 1] !== "'" || source.length === 1)
        onError(source.length, "MISSING_CHAR", "Missing closing 'quote");
      return unfoldLines(source.slice(1, -1)).replace(/''/g, "'");
    }
    function unfoldLines(source) {
      const line = /(.*?)\r?\n/sy;
      let match = line.exec(source);
      if (!match)
        return source;
      let trimEnd, trimBoth;
      try {
        trimEnd = new RegExp("(?<![ 	])[ 	]+$");
        trimBoth = new RegExp("^[ 	]+|(?<![ 	])[ 	]+$", "g");
      } catch {
        trimEnd = /[ \t]+$/;
        trimBoth = /^[ \t]+|[ \t]+$/g;
      }
      let res = match[1].replace(trimEnd, "");
      let sep2 = " ";
      let pos = line.lastIndex;
      while (match = line.exec(source)) {
        const lm = match[1].replace(trimBoth, "");
        if (lm === "") {
          if (sep2 === "\n")
            res += sep2;
          else
            sep2 = "\n";
        } else {
          res += sep2 + lm;
          sep2 = " ";
        }
        pos = line.lastIndex;
      }
      const last = /[ \t]*(.*)/sy;
      last.lastIndex = pos;
      match = last.exec(source);
      return res + sep2 + (match?.[1] ?? "");
    }
    function doubleQuotedValue(source, onError) {
      let res = "";
      for (let i = 1; i < source.length - 1; ++i) {
        const ch = source[i];
        if (ch === "\r" && source[i + 1] === "\n")
          continue;
        if (ch === "\n") {
          const { fold, offset } = foldNewline(source, i);
          res += fold;
          i = offset;
        } else if (ch === "\\") {
          let next = source[++i];
          const cc = escapeCodes[next];
          if (cc)
            res += cc;
          else if (next === "\n") {
            next = source[i + 1];
            while (next === " " || next === "	")
              next = source[++i + 1];
          } else if (next === "\r" && source[i + 1] === "\n") {
            next = source[++i + 1];
            while (next === " " || next === "	")
              next = source[++i + 1];
          } else if (next === "x" || next === "u" || next === "U") {
            const length = next === "x" ? 2 : next === "u" ? 4 : 8;
            res += parseCharCode(source, i + 1, length, onError);
            i += length;
          } else {
            const raw = source.substr(i - 1, 2);
            onError(i - 1, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
            res += raw;
          }
        } else if (ch === " " || ch === "	") {
          const wsStart = i;
          let next = source[i + 1];
          while (next === " " || next === "	")
            next = source[++i + 1];
          if (next !== "\n" && !(next === "\r" && source[i + 2] === "\n"))
            res += i > wsStart ? source.slice(wsStart, i + 1) : ch;
        } else {
          res += ch;
        }
      }
      if (source[source.length - 1] !== '"' || source.length === 1)
        onError(source.length, "MISSING_CHAR", 'Missing closing "quote');
      return res;
    }
    function foldNewline(source, offset) {
      let fold = "";
      let ch = source[offset + 1];
      while (ch === " " || ch === "	" || ch === "\n" || ch === "\r") {
        if (ch === "\r" && source[offset + 2] !== "\n")
          break;
        if (ch === "\n")
          fold += "\n";
        offset += 1;
        ch = source[offset + 1];
      }
      if (!fold)
        fold = " ";
      return { fold, offset };
    }
    var escapeCodes = {
      "0": "\0",
      // null character
      a: "\x07",
      // bell character
      b: "\b",
      // backspace
      e: "\x1B",
      // escape character
      f: "\f",
      // form feed
      n: "\n",
      // line feed
      r: "\r",
      // carriage return
      t: "	",
      // horizontal tab
      v: "\v",
      // vertical tab
      N: "\x85",
      // Unicode next line
      _: "\xA0",
      // Unicode non-breaking space
      L: "\u2028",
      // Unicode line separator
      P: "\u2029",
      // Unicode paragraph separator
      " ": " ",
      '"': '"',
      "/": "/",
      "\\": "\\",
      "	": "	"
    };
    function parseCharCode(source, offset, length, onError) {
      const cc = source.substr(offset, length);
      const ok = cc.length === length && /^[0-9a-fA-F]+$/.test(cc);
      const code = ok ? parseInt(cc, 16) : NaN;
      try {
        return String.fromCodePoint(code);
      } catch {
        const raw = source.substr(offset - 2, length + 2);
        onError(offset - 2, "BAD_DQ_ESCAPE", `Invalid escape sequence ${raw}`);
        return raw;
      }
    }
    exports.resolveFlowScalar = resolveFlowScalar;
  }
});

// ../node_modules/yaml/dist/compose/compose-scalar.js
var require_compose_scalar = __commonJS({
  "../node_modules/yaml/dist/compose/compose-scalar.js"(exports) {
    "use strict";
    var identity = require_identity();
    var Scalar = require_Scalar();
    var resolveBlockScalar = require_resolve_block_scalar();
    var resolveFlowScalar = require_resolve_flow_scalar();
    function composeScalar(ctx, token, tagToken, onError) {
      const { value, type, comment, range } = token.type === "block-scalar" ? resolveBlockScalar.resolveBlockScalar(ctx, token, onError) : resolveFlowScalar.resolveFlowScalar(token, ctx.options.strict, onError);
      const tagName = tagToken ? ctx.directives.tagName(tagToken.source, (msg) => onError(tagToken, "TAG_RESOLVE_FAILED", msg)) : null;
      let tag;
      if (ctx.options.stringKeys && ctx.atKey) {
        tag = ctx.schema[identity.SCALAR];
      } else if (tagName)
        tag = findScalarTagByName(ctx.schema, value, tagName, tagToken, onError);
      else if (token.type === "scalar")
        tag = findScalarTagByTest(ctx, value, token, onError);
      else
        tag = ctx.schema[identity.SCALAR];
      let scalar;
      try {
        const res = tag.resolve(value, (msg) => onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg), ctx.options);
        scalar = identity.isScalar(res) ? res : new Scalar.Scalar(res);
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        onError(tagToken ?? token, "TAG_RESOLVE_FAILED", msg);
        scalar = new Scalar.Scalar(value);
      }
      scalar.range = range;
      scalar.source = value;
      if (type)
        scalar.type = type;
      if (tagName)
        scalar.tag = tagName;
      if (tag.format)
        scalar.format = tag.format;
      if (comment)
        scalar.comment = comment;
      return scalar;
    }
    function findScalarTagByName(schema, value, tagName, tagToken, onError) {
      if (tagName === "!")
        return schema[identity.SCALAR];
      const matchWithTest = [];
      for (const tag of schema.tags) {
        if (!tag.collection && tag.tag === tagName) {
          if (tag.default && tag.test)
            matchWithTest.push(tag);
          else
            return tag;
        }
      }
      for (const tag of matchWithTest)
        if (tag.test?.test(value))
          return tag;
      const kt = schema.knownTags[tagName];
      if (kt && !kt.collection) {
        schema.tags.push(Object.assign({}, kt, { default: false, test: void 0 }));
        return kt;
      }
      onError(tagToken, "TAG_RESOLVE_FAILED", `Unresolved tag: ${tagName}`, tagName !== "tag:yaml.org,2002:str");
      return schema[identity.SCALAR];
    }
    function findScalarTagByTest({ atKey, directives, schema }, value, token, onError) {
      const tag = schema.tags.find((tag2) => (tag2.default === true || atKey && tag2.default === "key") && tag2.test?.test(value)) || schema[identity.SCALAR];
      if (schema.compat) {
        const compat = schema.compat.find((tag2) => tag2.default && tag2.test?.test(value)) ?? schema[identity.SCALAR];
        if (tag.tag !== compat.tag) {
          const ts = directives.tagString(tag.tag);
          const cs = directives.tagString(compat.tag);
          const msg = `Value may be parsed as either ${ts} or ${cs}`;
          onError(token, "TAG_RESOLVE_FAILED", msg, true);
        }
      }
      return tag;
    }
    exports.composeScalar = composeScalar;
  }
});

// ../node_modules/yaml/dist/compose/util-empty-scalar-position.js
var require_util_empty_scalar_position = __commonJS({
  "../node_modules/yaml/dist/compose/util-empty-scalar-position.js"(exports) {
    "use strict";
    function emptyScalarPosition(offset, before, pos) {
      if (before) {
        pos ?? (pos = before.length);
        for (let i = pos - 1; i >= 0; --i) {
          let st = before[i];
          switch (st.type) {
            case "space":
            case "comment":
            case "newline":
              offset -= st.source.length;
              continue;
          }
          st = before[++i];
          while (st?.type === "space") {
            offset += st.source.length;
            st = before[++i];
          }
          break;
        }
      }
      return offset;
    }
    exports.emptyScalarPosition = emptyScalarPosition;
  }
});

// ../node_modules/yaml/dist/compose/compose-node.js
var require_compose_node = __commonJS({
  "../node_modules/yaml/dist/compose/compose-node.js"(exports) {
    "use strict";
    var Alias = require_Alias();
    var identity = require_identity();
    var composeCollection = require_compose_collection();
    var composeScalar = require_compose_scalar();
    var resolveEnd = require_resolve_end();
    var utilEmptyScalarPosition = require_util_empty_scalar_position();
    var CN = { composeNode, composeEmptyNode };
    function composeNode(ctx, token, props, onError) {
      const atKey = ctx.atKey;
      const { spaceBefore, comment, anchor, tag } = props;
      let node;
      let isSrcToken = true;
      switch (token.type) {
        case "alias":
          node = composeAlias(ctx, token, onError);
          if (anchor || tag)
            onError(token, "ALIAS_PROPS", "An alias node must not specify any properties");
          break;
        case "scalar":
        case "single-quoted-scalar":
        case "double-quoted-scalar":
        case "block-scalar":
          node = composeScalar.composeScalar(ctx, token, tag, onError);
          if (anchor)
            node.anchor = anchor.source.substring(1);
          break;
        case "block-map":
        case "block-seq":
        case "flow-collection":
          try {
            node = composeCollection.composeCollection(CN, ctx, token, props, onError);
            if (anchor)
              node.anchor = anchor.source.substring(1);
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            onError(token, "RESOURCE_EXHAUSTION", message);
          }
          break;
        default: {
          const message = token.type === "error" ? token.message : `Unsupported token (type: ${token.type})`;
          onError(token, "UNEXPECTED_TOKEN", message);
          isSrcToken = false;
        }
      }
      node ?? (node = composeEmptyNode(ctx, token.offset, void 0, null, props, onError));
      if (anchor && node.anchor === "")
        onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
      if (atKey && ctx.options.stringKeys && (!identity.isScalar(node) || typeof node.value !== "string" || node.tag && node.tag !== "tag:yaml.org,2002:str")) {
        const msg = "With stringKeys, all keys must be strings";
        onError(tag ?? token, "NON_STRING_KEY", msg);
      }
      if (spaceBefore)
        node.spaceBefore = true;
      if (comment) {
        if (token.type === "scalar" && token.source === "")
          node.comment = comment;
        else
          node.commentBefore = comment;
      }
      if (ctx.options.keepSourceTokens && isSrcToken)
        node.srcToken = token;
      return node;
    }
    function composeEmptyNode(ctx, offset, before, pos, { spaceBefore, comment, anchor, tag, end }, onError) {
      const token = {
        type: "scalar",
        offset: utilEmptyScalarPosition.emptyScalarPosition(offset, before, pos),
        indent: -1,
        source: ""
      };
      const node = composeScalar.composeScalar(ctx, token, tag, onError);
      if (anchor) {
        node.anchor = anchor.source.substring(1);
        if (node.anchor === "")
          onError(anchor, "BAD_ALIAS", "Anchor cannot be an empty string");
      }
      if (spaceBefore)
        node.spaceBefore = true;
      if (comment) {
        node.comment = comment;
        node.range[2] = end;
      }
      return node;
    }
    function composeAlias({ options }, { offset, source, end }, onError) {
      const alias = new Alias.Alias(source.substring(1));
      if (alias.source === "")
        onError(offset, "BAD_ALIAS", "Alias cannot be an empty string");
      if (alias.source.endsWith(":"))
        onError(offset + source.length - 1, "BAD_ALIAS", "Alias ending in : is ambiguous", true);
      const valueEnd = offset + source.length;
      const re = resolveEnd.resolveEnd(end, valueEnd, options.strict, onError);
      alias.range = [offset, valueEnd, re.offset];
      if (re.comment)
        alias.comment = re.comment;
      return alias;
    }
    exports.composeEmptyNode = composeEmptyNode;
    exports.composeNode = composeNode;
  }
});

// ../node_modules/yaml/dist/compose/compose-doc.js
var require_compose_doc = __commonJS({
  "../node_modules/yaml/dist/compose/compose-doc.js"(exports) {
    "use strict";
    var Document = require_Document();
    var composeNode = require_compose_node();
    var resolveEnd = require_resolve_end();
    var resolveProps = require_resolve_props();
    function composeDoc(options, directives, { offset, start, value, end }, onError) {
      const opts = Object.assign({ _directives: directives }, options);
      const doc = new Document.Document(void 0, opts);
      const ctx = {
        atKey: false,
        atRoot: true,
        directives: doc.directives,
        options: doc.options,
        schema: doc.schema
      };
      const props = resolveProps.resolveProps(start, {
        indicator: "doc-start",
        next: value ?? end?.[0],
        offset,
        onError,
        parentIndent: 0,
        startOnNewline: true
      });
      if (props.found) {
        doc.directives.docStart = true;
        if (value && (value.type === "block-map" || value.type === "block-seq") && !props.hasNewline)
          onError(props.end, "MISSING_CHAR", "Block collection cannot start on same line with directives-end marker");
      }
      doc.contents = value ? composeNode.composeNode(ctx, value, props, onError) : composeNode.composeEmptyNode(ctx, props.end, start, null, props, onError);
      const contentEnd = doc.contents.range[2];
      const re = resolveEnd.resolveEnd(end, contentEnd, false, onError);
      if (re.comment)
        doc.comment = re.comment;
      doc.range = [offset, contentEnd, re.offset];
      return doc;
    }
    exports.composeDoc = composeDoc;
  }
});

// ../node_modules/yaml/dist/compose/composer.js
var require_composer = __commonJS({
  "../node_modules/yaml/dist/compose/composer.js"(exports) {
    "use strict";
    var node_process = __require("process");
    var directives = require_directives();
    var Document = require_Document();
    var errors = require_errors();
    var identity = require_identity();
    var composeDoc = require_compose_doc();
    var resolveEnd = require_resolve_end();
    function getErrorPos(src) {
      if (typeof src === "number")
        return [src, src + 1];
      if (Array.isArray(src))
        return src.length === 2 ? src : [src[0], src[1]];
      const { offset, source } = src;
      return [offset, offset + (typeof source === "string" ? source.length : 1)];
    }
    function parsePrelude(prelude) {
      let comment = "";
      let atComment = false;
      let afterEmptyLine = false;
      for (let i = 0; i < prelude.length; ++i) {
        const source = prelude[i];
        switch (source[0]) {
          case "#":
            comment += (comment === "" ? "" : afterEmptyLine ? "\n\n" : "\n") + (source.substring(1) || " ");
            atComment = true;
            afterEmptyLine = false;
            break;
          case "%":
            if (prelude[i + 1]?.[0] !== "#")
              i += 1;
            atComment = false;
            break;
          default:
            if (!atComment)
              afterEmptyLine = true;
            atComment = false;
        }
      }
      return { comment, afterEmptyLine };
    }
    var Composer = class {
      constructor(options = {}) {
        this.doc = null;
        this.atDirectives = false;
        this.prelude = [];
        this.errors = [];
        this.warnings = [];
        this.onError = (source, code, message, warning) => {
          const pos = getErrorPos(source);
          if (warning)
            this.warnings.push(new errors.YAMLWarning(pos, code, message));
          else
            this.errors.push(new errors.YAMLParseError(pos, code, message));
        };
        this.directives = new directives.Directives({ version: options.version || "1.2" });
        this.options = options;
      }
      decorate(doc, afterDoc) {
        const { comment, afterEmptyLine } = parsePrelude(this.prelude);
        if (comment) {
          const dc = doc.contents;
          if (afterDoc) {
            doc.comment = doc.comment ? `${doc.comment}
${comment}` : comment;
          } else if (afterEmptyLine || doc.directives.docStart || !dc) {
            doc.commentBefore = comment;
          } else if (identity.isCollection(dc) && !dc.flow && dc.items.length > 0) {
            let it = dc.items[0];
            if (identity.isPair(it))
              it = it.key;
            const cb = it.commentBefore;
            it.commentBefore = cb ? `${comment}
${cb}` : comment;
          } else {
            const cb = dc.commentBefore;
            dc.commentBefore = cb ? `${comment}
${cb}` : comment;
          }
        }
        if (afterDoc) {
          for (let i = 0; i < this.errors.length; ++i)
            doc.errors.push(this.errors[i]);
          for (let i = 0; i < this.warnings.length; ++i)
            doc.warnings.push(this.warnings[i]);
        } else {
          doc.errors = this.errors;
          doc.warnings = this.warnings;
        }
        this.prelude = [];
        this.errors = [];
        this.warnings = [];
      }
      /**
       * Current stream status information.
       *
       * Mostly useful at the end of input for an empty stream.
       */
      streamInfo() {
        return {
          comment: parsePrelude(this.prelude).comment,
          directives: this.directives,
          errors: this.errors,
          warnings: this.warnings
        };
      }
      /**
       * Compose tokens into documents.
       *
       * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
       * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
       */
      *compose(tokens, forceDoc = false, endOffset = -1) {
        for (const token of tokens)
          yield* this.next(token);
        yield* this.end(forceDoc, endOffset);
      }
      /** Advance the composer by one CST token. */
      *next(token) {
        if (node_process.env.LOG_STREAM)
          console.dir(token, { depth: null });
        switch (token.type) {
          case "directive":
            this.directives.add(token.source, (offset, message, warning) => {
              const pos = getErrorPos(token);
              pos[0] += offset;
              this.onError(pos, "BAD_DIRECTIVE", message, warning);
            });
            this.prelude.push(token.source);
            this.atDirectives = true;
            break;
          case "document": {
            const doc = composeDoc.composeDoc(this.options, this.directives, token, this.onError);
            if (this.atDirectives && !doc.directives.docStart)
              this.onError(token, "MISSING_CHAR", "Missing directives-end/doc-start indicator line");
            this.decorate(doc, false);
            if (this.doc)
              yield this.doc;
            this.doc = doc;
            this.atDirectives = false;
            break;
          }
          case "byte-order-mark":
          case "space":
            break;
          case "comment":
          case "newline":
            this.prelude.push(token.source);
            break;
          case "error": {
            const msg = token.source ? `${token.message}: ${JSON.stringify(token.source)}` : token.message;
            const error = new errors.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg);
            if (this.atDirectives || !this.doc)
              this.errors.push(error);
            else
              this.doc.errors.push(error);
            break;
          }
          case "doc-end": {
            if (!this.doc) {
              const msg = "Unexpected doc-end without preceding document";
              this.errors.push(new errors.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", msg));
              break;
            }
            this.doc.directives.docEnd = true;
            const end = resolveEnd.resolveEnd(token.end, token.offset + token.source.length, this.doc.options.strict, this.onError);
            this.decorate(this.doc, true);
            if (end.comment) {
              const dc = this.doc.comment;
              this.doc.comment = dc ? `${dc}
${end.comment}` : end.comment;
            }
            this.doc.range[2] = end.offset;
            break;
          }
          default:
            this.errors.push(new errors.YAMLParseError(getErrorPos(token), "UNEXPECTED_TOKEN", `Unsupported token ${token.type}`));
        }
      }
      /**
       * Call at end of input to yield any remaining document.
       *
       * @param forceDoc - If the stream contains no document, still emit a final document including any comments and directives that would be applied to a subsequent document.
       * @param endOffset - Should be set if `forceDoc` is also set, to set the document range end and to indicate errors correctly.
       */
      *end(forceDoc = false, endOffset = -1) {
        if (this.doc) {
          this.decorate(this.doc, true);
          yield this.doc;
          this.doc = null;
        } else if (forceDoc) {
          const opts = Object.assign({ _directives: this.directives }, this.options);
          const doc = new Document.Document(void 0, opts);
          if (this.atDirectives)
            this.onError(endOffset, "MISSING_CHAR", "Missing directives-end indicator line");
          doc.range = [0, endOffset, endOffset];
          this.decorate(doc, false);
          yield doc;
        }
      }
    };
    exports.Composer = Composer;
  }
});

// ../node_modules/yaml/dist/parse/cst-scalar.js
var require_cst_scalar = __commonJS({
  "../node_modules/yaml/dist/parse/cst-scalar.js"(exports) {
    "use strict";
    var resolveBlockScalar = require_resolve_block_scalar();
    var resolveFlowScalar = require_resolve_flow_scalar();
    var errors = require_errors();
    var stringifyString = require_stringifyString();
    function resolveAsScalar(token, strict = true, onError) {
      if (token) {
        const _onError = (pos, code, message) => {
          const offset = typeof pos === "number" ? pos : Array.isArray(pos) ? pos[0] : pos.offset;
          if (onError)
            onError(offset, code, message);
          else
            throw new errors.YAMLParseError([offset, offset + 1], code, message);
        };
        switch (token.type) {
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar":
            return resolveFlowScalar.resolveFlowScalar(token, strict, _onError);
          case "block-scalar":
            return resolveBlockScalar.resolveBlockScalar({ options: { strict } }, token, _onError);
        }
      }
      return null;
    }
    function createScalarToken(value, context) {
      const { implicitKey = false, indent, inFlow = false, offset = -1, type = "PLAIN" } = context;
      const source = stringifyString.stringifyString({ type, value }, {
        implicitKey,
        indent: indent > 0 ? " ".repeat(indent) : "",
        inFlow,
        options: { blockQuote: true, lineWidth: -1 }
      });
      const end = context.end ?? [
        { type: "newline", offset: -1, indent, source: "\n" }
      ];
      switch (source[0]) {
        case "|":
        case ">": {
          const he = source.indexOf("\n");
          const head = source.substring(0, he);
          const body = source.substring(he + 1) + "\n";
          const props = [
            { type: "block-scalar-header", offset, indent, source: head }
          ];
          if (!addEndtoBlockProps(props, end))
            props.push({ type: "newline", offset: -1, indent, source: "\n" });
          return { type: "block-scalar", offset, indent, props, source: body };
        }
        case '"':
          return { type: "double-quoted-scalar", offset, indent, source, end };
        case "'":
          return { type: "single-quoted-scalar", offset, indent, source, end };
        default:
          return { type: "scalar", offset, indent, source, end };
      }
    }
    function setScalarValue(token, value, context = {}) {
      let { afterKey = false, implicitKey = false, inFlow = false, type } = context;
      let indent = "indent" in token ? token.indent : null;
      if (afterKey && typeof indent === "number")
        indent += 2;
      if (!type)
        switch (token.type) {
          case "single-quoted-scalar":
            type = "QUOTE_SINGLE";
            break;
          case "double-quoted-scalar":
            type = "QUOTE_DOUBLE";
            break;
          case "block-scalar": {
            const header = token.props[0];
            if (header.type !== "block-scalar-header")
              throw new Error("Invalid block scalar header");
            type = header.source[0] === ">" ? "BLOCK_FOLDED" : "BLOCK_LITERAL";
            break;
          }
          default:
            type = "PLAIN";
        }
      const source = stringifyString.stringifyString({ type, value }, {
        implicitKey: implicitKey || indent === null,
        indent: indent !== null && indent > 0 ? " ".repeat(indent) : "",
        inFlow,
        options: { blockQuote: true, lineWidth: -1 }
      });
      switch (source[0]) {
        case "|":
        case ">":
          setBlockScalarValue(token, source);
          break;
        case '"':
          setFlowScalarValue(token, source, "double-quoted-scalar");
          break;
        case "'":
          setFlowScalarValue(token, source, "single-quoted-scalar");
          break;
        default:
          setFlowScalarValue(token, source, "scalar");
      }
    }
    function setBlockScalarValue(token, source) {
      const he = source.indexOf("\n");
      const head = source.substring(0, he);
      const body = source.substring(he + 1) + "\n";
      if (token.type === "block-scalar") {
        const header = token.props[0];
        if (header.type !== "block-scalar-header")
          throw new Error("Invalid block scalar header");
        header.source = head;
        token.source = body;
      } else {
        const { offset } = token;
        const indent = "indent" in token ? token.indent : -1;
        const props = [
          { type: "block-scalar-header", offset, indent, source: head }
        ];
        if (!addEndtoBlockProps(props, "end" in token ? token.end : void 0))
          props.push({ type: "newline", offset: -1, indent, source: "\n" });
        for (const key of Object.keys(token))
          if (key !== "type" && key !== "offset")
            delete token[key];
        Object.assign(token, { type: "block-scalar", indent, props, source: body });
      }
    }
    function addEndtoBlockProps(props, end) {
      if (end)
        for (const st of end)
          switch (st.type) {
            case "space":
            case "comment":
              props.push(st);
              break;
            case "newline":
              props.push(st);
              return true;
          }
      return false;
    }
    function setFlowScalarValue(token, source, type) {
      switch (token.type) {
        case "scalar":
        case "double-quoted-scalar":
        case "single-quoted-scalar":
          token.type = type;
          token.source = source;
          break;
        case "block-scalar": {
          const end = token.props.slice(1);
          let oa = source.length;
          if (token.props[0].type === "block-scalar-header")
            oa -= token.props[0].source.length;
          for (const tok of end)
            tok.offset += oa;
          delete token.props;
          Object.assign(token, { type, source, end });
          break;
        }
        case "block-map":
        case "block-seq": {
          const offset = token.offset + source.length;
          const nl = { type: "newline", offset, indent: token.indent, source: "\n" };
          delete token.items;
          Object.assign(token, { type, source, end: [nl] });
          break;
        }
        default: {
          const indent = "indent" in token ? token.indent : -1;
          const end = "end" in token && Array.isArray(token.end) ? token.end.filter((st) => st.type === "space" || st.type === "comment" || st.type === "newline") : [];
          for (const key of Object.keys(token))
            if (key !== "type" && key !== "offset")
              delete token[key];
          Object.assign(token, { type, indent, source, end });
        }
      }
    }
    exports.createScalarToken = createScalarToken;
    exports.resolveAsScalar = resolveAsScalar;
    exports.setScalarValue = setScalarValue;
  }
});

// ../node_modules/yaml/dist/parse/cst-stringify.js
var require_cst_stringify = __commonJS({
  "../node_modules/yaml/dist/parse/cst-stringify.js"(exports) {
    "use strict";
    var stringify = (cst) => "type" in cst ? stringifyToken(cst) : stringifyItem(cst);
    function stringifyToken(token) {
      switch (token.type) {
        case "block-scalar": {
          let res = "";
          for (const tok of token.props)
            res += stringifyToken(tok);
          return res + token.source;
        }
        case "block-map":
        case "block-seq": {
          let res = "";
          for (const item of token.items)
            res += stringifyItem(item);
          return res;
        }
        case "flow-collection": {
          let res = token.start.source;
          for (const item of token.items)
            res += stringifyItem(item);
          for (const st of token.end)
            res += st.source;
          return res;
        }
        case "document": {
          let res = stringifyItem(token);
          if (token.end)
            for (const st of token.end)
              res += st.source;
          return res;
        }
        default: {
          let res = token.source;
          if ("end" in token && token.end)
            for (const st of token.end)
              res += st.source;
          return res;
        }
      }
    }
    function stringifyItem({ start, key, sep: sep2, value }) {
      let res = "";
      for (const st of start)
        res += st.source;
      if (key)
        res += stringifyToken(key);
      if (sep2)
        for (const st of sep2)
          res += st.source;
      if (value)
        res += stringifyToken(value);
      return res;
    }
    exports.stringify = stringify;
  }
});

// ../node_modules/yaml/dist/parse/cst-visit.js
var require_cst_visit = __commonJS({
  "../node_modules/yaml/dist/parse/cst-visit.js"(exports) {
    "use strict";
    var BREAK = /* @__PURE__ */ Symbol("break visit");
    var SKIP = /* @__PURE__ */ Symbol("skip children");
    var REMOVE = /* @__PURE__ */ Symbol("remove item");
    function visit(cst, visitor) {
      if ("type" in cst && cst.type === "document")
        cst = { start: cst.start, value: cst.value };
      _visit(Object.freeze([]), cst, visitor);
    }
    visit.BREAK = BREAK;
    visit.SKIP = SKIP;
    visit.REMOVE = REMOVE;
    visit.itemAtPath = (cst, path) => {
      let item = cst;
      for (const [field, index] of path) {
        const tok = item?.[field];
        if (tok && "items" in tok) {
          item = tok.items[index];
        } else
          return void 0;
      }
      return item;
    };
    visit.parentCollection = (cst, path) => {
      const parent = visit.itemAtPath(cst, path.slice(0, -1));
      const field = path[path.length - 1][0];
      const coll = parent?.[field];
      if (coll && "items" in coll)
        return coll;
      throw new Error("Parent collection not found");
    };
    function _visit(path, item, visitor) {
      let ctrl = visitor(item, path);
      if (typeof ctrl === "symbol")
        return ctrl;
      for (const field of ["key", "value"]) {
        const token = item[field];
        if (token && "items" in token) {
          for (let i = 0; i < token.items.length; ++i) {
            const ci = _visit(Object.freeze(path.concat([[field, i]])), token.items[i], visitor);
            if (typeof ci === "number")
              i = ci - 1;
            else if (ci === BREAK)
              return BREAK;
            else if (ci === REMOVE) {
              token.items.splice(i, 1);
              i -= 1;
            }
          }
          if (typeof ctrl === "function" && field === "key")
            ctrl = ctrl(item, path);
        }
      }
      return typeof ctrl === "function" ? ctrl(item, path) : ctrl;
    }
    exports.visit = visit;
  }
});

// ../node_modules/yaml/dist/parse/cst.js
var require_cst = __commonJS({
  "../node_modules/yaml/dist/parse/cst.js"(exports) {
    "use strict";
    var cstScalar = require_cst_scalar();
    var cstStringify = require_cst_stringify();
    var cstVisit = require_cst_visit();
    var BOM = "\uFEFF";
    var DOCUMENT = "";
    var FLOW_END = "";
    var SCALAR = "";
    var isCollection = (token) => !!token && "items" in token;
    var isScalar = (token) => !!token && (token.type === "scalar" || token.type === "single-quoted-scalar" || token.type === "double-quoted-scalar" || token.type === "block-scalar");
    function prettyToken(token) {
      switch (token) {
        case BOM:
          return "<BOM>";
        case DOCUMENT:
          return "<DOC>";
        case FLOW_END:
          return "<FLOW_END>";
        case SCALAR:
          return "<SCALAR>";
        default:
          return JSON.stringify(token);
      }
    }
    function tokenType(source) {
      switch (source) {
        case BOM:
          return "byte-order-mark";
        case DOCUMENT:
          return "doc-mode";
        case FLOW_END:
          return "flow-error-end";
        case SCALAR:
          return "scalar";
        case "---":
          return "doc-start";
        case "...":
          return "doc-end";
        case "":
        case "\n":
        case "\r\n":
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
      switch (source[0]) {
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
    exports.createScalarToken = cstScalar.createScalarToken;
    exports.resolveAsScalar = cstScalar.resolveAsScalar;
    exports.setScalarValue = cstScalar.setScalarValue;
    exports.stringify = cstStringify.stringify;
    exports.visit = cstVisit.visit;
    exports.BOM = BOM;
    exports.DOCUMENT = DOCUMENT;
    exports.FLOW_END = FLOW_END;
    exports.SCALAR = SCALAR;
    exports.isCollection = isCollection;
    exports.isScalar = isScalar;
    exports.prettyToken = prettyToken;
    exports.tokenType = tokenType;
  }
});

// ../node_modules/yaml/dist/parse/lexer.js
var require_lexer = __commonJS({
  "../node_modules/yaml/dist/parse/lexer.js"(exports) {
    "use strict";
    var cst = require_cst();
    function isEmpty(ch) {
      switch (ch) {
        case void 0:
        case " ":
        case "\n":
        case "\r":
        case "	":
          return true;
        default:
          return false;
      }
    }
    var hexDigits = new Set("0123456789ABCDEFabcdef");
    var tagChars = new Set("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-#;/?:@&=+$_.!~*'()");
    var flowIndicatorChars = new Set(",[]{}");
    var invalidAnchorChars = new Set(" ,[]{}\n\r	");
    var isNotAnchorChar = (ch) => !ch || invalidAnchorChars.has(ch);
    var Lexer = class {
      constructor() {
        this.atEnd = false;
        this.blockScalarIndent = -1;
        this.blockScalarKeep = false;
        this.buffer = "";
        this.flowKey = false;
        this.flowLevel = 0;
        this.indentNext = 0;
        this.indentValue = 0;
        this.lineEndPos = null;
        this.next = null;
        this.pos = 0;
      }
      /**
       * Generate YAML tokens from the `source` string. If `incomplete`,
       * a part of the last line may be left as a buffer for the next call.
       *
       * @returns A generator of lexical tokens
       */
      *lex(source, incomplete = false) {
        if (source) {
          if (typeof source !== "string")
            throw TypeError("source is not a string");
          this.buffer = this.buffer ? this.buffer + source : source;
          this.lineEndPos = null;
        }
        this.atEnd = !incomplete;
        let next = this.next ?? "stream";
        while (next && (incomplete || this.hasChars(1)))
          next = yield* this.parseNext(next);
      }
      atLineEnd() {
        let i = this.pos;
        let ch = this.buffer[i];
        while (ch === " " || ch === "	")
          ch = this.buffer[++i];
        if (!ch || ch === "#" || ch === "\n")
          return true;
        if (ch === "\r")
          return this.buffer[i + 1] === "\n";
        return false;
      }
      charAt(n) {
        return this.buffer[this.pos + n];
      }
      continueScalar(offset) {
        let ch = this.buffer[offset];
        if (this.indentNext > 0) {
          let indent = 0;
          while (ch === " ")
            ch = this.buffer[++indent + offset];
          if (ch === "\r") {
            const next = this.buffer[indent + offset + 1];
            if (next === "\n" || !next && !this.atEnd)
              return offset + indent + 1;
          }
          return ch === "\n" || indent >= this.indentNext || !ch && !this.atEnd ? offset + indent : -1;
        }
        if (ch === "-" || ch === ".") {
          const dt = this.buffer.substr(offset, 3);
          if ((dt === "---" || dt === "...") && isEmpty(this.buffer[offset + 3]))
            return -1;
        }
        return offset;
      }
      getLine() {
        let end = this.lineEndPos;
        if (typeof end !== "number" || end !== -1 && end < this.pos) {
          end = this.buffer.indexOf("\n", this.pos);
          this.lineEndPos = end;
        }
        if (end === -1)
          return this.atEnd ? this.buffer.substring(this.pos) : null;
        if (this.buffer[end - 1] === "\r")
          end -= 1;
        return this.buffer.substring(this.pos, end);
      }
      hasChars(n) {
        return this.pos + n <= this.buffer.length;
      }
      setNext(state) {
        this.buffer = this.buffer.substring(this.pos);
        this.pos = 0;
        this.lineEndPos = null;
        this.next = state;
        return null;
      }
      peek(n) {
        return this.buffer.substr(this.pos, n);
      }
      *parseNext(next) {
        switch (next) {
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
        let line = this.getLine();
        if (line === null)
          return this.setNext("stream");
        if (line[0] === cst.BOM) {
          yield* this.pushCount(1);
          line = line.substring(1);
        }
        if (line[0] === "%") {
          let dirEnd = line.length;
          let cs = line.indexOf("#");
          while (cs !== -1) {
            const ch = line[cs - 1];
            if (ch === " " || ch === "	") {
              dirEnd = cs - 1;
              break;
            } else {
              cs = line.indexOf("#", cs + 1);
            }
          }
          while (true) {
            const ch = line[dirEnd - 1];
            if (ch === " " || ch === "	")
              dirEnd -= 1;
            else
              break;
          }
          const n = (yield* this.pushCount(dirEnd)) + (yield* this.pushSpaces(true));
          yield* this.pushCount(line.length - n);
          this.pushNewline();
          return "stream";
        }
        if (this.atLineEnd()) {
          const sp = yield* this.pushSpaces(true);
          yield* this.pushCount(line.length - sp);
          yield* this.pushNewline();
          return "stream";
        }
        yield cst.DOCUMENT;
        return yield* this.parseLineStart();
      }
      *parseLineStart() {
        const ch = this.charAt(0);
        if (!ch && !this.atEnd)
          return this.setNext("line-start");
        if (ch === "-" || ch === ".") {
          if (!this.atEnd && !this.hasChars(4))
            return this.setNext("line-start");
          const s = this.peek(3);
          if ((s === "---" || s === "...") && isEmpty(this.charAt(3))) {
            yield* this.pushCount(3);
            this.indentValue = 0;
            this.indentNext = 0;
            return s === "---" ? "doc" : "stream";
          }
        }
        this.indentValue = yield* this.pushSpaces(false);
        if (this.indentNext > this.indentValue && !isEmpty(this.charAt(1)))
          this.indentNext = this.indentValue;
        return yield* this.parseBlockStart();
      }
      *parseBlockStart() {
        const [ch0, ch1] = this.peek(2);
        if (!ch1 && !this.atEnd)
          return this.setNext("block-start");
        if ((ch0 === "-" || ch0 === "?" || ch0 === ":") && isEmpty(ch1)) {
          const n = (yield* this.pushCount(1)) + (yield* this.pushSpaces(true));
          this.indentNext = this.indentValue + 1;
          this.indentValue += n;
          return "block-start";
        }
        return "doc";
      }
      *parseDocument() {
        yield* this.pushSpaces(true);
        const line = this.getLine();
        if (line === null)
          return this.setNext("doc");
        let n = yield* this.pushIndicators();
        switch (line[n]) {
          case "#":
            yield* this.pushCount(line.length - n);
          // fallthrough
          case void 0:
            yield* this.pushNewline();
            return yield* this.parseLineStart();
          case "{":
          case "[":
            yield* this.pushCount(1);
            this.flowKey = false;
            this.flowLevel = 1;
            return "flow";
          case "}":
          case "]":
            yield* this.pushCount(1);
            return "doc";
          case "*":
            yield* this.pushUntil(isNotAnchorChar);
            return "doc";
          case '"':
          case "'":
            return yield* this.parseQuotedScalar();
          case "|":
          case ">":
            n += yield* this.parseBlockScalarHeader();
            n += yield* this.pushSpaces(true);
            yield* this.pushCount(line.length - n);
            yield* this.pushNewline();
            return yield* this.parseBlockScalar();
          default:
            return yield* this.parsePlainScalar();
        }
      }
      *parseFlowCollection() {
        let nl, sp;
        let indent = -1;
        do {
          nl = yield* this.pushNewline();
          if (nl > 0) {
            sp = yield* this.pushSpaces(false);
            this.indentValue = indent = sp;
          } else {
            sp = 0;
          }
          sp += yield* this.pushSpaces(true);
        } while (nl + sp > 0);
        const line = this.getLine();
        if (line === null)
          return this.setNext("flow");
        if (indent !== -1 && indent < this.indentNext && line[0] !== "#" || indent === 0 && (line.startsWith("---") || line.startsWith("...")) && isEmpty(line[3])) {
          const atFlowEndMarker = indent === this.indentNext - 1 && this.flowLevel === 1 && (line[0] === "]" || line[0] === "}");
          if (!atFlowEndMarker) {
            this.flowLevel = 0;
            yield cst.FLOW_END;
            return yield* this.parseLineStart();
          }
        }
        let n = 0;
        while (line[n] === ",") {
          n += yield* this.pushCount(1);
          n += yield* this.pushSpaces(true);
          this.flowKey = false;
        }
        n += yield* this.pushIndicators();
        switch (line[n]) {
          case void 0:
            return "flow";
          case "#":
            yield* this.pushCount(line.length - n);
            return "flow";
          case "{":
          case "[":
            yield* this.pushCount(1);
            this.flowKey = false;
            this.flowLevel += 1;
            return "flow";
          case "}":
          case "]":
            yield* this.pushCount(1);
            this.flowKey = true;
            this.flowLevel -= 1;
            return this.flowLevel ? "flow" : "doc";
          case "*":
            yield* this.pushUntil(isNotAnchorChar);
            return "flow";
          case '"':
          case "'":
            this.flowKey = true;
            return yield* this.parseQuotedScalar();
          case ":": {
            const next = this.charAt(1);
            if (this.flowKey || isEmpty(next) || next === ",") {
              this.flowKey = false;
              yield* this.pushCount(1);
              yield* this.pushSpaces(true);
              return "flow";
            }
          }
          // fallthrough
          default:
            this.flowKey = false;
            return yield* this.parsePlainScalar();
        }
      }
      *parseQuotedScalar() {
        const quote = this.charAt(0);
        let end = this.buffer.indexOf(quote, this.pos + 1);
        if (quote === "'") {
          while (end !== -1 && this.buffer[end + 1] === "'")
            end = this.buffer.indexOf("'", end + 2);
        } else {
          while (end !== -1) {
            let n = 0;
            while (this.buffer[end - 1 - n] === "\\")
              n += 1;
            if (n % 2 === 0)
              break;
            end = this.buffer.indexOf('"', end + 1);
          }
        }
        const qb = this.buffer.substring(0, end);
        let nl = qb.indexOf("\n", this.pos);
        if (nl !== -1) {
          while (nl !== -1) {
            const cs = this.continueScalar(nl + 1);
            if (cs === -1)
              break;
            nl = qb.indexOf("\n", cs);
          }
          if (nl !== -1) {
            end = nl - (qb[nl - 1] === "\r" ? 2 : 1);
          }
        }
        if (end === -1) {
          if (!this.atEnd)
            return this.setNext("quoted-scalar");
          end = this.buffer.length;
        }
        yield* this.pushToIndex(end + 1, false);
        return this.flowLevel ? "flow" : "doc";
      }
      *parseBlockScalarHeader() {
        this.blockScalarIndent = -1;
        this.blockScalarKeep = false;
        let i = this.pos;
        while (true) {
          const ch = this.buffer[++i];
          if (ch === "+")
            this.blockScalarKeep = true;
          else if (ch > "0" && ch <= "9")
            this.blockScalarIndent = Number(ch) - 1;
          else if (ch !== "-")
            break;
        }
        return yield* this.pushUntil((ch) => isEmpty(ch) || ch === "#");
      }
      *parseBlockScalar() {
        let nl = this.pos - 1;
        let indent = 0;
        let ch;
        loop: for (let i2 = this.pos; ch = this.buffer[i2]; ++i2) {
          switch (ch) {
            case " ":
              indent += 1;
              break;
            case "\n":
              nl = i2;
              indent = 0;
              break;
            case "\r": {
              const next = this.buffer[i2 + 1];
              if (!next && !this.atEnd)
                return this.setNext("block-scalar");
              if (next === "\n")
                break;
            }
            // fallthrough
            default:
              break loop;
          }
        }
        if (!ch && !this.atEnd)
          return this.setNext("block-scalar");
        if (indent >= this.indentNext) {
          if (this.blockScalarIndent === -1)
            this.indentNext = indent;
          else {
            this.indentNext = this.blockScalarIndent + (this.indentNext === 0 ? 1 : this.indentNext);
          }
          do {
            const cs = this.continueScalar(nl + 1);
            if (cs === -1)
              break;
            nl = this.buffer.indexOf("\n", cs);
          } while (nl !== -1);
          if (nl === -1) {
            if (!this.atEnd)
              return this.setNext("block-scalar");
            nl = this.buffer.length;
          }
        }
        let i = nl + 1;
        ch = this.buffer[i];
        while (ch === " ")
          ch = this.buffer[++i];
        if (ch === "	") {
          while (ch === "	" || ch === " " || ch === "\r" || ch === "\n")
            ch = this.buffer[++i];
          nl = i - 1;
        } else if (!this.blockScalarKeep) {
          do {
            let i2 = nl - 1;
            let ch2 = this.buffer[i2];
            if (ch2 === "\r")
              ch2 = this.buffer[--i2];
            const lastChar = i2;
            while (ch2 === " ")
              ch2 = this.buffer[--i2];
            if (ch2 === "\n" && i2 >= this.pos && i2 + 1 + indent > lastChar)
              nl = i2;
            else
              break;
          } while (true);
        }
        yield cst.SCALAR;
        yield* this.pushToIndex(nl + 1, true);
        return yield* this.parseLineStart();
      }
      *parsePlainScalar() {
        const inFlow = this.flowLevel > 0;
        let end = this.pos - 1;
        let i = this.pos - 1;
        let ch;
        while (ch = this.buffer[++i]) {
          if (ch === ":") {
            const next = this.buffer[i + 1];
            if (isEmpty(next) || inFlow && flowIndicatorChars.has(next))
              break;
            end = i;
          } else if (isEmpty(ch)) {
            let next = this.buffer[i + 1];
            if (ch === "\r") {
              if (next === "\n") {
                i += 1;
                ch = "\n";
                next = this.buffer[i + 1];
              } else
                end = i;
            }
            if (next === "#" || inFlow && flowIndicatorChars.has(next))
              break;
            if (ch === "\n") {
              const cs = this.continueScalar(i + 1);
              if (cs === -1)
                break;
              i = Math.max(i, cs - 2);
            }
          } else {
            if (inFlow && flowIndicatorChars.has(ch))
              break;
            end = i;
          }
        }
        if (!ch && !this.atEnd)
          return this.setNext("plain-scalar");
        yield cst.SCALAR;
        yield* this.pushToIndex(end + 1, true);
        return inFlow ? "flow" : "doc";
      }
      *pushCount(n) {
        if (n > 0) {
          yield this.buffer.substr(this.pos, n);
          this.pos += n;
          return n;
        }
        return 0;
      }
      *pushToIndex(i, allowEmpty) {
        const s = this.buffer.slice(this.pos, i);
        if (s) {
          yield s;
          this.pos += s.length;
          return s.length;
        } else if (allowEmpty)
          yield "";
        return 0;
      }
      *pushIndicators() {
        let n = 0;
        loop: while (true) {
          switch (this.charAt(0)) {
            case "!":
              n += yield* this.pushTag();
              n += yield* this.pushSpaces(true);
              continue loop;
            case "&":
              n += yield* this.pushUntil(isNotAnchorChar);
              n += yield* this.pushSpaces(true);
              continue loop;
            case "-":
            // this is an error
            case "?":
            // this is an error outside flow collections
            case ":": {
              const inFlow = this.flowLevel > 0;
              const ch1 = this.charAt(1);
              if (isEmpty(ch1) || inFlow && flowIndicatorChars.has(ch1)) {
                if (!inFlow)
                  this.indentNext = this.indentValue + 1;
                else if (this.flowKey)
                  this.flowKey = false;
                n += yield* this.pushCount(1);
                n += yield* this.pushSpaces(true);
                continue loop;
              }
            }
          }
          break loop;
        }
        return n;
      }
      *pushTag() {
        if (this.charAt(1) === "<") {
          let i = this.pos + 2;
          let ch = this.buffer[i];
          while (!isEmpty(ch) && ch !== ">")
            ch = this.buffer[++i];
          return yield* this.pushToIndex(ch === ">" ? i + 1 : i, false);
        } else {
          let i = this.pos + 1;
          let ch = this.buffer[i];
          while (ch) {
            if (tagChars.has(ch))
              ch = this.buffer[++i];
            else if (ch === "%" && hexDigits.has(this.buffer[i + 1]) && hexDigits.has(this.buffer[i + 2])) {
              ch = this.buffer[i += 3];
            } else
              break;
          }
          return yield* this.pushToIndex(i, false);
        }
      }
      *pushNewline() {
        const ch = this.buffer[this.pos];
        if (ch === "\n")
          return yield* this.pushCount(1);
        else if (ch === "\r" && this.charAt(1) === "\n")
          return yield* this.pushCount(2);
        else
          return 0;
      }
      *pushSpaces(allowTabs) {
        let i = this.pos - 1;
        let ch;
        do {
          ch = this.buffer[++i];
        } while (ch === " " || allowTabs && ch === "	");
        const n = i - this.pos;
        if (n > 0) {
          yield this.buffer.substr(this.pos, n);
          this.pos = i;
        }
        return n;
      }
      *pushUntil(test) {
        let i = this.pos;
        let ch = this.buffer[i];
        while (!test(ch))
          ch = this.buffer[++i];
        return yield* this.pushToIndex(i, false);
      }
    };
    exports.Lexer = Lexer;
  }
});

// ../node_modules/yaml/dist/parse/line-counter.js
var require_line_counter = __commonJS({
  "../node_modules/yaml/dist/parse/line-counter.js"(exports) {
    "use strict";
    var LineCounter = class {
      constructor() {
        this.lineStarts = [];
        this.addNewLine = (offset) => this.lineStarts.push(offset);
        this.linePos = (offset) => {
          let low = 0;
          let high = this.lineStarts.length;
          while (low < high) {
            const mid = low + high >> 1;
            if (this.lineStarts[mid] < offset)
              low = mid + 1;
            else
              high = mid;
          }
          if (this.lineStarts[low] === offset)
            return { line: low + 1, col: 1 };
          if (low === 0)
            return { line: 0, col: offset };
          const start = this.lineStarts[low - 1];
          return { line: low, col: offset - start + 1 };
        };
      }
    };
    exports.LineCounter = LineCounter;
  }
});

// ../node_modules/yaml/dist/parse/parser.js
var require_parser = __commonJS({
  "../node_modules/yaml/dist/parse/parser.js"(exports) {
    "use strict";
    var node_process = __require("process");
    var cst = require_cst();
    var lexer = require_lexer();
    function includesToken(list, type) {
      for (let i = 0; i < list.length; ++i)
        if (list[i].type === type)
          return true;
      return false;
    }
    function findNonEmptyIndex(list) {
      for (let i = 0; i < list.length; ++i) {
        switch (list[i].type) {
          case "space":
          case "comment":
          case "newline":
            break;
          default:
            return i;
        }
      }
      return -1;
    }
    function isFlowToken(token) {
      switch (token?.type) {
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
    function getPrevProps(parent) {
      switch (parent.type) {
        case "document":
          return parent.start;
        case "block-map": {
          const it = parent.items[parent.items.length - 1];
          return it.sep ?? it.start;
        }
        case "block-seq":
          return parent.items[parent.items.length - 1].start;
        /* istanbul ignore next should not happen */
        default:
          return [];
      }
    }
    function getFirstKeyStartProps(prev) {
      if (prev.length === 0)
        return [];
      let i = prev.length;
      loop: while (--i >= 0) {
        switch (prev[i].type) {
          case "doc-start":
          case "explicit-key-ind":
          case "map-value-ind":
          case "seq-item-ind":
          case "newline":
            break loop;
        }
      }
      while (prev[++i]?.type === "space") {
      }
      return prev.splice(i, prev.length);
    }
    function arrayPushArray(target, source) {
      if (source.length < 1e5)
        Array.prototype.push.apply(target, source);
      else
        for (let i = 0; i < source.length; ++i)
          target.push(source[i]);
    }
    function fixFlowSeqItems(fc) {
      if (fc.start.type === "flow-seq-start") {
        for (const it of fc.items) {
          if (it.sep && !it.value && !includesToken(it.start, "explicit-key-ind") && !includesToken(it.sep, "map-value-ind")) {
            if (it.key)
              it.value = it.key;
            delete it.key;
            if (isFlowToken(it.value)) {
              if (it.value.end)
                arrayPushArray(it.value.end, it.sep);
              else
                it.value.end = it.sep;
            } else
              arrayPushArray(it.start, it.sep);
            delete it.sep;
          }
        }
      }
    }
    var Parser = class {
      /**
       * @param onNewLine - If defined, called separately with the start position of
       *   each new line (in `parse()`, including the start of input).
       */
      constructor(onNewLine) {
        this.atNewLine = true;
        this.atScalar = false;
        this.indent = 0;
        this.offset = 0;
        this.onKeyLine = false;
        this.stack = [];
        this.source = "";
        this.type = "";
        this.lexer = new lexer.Lexer();
        this.onNewLine = onNewLine;
      }
      /**
       * Parse `source` as a YAML stream.
       * If `incomplete`, a part of the last line may be left as a buffer for the next call.
       *
       * Errors are not thrown, but yielded as `{ type: 'error', message }` tokens.
       *
       * @returns A generator of tokens representing each directive, document, and other structure.
       */
      *parse(source, incomplete = false) {
        if (this.onNewLine && this.offset === 0)
          this.onNewLine(0);
        for (const lexeme of this.lexer.lex(source, incomplete))
          yield* this.next(lexeme);
        if (!incomplete)
          yield* this.end();
      }
      /**
       * Advance the parser by the `source` of one lexical token.
       */
      *next(source) {
        this.source = source;
        if (node_process.env.LOG_TOKENS)
          console.log("|", cst.prettyToken(source));
        if (this.atScalar) {
          this.atScalar = false;
          yield* this.step();
          this.offset += source.length;
          return;
        }
        const type = cst.tokenType(source);
        if (!type) {
          const message = `Not a YAML token: ${source}`;
          yield* this.pop({ type: "error", offset: this.offset, message, source });
          this.offset += source.length;
        } else if (type === "scalar") {
          this.atNewLine = false;
          this.atScalar = true;
          this.type = "scalar";
        } else {
          this.type = type;
          yield* this.step();
          switch (type) {
            case "newline":
              this.atNewLine = true;
              this.indent = 0;
              if (this.onNewLine)
                this.onNewLine(this.offset + source.length);
              break;
            case "space":
              if (this.atNewLine && source[0] === " ")
                this.indent += source.length;
              break;
            case "explicit-key-ind":
            case "map-value-ind":
            case "seq-item-ind":
              if (this.atNewLine)
                this.indent += source.length;
              break;
            case "doc-mode":
            case "flow-error-end":
              return;
            default:
              this.atNewLine = false;
          }
          this.offset += source.length;
        }
      }
      /** Call at end of input to push out any remaining constructions */
      *end() {
        while (this.stack.length > 0)
          yield* this.pop();
      }
      get sourceToken() {
        const st = {
          type: this.type,
          offset: this.offset,
          indent: this.indent,
          source: this.source
        };
        return st;
      }
      *step() {
        const top = this.peek(1);
        if (this.type === "doc-end" && top?.type !== "doc-end") {
          while (this.stack.length > 0)
            yield* this.pop();
          this.stack.push({
            type: "doc-end",
            offset: this.offset,
            source: this.source
          });
          return;
        }
        if (!top)
          return yield* this.stream();
        switch (top.type) {
          case "document":
            return yield* this.document(top);
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar":
            return yield* this.scalar(top);
          case "block-scalar":
            return yield* this.blockScalar(top);
          case "block-map":
            return yield* this.blockMap(top);
          case "block-seq":
            return yield* this.blockSequence(top);
          case "flow-collection":
            return yield* this.flowCollection(top);
          case "doc-end":
            return yield* this.documentEnd(top);
        }
        yield* this.pop();
      }
      peek(n) {
        return this.stack[this.stack.length - n];
      }
      *pop(error) {
        const token = error ?? this.stack.pop();
        if (!token) {
          const message = "Tried to pop an empty stack";
          yield { type: "error", offset: this.offset, source: "", message };
        } else if (this.stack.length === 0) {
          yield token;
        } else {
          const top = this.peek(1);
          if (token.type === "block-scalar") {
            token.indent = "indent" in top ? top.indent : 0;
          } else if (token.type === "flow-collection" && top.type === "document") {
            token.indent = 0;
          }
          if (token.type === "flow-collection")
            fixFlowSeqItems(token);
          switch (top.type) {
            case "document":
              top.value = token;
              break;
            case "block-scalar":
              top.props.push(token);
              break;
            case "block-map": {
              const it = top.items[top.items.length - 1];
              if (it.value) {
                top.items.push({ start: [], key: token, sep: [] });
                this.onKeyLine = true;
                return;
              } else if (it.sep) {
                it.value = token;
              } else {
                Object.assign(it, { key: token, sep: [] });
                this.onKeyLine = !it.explicitKey;
                return;
              }
              break;
            }
            case "block-seq": {
              const it = top.items[top.items.length - 1];
              if (it.value)
                top.items.push({ start: [], value: token });
              else
                it.value = token;
              break;
            }
            case "flow-collection": {
              const it = top.items[top.items.length - 1];
              if (!it || it.value)
                top.items.push({ start: [], key: token, sep: [] });
              else if (it.sep)
                it.value = token;
              else
                Object.assign(it, { key: token, sep: [] });
              return;
            }
            /* istanbul ignore next should not happen */
            default:
              yield* this.pop();
              yield* this.pop(token);
          }
          if ((top.type === "document" || top.type === "block-map" || top.type === "block-seq") && (token.type === "block-map" || token.type === "block-seq")) {
            const last = token.items[token.items.length - 1];
            if (last && !last.sep && !last.value && last.start.length > 0 && findNonEmptyIndex(last.start) === -1 && (token.indent === 0 || last.start.every((st) => st.type !== "comment" || st.indent < token.indent))) {
              if (top.type === "document")
                top.end = last.start;
              else
                top.items.push({ start: last.start });
              token.items.splice(-1, 1);
            }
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
            const doc = {
              type: "document",
              offset: this.offset,
              start: []
            };
            if (this.type === "doc-start")
              doc.start.push(this.sourceToken);
            this.stack.push(doc);
            return;
          }
        }
        yield {
          type: "error",
          offset: this.offset,
          message: `Unexpected ${this.type} token in YAML stream`,
          source: this.source
        };
      }
      *document(doc) {
        if (doc.value)
          return yield* this.lineEnd(doc);
        switch (this.type) {
          case "doc-start": {
            if (findNonEmptyIndex(doc.start) !== -1) {
              yield* this.pop();
              yield* this.step();
            } else
              doc.start.push(this.sourceToken);
            return;
          }
          case "anchor":
          case "tag":
          case "space":
          case "comment":
          case "newline":
            doc.start.push(this.sourceToken);
            return;
        }
        const bv = this.startBlockValue(doc);
        if (bv)
          this.stack.push(bv);
        else {
          yield {
            type: "error",
            offset: this.offset,
            message: `Unexpected ${this.type} token in YAML document`,
            source: this.source
          };
        }
      }
      *scalar(scalar) {
        if (this.type === "map-value-ind") {
          const prev = getPrevProps(this.peek(2));
          const start = getFirstKeyStartProps(prev);
          let sep2;
          if (scalar.end) {
            sep2 = scalar.end;
            sep2.push(this.sourceToken);
            delete scalar.end;
          } else
            sep2 = [this.sourceToken];
          const map = {
            type: "block-map",
            offset: scalar.offset,
            indent: scalar.indent,
            items: [{ start, key: scalar, sep: sep2 }]
          };
          this.onKeyLine = true;
          this.stack[this.stack.length - 1] = map;
        } else
          yield* this.lineEnd(scalar);
      }
      *blockScalar(scalar) {
        switch (this.type) {
          case "space":
          case "comment":
          case "newline":
            scalar.props.push(this.sourceToken);
            return;
          case "scalar":
            scalar.source = this.source;
            this.atNewLine = true;
            this.indent = 0;
            if (this.onNewLine) {
              let nl = this.source.indexOf("\n") + 1;
              while (nl !== 0) {
                this.onNewLine(this.offset + nl);
                nl = this.source.indexOf("\n", nl) + 1;
              }
            }
            yield* this.pop();
            break;
          /* istanbul ignore next should not happen */
          default:
            yield* this.pop();
            yield* this.step();
        }
      }
      *blockMap(map) {
        const it = map.items[map.items.length - 1];
        switch (this.type) {
          case "newline":
            this.onKeyLine = false;
            if (it.value) {
              const end = "end" in it.value ? it.value.end : void 0;
              const last = Array.isArray(end) ? end[end.length - 1] : void 0;
              if (last?.type === "comment")
                end?.push(this.sourceToken);
              else
                map.items.push({ start: [this.sourceToken] });
            } else if (it.sep) {
              it.sep.push(this.sourceToken);
            } else {
              it.start.push(this.sourceToken);
            }
            return;
          case "space":
          case "comment":
            if (it.value) {
              map.items.push({ start: [this.sourceToken] });
            } else if (it.sep) {
              it.sep.push(this.sourceToken);
            } else {
              if (this.atIndentedComment(it.start, map.indent)) {
                const prev = map.items[map.items.length - 2];
                const end = prev?.value?.end;
                if (Array.isArray(end)) {
                  arrayPushArray(end, it.start);
                  end.push(this.sourceToken);
                  map.items.pop();
                  return;
                }
              }
              it.start.push(this.sourceToken);
            }
            return;
        }
        if (this.indent >= map.indent) {
          const atMapIndent = !this.onKeyLine && this.indent === map.indent;
          const atNextItem = atMapIndent && (it.sep || it.explicitKey) && this.type !== "seq-item-ind";
          let start = [];
          if (atNextItem && it.sep && !it.value) {
            const nl = [];
            for (let i = 0; i < it.sep.length; ++i) {
              const st = it.sep[i];
              switch (st.type) {
                case "newline":
                  nl.push(i);
                  break;
                case "space":
                  break;
                case "comment":
                  if (st.indent > map.indent)
                    nl.length = 0;
                  break;
                default:
                  nl.length = 0;
              }
            }
            if (nl.length >= 2)
              start = it.sep.splice(nl[1]);
          }
          switch (this.type) {
            case "anchor":
            case "tag":
              if (atNextItem || it.value) {
                start.push(this.sourceToken);
                map.items.push({ start });
                this.onKeyLine = true;
              } else if (it.sep) {
                it.sep.push(this.sourceToken);
              } else {
                it.start.push(this.sourceToken);
              }
              return;
            case "explicit-key-ind":
              if (!it.sep && !it.explicitKey) {
                it.start.push(this.sourceToken);
                it.explicitKey = true;
              } else if (atNextItem || it.value) {
                start.push(this.sourceToken);
                map.items.push({ start, explicitKey: true });
              } else {
                this.stack.push({
                  type: "block-map",
                  offset: this.offset,
                  indent: this.indent,
                  items: [{ start: [this.sourceToken], explicitKey: true }]
                });
              }
              this.onKeyLine = true;
              return;
            case "map-value-ind":
              if (it.explicitKey) {
                if (!it.sep) {
                  if (includesToken(it.start, "newline")) {
                    Object.assign(it, { key: null, sep: [this.sourceToken] });
                  } else {
                    const start2 = getFirstKeyStartProps(it.start);
                    this.stack.push({
                      type: "block-map",
                      offset: this.offset,
                      indent: this.indent,
                      items: [{ start: start2, key: null, sep: [this.sourceToken] }]
                    });
                  }
                } else if (it.value) {
                  map.items.push({ start: [], key: null, sep: [this.sourceToken] });
                } else if (includesToken(it.sep, "map-value-ind")) {
                  this.stack.push({
                    type: "block-map",
                    offset: this.offset,
                    indent: this.indent,
                    items: [{ start, key: null, sep: [this.sourceToken] }]
                  });
                } else if (isFlowToken(it.key) && !includesToken(it.sep, "newline")) {
                  const start2 = getFirstKeyStartProps(it.start);
                  const key = it.key;
                  const sep2 = it.sep;
                  sep2.push(this.sourceToken);
                  delete it.key;
                  delete it.sep;
                  this.stack.push({
                    type: "block-map",
                    offset: this.offset,
                    indent: this.indent,
                    items: [{ start: start2, key, sep: sep2 }]
                  });
                } else if (start.length > 0) {
                  it.sep = it.sep.concat(start, this.sourceToken);
                } else {
                  it.sep.push(this.sourceToken);
                }
              } else {
                if (!it.sep) {
                  Object.assign(it, { key: null, sep: [this.sourceToken] });
                } else if (it.value || atNextItem) {
                  map.items.push({ start, key: null, sep: [this.sourceToken] });
                } else if (includesToken(it.sep, "map-value-ind")) {
                  this.stack.push({
                    type: "block-map",
                    offset: this.offset,
                    indent: this.indent,
                    items: [{ start: [], key: null, sep: [this.sourceToken] }]
                  });
                } else {
                  it.sep.push(this.sourceToken);
                }
              }
              this.onKeyLine = true;
              return;
            case "alias":
            case "scalar":
            case "single-quoted-scalar":
            case "double-quoted-scalar": {
              const fs = this.flowScalar(this.type);
              if (atNextItem || it.value) {
                map.items.push({ start, key: fs, sep: [] });
                this.onKeyLine = true;
              } else if (it.sep) {
                this.stack.push(fs);
              } else {
                Object.assign(it, { key: fs, sep: [] });
                this.onKeyLine = true;
              }
              return;
            }
            default: {
              const bv = this.startBlockValue(map);
              if (bv) {
                if (bv.type === "block-seq") {
                  if (!it.explicitKey && it.sep && !includesToken(it.sep, "newline")) {
                    yield* this.pop({
                      type: "error",
                      offset: this.offset,
                      message: "Unexpected block-seq-ind on same line with key",
                      source: this.source
                    });
                    return;
                  }
                } else if (atMapIndent) {
                  map.items.push({ start });
                }
                this.stack.push(bv);
                return;
              }
            }
          }
        }
        yield* this.pop();
        yield* this.step();
      }
      *blockSequence(seq) {
        const it = seq.items[seq.items.length - 1];
        switch (this.type) {
          case "newline":
            if (it.value) {
              const end = "end" in it.value ? it.value.end : void 0;
              const last = Array.isArray(end) ? end[end.length - 1] : void 0;
              if (last?.type === "comment")
                end?.push(this.sourceToken);
              else
                seq.items.push({ start: [this.sourceToken] });
            } else
              it.start.push(this.sourceToken);
            return;
          case "space":
          case "comment":
            if (it.value)
              seq.items.push({ start: [this.sourceToken] });
            else {
              if (this.atIndentedComment(it.start, seq.indent)) {
                const prev = seq.items[seq.items.length - 2];
                const end = prev?.value?.end;
                if (Array.isArray(end)) {
                  arrayPushArray(end, it.start);
                  end.push(this.sourceToken);
                  seq.items.pop();
                  return;
                }
              }
              it.start.push(this.sourceToken);
            }
            return;
          case "anchor":
          case "tag":
            if (it.value || this.indent <= seq.indent)
              break;
            it.start.push(this.sourceToken);
            return;
          case "seq-item-ind":
            if (this.indent !== seq.indent)
              break;
            if (it.value || includesToken(it.start, "seq-item-ind"))
              seq.items.push({ start: [this.sourceToken] });
            else
              it.start.push(this.sourceToken);
            return;
        }
        if (this.indent > seq.indent) {
          const bv = this.startBlockValue(seq);
          if (bv) {
            this.stack.push(bv);
            return;
          }
        }
        yield* this.pop();
        yield* this.step();
      }
      *flowCollection(fc) {
        const it = fc.items[fc.items.length - 1];
        if (this.type === "flow-error-end") {
          let top;
          do {
            yield* this.pop();
            top = this.peek(1);
          } while (top?.type === "flow-collection");
        } else if (fc.end.length === 0) {
          switch (this.type) {
            case "comma":
            case "explicit-key-ind":
              if (!it || it.sep)
                fc.items.push({ start: [this.sourceToken] });
              else
                it.start.push(this.sourceToken);
              return;
            case "map-value-ind":
              if (!it || it.value)
                fc.items.push({ start: [], key: null, sep: [this.sourceToken] });
              else if (it.sep)
                it.sep.push(this.sourceToken);
              else
                Object.assign(it, { key: null, sep: [this.sourceToken] });
              return;
            case "space":
            case "comment":
            case "newline":
            case "anchor":
            case "tag":
              if (!it || it.value)
                fc.items.push({ start: [this.sourceToken] });
              else if (it.sep)
                it.sep.push(this.sourceToken);
              else
                it.start.push(this.sourceToken);
              return;
            case "alias":
            case "scalar":
            case "single-quoted-scalar":
            case "double-quoted-scalar": {
              const fs = this.flowScalar(this.type);
              if (!it || it.value)
                fc.items.push({ start: [], key: fs, sep: [] });
              else if (it.sep)
                this.stack.push(fs);
              else
                Object.assign(it, { key: fs, sep: [] });
              return;
            }
            case "flow-map-end":
            case "flow-seq-end":
              fc.end.push(this.sourceToken);
              return;
          }
          const bv = this.startBlockValue(fc);
          if (bv)
            this.stack.push(bv);
          else {
            yield* this.pop();
            yield* this.step();
          }
        } else {
          const parent = this.peek(2);
          if (parent.type === "block-map" && (this.type === "map-value-ind" && parent.indent === fc.indent || this.type === "newline" && !parent.items[parent.items.length - 1].sep)) {
            yield* this.pop();
            yield* this.step();
          } else if (this.type === "map-value-ind" && parent.type !== "flow-collection") {
            const prev = getPrevProps(parent);
            const start = getFirstKeyStartProps(prev);
            fixFlowSeqItems(fc);
            const sep2 = fc.end.splice(1, fc.end.length);
            sep2.push(this.sourceToken);
            const map = {
              type: "block-map",
              offset: fc.offset,
              indent: fc.indent,
              items: [{ start, key: fc, sep: sep2 }]
            };
            this.onKeyLine = true;
            this.stack[this.stack.length - 1] = map;
          } else {
            yield* this.lineEnd(fc);
          }
        }
      }
      flowScalar(type) {
        if (this.onNewLine) {
          let nl = this.source.indexOf("\n") + 1;
          while (nl !== 0) {
            this.onNewLine(this.offset + nl);
            nl = this.source.indexOf("\n", nl) + 1;
          }
        }
        return {
          type,
          offset: this.offset,
          indent: this.indent,
          source: this.source
        };
      }
      startBlockValue(parent) {
        switch (this.type) {
          case "alias":
          case "scalar":
          case "single-quoted-scalar":
          case "double-quoted-scalar":
            return this.flowScalar(this.type);
          case "block-scalar-header":
            return {
              type: "block-scalar",
              offset: this.offset,
              indent: this.indent,
              props: [this.sourceToken],
              source: ""
            };
          case "flow-map-start":
          case "flow-seq-start":
            return {
              type: "flow-collection",
              offset: this.offset,
              indent: this.indent,
              start: this.sourceToken,
              items: [],
              end: []
            };
          case "seq-item-ind":
            return {
              type: "block-seq",
              offset: this.offset,
              indent: this.indent,
              items: [{ start: [this.sourceToken] }]
            };
          case "explicit-key-ind": {
            this.onKeyLine = true;
            const prev = getPrevProps(parent);
            const start = getFirstKeyStartProps(prev);
            start.push(this.sourceToken);
            return {
              type: "block-map",
              offset: this.offset,
              indent: this.indent,
              items: [{ start, explicitKey: true }]
            };
          }
          case "map-value-ind": {
            this.onKeyLine = true;
            const prev = getPrevProps(parent);
            const start = getFirstKeyStartProps(prev);
            return {
              type: "block-map",
              offset: this.offset,
              indent: this.indent,
              items: [{ start, key: null, sep: [this.sourceToken] }]
            };
          }
        }
        return null;
      }
      atIndentedComment(start, indent) {
        if (this.type !== "comment")
          return false;
        if (this.indent <= indent)
          return false;
        return start.every((st) => st.type === "newline" || st.type === "space");
      }
      *documentEnd(docEnd) {
        if (this.type !== "doc-mode") {
          if (docEnd.end)
            docEnd.end.push(this.sourceToken);
          else
            docEnd.end = [this.sourceToken];
          if (this.type === "newline")
            yield* this.pop();
        }
      }
      *lineEnd(token) {
        switch (this.type) {
          case "comma":
          case "doc-start":
          case "doc-end":
          case "flow-seq-end":
          case "flow-map-end":
          case "map-value-ind":
            yield* this.pop();
            yield* this.step();
            break;
          case "newline":
            this.onKeyLine = false;
          // fallthrough
          case "space":
          case "comment":
          default:
            if (token.end)
              token.end.push(this.sourceToken);
            else
              token.end = [this.sourceToken];
            if (this.type === "newline")
              yield* this.pop();
        }
      }
    };
    exports.Parser = Parser;
  }
});

// ../node_modules/yaml/dist/public-api.js
var require_public_api = __commonJS({
  "../node_modules/yaml/dist/public-api.js"(exports) {
    "use strict";
    var composer = require_composer();
    var Document = require_Document();
    var errors = require_errors();
    var log = require_log();
    var identity = require_identity();
    var lineCounter = require_line_counter();
    var parser = require_parser();
    function parseOptions(options) {
      const prettyErrors = options.prettyErrors !== false;
      const lineCounter$1 = options.lineCounter || prettyErrors && new lineCounter.LineCounter() || null;
      return { lineCounter: lineCounter$1, prettyErrors };
    }
    function parseAllDocuments(source, options = {}) {
      const { lineCounter: lineCounter2, prettyErrors } = parseOptions(options);
      const parser$1 = new parser.Parser(lineCounter2?.addNewLine);
      const composer$1 = new composer.Composer(options);
      const docs = Array.from(composer$1.compose(parser$1.parse(source)));
      if (prettyErrors && lineCounter2)
        for (const doc of docs) {
          doc.errors.forEach(errors.prettifyError(source, lineCounter2));
          doc.warnings.forEach(errors.prettifyError(source, lineCounter2));
        }
      if (docs.length > 0)
        return docs;
      return Object.assign([], { empty: true }, composer$1.streamInfo());
    }
    function parseDocument(source, options = {}) {
      const { lineCounter: lineCounter2, prettyErrors } = parseOptions(options);
      const parser$1 = new parser.Parser(lineCounter2?.addNewLine);
      const composer$1 = new composer.Composer(options);
      let doc = null;
      for (const _doc of composer$1.compose(parser$1.parse(source), true, source.length)) {
        if (!doc)
          doc = _doc;
        else if (doc.options.logLevel !== "silent") {
          doc.errors.push(new errors.YAMLParseError(_doc.range.slice(0, 2), "MULTIPLE_DOCS", "Source contains multiple documents; please use YAML.parseAllDocuments()"));
          break;
        }
      }
      if (prettyErrors && lineCounter2) {
        doc.errors.forEach(errors.prettifyError(source, lineCounter2));
        doc.warnings.forEach(errors.prettifyError(source, lineCounter2));
      }
      return doc;
    }
    function parse4(src, reviver, options) {
      let _reviver = void 0;
      if (typeof reviver === "function") {
        _reviver = reviver;
      } else if (options === void 0 && reviver && typeof reviver === "object") {
        options = reviver;
      }
      const doc = parseDocument(src, options);
      if (!doc)
        return null;
      doc.warnings.forEach((warning) => log.warn(doc.options.logLevel, warning));
      if (doc.errors.length > 0) {
        if (doc.options.logLevel !== "silent")
          throw doc.errors[0];
        else
          doc.errors = [];
      }
      return doc.toJS(Object.assign({ reviver: _reviver }, options));
    }
    function stringify(value, replacer, options) {
      let _replacer = null;
      if (typeof replacer === "function" || Array.isArray(replacer)) {
        _replacer = replacer;
      } else if (options === void 0 && replacer) {
        options = replacer;
      }
      if (typeof options === "string")
        options = options.length;
      if (typeof options === "number") {
        const indent = Math.round(options);
        options = indent < 1 ? void 0 : indent > 8 ? { indent: 8 } : { indent };
      }
      if (value === void 0) {
        const { keepUndefined } = options ?? replacer ?? {};
        if (!keepUndefined)
          return void 0;
      }
      if (identity.isDocument(value) && !_replacer)
        return value.toString(options);
      return new Document.Document(value, _replacer, options).toString(options);
    }
    exports.parse = parse4;
    exports.parseAllDocuments = parseAllDocuments;
    exports.parseDocument = parseDocument;
    exports.stringify = stringify;
  }
});

// ../node_modules/yaml/dist/index.js
var require_dist = __commonJS({
  "../node_modules/yaml/dist/index.js"(exports) {
    "use strict";
    var composer = require_composer();
    var Document = require_Document();
    var Schema = require_Schema();
    var errors = require_errors();
    var Alias = require_Alias();
    var identity = require_identity();
    var Pair = require_Pair();
    var Scalar = require_Scalar();
    var YAMLMap = require_YAMLMap();
    var YAMLSeq = require_YAMLSeq();
    var cst = require_cst();
    var lexer = require_lexer();
    var lineCounter = require_line_counter();
    var parser = require_parser();
    var publicApi = require_public_api();
    var visit = require_visit();
    exports.Composer = composer.Composer;
    exports.Document = Document.Document;
    exports.Schema = Schema.Schema;
    exports.YAMLError = errors.YAMLError;
    exports.YAMLParseError = errors.YAMLParseError;
    exports.YAMLWarning = errors.YAMLWarning;
    exports.Alias = Alias.Alias;
    exports.isAlias = identity.isAlias;
    exports.isCollection = identity.isCollection;
    exports.isDocument = identity.isDocument;
    exports.isMap = identity.isMap;
    exports.isNode = identity.isNode;
    exports.isPair = identity.isPair;
    exports.isScalar = identity.isScalar;
    exports.isSeq = identity.isSeq;
    exports.Pair = Pair.Pair;
    exports.Scalar = Scalar.Scalar;
    exports.YAMLMap = YAMLMap.YAMLMap;
    exports.YAMLSeq = YAMLSeq.YAMLSeq;
    exports.CST = cst;
    exports.Lexer = lexer.Lexer;
    exports.LineCounter = lineCounter.LineCounter;
    exports.Parser = parser.Parser;
    exports.parse = publicApi.parse;
    exports.parseAllDocuments = publicApi.parseAllDocuments;
    exports.parseDocument = publicApi.parseDocument;
    exports.stringify = publicApi.stringify;
    exports.visit = visit.visit;
    exports.visitAsync = visit.visitAsync;
  }
});

// ../tollbook/src/run.ts
import { readFileSync as readFileSync3, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

// ../tollbook/src/brand.ts
var BRAND = {
  /** CLI binary and short product name. */
  product: "tollbook",
  /** Product name, shown in report titles, the PR comment and the CLI's help. */
  displayName: "Chaffbroom Tollbook",
  /** Suite name. */
  suite: "Chaffbroom",
  /** GitHub org of the public repo. */
  org: "chaffbroom",
  repoUrl: "https://github.com/chaffbroom/chaffbroom",
  docsUrl: "https://github.com/chaffbroom/chaffbroom/tree/main/tollbook#readme",
  /** What users write in `uses:`: the Marketplace repo of this Action. */
  actionRef: "chaffbroom/tollbook@v0",
  /** The same Action from its folder in the source repo; keeps working. */
  sourceActionRef: "chaffbroom/chaffbroom/tollbook@v0",
  /** Default config file name, at the repository root. */
  configFile: ".tollbook.yml",
  version: "0.5.0",
  userAgent: "chaffbroom-tollbook/0.5.0 (+https://github.com/chaffbroom/chaffbroom/tree/main/tollbook#readme)",
  /**
   * Hidden HTML comment that starts the sticky PR comment. The comment is ours only when it
   * starts with this AND was written by the identity we post as. Changing it orphans old comments.
   */
  commentMarker: "<!-- chaffbroom-tollbook:sticky -->",
  /** Label put on the weekly summary issue. */
  weeklyIssueLabel: "tollbook"
};

// ../tollbook/src/config.ts
var import_yaml = __toESM(require_dist(), 1);
import { existsSync, readFileSync } from "node:fs";
var ConfigError = class extends Error {
  name = "ConfigError";
};
var DEFAULT_CONFIG = {
  runnerMap: {},
  ignoreWorkflows: [],
  weekly: { days: 7, top: 5 },
  maxRuns: 500
};
function ignoreList(v) {
  if (v === void 0 || v === null) return [];
  if (!Array.isArray(v)) throw new ConfigError("ignore_workflows must be a list of workflow files (e.g. .github/workflows/tollbook-pr.yml) or workflow ids");
  return v.map((e) => {
    const s = String(e).trim();
    if (/^\d+$/.test(s) || /\.ya?ml$/i.test(s)) return s;
    throw new ConfigError(
      `ignore_workflows entry "${s}" is not a workflow file or id: since 0.5.0 workflows are matched by their file (e.g. .github/workflows/tollbook-pr.yml), not by name, which a PR can change`
    );
  });
}
function isIgnored(run3, entries) {
  if (!entries.length) return false;
  const path = (run3.path ?? "").replace(/@.*$/, "");
  const file = path.split("/").pop() ?? "";
  return entries.some((e) => /^\d+$/.test(e) ? run3.workflow_id !== void 0 && run3.workflow_id !== 0 && run3.workflow_id === Number(e) : path !== "" && (e === path || !e.includes("/") && e === file));
}
function parseConfig(text) {
  let raw;
  try {
    raw = (0, import_yaml.parse)(text) ?? {};
  } catch (e) {
    throw new ConfigError(`could not parse YAML: ${e.message}`);
  }
  if (typeof raw !== "object" || Array.isArray(raw)) throw new ConfigError("config must be a mapping");
  const budget = raw.budget_usd;
  if (budget !== void 0 && (typeof budget !== "number" || budget < 0)) throw new ConfigError("budget_usd must be a positive number");
  const runnerMap = {};
  for (const [k, v] of Object.entries(raw.runner_map ?? {})) {
    if (typeof v !== "string" && typeof v !== "number") throw new ConfigError(`runner_map.${k} must be a SKU, "self-hosted" or a USD/min rate`);
    runnerMap[k] = v;
  }
  return {
    budgetUsd: budget,
    runnerMap,
    ignoreWorkflows: ignoreList(raw.ignore_workflows),
    weekly: { days: Number(raw.weekly?.days ?? 7), top: Number(raw.weekly?.top ?? 5) },
    pricesFile: raw.prices_file,
    maxRuns: Number(raw.max_runs ?? 500)
  };
}
function loadConfig(path) {
  if (!existsSync(path)) return { ...DEFAULT_CONFIG };
  return parseConfig(readFileSync(path, "utf8"));
}

// ../tollbook/src/hosts.ts
import { execFileSync } from "node:child_process";
var HOST_API = {
  github: "https://api.github.com",
  gitlab: "https://gitlab.com/api/v4",
  bitbucket: "https://api.bitbucket.org/2.0"
};
var PLATFORMS = ["github", "gitlab", "bitbucket"];
var TERMS = {
  github: { label: "GitHub", pr: "PR", ref: "#" },
  gitlab: { label: "GitLab", pr: "MR", ref: "!" },
  bitbucket: { label: "Bitbucket", pr: "PR", ref: "#" }
};
var SEGMENT = /^[A-Za-z0-9_.-]+$/;
function checkPath(platform, path) {
  const parts = path.split("/");
  const ok = parts.every((p) => SEGMENT.test(p) && p !== "." && p !== "..") && (platform === "gitlab" ? parts.length >= 2 && parts.length <= 20 : parts.length === 2);
  if (!ok) {
    const shape = platform === "gitlab" ? '"group/project" (subgroups allowed)' : platform === "bitbucket" ? '"workspace/repo"' : '"owner/name"';
    throw new ConfigError(`${TERMS[platform].label} repository must be ${shape}, got "${path}"`);
  }
  return path;
}
function gitlabApi(url) {
  if (!url) return HOST_API.gitlab;
  let u;
  try {
    u = new URL(url);
  } catch {
    throw new ConfigError(`gitlab.url is not a URL: "${url}"`);
  }
  if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash) throw new ConfigError(`gitlab.url must be a plain https URL, got "${url}"`);
  return `${u.origin}${u.pathname.replace(/\/+$/, "")}/api/v4`;
}
function parseRemote(url) {
  const m = /^(?:https:\/\/(?:[^@/]+@)?|ssh:\/\/git@|git@)(github\.com|gitlab\.com|bitbucket\.org)[:/](.+?)(?:\.git)?\/?$/.exec(url.trim());
  if (!m) return void 0;
  const platform = m[1] === "github.com" ? "github" : m[1] === "gitlab.com" ? "gitlab" : "bitbucket";
  const path = m[2];
  try {
    return { platform, path: checkPath(platform, path) };
  } catch {
    return void 0;
  }
}
function originRepo(dir) {
  try {
    const url = execFileSync("git", ["-C", dir, "config", "--get", "remote.origin.url"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return parseRemote(url);
  } catch {
    return void 0;
  }
}
function repoFromEnv(env) {
  if (env.GITLAB_CI === "true" && env.CI_PROJECT_PATH) {
    return { platform: "gitlab", path: checkPath("gitlab", env.CI_PROJECT_PATH), api: gitlabApi(env.CI_SERVER_URL) };
  }
  if (env.BITBUCKET_REPO_FULL_NAME) {
    return { platform: "bitbucket", path: checkPath("bitbucket", env.BITBUCKET_REPO_FULL_NAME), api: HOST_API.bitbucket };
  }
  if (env.GITHUB_REPOSITORY) return { platform: "github", path: checkPath("github", env.GITHUB_REPOSITORY), api: HOST_API.github };
  return void 0;
}
function apiFor(platform) {
  return HOST_API[platform];
}
function authHeaders(platform, env) {
  if (platform === "github") return env.GITHUB_TOKEN ? { authorization: `Bearer ${env.GITHUB_TOKEN}` } : {};
  if (platform === "gitlab") return env.GITLAB_TOKEN ? { "private-token": env.GITLAB_TOKEN } : {};
  const token = env.BITBUCKET_TOKEN;
  if (!token) return {};
  if (env.BITBUCKET_EMAIL) return { authorization: `Basic ${Buffer.from(`${env.BITBUCKET_EMAIL}:${token}`).toString("base64")}` };
  return { authorization: `Bearer ${token}` };
}

// ../tollbook/src/endpoints.ts
var GITHUB_API = "https://api.github.com";

// ../tollbook/src/http.ts
var HttpError = class extends Error {
  constructor(status, url, method, body) {
    super(`${method} ${redact(url)} -> HTTP ${status}${body ? `: ${body.slice(0, 300)}` : ""}`);
    this.status = status;
    this.url = url;
    this.method = method;
    this.body = body;
    this.name = "HttpError";
  }
  status;
  url;
  method;
  body;
};
function redact(url) {
  return url.replace(/(token|key)=[^&]+/gi, "$1=***");
}
async function requestJson(fetchFn, url, opts = {}) {
  const method = opts.method ?? "GET";
  const headers = {
    accept: "application/json",
    "user-agent": BRAND.userAgent,
    ...opts.headers
  };
  let body;
  if (opts.body !== void 0) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  const res = await fetchFn(url, { method, headers, body, ...opts.redirect ? { redirect: opts.redirect } : {} });
  const text = await res.text();
  if (!res.ok) throw new HttpError(res.status, url, method, text);
  if (!text) return void 0;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
function qs(params) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== void 0 && v !== null && v !== "") sp.set(k, String(v));
  const s = sp.toString();
  return s ? `?${s}` : "";
}

// ../tollbook/src/github.ts
var GitHub = class {
  constructor(owner, repo, token, fetchFn, base = GITHUB_API) {
    this.owner = owner;
    this.repo = repo;
    this.fetchFn = fetchFn;
    this.base = base;
    this.headers = {
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      ...token ? { authorization: `Bearer ${token}` } : {}
    };
  }
  owner;
  repo;
  fetchFn;
  base;
  headers;
  url(path, params = {}) {
    return `${this.base}/repos/${this.owner}/${this.repo}${path}${qs(params)}`;
  }
  get(url) {
    return requestJson(this.fetchFn, url, { headers: this.headers });
  }
  /** Page through a list endpoint until a short page or `max` items. */
  async paginate(path, params, pick, max) {
    const out = [];
    for (let page = 1; out.length < max; page++) {
      const res = await this.get(this.url(path, { ...params, per_page: 100, page }));
      const items = pick(res) ?? [];
      out.push(...items);
      if (items.length < 100) break;
    }
    return out.slice(0, max);
  }
  /** `GET /user`: works for a PAT, fails (403) for GITHUB_TOKEN and installation tokens. */
  getAuthenticatedUser() {
    return this.get(`${this.base}/user`);
  }
  getRepo() {
    return this.get(this.url(""));
  }
  /**
   * A file of the repository at `ref` (a branch), as text; null when there is none (404).
   * Used for the config of the PR's base branch, which the PR cannot change.
   */
  async getFile(path, ref) {
    const enc = path.replace(/^\.\//, "").split("/").map(encodeURIComponent).join("/");
    try {
      const body = await requestJson(this.fetchFn, this.url(`/contents/${enc}`, { ref }), { headers: { ...this.headers, accept: "application/vnd.github.raw+json" } });
      if (body === void 0 || body === null) return "";
      return typeof body === "string" ? body : JSON.stringify(body);
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return null;
      throw e;
    }
  }
  getPull(n) {
    return this.get(this.url(`/pulls/${n}`));
  }
  /**
   * Workflow runs that belong to a PR: runs on the PR's head branch whose `pull_requests` lists the PR,
   * or (fork PRs, where `pull_requests` is empty) pull_request* runs from the PR's head repo and branch.
   */
  async listRunsForPull(pr, max) {
    const runs = await this.paginate("/actions/runs", { branch: pr.head.ref }, (r) => r.workflow_runs, max);
    const headRepo = pr.head.repo?.full_name;
    return runs.filter((run3) => {
      if (run3.pull_requests?.some((p) => p.number === pr.number)) return true;
      return run3.event.startsWith("pull_request") && run3.head_branch === pr.head.ref && (!headRepo || !run3.head_repository || run3.head_repository.full_name === headRepo) && !run3.pull_requests?.length;
    });
  }
  /**
   * Pull requests of any state updated on or after `sinceDate` (YYYY-MM-DD), newest first. A PR
   * that ran a workflow in the window was updated in it too, so this finds every one of them.
   */
  async listPullsUpdatedSince(sinceDate, max) {
    const out = [];
    for (let page = 1; out.length < max; page++) {
      const items = await this.get(this.url("/pulls", { state: "all", sort: "updated", direction: "desc", per_page: 100, page })) ?? [];
      const recent = items.filter((p) => !p.updated_at || p.updated_at.slice(0, 10) >= sinceDate);
      out.push(...recent);
      if (items.length < 100 || recent.length < items.length) break;
    }
    return out.slice(0, max);
  }
  listRunsCreatedSince(sinceDate, max) {
    return this.paginate("/actions/runs", { created: `>=${sinceDate}` }, (r) => r.workflow_runs, max);
  }
  /** filter=all includes jobs from every attempt (reruns), not just the latest. */
  listJobs(runId2) {
    return this.paginate(`/actions/runs/${runId2}/jobs`, { filter: "all" }, (r) => r.jobs, 1e4);
  }
  listCaches(ref) {
    return this.paginate("/actions/caches", { ref }, (r) => r.actions_caches, 1e3);
  }
  listIssueComments(n) {
    return this.paginate(`/issues/${n}/comments`, {}, (r) => r, 5e3);
  }
  createIssueComment(n, body) {
    return requestJson(this.fetchFn, this.url(`/issues/${n}/comments`), { method: "POST", headers: this.headers, body: { body } });
  }
  updateIssueComment(id, body) {
    return requestJson(this.fetchFn, this.url(`/issues/comments/${id}`), { method: "PATCH", headers: this.headers, body: { body } });
  }
  createIssue(title, body, labels) {
    return requestJson(this.fetchFn, this.url("/issues"), {
      method: "POST",
      headers: this.headers,
      body: { title, body, labels }
    });
  }
  /**
   * Organization billing usage report (repo-level, not per workflow/PR). Needs an org admin/billing token.
   * GET /organizations/{org}/settings/billing/usage?year&month&day
   */
  async billingUsage(org, params) {
    const res = await this.get(
      `${this.base}/organizations/${encodeURIComponent(org)}/settings/billing/usage${qs(params)}`
    );
    return res.usageItems ?? [];
  }
  /**
   * Billing usage for whoever owns this repo: the organization report, or for a personal account
   * (404 on the org path) GET /users/{username}/settings/billing/usage.
   */
  async ownerBillingUsage(params) {
    try {
      return await this.billingUsage(this.owner, params);
    } catch (e) {
      if (!(e instanceof HttpError && e.status === 404)) throw e;
    }
    const res = await this.get(
      `${this.base}/users/${encodeURIComponent(this.owner)}/settings/billing/usage${qs(params)}`
    );
    return res.usageItems ?? [];
  }
};

// ../tollbook/src/markdown.ts
var MAX_INLINE = 500;
var NEWLINES = /\r\n|[\r\n\u2028\u2029\u0085]/g;
var CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g;
function cap(s, max) {
  const cps = Array.from(s);
  return cps.length <= max ? s : `${cps.slice(0, Math.max(0, max - 1)).join("")}\u2026`;
}
function oneLine(s) {
  return s.replace(NEWLINES, " ").replace(/\t/g, " ").replace(CONTROL, "");
}
var MD_SPECIAL = /[&<>\\`*_[\]()!#|~]/g;
var HTML = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };
function noMentions(s) {
  return s.replace(/@(?=[A-Za-z0-9])/g, "@\u200B");
}
function mdText(s, max = MAX_INLINE) {
  return noMentions(cap(oneLine(s), max).replace(MD_SPECIAL, (ch) => HTML[ch] ?? `\\${ch}`));
}
function mdCode(s, max = MAX_INLINE) {
  const body = cap(oneLine(s), max);
  if (!body.trim()) return mdText(body);
  const longest = Math.max(0, ...(body.match(/`+/g) ?? []).map((r) => r.length));
  const fence = "`".repeat(longest + 1);
  const pad = /^[` ]|[` ]$/.test(body) ? " " : "";
  return `${fence}${pad}${body}${pad}${fence}`;
}

// ../tollbook/src/prices.ts
import { readFileSync as readFileSync2 } from "node:fs";

// ../tollbook/src/prices/bitbucket-pipelines.json
var bitbucket_pipelines_default = {
  $comment: "Bitbucket Pipelines on Atlassian's cloud runners. Bitbucket counts build minutes: step time x the step's size (1x, 2x, 4x, ...). Each step's build_seconds_used, as the Pipelines API reports it, is taken as is. Dollars are those minutes at the pay-as-you-go price, which you pay only once the workspace's monthly allowance is used up.",
  platform: "bitbucket",
  unit: "build minutes",
  source: "https://support.atlassian.com/bitbucket-cloud/docs/global-options/",
  priceSource: "https://www.atlassian.com/licensing/bitbucket",
  retrieved: "2026-11-29",
  effective: "2026-11-29",
  currency: "USD",
  rounding: "per step, Bitbucket's own build_seconds_used / 60",
  footnote: "Build minutes are each step's build_seconds_used from the Pipelines API (step time x size: 1x, 2x, 4x, 8x, ... 32x). Dollars are those minutes at Atlassian's pay-as-you-go price of $10 per 1,000 additional build minutes (atlassian.com/licensing/bitbucket, retrieved 2026-11-29; for annual plans from 3 Dec 2026); you pay it only after the workspace's monthly allowance (50 Free, 2,500 Standard, 3,500 Premium) is used up, so this is what the PR would cost at the margin, not your bill. Steps on self-hosted runners use no build minutes and count $0.",
  selfHosted: {
    rate: 0,
    note: "Steps on self-hosted runners use no build minutes: counted at $0 (step minutes shown)."
  },
  includedMinutes: "Not deducted: 50 (Free), 2,500 (Standard), 3,500 (Premium) build minutes per month.",
  skus: {
    bitbucket_1x: { rate: 0.01, factor: 1, name: "Bitbucket cloud runner 1x (4 GB)" },
    bitbucket_2x: { rate: 0.01, factor: 2, name: "Bitbucket cloud runner 2x (8 GB)" },
    bitbucket_4x: { rate: 0.01, factor: 4, name: "Bitbucket cloud runner 4x (16 GB)" },
    bitbucket_8x: { rate: 0.01, factor: 8, name: "Bitbucket cloud runner 8x (32 GB)" },
    bitbucket_16x: { rate: 0.01, factor: 16, name: "Bitbucket cloud runner 16x (64 GB)" },
    bitbucket_24x: { rate: 0.01, factor: 24, name: "Bitbucket cloud runner 24x (96 GB)" },
    bitbucket_32x: { rate: 0.01, factor: 32, name: "Bitbucket cloud runner 32x (128 GB)" }
  },
  labelsSource: "The step's size, read as build_seconds_used / step duration and rounded to the nearest size; it only names the row, the minutes are Bitbucket's own.",
  labels: {
    "1x": "bitbucket_1x",
    "2x": "bitbucket_2x",
    "4x": "bitbucket_4x",
    "8x": "bitbucket_8x",
    "16x": "bitbucket_16x",
    "24x": "bitbucket_24x",
    "32x": "bitbucket_32x"
  }
};

// ../tollbook/src/prices/github-actions.json
var github_actions_default = {
  $comment: "GitHub-hosted runner list prices in USD per minute. Jobs are billed per job, rounded up to the whole minute.",
  source: "https://docs.github.com/en/billing/reference/actions-runner-pricing",
  retrieved: "2026-10-27",
  effective: "2026-01-01",
  effectiveNote: "GitHub cut hosted-runner prices by up to 39% (varies by machine type) from 2026-01-01; see https://github.blog/changelog/2025-12-16-coming-soon-simpler-pricing-and-a-better-experience-for-github-actions/",
  currency: "USD",
  rounding: "per job, up to the nearest whole minute",
  selfHosted: {
    rate: 0,
    note: "Self-hosted runners are counted at $0. GitHub announced a $0.002/min cloud platform charge for self-hosted runner minutes from 2026-03-01, then postponed it with no new date (same changelog). Set selfHosted.rate here if it ever takes effect."
  },
  publicRepos: "Standard GitHub-hosted runners are free and unlimited on public repositories; larger runners are not (https://docs.github.com/en/actions/reference/runners/github-hosted-runners).",
  includedMinutes: "Not deducted. Costs are list price before plan-included minutes; use `tollbook billing` for GitHub's own net figures.",
  skus: {
    actions_linux_slim: { rate: 2e-3, name: "Linux 1-core (x64)", standard: true },
    actions_linux: { rate: 6e-3, name: "Linux 2-core (x64)", standard: true },
    actions_linux_arm: { rate: 5e-3, name: "Linux 2-core (arm64)", standard: true },
    actions_windows: { rate: 0.01, name: "Windows 2-core (x64)", standard: true },
    actions_windows_arm: { rate: 0.01, name: "Windows 2-core (arm64)", standard: true },
    actions_macos: { rate: 0.062, name: "macOS 3- or 4-core (M1 or Intel)", standard: true },
    linux_2_core_advanced: { rate: 6e-3, name: "Linux Advanced 2-core (x64)" },
    linux_4_core: { rate: 0.012, name: "Linux 4-core (x64)" },
    linux_8_core: { rate: 0.022, name: "Linux 8-core (x64)" },
    linux_16_core: { rate: 0.042, name: "Linux 16-core (x64)" },
    linux_32_core: { rate: 0.082, name: "Linux 32-core (x64)" },
    linux_64_core: { rate: 0.162, name: "Linux 64-core (x64)" },
    linux_96_core: { rate: 0.252, name: "Linux 96-core (x64)" },
    windows_4_core: { rate: 0.022, name: "Windows 4-core (x64)" },
    windows_8_core: { rate: 0.042, name: "Windows 8-core (x64)" },
    windows_16_core: { rate: 0.082, name: "Windows 16-core (x64)" },
    windows_32_core: { rate: 0.162, name: "Windows 32-core (x64)" },
    windows_64_core: { rate: 0.322, name: "Windows 64-core (x64)" },
    windows_96_core: { rate: 0.552, name: "Windows 96-core (x64)" },
    macos_l: { rate: 0.077, name: "macOS 12-core (x64)" },
    linux_2_core_arm: { rate: 5e-3, name: "Linux 2-core (arm64)" },
    linux_4_core_arm: { rate: 8e-3, name: "Linux 4-core (arm64)" },
    linux_8_core_arm: { rate: 0.014, name: "Linux 8-core (arm64)" },
    linux_16_core_arm: { rate: 0.026, name: "Linux 16-core (arm64)" },
    linux_32_core_arm: { rate: 0.05, name: "Linux 32-core (arm64)" },
    linux_64_core_arm: { rate: 0.098, name: "Linux 64-core (arm64)" },
    windows_2_core_arm: { rate: 8e-3, name: "Windows 2-core (arm64)" },
    windows_4_core_arm: { rate: 0.014, name: "Windows 4-core (arm64)" },
    windows_8_core_arm: { rate: 0.026, name: "Windows 8-core (arm64)" },
    windows_16_core_arm: { rate: 0.05, name: "Windows 16-core (arm64)" },
    windows_32_core_arm: { rate: 0.098, name: "Windows 32-core (arm64)" },
    windows_64_core_arm: { rate: 0.194, name: "Windows 64-core (arm64)" },
    macos_xl: { rate: 0.102, name: "macOS 5-core (M2 Pro, arm64)" },
    linux_4_core_gpu: { rate: 0.052, name: "Linux 4-core GPU" },
    windows_4_core_gpu: { rate: 0.102, name: "Windows 4-core GPU" }
  },
  labelsSource: "https://docs.github.com/en/actions/reference/runners/github-hosted-runners (retrieved 2026-10-27). Larger-runner labels are chosen per organization; map them in the config file runner_map.",
  labels: {
    "ubuntu-slim": "actions_linux_slim",
    "ubuntu-latest": "actions_linux",
    "ubuntu-26.04": "actions_linux",
    "ubuntu-24.04": "actions_linux",
    "ubuntu-22.04": "actions_linux",
    "ubuntu-26.04-arm": "actions_linux_arm",
    "ubuntu-24.04-arm": "actions_linux_arm",
    "ubuntu-22.04-arm": "actions_linux_arm",
    "windows-latest": "actions_windows",
    "windows-2025": "actions_windows",
    "windows-2022": "actions_windows",
    "windows-2025-vs2026": "actions_windows",
    "windows-11-arm": "actions_windows_arm",
    "windows-11-vs2026-arm": "actions_windows_arm",
    "macos-latest": "actions_macos",
    "macos-26": "actions_macos",
    "macos-15": "actions_macos",
    "macos-14": "actions_macos",
    "macos-26-intel": "actions_macos",
    "macos-15-intel": "actions_macos",
    "xcode-27": "actions_macos"
  },
  labelsUnverified: {
    $comment: "Larger macOS labels as GitHub has historically named them; not on the reference page checked 2026-10-27.",
    "macos-latest-large": "macos_l",
    "macos-15-large": "macos_l",
    "macos-14-large": "macos_l",
    "macos-latest-xlarge": "macos_xl",
    "macos-15-xlarge": "macos_xl",
    "macos-14-xlarge": "macos_xl"
  }
};

// ../tollbook/src/prices/gitlab-compute.json
var gitlab_compute_default = {
  $comment: "GitLab.com hosted (instance) runners. GitLab counts compute minutes, not dollars: a job uses (duration in seconds / 60) x the cost factor of its machine type, not rounded. Dollars here are those compute minutes at GitLab's add-on price, which you pay only once the top-level group's monthly quota is used up.",
  platform: "gitlab",
  unit: "compute minutes",
  source: "https://docs.gitlab.com/ci/pipelines/compute_minutes/",
  priceSource: "https://about.gitlab.com/pricing/",
  retrieved: "2026-11-29",
  effective: "2026-11-29",
  currency: "USD",
  rounding: "per job, job duration in seconds / 60 x the cost factor, not rounded",
  footnote: "Compute minutes = job duration x the machine type's cost factor (GitLab.com hosted runners; small Linux 1, medium 2, large 3, xlarge 6, 2xlarge 12, GPU 7, macOS M1 6, M2 Pro 12, Windows 1). Dollars are those minutes at GitLab's add-on price of $10 per 1,000 compute minutes (about.gitlab.com/pricing, retrieved 2026-11-29); you pay it only after the top-level group's monthly quota (400 Free, 10,000 Premium, 50,000 Ultimate) is used up, so this is what the MR would cost at the margin, not your bill. Your own runners (project, group, self-managed) use no compute minutes and count $0. Projects in the GitLab OSS program get a 0.5 factor; not applied here.",
  selfHosted: {
    rate: 0,
    note: "Project, group and self-managed instance runners use no GitLab.com compute minutes: counted at $0 (job minutes shown). Map a runner tag to a USD/min rate in runner_map to price your own machines."
  },
  includedMinutes: "Not deducted: 400 (Free), 10,000 (Premium), 50,000 (Ultimate) compute minutes per top-level group per month.",
  skus: {
    gitlab_linux_small: { rate: 0.01, factor: 1, name: "Linux x86-64 small (cost factor 1)" },
    gitlab_linux_medium: { rate: 0.01, factor: 2, name: "Linux x86-64 medium (cost factor 2)" },
    gitlab_linux_large: { rate: 0.01, factor: 3, name: "Linux x86-64 large (cost factor 3)" },
    gitlab_linux_xlarge: { rate: 0.01, factor: 6, name: "Linux x86-64 xlarge (cost factor 6)" },
    gitlab_linux_2xlarge: { rate: 0.01, factor: 12, name: "Linux x86-64 2xlarge (cost factor 12)" },
    gitlab_linux_gpu_medium: { rate: 0.01, factor: 7, name: "Linux x86-64 GPU standard (cost factor 7)" },
    gitlab_arm_small: { rate: 0.01, factor: 1, name: "Linux Arm64 small (cost factor 1)" },
    gitlab_arm_medium: { rate: 0.01, factor: 2, name: "Linux Arm64 medium (cost factor 2)" },
    gitlab_arm_large: { rate: 0.01, factor: 3, name: "Linux Arm64 large (cost factor 3)" },
    gitlab_macos_m1_medium: { rate: 0.01, factor: 6, name: "macOS M1 medium (cost factor 6, beta)" },
    gitlab_macos_m2pro_large: { rate: 0.01, factor: 12, name: "macOS M2 Pro large (cost factor 12, beta)" },
    gitlab_windows_medium: { rate: 0.01, factor: 1, name: "Windows medium (cost factor 1, beta)" }
  },
  labelsSource: "GitLab.com hosted runner tags (docs.gitlab.com/ci/runners/hosted_runners/). A job on an instance runner with none of these tags runs on Linux small. The runner's description names its machine type too (k8s.saas-linux-small-amd64.runners-manager.gitlab.com).",
  labels: {
    "saas-linux-small-amd64": "gitlab_linux_small",
    "saas-linux-medium-amd64": "gitlab_linux_medium",
    "saas-linux-large-amd64": "gitlab_linux_large",
    "saas-linux-xlarge-amd64": "gitlab_linux_xlarge",
    "saas-linux-2xlarge-amd64": "gitlab_linux_2xlarge",
    "saas-linux-medium-amd64-gpu-standard": "gitlab_linux_gpu_medium",
    "saas-linux-small-arm64": "gitlab_arm_small",
    "saas-linux-medium-arm64": "gitlab_arm_medium",
    "saas-linux-large-arm64": "gitlab_arm_large",
    "saas-macos-medium-m1": "gitlab_macos_m1_medium",
    "saas-macos-large-m2pro": "gitlab_macos_m2pro_large",
    "saas-windows-medium-amd64": "gitlab_windows_medium"
  }
};

// ../tollbook/src/prices.ts
var DEFAULT_PRICES = github_actions_default;
var GITLAB_PRICES = gitlab_compute_default;
var BITBUCKET_PRICES = bitbucket_pipelines_default;
function pricesFor(platform = "github") {
  return platform === "gitlab" ? GITLAB_PRICES : platform === "bitbucket" ? BITBUCKET_PRICES : DEFAULT_PRICES;
}
function loadPriceTable(path, platform = "github") {
  if (!path) return pricesFor(platform);
  const t = JSON.parse(readFileSync2(path, "utf8"));
  if (!t.skus || !t.labels) throw new Error(`${path}: price table needs "skus" and "labels"`);
  return t;
}
var toMicros = (usd2) => Math.round(usd2 * 1e6);
var OWN_RUNNER = "own-runner";
function priceRunner(job, ctx) {
  const labels = job.labels ?? [];
  const selfHosted = (label) => ({
    kind: "self-hosted",
    label,
    microsPerMinute: toMicros(ctx.table.selfHosted?.rate ?? 0),
    free: false
  });
  const fromSku = (sku, label) => {
    const p = ctx.table.skus[sku];
    if (!p) return void 0;
    const free = ctx.isPublic && Boolean(p.standard);
    return { kind: "hosted", sku, label, microsPerMinute: free ? 0 : toMicros(p.rate), free };
  };
  if (labels.some((l) => l.toLowerCase() === "self-hosted")) return selfHosted("self-hosted");
  for (const label of labels) {
    const mapped = ctx.runnerMap[label];
    if (mapped === void 0) continue;
    if (typeof mapped === "number") return { kind: "custom", label, microsPerMinute: toMicros(mapped), free: false };
    if (mapped === "self-hosted") return selfHosted(label);
    const p = fromSku(mapped, label);
    if (p) return p;
  }
  for (const label of labels) {
    const verified = ctx.table.labels[label];
    const unverified = verified ? void 0 : ctx.table.labelsUnverified?.[label];
    const sku = verified ?? unverified;
    if (sku) {
      const p = fromSku(sku, label);
      if (p) return unverified ? { ...p, unverified: true } : p;
    }
  }
  if (labels.includes(OWN_RUNNER)) return selfHosted(OWN_RUNNER);
  return { kind: "unknown", label: labels.join(","), microsPerMinute: 0, free: false };
}

// ../tollbook/src/cost.ts
var workflowName = (run3) => run3.name ?? run3.path ?? `workflow ${run3.workflow_id}`;
function billableMinutes(job) {
  if (!job.started_at || !job.completed_at) return 0;
  const ms = Date.parse(job.completed_at) - Date.parse(job.started_at);
  return ms > 0 ? Math.ceil(ms / 6e4) : 0;
}
function costJobs(input, pricing) {
  const { run: run3 } = input;
  const wf = workflowName(run3);
  const seen = /* @__PURE__ */ new Set();
  const seenTiming = /* @__PURE__ */ new Set();
  const jobs = [];
  for (const j of [...input.jobs].sort((a, b) => a.run_attempt - b.run_attempt || a.id - b.id)) {
    if (seen.has(j.id)) continue;
    seen.add(j.id);
    const timing = j.started_at && j.completed_at ? `${j.name}|${j.started_at}|${j.completed_at}` : void 0;
    if (timing && seenTiming.has(timing)) continue;
    if (timing) seenTiming.add(timing);
    jobs.push(j);
  }
  const latestAttemptByName = /* @__PURE__ */ new Map();
  for (const j of jobs) latestAttemptByName.set(j.name, Math.max(latestAttemptByName.get(j.name) ?? 0, j.run_attempt));
  return jobs.map((j) => {
    const runner = priceRunner(j, pricing);
    const completed = j.status === "completed";
    const minutes2 = completed ? j.minutes_override ?? billableMinutes(j) : 0;
    let bucket;
    if (!completed) bucket = "in-progress";
    else if (j.run_attempt < (latestAttemptByName.get(j.name) ?? j.run_attempt) && minutes2 > 0) bucket = "rerun";
    else if (j.conclusion === "skipped" || minutes2 === 0) bucket = j.conclusion === "cancelled" ? "cancelled" : "skipped";
    else if (j.conclusion === "cancelled") bucket = "cancelled";
    else if (j.conclusion === "failure" || j.conclusion === "timed_out") bucket = "failed";
    else bucket = "useful";
    return {
      jobId: j.id,
      runId: j.run_id,
      runAttempt: j.run_attempt,
      workflow: j.workflow_name ?? wf,
      name: j.name,
      conclusion: j.conclusion,
      bucket,
      minutes: minutes2,
      micros: Math.round(minutes2 * runner.microsPerMinute),
      runner
    };
  });
}
var emptyBuckets = () => ({
  useful: { minutes: 0, micros: 0, jobs: 0 },
  failed: { minutes: 0, micros: 0, jobs: 0 },
  rerun: { minutes: 0, micros: 0, jobs: 0 },
  cancelled: { minutes: 0, micros: 0, jobs: 0 },
  skipped: { minutes: 0, micros: 0, jobs: 0 },
  "in-progress": { minutes: 0, micros: 0, jobs: 0 }
});
var runnerLabel = (r) => r.kind === "hosted" ? `${r.sku}${r.free ? " (free: public repo)" : ""}` : r.kind === "unknown" ? `unpriced (${r.label || "no labels"})` : r.kind;
function summarize(inputs, pricing, ignoreWorkflows = []) {
  const s = {
    totalMicros: 0,
    minutes: 0,
    byBucket: emptyBuckets(),
    runs: 0,
    rerunRuns: 0,
    cancelledRuns: 0,
    jobs: [],
    bySku: [],
    warnings: [],
    hostedMinutes: 0,
    ownMinutes: 0
  };
  const lines = /* @__PURE__ */ new Map();
  const skus = /* @__PURE__ */ new Map();
  const unknownLabels = /* @__PURE__ */ new Set();
  const unverifiedLabels = /* @__PURE__ */ new Set();
  for (const input of inputs) {
    if (isIgnored(input.run, ignoreWorkflows)) continue;
    s.runs++;
    if (input.run.run_attempt > 1) s.rerunRuns++;
    if (input.run.conclusion === "cancelled") s.cancelledRuns++;
    for (const j of costJobs(input, pricing)) {
      const b = s.byBucket[j.bucket];
      b.minutes += j.minutes;
      b.micros += j.micros;
      b.jobs++;
      s.minutes += j.minutes;
      s.totalMicros += j.micros;
      if (j.runner.kind === "hosted") s.hostedMinutes += j.minutes;
      else s.ownMinutes += j.minutes;
      if (j.runner.kind === "unknown" && j.minutes > 0) unknownLabels.add(j.runner.label || "(none)");
      if (j.runner.unverified && j.minutes > 0) unverifiedLabels.add(`${j.runner.label} -> ${j.runner.sku}`);
      const k = `${j.workflow}\0${j.name}`;
      const line = lines.get(k) ?? { workflow: j.workflow, job: j.name, executions: 0, minutes: 0, micros: 0, wasteMicros: 0, runner: runnerLabel(j.runner) };
      if (j.bucket !== "skipped" && j.bucket !== "in-progress") line.executions++;
      line.minutes += j.minutes;
      line.micros += j.micros;
      if (j.bucket === "rerun" || j.bucket === "cancelled") line.wasteMicros += j.micros;
      lines.set(k, line);
      const skuKey = j.runner.sku ?? j.runner.kind;
      const sk = skus.get(skuKey) ?? { sku: skuKey, minutes: 0, micros: 0 };
      sk.minutes += j.minutes;
      sk.micros += j.micros;
      skus.set(skuKey, sk);
    }
  }
  s.jobs = [...lines.values()].sort((a, b) => b.micros - a.micros || b.minutes - a.minutes);
  s.bySku = [...skus.values()].filter((x) => x.minutes > 0).sort((a, b) => b.micros - a.micros);
  if (unknownLabels.size) {
    s.warnings.push(`Unpriced runner labels (counted $0; map them in runner_map): ${[...unknownLabels].sort().join("; ")}`);
  }
  if (unverifiedLabels.size) {
    s.warnings.push(
      `Priced from an unverified label mapping (not on GitHub's runner reference page when the table was checked; confirm it in runner_map): ${[...unverifiedLabels].sort().join("; ")}`
    );
  }
  if (s.byBucket["in-progress"].jobs) {
    s.warnings.push(`${s.byBucket["in-progress"].jobs} job(s) still running are not included yet.`);
  }
  return s;
}
function cacheInfo(ref, caches) {
  const last = caches.map((c) => c.last_accessed_at).filter(Boolean).sort().at(-1) ?? null;
  return { ref, entries: caches.length, bytes: caches.reduce((a, c) => a + (c.size_in_bytes ?? 0), 0), lastAccessedAt: last, hitRateAvailable: false };
}
function prsForUnlinkedRuns(runs, pulls) {
  const out = /* @__PURE__ */ new Map();
  for (const run3 of runs) {
    if (run3.pull_requests?.length || !run3.event.startsWith("pull_request") || run3.event === "pull_request_target" || !run3.head_branch) continue;
    const repo = run3.head_repository?.full_name;
    const match = pulls.filter((p) => p.head.ref === run3.head_branch && (!repo || !p.head.repo || p.head.repo.full_name === repo)).filter((p) => !p.created_at || p.created_at <= run3.created_at).sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))[0];
    if (match) out.set(run3.id, match.number);
  }
  return out;
}
function weekly(inputs, pricing, since, until, ignoreWorkflows = [], prByRun = /* @__PURE__ */ new Map()) {
  const kept = inputs.filter((i) => !isIgnored(i.run, ignoreWorkflows));
  const totals = summarize(kept, pricing);
  const wfs = /* @__PURE__ */ new Map();
  const prs = /* @__PURE__ */ new Map();
  for (const input of kept) {
    const name = workflowName(input.run);
    const w = wfs.get(name) ?? { workflow: name, runs: 0, minutes: 0, micros: 0, rerunMicros: 0, cancelledMicros: 0 };
    w.runs++;
    let runMicros = 0;
    for (const j of costJobs(input, pricing)) {
      w.minutes += j.minutes;
      w.micros += j.micros;
      runMicros += j.micros;
      if (j.bucket === "rerun") w.rerunMicros += j.micros;
      if (j.bucket === "cancelled") w.cancelledMicros += j.micros;
    }
    wfs.set(name, w);
    const linked = input.run.pull_requests?.length ? input.run.pull_requests : prByRun.has(input.run.id) ? [{ number: prByRun.get(input.run.id) }] : [];
    for (const pr of linked) {
      const p = prs.get(pr.number) ?? { number: pr.number, micros: 0, runs: 0 };
      p.micros += runMicros;
      p.runs++;
      prs.set(pr.number, p);
    }
  }
  return {
    since,
    until,
    totals,
    workflows: [...wfs.values()].sort((a, b) => b.micros - a.micros || b.minutes - a.minutes),
    prs: [...prs.values()].sort((a, b) => b.micros - a.micros)
  };
}

// ../tollbook/src/sticky.ts
var DEFAULT_COMMENT_AUTHOR = "github-actions[bot]";
function findSticky(comments, marker, author) {
  const me = author.toLowerCase();
  return comments.find((c) => c.user?.login?.toLowerCase() === me && typeof c.body === "string" && c.body.startsWith(marker));
}
async function resolveCommentAuthor(gh, override) {
  if (override?.trim()) return override.trim();
  try {
    const login = (await gh.getAuthenticatedUser())?.login;
    if (typeof login === "string" && login) return login;
  } catch {
  }
  return DEFAULT_COMMENT_AUTHOR;
}

// ../tollbook/src/ops.ts
async function collectJobs(gh, runs) {
  const out = [];
  for (const run3 of runs) out.push({ run: run3, jobs: await gh.listJobs(run3.id) });
  return out;
}
async function prCost(gh, prNumber, config, table, budgetUsd) {
  const pr = await gh.getPull(prNumber);
  const pricing = { table, runnerMap: config.runnerMap, isPublic: !pr.base.repo.private };
  const runs = await gh.listRunsForPull(pr, config.maxRuns);
  const inputs = await collectJobs(gh, runs);
  const summary = summarize(inputs, pricing, config.ignoreWorkflows);
  try {
    summary.cache = cacheInfo(`refs/pull/${prNumber}/merge`, await gh.listCaches(`refs/pull/${prNumber}/merge`));
  } catch (e) {
    summary.warnings.push(`Cache info unavailable: ${e.message.split("\n")[0]}`);
  }
  const budget = budgetUsd ?? config.budgetUsd;
  return { pr, summary, overBudget: budget !== void 0 && summary.totalMicros > Math.round(budget * 1e6) };
}
async function upsertStickyComment(gh, prNumber, body, author) {
  if (!body.startsWith(BRAND.commentMarker)) throw new Error("sticky comment body must start with the marker");
  const comments = await gh.listIssueComments(prNumber);
  const existing = findSticky(comments, BRAND.commentMarker, author);
  if (existing) {
    await gh.updateIssueComment(existing.id, body);
    return { id: existing.id, created: false };
  }
  const c = await gh.createIssueComment(prNumber, body);
  return { id: c.id, created: true };
}
async function weeklyReport(gh, config, table, opts) {
  const sinceDate = new Date(opts.now.getTime() - opts.days * 864e5).toISOString().slice(0, 10);
  const runs = await gh.listRunsCreatedSince(sinceDate, config.maxRuns);
  const inputs = await collectJobs(gh, runs);
  const pricing = { table, runnerMap: config.runnerMap, isPublic: opts.isPublic };
  let prByRun = /* @__PURE__ */ new Map();
  let warning;
  if (runs.some((r) => !r.pull_requests?.length && r.event.startsWith("pull_request") && r.event !== "pull_request_target")) {
    try {
      prByRun = prsForUnlinkedRuns(runs, await gh.listPullsUpdatedSince(sinceDate, 1e3));
    } catch (e) {
      warning = `PRs of merged or deleted branches not listed (could not read pull requests: ${oneLine(e.message).slice(0, 200)})`;
    }
  }
  const w = weekly(inputs, pricing, sinceDate, opts.now.toISOString().slice(0, 10), config.ignoreWorkflows, prByRun);
  if (warning) w.totals.warnings.push(warning);
  return w;
}
function billingByRepo(items) {
  const m = /* @__PURE__ */ new Map();
  for (const i of items) {
    if (i.product.toLowerCase() !== "actions") continue;
    if (i.unitType && !/minute/i.test(i.unitType)) continue;
    const repo = i.repositoryName || "(no repository)";
    const l = m.get(repo) ?? { repository: repo, quantity: 0, grossAmount: 0, netAmount: 0 };
    l.quantity += i.quantity;
    l.grossAmount += i.grossAmount;
    l.netAmount += i.netAmount;
    m.set(repo, l);
  }
  return [...m.values()].sort((a, b) => b.grossAmount - a.grossAmount);
}
async function netEstimate(gh, grossMicros, now) {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  const items = await gh.ownerBillingUsage({ year, month });
  const full = `${gh.owner}/${gh.repo}`.toLowerCase();
  const mine = billingByRepo(items).filter((l) => [full, gh.repo.toLowerCase()].includes(l.repository.toLowerCase()));
  const gross = mine.reduce((a, l) => a + l.grossAmount, 0);
  const net = mine.reduce((a, l) => a + l.netAmount, 0);
  const label = `${year}-${String(month).padStart(2, "0")}`;
  if (!(gross > 0)) throw new Error(`no billed Actions minutes for ${full} in ${label} in the billing usage report`);
  const factor = Math.min(1, Math.max(0, net / gross));
  return { factor, month: label, micros: Math.round(grossMicros * factor) };
}
async function addNet(gh, summary, now) {
  try {
    summary.net = await netEstimate(gh, summary.totalMicros, now);
  } catch (e) {
    summary.warnings.push(
      `Net cost unavailable (${oneLine(e.message).slice(0, 200)}); showing list price only. --net reads the billing usage report, which needs an org owner / billing manager token (GITHUB_TOKEN cannot).`
    );
  }
}

// ../tollbook/src/ci.ts
function numberAttempts(jobs, order = (a, b) => a.id - b.id) {
  const seen = /* @__PURE__ */ new Map();
  for (const j of [...jobs].sort(order)) {
    const n = (seen.get(j.name) ?? 0) + 1;
    seen.set(j.name, n);
    j.run_attempt = n;
  }
  return jobs;
}

// ../tollbook/src/bitbucket.ts
var RESULT = { SUCCESSFUL: "success", FAILED: "failure", ERROR: "failure", STOPPED: "cancelled", EXPIRED: "cancelled", NOT_RUN: "skipped", SKIPPED: "skipped" };
function selectorName(p) {
  const s = p.target?.selector;
  if (!s?.type || s.type === "default") return "default";
  const kind = s.type === "pull-requests" || s.type === "pullrequests" ? "pull-requests" : s.type;
  return s.pattern ? `${kind}: ${s.pattern}` : kind;
}
var runId = (p) => p.build_number * 1e3 + (p.run_number ?? 1);
var SIZES = [1, 2, 4, 8, 16, 24, 32];
function toStep(s, id, pipelineRun, workflow, table) {
  const done = s.state?.name === "COMPLETED";
  const result = s.state?.result?.name ?? "";
  const duration = s.duration_in_seconds ?? 0;
  const used = s.build_seconds_used ?? 0;
  let labels;
  let minutes2;
  if (used > 0 || duration === 0) {
    const ratio = duration >= 10 ? used / duration : 1;
    const size = SIZES.reduce((best, x) => Math.abs(x - ratio) < Math.abs(best - ratio) ? x : best, 1);
    labels = [table.labels[`${size}x`] ? `${size}x` : "1x"];
    minutes2 = used / 60;
  } else {
    labels = [OWN_RUNNER];
    minutes2 = duration / 60;
  }
  return {
    id,
    run_id: pipelineRun,
    run_attempt: s.run_number ?? 1,
    name: s.name ?? "step",
    workflow_name: workflow,
    status: done ? "completed" : "in_progress",
    conclusion: done ? RESULT[result] ?? "failure" : null,
    started_at: s.started_on ?? null,
    completed_at: s.completed_on ?? null,
    labels,
    minutes_override: done ? minutes2 : 0
  };
}
var BitbucketCi = class {
  constructor(path, env, fetchFn, api, table) {
    this.path = path;
    this.fetchFn = fetchFn;
    this.api = api;
    this.table = table;
    this.headers = authHeaders("bitbucket", env);
    this.selfStep = env.BITBUCKET_STEP_UUID || void 0;
    const [ws, name] = path.split("/");
    this.repo = `${api}/repositories/${encodeURIComponent(ws ?? "")}/${encodeURIComponent(name ?? "")}`;
  }
  path;
  fetchFn;
  api;
  table;
  platform = "bitbucket";
  headers;
  repo;
  stepId = 1;
  /** The cost step itself (BITBUCKET_STEP_UUID): still running while it counts, so left out. */
  selfStep;
  get(url) {
    return requestJson(this.fetchFn, url, { headers: this.headers, redirect: "error" });
  }
  send(method, url, body) {
    return requestJson(this.fetchFn, url, { method, headers: this.headers, body, redirect: "error" });
  }
  /** Follows `next` links, but only ones on this repository's API path (a page never sends the token elsewhere). */
  async pages(first, max, stop) {
    const out = [];
    let url = first;
    for (let i = 0; url && out.length < max && i < 1e3; i++) {
      const res = await this.get(url) ?? {};
      const items = res.values ?? [];
      out.push(...items);
      if (stop?.(items)) break;
      url = res.next && res.next.startsWith(`${this.repo}/`) ? res.next : void 0;
    }
    return out.slice(0, max);
  }
  async getChange(id) {
    const pr = await this.get(`${this.repo}/pullrequests/${id}`);
    return { number: pr.id, sourceBranch: pr.source?.branch?.name ?? "", createdAt: pr.created_on };
  }
  async findOpenChange(branch) {
    const q = `source.branch.name = ${JSON.stringify(branch)} AND source.repository.full_name = ${JSON.stringify(this.path)} AND state = "OPEN"`;
    const res = await this.get(`${this.repo}/pullrequests${qs({ q, sort: "-created_on", pagelen: 5 })}`);
    return (res?.values ?? []).find((p) => p.source?.branch?.name === branch && this.ours(p))?.id;
  }
  /** A PR from this repository, not from a fork with a branch of the same name. */
  ours(p) {
    return p.source?.repository?.full_name?.toLowerCase() === this.path.toLowerCase();
  }
  async steps(p) {
    const workflow = selectorName(p);
    const steps = (await this.pages(`${this.repo}/pipelines/${encodeURIComponent(p.uuid)}/steps/${qs({ pagelen: 100 })}`, 1e4)).filter((s) => s.uuid !== this.selfStep);
    const jobs = steps.map((s) => toStep(s, this.stepId++, runId(p), workflow, this.table));
    if (!steps.some((s) => (s.run_number ?? 1) > 1)) numberAttempts(jobs, (a, b) => (a.started_at ?? "").localeCompare(b.started_at ?? "") || a.id - b.id);
    return jobs;
  }
  toRun(p, pr) {
    const done = p.state?.name === "COMPLETED";
    return {
      id: runId(p),
      name: selectorName(p),
      workflow_id: 0,
      run_attempt: p.run_number ?? 1,
      event: p.target?.type === "pipeline_pullrequest_target" ? "pull_request" : (p.trigger?.name ?? "push").toLowerCase(),
      status: done ? "completed" : "in_progress",
      conclusion: done ? RESULT[p.state?.result?.name ?? ""] ?? "failure" : null,
      head_branch: p.target?.ref_name ?? p.target?.source ?? null,
      head_sha: p.target?.commit?.hash ?? "",
      created_at: p.created_on ?? "",
      updated_at: p.completed_on ?? p.created_on ?? "",
      pull_requests: pr !== void 0 ? [{ number: pr }] : []
    };
  }
  /**
   * The PR's pipelines: pull-request pipelines of this PR, and branch pipelines of its source
   * branch created after the PR was opened (Bitbucket does not link those to the PR).
   */
  async changeRuns(change, max) {
    const list = await this.pages(`${this.repo}/pipelines/${qs({ "target.branch": change.sourceBranch, sort: "-created_on", pagelen: 100 })}`, max);
    const mine = list.filter((p) => {
      if (p.target?.pullrequest?.id !== void 0) return p.target.pullrequest.id === change.number;
      return p.target?.ref_type === "branch" && p.target.ref_name === change.sourceBranch && (!change.createdAt || !p.created_on || p.created_on >= change.createdAt);
    });
    const inputs = [];
    for (const p of mine) inputs.push({ run: this.toRun(p, change.number), jobs: await this.steps(p) });
    return { inputs, warnings: [] };
  }
  async weeklyRuns(sinceDate, max) {
    const since = `${sinceDate}T00:00:00`;
    const all = await this.pages(`${this.repo}/pipelines/${qs({ sort: "-created_on", pagelen: 100 })}`, max, (page) => page.some((p) => (p.created_on ?? "") < since));
    const pipelines = all.filter((p) => (p.created_on ?? "") >= since);
    const warnings = [];
    const prByRun = /* @__PURE__ */ new Map();
    let pulls = [];
    if (pipelines.some((p) => p.target?.pullrequest?.id === void 0 && p.target?.ref_type === "branch")) {
      try {
        const q = `updated_on >= ${sinceDate}T00:00:00+00:00`;
        pulls = (await this.pages(`${this.repo}/pullrequests${qs({ q, pagelen: 50 })}&state=OPEN&state=MERGED&state=DECLINED&state=SUPERSEDED`, 1e3)).filter((x) => this.ours(x));
      } catch (e) {
        warnings.push(`Branch pipelines not matched to pull requests (could not list pull requests: ${e.message.split("\n")[0]?.slice(0, 200)})`);
      }
    }
    const inputs = [];
    for (const p of pipelines) {
      let pr = p.target?.pullrequest?.id;
      if (pr === void 0 && p.target?.ref_type === "branch" && p.target.selector?.type !== "custom") {
        pr = pulls.filter((x) => x.source?.branch?.name === p.target?.ref_name && (!x.created_on || !p.created_on || x.created_on <= p.created_on)).sort((a, b) => (b.created_on ?? "").localeCompare(a.created_on ?? ""))[0]?.id;
      }
      if (pr !== void 0) prByRun.set(runId(p), pr);
      inputs.push({ run: this.toRun(p, pr), jobs: await this.steps(p) });
    }
    return { inputs, prByRun, warnings };
  }
  async whoAmI() {
    try {
      return (await this.get(`${this.api}/user`))?.uuid || void 0;
    } catch {
      return void 0;
    }
  }
  async listComments(id) {
    const list = await this.pages(`${this.repo}/pullrequests/${id}/comments${qs({ pagelen: 100 })}`, 5e3);
    return list.filter((c) => !c.deleted).map((c) => ({ id: c.id, body: c.content?.raw ?? "", author: c.user?.uuid ?? "" }));
  }
  async createComment(id, body) {
    const c = await this.send("POST", `${this.repo}/pullrequests/${id}/comments`, { content: { raw: body } });
    return { id: c.id };
  }
  async updateComment(id, commentId, body) {
    await this.send("PUT", `${this.repo}/pullrequests/${id}/comments/${commentId}`, { content: { raw: body } });
  }
  /** Only when the repository's issue tracker is on; it is off by default on Bitbucket. */
  async createIssue(title, body) {
    const repo = await this.get(this.repo);
    if (!repo?.has_issues) return { skipped: "the issue tracker of this repository is off (Repository settings > Issue tracker), so no issue was opened" };
    const i = await this.send("POST", `${this.repo}/issues`, { title, content: { raw: body }, kind: "task" });
    return { url: i.links?.html?.href ?? "" };
  }
};

// ../tollbook/src/gitlab.ts
function pipelineName(p) {
  if (p.name) return p.name;
  const by = {
    push: "branch pipeline",
    merge_request_event: "MR pipeline",
    schedule: "scheduled pipeline",
    web: "pipeline run from the UI",
    api: "pipeline run from the API",
    trigger: "triggered pipeline",
    parent_pipeline: "child pipeline",
    pipeline: "multi-project pipeline",
    external_pull_request_event: "external PR pipeline"
  };
  return by[p.source ?? ""] ?? `${p.source ?? "other"} pipeline`;
}
var MR_REF = /^refs\/merge-requests\/(\d+)\/(?:head|merge|train)$/;
var FINISHED = { success: "success", failed: "failure", canceled: "cancelled", skipped: "skipped", manual: "skipped" };
function toJob(j, pipelineId, workflow, table, gitlabCom) {
  const finished = FINISHED[j.status];
  const instance = gitlabCom && Boolean(j.runner && (j.runner.runner_type === "instance_type" || j.runner.is_shared));
  const tags = j.tag_list ?? [];
  let labels;
  let minutes2 = (j.duration ?? 0) > 0 ? j.duration / 60 : 0;
  if (instance) {
    const fromTag = tags.find((t) => table.labels[t]);
    const fromRunner = /(saas-[a-z0-9-]+?)\.runners-manager/.exec(j.runner?.description ?? "")?.[1];
    const machine = fromTag ?? (fromRunner && table.labels[fromRunner] ? fromRunner : "saas-linux-small-amd64");
    const factor = table.skus[table.labels[machine] ?? ""]?.factor ?? 1;
    labels = [machine, ...tags.filter((t) => t !== machine)];
    minutes2 *= factor;
  } else {
    labels = [...tags, OWN_RUNNER];
  }
  return {
    id: j.id,
    run_id: pipelineId,
    run_attempt: 1,
    name: j.name,
    workflow_name: workflow,
    status: finished ? "completed" : "in_progress",
    conclusion: finished ?? null,
    created_at: j.created_at,
    started_at: j.started_at ?? null,
    completed_at: j.finished_at ?? null,
    labels,
    runner_name: j.runner?.description ?? null,
    minutes_override: finished ? minutes2 : 0
  };
}
var GitLabCi = class {
  constructor(path, env, fetchFn, api, table) {
    this.path = path;
    this.fetchFn = fetchFn;
    this.api = api;
    this.table = table;
    this.headers = authHeaders("gitlab", env);
    this.selfJob = env.GITLAB_CI === "true" && env.CI_JOB_ID ? Number(env.CI_JOB_ID) : void 0;
    this.project = `${api}/projects/${encodeURIComponent(path)}`;
    this.gitlabCom = api === HOST_API.gitlab;
  }
  path;
  fetchFn;
  api;
  table;
  platform = "gitlab";
  headers;
  project;
  gitlabCom;
  /** The cost job itself (CI_JOB_ID): still running while it counts, so left out rather than reported as running. */
  selfJob;
  get(url) {
    return requestJson(this.fetchFn, url, { headers: this.headers, redirect: "error" });
  }
  send(method, url, body) {
    return requestJson(this.fetchFn, url, { method, headers: this.headers, body, redirect: "error" });
  }
  async pages(path, params, max, stop) {
    const out = [];
    for (let page = 1; out.length < max; page++) {
      const items = await this.get(`${this.project}${path}${qs({ ...params, per_page: 100, page })}`) ?? [];
      out.push(...items);
      if (items.length < 100 || stop?.(items)) break;
    }
    return out.slice(0, max);
  }
  async getChange(iid) {
    const mr = await this.get(`${this.project}/merge_requests/${iid}`);
    return { number: mr.iid, sourceBranch: mr.source_branch, createdAt: mr.created_at };
  }
  async findOpenChange(branch) {
    const [id, list] = await Promise.all([this.projectId(), this.get(`${this.project}/merge_requests${qs({ source_branch: branch, state: "opened", order_by: "created_at", sort: "desc", per_page: 20 })}`)]);
    return (list ?? []).find((m) => m.source_branch === branch && id !== void 0 && m.source_project_id === id)?.iid;
  }
  /** The pipeline's jobs, retried ones included, and the jobs of its child pipelines (same project, 3 levels). */
  async pipelineJobs(p, depth = 0) {
    const name = pipelineName(p);
    const jobs = (await this.pages(`/pipelines/${p.id}/jobs`, { include_retried: "true" }, 1e4)).filter((j) => j.id !== this.selfJob).map((j) => toJob(j, p.id, name, this.table, this.gitlabCom));
    numberAttempts(jobs);
    if (depth >= 3) return jobs;
    const bridges = await this.pages(`/pipelines/${p.id}/bridges`, {}, 1e3);
    for (const b of bridges) {
      const child = b.downstream_pipeline;
      if (!child || child.project_id !== void 0 && String(child.project_id) !== String(await this.projectId())) continue;
      const cp = await this.get(`${this.project}/pipelines/${child.id}`);
      for (const j of await this.pipelineJobs({ ...cp, name: cp.name ?? `${name} (child)` }, depth + 1)) jobs.push({ ...j, run_id: p.id });
    }
    return jobs;
  }
  pid;
  projectId() {
    this.pid ??= this.get(this.project).then((x) => x?.id, () => void 0);
    return this.pid;
  }
  toRun(p, mr) {
    const status = p.status ?? "";
    const done = ["success", "failed", "canceled", "skipped"].includes(status);
    return {
      id: p.id,
      name: pipelineName(p),
      workflow_id: 0,
      run_attempt: 1,
      event: p.source ?? "unknown",
      status: done ? "completed" : "in_progress",
      conclusion: done ? FINISHED[status] ?? null : null,
      head_branch: p.ref ?? null,
      head_sha: p.sha ?? "",
      created_at: p.created_at ?? "",
      updated_at: p.updated_at ?? "",
      html_url: p.web_url,
      pull_requests: mr !== void 0 ? [{ number: mr }] : []
    };
  }
  async changeRuns(change, max) {
    const pipelines = await this.pages(`/merge_requests/${change.number}/pipelines`, {}, max);
    const inputs = [];
    for (const p of pipelines) inputs.push({ run: this.toRun(p, change.number), jobs: await this.pipelineJobs(p) });
    return { inputs, warnings: [] };
  }
  async weeklyRuns(sinceDate, max) {
    const since = `${sinceDate}T00:00:00Z`;
    const all = await this.pages("/pipelines", { updated_after: since, order_by: "id", sort: "desc" }, max);
    const pipelines = all.filter((p) => (p.created_at ?? since) >= since && p.source !== "parent_pipeline");
    const prByRun = /* @__PURE__ */ new Map();
    const warnings = [];
    const branchRuns = pipelines.filter((p) => !MR_REF.test(p.ref ?? ""));
    let mrs = [];
    if (branchRuns.length) {
      try {
        const id = await this.projectId();
        mrs = (await this.pages("/merge_requests", { state: "all", updated_after: since, order_by: "updated_at", sort: "desc" }, 1e3)).filter((m) => id !== void 0 && m.source_project_id === id);
      } catch (e) {
        warnings.push(`Branch pipelines not matched to merge requests (could not list merge requests: ${e.message.split("\n")[0]?.slice(0, 200)})`);
      }
    }
    const inputs = [];
    for (const p of pipelines) {
      const fromRef = MR_REF.exec(p.ref ?? "")?.[1];
      let mr = fromRef ? Number(fromRef) : void 0;
      if (mr === void 0 && p.source !== "schedule") {
        const match = mrs.filter((m) => m.source_branch === p.ref && (!m.created_at || !p.created_at || m.created_at <= p.created_at)).sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))[0];
        mr = match?.iid;
      }
      if (mr !== void 0) prByRun.set(p.id, mr);
      inputs.push({ run: this.toRun(p, mr), jobs: await this.pipelineJobs(p) });
    }
    return { inputs, prByRun, warnings };
  }
  async whoAmI() {
    try {
      return (await this.get(`${this.api}/user`))?.username || void 0;
    } catch {
      return void 0;
    }
  }
  async listComments(iid) {
    const notes = await this.pages(`/merge_requests/${iid}/notes`, { sort: "asc", order_by: "created_at" }, 5e3);
    return notes.filter((n) => !n.system).map((n) => ({ id: n.id, body: n.body ?? "", author: n.author?.username ?? "" }));
  }
  async createComment(iid, body) {
    const n = await this.send("POST", `${this.project}/merge_requests/${iid}/notes`, { body });
    return { id: n.id };
  }
  async updateComment(iid, id, body) {
    await this.send("PUT", `${this.project}/merge_requests/${iid}/notes/${id}`, { body });
  }
  async createIssue(title, body, label) {
    const i = await this.send("POST", `${this.project}/issues`, { title, description: body, labels: label });
    return { url: i.web_url };
  }
};

// ../tollbook/src/render.ts
function usd(micros) {
  if (micros === 0) return "$0.00";
  if (micros > 0 && micros < 5e3) return "<$0.01";
  return `$${(micros / 1e6).toFixed(2)}`;
}
function bytes(n) {
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v >= 10 ? 0 : 1)} ${units[i]}`;
}
var cell = (s) => mdText(s, 200);
function minutes(n) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
function stickyMarker(platform = "github") {
  if (platform !== "bitbucket") return BRAND.commentMarker;
  const id = /<!--\s*(.*?)\s*-->/.exec(BRAND.commentMarker)?.[1] ?? "tollbook";
  return `[//]: # (${id})`;
}
function words(platform = "github") {
  return platform === "gitlab" ? { pr: "MR", prs: "MRs", ref: "!", run: "pipeline", workflow: "Pipeline", workflows: "pipelines" } : platform === "bitbucket" ? { pr: "PR", prs: "PRs", ref: "#", run: "pipeline", workflow: "Pipeline", workflows: "pipelines" } : { pr: "PR", prs: "PRs", ref: "#", run: "workflow run", workflow: "Workflow", workflows: "workflows" };
}
function platformMinutes(s, t) {
  const own = s.ownMinutes > 0 ? ` + ${minutes(s.ownMinutes)} min on your own runners` : "";
  return `${minutes(s.hostedMinutes)} ${t.unit ?? "minutes"}${own}`;
}
function priceFootnote(t) {
  if (t.footnote) return `${t.footnote} Table retrieved ${t.retrieved}.`;
  return `List prices effective ${t.effective} (source: ${t.source}, retrieved ${t.retrieved}). Per job, rounded up to the minute. Self-hosted runners counted at $${t.selfHosted.rate.toFixed(3)}/min. Plan-included minutes are not deducted.`;
}
function netLine(s) {
  if (!s.net) return [];
  return [
    "",
    `\u2248 **${usd(s.net.micros)} net** of plan-included minutes and discounts (this repo's net/gross ratio ${(s.net.factor * 100).toFixed(0)}% for ${s.net.month} from GitHub's billing usage report; an estimate).`
  ];
}
function prComment(s, o) {
  const waste = s.byBucket.rerun.micros + s.byBucket.cancelled.micros;
  const over = o.budgetUsd !== void 0 && s.totalMicros > Math.round(o.budgetUsd * 1e6);
  const w = words(o.platform);
  const github = (o.platform ?? "github") === "github";
  const lines = [
    stickyMarker(o.platform),
    `### ${BRAND.displayName}: ${usd(s.totalMicros)} for this ${w.pr}`,
    ...netLine(s),
    "",
    github ? `${plural(s.runs, "workflow run")} \xB7 ${s.minutes} billable minutes \xB7 ${s.rerunRuns} rerun${s.rerunRuns === 1 ? "" : "s"} \xB7 ${s.cancelledRuns} cancelled` : `${plural(s.runs, w.run)} \xB7 ${platformMinutes(s, o.table)} \xB7 ${plural(s.byBucket.rerun.jobs, github ? "rerun" : "retried job")} \xB7 ${s.cancelledRuns} cancelled`,
    "",
    `**Waste:** ${usd(waste)} (${github ? "reruns" : "retried jobs"} ${usd(s.byBucket.rerun.micros)} / ${minutes(s.byBucket.rerun.minutes)} min, cancelled ${usd(s.byBucket.cancelled.micros)} / ${minutes(s.byBucket.cancelled.minutes)} min)` + (s.byBucket.failed.micros ? ` \xB7 failed runs ${usd(s.byBucket.failed.micros)}` : "")
  ];
  if (o.budgetUsd !== void 0) {
    lines.push("", over ? `**Over budget:** ${usd(s.totalMicros)} > $${o.budgetUsd.toFixed(2)}` : `Budget: $${o.budgetUsd.toFixed(2)} (within)`);
    lines.push(
      "",
      `<sub>Budget checked against list price${o.checkedAt ? ` at ${o.checkedAt.toISOString().slice(0, 16).replace("T", " ")} UTC` : ""}: runs that were still going, and runs that start later (other workflows, reruns), count from the next check.</sub>`
    );
  }
  const top = s.jobs.filter((j) => j.minutes > 0).slice(0, o.topJobs ?? 15);
  if (top.length) {
    lines.push("", `| ${w.workflow} / ${github ? "job" : o.platform === "bitbucket" ? "step" : "job"} | Runner | Executions | Minutes | Cost | Waste |`, "| --- | --- | ---: | ---: | ---: | ---: |");
    for (const j of top) {
      lines.push(`| ${cell(j.workflow)} / ${cell(j.job)} | ${cell(j.runner)} | ${j.executions} | ${minutes(j.minutes)} | ${usd(j.micros)} | ${j.wasteMicros ? usd(j.wasteMicros) : "-"} |`);
    }
    const rest = s.jobs.filter((j) => j.minutes > 0).length - top.length;
    if (rest > 0) lines.push("", `_${rest} more jobs not shown._`);
  }
  if (s.cache) {
    lines.push(
      "",
      `Cache: ${s.cache.entries} entr${s.cache.entries === 1 ? "y" : "ies"} for ${mdCode(s.cache.ref)} (${bytes(s.cache.bytes)})` + (s.cache.lastAccessedAt ? `, last used ${mdText(s.cache.lastAccessedAt)}` : "") + ". GitHub does not expose cache hit/miss through the API."
    );
  }
  for (const w2 of s.warnings) lines.push("", `> ${mdText(w2, 1e3)}`);
  lines.push("", `<sub>${mdText(priceFootnote(o.table), 1e3)}</sub>`);
  return lines.join("\n");
}
function weeklyMarkdown(w, table, top = 5, platform = "github") {
  const t = w.totals;
  const v = words(platform);
  const github = platform === "github";
  const lines = [
    `### ${BRAND.displayName}: weekly summary ${w.since} to ${w.until}`,
    "",
    github ? `**${usd(t.totalMicros)}** across ${plural(t.runs, "run")}, ${t.minutes} billable minutes.` : `**${usd(t.totalMicros)}** across ${plural(t.runs, v.run)}, ${platformMinutes(t, table)}.`,
    ...netLine(t),
    "",
    `**${github ? "Rerun" : "Retried-job"} waste: ${usd(t.byBucket.rerun.micros)}** (${minutes(t.byBucket.rerun.minutes)} min) \xB7 cancelled: ${usd(t.byBucket.cancelled.micros)} (${minutes(t.byBucket.cancelled.minutes)} min) \xB7 failed: ${usd(t.byBucket.failed.micros)}`,
    "",
    `#### Top ${top} most expensive ${v.workflows}`,
    "",
    `| # | ${v.workflow} | Runs | Minutes | Cost | ${github ? "Rerun" : "Retried"} waste | Cancelled |`,
    "| ---: | --- | ---: | ---: | ---: | ---: | ---: |"
  ];
  w.workflows.slice(0, top).forEach((x, i) => {
    lines.push(`| ${i + 1} | ${cell(x.workflow)} | ${x.runs} | ${minutes(x.minutes)} | ${usd(x.micros)} | ${usd(x.rerunMicros)} | ${usd(x.cancelledMicros)} |`);
  });
  if (!w.workflows.length) lines.push("| - | no runs | 0 | 0 | $0.00 | $0.00 | $0.00 |");
  if (w.prs.length) {
    lines.push("", `#### Most expensive ${v.prs}`, "");
    for (const p of w.prs.slice(0, top)) lines.push(`- ${v.ref}${p.number}: ${usd(p.micros)} over ${p.runs} run${p.runs === 1 ? "" : "s"}`);
  }
  if (t.bySku.length) {
    lines.push("", "#### By runner", "");
    for (const s of t.bySku) lines.push(`- ${cell(s.sku)}: ${minutes(s.minutes)} min, ${usd(s.micros)}`);
  }
  for (const warn of t.warnings) lines.push("", `> ${mdText(warn, 1e3)}`);
  lines.push("", `<sub>${mdText(priceFootnote(table), 1e3)}</sub>`);
  return lines.join("\n");
}
function plural(n, word) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
function textSummary(s) {
  const lines = [
    `total ${usd(s.totalMicros)} \xB7 ${minutes(s.minutes)} min \xB7 ${plural(s.runs, "run")} \xB7 rerun waste ${usd(s.byBucket.rerun.micros)} \xB7 cancelled ${usd(s.byBucket.cancelled.micros)}` + (s.byBucket.failed.micros ? ` \xB7 failed runs ${usd(s.byBucket.failed.micros)}` : "") + (s.net ? ` \xB7 \u2248 net ${usd(s.net.micros)} (${(s.net.factor * 100).toFixed(0)}% of list, ${s.net.month})` : "")
  ];
  for (const j of s.jobs.filter((x) => x.minutes > 0)) {
    lines.push(`  ${usd(j.micros).padStart(8)}  ${minutes(j.minutes).padStart(5)} min  ${oneLine(j.workflow)} / ${oneLine(j.job)}  [${oneLine(j.runner)}]`);
  }
  for (const w of s.warnings) lines.push(`warning: ${oneLine(w)}`);
  return lines.join("\n");
}

// ../tollbook/src/platform.ts
function ciHost(ref, env, fetchFn, table) {
  if (ref.platform === "gitlab") return new GitLabCi(ref.path, env, fetchFn, ref.api, table);
  if (ref.platform === "bitbucket") return new BitbucketCi(ref.path, env, fetchFn, ref.api, table);
  throw new Error("GitHub goes through github.ts");
}
async function changeNumber(host, given, env) {
  if (given !== void 0) return given;
  if (host.platform === "gitlab") {
    if (env.CI_MERGE_REQUEST_IID && /^\d+$/.test(env.CI_MERGE_REQUEST_IID)) return Number(env.CI_MERGE_REQUEST_IID);
    for (const ref of (env.CI_OPEN_MERGE_REQUESTS ?? "").split(",")) {
      const m = /^(.+)!(\d+)$/.exec(ref.trim());
      if (m && m[1] === host.path) return Number(m[2]);
    }
    const branch = env.CI_COMMIT_BRANCH;
    return branch ? host.findOpenChange(branch) : void 0;
  }
  if (env.BITBUCKET_PR_ID && /^\d+$/.test(env.BITBUCKET_PR_ID)) return Number(env.BITBUCKET_PR_ID);
  return env.BITBUCKET_BRANCH ? host.findOpenChange(env.BITBUCKET_BRANCH) : void 0;
}
async function hostPrCost(host, n, config, table, budgetUsd, now) {
  const change = await host.getChange(n);
  const { inputs, warnings } = await host.changeRuns(change, config.maxRuns);
  const pricing = { table, runnerMap: config.runnerMap, isPublic: false };
  const summary = summarize(inputs, pricing, config.ignoreWorkflows);
  summary.warnings.push(...warnings);
  const budget = budgetUsd ?? config.budgetUsd;
  const overBudget = budget !== void 0 && summary.totalMicros > Math.round(budget * 1e6);
  const markdown = prComment(summary, { pr: n, table, budgetUsd: budget, checkedAt: now, platform: host.platform });
  return { summary, overBudget, markdown };
}
async function upsertHostComment(host, n, body, author) {
  const marker = stickyMarker(host.platform);
  if (!body.startsWith(marker)) throw new Error("sticky comment body must start with the marker");
  const comments = (await host.listComments(n)).map((c) => ({ id: c.id, body: c.body, user: { login: c.author } }));
  const mine = findSticky(comments, marker, author);
  if (mine) {
    await host.updateComment(n, mine.id, body);
    return { id: mine.id, created: false };
  }
  return { ...await host.createComment(n, body), created: true };
}
async function hostCommentAuthor(host, override) {
  if (override?.trim()) return override.trim();
  const me = await host.whoAmI();
  if (me) return me;
  const what = host.platform === "gitlab" ? "username" : "account uuid ({...})";
  throw new ConfigError(`cannot tell who this token posts as (GET /user failed); pass --comment-author with its ${what}`);
}
async function hostWeekly(host, config, table, opts) {
  const sinceDate = new Date(opts.now.getTime() - opts.days * 864e5).toISOString().slice(0, 10);
  const { inputs, prByRun, warnings } = await host.weeklyRuns(sinceDate, config.maxRuns);
  const pricing = { table, runnerMap: config.runnerMap, isPublic: false };
  const w = weekly(inputs, pricing, sinceDate, opts.now.toISOString().slice(0, 10), config.ignoreWorkflows, prByRun);
  w.totals.warnings.push(...warnings);
  return { w, markdown: weeklyMarkdown(w, table, opts.top, host.platform) };
}

// ../tollbook/src/run.ts
var HELP = `${BRAND.displayName} ${BRAND.version}: what CI costs per pull (merge) request, and where it is wasted.
GitHub Actions, GitLab CI and Bitbucket Pipelines.

Usage:
  ${BRAND.product} pr [--pr N] [--comment] [--budget USD]   Cost of one PR or MR (reruns + cancelled included); mr is the same
  ${BRAND.product} weekly [--days 7] [--top 5] [--issue]    Repo summary: top workflows (pipelines), rerun waste
  ${BRAND.product} billing --org ORG [--year Y --month M]   GitHub's own per-repo Actions spend (billing usage API; coming soon on GitLab and Bitbucket)
  ${BRAND.product} prices [--platform P]                    Show the price table source and date

Options:
  --platform P          github, gitlab or bitbucket. Default: the CI it runs in, else the origin of this clone
  --repo PATH           owner/name, group/project or workspace/repo. Default: the CI's own variables
                        ($GITHUB_REPOSITORY, $CI_PROJECT_PATH, $BITBUCKET_REPO_FULL_NAME), else the origin of this clone
  --gitlab-url URL      A self-managed GitLab (default $CI_SERVER_URL in GitLab CI, else https://gitlab.com)
  --pr N | --mr N       Default: the PR from $GITHUB_EVENT_PATH; GitLab $CI_MERGE_REQUEST_IID or the
                        open MR of the branch; Bitbucket $BITBUCKET_PR_ID or the open PR of the branch
  --comment             Create or update the sticky PR comment (MR note on GitLab)
  --comment-author L    Who the comment is posted as (default: GET /user; on GitHub else github-actions[bot];
                        GitLab: a username, Bitbucket: an account uuid {...}); only a comment by them that
                        starts with the marker is updated
  --budget USD          Fail (exit 1) when the PR costs more than this (list price)
  --net                 Also estimate the net cost (after included minutes) from the billing usage
                        report; needs an org owner / billing manager token
  --issue               Open an issue with the weekly summary (Bitbucket: only when the issue tracker is on)
  --out FILE            Also write the comment or summary (Markdown) to FILE, e.g. for a CI artifact
  -c, --config <path>   Default ${BRAND.configFile} (optional)
  --prices <path>       Alternative price table JSON
  -f, --format <fmt>    text | markdown | json (default text); with json, errors are JSON too
  -h, --help | -v, --version

GitHub: GITHUB_TOKEN (actions: read; pull-requests: write for --comment, read for weekly; issues: write for --issue).
GitLab: GITLAB_TOKEN (read_api; api for --comment and --issue).
Bitbucket: BITBUCKET_TOKEN, an access token (pipelines and pull requests: read; pull requests:
write for --comment), or an Atlassian API token with BITBUCKET_EMAIL.
Docs: ${BRAND.docsUrl}`;
function resolveRepo(v, env, cwd) {
  if (v.platform !== void 0 && !PLATFORMS.includes(v.platform)) throw new ConfigError(`--platform must be github, gitlab or bitbucket, not "${v.platform}"`);
  const fromEnv = repoFromEnv(env);
  const origin = !v.repo && !fromEnv ? originRepo(cwd) : void 0;
  const platform = v.platform ?? fromEnv?.platform ?? origin?.platform ?? "github";
  const path = v.repo ?? (fromEnv?.platform === platform ? fromEnv.path : origin?.platform === platform ? origin.path : void 0);
  if (!path) return void 0;
  const glUrl = v["gitlab-url"] ?? env.GITLAB_URL ?? (env.GITLAB_CI === "true" ? env.CI_SERVER_URL : void 0);
  const api = platform === "gitlab" ? gitlabApi(glUrl) : apiFor(platform);
  return { platform, path: checkPath(platform, path), api };
}
function prControlledCheckout(env) {
  return env.GITHUB_ACTIONS === "true" && /^pull_request/.test(env.GITHUB_EVENT_NAME ?? "");
}
function prFromEvent(env) {
  if (!env.GITHUB_EVENT_PATH) return void 0;
  try {
    const ev = JSON.parse(readFileSync3(env.GITHUB_EVENT_PATH, "utf8"));
    const n = ev.pull_request?.number ?? ev.workflow_run?.pull_requests?.[0]?.number ?? ev.issue?.number;
    return typeof n === "number" ? n : void 0;
  } catch {
    return void 0;
  }
}
function wantsJson(argv) {
  return argv.some((a, i) => a === "--format=json" || a === "-fjson" || (a === "--format" || a === "-f") && argv[i + 1] === "json");
}
async function run(argv, io = {}) {
  const out = io.stdout ?? ((s) => process.stdout.write(s + "\n"));
  const err = io.stderr ?? ((s) => process.stderr.write(s + "\n"));
  const json = wantsJson(argv);
  const fail = (code, message, kind = code === 2 ? "usage" : "error") => {
    if (json) out(JSON.stringify({ error: { kind, message: oneLine(message.split("\n\n")[0] ?? message) }, code }));
    err(message);
    return { code };
  };
  const env = io.env ?? process.env;
  const fetchFn = io.fetch ?? globalThis.fetch;
  const now = io.now ?? /* @__PURE__ */ new Date();
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        repo: { type: "string" },
        platform: { type: "string" },
        "gitlab-url": { type: "string" },
        pr: { type: "string" },
        mr: { type: "string" },
        out: { type: "string" },
        comment: { type: "boolean" },
        "comment-author": { type: "string" },
        net: { type: "boolean" },
        budget: { type: "string" },
        issue: { type: "boolean" },
        days: { type: "string" },
        top: { type: "string" },
        org: { type: "string" },
        year: { type: "string" },
        month: { type: "string" },
        config: { type: "string", short: "c" },
        prices: { type: "string" },
        format: { type: "string", short: "f" },
        help: { type: "boolean", short: "h" },
        version: { type: "boolean", short: "v" }
      }
    });
  } catch (e) {
    return fail(2, `${e.message}

${HELP}`);
  }
  const { values: v, positionals } = parsed;
  if (v.help) return out(HELP), { code: 0 };
  if (v.version) return out(BRAND.version), { code: 0 };
  const command = positionals[0] === "mr" ? "pr" : positionals[0] ?? "pr";
  if (v.mr !== void 0 && v.pr === void 0) v.pr = v.mr;
  const format = v.format ?? "text";
  if (!["text", "markdown", "json"].includes(format)) return fail(2, "--format must be text, markdown or json");
  try {
    const cwd = io.cwd ?? process.cwd();
    const config = loadConfig(resolve(cwd, v.config ?? BRAND.configFile));
    const ref = command === "billing" ? void 0 : resolveRepo(v, env, cwd);
    const platform = ref?.platform ?? v.platform ?? "github";
    const table = loadPriceTable(v.prices ? resolve(cwd, v.prices) : config.pricesFile ? resolve(cwd, config.pricesFile) : void 0, platform);
    const save = (md) => {
      if (v.out) writeFileSync(resolve(cwd, v.out), md + "\n");
    };
    if (command === "prices") {
      out(format === "json" ? JSON.stringify(table, null, 2) : `${table.source}
retrieved ${table.retrieved}, effective ${table.effective}
` + Object.entries(table.skus).map(([k, p]) => `  ${k.padEnd(24)} $${p.rate.toFixed(3)}/${table.unit ? table.unit.replace(/s$/, "") : "min"}  ${p.name}`).join("\n"));
      return { code: 0 };
    }
    if (ref && ref.platform !== "github") {
      if (command !== "pr" && command !== "weekly") return fail(2, `unknown command "${command}" on ${ref.platform} (billing is on GitHub; coming soon on GitLab and Bitbucket)

${HELP}`);
      return await runOnHost(command, ref, v, { env, fetchFn, now, config, table, format, out, err, save });
    }
    if (command === "billing") {
      if (!v.org) throw new ConfigError("billing needs --org");
      const gh2 = new GitHub(v.org, "", env.GITHUB_TOKEN, fetchFn);
      const items = await gh2.billingUsage(v.org, {
        year: v.year ? Number(v.year) : now.getUTCFullYear(),
        month: v.month ? Number(v.month) : now.getUTCMonth() + 1
      });
      const lines = billingByRepo(items);
      if (format === "json") out(JSON.stringify(lines, null, 2));
      else {
        out(`GitHub billing usage report, Actions minutes, ${v.org}:`);
        for (const l of lines) out(`  ${oneLine(l.repository).padEnd(40)} ${String(Math.round(l.quantity)).padStart(7)} min  gross $${l.grossAmount.toFixed(2)}  net $${l.netAmount.toFixed(2)}`);
      }
      return { code: 0, costUsd: lines.reduce((a, l) => a + l.grossAmount, 0) };
    }
    if (command !== "pr" && command !== "weekly") return fail(2, `unknown command "${command}"

${HELP}`);
    const [owner, name] = (ref?.path ?? "").split("/");
    if (!owner || !name) throw new ConfigError("repository unknown: pass --repo (and --platform), run it in CI, or in a clone whose origin is on github.com, gitlab.com or bitbucket.org");
    const gh = new GitHub(owner, name, env.GITHUB_TOKEN, fetchFn);
    if (command === "pr") {
      const prNumber = v.pr !== void 0 ? Number(v.pr) : prFromEvent(env);
      if (!prNumber || !Number.isInteger(prNumber)) throw new ConfigError("PR number unknown: pass --pr N");
      const budget = v.budget !== void 0 ? Number(v.budget) : void 0;
      if (budget !== void 0 && !(budget >= 0)) throw new ConfigError("--budget must be a number of USD");
      let prConfig = config;
      let prTable = table;
      if (prControlledCheckout(env)) {
        const baseRef = (await gh.getPull(prNumber)).base.ref;
        const file = (v.config ?? BRAND.configFile).replace(/^\.\//, "");
        const text = await gh.getFile(file, baseRef);
        prConfig = text === null ? { ...DEFAULT_CONFIG } : parseConfig(text);
        if (prConfig.pricesFile) {
          err(`warning: prices_file is read from the checkout, which this PR controls; the bundled prices are used`);
          prConfig = { ...prConfig, pricesFile: void 0 };
        }
        if (!v.prices) prTable = loadPriceTable(void 0, platform);
        err(`note: ${file} read from the base branch ${oneLine(baseRef)}${text === null ? " (none there: defaults)" : ""}; the PR's own copy is not used`);
      }
      const res = await prCost(gh, prNumber, prConfig, prTable, budget);
      if (v.net) await addNet(gh, res.summary, now);
      const effectiveBudget = budget ?? prConfig.budgetUsd;
      const md = prComment(res.summary, { pr: prNumber, table: prTable, budgetUsd: effectiveBudget, checkedAt: now });
      const outcome = {
        code: 0,
        costUsd: res.summary.totalMicros / 1e6,
        wasteUsd: (res.summary.byBucket.rerun.micros + res.summary.byBucket.cancelled.micros) / 1e6,
        overBudget: res.overBudget,
        markdown: md,
        netUsd: res.summary.net ? res.summary.net.micros / 1e6 : void 0
      };
      if (v.comment) {
        try {
          const author = await resolveCommentAuthor(gh, v["comment-author"]);
          outcome.commentId = (await upsertStickyComment(gh, prNumber, md, author)).id;
        } catch (e) {
          outcome.commentError = oneLine(e.message).slice(0, 300);
          err(`warning: could not post the PR comment: ${outcome.commentError}`);
        }
      }
      save(md);
      if (format === "json") out(JSON.stringify({ pr: prNumber, ...res.summary, overBudget: res.overBudget, budgetUsd: effectiveBudget }, null, 2));
      else if (format === "markdown") out(md);
      else out(`PR #${prNumber}: ${textSummary(res.summary)}`);
      if (res.overBudget) {
        err(`PR #${prNumber} CI cost ${usd(res.summary.totalMicros)} is over the $${effectiveBudget.toFixed(2)} budget`);
        outcome.code = 1;
      }
      return outcome;
    }
    if (command === "weekly") {
      const days = Number(v.days ?? config.weekly.days);
      const top = Number(v.top ?? config.weekly.top);
      const isPublic = !(await gh.getRepo()).private;
      const w = await weeklyReport(gh, config, table, { days, now, isPublic });
      if (v.net) await addNet(gh, w.totals, now);
      const md = weeklyMarkdown(w, table, top);
      const outcome = {
        code: 0,
        costUsd: w.totals.totalMicros / 1e6,
        wasteUsd: w.totals.byBucket.rerun.micros / 1e6,
        netUsd: w.totals.net ? w.totals.net.micros / 1e6 : void 0,
        markdown: md
      };
      save(md);
      if (v.issue) {
        const issue = await gh.createIssue(`${BRAND.displayName}: week of ${w.since}`, md, [BRAND.weeklyIssueLabel]);
        outcome.issueUrl = issue.html_url;
      }
      if (format === "json") out(JSON.stringify({ ...w, workflows: w.workflows.slice(0, top) }, null, 2));
      else if (format === "markdown") out(md);
      else {
        out(`${w.since}..${w.until}: ${textSummary(w.totals).split("\n")[0]}`);
        w.workflows.slice(0, top).forEach((x, i) => out(`  ${i + 1}. ${usd(x.micros).padStart(8)}  ${oneLine(x.workflow)} (${plural(x.runs, "run")}, rerun waste ${usd(x.rerunMicros)})`));
        w.prs.slice(0, top).forEach((p) => out(`  PR #${p.number}: ${usd(p.micros)} over ${plural(p.runs, "run")}`));
      }
      return outcome;
    }
    return fail(2, `unknown command "${command}"

${HELP}`);
  } catch (e) {
    const msg = oneLine(e.message);
    return e instanceof ConfigError ? fail(2, `config error: ${msg}`, "config") : fail(1, `error: ${msg}`);
  }
}
async function runOnHost(command, ref, v, c) {
  const host = ciHost(ref, c.env, c.fetchFn, c.table);
  const w = words(ref.platform);
  if (v.net) c.err(`warning: --net reads GitHub's billing report; it does nothing on ${ref.platform}`);
  if (command === "pr") {
    const given = v.pr !== void 0 ? Number(v.pr) : void 0;
    if (given !== void 0 && !(Number.isInteger(given) && given > 0)) throw new ConfigError(`--pr must be a ${w.pr} number`);
    const n = await changeNumber(host, given, c.env);
    if (!n) throw new ConfigError(`${w.pr} number unknown: pass --pr N (no ${w.pr} for this pipeline)`);
    const budget = v.budget !== void 0 ? Number(v.budget) : void 0;
    if (budget !== void 0 && !(budget >= 0)) throw new ConfigError("--budget must be a number of USD");
    const res = await hostPrCost(host, n, c.config, c.table, budget, c.now);
    const effectiveBudget = budget ?? c.config.budgetUsd;
    const outcome2 = {
      code: 0,
      platform: ref.platform,
      costUsd: res.summary.totalMicros / 1e6,
      wasteUsd: (res.summary.byBucket.rerun.micros + res.summary.byBucket.cancelled.micros) / 1e6,
      overBudget: res.overBudget,
      markdown: res.markdown
    };
    if (v.comment) {
      try {
        const author = await hostCommentAuthor(host, typeof v["comment-author"] === "string" ? v["comment-author"] : void 0);
        outcome2.commentId = (await upsertHostComment(host, n, res.markdown, author)).id;
      } catch (e) {
        outcome2.commentError = oneLine(e.message).slice(0, 300);
        c.err(`warning: could not post the ${w.pr} comment: ${outcome2.commentError}`);
      }
    }
    c.save(res.markdown);
    if (c.format === "json") c.out(JSON.stringify({ platform: ref.platform, pr: n, ...res.summary, overBudget: res.overBudget, budgetUsd: effectiveBudget }, null, 2));
    else if (c.format === "markdown") c.out(res.markdown);
    else c.out(`${w.pr} ${w.ref}${n}: ${textSummary(res.summary)}`);
    if (res.overBudget) {
      c.err(`${w.pr} ${w.ref}${n} CI cost ${usd(res.summary.totalMicros)} is over the $${effectiveBudget.toFixed(2)} budget`);
      outcome2.code = 1;
    }
    return outcome2;
  }
  const days = Number(v.days ?? c.config.weekly.days);
  const top = Number(v.top ?? c.config.weekly.top);
  const { w: week, markdown } = await hostWeekly(host, c.config, c.table, { days, now: c.now, top });
  const outcome = { code: 0, platform: ref.platform, costUsd: week.totals.totalMicros / 1e6, wasteUsd: week.totals.byBucket.rerun.micros / 1e6, markdown };
  if (v.issue) {
    const issue = await host.createIssue(`${BRAND.displayName}: week of ${week.since}`, markdown, BRAND.weeklyIssueLabel);
    if ("url" in issue) outcome.issueUrl = issue.url;
    else {
      outcome.issueSkipped = issue.skipped;
      c.err(`note: ${issue.skipped}; the summary is in this log${v.out ? ` and in ${String(v.out)}` : ""}`);
    }
  }
  c.save(markdown);
  if (c.format === "json") c.out(JSON.stringify({ platform: ref.platform, ...week, workflows: week.workflows.slice(0, top) }, null, 2));
  else if (c.format === "markdown") c.out(markdown);
  else {
    c.out(`${week.since}..${week.until}: ${textSummary(week.totals).split("\n")[0]}`);
    week.workflows.slice(0, top).forEach((x, i) => c.out(`  ${i + 1}. ${usd(x.micros).padStart(8)}  ${oneLine(x.workflow)} (${plural(x.runs, "run")}, retried-job waste ${usd(x.rerunMicros)})`));
    week.prs.slice(0, top).forEach((p) => c.out(`  ${w.pr} ${w.ref}${p.number}: ${usd(p.micros)} over ${plural(p.runs, "run")}`));
    for (const warn of week.totals.warnings) c.out(`warning: ${oneLine(warn)}`);
  }
  return outcome;
}

// ../winnow/src/run.ts
import { resolve as resolve2 } from "node:path";
import { parseArgs as parseArgs2 } from "node:util";

// ../winnow/src/brand.ts
var BRAND2 = {
  /** CLI binary and short product name. */
  product: "winnow",
  /** Product name, shown in report titles, the PR comment and the CLI's help. */
  displayName: "Chaffbroom Winnow",
  /** Suite name. */
  suite: "Chaffbroom",
  /** GitHub org of the public repo. */
  org: "chaffbroom",
  repoUrl: "https://github.com/chaffbroom/chaffbroom",
  docsUrl: "https://github.com/chaffbroom/chaffbroom/tree/main/winnow#readme",
  /** What users write in `uses:`: the Marketplace repo of this Action. */
  actionRef: "chaffbroom/winnow@v0",
  /** The same Action from its folder in the source repo; keeps working. */
  sourceActionRef: "chaffbroom/chaffbroom/winnow@v0",
  /** Default config file name, at the repository root. */
  configFile: ".winnow.yml",
  version: "0.5.0",
  userAgent: "chaffbroom-winnow/0.5.0 (+https://github.com/chaffbroom/chaffbroom/tree/main/winnow#readme)"
};

// ../winnow/src/config.ts
var import_yaml2 = __toESM(require_dist(), 1);
import { readFile } from "node:fs/promises";

// ../winnow/src/duration.ts
var UNIT_MS = {
  m: 6e4,
  h: 36e5,
  d: 864e5,
  w: 6048e5
};
function parseDuration(input) {
  if (input === null || input === void 0) return null;
  if (typeof input === "number") return input * UNIT_MS.h;
  const s = input.trim().toLowerCase();
  if (s === "never" || s === "off" || s === "none") return null;
  const m = /^(\d+(?:\.\d+)?)\s*([mhdw])$/.exec(s);
  if (!m) throw new Error(`invalid duration "${input}" (use e.g. 90m, 36h, 7d, 2w, never)`);
  return Math.round(Number(m[1]) * UNIT_MS[m[2]]);
}
function formatAge(ms) {
  if (ms === null) return "unknown";
  if (ms < 36e5) return `${Math.max(0, Math.round(ms / 6e4))}m`;
  if (ms < 2 * 864e5) return `${Math.round(ms / 36e5)}h`;
  return `${Math.round(ms / 864e5)}d`;
}

// ../winnow/src/hosts.ts
import { execFileSync as execFileSync2 } from "node:child_process";
var HOST_API2 = {
  github: "https://api.github.com",
  gitlab: "https://gitlab.com/api/v4",
  bitbucket: "https://api.bitbucket.org/2.0"
};
var TERMS2 = {
  github: { label: "GitHub", pr: "PR", ref: "#" },
  gitlab: { label: "GitLab", pr: "MR", ref: "!" },
  bitbucket: { label: "Bitbucket", pr: "PR", ref: "#" }
};
var SEGMENT2 = /^[A-Za-z0-9_.-]+$/;
function checkPath2(platform, path) {
  const parts = path.split("/");
  const ok = parts.every((p) => SEGMENT2.test(p) && p !== "." && p !== "..") && (platform === "gitlab" ? parts.length >= 2 && parts.length <= 20 : parts.length === 2);
  if (!ok) {
    const shape = platform === "gitlab" ? '"group/project" (subgroups allowed)' : platform === "bitbucket" ? '"workspace/repo"' : '"owner/name"';
    throw new ConfigError2(`${TERMS2[platform].label} repository must be ${shape}, got "${path}"`);
  }
  return path;
}
function gitlabApi2(url) {
  if (!url) return HOST_API2.gitlab;
  let u;
  try {
    u = new URL(url);
  } catch {
    throw new ConfigError2(`gitlab.url is not a URL: "${url}"`);
  }
  if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash) throw new ConfigError2(`gitlab.url must be a plain https URL, got "${url}"`);
  return `${u.origin}${u.pathname.replace(/\/+$/, "")}/api/v4`;
}
function parseRemote2(url) {
  const m = /^(?:https:\/\/(?:[^@/]+@)?|ssh:\/\/git@|git@)(github\.com|gitlab\.com|bitbucket\.org)[:/](.+?)(?:\.git)?\/?$/.exec(url.trim());
  if (!m) return void 0;
  const platform = m[1] === "github.com" ? "github" : m[1] === "gitlab.com" ? "gitlab" : "bitbucket";
  const path = m[2];
  try {
    return { platform, path: checkPath2(platform, path) };
  } catch {
    return void 0;
  }
}
function originRepo2(dir) {
  try {
    const url = execFileSync2("git", ["-C", dir, "config", "--get", "remote.origin.url"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    return parseRemote2(url);
  } catch {
    return void 0;
  }
}
function repoFromEnv2(env) {
  if (env.GITLAB_CI === "true" && env.CI_PROJECT_PATH) {
    return { platform: "gitlab", path: checkPath2("gitlab", env.CI_PROJECT_PATH), api: gitlabApi2(env.CI_SERVER_URL) };
  }
  if (env.BITBUCKET_REPO_FULL_NAME) {
    return { platform: "bitbucket", path: checkPath2("bitbucket", env.BITBUCKET_REPO_FULL_NAME), api: HOST_API2.bitbucket };
  }
  if (env.GITHUB_REPOSITORY) return { platform: "github", path: checkPath2("github", env.GITHUB_REPOSITORY), api: HOST_API2.github };
  return void 0;
}
function apiFor2(platform) {
  return HOST_API2[platform];
}
function authHeaders2(platform, env) {
  if (platform === "github") return env.GITHUB_TOKEN ? { authorization: `Bearer ${env.GITHUB_TOKEN}` } : {};
  if (platform === "gitlab") return env.GITLAB_TOKEN ? { "private-token": env.GITLAB_TOKEN } : {};
  const token = env.BITBUCKET_TOKEN;
  if (!token) return {};
  if (env.BITBUCKET_EMAIL) return { authorization: `Basic ${Buffer.from(`${env.BITBUCKET_EMAIL}:${token}`).toString("base64")}` };
  return { authorization: `Bearer ${token}` };
}

// ../winnow/src/types.ts
var PROVIDER_IDS = [
  "neon",
  "supabase",
  "vercel",
  "fly",
  "railway",
  "cloudflare_pages",
  "cloudflare_workers",
  "gitlab_environments"
];

// ../winnow/src/config.ts
var DEFAULT_PR_PATTERN = "(?:^|[^a-z0-9])(?:pr|pull)[-_/]?(\\d+)(?![0-9])";
var DEFAULT_PROTECTED_BRANCHES = ["main", "master", "trunk", "develop", "development", "dev", "next", "staging", "stage", "production", "prod", "release/*", "releases/*"];
function branchGlob(pattern) {
  return new RegExp(`^${pattern.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
}
var TOKEN_ENV_RULES = {
  neon: /NEON/,
  supabase: /SUPABASE/,
  vercel: /VERCEL/,
  fly: /FLY/,
  railway: /RAILWAY/,
  cloudflare_pages: /CLOUDFLARE|(?:^|_)CF(?:_|$)/,
  cloudflare_workers: /CLOUDFLARE|(?:^|_)CF(?:_|$)/,
  gitlab_environments: /GITLAB/
};
var BOOLEAN_OPTIONS = /* @__PURE__ */ new Set(["ephemeral_only"]);
var RESERVED_KEYS = /* @__PURE__ */ new Set(["enabled", "ttl", "grace_after_close", "reap_unmapped", "reap_open", "pr_pattern", "branch_pattern"]);
var ConfigError2 = class extends Error {
  name = "ConfigError";
};
var MissingTokenError = class extends Error {
  name = "MissingTokenError";
};
function bool(v, key) {
  if (typeof v === "boolean") return v;
  throw new ConfigError2(`${key} must be true or false (a YAML boolean, unquoted), got ${JSON.stringify(v)}`);
}
function originOf(url) {
  if (!url) return void 0;
  try {
    return new URL(url).origin;
  } catch {
    return void 0;
  }
}
function checkGitLabUrl(url, env, key) {
  const origin = originOf(url);
  const allowed = new Set(["https://gitlab.com", originOf(env.GITLAB_CI === "true" ? env.CI_SERVER_URL : void 0), originOf(env.GITLAB_URL)].filter(Boolean));
  if (!origin || !allowed.has(origin)) {
    throw new ConfigError2(
      `${key} "${url}" is not gitlab.com or the GitLab server of this environment (CI_SERVER_URL in GitLab CI, or GITLAB_URL): set GITLAB_URL to use a self-managed server outside GitLab CI`
    );
  }
  return url;
}
function parseConfig2(text, env = process.env) {
  let raw;
  try {
    raw = (0, import_yaml2.parse)(text) ?? {};
  } catch (e) {
    throw new ConfigError2(`could not parse YAML: ${e.message}`);
  }
  if (typeof raw !== "object" || Array.isArray(raw)) throw new ConfigError2("config must be a mapping");
  if (raw.version !== void 0 && raw.version !== 1) throw new ConfigError2(`unsupported config version ${raw.version}`);
  const named = [];
  if (raw.github?.repo !== void 0) {
    const s = String(raw.github.repo);
    const [owner, name, extra] = s.split("/");
    if (!owner || !name || extra !== void 0) throw new ConfigError2(`github.repo must be "owner/name", got "${s}"`);
    named.push({ platform: "github", path: checkPath2("github", s), api: apiFor2("github") });
  }
  if (raw.gitlab?.project !== void 0) {
    const fileUrl = raw.gitlab.url ? checkGitLabUrl(String(raw.gitlab.url), env, "gitlab.url") : void 0;
    const envUrl = env.GITLAB_CI === "true" ? env.CI_SERVER_URL : env.GITLAB_URL;
    named.push({ platform: "gitlab", path: checkPath2("gitlab", String(raw.gitlab.project)), api: gitlabApi2(fileUrl ?? envUrl) });
  } else if (raw.gitlab?.url !== void 0) throw new ConfigError2("gitlab.url needs gitlab.project");
  if (raw.bitbucket?.repo !== void 0) named.push({ platform: "bitbucket", path: checkPath2("bitbucket", String(raw.bitbucket.repo)), api: apiFor2("bitbucket") });
  if (named.length > 1) throw new ConfigError2("name one repository: github.repo, gitlab.project or bitbucket.repo, not more than one");
  const host = named[0] ?? repoFromEnv2(env);
  let repo;
  if (host?.platform === "github") {
    const [owner, name] = host.path.split("/");
    repo = { owner, name };
  }
  const defaults = raw.defaults ?? {};
  if (typeof defaults !== "object" || Array.isArray(defaults)) throw new ConfigError2("defaults must be a mapping");
  try {
    for (const k of ["reap_unmapped", "reap_open"]) if (defaults[k] !== void 0) bool(defaults[k], k);
  } catch (e) {
    throw new ConfigError2(`defaults.${e.message}`);
  }
  const providers = {};
  const rawProviders = raw.providers ?? {};
  if (typeof rawProviders !== "object") throw new ConfigError2("providers must be a mapping");
  for (const [key, value] of Object.entries(rawProviders)) {
    if (!PROVIDER_IDS.includes(key)) {
      throw new ConfigError2(`unknown provider "${key}" (known: ${PROVIDER_IDS.join(", ")})`);
    }
    const v = value ?? {};
    if (typeof v !== "object" || Array.isArray(v)) throw new ConfigError2(`providers.${key} must be a mapping`);
    const options = {};
    for (const [k, o] of Object.entries(v)) if (!RESERVED_KEYS.has(k)) options[k] = o;
    try {
      for (const k of BOOLEAN_OPTIONS) if (options[k] !== void 0) bool(options[k], k);
      if (options.token_env !== void 0) {
        const name = String(options.token_env);
        if (!/^[A-Z][A-Z0-9_]*(?:TOKEN|KEY)$/.test(name) || !TOKEN_ENV_RULES[key].test(name)) {
          throw new ConfigError2(`token_env "${name}" is not allowed: it must be an upper-case variable that names the provider and ends in TOKEN or KEY (e.g. ${key === "gitlab_environments" ? "WINNOW_GITLAB_TOKEN" : `${key.split("_")[0].toUpperCase()}_TOKEN`})`);
        }
      }
      if (options.url !== void 0) checkGitLabUrl(String(options.url), env, "url");
      providers[key] = {
        enabled: bool(v.enabled ?? true, "enabled"),
        ttlMs: parseDuration(v.ttl ?? defaults.ttl ?? "7d"),
        graceAfterCloseMs: parseDuration(v.grace_after_close ?? defaults.grace_after_close ?? "0m") ?? 0,
        reapUnmapped: bool(v.reap_unmapped ?? defaults.reap_unmapped ?? false, "reap_unmapped"),
        reapOpen: bool(v.reap_open ?? defaults.reap_open ?? false, "reap_open"),
        prPattern: new RegExp(v.pr_pattern ?? defaults.pr_pattern ?? DEFAULT_PR_PATTERN, "i"),
        branchPattern: v.branch_pattern ? new RegExp(v.branch_pattern) : void 0,
        options
      };
    } catch (e) {
      throw new ConfigError2(`providers.${key}: ${e.message}`);
    }
  }
  const protect = Array.isArray(raw.protect) ? raw.protect.map(String) : [];
  let branches = DEFAULT_PROTECTED_BRANCHES;
  if (raw.protected_branches !== void 0) {
    if (!Array.isArray(raw.protected_branches) || !raw.protected_branches.every((b) => typeof b === "string" && b !== "")) {
      throw new ConfigError2('protected_branches must be a list of branch names (`*` matches any characters), e.g. [main, develop, "release/*"]');
    }
    branches = raw.protected_branches;
  }
  return { repo, host, protect, protectedBranches: branches.map(branchGlob), providers };
}
async function loadConfig2(path, env = process.env) {
  let text;
  try {
    text = await readFile(path, "utf8");
  } catch {
    throw new ConfigError2(`config file not found: ${path}`);
  }
  return parseConfig2(text, env);
}
function requireOption(settings, provider, key) {
  const v = settings.options[key];
  if (v === void 0 || v === null || v === "") throw new ConfigError2(`providers.${provider}.${key} is required`);
  return String(v);
}
function requireEnv(env, name, provider) {
  const v = env[name];
  if (!v) throw new MissingTokenError(`environment variable ${name} is not set (${provider} skipped; the other providers still ran)`);
  return v;
}

// ../winnow/src/markdown.ts
var MAX_INLINE2 = 500;
var NEWLINES2 = /\r\n|[\r\n\u2028\u2029\u0085]/g;
var CONTROL2 = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g;
function cap2(s, max) {
  const cps = Array.from(s);
  return cps.length <= max ? s : `${cps.slice(0, Math.max(0, max - 1)).join("")}\u2026`;
}
function oneLine2(s) {
  return s.replace(NEWLINES2, " ").replace(/\t/g, " ").replace(CONTROL2, "");
}
var MD_SPECIAL2 = /[&<>\\`*_[\]()!#|~]/g;
var HTML2 = { "&": "&amp;", "<": "&lt;", ">": "&gt;" };
function noMentions2(s) {
  return s.replace(/@(?=[A-Za-z0-9])/g, "@\u200B");
}
function mdText2(s, max = MAX_INLINE2) {
  return noMentions2(cap2(oneLine2(s), max).replace(MD_SPECIAL2, (ch) => HTML2[ch] ?? `\\${ch}`));
}

// ../winnow/src/classify.ts
var CLOSE_SLACK_MS = 5 * 6e4;
function matchNumber(re, ...texts) {
  for (const t of texts) {
    if (!t) continue;
    const m = re.exec(t);
    if (m?.[1] && /^\d+$/.test(m[1])) return Number(m[1]);
  }
  return void 0;
}
function isProtectedName(name, branch, protect) {
  return protect.some((p) => p === name || branch !== void 0 && p === branch);
}
async function findPr(resource, settings, github, branch, label) {
  const byNumber = async (n) => {
    const pr = await github.getPull(n);
    return pr ? { kind: "found", pr, via: "number" } : { kind: "number-404", prNumber: n };
  };
  try {
    if (resource.prNumber !== void 0) return await byNumber(resource.prNumber);
    const fromName = matchNumber(settings.prPattern, resource.name, branch, label);
    if (branch) {
      const byBranch = await github.findByBranch(branch) ?? (resource.headOwner ? await github.findByBranch(branch, resource.headOwner) : null);
      if (byBranch) return { kind: "found", pr: byBranch, via: "branch" };
      if (fromName !== void 0) {
        const pr = await github.getPull(fromName);
        if (pr && pr.headRef === branch) return { kind: "found", pr, via: "branch" };
      }
      return { kind: "branch-miss" };
    }
    if (fromName !== void 0) return await byNumber(fromName);
    return { kind: "branch-miss" };
  } catch (e) {
    return { kind: "failed", error: e.message };
  }
}
async function classify(resource, ctx) {
  const { settings, now } = ctx;
  const ageMs = resource.createdAt ? now.getTime() - resource.createdAt.getTime() : null;
  const base = { resource, orphan: false, reasons: [], action: "keep", ageMs, ttlMs: settings.ttlMs };
  if (resource.protected || isProtectedName(resource.name, resource.gitBranch, ctx.protect)) {
    return { ...base, note: "protected" };
  }
  const label = typeof resource.meta?.label === "string" ? resource.meta.label : void 0;
  let branch = resource.gitBranch;
  if (!branch && settings.branchPattern) {
    const m = settings.branchPattern.exec(resource.name);
    if (m?.[1]) branch = m[1];
  }
  const longLived = (ctx.protectedBranches ?? []).some((re) => re.test(resource.name) || branch !== void 0 && re.test(branch));
  if (longLived) return { ...base, note: "protected (long-lived branch: protected_branches)" };
  if (ctx.github && await ctx.github.repoAccess()) {
    const def = await ctx.github.defaultBranch();
    if (def !== void 0 && (branch === def || resource.name === def)) return { ...base, note: "protected (the default branch)" };
  }
  const host = ctx.github;
  if (host && resource.repo && (resource.repo.platform !== host.platform || resource.repo.path.toLowerCase() !== host.path.toLowerCase())) {
    return { ...base, note: `built from ${resource.repo.platform} ${resource.repo.path}, not ${host.path}; kept` };
  }
  const reasons = [];
  let pr;
  let prNumber;
  let prSettled = false;
  const hasMapping = resource.prNumber !== void 0 || branch !== void 0 || matchNumber(settings.prPattern, resource.name, label) !== void 0;
  let unverified = false;
  let branchMiss = false;
  let reusedNote;
  if (ctx.github && hasMapping) {
    if (!await ctx.github.repoAccess()) {
      unverified = true;
      prNumber = resource.prNumber ?? matchNumber(settings.prPattern, resource.name, branch, label);
    } else {
      const found = await findPr(resource, settings, ctx.github, branch, label);
      if (found.kind === "failed") {
        return { ...base, unverified: false, note: `${TERMS2[ctx.github.platform].pr} lookup failed (${found.error}); kept` };
      }
      const t2 = TERMS2[ctx.github.platform];
      if (found.kind === "number-404" && !await ctx.github.prAccess()) {
        return {
          ...base,
          prNumber: found.prNumber,
          note: `${t2.pr} ${t2.ref}${found.prNumber} not found, but this token is not proven to read ${t2.pr}s (the ${t2.pr} list was empty or unreadable): state unknown; kept`
        };
      }
      const reused = found.kind === "found" && found.via === "branch" && found.pr.state === "closed" && !(resource.createdAt && found.pr.closedAt && resource.createdAt.getTime() <= found.pr.closedAt.getTime() + CLOSE_SLACK_MS);
      if (found.kind === "number-404") {
        prNumber = found.prNumber;
        reasons.push("pr-missing");
        prSettled = true;
      } else if (found.kind === "branch-miss" || reused) {
        branchMiss = true;
        reasons.push("no-pr-mapping");
        if (reused && found.kind === "found") reusedNote = `the branch's last ${t2.pr} ${t2.ref}${found.pr.number} closed before this preview was made (a reused or long-lived branch)`;
      } else {
        pr = found.pr;
        prNumber = pr.number;
        if (pr.state === "closed") {
          prSettled = true;
          const closedFor = pr.closedAt ? now.getTime() - pr.closedAt.getTime() : Infinity;
          if (closedFor >= settings.graceAfterCloseMs) reasons.push(pr.merged ? "pr-merged" : "pr-closed");
        }
      }
    }
  } else if (hasMapping) {
    prNumber = resource.prNumber ?? matchNumber(settings.prPattern, resource.name, branch, label);
  }
  if (!hasMapping) reasons.push("no-pr-mapping");
  if (settings.ttlMs !== null && ageMs !== null && ageMs > settings.ttlMs) reasons.push("ttl-expired");
  const verdict = { ...base, reasons, orphan: reasons.length > 0, pr, prNumber: pr?.number ?? prNumber, ...unverified ? { unverified } : {} };
  if (!verdict.orphan) return unverified ? { ...verdict, note: `${TERMS2[ctx.github?.platform ?? "github"].pr} state unverified (no repo access with this token); kept` } : verdict;
  const t = TERMS2[ctx.github?.platform ?? "github"];
  if (reasons.includes("no-pr-mapping") && !settings.reapUnmapped) {
    const why = reusedNote ?? (branchMiss ? `no ${t.pr} found for the branch` : "unmapped");
    return { ...verdict, action: "keep", note: `${why}; a resource with no ${t.pr} is never deleted unless reap_unmapped: true` };
  }
  const prRule = reasons.some((r) => r === "pr-merged" || r === "pr-closed" || r === "pr-missing");
  if (!prRule && reasons.includes("ttl-expired") && hasMapping && !branchMiss && !prSettled && !settings.reapOpen) {
    const note = pr?.state === "open" ? `${t.pr} ${t.ref}${pr.number} is open` : `${t.pr} state unknown (no ${t.label} access)`;
    return { ...verdict, action: "keep", note: `${note}; TTL does not delete open-${t.pr} previews (set reap_open: true)` };
  }
  if (!ctx.provider.supportsDelete) return { ...verdict, action: "report-only", note: "provider has no delete API" };
  return { ...verdict, action: "delete" };
}

// ../winnow/src/http.ts
var HttpError2 = class extends Error {
  constructor(status, url, method, body) {
    super(`${method} ${redact2(url)} -> HTTP ${status}${body ? `: ${body.slice(0, 300)}` : ""}`);
    this.status = status;
    this.url = url;
    this.method = method;
    this.body = body;
    this.name = "HttpError";
  }
  status;
  url;
  method;
  body;
};
function redact2(url) {
  return url.replace(/(token|key)=[^&]+/gi, "$1=***");
}
async function requestJson2(fetchFn, url, opts = {}) {
  const method = opts.method ?? "GET";
  const headers = {
    accept: "application/json",
    "user-agent": BRAND2.userAgent,
    ...opts.headers
  };
  let body;
  if (opts.body !== void 0) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  const res = await fetchFn(url, { method, headers, body, ...opts.redirect ? { redirect: opts.redirect } : {} });
  const text = await res.text();
  if (!res.ok) throw new HttpError2(res.status, url, method, text);
  if (!text) return void 0;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
function qs2(params) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== void 0 && v !== null && v !== "") sp.set(k, String(v));
  const s = sp.toString();
  return s ? `?${s}` : "";
}

// ../winnow/src/endpoints.ts
var ENDPOINTS = {
  github: {
    base: "https://api.github.com",
    docs: "https://docs.github.com/en/rest/pulls/pulls"
  },
  gitlab: {
    // GET /projects/:id, GET /projects/:id/merge_requests/:iid, GET /projects/:id/merge_requests?source_branch=&state=all
    // Environments (provider gitlab_environments): GET /projects/:id/environments?states=available,
    // GET /projects/:id/environments/:environment_id, POST /projects/:id/environments/:environment_id/stop
    // Checked 2026-11-29; self-managed servers: gitlab.url in the config file, or CI_SERVER_URL in GitLab CI.
    base: "https://gitlab.com/api/v4",
    docs: "https://docs.gitlab.com/api/merge_requests/"
  },
  bitbucket: {
    // GET /repositories/{workspace}/{repo}, GET .../pullrequests/{id}, GET .../pullrequests?q=source.branch.name="..."&state=...
    // Checked 2026-11-29; Bitbucket Cloud only.
    base: "https://api.bitbucket.org/2.0",
    docs: "https://developer.atlassian.com/cloud/bitbucket/rest/api-group-pullrequests/"
  },
  neon: {
    // GET /projects/{project_id}/branches (cursor pagination), DELETE /projects/{project_id}/branches/{branch_id}
    base: "https://console.neon.tech/api/v2",
    docs: "https://neon.com/docs/reference/api/branches/list-project-branches"
  },
  supabase: {
    // GET /v1/projects/{ref}/branches, DELETE /v1/branches/{branch_id_or_ref}
    base: "https://api.supabase.com",
    docs: "https://supabase.com/docs/reference/api/v1-list-all-branches"
  },
  vercel: {
    // GET /v7/deployments (pagination.next = timestamp for `until`), DELETE /v13/deployments/{id}
    base: "https://api.vercel.com",
    docs: "https://vercel.com/docs/rest-api/deployments/list-deployments"
  },
  fly: {
    // GET /v1/apps?org_slug=, DELETE /v1/apps/{app}?force=true,
    // GET /v1/apps/{app}/machines, DELETE /v1/apps/{app}/machines/{id}?force=true
    base: "https://api.machines.dev",
    docs: "https://docs.fly.io/machines/api/apps-resource"
  },
  railway: {
    // GraphQL: environments(projectId, isEphemeral) and environmentDelete(id)
    base: "https://backboard.railway.com/graphql/v2",
    docs: "https://docs.railway.com/guides/manage-environments"
  },
  cloudflare: {
    // Pages: GET/DELETE /accounts/{a}/pages/projects/{p}/deployments[/{id}?force=true]
    // Workers: GET /accounts/{a}/workers/scripts/{s}/versions (no documented delete)
    base: "https://api.cloudflare.com/client/v4",
    docs: "https://developers.cloudflare.com/api/resources/pages/subresources/projects/subresources/deployments/methods/list/"
  }
};

// ../winnow/src/github.ts
function toInfo(p) {
  return {
    number: p.number,
    state: p.state,
    merged: Boolean(p.merged_at),
    closedAt: p.closed_at ? new Date(p.closed_at) : null,
    headRef: p.head?.ref,
    title: p.title
  };
}
function lastClosed(list) {
  let best = null;
  for (const x of list) {
    if (!best || (x.closedAt?.getTime() ?? -Infinity) > (best.closedAt?.getTime() ?? -Infinity)) best = x;
  }
  return best;
}
var GitHubPrs = class {
  constructor(owner, repo, token, fetchFn, base = ENDPOINTS.github.base) {
    this.owner = owner;
    this.repo = repo;
    this.fetchFn = fetchFn;
    this.base = base;
    this.headers = {
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      ...token ? { authorization: `Bearer ${token}` } : {}
    };
  }
  owner;
  repo;
  fetchFn;
  base;
  platform = "github";
  byNumber = /* @__PURE__ */ new Map();
  byBranch = /* @__PURE__ */ new Map();
  repoInfo = null;
  listAccess = null;
  headers;
  /**
   * True only when `GET /repos/{o}/{r}` answered 200 with this token. Checked once per run; any
   * other outcome (401/403/404, network error) is "not verified". Without it a 404 on a PR
   * lookup proves nothing (a token without repo access gets 404 for private repos).
   */
  get path() {
    return `${this.owner}/${this.repo}`;
  }
  info() {
    this.repoInfo ??= requestJson2(this.fetchFn, `${this.base}/repos/${this.owner}/${this.repo}`, { headers: this.headers }).then(
      (r) => r ?? {},
      () => null
    );
    return this.repoInfo;
  }
  async repoAccess() {
    return await this.info() !== null;
  }
  async defaultBranch() {
    const b = (await this.info())?.default_branch;
    return typeof b === "string" && b ? b : void 0;
  }
  /**
   * `GET /pulls?state=all&per_page=1` answered 200 with a PR: the token can read pull requests.
   * A fine-grained token without "Pull requests: read" gets an error or nothing, and then a 404
   * on one PR number proves nothing.
   */
  prAccess() {
    this.listAccess ??= requestJson2(this.fetchFn, `${this.base}/repos/${this.owner}/${this.repo}/pulls${qs2({ state: "all", per_page: 1 })}`, {
      headers: this.headers
    }).then(
      (list) => Array.isArray(list) && list.length > 0,
      () => false
    );
    return this.listAccess;
  }
  /** null = no such PR (404). Any other error throws. */
  getPull(number) {
    let p = this.byNumber.get(number);
    if (!p) {
      p = requestJson2(this.fetchFn, `${this.base}/repos/${this.owner}/${this.repo}/pulls/${number}`, {
        headers: this.headers
      }).then(toInfo, (e) => {
        if (e instanceof HttpError2 && e.status === 404) return null;
        throw e;
      });
      this.byNumber.set(number, p);
    }
    return p;
  }
  /**
   * The PR whose head is `owner:branch` (owner defaults to the repo's): an open one, asked for on
   * its own (`state=open`), else of the closed ones the one that closed last; null when none. A
   * miss is NOT proof that no PR exists (forks, search limits).
   */
  findByBranch(branch, headOwner) {
    const owner = headOwner ?? this.owner;
    const cacheKey = `${owner}:${branch}`;
    let p = this.byBranch.get(cacheKey);
    if (!p) {
      const list = (state) => requestJson2(
        this.fetchFn,
        `${this.base}/repos/${this.owner}/${this.repo}/pulls${qs2({ state, head: `${owner}:${branch}`, sort: "updated", direction: "desc", per_page: 100 })}`,
        { headers: this.headers }
      ).then((l) => Array.isArray(l) ? l : []);
      p = (async () => {
        const open = (await list("open")).find((x) => x.state === "open");
        if (open) return toInfo(open);
        return lastClosed((await list("closed")).filter((x) => x.state === "closed").map(toInfo));
      })();
      this.byBranch.set(cacheKey, p);
    }
    return p;
  }
};

// ../winnow/src/bitbucket.ts
function bbInfo(p) {
  const open = p.state === "OPEN";
  return {
    number: p.id,
    state: open ? "open" : "closed",
    merged: p.state === "MERGED",
    closedAt: !open && p.updated_on ? new Date(p.updated_on) : null,
    headRef: p.source?.branch?.name,
    title: p.title
  };
}
var ALL_STATES = ["OPEN", "MERGED", "DECLINED", "SUPERSEDED"];
var BitbucketPrs = class {
  constructor(path, env, fetchFn, api) {
    this.path = path;
    this.fetchFn = fetchFn;
    this.headers = authHeaders2("bitbucket", env);
    const [ws, name] = path.split("/");
    this.repo = `${api}/repositories/${encodeURIComponent(ws ?? "")}/${encodeURIComponent(name ?? "")}`;
  }
  path;
  fetchFn;
  platform = "bitbucket";
  byNumber = /* @__PURE__ */ new Map();
  byBranch = /* @__PURE__ */ new Map();
  repoInfo = null;
  listAccess = null;
  headers;
  repo;
  get(url) {
    return requestJson2(this.fetchFn, url, { headers: this.headers, redirect: "error" });
  }
  info() {
    this.repoInfo ??= this.get(this.repo).then(
      (r) => r ?? {},
      () => null
    );
    return this.repoInfo;
  }
  async repoAccess() {
    return await this.info() !== null;
  }
  async defaultBranch() {
    const b = (await this.info())?.mainbranch?.name;
    return typeof b === "string" && b ? b : void 0;
  }
  /** `GET .../pullrequests` (every state, one per page) answered 200 with a PR: the token can read pull requests. */
  prAccess() {
    const states = ALL_STATES.map((s) => `&state=${s}`).join("");
    this.listAccess ??= this.get(`${this.repo}/pullrequests${qs2({ pagelen: 1 })}${states}`).then(
      (res) => Array.isArray(res?.values) && res.values.length > 0,
      () => false
    );
    return this.listAccess;
  }
  getPull(id) {
    let p = this.byNumber.get(id);
    if (!p) {
      p = this.get(`${this.repo}/pullrequests/${id}`).then(bbInfo, (e) => {
        if (e instanceof HttpError2 && e.status === 404) return null;
        throw e;
      });
      this.byNumber.set(id, p);
    }
    return p;
  }
  /**
   * PRs whose source branch is `branch` IN THIS REPOSITORY: an open one (asked for on its own),
   * else the merged or declined one that closed last. A fork's PR from a
   * branch of the same name (merged or declined) must never decide this repository's preview: the
   * query asks for this repository as the source, and the answer is checked again; a record
   * without a source branch or repository never counts.
   */
  findByBranch(branch) {
    let p = this.byBranch.get(branch);
    if (!p) {
      const q = `source.branch.name = ${JSON.stringify(branch)} AND source.repository.full_name = ${JSON.stringify(this.path)}`;
      const url = (states) => `${this.repo}/pullrequests${qs2({ q, sort: "-updated_on", pagelen: 50 })}${states.map((s) => `&state=${s}`).join("")}`;
      const mine = (res) => (Array.isArray(res?.values) ? res.values : []).filter((x) => x.source?.branch?.name === branch && x.source.repository?.full_name?.toLowerCase() === this.path.toLowerCase());
      p = (async () => {
        const open = mine(await this.get(url(["OPEN"]))).find((x) => x.state === "OPEN");
        if (open) return bbInfo(open);
        const all = mine(await this.get(url(ALL_STATES)));
        const stillOpen = all.find((x) => x.state === "OPEN");
        if (stillOpen) return bbInfo(stillOpen);
        return lastClosed(all.map(bbInfo));
      })();
      this.byBranch.set(branch, p);
    }
    return p;
  }
};

// ../winnow/src/gitlab.ts
function mrInfo(m) {
  const open = m.state === "opened" || m.state === "locked";
  const closedAt = m.merged_at ?? m.closed_at ?? null;
  return {
    number: m.iid,
    state: open ? "open" : "closed",
    merged: m.state === "merged",
    closedAt: !open && closedAt ? new Date(closedAt) : null,
    headRef: m.source_branch,
    title: m.title
  };
}
var GitLabMrs = class {
  constructor(path, env, fetchFn, api) {
    this.path = path;
    this.fetchFn = fetchFn;
    this.api = api;
    this.headers = authHeaders2("gitlab", env);
    this.project = `${api}/projects/${encodeURIComponent(path)}`;
  }
  path;
  fetchFn;
  api;
  platform = "gitlab";
  byNumber = /* @__PURE__ */ new Map();
  byBranch = /* @__PURE__ */ new Map();
  access = null;
  /** The project's numeric id, from GET /projects/:id: a branch lookup only accepts MRs from it. */
  projectId = null;
  project_ = null;
  listAccess = null;
  headers;
  project;
  get(url) {
    return requestJson2(this.fetchFn, url, { headers: this.headers, redirect: "error" });
  }
  info() {
    this.project_ ??= this.get(this.project).then(
      (p) => p ?? null,
      () => null
    );
    return this.project_;
  }
  id() {
    this.projectId ??= this.info().then((p) => typeof p?.id === "number" ? p.id : void 0);
    return this.projectId;
  }
  repoAccess() {
    this.access ??= this.id().then((id) => id !== void 0);
    return this.access;
  }
  async defaultBranch() {
    const b = (await this.info())?.default_branch;
    return typeof b === "string" && b ? b : void 0;
  }
  /**
   * `GET /projects/:id/merge_requests?state=all&per_page=1` answered 200 with an MR: the token
   * can read merge requests. A public project whose MRs are members-only answers 200 to
   * `GET /projects/:id` with no token, and 404 for each MR; that 404 proves nothing.
   */
  prAccess() {
    this.listAccess ??= this.get(`${this.project}/merge_requests${qs2({ state: "all", per_page: 1 })}`).then(
      (list) => Array.isArray(list) && list.length > 0,
      () => false
    );
    return this.listAccess;
  }
  getPull(iid) {
    let p = this.byNumber.get(iid);
    if (!p) {
      p = this.get(`${this.project}/merge_requests/${iid}`).then(mrInfo, (e) => {
        if (e instanceof HttpError2 && e.status === 404) return null;
        throw e;
      });
      this.byNumber.set(iid, p);
    }
    return p;
  }
  /**
   * Merge requests whose source branch is `branch` IN THIS PROJECT: an open one (asked for on
   * its own, `state=opened`), else the closed or merged one that closed last. A fork can
   * have a branch of the same name, and its merged or closed MR must never decide this project's
   * preview, so an MR counts only when its `source_project_id` is this project's id (and a
   * record without a source branch or project never counts). GitLab names no fork owner the way
   * GitHub's `owner:branch` does, so fork MRs are found only through an explicit MR number.
   */
  findByBranch(branch) {
    let p = this.byBranch.get(branch);
    if (!p) {
      const url = (state) => `${this.project}/merge_requests${qs2({ source_branch: branch, state, order_by: "updated_at", sort: "desc", per_page: 100 })}`;
      p = (async () => {
        const id = await this.id();
        if (id === void 0) throw new Error("GitLab project id unknown (GET /projects/:id failed)");
        const exact = (list) => (Array.isArray(list) ? list : []).filter((m) => m.source_branch === branch && m.source_project_id === id);
        const isOpen = (m) => m.state === "opened" || m.state === "locked";
        const open = exact(await this.get(url("opened"))).find(isOpen);
        if (open) return mrInfo(open);
        const all = exact(await this.get(url("all")));
        const stillOpen = all.find(isOpen);
        if (stillOpen) return mrInfo(stillOpen);
        return lastClosed(all.map(mrInfo));
      })();
      this.byBranch.set(branch, p);
    }
    return p;
  }
};

// ../winnow/src/providers/cloudflare.ts
function cfHeaders(settings, env, provider) {
  const token = requireEnv(env, String(settings.options.token_env ?? "CLOUDFLARE_API_TOKEN"), provider);
  return { authorization: `Bearer ${token}` };
}
function createCloudflarePages(settings, env, fetchFn) {
  const account = requireOption(settings, "cloudflare_pages", "account_id");
  const project = requireOption(settings, "cloudflare_pages", "project_name");
  const headers = cfHeaders(settings, env, "cloudflare_pages");
  const base = `${ENDPOINTS.cloudflare.base}/accounts/${encodeURIComponent(account)}/pages/projects/${encodeURIComponent(project)}/deployments`;
  return {
    id: "cloudflare_pages",
    supportsDelete: true,
    async list() {
      const out = [];
      for (let page = 1; page <= 100; page++) {
        const res = await requestJson2(fetchFn, `${base}${qs2({ env: "preview", page, per_page: 25 })}`, {
          headers
        });
        const items = res.result ?? [];
        for (const d of items) {
          if (d.environment !== "preview") continue;
          out.push({
            provider: "cloudflare_pages",
            id: d.id,
            name: `${project}@${d.deployment_trigger?.metadata?.branch ?? "?"}:${d.id.slice(0, 8)}`,
            url: d.url,
            createdAt: d.created_on ? new Date(d.created_on) : null,
            gitBranch: d.deployment_trigger?.metadata?.branch,
            meta: { commit: d.deployment_trigger?.metadata?.commit_hash, aliases: d.aliases ?? [] }
          });
        }
        const info = res.result_info;
        const lastPage = info?.total_pages ? page >= info.total_pages : items.length < 25;
        if (lastPage || items.length === 0) break;
      }
      return out;
    },
    async delete(r) {
      await requestJson2(fetchFn, `${base}/${encodeURIComponent(r.id)}?force=true`, { method: "DELETE", headers });
    }
  };
}
function createCloudflareWorkers(settings, env, fetchFn) {
  const account = requireOption(settings, "cloudflare_workers", "account_id");
  const script = requireOption(settings, "cloudflare_workers", "script_name");
  const headers = cfHeaders(settings, env, "cloudflare_workers");
  const base = `${ENDPOINTS.cloudflare.base}/accounts/${encodeURIComponent(account)}/workers/scripts/${encodeURIComponent(script)}/versions`;
  return {
    id: "cloudflare_workers",
    supportsDelete: false,
    async list() {
      const out = [];
      for (let page = 1; page <= 100; page++) {
        const res = await requestJson2(fetchFn, `${base}${qs2({ page, per_page: 50 })}`, {
          headers
        });
        const items = res.result?.items ?? [];
        for (const v of items) {
          const tag = v.annotations?.["workers/tag"];
          const message = v.annotations?.["workers/message"];
          out.push({
            provider: "cloudflare_workers",
            id: v.id,
            name: `${script}#${v.number}${tag ? ` (${tag})` : ""}`,
            createdAt: v.metadata?.created_on ? new Date(v.metadata.created_on) : null,
            gitBranch: void 0,
            protected: out.length === 0 && page === 1,
            // latest version
            meta: { number: v.number, source: v.metadata?.source, tag, message, label: [tag, message].filter(Boolean).join(" ") }
          });
        }
        const info = res.result_info;
        const lastPage = info?.total_pages ? page >= info.total_pages : items.length < 50;
        if (lastPage || items.length === 0) break;
      }
      return out;
    },
    async delete() {
      throw new Error("cloudflare_workers: no documented API to delete a Worker version; report-only");
    }
  };
}

// ../winnow/src/providers/fly.ts
function createFly(settings, env, fetchFn) {
  const token = requireEnv(env, String(settings.options.token_env ?? "FLY_API_TOKEN"), "fly");
  const base = ENDPOINTS.fly.base;
  const headers = { authorization: `Bearer ${token}` };
  const mode = String(settings.options.mode ?? "apps");
  const listMachines = (app) => requestJson2(fetchFn, `${base}/v1/apps/${encodeURIComponent(app)}/machines`, { headers });
  if (mode === "machines") {
    const app = settings.options.app;
    if (!app) throw new ConfigError2('providers.fly.app is required when mode is "machines"');
    const metaKey = String(settings.options.pr_metadata_key ?? "pr");
    return {
      id: "fly",
      supportsDelete: true,
      async list() {
        const machines = await listMachines(String(app)) ?? [];
        return machines.map((m) => {
          const fromMeta = m.config?.metadata?.[metaKey];
          return {
            provider: "fly",
            id: m.id,
            name: `${app}/${m.name}`,
            createdAt: m.created_at ? new Date(m.created_at) : null,
            prNumber: fromMeta && /^\d+$/.test(fromMeta) ? Number(fromMeta) : void 0,
            meta: { app, state: m.state, kind: "machine" }
          };
        });
      },
      async delete(r) {
        await requestJson2(
          fetchFn,
          `${base}/v1/apps/${encodeURIComponent(String(app))}/machines/${encodeURIComponent(r.id)}?force=true`,
          { method: "DELETE", headers }
        );
      }
    };
  }
  if (mode !== "apps") throw new ConfigError2(`providers.fly.mode must be "apps" or "machines", got "${mode}"`);
  const orgSlug = String(settings.options.org_slug ?? "personal");
  if (!settings.options.app_pattern) {
    throw new ConfigError2("providers.fly.app_pattern is required (a regex that only matches preview app names)");
  }
  const appPattern = new RegExp(String(settings.options.app_pattern));
  return {
    id: "fly",
    supportsDelete: true,
    async list() {
      const res = await requestJson2(
        fetchFn,
        `${base}/v1/apps${qs2({ org_slug: orgSlug })}`,
        { headers }
      );
      const out = [];
      for (const a of res.apps ?? []) {
        if (!appPattern.test(a.name)) continue;
        const machines = await listMachines(a.name) ?? [];
        const times = machines.map((m) => Date.parse(m.created_at)).filter((t) => Number.isFinite(t));
        out.push({
          provider: "fly",
          id: a.name,
          name: a.name,
          createdAt: times.length ? new Date(Math.min(...times)) : null,
          meta: { kind: "app", machine_count: a.machine_count ?? machines.length }
        });
      }
      return out;
    },
    async delete(r) {
      await requestJson2(fetchFn, `${base}/v1/apps/${encodeURIComponent(r.id)}?force=true`, { method: "DELETE", headers });
    }
  };
}

// ../winnow/src/providers/gitlab.ts
function createGitLabEnvironments(settings, env, fetchFn, config) {
  const fromHost = config?.host?.platform === "gitlab" ? config.host : void 0;
  const projectOpt = settings.options.project;
  const project = projectOpt !== void 0 ? checkPath2("gitlab", String(projectOpt)) : fromHost?.path;
  if (!project) throw new ConfigError2("providers.gitlab_environments.project is required (or name the repository with gitlab.project)");
  const api = settings.options.url !== void 0 ? gitlabApi2(String(settings.options.url)) : fromHost?.api ?? gitlabApi2(void 0);
  const token = requireEnv(env, String(settings.options.token_env ?? "GITLAB_TOKEN"), "gitlab_environments");
  let pattern;
  try {
    pattern = new RegExp(String(settings.options.name_pattern ?? "^review/"));
  } catch (e) {
    throw new ConfigError2(`providers.gitlab_environments.name_pattern: ${e.message}`);
  }
  const base = `${api}/projects/${encodeURIComponent(project)}/environments`;
  const headers = { "private-token": token };
  const get = (url) => requestJson2(fetchFn, url, { headers, redirect: "error" });
  return {
    id: "gitlab_environments",
    supportsDelete: true,
    async list() {
      const out = [];
      for (let page = 1; page <= 50; page++) {
        const items = await get(`${base}${qs2({ states: "available", per_page: 100, page })}`) ?? [];
        for (const e of items) {
          if (!pattern.test(e.name)) continue;
          const tier = e.tier ?? "";
          const detail = await get(`${base}/${encodeURIComponent(String(e.id))}`);
          const d = detail ?? e;
          const ref = d.last_deployment?.ref ?? d.last_deployment?.deployable?.pipeline?.ref ?? void 0;
          const mrRef = /^refs\/merge-requests\/(\d+)\/(?:head|merge|train)$/.exec(ref ?? "");
          out.push({
            provider: "gitlab_environments",
            id: String(e.id),
            name: e.name,
            url: e.external_url ?? void 0,
            createdAt: e.created_at ? new Date(e.created_at) : null,
            prNumber: mrRef ? Number(mrRef[1]) : void 0,
            gitBranch: mrRef ? void 0 : ref || void 0,
            protected: tier === "production" || tier === "staging",
            meta: { tier, state: e.state, auto_stop_at: e.auto_stop_at ?? null }
          });
        }
        if (items.length < 100) break;
      }
      return out;
    },
    async delete(r) {
      if (!/^\d+$/.test(r.id)) throw new Error(`not a GitLab environment id: ${r.id}`);
      await requestJson2(fetchFn, `${base}/${r.id}/stop`, { method: "POST", headers, redirect: "error" });
    }
  };
}

// ../winnow/src/providers/neon.ts
function createNeon(settings, env, fetchFn) {
  const projectId = requireOption(settings, "neon", "project_id");
  const token = requireEnv(env, String(settings.options.token_env ?? "NEON_API_KEY"), "neon");
  const base = ENDPOINTS.neon.base;
  const headers = { authorization: `Bearer ${token}` };
  return {
    id: "neon",
    supportsDelete: true,
    async list() {
      const out = [];
      let cursor;
      for (let page = 0; page < 100; page++) {
        const res = await requestJson2(
          fetchFn,
          `${base}/projects/${encodeURIComponent(projectId)}/branches${qs2({ limit: 100, cursor })}`,
          { headers }
        );
        for (const b of res.branches ?? []) {
          out.push({
            provider: "neon",
            id: b.id,
            name: b.name,
            createdAt: b.created_at ? new Date(b.created_at) : null,
            protected: Boolean(b.default || b.primary || b.protected),
            meta: { parent_id: b.parent_id }
          });
        }
        const next = res.pagination?.next;
        if (!next || next === cursor || (res.branches ?? []).length === 0) break;
        cursor = next;
      }
      return out;
    },
    async delete(r) {
      await requestJson2(fetchFn, `${base}/projects/${encodeURIComponent(projectId)}/branches/${encodeURIComponent(r.id)}`, {
        method: "DELETE",
        headers
      });
    }
  };
}

// ../winnow/src/providers/railway.ts
var RAILWAY_LIST_QUERY = `query environments($projectId: String!, $isEphemeral: Boolean) {
  environments(projectId: $projectId, isEphemeral: $isEphemeral) {
    edges { node { id name createdAt } }
  }
}`;
var RAILWAY_DELETE_MUTATION = `mutation environmentDelete($id: String!) {
  environmentDelete(id: $id)
}`;
function createRailway(settings, env, fetchFn) {
  const projectId = requireOption(settings, "railway", "project_id");
  const tokenKind = String(settings.options.token_kind ?? "account");
  const token = requireEnv(env, String(settings.options.token_env ?? "RAILWAY_TOKEN"), "railway");
  const headers = tokenKind === "project" ? { "project-access-token": token } : { authorization: `Bearer ${token}` };
  const ephemeralOnly = settings.options.ephemeral_only !== false;
  async function gql(query, variables) {
    const res = await requestJson2(fetchFn, ENDPOINTS.railway.base, {
      method: "POST",
      headers,
      body: { query, variables }
    });
    if (res.errors?.length) {
      throw new HttpError2(200, ENDPOINTS.railway.base, "POST", res.errors.map((e) => e.message).join("; "));
    }
    return res.data;
  }
  return {
    id: "railway",
    supportsDelete: true,
    async list() {
      const data = await gql(RAILWAY_LIST_QUERY, {
        projectId,
        isEphemeral: ephemeralOnly ? true : void 0
      });
      return (data.environments?.edges ?? []).map(
        ({ node }) => ({
          provider: "railway",
          id: node.id,
          name: node.name,
          createdAt: node.createdAt ? new Date(node.createdAt) : null,
          protected: node.name.toLowerCase() === "production"
        })
      );
    },
    async delete(r) {
      await gql(RAILWAY_DELETE_MUTATION, { id: r.id });
    }
  };
}

// ../winnow/src/providers/supabase.ts
function createSupabase(settings, env, fetchFn) {
  const projectRef = requireOption(settings, "supabase", "project_ref");
  const token = requireEnv(env, String(settings.options.token_env ?? "SUPABASE_ACCESS_TOKEN"), "supabase");
  const base = ENDPOINTS.supabase.base;
  const headers = { authorization: `Bearer ${token}` };
  return {
    id: "supabase",
    supportsDelete: true,
    async list() {
      const branches = await requestJson2(
        fetchFn,
        `${base}/v1/projects/${encodeURIComponent(projectRef)}/branches`,
        { headers }
      );
      return (branches ?? []).map((b) => ({
        provider: "supabase",
        // Delete takes the branch's own project ref; fall back to the deprecated id.
        id: b.project_ref || b.id,
        name: b.name,
        createdAt: b.created_at ? new Date(b.created_at) : null,
        prNumber: b.pr_number ?? void 0,
        gitBranch: b.git_branch ?? void 0,
        protected: Boolean(b.is_default || b.persistent),
        meta: { status: b.status, branch_id: b.id }
      }));
    },
    async delete(r) {
      await requestJson2(fetchFn, `${base}/v1/branches/${encodeURIComponent(r.id)}`, { method: "DELETE", headers });
    }
  };
}

// ../winnow/src/providers/vercel.ts
function createVercel(settings, env, fetchFn) {
  const projectId = requireOption(settings, "vercel", "project_id");
  const teamId = settings.options.team_id ? String(settings.options.team_id) : void 0;
  const token = requireEnv(env, String(settings.options.token_env ?? "VERCEL_TOKEN"), "vercel");
  const base = ENDPOINTS.vercel.base;
  const headers = { authorization: `Bearer ${token}` };
  return {
    id: "vercel",
    supportsDelete: true,
    async list() {
      const out = [];
      let until;
      for (let page = 0; page < 100; page++) {
        const res = await requestJson2(
          fetchFn,
          `${base}/v7/deployments${qs2({ projectId, teamId, limit: 100, until })}`,
          { headers }
        );
        for (const d of res.deployments ?? []) {
          const state = d.readyState ?? d.state;
          if (state === "DELETED") continue;
          if (d.target || d.customEnvironment) continue;
          const prId = d.meta?.githubPrId ?? d.meta?.gitlabMergeRequestIid ?? d.meta?.bitbucketPrId;
          out.push({
            provider: "vercel",
            id: d.uid,
            name: d.url ?? d.uid,
            url: d.url ? `https://${d.url}` : void 0,
            createdAt: new Date(d.created ?? d.createdAt ?? 0),
            prNumber: prId && /^\d+$/.test(prId) ? Number(prId) : void 0,
            gitBranch: d.meta?.githubCommitRef ?? d.meta?.gitlabCommitRef ?? d.meta?.bitbucketCommitRef,
            headOwner: d.meta?.githubCommitOrg,
            // The repository the Vercel GitHub integration built it from: PR numbers are only
            // looked up in that repository (a project re-linked from another repo keeps old previews).
            repo: d.meta?.githubOrg && d.meta?.githubRepo ? { platform: "github", path: `${d.meta.githubOrg}/${d.meta.githubRepo}` } : void 0,
            meta: { state }
          });
        }
        const next = res.pagination?.next;
        if (!next || next === until) break;
        until = next;
      }
      return out;
    },
    async delete(r) {
      await requestJson2(fetchFn, `${base}/v13/deployments/${encodeURIComponent(r.id)}${qs2({ teamId })}`, {
        method: "DELETE",
        headers
      });
    }
  };
}

// ../winnow/src/providers/index.ts
var FACTORIES = {
  neon: createNeon,
  supabase: createSupabase,
  vercel: createVercel,
  fly: createFly,
  railway: createRailway,
  cloudflare_pages: createCloudflarePages,
  cloudflare_workers: createCloudflareWorkers,
  gitlab_environments: createGitLabEnvironments
};
function createProviders(config, env, fetchFn, only) {
  const out = [];
  const errors = [];
  for (const [id, settings] of Object.entries(config.providers)) {
    if (!settings.enabled) continue;
    if (only?.length && !only.includes(id)) continue;
    const factory = FACTORIES[id];
    if (!factory) throw new ConfigError2(`no provider "${id}"`);
    try {
      out.push(factory(settings, env, fetchFn, config));
    } catch (e) {
      if (!(e instanceof MissingTokenError)) throw e;
      errors.push({ provider: id, error: e.message });
    }
  }
  return { providers: out, errors };
}

// ../winnow/src/winnow.ts
function prSource(host, env, fetchFn) {
  if (host.platform === "gitlab") return new GitLabMrs(host.path, env, fetchFn, host.api);
  if (host.platform === "bitbucket") return new BitbucketPrs(host.path, env, fetchFn, host.api);
  const [owner, name] = host.path.split("/");
  return new GitHubPrs(owner, name, env.GITHUB_TOKEN, fetchFn, host.api);
}
async function plan(opts) {
  const env = opts.env ?? process.env;
  const fetchFn = opts.fetch ?? globalThis.fetch;
  const now = opts.now ?? /* @__PURE__ */ new Date();
  const created = opts.providerInstances ? { providers: opts.providerInstances, errors: [] } : createProviders(opts.config, env, fetchFn, opts.providers);
  const providers = created.providers;
  const repo = opts.config.repo;
  const host = opts.config.host ?? (repo ? { platform: "github", path: `${repo.owner}/${repo.name}`, api: apiFor2("github") } : void 0);
  const github = host ? prSource(host, env, fetchFn) : null;
  const protectedBranches = opts.config.protectedBranches ?? DEFAULT_PROTECTED_BRANCHES.map(branchGlob);
  const verdicts = [];
  const errors = [...created.errors];
  for (const provider of providers) {
    const configured = opts.config.providers[provider.id];
    if (!configured) continue;
    let settings = opts.pr !== void 0 ? { ...configured, graceAfterCloseMs: 0 } : configured;
    if (opts.reapOpen !== void 0) settings = { ...settings, reapOpen: opts.reapOpen };
    try {
      const resources = await provider.list();
      for (const r of resources) {
        const v = await classify(r, { settings, provider, github, protect: opts.config.protect, protectedBranches, now });
        if (opts.pr !== void 0 && v.prNumber !== opts.pr) continue;
        verdicts.push(v);
      }
    } catch (e) {
      errors.push({ provider: provider.id, error: e.message });
    }
  }
  const notes = [];
  if (github && host && verdicts.some((v) => v.unverified)) {
    const t = TERMS2[host.platform];
    const probe = host.platform === "github" ? "GET /repos/{owner}/{repo}" : host.platform === "gitlab" ? "GET /projects/:id" : "GET /repositories/{workspace}/{repo}";
    notes.push(
      `${t.label} repo access to ${host.path} could not be verified with this token (${probe} did not return 200): ${t.pr} state is unverified, so no preview was classified pr-merged, pr-closed or pr-missing and those previews are kept.`
    );
  }
  return { generatedAt: now, verdicts, errors, notes, providers, platform: host?.platform ?? "github" };
}
async function apply(p, opts) {
  if (!opts.yes) throw new Error("apply needs explicit confirmation (--yes)");
  if (opts.maxDeletes !== void 0 && !(Number.isSafeInteger(opts.maxDeletes) && opts.maxDeletes >= 0)) {
    throw new Error(`maxDeletes must be a whole number 0 or more, got ${String(opts.maxDeletes)}`);
  }
  const byId = new Map(p.providers.map((x) => [x.id, x]));
  const results = [];
  let deleted = 0;
  for (const v of p.verdicts) {
    if (v.action !== "delete") continue;
    if (opts.maxDeletes !== void 0 && deleted >= opts.maxDeletes) {
      results.push({ verdict: v, deleted: false, error: `skipped: max-deletes ${opts.maxDeletes} reached` });
      continue;
    }
    const provider = byId.get(v.resource.provider);
    try {
      if (!provider) throw new Error(`provider ${v.resource.provider} not loaded`);
      await provider.delete(v.resource);
      deleted++;
      results.push({ verdict: v, deleted: true });
    } catch (e) {
      results.push({ verdict: v, deleted: false, error: e.message });
    }
  }
  return results;
}

// ../winnow/src/report.ts
function prCell(v, platform = "github") {
  const ref = TERMS2[platform].ref;
  if (v.pr) return `${ref}${v.pr.number} ${v.pr.state === "closed" ? v.pr.merged ? "merged" : "closed" : "open"}`;
  if (v.prNumber !== void 0) return `${ref}${v.prNumber} ?`;
  return "-";
}
function rows(verdicts, results, platform) {
  const res = new Map(results?.map((r) => [r.verdict, r]));
  return verdicts.map((v) => {
    const r = res.get(v);
    const outcome = r ? r.deleted ? "deleted" : `failed: ${r.error}` : v.action;
    return {
      provider: v.resource.provider,
      name: v.resource.name,
      pr: prCell(v, platform),
      age: formatAge(v.ageMs),
      reasons: v.reasons.join(", ") || "-",
      action: outcome + (v.note && !r ? ` (${v.note})` : "")
    };
  });
}
function summaryLine(p, results) {
  const orphans = p.verdicts.filter((v) => v.orphan).length;
  const toDelete = p.verdicts.filter((v) => v.action === "delete").length;
  const reportOnly = p.verdicts.filter((v) => v.action === "report-only").length;
  const parts = [`${p.verdicts.length} preview resources`, `${orphans} orphans`, `${toDelete} to delete`];
  if (reportOnly) parts.push(`${reportOnly} report-only`);
  if (results) {
    parts.push(`${results.filter((r) => r.deleted).length} deleted`);
    const failed = results.filter((r) => !r.deleted).length;
    if (failed) parts.push(`${failed} failed`);
  }
  if (p.errors.length) parts.push(`${p.errors.length} provider errors`);
  return parts.join(" \xB7 ");
}
function render(p, format, opts = {}) {
  const shown = opts.showKept ? p.verdicts : p.verdicts.filter((v) => v.orphan);
  if (format === "json") {
    return JSON.stringify(
      {
        tool: BRAND2.product,
        version: BRAND2.version,
        generatedAt: p.generatedAt.toISOString(),
        platform: p.platform ?? "github",
        mode: opts.results ? "apply" : "plan",
        summary: summaryLine(p, opts.results),
        verdicts: p.verdicts.map((v) => {
          const r = opts.results?.find((x) => x.verdict === v);
          return {
            provider: v.resource.provider,
            id: v.resource.id,
            name: v.resource.name,
            url: v.resource.url,
            createdAt: v.resource.createdAt?.toISOString() ?? null,
            ageHours: v.ageMs === null ? null : Math.round(v.ageMs / 36e4) / 10,
            pr: v.pr ?? (v.prNumber !== void 0 ? { number: v.prNumber } : null),
            orphan: v.orphan,
            reasons: v.reasons,
            action: v.action,
            note: v.note,
            result: r ? { deleted: r.deleted, error: r.error } : void 0
          };
        }),
        errors: p.errors,
        notes: p.notes
      },
      null,
      2
    );
  }
  const table = rows(shown, opts.results, p.platform);
  const header = ["provider", "name", "pr", "age", "reasons", "action"];
  const title = `${BRAND2.displayName} ${opts.results ? "apply" : "plan"}: ${summaryLine(p, opts.results)}`;
  const errs = p.errors.map((e) => `error: ${e.provider}: ${e.error}`);
  if (format === "markdown") {
    const lines2 = [`### ${title}`, ""];
    if (table.length) {
      lines2.push(`| ${header.join(" | ")} |`, `| ${header.map(() => "---").join(" | ")} |`);
      for (const r of table) lines2.push(`| ${header.map((h) => mdText2(r[h])).join(" | ")} |`);
    } else lines2.push("No orphaned preview environments.");
    if (errs.length) lines2.push("", ...errs.map((e) => `- ${mdText2(e)}`));
    if (p.notes.length) lines2.push("", ...p.notes.map((n) => `- ${mdText2(n)}`));
    if (!opts.results && table.some((r) => r.action.startsWith("delete"))) {
      lines2.push("", "_Plan only. Run `apply --yes` to delete._");
    }
    return lines2.join("\n");
  }
  const widths = header.map((h) => Math.min(60, Math.max(h.length, ...table.map((r) => oneLine2(r[h]).length))));
  const fmt = (cells) => cells.map((c, i) => oneLine2(c).slice(0, 60).padEnd(widths[i])).join("  ").trimEnd();
  const lines = [title, ""];
  if (table.length) {
    lines.push(fmt([...header]), fmt(widths.map((w) => "-".repeat(w))));
    for (const r of table) lines.push(fmt(header.map((h) => r[h])));
  } else lines.push("No orphaned preview environments.");
  if (errs.length) lines.push("", ...errs.map(oneLine2));
  if (p.notes.length) lines.push("", ...p.notes.map((n) => oneLine2(`note: ${n}`)));
  return lines.join("\n");
}

// ../winnow/src/run.ts
var HELP2 = `${BRAND2.displayName} ${BRAND2.version}: find and delete orphaned preview environments.

Usage:
  ${BRAND2.product} plan  [options]          List orphans (default; changes nothing)
  ${BRAND2.product} apply --yes [options]    Delete orphans marked "delete"

Options:
  -c, --config <path>      Config file (default ${BRAND2.configFile})
  -f, --format <fmt>       text | markdown | json (default text); with json, errors are JSON too
      --pr <number>        Only resources mapped to this PR or MR (for the on-close workflow); --mr is the same
  -p, --provider <id>      Limit to provider(s); repeatable. One of: ${PROVIDER_IDS.join(", ")}
      --show-kept          Also list resources that are kept
      --max-deletes <n>    Stop after n deletions (apply only)
      --reap-open          Let TTL delete previews of PRs that are still open (default: never)
      --fail-on-orphans    Exit 1 from plan when deletable orphans exist
      --yes                Required by apply
  -h, --help | -v, --version

The repository is github.repo, gitlab.project or bitbucket.repo in the config, else the CI's own
variables (GitHub Actions, GitLab CI, Bitbucket Pipelines), else the origin of this clone.
Tokens are read from the environment: GITHUB_TOKEN, GITLAB_TOKEN, BITBUCKET_TOKEN (with
BITBUCKET_EMAIL for an Atlassian API token), NEON_API_KEY, SUPABASE_ACCESS_TOKEN,
VERCEL_TOKEN, FLY_API_TOKEN, RAILWAY_TOKEN, CLOUDFLARE_API_TOKEN, GITLAB_TOKEN for
gitlab_environments (each overridable with token_env).
A provider whose token is missing is skipped and reported; the others still run (exit 1).
Docs: ${BRAND2.docsUrl}`;
function wantsJson2(argv) {
  return argv.some((a, i) => a === "--format=json" || a === "-fjson" || (a === "--format" || a === "-f") && argv[i + 1] === "json");
}
async function run2(argv, io = {}) {
  const out = io.stdout ?? ((s) => process.stdout.write(s + "\n"));
  const err = io.stderr ?? ((s) => process.stderr.write(s + "\n"));
  const outcome = { code: 0, orphans: 0, toDelete: 0, deleted: 0, failed: 0, markdown: "", providerErrors: 0 };
  const json = wantsJson2(argv);
  const fail = (code, message, kind = code === 2 ? "usage" : "error") => {
    if (json) out(JSON.stringify({ error: { kind, message: oneLine2(message.split("\n\n")[0] ?? message) }, code }));
    err(message);
    return { ...outcome, code };
  };
  let args;
  try {
    args = parseArgs2({
      args: argv,
      allowPositionals: true,
      options: {
        config: { type: "string", short: "c" },
        format: { type: "string", short: "f" },
        pr: { type: "string" },
        mr: { type: "string" },
        provider: { type: "string", short: "p", multiple: true },
        "show-kept": { type: "boolean" },
        "max-deletes": { type: "string" },
        "fail-on-orphans": { type: "boolean" },
        "reap-open": { type: "boolean" },
        yes: { type: "boolean", short: "y" },
        help: { type: "boolean", short: "h" },
        version: { type: "boolean", short: "v" }
      }
    });
  } catch (e) {
    return fail(2, `${e.message}

${HELP2}`);
  }
  const { values, positionals } = args;
  if (values.help) return out(HELP2), outcome;
  if (values.version) return out(BRAND2.version), outcome;
  const command = positionals[0] ?? "plan";
  if (command !== "plan" && command !== "apply") {
    return fail(2, `unknown command "${command}"

${HELP2}`);
  }
  const format = values.format ?? "text";
  if (!["text", "markdown", "json"].includes(format)) {
    return fail(2, `--format must be text, markdown or json`);
  }
  if (command === "apply" && !values.yes) {
    return fail(2, 'apply deletes resources; re-run with --yes to confirm (run "plan" first to review).');
  }
  const providers = values.provider ?? [];
  for (const p of providers) {
    if (!PROVIDER_IDS.includes(p)) {
      return fail(2, `unknown provider "${p}"`);
    }
  }
  const prArg = values.pr ?? values.mr;
  if (prArg !== void 0 && !/^[1-9]\d{0,9}$/.test(prArg)) {
    return fail(2, "--pr must be a PR (MR) number");
  }
  const pr = prArg !== void 0 ? Number(prArg) : void 0;
  const maxArg = values["max-deletes"];
  if (maxArg !== void 0 && !/^\d{1,9}$/.test(maxArg)) {
    return fail(2, `--max-deletes must be a whole number 0 or more, got "${oneLine2(maxArg)}"`);
  }
  const max = maxArg !== void 0 ? Number(maxArg) : void 0;
  try {
    const env = io.env ?? process.env;
    const cwd = io.cwd ?? process.cwd();
    const config = await loadConfig2(resolve2(cwd, values.config ?? BRAND2.configFile), env);
    if (!config.host && !config.repo) {
      const origin = originRepo2(cwd);
      if (origin) {
        config.host = { ...origin, api: apiFor2(origin.platform) };
        if (origin.platform === "github") {
          const [owner, name] = origin.path.split("/");
          config.repo = { owner, name };
        }
      }
    }
    const reapOpen = values["reap-open"] ? true : void 0;
    const p = await plan({ config, env, fetch: io.fetch, now: io.now, pr, providers, reapOpen });
    outcome.providerErrors = p.errors.length;
    outcome.orphans = p.verdicts.filter((v) => v.orphan).length;
    outcome.toDelete = p.verdicts.filter((v) => v.action === "delete").length;
    let results;
    if (command === "apply") {
      results = await apply(p, { yes: true, maxDeletes: max });
      outcome.deleted = results.filter((r) => r.deleted).length;
      outcome.failed = results.filter((r) => !r.deleted).length;
    }
    out(render(p, format, { results, showKept: values["show-kept"] }));
    outcome.markdown = render(p, "markdown", { results, showKept: values["show-kept"] });
    if (p.errors.length || outcome.failed) outcome.code = 1;
    else if (command === "plan" && values["fail-on-orphans"] && outcome.toDelete > 0) outcome.code = 1;
    return outcome;
  } catch (e) {
    const msg = oneLine2(e.message);
    return e instanceof ConfigError2 ? fail(2, `config error: ${msg}`, "config") : fail(1, `error: ${msg}`);
  }
}

// src/brand.ts
var BRAND3 = {
  /** Suite name, shown in the help. */
  suite: "Chaffbroom",
  /** The command (the npm bin) and the npm package name. */
  bin: "chaffbroom",
  npmName: "chaffbroom",
  version: "0.5.0",
  repoUrl: "https://github.com/chaffbroom/chaffbroom",
  winnow: {
    displayName: "Chaffbroom Winnow",
    actionRepo: "chaffbroom/winnow",
    /** The moving major tag: follows every release. Opt-in; init pins pinnedRef. */
    actionRef: "chaffbroom/winnow@v0",
    sourceActionRef: "chaffbroom/chaffbroom/winnow@v0",
    /** What init writes: the commit of the Action repo's v<pinnedVersion> tag. */
    pinnedRef: "chaffbroom/winnow@58b7023f748c41544ba4c979b13e2dedc6de8eac",
    pinnedVersion: "0.5.0",
    configFile: ".winnow.yml",
    docsUrl: "https://github.com/chaffbroom/chaffbroom/tree/main/winnow#readme"
  },
  tollbook: {
    displayName: "Chaffbroom Tollbook",
    actionRepo: "chaffbroom/tollbook",
    /** The moving major tag: follows every release. Opt-in; init pins pinnedRef. */
    actionRef: "chaffbroom/tollbook@v0",
    sourceActionRef: "chaffbroom/chaffbroom/tollbook@v0",
    /** What init writes: the commit of the Action repo's v<pinnedVersion> tag. */
    pinnedRef: "chaffbroom/tollbook@6da0cdcb1968cf400aea507daf7e3e33bddd3be9",
    pinnedVersion: "0.5.0",
    configFile: ".tollbook.yml",
    docsUrl: "https://github.com/chaffbroom/chaffbroom/tree/main/tollbook#readme"
  }
};

// ../tollbook/src/git.ts
import { execFileSync as execFileSync3 } from "node:child_process";
function githubRepo(dir) {
  try {
    const url = execFileSync3("git", ["-C", dir, "config", "--get", "remote.origin.url"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return /github\.com[:/]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(url)?.[1];
  } catch {
    return void 0;
  }
}

// src/init.ts
import { existsSync as existsSync2, readdirSync, readFileSync as readFileSync4, statSync } from "node:fs";

// src/safe-write.ts
import { closeSync, constants, lstatSync, mkdirSync, openSync, realpathSync, writeSync } from "node:fs";
import { isAbsolute, join, normalize, relative, sep } from "node:path";
var UnsafePathError = class extends Error {
};
function inspect(root, rel) {
  try {
    checkRel(rel);
    let cur = root;
    const parts = normalize(rel).split(sep);
    for (let i = 0; i < parts.length; i++) {
      cur = join(cur, parts[i]);
      let st;
      try {
        st = lstatSync(cur);
      } catch {
        return "missing";
      }
      if (st.isSymbolicLink()) return "unsafe";
      const last = i === parts.length - 1;
      if (last ? !st.isFile() : !st.isDirectory()) return "unsafe";
    }
    return "file";
  } catch {
    return "unsafe";
  }
}
function safeWrite(root, rel, content, overwrite) {
  checkRel(rel);
  const realRoot = realpathSync(root);
  const parts = normalize(rel).split(sep);
  let cur = root;
  for (const dir of parts.slice(0, -1)) {
    cur = join(cur, dir);
    let st;
    try {
      st = lstatSync(cur);
    } catch {
      mkdirSync(cur);
      st = lstatSync(cur);
    }
    if (st.isSymbolicLink() || !st.isDirectory()) throw new UnsafePathError(`${relative(root, cur)} is not a plain directory; refusing to write through it`);
  }
  const inside = relative(realRoot, realpathSync(cur));
  if (inside.startsWith("..") || isAbsolute(inside)) throw new UnsafePathError(`${rel} resolves outside ${root}`);
  const target = join(cur, parts.at(-1));
  let flags = constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW;
  try {
    const st = lstatSync(target);
    if (st.isSymbolicLink() || !st.isFile()) throw new UnsafePathError(`${rel} is not a plain file; refusing to overwrite it`);
    if (!overwrite) throw new UnsafePathError(`${rel} exists`);
    flags = constants.O_WRONLY | constants.O_TRUNC | constants.O_NOFOLLOW;
  } catch (e) {
    if (e instanceof UnsafePathError) throw e;
  }
  const fd = openSync(target, flags, 420);
  try {
    writeSync(fd, content);
  } finally {
    closeSync(fd);
  }
}
function checkRel(rel) {
  const n = normalize(rel);
  if (!rel || isAbsolute(rel) || n === ".." || n.startsWith(`..${sep}`) || n.split(sep).includes("..")) throw new UnsafePathError(`unsafe path: ${rel}`);
}

// src/init.ts
var import_yaml3 = __toESM(require_dist(), 1);
import { join as join2, resolve as resolve3 } from "node:path";
import { parseArgs as parseArgs3 } from "node:util";

// ../winnow/examples/.winnow.yml
var winnow_default = `# Example config. Copy to the repo root as .winnow.yml and keep only the providers you use.
version: 1
github:
  repo: your-org/your-repo        # defaults to $GITHUB_REPOSITORY in Actions
# On GitLab, instead:   gitlab: { project: your-group/your-project }   (url: for a self-managed server;
#                       defaults to $CI_PROJECT_PATH on $CI_SERVER_URL in GitLab CI)
# On Bitbucket:         bitbucket: { repo: your-workspace/your-repo }  (defaults to $BITBUCKET_REPO_FULL_NAME)

defaults:
  ttl: 7d                         # delete PR previews older than this ("never" to disable) -- but see reap_open
  grace_after_close: 1h           # wait this long after a PR closes/merges before reaping
  reap_unmapped: false            # resources with no PR (none found) are listed, never deleted, whatever
                                  # their age; true lets the TTL delete them (and only then)
  reap_open: false                # TTL never deletes a preview whose PR is still open (or whose PR state
                                  # is unknown); true lets it. Merged/closed/missing-PR rules ignore this.
                                  # Booleans are true or false, unquoted: "false", no and off are errors.

protect:                          # names or git branches that are never touched (exact)
  - main
  - staging

protected_branches:               # long-lived branches, never reaped (\`*\` matches anything); the
  - main                          # repository's default branch is always protected too. Left out,
  - master                        # this is the default list.
  - develop
  - staging
  - production
  - release/*

providers:
  neon:
    project_id: your-neon-project-id
    ttl: 3d
    branch_pattern: '^preview/(.+)$'   # Neon's Vercel integration names branches preview/<git-branch>

  supabase:
    project_ref: yourprojectref         # PR number comes from the branch's pr_number / git_branch

  vercel:
    project_id: prj_yourproject
    team_id: team_yourteam
    ttl: 14d                            # PR number from meta.githubPrId

  fly:
    mode: apps                          # one app per PR
    org_slug: your-org
    app_pattern: '^yourapp-pr-\\d+$'     # required: only names matching this are in scope

  railway:
    project_id: your-railway-project-id # only ephemeral (PR) environments are listed; PR number is
                                        # read from the environment NAME (pr_pattern) -- Railway's PR
                                        # naming is unverified, check \`winnow plan\` before \`apply\`
    token_kind: account                 # or "project" (uses the Project-Access-Token header)

  cloudflare_pages:
    account_id: your-account-id
    project_name: your-pages-project

  cloudflare_workers:                   # report-only: Cloudflare has no version delete API, never deleted
    account_id: your-account-id
    script_name: your-worker
    ttl: 30d

  gitlab_environments:                  # GitLab review apps: "delete" stops the environment (runs its on_stop job)
    project: your-group/your-project    # defaults to gitlab.project
    name_pattern: '^review/'            # only these; production and staging tiers are never touched
`;

// templates/tollbook-pr.yml
var tollbook_pr_default = "# Written by `npx chaffbroom init`. Chaffbroom Tollbook posts what GitHub Actions cost on each\n# pull request (reruns and cancelled runs included) as one sticky comment, updated after each\n# workflow below finishes. It uses GITHUB_TOKEN only.\n#\n# For a budget gate that shows as a check on the PR, add the `cost` job to your PR workflow\n# instead: see examples/workflows/tollbook-pr.yml in the Chaffbroom repository.\nname: Chaffbroom Tollbook PR\n\non:\n  workflow_run:\n    workflows: [\"CI\"]           # the workflows that run on your pull requests\n    types: [completed]\n\npermissions:\n  actions: read\n  contents: read\n  pull-requests: write\n\nconcurrency:\n  group: pr-cost-${{ github.event.workflow_run.head_branch }}\n  cancel-in-progress: false     # the newest run reports; nothing is cancelled\n\njobs:\n  cost:\n    # Only runs made for a PR in this repository (fork PRs are not listed on the run).\n    if: github.event.workflow_run.event == 'pull_request' && github.event.workflow_run.pull_requests[0] != null\n    runs-on: ubuntu-slim\n    steps:\n      - uses: actions/checkout@fbc6f3992d24b796d5a048ff273f7fcc4a7b6c09 # v5.1.0\n        with:\n          persist-credentials: false\n      # Pinned to the commit of a release, so a moved tag cannot change what runs. @v0\n      # instead takes every 0.x release as it comes out.\n      - uses: chaffbroom/tollbook@6da0cdcb1968cf400aea507daf7e3e33bddd3be9 # v0.5.0\n        with:\n          mode: pr\n";

// templates/tollbook-weekly.yml
var tollbook_weekly_default = '# Written by `npx chaffbroom init`. Chaffbroom Tollbook\'s weekly summary: the most expensive\n# workflows and the rerun waste of the last 7 days, in the job summary and as an issue.\nname: Chaffbroom Tollbook weekly\n\non:\n  schedule:\n    - cron: "0 7 * * 1"         # Mondays 07:00 UTC\n  workflow_dispatch:\n\npermissions:\n  actions: read\n  contents: read\n  issues: write\n  pull-requests: read           # to name the PRs of merged branches\n\njobs:\n  summary:\n    runs-on: ubuntu-slim\n    steps:\n      - uses: actions/checkout@fbc6f3992d24b796d5a048ff273f7fcc4a7b6c09 # v5.1.0\n        with:\n          persist-credentials: false\n      # Pinned to the commit of a release, so a moved tag cannot change what runs. @v0\n      # instead takes every 0.x release as it comes out.\n      - uses: chaffbroom/tollbook@6da0cdcb1968cf400aea507daf7e3e33bddd3be9 # v0.5.0\n        with:\n          mode: weekly\n          days: "7"\n          top: "5"\n          issue: "true"             # also opens an issue; the job summary always has it\n';

// templates/winnow.yml
var winnow_default2 = "# Written by `npx chaffbroom init`. Chaffbroom Winnow deletes preview environments whose pull\n# request is merged, closed or missing, or that are past their TTL (rules in .winnow.yml).\n#\n# It starts in plan mode: each run lists what it would delete in the job summary and deletes\n# nothing. When the plan looks right, set WINNOW_MODE below to apply. A manual run can pick\n# the mode either way (Actions > Chaffbroom Winnow > Run workflow).\nname: Chaffbroom Winnow\n\non:\n  schedule:\n    - cron: \"17 3 * * *\"        # nightly: everything past its TTL or orphaned\n  pull_request_target:          # the base branch's workflow and .winnow.yml; the PR's code never runs\n    types: [closed]             # as soon as a PR closes or merges: only that PR's previews\n  workflow_dispatch:\n    inputs:\n      mode:\n        description: plan or apply\n        default: plan\n\nenv:\n  WINNOW_MODE: plan             # plan lists, apply deletes\n\npermissions:\n  contents: read\n  pull-requests: read\n\nconcurrency:\n  group: preview-cleanup\n  cancel-in-progress: false\n\njobs:\n  winnow:\n    # On a PR close: only PRs from this repository into the default branch (fork PRs' previews go\n    # in the nightly sweep). The provider tokens are secrets of the environment \"winnow\", which\n    # only the default branch may use, so no other branch's workflow or config can reach them.\n    if: >-\n      github.event_name != 'pull_request_target' ||\n      (github.event.pull_request.head.repo.full_name == github.repository &&\n       github.event.pull_request.base.ref == github.event.repository.default_branch)\n    environment: winnow\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@fbc6f3992d24b796d5a048ff273f7fcc4a7b6c09 # v5.1.0\n        with:\n          ref: ${{ github.event.repository.default_branch }}   # .winnow.yml as it is on the default branch\n          persist-credentials: false\n      # Pinned to the commit of a release, so a moved tag cannot change what runs. @v0\n      # instead takes every 0.x release as it comes out.\n      - uses: chaffbroom/winnow@58b7023f748c41544ba4c979b13e2dedc6de8eac # v0.5.0\n        with:\n          mode: ${{ inputs.mode || env.WINNOW_MODE }}\n          yes: ${{ (inputs.mode || env.WINNOW_MODE) == 'apply' }}\n          pr: ${{ github.event.pull_request.number }}\n          max-deletes: \"50\"\n          neon-api-key: ${{ secrets.NEON_API_KEY }}\n          supabase-access-token: ${{ secrets.SUPABASE_ACCESS_TOKEN }}\n          vercel-token: ${{ secrets.VERCEL_TOKEN }}\n          fly-api-token: ${{ secrets.FLY_API_TOKEN }}\n          railway-token: ${{ secrets.RAILWAY_TOKEN }}\n          cloudflare-api-token: ${{ secrets.CLOUDFLARE_API_TOKEN }}\n";

// src/platforms.ts
import { createHash } from "node:crypto";

// ../bitbucket/bitbucket-pipelines.yml
var bitbucket_pipelines_default2 = '# Chaffbroom for Bitbucket Pipelines: the steps to merge into your bitbucket-pipelines.yml.\n# Bitbucket has no remote include, so `npx chaffbroom init --platform bitbucket` writes this file\n# when the repository has no bitbucket-pipelines.yml yet, and otherwise prints the parts to merge.\n#\n# Repository variable (Repository settings > Pipelines > Repository variables, Secured), which\n# every pipeline of the repository can read, PR pipelines included:\n#   BITBUCKET_TOKEN   a REPOSITORY access token with Pull requests: Write and Pipelines: Read\n#                     (Issues: Write for the weekly issue), and nothing more\n# Deployment variables of the deployment environment chaffbroom-winnow (Repository settings >\n# Deployments; on Premium, restrict it to the main branch), Secured, read only by the Winnow step:\n#   WINNOW_BITBUCKET_TOKEN   a repository access token with Pull requests: Read\n#   NEON_API_KEY, VERCEL_TOKEN, ...   the preview providers\' tokens\n# Schedules (Repository settings > Pipelines > Schedules): the custom pipelines\n# chaffbroom-tollbook-weekly (weekly) and chaffbroom-winnow (daily).\n# CHAFFBROOM, a repository variable, replaces the command below (default: the npm package at the\n# version this file was written for).\n\ndefinitions:\n  steps:\n    # Chaffbroom Tollbook: what this PR\'s pipelines cost in build minutes, as one PR comment.\n    # Put it last in the pull-requests pipeline. Bitbucket stops a pipeline at its first failed\n    # step, so the comment is updated when the steps before it pass; a failed run is counted\n    # the next time. With TOLLBOOK_BUDGET (USD) set, the step fails when the PR costs more.\n    - step: &chaffbroom-tollbook\n        name: Chaffbroom Tollbook\n        image: node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a\n        clone:\n          depth: 1\n        script:\n          - set -- pr --comment --out tollbook.md\n          - if [ -n "$TOLLBOOK_BUDGET" ]; then set -- "$@" --budget "$TOLLBOOK_BUDGET"; fi\n          - ${CHAFFBROOM:-npx --yes chaffbroom@0.5.0} tollbook "$@"\n        artifacts:\n          - tollbook.md\n    # The weekly summary: in the log and as the artifact tollbook-weekly.md (an issue too when\n    # the repository\'s issue tracker is on).\n    - step: &chaffbroom-tollbook-weekly\n        name: Chaffbroom Tollbook weekly\n        image: node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a\n        clone:\n          depth: 1\n        script:\n          - ${CHAFFBROOM:-npx --yes chaffbroom@0.5.0} tollbook weekly --days 7 --top 5 --issue --out tollbook-weekly.md\n        artifacts:\n          - tollbook-weekly.md\n    # Chaffbroom Winnow: plan lists what it would delete and deletes nothing. Set the repository\n    # variable WINNOW_MODE to apply when the plan looks right.\n    # Its tokens are deployment variables of chaffbroom-winnow, so PR pipelines never get them.\n    - step: &chaffbroom-winnow\n        name: Chaffbroom Winnow\n        deployment: chaffbroom-winnow\n        image: node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a\n        clone:\n          depth: 1\n        script:\n          - if [ -n "${WINNOW_BITBUCKET_TOKEN:-}" ]; then export BITBUCKET_TOKEN="$WINNOW_BITBUCKET_TOKEN"; fi\n          - if [ "$WINNOW_MODE" = "apply" ]; then set -- apply --yes; else set -- plan; fi\n          - ${CHAFFBROOM:-npx --yes chaffbroom@0.5.0} winnow "$@" --max-deletes 50\n\npipelines:\n  pull-requests:\n    \'**\':\n      # your PR steps first, then:\n      - step: *chaffbroom-tollbook\n  custom:\n    chaffbroom-tollbook-weekly:\n      - step: *chaffbroom-tollbook-weekly\n    chaffbroom-winnow:\n      - step: *chaffbroom-winnow\n';

// ../gitlab/templates/tollbook.yml
var tollbook_default = `# Chaffbroom Tollbook for GitLab CI: what the merge request's pipelines cost (GitLab.com compute
# minutes, retried and cancelled jobs included) as one sticky MR note, and an optional budget
# gate that fails the pipeline. It runs last (.post), also when earlier jobs failed.
# Token: CI/CD variable TOLLBOOK_GITLAB_TOKEN (falls back to GITLAB_TOKEN), masked: a PROJECT
# access token with the Reporter role and the api scope (read_api with comment: false), short
# expiry. Merge request pipelines run on unprotected refs, so this one variable cannot be
# protected; keep it to that Reporter token, which can read the project and post notes, nothing
# more. Never run a fork's MR pipeline in this project: its code would get the variable.
spec:
  inputs:
    stage:
      default: .post
      description: The stage of the cost job. .post runs after every other stage.
    budget:
      default: ""
      description: Fail the job (and the pipeline) when the MR's CI costs more than this many USD. Empty means no gate.
    comment:
      type: boolean
      default: true
      description: Create or update the sticky MR note.
    image:
      default: node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a
      description: Any image with Node 20 or newer and npx (default node:22-alpine, pinned by digest).
    command:
      default: "npx --yes chaffbroom@0.5.0"
      description: How to run the Chaffbroom CLI (the npm package, pinned to a version).
---
chaffbroom-tollbook:
  stage: $[[ inputs.stage ]]
  image: $[[ inputs.image ]]
  variables:
    GIT_DEPTH: "1"
    TOLLBOOK_BUDGET: "$[[ inputs.budget ]]"
    TOLLBOOK_COMMENT: "$[[ inputs.comment ]]"
  rules:
    # Merge request pipelines, and branch pipelines of a branch with an open MR.
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
      when: always
    - if: $CI_PIPELINE_SOURCE == "push" && $CI_OPEN_MERGE_REQUESTS
      when: always
  script:
    - if [ -n "\${TOLLBOOK_GITLAB_TOKEN:-}" ]; then export GITLAB_TOKEN="$TOLLBOOK_GITLAB_TOKEN"; fi
    - set -- mr --out tollbook.md
    - if [ "$TOLLBOOK_COMMENT" = "true" ]; then set -- "$@" --comment; fi
    - if [ -n "$TOLLBOOK_BUDGET" ]; then set -- "$@" --budget "$TOLLBOOK_BUDGET"; fi
    - $[[ inputs.command ]] tollbook "$@"
  artifacts:
    when: always
    expire_in: 30 days
    paths: [tollbook.md]
`;

// ../gitlab/templates/tollbook-weekly.yml
var tollbook_weekly_default2 = '# Chaffbroom Tollbook weekly summary for GitLab CI: the most expensive pipelines and the\n# retried-job waste of the last days, in the job log, as an artifact and as an issue.\n# Runs in scheduled pipelines whose schedule description contains "tollbook", and from\n# Build > Pipelines > Run pipeline, on protected refs only (the default branch). Token: CI/CD\n# variable TOLLBOOK_GITLAB_TOKEN (falls back to GITLAB_TOKEN): a project access token, Reporter,\n# api scope (read_api without the issue).\nspec:\n  inputs:\n    stage:\n      default: test\n      description: The stage of the job (one your pipeline has).\n    days:\n      default: "7"\n    top:\n      default: "5"\n    issue:\n      type: boolean\n      default: true\n      description: Also open an issue labelled tollbook.\n    image:\n      default: node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a\n    command:\n      default: "npx --yes chaffbroom@0.5.0"\n---\nchaffbroom-tollbook-weekly:\n  stage: $[[ inputs.stage ]]\n  image: $[[ inputs.image ]]\n  variables:\n    GIT_DEPTH: "1"\n    TOLLBOOK_ISSUE: "$[[ inputs.issue ]]"\n  rules:\n    - if: $CI_COMMIT_REF_PROTECTED != "true"\n      when: never\n    - if: $CI_PIPELINE_SOURCE == "schedule" && $CI_PIPELINE_SCHEDULE_DESCRIPTION =~ /tollbook/i\n    - if: $CI_PIPELINE_SOURCE == "web"\n      when: manual\n      allow_failure: true\n  script:\n    - if [ -n "${TOLLBOOK_GITLAB_TOKEN:-}" ]; then export GITLAB_TOKEN="$TOLLBOOK_GITLAB_TOKEN"; fi\n    - set -- weekly --days "$[[ inputs.days ]]" --top "$[[ inputs.top ]]" --out tollbook-weekly.md\n    - if [ "$TOLLBOOK_ISSUE" = "true" ]; then set -- "$@" --issue; fi\n    - $[[ inputs.command ]] tollbook "$@"\n  artifacts:\n    when: always\n    expire_in: 90 days\n    paths: [tollbook-weekly.md]\n';

// ../gitlab/templates/winnow.yml
var winnow_default3 = '# Chaffbroom Winnow for GitLab CI: deletes preview environments whose merge request is merged,\n# closed or missing, or that are past their TTL (rules in .winnow.yml). Plan mode lists and\n# deletes nothing; set mode: apply when the plan looks right.\n# Runs only on protected refs (the default branch): in scheduled pipelines whose description\n# contains "winnow", from Build > Pipelines > Run pipeline, and (on_default_branch: true) after\n# each merge into the default branch. Never in merge request pipelines.\n# Tokens, each a PROTECTED and masked CI/CD variable, so no MR or branch pipeline sees them:\n# WINNOW_GITLAB_TOKEN (falls back to GITLAB_TOKEN): a project access token, Reporter and\n# read_api (Developer and api only for gitlab_environments, which stops environments), and each\n# preview provider\'s token (NEON_API_KEY, VERCEL_TOKEN, ...).\nspec:\n  inputs:\n    stage:\n      default: test\n      description: The stage of the job (one your pipeline has).\n    mode:\n      default: plan\n      options: [plan, apply]\n    max_deletes:\n      default: "50"\n    on_default_branch:\n      type: boolean\n      default: false\n      description: Also sweep after each push to the default branch (a merged MR).\n    image:\n      default: node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a\n    command:\n      default: "npx --yes chaffbroom@0.5.0"\n---\nchaffbroom-winnow:\n  stage: $[[ inputs.stage ]]\n  image: $[[ inputs.image ]]\n  resource_group: chaffbroom-winnow\n  variables:\n    GIT_DEPTH: "1"\n    WINNOW_MODE: $[[ inputs.mode ]]\n    WINNOW_ON_DEFAULT_BRANCH: "$[[ inputs.on_default_branch ]]"\n  rules:\n    # Protected refs only: the protected variables are there, and no MR or feature branch runs it.\n    - if: $CI_COMMIT_REF_PROTECTED != "true" || $CI_PIPELINE_SOURCE == "merge_request_event"\n      when: never\n    - if: $CI_PIPELINE_SOURCE == "schedule" && $CI_PIPELINE_SCHEDULE_DESCRIPTION =~ /winnow/i\n    - if: $CI_PIPELINE_SOURCE == "web"\n      when: manual\n      allow_failure: true\n    - if: $WINNOW_ON_DEFAULT_BRANCH == "true" && $CI_PIPELINE_SOURCE == "push" && $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH\n  script:\n    - if [ -n "${WINNOW_GITLAB_TOKEN:-}" ]; then export GITLAB_TOKEN="$WINNOW_GITLAB_TOKEN"; fi\n    - if [ "$WINNOW_MODE" = "apply" ]; then set -- apply --yes; else set -- plan; fi\n    - $[[ inputs.command ]] winnow "$@" --max-deletes "$[[ inputs.max_deletes ]]"\n';

// src/platforms.ts
var GITLAB_FILE = `.gitlab/${BRAND3.npmName}.yml`;
var BB_WEEKLY = `${BRAND3.npmName}-tollbook-weekly`;
var BB_WINNOW = `${BRAND3.npmName}-winnow`;
var GITLAB_TEMPLATES = { tollbook: tollbook_default, "tollbook-weekly": tollbook_weekly_default2, winnow: winnow_default3 };
function integrity(text) {
  return `sha256-${createHash("sha256").update(text, "utf8").digest("base64")}`;
}
function templateUrl(name, version = BRAND3.version) {
  const [org, repo] = BRAND3.repoUrl.replace(/^https:\/\/github\.com\//, "").split("/");
  return `https://raw.githubusercontent.com/${org}/${repo}/v${version}/gitlab/templates/${name}.yml`;
}
function gitlabIncludes(opts) {
  const entry = (name, inputs = []) => [`  - remote: ${templateUrl(name)}`, `    integrity: ${integrity(GITLAB_TEMPLATES[name])}`, ...inputs.length ? ["    inputs:", ...inputs.map((i) => `      ${i}`)] : []].join("\n");
  const parts = [];
  if (opts.tollbook) {
    parts.push(entry("tollbook", ['# budget: "5"            # USD; the job (and the pipeline) fails above it']));
    parts.push(entry("tollbook-weekly", ["# stage: test           # a stage your pipeline has"]));
  }
  if (opts.winnow) parts.push(entry("winnow", ["mode: plan               # plan lists, apply deletes", "# stage: test", "# on_default_branch: true   # also sweep after each merge"]));
  return [
    `# Written by \`npx ${BRAND3.npmName} init --platform gitlab\`. ${BRAND3.suite} for GitLab CI: the templates from`,
    `# ${BRAND3.repoUrl} (gitlab/templates) at v${BRAND3.version}, checked against their SHA-256,`,
    "# so a moved tag cannot change what runs (GitLab 17.9 or newer for integrity:).",
    "# Add to .gitlab-ci.yml:",
    "#   include:",
    `#     - local: ${GITLAB_FILE}`,
    "include:",
    parts.join("\n"),
    ""
  ].join("\n");
}
var GITLAB_CI_NEW = `# Written by \`npx ${BRAND3.npmName} init --platform gitlab\`.
include:
  - local: ${GITLAB_FILE}
`;
var bitbucketPipelines = () => bitbucket_pipelines_default2;
function gitlabNext(o) {
  const r = o.repo ? ` -R ${o.repo}` : "";
  const lines = [];
  let n = 1;
  if (o.hasCi) {
    lines.push(`  ${n++}. Add to .gitlab-ci.yml (it was not changed):`, "       include:", `         - local: ${GITLAB_FILE}`);
  }
  lines.push(
    `  ${n++}. CI/CD variables (Settings > CI/CD > Variables, or glab, which asks for each value). Use PROJECT access`,
    "     tokens (role Reporter), never a personal one, and never one api token for every job:"
  );
  if (o.tollbook) {
    lines.push(
      "     TOLLBOOK_GITLAB_TOKEN: project access token, Reporter, scope api (read_api with comment: false), masked.",
      "       MR pipelines run on unprotected refs, so it cannot be protected: keep it to that Reporter token.",
      `       glab variable set TOLLBOOK_GITLAB_TOKEN --masked${r}`
    );
  }
  if (o.winnow) {
    const envs = o.secrets.includes("GITLAB_TOKEN");
    lines.push(
      `     WINNOW_GITLAB_TOKEN: project access token, ${envs ? "Developer, scope api (gitlab_environments stops environments)" : "Reporter, scope read_api"}, protected and masked.`,
      "     and each preview provider's token, protected and masked (Winnow runs only on protected refs, so no MR",
      "     or branch pipeline sees them):",
      `       glab variable set WINNOW_GITLAB_TOKEN --masked --protected${r}`
    );
    for (const s of o.secrets.filter((x) => x !== "GITLAB_TOKEN")) lines.push(`       glab variable set ${s} --masked --protected${r}`);
  }
  lines.push("     Never run a fork's MR pipeline in this project: its code would get the unprotected variables.");
  if (o.tollbook || o.winnow) {
    lines.push(`  ${n++}. Schedules (Build > Pipeline schedules); the jobs run in a schedule whose description names them:`);
    if (o.tollbook) lines.push(`       glab schedule create --cron "0 7 * * 1" --description "${BRAND3.tollbook.displayName} weekly" --ref main${r}`);
    if (o.winnow) lines.push(`       glab schedule create --cron "17 3 * * *" --description "${BRAND3.winnow.displayName}" --ref main${r}`);
  }
  if (o.winnow) lines.push(`     Winnow runs in plan mode (it lists, it deletes nothing) until you set mode: apply in ${GITLAB_FILE}.`);
  lines.push(
    `  ${n++}. Commit and push. The MR cost note comes from the next merge request pipeline (and branch pipelines of`,
    "     a branch with an open MR). A pipeline that would hold only the .post cost job is never created."
  );
  return lines;
}
function bitbucketNext(o) {
  const lines = [];
  let n = 1;
  if (o.hasPipelines) {
    lines.push(
      `  ${n++}. Merge the steps above into bitbucket-pipelines.yml (it was not changed): the definitions, the`,
      "     Tollbook step last in your pull-requests pipeline, and the custom pipelines."
    );
  }
  lines.push(
    `  ${n++}. Repository settings > Pipelines > Repository variables, Secured (every pipeline reads these, PR ones too):`,
    "       BITBUCKET_TOKEN   a REPOSITORY access token: Pull requests: Write, Pipelines: Read (Issues: Write for the",
    "                         weekly issue). Not an Atlassian API token: that one acts as your account everywhere."
  );
  if (o.winnow) {
    lines.push(
      `  ${n++}. Repository settings > Deployments: an environment ${BB_WINNOW} (on Premium, restricted to the main`,
      "     branch). Its deployment variables, Secured, reach only the Winnow step:",
      "       WINNOW_BITBUCKET_TOKEN   a repository access token: Pull requests: Read"
    );
    for (const s of o.secrets.filter((x) => x !== "BITBUCKET_TOKEN")) lines.push(`       ${s}`);
  }
  if (o.tollbook || o.winnow) {
    lines.push(`  ${n++}. Repository settings > Pipelines > Schedules:`);
    if (o.tollbook) lines.push(`       custom: ${BB_WEEKLY}, weekly`);
    if (o.winnow) lines.push(`       custom: ${BB_WINNOW}, daily`);
  }
  if (o.winnow) lines.push("     Winnow runs in plan mode (it lists, it deletes nothing) until the deployment variable WINNOW_MODE is apply.");
  lines.push(
    `  ${n++}. Commit and push. Bitbucket stops a pipeline at its first failed step, so the PR comment is updated when`,
    "     the steps before it pass. Bitbucket keeps issues off by default: the weekly summary is in the step log and",
    "     the tollbook-weekly.md artifact, and an issue only when the issue tracker is on."
  );
  return lines;
}

// src/init.ts
var PROVIDER_SECRETS = {
  neon: { label: "Neon", secret: "NEON_API_KEY", input: "neon-api-key" },
  supabase: { label: "Supabase", secret: "SUPABASE_ACCESS_TOKEN", input: "supabase-access-token" },
  vercel: { label: "Vercel", secret: "VERCEL_TOKEN", input: "vercel-token" },
  fly: { label: "Fly.io", secret: "FLY_API_TOKEN", input: "fly-api-token" },
  railway: { label: "Railway", secret: "RAILWAY_TOKEN", input: "railway-token" },
  cloudflare_pages: { label: "Cloudflare Pages", secret: "CLOUDFLARE_API_TOKEN", input: "cloudflare-api-token" },
  cloudflare_workers: { label: "Cloudflare Workers", secret: "CLOUDFLARE_API_TOKEN", input: "cloudflare-api-token" },
  // GitLab only: the project's own GitLab token (api scope), which the GitLab jobs have anyway.
  gitlab_environments: { label: "GitLab environments", secret: "GITLAB_TOKEN", input: "" }
};
var INIT_HELP = `${BRAND3.bin} init: write the CI setup for ${BRAND3.winnow.displayName} and ${BRAND3.tollbook.displayName}
(GitHub workflows, GitLab CI includes or Bitbucket Pipelines steps).

Usage: ${BRAND3.bin} init [--yes | --dry-run] [--platform github|gitlab|bitbucket] [options]

It shows the files it would write and writes nothing until you add --yes. It never asks for
or writes a secret: it prints the \`gh secret set --env winnow\` lines (GitHub) or the CI/CD
variables to add (GitLab, Bitbucket) for the tokens.

  -y, --yes              Write the files
      --dry-run          Show the files and write nothing (wins over --yes)
  -p, --provider ID      Preview providers for Winnow (repeatable or comma-separated):
                         ${PROVIDER_IDS.join(", ")}.
                         Default: what the repository shows (vercel.json, fly.toml, ...)
      --platform P       github, gitlab or bitbucket. Default: the origin remote's host, else
                         .gitlab-ci.yml or bitbucket-pipelines.yml if there is one, else github
      --only TOOL        Only winnow or only tollbook
      --pr-workflow NAME Workflow whose runs Tollbook costs (repeatable). Default: every
                         workflow in .github/workflows that runs on pull_request
      --dir PATH         Repository root (default: the current directory)
      --force            Overwrite files that exist and differ
  -h, --help

Files: ${BRAND3.winnow.configFile}, and on GitHub .github/workflows/winnow.yml, tollbook-pr.yml and
tollbook-weekly.yml; on GitLab ${GITLAB_FILE} (and .gitlab-ci.yml when there is none); on
Bitbucket bitbucket-pipelines.yml when there is none (else the steps are printed to merge).
Exit codes: 0 ok, 2 usage error.`;
var WORKFLOWS = join2(".github", "workflows");
function detectProviders(dir) {
  const found = [];
  const has = (f) => existsSync2(join2(dir, f));
  const read = (f) => {
    try {
      return readFileSync4(join2(dir, f), "utf8");
    } catch {
      return "";
    }
  };
  for (const f of ["vercel.json", ".vercel/project.json"]) if (has(f)) {
    found.push({ id: "vercel", why: f });
    break;
  }
  if (has("fly.toml")) found.push({ id: "fly", why: "fly.toml" });
  for (const f of ["railway.json", "railway.toml"]) if (has(f)) {
    found.push({ id: "railway", why: f });
    break;
  }
  if (has("supabase/config.toml")) found.push({ id: "supabase", why: "supabase/config.toml" });
  for (const f of ["wrangler.toml", "wrangler.json", "wrangler.jsonc"]) {
    if (!has(f)) continue;
    found.push({ id: /pages_build_output_dir/.test(read(f)) ? "cloudflare_pages" : "cloudflare_workers", why: f });
    break;
  }
  for (const f of ["package.json", ".env.example", ".env.sample", ".env.template"]) {
    if (/neon\.tech|@neondatabase\//.test(read(f))) {
      found.push({ id: "neon", why: f });
      break;
    }
  }
  return found;
}
var PUSH_TYPES = ["opened", "synchronize", "reopened"];
function scanPrWorkflows(dir) {
  const wf = join2(dir, WORKFLOWS);
  const names = [];
  const skipped = [];
  if (!existsSync2(wf)) return { names, skipped };
  for (const f of readdirSync(wf).sort()) {
    if (!/\.ya?ml$/.test(f) || ["tollbook-pr.yml", "tollbook-weekly.yml", "winnow.yml"].includes(f)) continue;
    let doc;
    try {
      doc = (0, import_yaml3.parse)(readFileSync4(join2(wf, f), "utf8"));
    } catch {
      continue;
    }
    if (!doc || typeof doc !== "object") continue;
    const on = doc.on;
    const triggers = typeof on === "string" ? [[on, null]] : Array.isArray(on) ? on.map((e) => [String(e), null]) : on && typeof on === "object" ? Object.entries(on) : [];
    const pr = triggers.filter(([e]) => e === "pull_request" || e === "pull_request_target");
    if (!pr.length) continue;
    const name = doc.name;
    const label = typeof name === "string" && name.trim() ? name.trim() : `${WORKFLOWS}/${f}`.replaceAll("\\", "/");
    const onPush = pr.some(([, cfg]) => {
      const types = cfg && typeof cfg === "object" ? cfg.types : void 0;
      const list = typeof types === "string" ? [types] : Array.isArray(types) ? types.map(String) : void 0;
      return !list || list.some((t) => PUSH_TYPES.includes(t));
    });
    (onPush ? names : skipped).push(label);
  }
  return { names, skipped };
}
function winnowConfig(providers, repo, platform = "github") {
  const lines = winnow_default.split("\n");
  const start = lines.findIndex((l) => l === "providers:");
  const head = lines.slice(0, start + 1);
  head[0] = `# Written by \`npx ${BRAND3.npmName} init\`. Fill in the ids below, then check with \`npx ${BRAND3.npmName} winnow plan\`.`;
  if (repo && platform === "github") {
    const i = head.findIndex((l) => /^  repo: /.test(l));
    if (i >= 0) head[i] = head[i].replace(/repo: \S+/, `repo: ${repo}`);
  }
  if (platform !== "github") {
    const g = head.findIndex((l) => l === "github:");
    const end = head.findIndex((l, i) => i > g && l.trim() === "");
    const block = platform === "gitlab" ? ["gitlab:", `  project: ${repo ?? "your-group/your-project"}        # defaults to $CI_PROJECT_PATH in GitLab CI; url: for a self-managed server`] : ["bitbucket:", `  repo: ${repo ?? "your-workspace/your-repo"}        # defaults to $BITBUCKET_REPO_FULL_NAME in Bitbucket Pipelines`];
    if (g >= 0) head.splice(g, (end > g ? end : g + 1) - g, ...block);
  }
  const blocks = [];
  let current;
  for (const line of lines.slice(start + 1)) {
    const m = /^  ([a-z_]+):/.exec(line);
    if (m) {
      current = { id: m[1], lines: [] };
      if (providers.includes(current.id)) blocks.push(current.lines);
    }
    current?.lines.push(line);
  }
  const body = blocks.map((b) => {
    while (b.length && !b[b.length - 1].trim()) b.pop();
    return b.join("\n");
  });
  return `${head.join("\n")}
${body.join("\n\n")}
`;
}
function winnowWorkflow(providers) {
  const keep = new Set(providers.map((p) => PROVIDER_SECRETS[p].input));
  const all = new Set(Object.values(PROVIDER_SECRETS).map((p) => p.input));
  return winnow_default2.split("\n").filter((l) => {
    const m = /^\s+([a-z-]+): \$\{\{ secrets\./.exec(l);
    return !m || !all.has(m[1]) || keep.has(m[1]);
  }).join("\n");
}
function tollbookPrWorkflow(workflows) {
  return tollbook_pr_default.replace(/^(\s+workflows: )\[[^\]\n]*\]/m, (_, a) => `${a}${JSON.stringify(workflows)}`);
}
var tollbookWeeklyWorkflow = () => tollbook_weekly_default;
function plan2(dir, path, content, force) {
  const at = inspect(dir, path);
  if (at === "unsafe") return { path, content, status: "refuse" };
  if (at === "missing") return { path, content, status: "create" };
  const now = readFileSync4(join2(dir, path), "utf8");
  if (now === content) return { path, content, status: "unchanged" };
  return { path, content, status: force ? "overwrite" : "keep" };
}
async function init(argv, io = {}) {
  const out = io.stdout ?? ((s) => process.stdout.write(s + "\n"));
  const err = io.stderr ?? ((s) => process.stderr.write(s + "\n"));
  let v;
  try {
    v = parseArgs3({
      args: argv,
      allowPositionals: false,
      options: {
        yes: { type: "boolean", short: "y" },
        "dry-run": { type: "boolean" },
        provider: { type: "string", short: "p", multiple: true },
        only: { type: "string" },
        platform: { type: "string" },
        "pr-workflow": { type: "string", multiple: true },
        dir: { type: "string" },
        force: { type: "boolean" },
        help: { type: "boolean", short: "h" }
      }
    }).values;
  } catch (e) {
    err(`${BRAND3.bin} init: ${e.message}`);
    err(`Try: ${BRAND3.bin} init --help`);
    return 2;
  }
  if (v.help) return out(INIT_HELP), 0;
  if (v.only !== void 0 && v.only !== "winnow" && v.only !== "tollbook") {
    err(`${BRAND3.bin} init: --only takes winnow or tollbook, not "${v.only}"`);
    return 2;
  }
  const dir = resolve3(io.cwd ?? process.cwd(), v.dir ?? ".");
  if (!existsSync2(dir) || !statSync(dir).isDirectory()) {
    err(`${BRAND3.bin} init: ${dir} is not a directory`);
    return 2;
  }
  const asked = (v.provider ?? []).flatMap((p) => p.split(",")).map((p) => p.trim()).filter(Boolean);
  const unknown = asked.filter((p) => !PROVIDER_IDS.includes(p));
  if (unknown.length) {
    err(`${BRAND3.bin} init: unknown provider ${unknown.join(", ")} (known: ${PROVIDER_IDS.join(", ")})`);
    return 2;
  }
  const doWinnow = v.only !== "tollbook";
  const doTollbook = v.only !== "winnow";
  const write = Boolean(v.yes) && !v["dry-run"];
  const force = Boolean(v.force);
  if (v.platform !== void 0 && !["github", "gitlab", "bitbucket"].includes(v.platform)) {
    err(`${BRAND3.bin} init: --platform takes github, gitlab or bitbucket, not "${v.platform}"`);
    return 2;
  }
  const origin = originRepo(dir);
  const platform = v.platform ?? origin?.platform ?? (existsSync2(join2(dir, ".gitlab-ci.yml")) ? "gitlab" : existsSync2(join2(dir, "bitbucket-pipelines.yml")) ? "bitbucket" : "github");
  const repo = platform === "github" ? githubRepo(dir) : origin?.platform === platform ? origin.path : void 0;
  if (platform !== "github") return initOther(platform, { dir, repo, asked, doWinnow, doTollbook, write, force, argv, out, err });
  out(`${BRAND3.bin} init: ${dir}${repo ? ` (${repo})` : ""}`);
  if (!existsSync2(join2(dir, ".git"))) out("note: this is not the root of a git repository; the files go here anyway.");
  const files = [];
  let providers = [];
  if (doWinnow) {
    if (asked.length) providers = [...new Set(asked)];
    else {
      const found = detectProviders(dir);
      providers = found.map((f) => f.id);
      if (found.length) out(`Preview providers found: ${found.map((f) => `${f.id} (${f.why})`).join(", ")}`);
    }
    if (providers.length) {
      files.push(plan2(dir, BRAND3.winnow.configFile, winnowConfig(providers, repo), force));
      files.push(plan2(dir, join2(WORKFLOWS, "winnow.yml"), winnowWorkflow(providers), force));
    } else {
      out(`Winnow: no preview provider found (vercel.json, fly.toml, railway.json, supabase/config.toml, wrangler.toml, neon in package.json).`);
      out(`        Name yours with --provider (${PROVIDER_IDS.join(", ")}); Winnow is skipped for now.`);
    }
  }
  if (doTollbook) {
    const named = (v["pr-workflow"] ?? []).map((w) => w.trim()).filter(Boolean);
    const scan = scanPrWorkflows(dir);
    const workflows = named.length ? named : scan.names;
    if (!named.length && scan.skipped.length) {
      out(`Not costed: ${scan.skipped.join(", ")} (no run when a PR is opened or pushed to, e.g. only on close). --pr-workflow NAME costs one anyway.`);
    }
    if (workflows.length) {
      out(`Workflows Tollbook costs: ${workflows.join(", ")}`);
      files.push(plan2(dir, join2(WORKFLOWS, "tollbook-pr.yml"), tollbookPrWorkflow(workflows), force));
    } else {
      out("Tollbook: no workflow here runs when a pull request is opened or pushed to, so the PR cost comment is skipped. Name one with --pr-workflow.");
    }
    files.push(plan2(dir, join2(WORKFLOWS, "tollbook-weekly.yml"), tollbookWeeklyWorkflow(), force));
  }
  out("");
  out("Files:");
  const label = { create: "create   ", unchanged: "unchanged", overwrite: "overwrite", keep: "keep     ", refuse: "REFUSE   " };
  for (const f of files) out(`  ${label[f.status]} ${f.path}${f.status === "keep" ? "   (exists and differs; --force overwrites it)" : f.status === "refuse" ? "   (a symlink or not a plain file on this path; not written)" : ""}`);
  const refused = files.filter((f) => f.status === "refuse");
  if (refused.length) {
    err(`${BRAND3.bin} init: refusing to write through a symlink or non-file path: ${refused.map((f) => f.path).join(", ")}. Nothing was written.`);
    return 1;
  }
  const changes = files.filter((f) => f.status === "create" || f.status === "overwrite");
  if (!write) {
    for (const f of changes) {
      out("");
      out(`--- ${f.path}`);
      out(f.content.replace(/\n$/, ""));
    }
    out("");
    out(v["dry-run"] ? "Dry run: nothing was written." : `Nothing written yet. To write ${changes.length === 1 ? "this file" : "these files"}: npx ${BRAND3.npmName} init --yes${argv.filter((a) => a !== "--yes" && a !== "-y").map((a) => ` ${a}`).join("")}`);
  } else {
    for (const f of changes) {
      try {
        safeWrite(dir, f.path, f.content, f.status === "overwrite");
      } catch (e) {
        err(`${BRAND3.bin} init: ${e.message}`);
        return 1;
      }
      out(`wrote ${f.path}`);
    }
    if (!changes.length) out("Nothing to write.");
  }
  out("");
  out("Next:");
  let step = 1;
  if (providers.length) {
    const secrets = [...new Set(providers.map((p) => PROVIDER_SECRETS[p].secret))];
    out(`  ${step++}. Fill in the ids in ${BRAND3.winnow.configFile}, then try it with the tokens in your environment:`);
    out(`       npx ${BRAND3.npmName} winnow plan`);
    const r = repo ? ` --repo ${repo}` : "";
    const api = `repos/${repo ?? "{owner}/{repo}"}/environments/winnow`;
    out(`  ${step++}. Create the environment "winnow", usable only from the default branch, so no other branch's`);
    out(`     workflow or .winnow.yml can reach the provider tokens (Settings > Environments, or):`);
    out(`       gh api -X PUT ${api} -F "deployment_branch_policy[protected_branches]=false" -F "deployment_branch_policy[custom_branch_policies]=true"`);
    out(`       gh api -X POST ${api}/deployment-branch-policies -f type=branch -f name="$(gh repo view${repo ? ` ${repo}` : ""} --json defaultBranchRef -q .defaultBranchRef.name)"`);
    out(`  ${step++}. Add the provider tokens as secrets of that environment, each with the least access its provider`);
    out(`     allows (${BRAND3.winnow.docsUrl.replace(/#.*$/, "")}#provider-tokens). gh asks for each value; keep them out of files and chat:`);
    for (const s of secrets) out(`       gh secret set ${s} --env winnow${r}`);
    out(`     Winnow runs in plan mode (it lists, it deletes nothing) until you set WINNOW_MODE: apply in ${join2(WORKFLOWS, "winnow.yml")}.`);
  }
  if (doTollbook) out(`  ${step++}. Tollbook needs no secret: it uses the workflow's GITHUB_TOKEN.`);
  out(`  ${step++}. Commit the files, push, and merge them into your default branch. Nothing runs before that:`);
  out(`     GitHub starts scheduled, workflow_run and manually run workflows only from the default branch,`);
  out(`     so the pull request that adds these files gets no cost comment and no cleanup run.`);
  if (doTollbook) {
    out(`     After the merge, the next pull request gets the cost comment. To see the weekly summary at once:`);
    out(`       gh workflow run tollbook-weekly.yml${repo ? ` --repo ${repo}` : ""}`);
  }
  const pins = [...doWinnow && providers.length ? [BRAND3.winnow] : [], ...doTollbook ? [BRAND3.tollbook] : []];
  if (pins.length) {
    out(`The workflows pin ${pins.map((p) => `${p.actionRepo} to the commit of v${p.pinnedVersion}`).join(" and ")}, so a moved tag cannot change`);
    out(`what runs. To take every 0.x release without editing, use ${pins.map((p) => p.actionRef).join(" or ")} instead.`);
  }
  out(`Docs: ${BRAND3.winnow.docsUrl}  ${BRAND3.tollbook.docsUrl}`);
  return 0;
}
function initOther(platform, o) {
  const { dir, repo, out, err } = o;
  out(`${BRAND3.bin} init: ${dir}${repo ? ` (${repo})` : ""}, ${platform === "gitlab" ? "GitLab CI" : "Bitbucket Pipelines"}`);
  if (!existsSync2(join2(dir, ".git"))) out("note: this is not the root of a git repository; the files go here anyway.");
  let providers = [];
  if (o.doWinnow) {
    if (o.asked.length) providers = [...new Set(o.asked)];
    else {
      const found = detectProviders(dir);
      if (platform === "gitlab" && /environment:[\s\S]*?on_stop:/.test(readText(join2(dir, ".gitlab-ci.yml")))) found.push({ id: "gitlab_environments", why: ".gitlab-ci.yml" });
      providers = found.map((f) => f.id);
      if (found.length) out(`Preview providers found: ${found.map((f) => `${f.id} (${f.why})`).join(", ")}`);
    }
    if (platform === "bitbucket" && providers.includes("gitlab_environments")) {
      err(`${BRAND3.bin} init: gitlab_environments is for GitLab projects`);
      return 2;
    }
    if (!providers.length) {
      out(`Winnow: no preview provider found; name yours with --provider (${PROVIDER_IDS.join(", ")}). Winnow is skipped for now.`);
    }
  }
  const winnow = o.doWinnow && providers.length > 0;
  const files = [];
  if (winnow) files.push(plan2(dir, BRAND3.winnow.configFile, winnowConfig(providers, repo, platform), o.force));
  let hasCi = false;
  if (platform === "gitlab") {
    files.push(plan2(dir, GITLAB_FILE, gitlabIncludes({ winnow, tollbook: o.doTollbook }), o.force));
    hasCi = existsSync2(join2(dir, ".gitlab-ci.yml"));
    if (!hasCi) files.push(plan2(dir, ".gitlab-ci.yml", GITLAB_CI_NEW, o.force));
  } else {
    hasCi = existsSync2(join2(dir, "bitbucket-pipelines.yml"));
    if (!hasCi) files.push(plan2(dir, "bitbucket-pipelines.yml", bitbucketPipelines(), o.force));
  }
  out("");
  out("Files:");
  const label = { create: "create   ", unchanged: "unchanged", overwrite: "overwrite", keep: "keep     ", refuse: "REFUSE   " };
  for (const f of files) out(`  ${label[f.status]} ${f.path}${f.status === "keep" ? "   (exists and differs; --force overwrites it)" : f.status === "refuse" ? "   (a symlink or not a plain file on this path; not written)" : ""}`);
  if (hasCi) out(`  keep      ${platform === "gitlab" ? ".gitlab-ci.yml" : "bitbucket-pipelines.yml"}   (yours: never changed; what to add is below)`);
  const refused = files.filter((f) => f.status === "refuse");
  if (refused.length) {
    err(`${BRAND3.bin} init: refusing to write through a symlink or non-file path: ${refused.map((f) => f.path).join(", ")}. Nothing was written.`);
    return 1;
  }
  const changes = files.filter((f) => f.status === "create" || f.status === "overwrite");
  if (!o.write) {
    for (const f of changes) {
      out("");
      out(`--- ${f.path}`);
      out(f.content.replace(/\n$/, ""));
    }
    out("");
    out(o.argv.includes("--dry-run") ? "Dry run: nothing was written." : `Nothing written yet. To write ${changes.length === 1 ? "this file" : "these files"}: npx ${BRAND3.npmName} init --yes${o.argv.filter((a) => a !== "--yes" && a !== "-y").map((a) => ` ${a}`).join("")}`);
  } else {
    for (const f of changes) {
      try {
        safeWrite(dir, f.path, f.content, f.status === "overwrite");
      } catch (e) {
        err(`${BRAND3.bin} init: ${e.message}`);
        return 1;
      }
      out(`wrote ${f.path}`);
    }
    if (!changes.length) out("Nothing to write.");
  }
  if (platform === "bitbucket" && hasCi) {
    out("");
    out("--- to merge into bitbucket-pipelines.yml");
    out(bitbucketPipelines().replace(/\n$/, ""));
  }
  const secrets = [...new Set(providers.map((p) => PROVIDER_SECRETS[p].secret))];
  out("");
  out("Next:");
  const next = platform === "gitlab" ? gitlabNext({ repo, secrets, winnow, tollbook: o.doTollbook, hasCi }) : bitbucketNext({ secrets, winnow, tollbook: o.doTollbook, hasPipelines: hasCi });
  for (const l of next) out(l);
  out(`The jobs run ${BRAND3.npmName}@${BRAND3.version} from npm (npx); nothing calls a server of ours. Docs: ${BRAND3.repoUrl}/tree/main/${platform}#readme`);
  return 0;
}
function readText(path) {
  try {
    return readFileSync4(path, "utf8");
  } catch {
    return "";
  }
}

// src/main.ts
var HELP3 = `${BRAND3.suite} ${BRAND3.version}: ${BRAND3.winnow.displayName} and ${BRAND3.tollbook.displayName} from one command.

Usage:
  ${BRAND3.bin} init [--yes] [--dry-run] [--platform P] ...   write the CI setup: GitHub workflows, GitLab CI
                                                             includes or Bitbucket Pipelines steps (shows them first)
  ${BRAND3.bin} winnow plan|apply [flags]                      orphaned preview environments
  ${BRAND3.bin} tollbook pr|weekly|billing|prices [flags]      CI cost per pull (merge) request: GitHub Actions,
                                                             GitLab CI, Bitbucket Pipelines
  ${BRAND3.bin} <command> --help                               the flags of each command

  -h, --help | -v, --version

It calls only your repository's host (GitHub, GitLab or Bitbucket) and your preview providers,
with your own tokens from the environment. Nothing calls a server of ours.
Docs: ${BRAND3.repoUrl}`;
function nodeTooOld(version = process.versions.node) {
  return Number(version.split(".")[0]) < 20;
}
async function main(argv, io = {}) {
  const out = io.stdout ?? ((s) => process.stdout.write(s + "\n"));
  const err = io.stderr ?? ((s) => process.stderr.write(s + "\n"));
  if (nodeTooOld()) {
    err(`${BRAND3.bin} needs Node 20 or newer (this is ${process.versions.node}).`);
    return 1;
  }
  const [command, ...rest] = argv;
  switch (command) {
    case "winnow":
      return (await run2(rest, io)).code;
    case "tollbook":
      return (await run(rest, io)).code;
    case "init":
      return init(rest, io);
    case "-v":
    case "--version":
      out(BRAND3.version);
      return 0;
    case void 0:
    case "-h":
    case "--help":
    case "help":
      out(HELP3);
      return 0;
    default:
      err(`${BRAND3.bin}: unknown command "${command}"`);
      err(HELP3);
      return 2;
  }
}

// src/cli.ts
process.exitCode = await main(process.argv.slice(2));
