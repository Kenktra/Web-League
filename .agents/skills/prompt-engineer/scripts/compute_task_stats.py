#!/usr/bin/env python3
"""Deterministic task modification statistics calculator for Antigravity.

Computes verified code, file, function/class, asset, SQL, and dependency
statistics across Git repositories (single or multi-commit + working tree +
untracked) and non-Git workspaces (via --init-baseline / --baseline snapshots).

Zero external Python dependencies (Python 3.11+ stdlib only).
Optionally delegates TS/JS AST extraction to Node + the target project's local
`typescript` compiler via `ts_ast_extract.mjs` (C1) with seamless fallback.
"""

from __future__ import annotations

import argparse
import ast
import difflib
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import tokenize
import tomllib
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

# ---------------------------------------------------------------------------
# Exclusions & file classification
# ---------------------------------------------------------------------------

EXCLUDED_DIRS = {
    ".git",
    ".hg",
    ".svn",
    "node_modules",
    "dist",
    "build",
    "out",
    ".next",
    ".nuxt",
    ".svelte-kit",
    ".astro",
    "target",
    "bin",
    "obj",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".tox",
    ".venv",
    "venv",
    "env",
    "vendor",
    "coverage",
    ".coverage",
    ".cache",
    ".turbo",
    ".parcel-cache",
    ".gradle",
    ".idea",
    ".vscode",
    "library",
    "temp",
    "logs",
    "intermediate",
    "saved",
    "deriveddatacache",
    ".godot",
    "graphify-out",
}

EXCLUDED_FILENAMES = {
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    "bun.lock",
    "bun.lockb",
    "cargo.lock",
    "poetry.lock",
    "uv.lock",
    "pipfile.lock",
    "composer.lock",
    "gemfile.lock",
    "go.sum",
    "flake.lock",
    ".ds_store",
    "thumbs.db",
}

EXCLUDED_SUFFIXES = (
    ".min.js",
    ".min.css",
    ".min.mjs",
    ".map",
    ".d.ts.map",
    ".generated.ts",
    ".generated.js",
    ".generated.cs",
    ".generated.py",
    ".g.dart",
    ".pb.go",
    "_pb2.py",
    ".designer.cs",
    ".pyc",
    ".pyo",
    ".exe",
    ".dll",
    ".so",
    ".dylib",
    ".o",
    ".a",
    ".class",
    ".jar",
    ".wasm",
    ".zip",
    ".tar",
    ".gz",
    ".tgz",
    ".7z",
    ".rar",
    ".db",
    ".sqlite",
    ".sqlite3",
    ".pdf",
)

CODE_EXTS = {
    ".py",
    ".ts",
    ".tsx",
    ".js",
    ".jsx",
    ".mjs",
    ".cjs",
    ".cs",
    ".gd",
    ".lua",
    ".luau",
    ".go",
    ".rs",
    ".java",
    ".kt",
    ".kts",
    ".cpp",
    ".cc",
    ".cxx",
    ".c",
    ".h",
    ".hpp",
    ".hh",
    ".php",
    ".rb",
    ".swift",
    ".scala",
    ".dart",
    ".sql",
    ".html",
    ".htm",
    ".css",
    ".scss",
    ".sass",
    ".less",
    ".vue",
    ".svelte",
    ".sh",
    ".bash",
    ".zsh",
    ".ps1",
    ".bat",
    ".cmd",
    ".glsl",
    ".hlsl",
    ".gdshader",
    ".wgsl",
    ".vert",
    ".frag",
}

CONFIG_EXTS = {
    ".json",
    ".jsonc",
    ".yaml",
    ".yml",
    ".toml",
    ".ini",
    ".cfg",
    ".conf",
    ".xml",
    ".properties",
    ".csproj",
    ".sln",
    ".props",
    ".targets",
}

CONFIG_FILENAMES = {
    "dockerfile",
    "makefile",
    "cmakelists.txt",
    "project.godot",
    "export_presets.cfg",
    "go.mod",
    "cargo.toml",
    "pyproject.toml",
    "package.json",
    "requirements.txt",
    ".gitignore",
    ".gitattributes",
    ".editorconfig",
    ".env.example",
    ".eslintrc",
    ".prettierrc",
}

DOCS_EXTS = {
    ".md",
    ".mdx",
    ".txt",
    ".rst",
    ".adoc",
    ".org",
}

ASSET_2D_EXTS = {
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".svg",
    ".gif",
    ".bmp",
    ".tga",
    ".ico",
    ".ase",
    ".aseprite",
    ".psd",
    ".kra",
}

ASSET_3D_EXTS = {
    ".glb",
    ".gltf",
    ".fbx",
    ".obj",
    ".mtl",
    ".blend",
    ".dae",
    ".stl",
    ".usdz",
}

ASSET_AUDIO_EXTS = {
    ".wav",
    ".ogg",
    ".mp3",
    ".flac",
    ".m4a",
    ".aiff",
}

ASSET_FONT_EXTS = {
    ".ttf",
    ".otf",
    ".woff",
    ".woff2",
}

SCENE_EXTS = {
    ".tscn",
    ".tres",
    ".unity",
    ".prefab",
    ".mat",
}

ASSET_EXTS = ASSET_2D_EXTS | ASSET_3D_EXTS | ASSET_AUDIO_EXTS | ASSET_FONT_EXTS | SCENE_EXTS

UI_COMPONENT_EXTS = {".tsx", ".jsx", ".vue", ".svelte"}
STYLE_EXTS = {".css", ".scss", ".sass", ".less"}

TS_JS_EXTS = {".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"}
C_STYLE_COMMENT_EXTS = {
    ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs",
    ".cs", ".java", ".kt", ".kts", ".go", ".rs",
    ".c", ".h", ".cpp", ".cc", ".cxx", ".hpp", ".hh",
    ".php", ".swift", ".scala", ".dart",
    ".css", ".scss", ".less", ".glsl", ".hlsl", ".gdshader", ".wgsl", ".vert", ".frag",
}
HASH_COMMENT_EXTS = {".gd", ".sh", ".bash", ".zsh", ".rb", ".ps1"}
LUA_EXTS = {".lua", ".luau"}
SQL_EXTS = {".sql"}
HTML_STYLE_EXTS = {".html", ".htm", ".vue", ".svelte"}

TRIVIAL_LINES = {
    "{", "}", "};", ");", ")", "]", "],", "},", "end", "end,", "end)", "else", "else:",
    "pass", "return", "break", "continue", "try:", "finally:", "do", "then",
}

MAX_TEXT_SNAPSHOT_BYTES = 2 * 1024 * 1024  # 2 MiB


@dataclass
class Symbol:
    kind: str  # "function" | "class" | "interface" | "table" | "index"
    name: str
    body_hash: str


@dataclass
class FileChange:
    status: str  # "A" | "M" | "D" | "R"
    path: str
    old_path: str | None = None
    old_bytes: bytes | None = None
    new_bytes: bytes | None = None
    category: str = "other"


def normalize_relpath(p: str) -> str:
    return p.replace("\\", "/").lstrip("./")


def is_excluded(relpath: str) -> bool:
    norm = normalize_relpath(relpath)
    parts = [part.lower() for part in norm.split("/") if part]
    if not parts:
        return True
    for part in parts[:-1]:
        if part in EXCLUDED_DIRS:
            return True
    filename = parts[-1]
    if filename in EXCLUDED_FILENAMES:
        return True
    if ".generated." in filename:
        return True
    for suffix in EXCLUDED_SUFFIXES:
        if filename.endswith(suffix):
            return True
    return False


def classify_file(relpath: str) -> str:
    norm = normalize_relpath(relpath)
    filename = Path(norm).name.lower()
    ext = Path(norm).suffix.lower()

    if filename in CONFIG_FILENAMES or re.match(r"^requirements.*\.txt$", filename):
        return "config"
    if filename.startswith(".env"):
        return "config"
    if ext in CODE_EXTS:
        return "code"
    if ext in CONFIG_EXTS:
        return "config"
    if ext in DOCS_EXTS:
        return "docs"
    if ext in ASSET_EXTS:
        return "assets"
    return "other"


def is_dependency_manifest(relpath: str) -> bool:
    name = Path(normalize_relpath(relpath)).name.lower()
    return (
        name == "package.json"
        or name == "pyproject.toml"
        or name == "cargo.toml"
        or name == "go.mod"
        or bool(re.match(r"^requirements.*\.txt$", name))
    )


def decode_text(data: bytes | None) -> str | None:
    if data is None:
        return None
    if b"\x00" in data[:8192]:
        return None
    return data.decode("utf-8", errors="replace")


def sha256_text(text: str) -> str:
    normalized = re.sub(r"\s+", " ", text).strip()
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


# ---------------------------------------------------------------------------
# Comment stripping & pure-code line extraction
# ---------------------------------------------------------------------------

def _python_docstring_lines(text: str) -> set[int]:
    lines: set[int] = set()
    try:
        tree = ast.parse(text)
    except SyntaxError:
        return lines
    for node in ast.walk(tree):
        if isinstance(node, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)):
            if (
                node.body
                and isinstance(node.body[0], ast.Expr)
                and isinstance(node.body[0].value, ast.Constant)
                and isinstance(node.body[0].value.value, str)
            ):
                doc_node = node.body[0]
                start = getattr(doc_node, "lineno", None)
                end = getattr(doc_node, "end_lineno", start)
                if start is not None and end is not None:
                    lines.update(range(start, end + 1))
    return lines


def _extract_python_code_lines(text: str) -> list[str]:
    doc_lines = _python_docstring_lines(text)
    code_line_nums: set[int] = set()
    comment_cols: dict[int, int] = {}
    raw_lines = text.splitlines()
    try:
        tokens = tokenize.generate_tokens(io.StringIO(text).readline)
        skip_types = {
            tokenize.COMMENT,
            tokenize.NL,
            tokenize.NEWLINE,
            tokenize.INDENT,
            tokenize.DEDENT,
            tokenize.ENCODING,
            tokenize.ENDMARKER,
        }
        for tok in tokens:
            if tok.type == tokenize.COMMENT:
                ln_no, col = tok.start
                if ln_no not in comment_cols or col < comment_cols[ln_no]:
                    comment_cols[ln_no] = col
                continue
            if tok.type in skip_types:
                continue
            start_line = tok.start[0]
            end_line = tok.end[0]
            for ln in range(start_line, end_line + 1):
                if ln not in doc_lines:
                    code_line_nums.add(ln)
    except tokenize.TokenError:
        return [
            ln.strip()
            for idx, ln in enumerate(raw_lines, 1)
            if idx not in doc_lines and ln.strip() and not ln.lstrip().startswith("#")
        ]

    result: list[str] = []
    for ln in sorted(code_line_nums):
        if 1 <= ln <= len(raw_lines):
            raw_line = raw_lines[ln - 1]
            if ln in comment_cols:
                raw_line = raw_line[: comment_cols[ln]]
            line = raw_line.strip()
            if line:
                result.append(line)
    return result


