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


def mockup_tool_call(body, tool_names):
    transcript = json.dumps(body["messages"]).replace('\\"', '"')
    request = re.search(r'call (show_mockup|change_mockup|save_brief|save_theme) with (\{.*?\}) now', transcript)
    names = [name for name in tool_names if request and name.endswith(request.group(1))]
    if not request or not names or '"type": "tool_result"' in transcript:
        return None
    return {"name": names[0], "input": json.loads(request.group(2))}


def anthropic_events(model, tool_call):
    message = {"id": "msg_stub", "type": "message", "role": "assistant", "model": model,
               "content": [], "stop_reason": None, "usage": {"input_tokens": 1, "output_tokens": 1}}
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
        {"type": "message_delta", "delta": {"stop_reason": "tool_use" if tool_call else "end_turn"}, "usage": {"output_tokens": 1}},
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
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["content-length"])))
        with open(sys.argv[1], "a") as log:
            header_names = sorted(name.lower() for name in self.headers)
            log.write(json.dumps({"path": self.path.split("?")[0], "header_names": header_names, "body": body}) + "\n")
        is_anthropic = self.path.startswith("/v1/messages")
        if is_anthropic:
            tool_call = status_line_tool_call(body) or mockup_tool_call(body, [tool["name"] for tool in body.get("tools", [])])
            events = anthropic_events(body["model"], tool_call)
        else:
            events = openai_chunks(body["model"], pi_tool_call(body))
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
