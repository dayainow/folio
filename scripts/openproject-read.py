"""OpenProject에서 업무와 저장된 조회의 구성원을 읽는다."""
from concurrent.futures import ThreadPoolExecutor
import json
import os
import sys
from pathlib import Path

root = Path(os.environ["FOLIO_OP_MODULE"]).resolve()
sys.path.insert(0, str(root))
from mcp import Client, Request, open_endpoint

url = os.environ["OPENPROJECT_MCP_URL"]
if not url.startswith("https://") or not url.endswith("/mcp"):
    raise ValueError("HTTPS MCP 주소 확인 필요")
identifier = os.environ["FOLIO_OP_PROJECT"]
queries = [int(n) for n in os.getenv("FOLIO_OP_QUERIES", "").split(",") if n]
if not os.getenv("OPENPROJECT_TOKEN"):
    os.environ["OPENPROJECT_TOKEN"] = (root / ".private/token").read_text().strip()
client = Client()
project = client.call("search_projects", identifier=identifier)["items"][0]
project_id = project["id"]
if project["identifier"] != identifier:
    raise ValueError("프로젝트 확인 필요")


def packages():
    rows = {}
    for page in range(1, 101):
        result = client.call("search_work_packages", project_id=project_id, page=page,
                             level_of_detail="full")
        for w in result["items"]:
            links = w["_links"]
            parent = links["parent"]["href"]
            rows[w["id"]] = dict(
                id=w["id"], title=w["subject"], description=w["description"]["raw"] or "",
                parent=int(parent.split("/")[-1]) if parent else None,
                kind=links["type"]["title"], status=links["status"]["title"],
                owner=links["assignee"].get("title") or "", progress=w.get("percentageDone") or 0,
                start=w.get("startDate") or w.get("date") or "", end=w.get("dueDate") or w.get("date") or "",
                effort=w.get("estimatedTime") or "", version=w["lockVersion"])
        if len(rows) == result["total"]:
            return list(rows.values())
    raise RuntimeError("업무 조회 미완료")


# 공식 MCP에 저장된 조회 기능이 없어 해당 목록만 REST로 읽는다.
def read(path):
    if not path.startswith("/api/v3/"):
        raise ValueError("잘못된 조회 경로")
    req = Request(client.url[:-4] + path, headers={
        "Authorization": client.headers["Authorization"], "Accept": "application/json"})
    with open_endpoint(req, timeout=15) as response:
        return json.load(response)


def scope(number):
    query = read(f"/api/v3/queries/{number}")
    if query["_links"]["project"]["href"] != f"/api/v3/projects/{project_id}":
        raise ValueError("조회 프로젝트 불일치")
    from urllib.parse import urlsplit, parse_qsl, urlencode
    link = urlsplit(query["_links"]["results"]["href"])
    params = [(k,v) for k,v in parse_qsl(link.query) if k not in ("pageSize","offset")]
    result = read(link.path + "?" + urlencode(params+[("pageSize",100)]))
    ids = []
    while True:
        ids.extend(w["id"] for w in result["_embedded"]["elements"])
        if len(ids) >= result["total"]:
            if len(set(ids)) != result["total"]:
                raise RuntimeError("저장 조회 결과 중복")
            return dict(name=query["name"], ids=ids)
        result = read(result["_links"]["nextByOffset"]["href"])


with ThreadPoolExecutor(max_workers=2) as workers:
    scopes = workers.map(scope, queries)
    print(json.dumps(dict(name=project["name"], source=url[:-4]+"/projects/"+identifier, rows=packages(), scopes=list(scopes))))