def _strip_c_style_comments(text: str, allow_backtick: bool = True) -> str:
    out: list[str] = []
    i = 0
    n = len(text)
    in_single = False
    in_double = False
    in_backtick = False
    in_block = False
    in_line = False

    while i < n:
        ch = text[i]
        nxt = text[i + 1] if i + 1 < n else ""

        if in_line:
            if ch == "\n":
                in_line = False
                out.append("\n")
            i += 1
            continue

        if in_block:
            if ch == "*" and nxt == "/":
                in_block = False
                i += 2
            else:
                if ch == "\n":
                    out.append("\n")
                i += 1
            continue

        if in_single:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(nxt)
                i += 2
                continue
            if ch == "'":
                in_single = False
            i += 1
            continue

        if in_double:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(nxt)
                i += 2
                continue
            if ch == '"':
                in_double = False
            i += 1
            continue

        if in_backtick:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(nxt)
                i += 2
                continue
            if ch == "`":
                in_backtick = False
            i += 1
            continue

        if ch == "/" and nxt == "/":
            in_line = True
            i += 2
            continue
        if ch == "/" and nxt == "*":
            in_block = True
            i += 2
            continue
        if ch == "'":
            in_single = True
            out.append(ch)
            i += 1
            continue
        if ch == '"':
            in_double = True
            out.append(ch)
            i += 1
            continue
        if allow_backtick and ch == "`":
            in_backtick = True
            out.append(ch)
            i += 1
            continue

        out.append(ch)
        i += 1

    return "".join(out)


def _strip_hash_comments(text: str, ps_block: bool = False) -> str:
    out: list[str] = []
    i = 0
    n = len(text)
    in_single = False
    in_double = False
    in_line = False
    in_block = False

    while i < n:
        ch = text[i]
        nxt = text[i + 1] if i + 1 < n else ""

        if in_line:
            if ch == "\n":
                in_line = False
                out.append("\n")
            i += 1
            continue

        if in_block:
            if ch == "#" and nxt == ">":
                in_block = False
                i += 2
            else:
                if ch == "\n":
                    out.append("\n")
                i += 1
            continue

        if in_single:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(nxt)
                i += 2
                continue
            if ch == "'":
                in_single = False
            i += 1
            continue

        if in_double:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(nxt)
                i += 2
                continue
            if ch == '"':
                in_double = False
            i += 1
            continue

        if ps_block and ch == "<" and nxt == "#":
            in_block = True
            i += 2
            continue
        if ch == "#":
            in_line = True
            i += 1
            continue
        if ch == "'":
            in_single = True
            out.append(ch)
            i += 1
            continue
        if ch == '"':
            in_double = True
            out.append(ch)
            i += 1
            continue

        out.append(ch)
        i += 1
    return "".join(out)


def _strip_lua_comments(text: str) -> str:
    out: list[str] = []
    i = 0
    n = len(text)
    in_single = False
    in_double = False
    in_line = False
    in_block = False

    while i < n:
        ch = text[i]
        nxt = text[i + 1] if i + 1 < n else ""

        if in_line:
            if ch == "\n":
                in_line = False
                out.append("\n")
            i += 1
            continue

        if in_block:
            if ch == "]" and nxt == "]":
                in_block = False
                i += 2
            else:
                if ch == "\n":
                    out.append("\n")
                i += 1
            continue

        if in_single:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(nxt)
                i += 2
                continue
            if ch == "'":
                in_single = False
            i += 1
            continue

        if in_double:
            out.append(ch)
            if ch == "\\" and i + 1 < n:
                out.append(nxt)
                i += 2
                continue
            if ch == '"':
                in_double = False
            i += 1
            continue

        if ch == "-" and nxt == "-":
            if text[i + 2 : i + 4] == "[[":
                in_block = True
                i += 4
            else:
                in_line = True
                i += 2
            continue
        if ch == "'":
            in_single = True
            out.append(ch)
            i += 1
            continue
        if ch == '"':
            in_double = True
            out.append(ch)
            i += 1
            continue

        out.append(ch)
        i += 1
    return "".join(out)


def _strip_sql_comments(text: str) -> str:
    out: list[str] = []
    i = 0
    n = len(text)
    in_single = False
    in_line = False
    in_block = False

    while i < n:
        ch = text[i]
        nxt = text[i + 1] if i + 1 < n else ""
        if in_line:
            if ch == "\n":
                in_line = False
                out.append("\n")
            i += 1
            continue
        if in_block:
            if ch == "*" and nxt == "/":
                in_block = False
                i += 2
            else:
                if ch == "\n":
                    out.append("\n")
                i += 1
            continue
        if in_single:
            out.append(ch)
            if ch == "'" and nxt == "'":
                out.append(nxt)
                i += 2
                continue
            if ch == "'":
                in_single = False
            i += 1
            continue
        if ch == "-" and nxt == "-":
            in_line = True
            i += 2
            continue
        if ch == "/" and nxt == "*":
            in_block = True
            i += 2
            continue
        if ch == "'":
            in_single = True
            out.append(ch)
            i += 1
            continue
        out.append(ch)
        i += 1
    return "".join(out)


def _strip_html_comments(text: str) -> str:
    def _keep_newlines(match: re.Match[str]) -> str:
        return "\n" * match.group(0).count("\n")

    cleaned = re.sub(r"<!--.*?-->", _keep_newlines, text, flags=re.DOTALL)
    return cleaned


def extract_code_lines(text: str, ext: str) -> tuple[bool, list[str]]:
    """Return (comment_filter_supported, non_empty_code_lines)."""
    if not text:
        return (ext in CODE_EXTS, [])
    ext = ext.lower()
    if ext == ".py":
        return (True, _extract_python_code_lines(text))
    if ext in C_STYLE_COMMENT_EXTS:
        cleaned = _strip_c_style_comments(text, allow_backtick=(ext in TS_JS_EXTS | {".go"}))
        return (True, [ln.strip() for ln in cleaned.splitlines() if ln.strip()])
    if ext in HASH_COMMENT_EXTS:
        cleaned = _strip_hash_comments(text, ps_block=(ext == ".ps1"))
        return (True, [ln.strip() for ln in cleaned.splitlines() if ln.strip()])
    if ext in LUA_EXTS:
        cleaned = _strip_lua_comments(text)
        return (True, [ln.strip() for ln in cleaned.splitlines() if ln.strip()])
    if ext in SQL_EXTS:
        cleaned = _strip_sql_comments(text)
        return (True, [ln.strip() for ln in cleaned.splitlines() if ln.strip()])
    if ext in HTML_STYLE_EXTS:
        cleaned = _strip_html_comments(text)
        return (True, [ln.strip() for ln in cleaned.splitlines() if ln.strip()])
    # Unsupported comment grammar -> fall back to raw non-empty lines and flag it
    return (False, [ln.strip() for ln in text.splitlines() if ln.strip()])


def is_movable_line(line: str) -> bool:
    s = line.strip()
    if len(s) < 4:
        return False
    if s.lower() in TRIVIAL_LINES:
        return False
    return True


def diff_line_lists(old_lines: list[str], new_lines: list[str]) -> tuple[list[str], list[str]]:
    """Return (deleted_lines, added_lines) using SequenceMatcher."""
    sm = difflib.SequenceMatcher(None, old_lines, new_lines, autojunk=False)
    deleted: list[str] = []
    added: list[str] = []
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "delete":
            deleted.extend(old_lines[i1:i2])
        elif tag == "insert":
            added.extend(new_lines[j1:j2])
        elif tag == "replace":
            deleted.extend(old_lines[i1:i2])
            added.extend(new_lines[j1:j2])
    return deleted, added


# ---------------------------------------------------------------------------
# Symbol extractors (Python AST, TS/JS AST + fallback, Brace langs, GD, Lua, SQL)
# ---------------------------------------------------------------------------

def _strip_python_node_docstring(node: ast.AST) -> ast.AST:
    """Return AST dump with leading docstring excluded so doc edits do not count as code edits."""
    body = getattr(node, "body", None)
    if (
        isinstance(body, list)
        and body
        and isinstance(body[0], ast.Expr)
        and isinstance(body[0].value, ast.Constant)
        and isinstance(body[0].value.value, str)
    ):
        original_body = body
        try:
            node.body = body[1:]  # type: ignore[attr-defined]
            dumped = ast.dump(node, include_attributes=False)
        finally:
            node.body = original_body  # type: ignore[attr-defined]
        return dumped  # type: ignore[return-value]
    return ast.dump(node, include_attributes=False)  # type: ignore[return-value]


def extract_python_symbols(text: str) -> tuple[bool, list[Symbol]]:
    if not text.strip():
        return (True, [])
    try:
        tree = ast.parse(text)
    except SyntaxError:
        return (False, [])

    symbols: list[Symbol] = []
    seen: Counter[tuple[str, str]] = Counter()

    def register(kind: str, raw_name: str, node: ast.AST) -> None:
        seen[(kind, raw_name)] += 1
        cnt = seen[(kind, raw_name)]
        name = raw_name if cnt == 1 else f"{raw_name}#{cnt}"
        dumped = _strip_python_node_docstring(node)
        symbols.append(Symbol(kind=kind, name=name, body_hash=sha256_text(str(dumped))))

    def visit(stmts: list[ast.stmt], scope: list[str]) -> None:
        prefix = ".".join(scope) + "." if scope else ""
        for node in stmts:
            if isinstance(node, ast.ClassDef):
                register("class", f"{prefix}{node.name}", node)
                visit(node.body, scope + [node.name])
            elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                register("function", f"{prefix}{node.name}", node)
                # Also inspect nested defs if any only at class level; skip inner helper closures to avoid noise?
                # No: nested named functions are real functions if top-level or class-level. Keep class methods clean.

    visit(tree.body, [])
    return (True, symbols)


def _find_matching_brace(text: str, open_idx: int) -> int:
    """Find matching '}' for '{' at open_idx, ignoring strings and comments (text already comment-stripped)."""
    depth = 0
    i = open_idx
    n = len(text)
    in_s = False
    in_d = False
    in_b = False
    while i < n:
        ch = text[i]
        if in_s:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == "'":
                in_s = False
            i += 1
            continue
        if in_d:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == '"':
                in_d = False
            i += 1
            continue
        if in_b:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == "`":
                in_b = False
            i += 1
            continue
        if ch == "'":
            in_s = True
        elif ch == '"':
            in_d = True
        elif ch == "`":
            in_b = True
        elif ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return i
        i += 1
    return n - 1


