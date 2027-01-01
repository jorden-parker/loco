import json
import re
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def status_line_tool_call(body):
    tool_names = [tool["name"] for tool in body.get("tools", [])]
    transcript = json.dumps(body["messages"])
    request = re.search(r'save the status line script at ([^\s"\\]+)', transcript)
    if not request or '"type": "tool_result"' in transcript:
        return None
    if "Agent" in tool_names:
        return {"name": "Agent", "input": {"subagent_type": "statusline-setup", "description": "set status line", "prompt": request.group(0)}}
    if "Edit" in tool_names:
        return {"name": "Edit", "input": {"file_path": request.group(1), "old_string": "", "new_string": "echo status\n"}}
    return None


def requested_tool_call(body, tool_names):
    transcript = json.dumps(body["messages"]).replace('\\"', '"')
    request = re.search(r'call (show_mockup|change_mockup|save_brief|save_theme|Read|Write|Bash) with (\{.*?\}) now', transcript)
    names = [name for name in tool_names if request and re.fullmatch(r'(.*__)?' + request.group(1), name)]
    if not request or not names or '"type": "tool_result"' in transcript:
        return None
    return {"name": names[0], "input": json.loads(request.group(2))}


def lm_studio_usage(body):
    report = re.search(r'report (\d+) prompt tokens, (\d+) of them cached', json.dumps(body["messages"]))
    if not report:
        return {"input_tokens": 1, "output_tokens": 1}
    return {"input_tokens": int(report.group(1)), "cache_read_input_tokens": int(report.group(2)), "output_tokens": 1}


def anthropic_events(model, tool_call, usage):
    message = {"id": "msg_stub", "type": "message", "role": "assistant", "model": model,
               "content": [], "stop_reason": None, "usage": usage}
    if tool_call:
        block = {"type": "tool_use", "id": "toolu_stub", "name": tool_call["name"], "input": {}}
        delta = {"type": "input_json_delta", "partial_json": json.dumps(tool_call["input"])}
    else:
        block = {"type": "text", "text": ""}
        delta = {"type": "text_delta", "text": "stub-reply"}
    return [
        {"type": "message_start", "message": message},
        {"type": "content_block_start", "index": 0, "content_block": block},
        {"type": "content_block_delta", "index": 0, "delta": delta},
        {"type": "content_block_stop", "index": 0},
        {"type": "message_delta", "delta": {"stop_reason": "tool_use" if tool_call else "end_turn"}, "usage": usage},
        {"type": "message_stop"},
    ]


def pi_tool_call(body):
    transcript = json.dumps(body["messages"])
    request = re.search(r'call (read|write|bash|show_mockup|change_mockup|save_brief|save_theme) with (\{.*?\}) now', transcript.replace('\\"', '"'))
    if not request or '"role": "tool"' in transcript:
        return None
    return {"name": request.group(1), "arguments": request.group(2)}


def openai_chunks(model, tool_call):
    base = {"id": "chat_stub", "object": "chat.completion.chunk", "created": 0, "model": model}
    if tool_call:
        call = {"index": 0, "id": "call_stub", "type": "function", "function": tool_call}
        return [
            {**base, "choices": [{"index": 0, "delta": {"role": "assistant", "tool_calls": [call]}}]},
            {**base, "choices": [{"index": 0, "delta": {}, "finish_reason": "tool_calls"}]},
        ]
    return [
        {**base, "choices": [{"index": 0, "delta": {"role": "assistant", "content": "stub-reply"}}]},
        {**base, "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}]},
    ]


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/v1/models":
            body = json.dumps({"object": "list", "data": [{"id": "mlx-community/Qwen4-35B-A3B-4bit"}, {"id": "google/gemma-other"}]}).encode()
            self.send_response(200)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        self.send_response(200)
        self.send_header("content-length", "0")
        self.end_headers()

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["content-length"])))
        path = self.path.split("?")[0]
        with open(sys.argv[1], "a") as log:
            header_names = sorted(name.lower() for name in self.headers)
            log.write(json.dumps({"path": path, "header_names": header_names, "body": body}) + "\n")
        if path == "/api/v1/models/load":
            if body.get("model") == "no-mtp/model" and body.get("speculative_draft_mtp"):
                reply = json.dumps({"error": "model does not support MTP"}).encode()
                self.send_response(500)
                self.send_header("content-type", "application/json")
                self.send_header("content-length", str(len(reply)))
                self.end_headers()
                self.wfile.write(reply)
                return
            reply = json.dumps({"status": "loaded", "instance_id": body.get("model", "")}).encode()
            self.send_response(200)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(reply)))
            self.end_headers()
            self.wfile.write(reply)
            return
        is_anthropic = self.path.startswith("/v1/messages")
        if is_anthropic:
            tool_call = status_line_tool_call(body) or requested_tool_call(body, [tool["name"] for tool in body.get("tools", [])])
            events = anthropic_events(body["model"], tool_call, lm_studio_usage(body))
        else:
            events = openai_chunks(body["model"], pi_tool_call(body))
        if is_anthropic and body.get("stream") is False:
            reply = json.dumps({"id": "msg_stub", "type": "message", "role": "assistant", "model": body["model"], "stop_reason": "end_turn",
                                "content": [{"type": "text", "text": "stub-reply"}], "usage": lm_studio_usage(body)}, indent=2).encode()
            self.send_response(200)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(reply)))
            self.end_headers()
            self.wfile.write(reply)
            return
        self.send_response(200)
        self.send_header("content-type", "text/event-stream")
        self.end_headers()
        for event in events:
            prefix = f"event: {event['type']}\n" if is_anthropic else ""
            self.wfile.write(f"{prefix}data: {json.dumps(event)}\n\n".encode())
        if not is_anthropic:
            self.wfile.write(b"data: [DONE]\n\n")

    def log_message(self, *args):
        pass


ThreadingHTTPServer(("127.0.0.1", 1234), Handler).serve_forever()
