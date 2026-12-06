#!/usr/bin/env python3
"""Comprehensive unit and integration tests for compute_task_stats.py."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPT_DIR))

import compute_task_stats as cts  # noqa: E402


def git(repo: Path, *args: str) -> str:
    proc = subprocess.run(
        ["git", "-C", str(repo), *args],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        check=True,
    )
    return proc.stdout.strip()


def init_git_repo(repo: Path) -> None:
    git(repo, "init")
    git(repo, "config", "user.email", "test@example.com")
    git(repo, "config", "user.name", "Test User")


class TestPureCodeAndSymbols(unittest.TestCase):
    def test_python_comment_and_docstring_only_edits_are_zero_code(self) -> None:
        old = (
            '"""Module doc."""\n'
            "# Header comment\n"
            "def compute(a, b):\n"
            '    """Old docstring."""\n'
            "    return a + b  # inline old\n"
        )
        new = (
            '"""Updated module doc.\nSecond line."""\n'
            "# Updated comment\n"
            "# Another comment\n"
            "def compute(a, b):\n"
            '    """New docstring."""\n'
            "    return a + b  # inline new\n"
        )
        ch = cts.FileChange(
            status="M",
            path="app.py",
            old_path="app.py",
            old_bytes=old.encode("utf-8"),
            new_bytes=new.encode("utf-8"),
            category="code",
        )
        stats = cts.compute_statistics(Path("."), [ch], {"mode": "test"})
        self.assertEqual(stats["code"]["lines_added"], 0)
        self.assertEqual(stats["code"]["lines_deleted"], 0)
        self.assertEqual(stats["code"]["lines_net"], 0)
        self.assertEqual(stats["symbols"]["functions"]["created"], 0)
        self.assertEqual(stats["symbols"]["functions"]["modified"], 0)
        self.assertEqual(stats["symbols"]["functions"]["deleted"], 0)

    def test_python_function_created_modified_deleted_not_confused(self) -> None:
        old = (
            "class Inventory:\n"
            "    def add_item(self, item):\n"
            "        self.items.append(item)\n"
            "    def legacy_clear(self):\n"
            "        self.items = []\n"
            "\n"
            "def helper(x):\n"
            "    return x + 1\n"
        )
        new = (
            "class Inventory:\n"
            "    def add_item(self, item):\n"
            "        if item is not None:\n"
            "            self.items.append(item)\n"
            "    def remove_item(self, item):\n"
            "        self.items.remove(item)\n"
            "\n"
            "def helper(x):\n"
            "    return x + 1\n"
            "\n"
            "def new_top_level():\n"
            "    return 42\n"
        )
        ch = cts.FileChange(
            status="M",
            path="inventory.py",
            old_path="inventory.py",
            old_bytes=old.encode("utf-8"),
            new_bytes=new.encode("utf-8"),
            category="code",
        )
        stats = cts.compute_statistics(Path("."), [ch], {"mode": "test"})
        fn = stats["symbols"]["functions"]
        self.assertEqual(fn["created"], 2)   # remove_item + new_top_level
        self.assertEqual(fn["modified"], 1)  # Inventory.add_item
        self.assertEqual(fn["deleted"], 1)   # Inventory.legacy_clear
        cls = stats["symbols"]["classes"]
        self.assertEqual(cls["modified"], 1)
        self.assertEqual(cls["created"], 0)

    def test_moved_function_between_files_not_counted_as_created_or_added_lines(self) -> None:
        moved_fn = (
            "def calculate_score(hits, misses, bonus):\n"
            "    base_score = hits * 100 - misses * 25\n"
            "    total_score = max(0, base_score + bonus)\n"
            "    return total_score\n"
        )
        ch_a = cts.FileChange(
            status="M",
            path="a.py",
            old_path="a.py",
            old_bytes=(moved_fn + "\ndef stay():\n    return 1\n").encode("utf-8"),
            new_bytes=b"def stay():\n    return 1\n",
            category="code",
        )
        ch_b = cts.FileChange(
            status="A",
            path="b.py",
            old_path=None,
            old_bytes=None,
            new_bytes=moved_fn.encode("utf-8"),
            category="code",
        )
        stats = cts.compute_statistics(Path("."), [ch_a, ch_b], {"mode": "test"})
        self.assertEqual(stats["code"]["lines_added"], 0)
        self.assertEqual(stats["code"]["lines_deleted"], 0)
        self.assertEqual(stats["code"]["lines_moved"], 4)
        fn = stats["symbols"]["functions"]
        self.assertEqual(fn["created"], 0)
        self.assertEqual(fn["deleted"], 0)
        self.assertEqual(fn["moved"], 1)

    def test_typescript_structural_symbols_and_interfaces(self) -> None:
        old = (
            "export interface PlayerState {\n"
            "  hp: number;\n"
            "}\n"
            "export class CombatSystem {\n"
            "  attack(dmg: number): number {\n"
            "    return dmg;\n"
            "  }\n"
            "  obsolete(): void {\n"
            "    console.log('old');\n"
            "  }\n"
            "}\n"
            "export const clamp = (v: number): number => Math.max(0, v);\n"
        )
        new = (
            "export interface PlayerState {\n"
            "  hp: number;\n"
            "  shield: number;\n"
            "}\n"
            "export interface Weapon {\n"
            "  power: number;\n"
            "}\n"
            "export class CombatSystem {\n"
            "  // Added critical multiplier\n"
            "  attack(dmg: number): number {\n"
            "    return dmg * 2;\n"
            "  }\n"
            "  defend(val: number): number {\n"
            "    return val / 2;\n"
            "  }\n"
            "}\n"
            "export const clamp = (v: number): number => Math.max(0, v);\n"
            "export function heal(hp: number): number {\n"
            "  return hp + 10;\n"
            "}\n"
        )
        ch = cts.FileChange(
            status="M",
            path="src/combat.ts",
            old_path="src/combat.ts",
            old_bytes=old.encode("utf-8"),
            new_bytes=new.encode("utf-8"),
            category="code",
        )
        stats = cts.compute_statistics(Path("."), [ch], {"mode": "test"}, ts_ast_mode="off")
        self.assertEqual(stats["meta"]["ts_analyzer"], "python-structural")
        self.assertEqual(stats["symbols"]["functions"]["created"], 2)   # defend + heal
        self.assertEqual(stats["symbols"]["functions"]["modified"], 1)  # attack
        self.assertEqual(stats["symbols"]["functions"]["deleted"], 1)   # obsolete
        self.assertEqual(stats["symbols"]["classes"]["modified"], 1)
        self.assertEqual(stats["symbols"]["interfaces"]["created"], 1)  # Weapon
        self.assertEqual(stats["symbols"]["interfaces"]["modified"], 1) # PlayerState

    def test_multi_language_gdscript_lua_go_rust_sql(self) -> None:
        gd = cts.FileChange(
            status="A",
            path="player.gd",
            new_bytes=b"class Stats:\n    var hp = 10\n\nfunc _ready():\n    pass\nfunc jump():\n    return 1\n",
            category="code",
        )
        lua = cts.FileChange(
            status="A",
            path="util.lua",
            new_bytes=b"local function lerp(a, b, t)\n  return a + (b - a) * t\nend\n",
            category="code",
        )
        go = cts.FileChange(
            status="A",
            path="main.go",
            new_bytes=b"package main\ntype Hero struct { HP int }\nfunc (h *Hero) Hit() int { return h.HP }\n",
            category="code",
        )
        rs = cts.FileChange(
            status="A",
            path="lib.rs",
            new_bytes=b"pub struct Mob { hp: i32 }\nimpl Mob { pub fn hit(&self) -> i32 { self.hp } }\n",
            category="code",
        )
        sql = cts.FileChange(
            status="A",
            path="migrations/001_init.sql",
            new_bytes=(
                b"-- init schema\n"
                b"CREATE TABLE users (id INT PRIMARY KEY);\n"
                b"CREATE INDEX idx_users_id ON users(id);\n"
            ),
            category="code",
        )
        stats = cts.compute_statistics(Path("."), [gd, lua, go, rs, sql], {"mode": "test"})
        self.assertEqual(stats["symbols"]["functions"]["created"], 5)
        self.assertEqual(stats["symbols"]["classes"]["created"], 3)
        self.assertEqual(stats["symbols"]["sql"]["tables_created"], 1)
        self.assertEqual(stats["symbols"]["sql"]["indexes_created"], 1)
        self.assertEqual(stats["symbols"]["sql"]["migrations_touched"], 1)

    def test_css_only_reports_nd_for_functions(self) -> None:
        ch = cts.FileChange(
            status="A",
            path="styles.css",
            new_bytes=b"body { color: #fff; }\n",
            category="code",
        )
        stats = cts.compute_statistics(Path("."), [ch], {"mode": "test"})
        self.assertFalse(stats["symbols"]["functions_available"])
        self.assertIsNone(stats["symbols"]["functions"]["created"])
        md = cts.render_markdown(stats)
        self.assertIn("- Créées : `N/D`", md)

    def test_dependencies_c2_all_manifests(self) -> None:
        pkg_old = json.dumps({"dependencies": {"phaser": "^3.90.0", "lodash": "^4.17.21"}})
        pkg_new = json.dumps({"dependencies": {"phaser": "^4.0.0", "zod": "^3.23.0"}})
        req_old = "requests==2.31.0\nflask>=3.0\n"
        req_new = "requests==2.32.0\nfastapi>=0.115\n"
        cargo_old = '[dependencies]\nserde = "1.0"\n'
        cargo_new = '[dependencies]\nserde = "1.0"\ntokio = "1.40"\n'
        pyproj_old = '[project]\nname = "demo"\ndependencies = ["httpx>=0.27"]\n'
        pyproj_new = '[project]\nname = "demo"\ndependencies = ["httpx>=0.27", "pydantic>=2.0"]\n'
        gomod_old = "module example.com/app\n\nrequire (\n\tgithub.com/pkg/errors v0.9.1\n)\n"
        gomod_new = "module example.com/app\n\nrequire (\n\tgithub.com/pkg/errors v0.9.1\n\tgolang.org/x/sync v0.8.0\n)\n"

        changes = [
            cts.FileChange("M", "package.json", "package.json", pkg_old.encode(), pkg_new.encode(), "config"),
            cts.FileChange("M", "requirements.txt", "requirements.txt", req_old.encode(), req_new.encode(), "config"),
            cts.FileChange("M", "Cargo.toml", "Cargo.toml", cargo_old.encode(), cargo_new.encode(), "config"),
            cts.FileChange("M", "pyproject.toml", "pyproject.toml", pyproj_old.encode(), pyproj_new.encode(), "config"),
            cts.FileChange("M", "go.mod", "go.mod", gomod_old.encode(), gomod_new.encode(), "config"),
        ]
        stats = cts.compute_statistics(Path("."), changes, {"mode": "test"})
        self.assertEqual(
            stats["dependencies"]["added"],
            ["fastapi", "golang.org/x/sync", "pydantic", "tokio", "zod"],
        )
        self.assertEqual(stats["dependencies"]["removed"], ["flask", "lodash"])
        self.assertEqual(stats["dependencies"]["updated"], ["phaser", "requests"])
        md = cts.render_markdown(stats)
        self.assertIn("Dépendances", md)
        self.assertIn("zod", md)

    def test_csharp_oop_symbols(self) -> None:
        old = (
            "public class Enemy {\n"
            "    public int Damage(int x) {\n"
            "        return x;\n"
            "    }\n"
            "}\n"
        )
        new = (
            "public interface IDamageable {\n"
            "    int Damage(int x);\n"
            "}\n"
            "public class Enemy : IDamageable {\n"
            "    public int Damage(int x) {\n"
            "        return x * 2;\n"
            "    }\n"
            "    public void Die() {\n"
            "        return;\n"
            "    }\n"
            "}\n"
        )
        ch = cts.FileChange("M", "Enemy.cs", "Enemy.cs", old.encode(), new.encode(), "code")
        stats = cts.compute_statistics(Path("."), [ch], {"mode": "test"})
        self.assertEqual(stats["symbols"]["functions"]["created"], 1)
        self.assertEqual(stats["symbols"]["functions"]["modified"], 1)
        self.assertEqual(stats["symbols"]["interfaces"]["created"], 1)
        self.assertEqual(stats["symbols"]["classes"]["modified"], 1)

    def test_ts_ast_c1_node_bridge_with_local_typescript_stub(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            repo = Path(td)
            ts_dir = repo / "node_modules" / "typescript"
            ts_dir.mkdir(parents=True)
            (ts_dir / "package.json").write_text(json.dumps({"name": "typescript", "version": "5.9.0", "main": "index.js"}), encoding="utf-8")
            (ts_dir / "index.js").write_text(
                "module.exports = {\n"
                "  version: '5.9.0-stub',\n"
                "  ScriptTarget: { Latest: 99 },\n"
                "  ScriptKind: { TS: 3, TSX: 4, JS: 1, JSX: 2 },\n"
                "  createSourceFile(filePath, content) {\n"
                "    const funcs = [];\n"
                "    const re = /function\\s+([A-Za-z_]\\w*)\\s*\\([^)]*\\)\\s*\\{[^}]*\\}/g;\n"
                "    let m;\n"
                "    while ((m = re.exec(content)) !== null) {\n"
                "      funcs.push({ _kind: 'fn', name: { text: m[1] }, body: {}, _text: m[0] });\n"
                "    }\n"
                "    return { _kind: 'sf', children: funcs };\n"
                "  },\n"
                "  createPrinter() { return { printNode: (_h, node) => node._text }; },\n"
                "  EmitHint: { Unspecified: 0 },\n"
                "  forEachChild(node, cb) { (node.children || []).forEach(cb); },\n"
                "  isClassDeclaration: () => false,\n"
                "  isInterfaceDeclaration: () => false,\n"
                "  isFunctionDeclaration: (n) => n._kind === 'fn',\n"
                "  isMethodDeclaration: () => false,\n"
                "  isGetAccessorDeclaration: () => false,\n"
                "  isSetAccessorDeclaration: () => false,\n"
                "  isConstructorDeclaration: () => false,\n"
                "  isPropertyDeclaration: () => false,\n"
                "  isVariableDeclaration: () => false,\n"
                "  isPropertyAssignment: () => false,\n"
                "  isIdentifier: () => false,\n"
                "  isStringLiteral: () => false,\n"
                "  isNumericLiteral: () => false,\n"
                "  isPrivateIdentifier: () => false,\n"
                "  isArrowFunction: () => false,\n"
                "  isFunctionExpression: () => false,\n"
                "};\n",
                encoding="utf-8",
            )
            ch = cts.FileChange(
                status="M",
                path="src/demo.ts",
                old_path="src/demo.ts",
                old_bytes=b"function alpha() { return 1; }\n",
                new_bytes=b"function alpha() { return 2; }\nfunction beta() { return 3; }\n",
                category="code",
            )
            stats = cts.compute_statistics(repo, [ch], {"mode": "test"}, ts_ast_mode="auto")
            self.assertEqual(stats["meta"]["ts_analyzer"], "typescript-api")
            self.assertEqual(stats["symbols"]["functions"]["created"], 1)
            self.assertEqual(stats["symbols"]["functions"]["modified"], 1)
            self.assertEqual(stats["symbols"]["functions"]["deleted"], 0)


class TestGitAndBaselineIntegration(unittest.TestCase):
    def test_git_multi_commit_rename_untracked_and_exclusions(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            repo = Path(td)
            init_git_repo(repo)
            (repo / "src").mkdir()
            (repo / "src" / "app.py").write_text("def greet():\n    return 'hi'\n", encoding="utf-8")
            (repo / "src" / "old_name.py").write_text("def stable():\n    return 10\n", encoding="utf-8")
            (repo / "README.md").write_text("# Demo\n", encoding="utf-8")
            git(repo, "add", ".")
            git(repo, "commit", "-m", "initial")
            base_sha = git(repo, "rev-parse", "HEAD")

            # Commit 1: modify app.py + add excluded artifacts
            (repo / "src" / "app.py").write_text(
                "def greet():\n    return 'hello'\n\ndef bye():\n    return 'bye'\n",
                encoding="utf-8",
            )
            (repo / "node_modules" / "pkg").mkdir(parents=True)
            (repo / "node_modules" / "pkg" / "index.js").write_text("export const x = 1;\n", encoding="utf-8")
            (repo / "dist").mkdir()
            (repo / "dist" / "bundle.js").write_text("console.log(1);\n", encoding="utf-8")
            (repo / "package-lock.json").write_text('{"lockfileVersion": 3}\n', encoding="utf-8")
            git(repo, "add", "src/app.py")
            git(repo, "commit", "-m", "commit 1")

            # Commit 2: modify app.py AGAIN (must NOT double count!) + rename old_name.py
            (repo / "src" / "app.py").write_text(
                "def greet():\n    return 'hello world'\n\ndef bye():\n    return 'bye'\n",
                encoding="utf-8",
            )
            git(repo, "mv", "src/old_name.py", "src/new_name.py")
            git(repo, "commit", "-m", "commit 2")

            # Working tree: edit docs (including a deleted line!) + add untracked code file + asset
            (repo / "README.md").write_text("# Demo Updated\nLine 2\nLine 3\n", encoding="utf-8")
            (repo / "src" / "extra.py").write_text("def extra():\n    return 99\n", encoding="utf-8")
            (repo / "assets").mkdir()
            (repo / "assets" / "hero.png").write_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00" * 500)

            changes, meta = cts.collect_git_changes(repo, base_sha, None)
            stats = cts.compute_statistics(repo, changes, meta)

            # Excluded files must NOT appear
            paths = {ch.path for ch in changes}
            self.assertNotIn("node_modules/pkg/index.js", paths)
            self.assertNotIn("dist/bundle.js", paths)
            self.assertNotIn("package-lock.json", paths)

            # Single consolidated count across 2 commits + working tree + untracked
            self.assertEqual(stats["symbols"]["functions"]["created"], 2)   # bye + extra
            self.assertEqual(stats["symbols"]["functions"]["modified"], 1)  # greet (edited twice -> counted ONCE!)
            self.assertEqual(stats["symbols"]["functions"]["deleted"], 0)   # stable was renamed, NOT deleted!

            # Pure code lines exclude README.md docs; docs file-delete count must stay 0!
            self.assertEqual(stats["code"]["lines_added"], 5)   # return 'hello world' + def bye + return 'bye' + def extra + return 99
            self.assertEqual(stats["code"]["lines_deleted"], 1) # return 'hi'
            self.assertEqual(stats["code"]["lines_net"], 4)
            self.assertEqual(stats["by_category"]["docs"]["deleted"], 0)
            self.assertEqual(stats["by_category"]["docs"]["lines_added"], 3)
            self.assertEqual(stats["by_category"]["docs"]["lines_deleted"], 1)
            self.assertEqual(stats["by_category"]["assets"]["created"], 1)
            self.assertEqual(stats["by_category"]["assets"]["formats"], [".png"])
            self.assertEqual(stats["by_category"]["assets"]["new_or_modified_bytes"], 508)

    def test_git_dirty_baseline_ignores_preexisting_changes(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            repo = Path(td)
            init_git_repo(repo)
            (repo / "preexisting.py").write_text("def a():\n    return 1\n", encoding="utf-8")
            (repo / "task_file.py").write_text("def b():\n    return 2\n", encoding="utf-8")
            git(repo, "add", ".")
            git(repo, "commit", "-m", "init")

            # Pre-existing dirty edit BEFORE task starts
            (repo / "preexisting.py").write_text("def a():\n    return 999\n", encoding="utf-8")
            baseline_file = repo / ".baseline.json"
            cts.create_baseline(repo, baseline_file, None)

            # Actual task edit
            (repo / "task_file.py").write_text("def b():\n    return 3\n", encoding="utf-8")
            changes, meta = cts.collect_baseline_changes(repo, baseline_file, None)
            stats = cts.compute_statistics(repo, changes, meta)

            self.assertEqual(meta["mode"], "git-baseline")
            self.assertEqual([ch.path for ch in changes if ch.path != ".baseline.json"], ["task_file.py"])
            self.assertEqual(stats["symbols"]["functions"]["modified"], 1)
            self.assertEqual(stats["code"]["lines_added"], 1)
            self.assertEqual(stats["code"]["lines_deleted"], 1)

    def test_non_git_snapshot_baseline_with_rename_and_edits(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            root = Path(td)
            (root / "alpha.py").write_text("def alpha():\n    return 1\n", encoding="utf-8")
            (root / "rename_me.py").write_text("def keep_me():\n    return 7\n", encoding="utf-8")
            baseline_file = Path(td) / ".." / f"baseline_{os.getpid()}.json"
            baseline_file = baseline_file.resolve()
            try:
                cts.create_baseline(root, baseline_file, None)

                (root / "alpha.py").write_text("def alpha():\n    return 2\n\ndef beta():\n    return 3\n", encoding="utf-8")
                (root / "rename_me.py").rename(root / "renamed.py")
                (root / "notes.md").write_text("# Notes\n", encoding="utf-8")

                changes, meta = cts.collect_baseline_changes(root, baseline_file, None)
                stats = cts.compute_statistics(root, changes, meta)

                self.assertEqual(meta["mode"], "snapshot-baseline")
                self.assertEqual(stats["files_total"]["renamed"], 1)
                self.assertEqual(stats["files_total"]["modified"], 1)
                self.assertEqual(stats["files_total"]["created"], 1)  # notes.md
                self.assertEqual(stats["files_total"]["deleted"], 0)
                self.assertEqual(stats["symbols"]["functions"]["created"], 1)   # beta
                self.assertEqual(stats["symbols"]["functions"]["modified"], 1)  # alpha
                self.assertEqual(stats["symbols"]["functions"]["deleted"], 0)
            finally:
                if baseline_file.exists():
                    baseline_file.unlink()

    def test_ts_ast_c1_auto_fallback_and_cli_markdown(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            repo = Path(td)
            init_git_repo(repo)
            (repo / "index.ts").write_text("export function foo(): number { return 1; }\n", encoding="utf-8")
            git(repo, "add", ".")
            git(repo, "commit", "-m", "init")
            (repo / "index.ts").write_text(
                "export function foo(): number { return 2; }\nexport function bar(): number { return 3; }\n",
                encoding="utf-8",
            )
            proc = subprocess.run(
                [sys.executable, str(SCRIPT_DIR / "compute_task_stats.py"), "--repo", str(repo), "--format", "markdown"],
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
                encoding="utf-8",
                check=True,
            )
            self.assertIn("### Bilan de la tâche", proc.stdout)
            self.assertIn("- Créées : `1`", proc.stdout)
            self.assertIn("- Modifiées : `1`", proc.stdout)
            self.assertIn("- Supprimées : `0`", proc.stdout)


if __name__ == "__main__":
    unittest.main()