def _find_matching_paren(text: str, open_idx: int) -> int:
    depth = 0
    i = open_idx
    n = len(text)
    in_s = False
    in_d = False
    in_b = False
    while i < n:
        ch = text[i]
        if in_s:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == "'":
                in_s = False
            i += 1
            continue
        if in_d:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == '"':
                in_d = False
            i += 1
            continue
        if in_b:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == "`":
                in_b = False
            i += 1
            continue
        if ch == "'":
            in_s = True
        elif ch == '"':
            in_d = True
        elif ch == "`":
            in_b = True
        elif ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
            if depth == 0:
                return i
        i += 1
    return -1


JS_CONTROL_KEYWORDS = {
    "if", "for", "while", "switch", "catch", "else", "do", "try", "finally", "with", "return", "new", "typeof", "delete",
}


def extract_ts_js_symbols_fallback(text: str) -> tuple[bool, list[Symbol]]:
    """Structural Python parser for TS/JS when TypeScript Compiler API is unavailable."""
    if not text.strip():
        return (True, [])
    cleaned = _strip_c_style_comments(text, allow_backtick=True)
    symbols: list[Symbol] = []
    seen: Counter[tuple[str, str]] = Counter()

    def register(kind: str, raw_name: str, body: str) -> None:
        seen[(kind, raw_name)] += 1
        cnt = seen[(kind, raw_name)]
        name = raw_name if cnt == 1 else f"{raw_name}#{cnt}"
        symbols.append(Symbol(kind=kind, name=name, body_hash=sha256_text(body)))

    def scan_block(block_text: str, scope: list[str], in_class: bool) -> None:
        prefix = ".".join(scope) + "." if scope else ""
        i = 0
        n = len(block_text)
        brace_depth = 0

        while i < n:
            ch = block_text[i]
            if ch in ("'", '"', "`"):
                q = ch
                i += 1
                while i < n:
                    if block_text[i] == "\\" and i + 1 < n:
                        i += 2
                        continue
                    if block_text[i] == q:
                        i += 1
                        break
                    i += 1
                continue

            if brace_depth > 0:
                if ch == "{":
                    brace_depth += 1
                elif ch == "}":
                    brace_depth -= 1
                i += 1
                continue

            if ch == "{":
                brace_depth += 1
                i += 1
                continue

            # Only match declarations at current top depth
            sub = block_text[i:]

            # Class declaration
            m_class = re.match(
                r"^(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)\b[^{;]*\{",
                sub,
            )
            if m_class and (i == 0 or not (block_text[i - 1].isalnum() or block_text[i - 1] in "_$")):
                cname = m_class.group(1)
                open_idx = i + m_class.end() - 1
                close_idx = _find_matching_brace(block_text, open_idx)
                full_node = block_text[i : close_idx + 1]
                register("class", f"{prefix}{cname}", full_node)
                inner = block_text[open_idx + 1 : close_idx]
                scan_block(inner, scope + [cname], in_class=True)
                i = close_idx + 1
                continue

            # Interface declaration
            m_iface = re.match(
                r"^(?:export\s+)?interface\s+([A-Za-z_$][\w$]*)\b[^{;]*\{",
                sub,
            )
            if m_iface and (i == 0 or not (block_text[i - 1].isalnum() or block_text[i - 1] in "_$")):
                iname = m_iface.group(1)
                open_idx = i + m_iface.end() - 1
                close_idx = _find_matching_brace(block_text, open_idx)
                register("interface", f"{prefix}{iname}", block_text[i : close_idx + 1])
                i = close_idx + 1
                continue

            # Function declaration
            m_func = re.match(
                r"^(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s+([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\s*\(",
                sub,
            )
            if m_func and (i == 0 or not (block_text[i - 1].isalnum() or block_text[i - 1] in "_$")):
                fname = m_func.group(1)
                paren_open = i + m_func.end() - 1
                paren_close = _find_matching_paren(block_text, paren_open)
                if paren_close != -1:
                    after_paren = block_text[paren_close + 1 :]
                    m_brace = re.match(r"^[^{;]*\{", after_paren)
                    if m_brace:
                        open_idx = paren_close + 1 + m_brace.end() - 1
                        close_idx = _find_matching_brace(block_text, open_idx)
                        register("function", f"{prefix}{fname}", block_text[i : close_idx + 1])
                        i = close_idx + 1
                        continue

            # Arrow / Function expression variable: const/let/var foo = (...) => { ... } or expr
            m_var = re.match(
                r"^(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=;]+)?=\s*(?:async\s+)?(?:function\s*\*?\s*(?:[A-Za-z_$][\w$]*)?\s*\(|\(|[A-Za-z_$][\w$]*\s*=>)",
                sub,
            )
            if m_var and (i == 0 or not (block_text[i - 1].isalnum() or block_text[i - 1] in "_$")):
                vname = m_var.group(1)
                # Confirm it's a function expression or arrow function
                tail = block_text[i + m_var.start() :]
                is_fn_expr = "function" in m_var.group(0)
                eq_pos = block_text.find("=", i)
                scan_from = eq_pos + 1
                if is_fn_expr:
                    p_open = block_text.find("(", scan_from)
                    p_close = _find_matching_paren(block_text, p_open) if p_open != -1 else -1
                    if p_close != -1:
                        m_b = re.match(r"^[^{;]*\{", block_text[p_close + 1 :])
                        if m_b:
                            open_idx = p_close + 1 + m_b.end() - 1
                            close_idx = _find_matching_brace(block_text, open_idx)
                            register("function", f"{prefix}{vname}", block_text[i : close_idx + 1])
                            i = close_idx + 1
                            continue
                else:
                    # Arrow function: find => after optional parens & return type
                    after_eq = block_text[scan_from:].lstrip()
                    off = n - len(after_eq)
                    if after_eq.startswith("async"):
                        after_async = after_eq[5:].lstrip()
                        off = n - len(after_async)
                    else:
                        after_async = after_eq
                    arrow_idx = -1
                    if after_async.startswith("("):
                        p_close = _find_matching_paren(block_text, off)
                        if p_close != -1:
                            m_arrow = re.match(r"^[^{;]*?=>", block_text[p_close + 1 :])
                            if m_arrow:
                                arrow_idx = p_close + 1 + m_arrow.end()
                    else:
                        m_arrow = re.match(r"^[A-Za-z_$][\w$]*\s*=>", after_async)
                        if m_arrow:
                            arrow_idx = off + m_arrow.end()
                    if arrow_idx != -1:
                        rest = block_text[arrow_idx:].lstrip()
                        rest_start = n - len(rest)
                        if rest.startswith("{"):
                            close_idx = _find_matching_brace(block_text, rest_start)
                            register("function", f"{prefix}{vname}", block_text[i : close_idx + 1])
                            i = close_idx + 1
                            continue
                        else:
                            # Single-expression arrow function up to ';' or newline
                            m_end = re.search(r";|\n", rest)
                            end_idx = rest_start + (m_end.start() if m_end else len(rest))
                            register("function", f"{prefix}{vname}", block_text[i:end_idx])
                            i = end_idx + 1
                            continue

            # Class methods / getters / setters / constructor / arrow property
            if in_class:
                m_prop_arrow = re.match(
                    r"^(?:(?:public|private|protected|readonly|static|override)\s+)*([A-Za-z_$#][\w$]*)\s*(?::[^=;]+)?=\s*(?:async\s+)?(?:\(|[A-Za-z_$][\w$]*\s*=>)",
                    sub,
                )
                if m_prop_arrow and (i == 0 or block_text[i - 1] in "\n; \t}"):
                    pname = m_prop_arrow.group(1)
                    eq_pos = block_text.find("=", i)
                    after_eq = block_text[eq_pos + 1 :].lstrip()
                    off = n - len(after_eq)
                    if after_eq.startswith("async"):
                        after_async = after_eq[5:].lstrip()
                        off = n - len(after_async)
                    else:
                        after_async = after_eq
                    arrow_idx = -1
                    if after_async.startswith("("):
                        p_close = _find_matching_paren(block_text, off)
                        if p_close != -1:
                            m_arrow = re.match(r"^[^{;]*?=>", block_text[p_close + 1 :])
                            if m_arrow:
                                arrow_idx = p_close + 1 + m_arrow.end()
                    else:
                        m_arrow = re.match(r"^[A-Za-z_$][\w$]*\s*=>", after_async)
                        if m_arrow:
                            arrow_idx = off + m_arrow.end()
                    if arrow_idx != -1:
                        rest = block_text[arrow_idx:].lstrip()
                        rest_start = n - len(rest)
                        if rest.startswith("{"):
                            close_idx = _find_matching_brace(block_text, rest_start)
                            register("function", f"{prefix}{pname}", block_text[i : close_idx + 1])
                            i = close_idx + 1
                            continue
                        else:
                            m_end = re.search(r";|\n", rest)
                            end_idx = rest_start + (m_end.start() if m_end else len(rest))
                            register("function", f"{prefix}{pname}", block_text[i:end_idx])
                            i = end_idx + 1
                            continue

                m_meth = re.match(
                    r"^(?:(?:public|private|protected|static|async|override|readonly|abstract)\s+)*(?:(get|set)\s+)?(\*?\s*[A-Za-z_$#][\w$]*)\s*(?:<[^>]*>)?\s*\(",
                    sub,
                )
                if m_meth and (i == 0 or block_text[i - 1] in "\n; \t}"):
                    accessor = m_meth.group(1)
                    raw_mname = m_meth.group(2).lstrip("*").strip()
                    if raw_mname not in JS_CONTROL_KEYWORDS:
                        paren_open = i + m_meth.end() - 1
                        paren_close = _find_matching_paren(block_text, paren_open)
                        if paren_close != -1:
                            m_brace = re.match(r"^[^{;=]*\{", block_text[paren_close + 1 :])
                            if m_brace:
                                open_idx = paren_close + 1 + m_brace.end() - 1
                                close_idx = _find_matching_brace(block_text, open_idx)
                                label = f"{accessor} {raw_mname}" if accessor else raw_mname
                                register("function", f"{prefix}{label}", block_text[i : close_idx + 1])
                                i = close_idx + 1
                                continue

            i += 1

    scan_block(cleaned, [], in_class=False)
    return (True, symbols)


