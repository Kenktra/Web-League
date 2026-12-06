#!/usr/bin/env python3
"""Automated integrity validator for the Antigravity multi-agent architecture."""

from __future__ import annotations

import hashlib
import os
import re
import sys
from pathlib import Path

CONFIG_ROOT = Path.home() / ".gemini" / "config"
AGENTS_DIR = CONFIG_ROOT / "agents"
SKILLS_DIR = CONFIG_ROOT / "skills"

PRESERVED_HASHES = {
    "asset-creator.md": "47BE8D20336E96E3D44F4146F0342FAFF0F9462EE1AA16C041A795C3BD44632E",
    "audio-designer.md": "71652AE5CE605743EB1D74489F85D71FD57A504B63B71159F32BDFA8B05FAF69",
    "documentation-manager.md": "6A29CFDD695DF60655797829AD9A7891CF40CC5BF48CB299808307D8E72C09AB",
    "game-architect.md": "008195544930D41CB62D5E7B2954316587FE606F6CC1706935B29C3BEA3BDBF5",
    "game-artist.md": "AD25662C0581973085A42455BAB8AF3EB3BF1CF9B2B8474AF0B1B0A709BA3CCD",
    "game-balancer.md": "4DF028E6353A5675B259D68578C0B28B9570C88DD305AA5FC97FAD4DE6526A71",
    "game-director.md": "82712BF83EBCD7B91609E64ED116E948A82F766C218132DCA3906ADD411B1A0D",
    "game-feel-specialist.md": "F8B8C7550CD382C704CAE1D439C6825DD9FD005F6EE55EE8058E52BDB72FD171",
    "gameplay-developer.md": "46CB35293383AFAAFB64220520D36E0CC6BF119B4C6C33EDD0063AAD42600C07",
    "game-systems-developer.md": "9A5C20BEEEE4AF08DB52DF959A9674A99507ED74740C4E9C5A9C16C182D6A0DA",
    "game-ui-ux.md": "835EF9D3DF8715623C4D37DF4BF9CE052C517142D8A52C273F9D73194AAA58B7",
    "level-designer.md": "C8E5A66842B47210BB2DF3F92EE50A034F210D7B81A58C4E8FCC39E37C1280A4",
    "performance-engineer.md": "4A090434D4C115690B8D42974F4CC2C4CFF4B5C3185F6BEAB311859D9579F631",
    "phaser-specialist.md": "932F55DC1263EAC77BB37C746198D354F36462C7CD7F91C23CC5011D5F745127",
    "prompt-engineer.md": "8E00354F6BE89EFB65267676AE567A5E240D22D4F264DF0B91DC8568B806E08E",
    "qa-tester.md": "65AC59D757F52A8827A96C5D655470CDADF6151110EA565700B715D2B17978EF",
}

NEW_COORDINATORS = [
    "project-router",
    "software-director",
    "art-director",
    "3d-director",
]

NEW_SPECIALISTS = [
    # Software
    "software-architect",
    "frontend-developer",
    "backend-developer",
    "database-specialist",
    "devops-engineer",
    "security-auditor",
    "debugging-specialist",
    # 2D
    "concept-artist",
    "2d-artist",
    "sprite-animator",
    "tileset-designer",
    # 3D
    "3d-modeler",
    "environment-artist",
    "3d-rigger",
    "3d-animator",
    "texture-material-artist",
    "technical-artist",
    # Audio / VFX
    "vfx-artist",
    "music-composer",
    "sound-engineer",
    "cinematic-designer",
    # Game Design / Narrative
    "game-designer",
    "narrative-designer",
    "world-builder",
    "quest-designer",
    # Transversal
    "code-reviewer",
    "integration-specialist",
    "asset-manager",
]

NEW_SKILLS = [
    "software-architecture",
    "database-design-sql",
    "devops-ci-cd",
    "systematic-debugging",
    "code-review-quality",
    "2d-art-sprites-tilesets",
    "3d-modeling-environments",
    "3d-uv-pbr-texturing",
    "3d-rigging-animation",
    "blender-technical-pipeline",
    "audio-production-mixing",
    "vfx-cinematics-production",
    "narrative-world-quests",
    "asset-management",
    "multi-agent-coordination",
]

