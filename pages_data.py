"""Export only public hydropower records from the committed reference tables."""
import ast
import csv
import json
import re
import unicodedata
from pathlib import Path


def rows(name):
    with Path(f"data/reference/{name}.csv").open(encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def norm(name):
    return re.sub("[^a-z0-9]", "", unicodedata.normalize("NFD", name.lower().replace("đ", "d")))


seed = ast.parse(Path("apps/api/ecolisten_api/seed.py").read_text(encoding="utf-8"))
names = next(ast.literal_eval(n.value) for n in seed.body if isinstance(n, ast.Assign)
             and getattr(n.targets[0], "id", "") == "VI_NAMES")
communes = {r["adm2_pcode"]: r for r in rows("commune_tree_cover")}
codes = {norm(c["adm2_name"]): k for k, c in communes.items()}
locations = {p["project_name"]: p for p in rows("plant_locations")}
scores = {p["project"]: p for p in rows("decision_support_demo")}
sites = []
for p in rows("hydropower_candidates") + rows("hydropower_existing_small"):
    name = p["project_name"]
    candidate = "planned_MW" in p
    if candidate:
        ids = [c["HDX_adm2_pcode"] for c in rows("hydropower_candidate_communes")
               if c["project_name"] == name]
    else:
        ids = [codes[norm(c)] for c in p["communes"].split(";")]
    loc = locations.get(name, communes[ids[0]])
    site = dict(name=names.get(name, name), places=", ".join(dict.fromkeys(communes[i]["adm2_name"] for i in ids)),
                mw=float(p.get("planned_MW") or p["capacity_MW"]),
                stage="candidate" if candidate else p["status"],
                point=[float(loc["lat"]), float(loc["lon"])],
                precision=loc.get("precision", "commune"), source=loc.get("source", p.get("source")))
    if candidate:
        site.update({k: float(scores[name][k]) for k in ("tree", "reserve", "cumMW", "equal", "smin", "smax")})
    sites.append(site)
assert len(sites) == 42 and sum(p["mw"] for p in sites[:13]) == 211
assert sum(p["reserve"] for p in sites[:13]) == 7
print(len(sites), "projects")
Path("docs/projects.json").write_text(json.dumps(sites, ensure_ascii=False, indent=2), encoding="utf-8")

translations = json.loads(Path("frontend/web/messages/pages/demo.json").read_text(encoding="utf-8"))
assert translations["vi"].keys() == translations["en"].keys() == translations["ko"].keys()
Path("docs/messages.json").write_text(json.dumps(translations, ensure_ascii=False, indent=2), encoding="utf-8")