def run_ts_ast_batch(repo_path: Path, items: list[dict[str, str]]) -> dict[str, list[Symbol]] | None:
    """Invoke optional Node TypeScript Compiler API extractor (C1). Returns None if unavailable."""
    if not items:
        return {}
    helper = Path(__file__).resolve().parent / "ts_ast_extract.mjs"
    if not helper.is_file():
        return None
    payload = json.dumps({"repoPath": str(repo_path), "files": items}, ensure_ascii=False)
    try:
        proc = subprocess.run(
            ["node", str(helper)],
            input=payload.encode("utf-8"),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=30,
            check=False,
        )
    except (FileNotFoundError, subprocess.TimeoutExpired, OSError):
        return None
    if proc.returncode != 0:
        return None
    try:
        data = json.loads(proc.stdout.decode("utf-8"))
    except json.JSONDecodeError:
        return None
    if not data.get("ok"):
        return None
    out: dict[str, list[Symbol]] = {}
    for item_id, res in data.get("results", {}).items():
        if not res.get("ok"):
            return None
        out[item_id] = [
            Symbol(kind=s["kind"], name=s["name"], body_hash=s["body_hash"])
            for s in res.get("symbols", [])
        ]
    return out


def extract_go_symbols(text: str) -> tuple[bool, list[Symbol]]:
    if not text.strip():
        return (True, [])
    cleaned = _strip_c_style_comments(text, allow_backtick=True)
    symbols: list[Symbol] = []
    seen: Counter[tuple[str, str]] = Counter()

    def register(kind: str, raw_name: str, body: str) -> None:
        seen[(kind, raw_name)] += 1
        cnt = seen[(kind, raw_name)]
        name = raw_name if cnt == 1 else f"{raw_name}#{cnt}"
        symbols.append(Symbol(kind=kind, name=name, body_hash=sha256_text(body)))

    for m in re.finditer(r"(?m)^type\s+([A-Za-z_]\w*)\s+(struct|interface)\s*\{", cleaned):
        name, kind_word = m.group(1), m.group(2)
        open_idx = m.end() - 1
        close_idx = _find_matching_brace(cleaned, open_idx)
        register("interface" if kind_word == "interface" else "class", name, cleaned[m.start() : close_idx + 1])

    for m in re.finditer(r"(?m)^func\s*(?:\(\s*[A-Za-z_]\w*\s+\*?([A-Za-z_]\w*)\s*\)\s*)?([A-Za-z_]\w*)\s*(?:\[[^\]]*\])?\s*\(", cleaned):
        recv, fname = m.group(1), m.group(2)
        p_close = _find_matching_paren(cleaned, m.end() - 1)
        if p_close == -1:
            continue
        m_brace = re.match(r"^[^{]*\{", cleaned[p_close + 1 :])
        if not m_brace:
            continue
        open_idx = p_close + 1 + m_brace.end() - 1
        close_idx = _find_matching_brace(cleaned, open_idx)
        qname = f"{recv}.{fname}" if recv else fname
        register("function", qname, cleaned[m.start() : close_idx + 1])
    return (True, symbols)


def extract_rust_symbols(text: str) -> tuple[bool, list[Symbol]]:
    if not text.strip():
        return (True, [])
    cleaned = _strip_c_style_comments(text, allow_backtick=False)
    symbols: list[Symbol] = []
    seen: Counter[tuple[str, str]] = Counter()

    def register(kind: str, raw_name: str, body: str) -> None:
        seen[(kind, raw_name)] += 1
        cnt = seen[(kind, raw_name)]
        name = raw_name if cnt == 1 else f"{raw_name}#{cnt}"
        symbols.append(Symbol(kind=kind, name=name, body_hash=sha256_text(body)))

    for m in re.finditer(r"(?m)^\s*(?:pub(?:\([^)]*\))?\s+)?(struct|enum|trait)\s+([A-Za-z_]\w*)[^{;]*\{", cleaned):
        kind_word, name = m.group(1), m.group(2)
        open_idx = m.end() - 1
        close_idx = _find_matching_brace(cleaned, open_idx)
        register("interface" if kind_word == "trait" else "class", name, cleaned[m.start() : close_idx + 1])

    # Track impl spans to qualify methods
    impl_spans: list[tuple[int, int, str]] = []
    for m in re.finditer(r"(?m)^\s*impl(?:<[^>]*>)?\s+(?:[A-Za-z_][\w:<>]*\s+for\s+)?([A-Za-z_]\w*)[^{]*\{", cleaned):
        open_idx = m.end() - 1
        close_idx = _find_matching_brace(cleaned, open_idx)
        impl_spans.append((open_idx, close_idx, m.group(1)))

    for m in re.finditer(r"(?:^|[\s{;])(?:pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:unsafe\s+)?(?:const\s+)?fn\s+([A-Za-z_]\w*)\s*(?:<[^>]*>)?\s*\(", cleaned):
        fname = m.group(1)
        p_close = _find_matching_paren(cleaned, m.end() - 1)
        if p_close == -1:
            continue
        m_brace = re.match(r"^[^{;]*\{", cleaned[p_close + 1 :])
        if not m_brace:
            continue
        open_idx = p_close + 1 + m_brace.end() - 1
        close_idx = _find_matching_brace(cleaned, open_idx)
        owner = next((t for s, e, t in impl_spans if s < m.start() < e), None)
        qname = f"{owner}.{fname}" if owner else fname
        register("function", qname, cleaned[m.start() : close_idx + 1])
    return (True, symbols)


def extract_gdscript_symbols(text: str) -> tuple[bool, list[Symbol]]:
    if not text.strip():
        return (True, [])
    cleaned = _strip_hash_comments(text)
    lines = cleaned.splitlines()
    symbols: list[Symbol] = []
    seen: Counter[tuple[str, str]] = Counter()

    def register(kind: str, raw_name: str, body: str) -> None:
        seen[(kind, raw_name)] += 1
        cnt = seen[(kind, raw_name)]
        name = raw_name if cnt == 1 else f"{raw_name}#{cnt}"
        symbols.append(Symbol(kind=kind, name=name, body_hash=sha256_text(body)))

    def indent_of(line: str) -> int:
        expanded = line.expandtabs(4)
        return len(expanded) - len(expanded.lstrip(" "))

    def collect_block(start_idx: int) -> str:
        base_indent = indent_of(lines[start_idx])
        buf = [lines[start_idx]]
        j = start_idx + 1
        while j < len(lines):
            ln = lines[j]
            if not ln.strip():
                j += 1
                continue
            if indent_of(ln) <= base_indent:
                break
            buf.append(ln)
            j += 1
        return "\n".join(buf)

    class_stack: list[tuple[int, str]] = []
    for idx, ln in enumerate(lines):
        if not ln.strip():
            continue
        ind = indent_of(ln)
        while class_stack and ind <= class_stack[-1][0]:
            class_stack.pop()
        prefix = ".".join(c for _, c in class_stack) + "." if class_stack else ""
        m_class = re.match(r"^\s*class\s+([A-Za-z_]\w*)\b.*:", ln)
        if m_class:
            cname = m_class.group(1)
            register("class", f"{prefix}{cname}", collect_block(idx))
            class_stack.append((ind, cname))
            continue
        m_func = re.match(r"^\s*(?:static\s+)?func\s+([A-Za-z_]\w*)\s*\(", ln)
        if m_func:
            fname = m_func.group(1)
            register("function", f"{prefix}{fname}", collect_block(idx))
    return (True, symbols)


def extract_lua_symbols(text: str) -> tuple[bool, list[Symbol]]:
    if not text.strip():
        return (True, [])
    cleaned = _strip_lua_comments(text)
    lines = cleaned.splitlines()
    symbols: list[Symbol] = []
    seen: Counter[tuple[str, str]] = Counter()

    def register(kind: str, raw_name: str, body: str) -> None:
        seen[(kind, raw_name)] += 1
        cnt = seen[(kind, raw_name)]
        name = raw_name if cnt == 1 else f"{raw_name}#{cnt}"
        symbols.append(Symbol(kind=kind, name=name, body_hash=sha256_text(body)))

    func_re = re.compile(r"^\s*(?:local\s+)?function\s+([A-Za-z_][\w.:]*)\s*\(")
    assign_func_re = re.compile(r"^\s*(?:local\s+)?([A-Za-z_][\w.]*)\s*=\s*function\s*\(")

    i = 0
    while i < len(lines):
        ln = lines[i]
        m = func_re.match(ln) or assign_func_re.match(ln)
        if m:
            fname = m.group(1)
            depth = 0
            buf: list[str] = []
            j = i
            while j < len(lines):
                cur = lines[j]
                buf.append(cur)
                # Count block openers and closers conservatively
                depth += len(re.findall(r"\b(?:function|if|for|while|repeat)\b", cur))
                depth -= len(re.findall(r"\b(?:end|until)\b", cur))
                if depth <= 0 and j >= i:
                    break
                j += 1
            register("function", fname, "\n".join(buf))
            i = j + 1
            continue
        i += 1
    return (True, symbols)


def extract_brace_oop_symbols(text: str) -> tuple[bool, list[Symbol]]:
    """Generic brace-delimited OOP extractor for C#, Java, Kotlin, PHP, C++, Swift, Dart."""
    if not text.strip():
        return (True, [])
    cleaned = _strip_c_style_comments(text, allow_backtick=False)
    symbols: list[Symbol] = []
    seen: Counter[tuple[str, str]] = Counter()

    def register(kind: str, raw_name: str, body: str) -> None:
        seen[(kind, raw_name)] += 1
        cnt = seen[(kind, raw_name)]
        name = raw_name if cnt == 1 else f"{raw_name}#{cnt}"
        symbols.append(Symbol(kind=kind, name=name, body_hash=sha256_text(body)))

    type_spans: list[tuple[int, int, str]] = []
    for m in re.finditer(
        r"(?m)^\s*(?:(?:public|private|protected|internal|abstract|sealed|static|partial|final|data|open|export)\s+)*(class|struct|record|interface)\s+([A-Za-z_]\w*)[^{;]*\{",
        cleaned,
    ):
        kind_word, tname = m.group(1), m.group(2)
        open_idx = m.end() - 1
        close_idx = _find_matching_brace(cleaned, open_idx)
        register("interface" if kind_word == "interface" else "class", tname, cleaned[m.start() : close_idx + 1])
        type_spans.append((open_idx, close_idx, tname))

    # Match functions/methods with body '{ ... }'
    meth_re = re.compile(
        r"(?m)^\s*(?:(?:public|private|protected|internal|static|virtual|override|async|abstract|sealed|extern|inline|const|final|suspend|fun|func|function)\s+)*"
        r"(?:[A-Za-z_][\w<>\[\],.?*&:\s]*?\s+)?([A-Za-z_]\w*)\s*(?:<[^>]*>)?\s*\("
    )
    control_words = JS_CONTROL_KEYWORDS | {"foreach", "lock", "using", "fixed", "checked", "unchecked", "namespace", "class", "struct", "interface", "enum"}
    for m in meth_re.finditer(cleaned):
        fname = m.group(1)
        if fname in control_words:
            continue
        p_open = m.end() - 1
        p_close = _find_matching_paren(cleaned, p_open)
        if p_close == -1:
            continue
        m_brace = re.match(r"^[^{;=]*\{", cleaned[p_close + 1 :])
        if not m_brace:
            continue
        open_idx = p_close + 1 + m_brace.end() - 1
        close_idx = _find_matching_brace(cleaned, open_idx)
        owners = [t for s, e, t in type_spans if s < m.start() < e]
        qname = f"{'.'.join(owners)}.{fname}" if owners else fname
        register("function", qname, cleaned[m.start() : close_idx + 1])
    return (True, symbols)


