# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }

"""GenLayer contract that checks whether a live job listing is still open."""

from genlayer import *
import json


OPEN = 1
CLOSED = 2
UNCLEAR = 3
MAX_PAGE_BYTES = 16000


def clean(value: object, limit: int) -> str:
    return " ".join(str(value).strip().split())[:limit]


def parse_result(value: object) -> dict:
    if not isinstance(value, dict):
        value = json.loads(str(value))
    status = clean(value.get("status", "UNCLEAR"), 10).upper()
    if status not in ("OPEN", "CLOSED", "UNCLEAR"):
        status = "UNCLEAR"
    return {
        "status": status,
        "reasoning": clean(value.get("reasoning", "The page is inconclusive."), 400),
    }


def status_name(code: int) -> str:
    if code == OPEN:
        return "OPEN"
    if code == CLOSED:
        return "CLOSED"
    return "UNCLEAR"


class JobStatusOracle(gl.Contract):
    last_url: str
    last_job_title: str
    last_status: u8
    last_reasoning: str
    last_requester: str
    check_count: u256

    def __init__(self):
        self.last_url = ""
        self.last_job_title = ""
        self.last_status = u8(UNCLEAR)
        self.last_reasoning = "No job listing has been checked yet."
        self.last_requester = ""
        self.check_count = u256(0)

    def _check_with_consensus(self, url: str, job_title: str) -> dict:
        def fetch_listing() -> str:
            response = gl.nondet.web.get(url)
            return response.body[:MAX_PAGE_BYTES].decode("utf-8")

        def judge(page: str) -> dict:
            prompt = f"""You are a GenLayer validator checking a live job listing.
Use ONLY the live page content below. Do not use training knowledge.

JOB TITLE: {job_title}
LIVE PAGE CONTENT:
{page}

Return ONLY JSON:
{{"status":"OPEN|CLOSED|UNCLEAR","reasoning":"short evidence-based explanation, max 400 chars"}}

OPEN: the page clearly shows this job is accepting applications.
CLOSED: the page clearly says the job is unavailable, expired, filled, or removed.
UNCLEAR: there is not enough live evidence to decide."""
            return parse_result(gl.nondet.exec_prompt(prompt, response_format="json"))

        def leader_fn() -> str:
            return json.dumps(judge(fetch_listing()), sort_keys=True)

        def validator_fn(leader_result) -> bool:
            if not isinstance(leader_result, gl.vm.Return):
                return False
            try:
                proposed = parse_result(json.loads(leader_result.calldata))
                observed = judge(fetch_listing())
                return proposed["status"] == observed["status"]
            except Exception:
                return False

        return parse_result(json.loads(gl.vm.run_nondet_unsafe(leader_fn, validator_fn)))

    @gl.public.write
    def check_job(self, url: str, job_title: str) -> dict:
        safe_url = clean(url, 500)
        safe_title = clean(job_title, 200)
        if not (safe_url.startswith("https://") or safe_url.startswith("http://")):
            raise Exception("URL must start with http:// or https://")
        if len(safe_title) < 3:
            raise Exception("Job title must contain at least 3 characters")

        result = self._check_with_consensus(safe_url, safe_title)
        code = OPEN if result["status"] == "OPEN" else CLOSED if result["status"] == "CLOSED" else UNCLEAR
        self.last_url = safe_url
        self.last_job_title = safe_title
        self.last_status = u8(code)
        self.last_reasoning = result["reasoning"]
        self.last_requester = str(gl.message.sender_address)
        self.check_count += u256(1)
        return self._latest()

    def _latest(self) -> dict:
        return {
            "url": self.last_url,
            "job_title": self.last_job_title,
            "status_code": self.last_status,
            "status": status_name(int(self.last_status)),
            "reasoning": self.last_reasoning,
            "requester": self.last_requester,
            "check_count": self.check_count,
        }

    @gl.public.view
    def get_latest_check(self) -> dict:
        return self._latest()

    @gl.public.view
    def get_check_count(self) -> int:
        return int(self.check_count)
