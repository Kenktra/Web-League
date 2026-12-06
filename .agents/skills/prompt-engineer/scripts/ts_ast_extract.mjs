#!/usr/bin/env node
/**
 * Optional TypeScript Compiler API AST symbol extractor (C1).
 * Reads a JSON batch from stdin: { repoPath: string, files: [{ id, path, content }] }
 * Resolves `typescript` strictly from the target project (or its ancestor node_modules).
 * Exits with code 2 if `typescript` is not installed in the target project.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

function resolveTypeScript(repoPath) {
  let current = path.resolve(repoPath || process.cwd());
  while (true) {
    const candidatePkg = path.join(current, "node_modules", "typescript", "package.json");
    if (fs.existsSync(candidatePkg)) {
      const req = createRequire(candidatePkg);
      return req(path.join(current, "node_modules", "typescript"));
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

function scriptKindFor(ts, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case ".tsx":
      return ts.ScriptKind.TSX;
    case ".jsx":
      return ts.ScriptKind.JSX;
    case ".js":
    case ".mjs":
    case ".cjs":
      return ts.ScriptKind.JS;
    default:
      return ts.ScriptKind.TS;
  }
}

function hashNormalized(text) {
  const normalized = text.replace(/\s+/g, " ").trim();
  return crypto.createHash("sha256").update(normalized, "utf8").digest("hex");
}

function extractSymbols(ts, filePath, content) {
  const sf = ts.createSourceFile(
    filePath,
    content,
    ts.ScriptTarget.Latest,
    true,
    scriptKindFor(ts, filePath)
  );
  const printer = ts.createPrinter({ removeComments: true });
  const symbols = [];
  const seenCounts = new Map();

  function addSymbol(kind, rawName, node) {
    if (!rawName) return;
    const key = `${kind}:${rawName}`;
    const count = (seenCounts.get(key) || 0) + 1;
    seenCounts.set(key, count);
    const name = count === 1 ? rawName : `${rawName}#${count}`;
    let printed;
    try {
      printed = printer.printNode(ts.EmitHint.Unspecified, node, sf);
    } catch {
      printed = node.getText(sf);
    }
    symbols.push({
      kind,
      name,
      body_hash: hashNormalized(printed),
    });
  }

  function propName(nameNode) {
    if (!nameNode) return null;
    if (ts.isIdentifier(nameNode) || ts.isStringLiteral(nameNode) || ts.isNumericLiteral(nameNode)) {
      return nameNode.text;
    }
    if (ts.isPrivateIdentifier(nameNode)) {
      return nameNode.text;
    }
    return nameNode.getText(sf);
  }

  function visit(node, scopeStack) {
    const prefix = scopeStack.length > 0 ? `${scopeStack.join(".")}.` : "";

    if (ts.isClassDeclaration(node) && node.name) {
      const cname = `${prefix}${node.name.text}`;
      addSymbol("class", cname, node);
      const nextScope = [...scopeStack, node.name.text];
      ts.forEachChild(node, (child) => visit(child, nextScope));
      return;
    }

    if (ts.isInterfaceDeclaration(node) && node.name) {
      addSymbol("interface", `${prefix}${node.name.text}`, node);
      return;
    }

    if (ts.isFunctionDeclaration(node) && node.name && node.body) {
      addSymbol("function", `${prefix}${node.name.text}`, node);
      return;
    }

    if (ts.isMethodDeclaration(node) && node.body) {
      const mname = propName(node.name);
      if (mname) addSymbol("function", `${prefix}${mname}`, node);
      return;
    }

    if (ts.isGetAccessorDeclaration(node) && node.body) {
      const mname = propName(node.name);
      if (mname) addSymbol("function", `${prefix}get ${mname}`, node);
      return;
    }

    if (ts.isSetAccessorDeclaration(node) && node.body) {
      const mname = propName(node.name);
      if (mname) addSymbol("function", `${prefix}set ${mname}`, node);
      return;
    }

    if (ts.isConstructorDeclaration(node) && node.body) {
      addSymbol("function", `${prefix}constructor`, node);
      return;
    }

    if (
      ts.isPropertyDeclaration(node) &&
      node.initializer &&
      (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))
    ) {
      const pname = propName(node.name);
      if (pname) addSymbol("function", `${prefix}${pname}`, node.initializer);
      return;
    }

    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))
    ) {
      addSymbol("function", `${prefix}${node.name.text}`, node.initializer);
      return;
    }

    if (
      ts.isPropertyAssignment(node) &&
      node.initializer &&
      (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))
    ) {
      const pname = propName(node.name);
      if (pname) addSymbol("function", `${prefix}${pname}`, node.initializer);
      return;
    }

    ts.forEachChild(node, (child) => visit(child, scopeStack));
  }

  visit(sf, []);
  return symbols;
}

async function main() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  const payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  const ts = resolveTypeScript(payload.repoPath);
  if (!ts) {
    process.exit(2);
  }

  const results = {};
  for (const item of payload.files || []) {
    try {
      results[item.id] = {
        ok: true,
        symbols: extractSymbols(ts, item.path, item.content),
      };
    } catch (err) {
      results[item.id] = {
        ok: false,
        error: String(err),
        symbols: [],
      };
    }
  }
  process.stdout.write(JSON.stringify({ ok: true, analyzer: "typescript-api", tsVersion: ts.version, results }));
}

main().catch((err) => {
  process.stderr.write(String(err));
  process.exit(1);
});