def extract_sql_symbols(text: str) -> tuple[bool, list[Symbol]]:
    if not text.strip():
        return (True, [])
    cleaned = _strip_sql_comments(text)
    symbols: list[Symbol] = []
    seen: Counter[tuple[str, str]] = Counter()

    def register(kind: str, raw_name: str, body: str) -> None:
        key_name = raw_name.strip('"`[]').lower()
        seen[(kind, key_name)] += 1
        cnt = seen[(kind, key_name)]
        name = key_name if cnt == 1 else f"{key_name}#{cnt}"
        symbols.append(Symbol(kind=kind, name=name, body_hash=sha256_text(body)))

    statements = [s.strip() for s in cleaned.split(";") if s.strip()]
    for stmt in statements:
        m_tbl = re.match(
            r"(?is)^CREATE\s+(?:OR\s+REPLACE\s+)?(?:TEMP(?:ORARY)?\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z_\"`\[\]][\w.\"`\[\]]*)",
            stmt,
        )
        if m_tbl:
            register("table", m_tbl.group(1), stmt)
            continue
        m_idx = re.match(
            r"(?is)^CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z_\"`\[\]][\w.\"`\[\]]*)",
            stmt,
        )
        if m_idx:
            register("index", m_idx.group(1), stmt)
            continue
        m_fn = re.match(
            r"(?is)^CREATE\s+(?:OR\s+REPLACE\s+)?(?:FUNCTION|PROCEDURE)\s+([A-Za-z_\"`\[\]][\w.\"`\[\]]*)",
            stmt,
        )
        if m_fn:
            register("function", m_fn.group(1), stmt)
            continue
    return (True, symbols)


SYMBOL_PARSABLE_EXTS = (
    {".py", ".go", ".rs", ".gd", ".lua", ".luau", ".sql"}
    | TS_JS_EXTS
    | {".cs", ".java", ".kt", ".kts", ".php", ".cpp", ".cc", ".cxx", ".c", ".h", ".hpp", ".swift", ".dart"}
)


def extract_symbols_for_text(ext: str, text: str) -> tuple[bool, list[Symbol]]:
    ext = ext.lower()
    if ext == ".py":
        return extract_python_symbols(text)
    if ext in TS_JS_EXTS:
        return extract_ts_js_symbols_fallback(text)
    if ext == ".go":
        return extract_go_symbols(text)
    if ext == ".rs":
        return extract_rust_symbols(text)
    if ext == ".gd":
        return extract_gdscript_symbols(text)
    if ext in LUA_EXTS:
        return extract_lua_symbols(text)
    if ext == ".sql":
        return extract_sql_symbols(text)
    if ext in {".cs", ".java", ".kt", ".kts", ".php", ".cpp", ".cc", ".cxx", ".c", ".h", ".hpp", ".swift", ".dart"}:
        return extract_brace_oop_symbols(text)
    return (False, [])


# ---------------------------------------------------------------------------
# Dependency manifest parsers (C2)
# ---------------------------------------------------------------------------

def _parse_package_json_deps(text: str | None) -> dict[str, str]:
    if not text or not text.strip():
        return {}
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        return {}
    deps: dict[str, str] = {}
    for section in ("dependencies", "devDependencies", "peerDependencies", "optionalDependencies"):
        sec = data.get(section)
        if isinstance(sec, dict):
            for k, v in sec.items():
                deps[str(k)] = str(v)
    return deps


def _parse_requirements_deps(text: str | None) -> dict[str, str]:
    if not text:
        return {}
    deps: dict[str, str] = {}
    for raw in text.splitlines():
        line = raw.split("#", 1)[0].strip()
        if not line or line.startswith("-"):
            continue
        m = re.match(r"^([A-Za-z0-9_.-]+)(?:\[[^\]]*\])?\s*(.*)$", line)
        if m:
            pkg = re.sub(r"[-_.]+", "-", m.group(1).lower())
            deps[pkg] = m.group(2).strip()
    return deps


def _parse_pyproject_deps(text: str | None) -> dict[str, str]:
    if not text or not text.strip():
        return {}
    try:
        data = tomllib.loads(text)
    except tomllib.TOMLDecodeError:
        return {}
    deps: dict[str, str] = {}
    project = data.get("project", {})
    if isinstance(project, dict):
        for spec in project.get("dependencies", []) or []:
            if isinstance(spec, str):
                m = re.match(r"^([A-Za-z0-9_.-]+)(?:\[[^\]]*\])?\s*(.*)$", spec.strip())
                if m:
                    deps[re.sub(r"[-_.]+", "-", m.group(1).lower())] = m.group(2).strip()
        opt = project.get("optional-dependencies", {})
        if isinstance(opt, dict):
            for group_specs in opt.values():
                if isinstance(group_specs, list):
                    for spec in group_specs:
                        if isinstance(spec, str):
                            m = re.match(r"^([A-Za-z0-9_.-]+)(?:\[[^\]]*\])?\s*(.*)$", spec.strip())
                            if m:
                                deps[re.sub(r"[-_.]+", "-", m.group(1).lower())] = m.group(2).strip()
    poetry = data.get("tool", {}).get("poetry", {})
    if isinstance(poetry, dict):
        for sec_name in ("dependencies", "dev-dependencies"):
            sec = poetry.get(sec_name, {})
            if isinstance(sec, dict):
                for k, v in sec.items():
                    if k.lower() != "python":
                        deps[re.sub(r"[-_.]+", "-", k.lower())] = str(v)
    return deps


def _parse_cargo_deps(text: str | None) -> dict[str, str]:
    if not text or not text.strip():
        return {}
    try:
        data = tomllib.loads(text)
    except tomllib.TOMLDecodeError:
        return {}
    deps: dict[str, str] = {}
    for sec_name in ("dependencies", "dev-dependencies", "build-dependencies"):
        sec = data.get(sec_name, {})
        if isinstance(sec, dict):
            for k, v in sec.items():
                deps[str(k)] = str(v)
    return deps


def _parse_go_mod_deps(text: str | None) -> dict[str, str]:
    if not text:
        return {}
    deps: dict[str, str] = {}
    in_block = False
    for raw in text.splitlines():
        line = raw.split("//", 1)[0].strip()
        if not line:
            continue
        if re.match(r"^require\s*\($", line):
            in_block = True
            continue
        if in_block:
            if line == ")":
                in_block = False
                continue
            parts = line.split()
            if len(parts) >= 2:
                deps[parts[0]] = parts[1]
            continue
        m = re.match(r"^require\s+(\S+)\s+(\S+)", line)
        if m:
            deps[m.group(1)] = m.group(2)
    return deps


def parse_dependencies(relpath: str, text: str | None) -> dict[str, str]:
    name = Path(normalize_relpath(relpath)).name.lower()
    if name == "package.json":
        return _parse_package_json_deps(text)
    if re.match(r"^requirements.*\.txt$", name):
        return _parse_requirements_deps(text)
    if name == "pyproject.toml":
        return _parse_pyproject_deps(text)
    if name == "cargo.toml":
        return _parse_cargo_deps(text)
    if name == "go.mod":
        return _parse_go_mod_deps(text)
    return {}


# ---------------------------------------------------------------------------
# Git & Snapshot Change Collection
# ---------------------------------------------------------------------------

def run_git(repo: Path, args: list[str], binary: bool = False) -> subprocess.CompletedProcess[Any]:
    return subprocess.run(
        ["git", "-C", str(repo), *args],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=False,
        text=not binary,
        encoding=None if binary else "utf-8",
        errors=None if binary else "replace",
    )


def is_git_repo(repo: Path) -> bool:
    res = run_git(repo, ["rev-parse", "--is-inside-work-tree"])
    return res.returncode == 0 and res.stdout.strip() == "true"


def git_head_sha(repo: Path) -> str | None:
    res = run_git(repo, ["rev-parse", "--verify", "HEAD"])
    return res.stdout.strip() if res.returncode == 0 else None


def git_show_bytes(repo: Path, ref: str, relpath: str) -> bytes | None:
    res = run_git(repo, ["show", f"{ref}:{relpath}"], binary=True)
    return res.stdout if res.returncode == 0 else None


def matches_scopes(relpath: str, scopes: list[str] | None) -> bool:
    if not scopes:
        return True
    norm = normalize_relpath(relpath)
    for sc in scopes:
        sc_norm = normalize_relpath(sc).rstrip("/")
        if norm == sc_norm or norm.startswith(sc_norm + "/"):
            return True
    return False