# Strictly proven Antigravity custom-agent YAML `tools:` component registry names.
# Note: `swarm` fails with `unknown component: tool "swarm" not found in registry`.
# MCP tools (`call_mcp_tool`, `list_resources`, `read_resource`) are auto-injected by Antigravity
# when MCP servers are active and should NOT be listed in `tools:` frontmatter of new agents.
PROVEN_NEW_AGENT_TOOLS = {
    "read_file",
    "edit_file",
    "write_file",
    "run_command",
    "manage_task",
    "search_web",
    "ask_question",
    "invoke_subagent",
    "send_message",
    "manage_subagents",
    "define_subagent",
    "schedule",
    "run_workflow",
}

LEGACY_KNOWN_TOOLS = PROVEN_NEW_AGENT_TOOLS | {"swarm"}

REQUIRED_20_SECTIONS = [
    "## 1. Nom",
    "## 2. Description",
    "## 3. Identité et spécialité",
    "## 4. Mission principale",
    "## 5. Responsabilités",
    "## 6. Compétences",
    "## 7. Skills obligatoires",
    "## 8. Outils autorisés",
    "## 9. Coordinateur responsable",
    "## 10. Agents collaborateurs",
    "## 11. Sous-agents éventuels",
    "## 12. Procédure de travail",
    "## 13. Règles de communication",
    "## 14. Gestion des dépendances",
    "## 15. Gestion des fichiers",
    "## 16. Critères de qualité",
    "## 17. Procédure de vérification",
    "## 18. Gestion des blocages",
    "## 19. Format du rapport final",
    "## 20. Limites et interdictions",
]


def parse_frontmatter(text: str) -> tuple[dict[str, object], str]:
    match = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n(.*)$", text, re.DOTALL)
    if not match:
        return {}, text
    raw_fm, body = match.group(1), match.group(2)
    data: dict[str, object] = {}
    current_list: list[str] | None = None
    for line in raw_fm.splitlines():
        if not line.strip():
            continue
        if re.match(r"^\s+-\s+", line):
            item = re.sub(r"^\s+-\s+", "", line).strip().strip('"').strip("'")
            if current_list is not None:
                current_list.append(item)
            continue
        if ":" in line and not line.startswith(" "):
            key, val = line.split(":", 1)
            key = key.strip()
            val = val.strip()
            if val == "":
                lst: list[str] = []
                data[key] = lst
                current_list = lst
            else:
                current_list = None
                if val in ("true", "false"):
                    data[key] = val == "true"
                else:
                    data[key] = val.strip('"').strip("'")
    return data, body


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest().upper()


