import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


def anthropic_events(model):
    message = {"id": "msg_stub", "type": "message", "role": "assistant", "model": model,
               "content": [], "stop_reason": None, "usage": {"input_tokens": 1, "output_tokens": 1}}
    return [
        {"type": "message_start", "message": message},
        {"type": "content_block_start", "index": 0, "content_block": {"type": "text", "text": ""}},
        {"type": "content_block_delta", "index": 0, "delta": {"type": "text_delta", "text": "stub-reply"}},
        {"type": "content_block_stop", "index": 0},
        {"type": "message_delta", "delta": {"stop_reason": "end_turn"}, "usage": {"output_tokens": 1}},
        {"type": "message_stop"},
    ]


def openai_chunks(model):
    base = {"id": "chat_stub", "object": "chat.completion.chunk", "created": 0, "model": model}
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
        events = (anthropic_events if is_anthropic else openai_chunks)(body["model"])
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