def collect_git_changes(repo: Path, base_ref: str | None, scopes: list[str] | None) -> tuple[list[FileChange], dict[str, Any]]:
    head = git_head_sha(repo)
    effective_base = base_ref or head
    changes: list[FileChange] = []
    seen_paths: set[str] = set()

    if effective_base:
        # Compare base commit directly against working tree (covers multi-commits + staged + unstaged!)
        diff_res = run_git(repo, ["diff", "--name-status", "-z", "-M", "-C", effective_base])
        if diff_res.returncode == 0 and diff_res.stdout:
            tokens = diff_res.stdout.split("\0")
            idx = 0
            while idx < len(tokens):
                status_tok = tokens[idx]
                if not status_tok:
                    idx += 1
                    continue
                code = status_tok[0]
                if code in ("R", "C") and idx + 2 < len(tokens):
                    old_p = normalize_relpath(tokens[idx + 1])
                    new_p = normalize_relpath(tokens[idx + 2])
                    idx += 3
                    if is_excluded(new_p) and is_excluded(old_p):
                        continue
                    if not (matches_scopes(new_p, scopes) or matches_scopes(old_p, scopes)):
                        continue
                    old_b = git_show_bytes(repo, effective_base, old_p)
                    new_file = repo / new_p
                    new_b = new_file.read_bytes() if new_file.is_file() else None
                    changes.append(
                        FileChange(
                            status="R" if code == "R" else "A",
                            path=new_p,
                            old_path=old_p if code == "R" else None,
                            old_bytes=old_b if code == "R" else None,
                            new_bytes=new_b,
                            category=classify_file(new_p),
                        )
                    )
                    seen_paths.add(new_p)
                elif idx + 1 < len(tokens):
                    p = normalize_relpath(tokens[idx + 1])
                    idx += 2
                    if is_excluded(p) or not matches_scopes(p, scopes):
                        continue
                    old_b = git_show_bytes(repo, effective_base, p) if code != "A" else None
                    new_file = repo / p
                    new_b = new_file.read_bytes() if (code != "D" and new_file.is_file()) else None
                    mapped_status = code if code in ("A", "M", "D") else "M"
                    changes.append(
                        FileChange(
                            status=mapped_status,
                            path=p,
                            old_path=p if mapped_status != "A" else None,
                            old_bytes=old_b,
                            new_bytes=new_b,
                            category=classify_file(p),
                        )
                    )
                    seen_paths.add(p)
                else:
                    idx += 1
    else:
        # Repo without any commits yet: all tracked staged files are added
        ls_cached = run_git(repo, ["ls-files", "-z"])
        if ls_cached.returncode == 0 and ls_cached.stdout:
            for raw_p in ls_cached.stdout.split("\0"):
                if not raw_p:
                    continue
                p = normalize_relpath(raw_p)
                if p in seen_paths or is_excluded(p) or not matches_scopes(p, scopes):
                    continue
                f = repo / p
                if f.is_file():
                    changes.append(
                        FileChange(status="A", path=p, old_path=None, old_bytes=None, new_bytes=f.read_bytes(), category=classify_file(p))
                    )
                    seen_paths.add(p)

    # Always include untracked non-ignored files
    untracked = run_git(repo, ["ls-files", "--others", "--exclude-standard", "-z"])
    if untracked.returncode == 0 and untracked.stdout:
        for raw_p in untracked.stdout.split("\0"):
            if not raw_p:
                continue
            p = normalize_relpath(raw_p)
            if p in seen_paths or is_excluded(p) or not matches_scopes(p, scopes):
                continue
            f = repo / p
            if f.is_file():
                changes.append(
                    FileChange(status="A", path=p, old_path=None, old_bytes=None, new_bytes=f.read_bytes(), category=classify_file(p))
                )
                seen_paths.add(p)

    meta = {
        "mode": "git",
        "base_ref": effective_base or "(empty-tree)",
        "head_sha": head,
    }
    return changes, meta


def scan_workspace_files(repo: Path, scopes: list[str] | None) -> dict[str, dict[str, Any]]:
    snapshot: dict[str, dict[str, Any]] = {}
    targets: list[Path] = []
    if scopes:
        for sc in scopes:
            p = repo / sc
            if p.is_file():
                targets.append(p)
            elif p.is_dir():
                for root_dir, dirs, files in os.walk(p):
                    dirs[:] = [d for d in dirs if d.lower() not in EXCLUDED_DIRS]
                    for fn in files:
                        targets.append(Path(root_dir) / fn)
    else:
        for root_dir, dirs, files in os.walk(repo):
            dirs[:] = [d for d in dirs if d.lower() not in EXCLUDED_DIRS]
            for fn in files:
                targets.append(Path(root_dir) / fn)

    for f in targets:
        try:
            rel = normalize_relpath(f.relative_to(repo).as_posix())
        except ValueError:
            continue
        if is_excluded(rel):
            continue
        try:
            data = f.read_bytes()
        except OSError:
            continue
        is_text = len(data) <= MAX_TEXT_SNAPSHOT_BYTES and (b"\x00" not in data[:8192])
        content = data.decode("utf-8", errors="replace") if is_text else None
        snapshot[rel] = {
            "sha256": sha256_bytes(data),
            "size": len(data),
            "is_text": is_text,
            "content": content,
        }
    return snapshot


def create_baseline(repo: Path, state_file: Path, scopes: list[str] | None) -> dict[str, Any]:
    git_ok = is_git_repo(repo)
    payload: dict[str, Any] = {
        "version": 1,
        "repo": str(repo.resolve()),
        "is_git": git_ok,
        "git_head": git_head_sha(repo) if git_ok else None,
        "scopes": scopes or [],
    }
    if git_ok:
        # Capture any pre-existing dirty/untracked files so they are NOT counted as task work
        dirty_files: dict[str, dict[str, Any]] = {}
        pre_changes, _ = collect_git_changes(repo, payload["git_head"], scopes)
        for ch in pre_changes:
            if ch.status == "D":
                dirty_files[ch.path] = {"deleted": True}
            elif ch.new_bytes is not None:
                is_text = len(ch.new_bytes) <= MAX_TEXT_SNAPSHOT_BYTES and (b"\x00" not in ch.new_bytes[:8192])
                dirty_files[ch.path] = {
                    "deleted": False,
                    "sha256": sha256_bytes(ch.new_bytes),
                    "size": len(ch.new_bytes),
                    "is_text": is_text,
                    "content": ch.new_bytes.decode("utf-8", errors="replace") if is_text else None,
                }
        payload["dirty_overrides"] = dirty_files
    else:
        payload["files"] = scan_workspace_files(repo, scopes)

    state_file.parent.mkdir(parents=True, exist_ok=True)
    state_file.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    return payload


def _detect_snapshot_renames(
    deleted: dict[str, dict[str, Any]],
    added: dict[str, dict[str, Any]],
) -> list[tuple[str, str]]:
    """Pair deleted & added files that are exact or near-exact renames (>=0.65 similarity)."""
    renames: list[tuple[str, str]] = []
    used_added: set[str] = set()
    used_deleted: set[str] = set()

    # Exact SHA256 match first
    for d_path, d_info in deleted.items():
        for a_path, a_info in added.items():
            if a_path in used_added:
                continue
            if d_info.get("sha256") == a_info.get("sha256"):
                renames.append((d_path, a_path))
                used_deleted.add(d_path)
                used_added.add(a_path)
                break

    # Similarity match on text files of same extension
    for d_path, d_info in deleted.items():
        if d_path in used_deleted or not d_info.get("is_text"):
            continue
        d_ext = Path(d_path).suffix.lower()
        d_txt = d_info.get("content") or ""
        best_ratio = 0.0
        best_a: str | None = None
        for a_path, a_info in added.items():
            if a_path in used_added or not a_info.get("is_text"):
                continue
            if Path(a_path).suffix.lower() != d_ext:
                continue
            a_txt = a_info.get("content") or ""
            ratio = difflib.SequenceMatcher(None, d_txt.splitlines(), a_txt.splitlines()).ratio()
            if ratio >= 0.65 and ratio > best_ratio:
                best_ratio = ratio
                best_a = a_path
        if best_a is not None:
            renames.append((d_path, best_a))
            used_deleted.add(d_path)
            used_added.add(best_a)

    return renames


def collect_baseline_changes(repo: Path, baseline_path: Path, scopes_override: list[str] | None) -> tuple[list[FileChange], dict[str, Any]]:
    data = json.loads(baseline_path.read_text(encoding="utf-8"))
    scopes = scopes_override if scopes_override is not None else (data.get("scopes") or None)

    if data.get("is_git") and is_git_repo(repo):
        base_head = data.get("git_head")
        dirty_overrides: dict[str, dict[str, Any]] = data.get("dirty_overrides", {})
        git_changes, meta = collect_git_changes(repo, base_head, scopes)
        # Reconcile pre-existing dirty files so only deltas since baseline are reported
        adjusted: list[FileChange] = []
        seen_now: set[str] = set()
        for ch in git_changes:
            seen_now.add(ch.path)
            if ch.path in dirty_overrides:
                ov = dirty_overrides[ch.path]
                if ov.get("deleted"):
                    if ch.status == "D":
                        continue  # Already deleted before task
                    # Was deleted before task, now exists -> created
                    adjusted.append(
                        FileChange(status="A", path=ch.path, old_path=None, old_bytes=None, new_bytes=ch.new_bytes, category=ch.category)
                    )
                else:
                    old_sha = ov.get("sha256")
                    new_sha = sha256_bytes(ch.new_bytes) if ch.new_bytes is not None else None
                    if ch.status != "D" and old_sha == new_sha:
                        continue  # Unchanged since task start!
                    old_b = ov["content"].encode("utf-8") if ov.get("content") is not None else ch.old_bytes
                    adjusted.append(
                        FileChange(
                            status="D" if ch.status == "D" else "M",
                            path=ch.path,
                            old_path=ch.path,
                            old_bytes=old_b,
                            new_bytes=ch.new_bytes,
                            category=ch.category,
                        )
                    )
            else:
                adjusted.append(ch)
        # Check files that were dirty at baseline and reverted to HEAD during task
        for p, ov in dirty_overrides.items():
            if p not in seen_now and matches_scopes(p, scopes) and not is_excluded(p):
                cur_file = repo / p
                cur_b = cur_file.read_bytes() if cur_file.is_file() else None
                if ov.get("deleted") and cur_b is not None:
                    adjusted.append(FileChange(status="A", path=p, old_path=None, old_bytes=None, new_bytes=cur_b, category=classify_file(p)))
                elif not ov.get("deleted") and cur_b is not None and sha256_bytes(cur_b) != ov.get("sha256"):
                    old_b = ov["content"].encode("utf-8") if ov.get("content") is not None else None
                    adjusted.append(FileChange(status="M", path=p, old_path=p, old_bytes=old_b, new_bytes=cur_b, category=classify_file(p)))
        meta["mode"] = "git-baseline"
        return adjusted, meta

    # Non-Git snapshot comparison
    before_files: dict[str, dict[str, Any]] = data.get("files", {})
    after_files = scan_workspace_files(repo, scopes)

    deleted_map = {p: info for p, info in before_files.items() if p not in after_files and matches_scopes(p, scopes)}
    added_map = {p: info for p, info in after_files.items() if p not in before_files and matches_scopes(p, scopes)}
    renames = _detect_snapshot_renames(deleted_map, added_map)
    renamed_old = {o for o, _ in renames}
    renamed_new = {n for _, n in renames}

    changes: list[FileChange] = []
    for o_path, n_path in renames:
        o_info = before_files[o_path]
        n_info = after_files[n_path]
        o_b = o_info["content"].encode("utf-8") if o_info.get("content") is not None else None
        n_f = repo / n_path
        n_b = n_f.read_bytes() if n_f.is_file() else None
        changes.append(
            FileChange(status="R", path=n_path, old_path=o_path, old_bytes=o_b, new_bytes=n_b, category=classify_file(n_path))
        )

    for p, info in added_map.items():
        if p in renamed_new:
            continue
        f = repo / p
        changes.append(
            FileChange(status="A", path=p, old_path=None, old_bytes=None, new_bytes=f.read_bytes() if f.is_file() else None, category=classify_file(p))
        )

    for p, info in deleted_map.items():
        if p in renamed_old:
            continue
        o_b = info["content"].encode("utf-8") if info.get("content") is not None else None
        changes.append(
            FileChange(status="D", path=p, old_path=p, old_bytes=o_b, new_bytes=None, category=classify_file(p))
        )

    for p, n_info in after_files.items():
        if p in before_files and matches_scopes(p, scopes):
            o_info = before_files[p]
            if o_info.get("sha256") != n_info.get("sha256"):
                o_b = o_info["content"].encode("utf-8") if o_info.get("content") is not None else None
                f = repo / p
                n_b = f.read_bytes() if f.is_file() else None
                changes.append(
                    FileChange(status="M", path=p, old_path=p, old_bytes=o_b, new_bytes=n_b, category=classify_file(p))
                )

    meta = {
        "mode": "snapshot-baseline",
        "baseline_file": str(baseline_path),
    }
    return changes, meta