def main() -> int:
    errors: list[str] = []
    warnings: list[str] = []

    expected_agents = sorted(
        [Path(k).stem for k in PRESERVED_HASHES] + NEW_COORDINATORS + NEW_SPECIALISTS
    )
    actual_agent_files = sorted(AGENTS_DIR.glob("*.md"))
    actual_agent_names = [p.stem for p in actual_agent_files]

    if actual_agent_names != expected_agents:
        missing = set(expected_agents) - set(actual_agent_names)
        extra = set(actual_agent_names) - set(expected_agents)
        if missing:
            errors.append(f"Missing expected agents: {sorted(missing)}")
        if extra:
            warnings.append(f"Extra agent files found: {sorted(extra)}")

    # 1. Verify preserved agents SHA256 untouched
    preserved_ok = 0
    for fname, expected_hash in PRESERVED_HASHES.items():
        path = AGENTS_DIR / fname
        if not path.exists():
            errors.append(f"Preserved agent missing: {fname}")
            continue
        actual_hash = sha256_file(path)
        if actual_hash != expected_hash:
            errors.append(
                f"Preserved agent MODIFIED unexpectedly: {fname} ({actual_hash} != {expected_hash})"
            )
        else:
            preserved_ok += 1

    # 2. Validate every agent file frontmatter, tools, 20 sections (new), and skill paths
    seen_names: set[str] = set()
    skill_refs_checked = 0
    new_agents_set = set(NEW_COORDINATORS + NEW_SPECIALISTS)

    for path in actual_agent_files:
        text = path.read_text(encoding="utf-8")
        fm, body = parse_frontmatter(text)
        if not fm:
            errors.append(f"{path.name}: missing or invalid YAML frontmatter")
            continue

        name = fm.get("name")
        if name != path.stem:
            errors.append(f"{path.name}: frontmatter name '{name}' != filename stem '{path.stem}'")
        if name in seen_names:
            errors.append(f"Duplicate agent name: {name}")
        seen_names.add(str(name))

        desc = fm.get("description")
        if not desc or not isinstance(desc, str):
            errors.append(f"{path.name}: missing description")

        if fm.get("subagent") is not True:
            errors.append(f"{path.name}: expected subagent: true")

        if path.stem in NEW_COORDINATORS and fm.get("mainAgent") is not True:
            errors.append(f"{path.name}: coordinator must have mainAgent: true")
        if path.stem in NEW_SPECIALISTS and fm.get("mainAgent") is not False:
            errors.append(f"{path.name}: specialist should have mainAgent: false")

        tools = fm.get("tools", [])
        if not isinstance(tools, list) or not tools:
            errors.append(f"{path.name}: missing tools list")
        else:
            allowed_set = PROVEN_NEW_AGENT_TOOLS if path.stem in new_agents_set else LEGACY_KNOWN_TOOLS
            bad_tools = [t for t in tools if t not in allowed_set]
            if bad_tools:
                errors.append(f"{path.name}: unknown/invalid tools: {bad_tools}")
            if path.stem not in new_agents_set and "swarm" in tools:
                warnings.append(
                    f"{path.name} (preserved existing agent): contains 'swarm' in tools frontmatter, which causes subagent construction error in current Antigravity runtime"
                )

            if path.stem in ("code-reviewer", "security-auditor"):
                if "edit_file" in tools or "write_file" in tools:
                    errors.append(f"{path.name}: read-only auditor must NOT have edit_file/write_file")
            if path.stem == "project-router" and "run_command" in tools:
                errors.append(f"{path.name}: project-router must NOT have run_command")

        # Check 20 mandatory sections for all new agents
        if path.stem in new_agents_set:
            for heading in REQUIRED_20_SECTIONS:
                if heading not in body:
                    errors.append(f"{path.name}: missing required section '{heading}'")

        # Check all explicit ~/.gemini/config/skills/... file paths referenced
        for rel in re.findall(r"~/.gemini/config/skills/([A-Za-z0-9._/\-]+)", text):
            target = SKILLS_DIR / rel
            skill_refs_checked += 1
            if not target.exists():
                errors.append(f"{path.name}: broken skill path reference ~/.gemini/config/skills/{rel}")

    # 3. Validate all 15 new skills
    skills_ok = 0
    for skill in NEW_SKILLS:
        sfile = SKILLS_DIR / skill / "SKILL.md"
        if not sfile.exists():
            errors.append(f"Missing new skill: {sfile}")
            continue
        text = sfile.read_text(encoding="utf-8")
        fm, body = parse_frontmatter(text)
        if fm.get("name") != skill:
            errors.append(f"Skill {skill}: frontmatter name '{fm.get('name')}' != directory name")
        if not body.strip():
            errors.append(f"Skill {skill}: empty body")
        else:
            skills_ok += 1

    # 4. Validate coordination references & templates
    coord_root = SKILLS_DIR / "multi-agent-coordination"
    expected_coord_files = [
        "references/architecture-hierarchy.md",
        "references/production-pipelines.md",
        "templates/coordination/project-overview.md",
        "templates/coordination/agent-responsibilities.md",
        "templates/coordination/task-registry.md",
        "templates/coordination/dependency-map.md",
        "templates/coordination/integration-contracts.md",
        "templates/coordination/asset-inventory.md",
        "templates/coordination/production-pipelines.md",
        "templates/reports/agent-report-template.md",
        "templates/reports/quality-report-template.md",
        "templates/reports/integration-report-template.md",
    ]
    templates_ok = 0
    for rel in expected_coord_files:
        p = coord_root / rel
        if not p.exists() or p.stat().st_size == 0:
            errors.append(f"Missing or empty coordination file: {p}")
        else:
            templates_ok += 1

    print("=== ANTIGRAVITY MULTI-AGENT ECOSYSTEM VALIDATION ===")
    print(f"Total custom agents found   : {len(actual_agent_files)} (expected {len(expected_agents)})")
    print(f"Preserved agents intact     : {preserved_ok}/{len(PRESERVED_HASHES)} (SHA256 verified)")
    print(f"New coordinators created    : {len(NEW_COORDINATORS)}")
    print(f"New specialists created     : {len(NEW_SPECIALISTS)}")
    print(f"New skills validated        : {skills_ok}/{len(NEW_SKILLS)}")
    print(f"Coordination docs/templates : {templates_ok}/{len(expected_coord_files)}")
    print(f"Skill file refs checked     : {skill_refs_checked}")
    print(f"Warnings                    : {len(warnings)}")
    for w in warnings:
        print(f"  [WARN] {w}")
    print(f"Errors                      : {len(errors)}")
    for e in errors:
        print(f"  [ERR]  {e}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