# ---------------------------------------------------------------------------
# Main statistical computation engine
# ---------------------------------------------------------------------------

def compute_statistics(
    repo: Path,
    changes: list[FileChange],
    meta: dict[str, Any],
    ts_ast_mode: str = "auto",
) -> dict[str, Any]:
    # 1. File counts overall & per category
    cat_counts: dict[str, dict[str, int]] = {
        cat: {"created": 0, "modified": 0, "deleted": 0, "renamed": 0}
        for cat in ("code", "config", "docs", "assets", "other")
    }
    for ch in changes:
        bucket = cat_counts[ch.category]
        if ch.status == "A":
            bucket["created"] += 1
        elif ch.status == "D":
            bucket["deleted"] += 1
        elif ch.status == "R":
            bucket["renamed"] += 1
            # Count renamed file with actual content edits as modified too only if lines changed (handled below)
        else:
            bucket["modified"] += 1

    # 2. Code lines (pure vs raw) + move detection across all code files
    all_code_deleted: list[str] = []
    all_code_added: list[str] = []
    raw_code_added = 0
    raw_code_deleted = 0
    unfiltered_comment_files: list[str] = []

    non_code_line_stats: dict[str, dict[str, int]] = {
        "config": {"lines_added": 0, "lines_deleted": 0},
        "docs": {"lines_added": 0, "lines_deleted": 0},
    }

    # Prepare symbol extraction batches
    ts_batch_items: list[dict[str, str]] = []
    code_changes: list[tuple[FileChange, str, str]] = []

    for ch in changes:
        old_txt = decode_text(ch.old_bytes) or ""
        new_txt = decode_text(ch.new_bytes) or ""

        if ch.category in ("config", "docs"):
            d_raw, a_raw = diff_line_lists(old_txt.splitlines(), new_txt.splitlines())
            non_code_line_stats[ch.category]["lines_deleted"] += len(d_raw)
            non_code_line_stats[ch.category]["lines_added"] += len(a_raw)
            if ch.status == "R" and (d_raw or a_raw):
                cat_counts[ch.category]["modified"] += 1
            continue

        if ch.category != "code":
            continue

        ext = Path(ch.path).suffix.lower()
        code_changes.append((ch, old_txt, new_txt))

        # Raw diff
        d_raw, a_raw = diff_line_lists(old_txt.splitlines(), new_txt.splitlines())
        raw_code_deleted += len(d_raw)
        raw_code_added += len(a_raw)

        # Pure code diff (comment-filtered)
        sup_old, old_pure = extract_code_lines(old_txt, ext)
        sup_new, new_pure = extract_code_lines(new_txt, ext)
        if not (sup_old and sup_new):
            unfiltered_comment_files.append(ch.path)

        d_pure, a_pure = diff_line_lists(old_pure, new_pure)
        all_code_deleted.extend(d_pure)
        all_code_added.extend(a_pure)

        if ch.status == "R" and (d_raw or a_raw):
            cat_counts["code"]["modified"] += 1

        if ts_ast_mode == "auto" and ext in TS_JS_EXTS:
            if old_txt.strip():
                ts_batch_items.append({"id": f"old::{ch.path}", "path": ch.old_path or ch.path, "content": old_txt})
            if new_txt.strip():
                ts_batch_items.append({"id": f"new::{ch.path}", "path": ch.path, "content": new_txt})

    # Detect moved lines across all code files (excluding trivial delimiter lines)
    deleted_movable = Counter(ln for ln in all_code_deleted if is_movable_line(ln))
    added_movable = Counter(ln for ln in all_code_added if is_movable_line(ln))
    moved_lines = 0
    for ln, d_cnt in deleted_movable.items():
        if ln in added_movable:
            moved_lines += min(d_cnt, added_movable[ln])

    pure_added = len(all_code_added) - moved_lines
    pure_deleted = len(all_code_deleted) - moved_lines
    pure_net = pure_added - pure_deleted

    # 3. Symbol analysis (functions, classes, interfaces, SQL tables/indexes)
    ts_ast_results = run_ts_ast_batch(repo, ts_batch_items) if ts_batch_items else None
    ts_analyzer_used = "typescript-api" if (ts_ast_results is not None and ts_batch_items) else (
        "python-structural" if any(Path(c.path).suffix.lower() in TS_JS_EXTS for c, _, _ in code_changes) else None
    )

    sym_created: dict[str, list[tuple[str, str, str]]] = {k: [] for k in ("function", "class", "interface", "table", "index")}
    sym_modified: dict[str, list[tuple[str, str]]] = {k: [] for k in ("function", "class", "interface", "table", "index")}
    sym_deleted: dict[str, list[tuple[str, str, str]]] = {k: [] for k in ("function", "class", "interface", "table", "index")}
    sym_moved: dict[str, int] = {k: 0 for k in ("function", "class", "interface", "table", "index")}

    parsable_code_files = 0
    unparsable_code_files: list[str] = []

    for ch, old_txt, new_txt in code_changes:
        ext = Path(ch.path).suffix.lower()
        if ext in TS_JS_EXTS and ts_ast_results is not None:
            ok_old = True
            ok_new = True
            old_syms = ts_ast_results.get(f"old::{ch.path}", []) if old_txt.strip() else []
            new_syms = ts_ast_results.get(f"new::{ch.path}", []) if new_txt.strip() else []
        else:
            ok_old, old_syms = extract_symbols_for_text(ext, old_txt)
            ok_new, new_syms = extract_symbols_for_text(ext, new_txt)

        if not (ok_old and ok_new):
            unparsable_code_files.append(ch.path)
            continue

        parsable_code_files += 1
        old_map = {(s.kind, s.name): s.body_hash for s in old_syms}
        new_map = {(s.kind, s.name): s.body_hash for s in new_syms}

        for key, new_hash in new_map.items():
            kind, name = key
            if key not in old_map:
                sym_created[kind].append((ch.path, name, new_hash))
            elif old_map[key] != new_hash:
                sym_modified[kind].append((ch.path, name))

        for key, old_hash in old_map.items():
            kind, name = key
            if key not in new_map:
                sym_deleted[kind].append((ch.path, name, old_hash))

    # Cross-file symbol move detection (same kind + same body_hash deleted in file A & created in file B)
    for kind in ("function", "class", "interface", "table", "index"):
        del_list = sym_deleted[kind]
        cre_list = sym_created[kind]
        remaining_del: list[tuple[str, str, str]] = []
        used_cre: set[int] = set()
        for d_path, d_name, d_hash in del_list:
            match_idx = None
            for idx, (c_path, c_name, c_hash) in enumerate(cre_list):
                if idx in used_cre:
                    continue
                if c_hash == d_hash and (c_name == d_name or c_name.split(".")[-1] == d_name.split(".")[-1]):
                    match_idx = idx
                    break
            if match_idx is not None:
                used_cre.add(match_idx)
                sym_moved[kind] += 1
            else:
                remaining_del.append((d_path, d_name, d_hash))
        sym_deleted[kind] = remaining_del
        sym_created[kind] = [item for idx, item in enumerate(cre_list) if idx not in used_cre]

    # Determine whether function stats are verified or N/D
    if not code_changes:
        functions_available = True  # Zero code files touched -> 0 functions changed
    elif parsable_code_files == 0 and unparsable_code_files:
        functions_available = False  # Only non-function code files (e.g. HTML/CSS) -> N/D
    else:
        functions_available = True

    # 4. Dependency changes (C2)
    deps_added: list[str] = []
    deps_removed: list[str] = []
    deps_updated: list[str] = []
    dep_manifests_touched: list[str] = []

    for ch in changes:
        if is_dependency_manifest(ch.path):
            dep_manifests_touched.append(ch.path)
            old_deps = parse_dependencies(ch.old_path or ch.path, decode_text(ch.old_bytes))
            new_deps = parse_dependencies(ch.path, decode_text(ch.new_bytes))
            for pkg, ver in new_deps.items():
                if pkg not in old_deps:
                    deps_added.append(pkg)
                elif old_deps[pkg] != ver:
                    deps_updated.append(pkg)
            for pkg in old_deps:
                if pkg not in new_deps:
                    deps_removed.append(pkg)

    # 5. Contextual metrics (Assets, Web/UI, Game Dev, Database)
    asset_changes = [ch for ch in changes if ch.category == "assets"]
    asset_formats = sorted({Path(ch.path).suffix.lower() for ch in asset_changes if Path(ch.path).suffix})
    asset_new_bytes = sum(len(ch.new_bytes) for ch in asset_changes if ch.status in ("A", "M") and ch.new_bytes)
    scenes_touched = [
        ch.path
        for ch in changes
        if Path(ch.path).suffix.lower() in SCENE_EXTS or re.search(r"scene", Path(ch.path).stem, re.IGNORECASE)
    ]
    ui_components_created = sum(1 for ch in changes if ch.status == "A" and Path(ch.path).suffix.lower() in UI_COMPONENT_EXTS)
    ui_components_modified = sum(1 for ch in changes if ch.status == "M" and Path(ch.path).suffix.lower() in UI_COMPONENT_EXTS)
    ui_components_deleted = sum(1 for ch in changes if ch.status == "D" and Path(ch.path).suffix.lower() in UI_COMPONENT_EXTS)
    styles_touched = sum(1 for ch in changes if Path(ch.path).suffix.lower() in STYLE_EXTS)
    sql_migrations_touched = sum(
        1 for ch in changes if Path(ch.path).suffix.lower() == ".sql" and "migration" in ch.path.lower()
    )

    total_files_created = sum(v["created"] for v in cat_counts.values())
    total_files_modified = sum(v["modified"] for v in cat_counts.values())
    total_files_deleted = sum(v["deleted"] for v in cat_counts.values())
    total_files_renamed = sum(v["renamed"] for v in cat_counts.values())

    return {
        "meta": {
            **meta,
            "ts_analyzer": ts_analyzer_used,
            "comment_filtering_exact": len(unfiltered_comment_files) == 0,
            "unfiltered_comment_files": unfiltered_comment_files,
            "unparsable_code_files": unparsable_code_files,
        },
        "code": {
            "lines_added": pure_added,
            "lines_deleted": pure_deleted,
            "lines_net": pure_net,
            "lines_moved": moved_lines,
            "raw_lines_added": raw_code_added,
            "raw_lines_deleted": raw_code_deleted,
            "files_created": cat_counts["code"]["created"],
            "files_modified": cat_counts["code"]["modified"],
            "files_deleted": cat_counts["code"]["deleted"],
            "files_renamed": cat_counts["code"]["renamed"],
        },
        "files_total": {
            "created": total_files_created,
            "modified": total_files_modified,
            "deleted": total_files_deleted,
            "renamed": total_files_renamed,
        },
        "by_category": {
            "code": cat_counts["code"],
            "config": {**cat_counts["config"], **non_code_line_stats["config"]},
            "docs": {**cat_counts["docs"], **non_code_line_stats["docs"]},
            "assets": {
                **cat_counts["assets"],
                "formats": asset_formats,
                "new_or_modified_bytes": asset_new_bytes,
            },
            "other": cat_counts["other"],
        },
        "symbols": {
            "functions_available": functions_available,
            "functions": {
                "created": len(sym_created["function"]) if functions_available else None,
                "modified": len(sym_modified["function"]) if functions_available else None,
                "deleted": len(sym_deleted["function"]) if functions_available else None,
                "moved": sym_moved["function"] if functions_available else None,
            },
            "classes": {
                "created": len(sym_created["class"]),
                "modified": len(sym_modified["class"]),
                "deleted": len(sym_deleted["class"]),
            },
            "interfaces": {
                "created": len(sym_created["interface"]),
                "modified": len(sym_modified["interface"]),
                "deleted": len(sym_deleted["interface"]),
            },
            "sql": {
                "tables_created": len(sym_created["table"]),
                "tables_modified": len(sym_modified["table"]),
                "tables_deleted": len(sym_deleted["table"]),
                "indexes_created": len(sym_created["index"]),
                "indexes_deleted": len(sym_deleted["index"]),
                "migrations_touched": sql_migrations_touched,
            },
        },
        "dependencies": {
            "manifests_touched": dep_manifests_touched,
            "added": sorted(set(deps_added)),
            "removed": sorted(set(deps_removed)),
            "updated": sorted(set(deps_updated)),
        },
        "contextual": {
            "ui_components": {
                "created": ui_components_created,
                "modified": ui_components_modified,
                "deleted": ui_components_deleted,
            },
            "styles_touched": styles_touched,
            "scenes_touched": scenes_touched,
        },
    }


def _fmt_bytes(num_bytes: int) -> str:
    if num_bytes < 1024:
        return f"{num_bytes} o"
    if num_bytes < 1024 * 1024:
        return f"{num_bytes / 1024:.1f} Ko"
    return f"{num_bytes / (1024 * 1024):.2f} Mo"


def _fmt_signed(val: int) -> str:
    if val > 0:
        return f"+{val}"
    return str(val)


def render_markdown(stats: dict[str, Any]) -> str:
    code = stats["code"]
    totals = stats["files_total"]
    by_cat = stats["by_category"]
    syms = stats["symbols"]
    deps = stats["dependencies"]
    ctx = stats["contextual"]
    meta = stats["meta"]

    lines: list[str] = ["### Bilan de la tâche", ""]

    # Code section
    lines.append("**Modifications du code**")
    lines.append(f"- Lignes ajoutées : `+{code['lines_added']}`")
    lines.append(f"- Lignes supprimées : `-{code['lines_deleted']}`")
    lines.append(f"- Bilan net : `{_fmt_signed(code['lines_net'])}`")
    if code["lines_moved"] > 0:
        lines.append(f"- Lignes déplacées : `{code['lines_moved']}` *(non comptées comme ajouts/suppressions)*")
    if not meta["comment_filtering_exact"]:
        lines.append(f"- Note comptage : inclut les lignes brutes pour {len(meta['unfiltered_comment_files'])} fichier(s) sans parseur de commentaires dédié")
    lines.append(f"- Fichiers modifiés : `{totals['modified']}`")
    lines.append(f"- Fichiers créés : `{totals['created']}`")
    lines.append(f"- Fichiers supprimés : `{totals['deleted']}`")
    if totals["renamed"] > 0:
        lines.append(f"- Fichiers renommés : `{totals['renamed']}`")

    # Category breakdown note when docs/config/assets are involved
    cat_parts: list[str] = []
    if any(by_cat["code"][k] for k in ("created", "modified", "deleted")):
        c = by_cat["code"]
        cat_parts.append(f"code (+{c['created']}/~{c['modified']}/-{c['deleted']})")
    if any(by_cat["config"][k] for k in ("created", "modified", "deleted")):
        c = by_cat["config"]
        cat_parts.append(f"config (+{c['created']}/~{c['modified']}/-{c['deleted']}, +{c['lines_added']}/-{c['lines_deleted']} l.)")
    if any(by_cat["docs"][k] for k in ("created", "modified", "deleted")):
        c = by_cat["docs"]
        cat_parts.append(f"docs (+{c['created']}/~{c['modified']}/-{c['deleted']}, +{c['lines_added']}/-{c['lines_deleted']} l.)")
    if any(by_cat["assets"][k] for k in ("created", "modified", "deleted")):
        c = by_cat["assets"]
        cat_parts.append(f"assets (+{c['created']}/~{c['modified']}/-{c['deleted']})")
    if len(cat_parts) > 1 or (cat_parts and not any(by_cat["code"][k] for k in ("created", "modified", "deleted"))):
        lines.append(f"- Répartition : {' · '.join(cat_parts)}")

    lines.append("")
    lines.append("**Fonctions**")
    if syms["functions_available"]:
        fn = syms["functions"]
        lines.append(f"- Créées : `{fn['created']}`")
        lines.append(f"- Modifiées : `{fn['modified']}`")
        lines.append(f"- Supprimées : `{fn['deleted']}`")
        if fn["moved"]:
            lines.append(f"- Déplacées : `{fn['moved']}`")
    else:
        lines.append("- Créées : `N/D`")
        lines.append("- Modifiées : `N/D`")
        lines.append("- Supprimées : `N/D`")

    # Contextual "Autres statistiques utiles"
    extras: list[str] = []
    cls = syms["classes"]
    if cls["created"] or cls["modified"] or cls["deleted"]:
        extras.append(f"- Classes : `+{cls['created']} / ~{cls['modified']} / -{cls['deleted']}`")
    ifc = syms["interfaces"]
    if ifc["created"] or ifc["modified"] or ifc["deleted"]:
        extras.append(f"- Interfaces : `+{ifc['created']} / ~{ifc['modified']} / -{ifc['deleted']}`")
    if deps["added"] or deps["removed"] or deps["updated"]:
        dep_bits: list[str] = []
        if deps["added"]:
            dep_bits.append(f"+{len(deps['added'])} ({', '.join(deps['added'][:5])}{'…' if len(deps['added']) > 5 else ''})")
        if deps["removed"]:
            dep_bits.append(f"-{len(deps['removed'])} ({', '.join(deps['removed'][:5])}{'…' if len(deps['removed']) > 5 else ''})")
        if deps["updated"]:
            dep_bits.append(f"~{len(deps['updated'])} maj")
        extras.append(f"- Dépendances : `{' / '.join(dep_bits)}`")
    ui = ctx["ui_components"]
    if ui["created"] or ui["modified"] or ui["deleted"]:
        extras.append(f"- Composants UI : `+{ui['created']} / ~{ui['modified']} / -{ui['deleted']}`")
    if ctx["scenes_touched"]:
        extras.append(f"- Scènes touchées : `{len(ctx['scenes_touched'])}`")
    assets = by_cat["assets"]
    if assets["created"] or assets["modified"] or assets["deleted"]:
        fmt_str = ", ".join(assets["formats"]) if assets["formats"] else "N/D"
        extras.append(
            f"- Assets : `+{assets['created']} / ~{assets['modified']} / -{assets['deleted']}` ({fmt_str}, {_fmt_bytes(assets['new_or_modified_bytes'])})"
        )
    sql = syms["sql"]
    if sql["tables_created"] or sql["tables_modified"] or sql["tables_deleted"]:
        extras.append(f"- Tables SQL : `+{sql['tables_created']} / ~{sql['tables_modified']} / -{sql['tables_deleted']}`")
    if sql["indexes_created"] or sql["indexes_deleted"]:
        extras.append(f"- Index SQL : `+{sql['indexes_created']} / -{sql['indexes_deleted']}`")
    if sql["migrations_touched"]:
        extras.append(f"- Migrations SQL : `{sql['migrations_touched']}`")

    if extras:
        lines.append("")
        lines.append("**Autres statistiques utiles**")
        lines.extend(extras)

    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compute real task modification statistics.")
    parser.add_argument("--repo", default=".", help="Path to target repository or project directory.")
    parser.add_argument("--base", default=None, help="Starting Git commit/ref for the task.")
    parser.add_argument("--init-baseline", default=None, help="Capture a pre-task baseline JSON file and exit.")
    parser.add_argument("--baseline", default=None, help="Compare current state against a baseline JSON file.")
    parser.add_argument("--scope", action="append", default=None, help="Optional relative path(s) to restrict analysis.")
    parser.add_argument("--format", choices=("markdown", "json"), default="markdown", help="Output format.")
    parser.add_argument("--ts-ast", choices=("auto", "off"), default="auto", help="Use project's TypeScript Compiler API when available.")
    args = parser.parse_args(argv)

    repo = Path(args.repo).resolve()
    if not repo.is_dir():
        print(f"Error: directory not found: {repo}", file=sys.stderr)
        return 1

    if args.init_baseline:
        out_path = Path(args.init_baseline)
        payload = create_baseline(repo, out_path, args.scope)
        count = len(payload.get("dirty_overrides", {})) if payload["is_git"] else len(payload.get("files", {}))
        mode = "git-baseline" if payload["is_git"] else "snapshot-baseline"
        print(json.dumps({"ok": True, "mode": mode, "state_file": str(out_path), "tracked_entries": count}))
        return 0

    if args.baseline:
        changes, meta = collect_baseline_changes(repo, Path(args.baseline), args.scope)
    elif is_git_repo(repo):
        changes, meta = collect_git_changes(repo, args.base, args.scope)
    else:
        print(
            "Error: target directory is not a Git repository; provide --baseline <file> captured with --init-baseline.",
            file=sys.stderr,
        )
        return 2

    stats = compute_statistics(repo, changes, meta, ts_ast_mode=args.ts_ast)
    if args.format == "json":
        print(json.dumps(stats, ensure_ascii=False, indent=2))
    else:
        print(render_markdown(stats))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
