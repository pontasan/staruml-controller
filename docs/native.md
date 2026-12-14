# StarUML Controller for StarUML 8.1+

StarUML loads the complete extension from `main.js`. No separate runtime, installer or background process is required. Install the extension normally and restart StarUML. **Tools > StarUML Controller > Connection Status** shows the API port. StarUML enables its API Server by default.

## Direct HTTP access

Use StarUML's built-in API Server on the same machine. A client needs a StarUML access token. Request it once and reuse it in memory until the server returns HTTP 401. Approve access only for a trusted client. The token grants access to the entire StarUML scripting API. Keep it private.

1. POST to `http://127.0.0.1:58321/request_api_token` with `Content-Type: application/json` and body `{"appName":"My diagram client"}`. StarUML asks for permission. Read the token from `data` in the response.
2. POST to `http://127.0.0.1:58321/execute_script` with the same content type and `Authorization: Bearer <token>`. For example, send the following JSON to list diagrams.

```json
{"code":"JSON.stringify(app.commands.execute('controller:request', 'GET', '/api/diagrams', {}))"}
```

Check the outer `success` and `data.error` fields. The Script Console quotes strings. Decode `data.result` as JSON twice to get the controller response. This example needs no client libraries beyond the Python standard library. Python is only an example HTTP client.

```python
import json
from urllib.request import Request, urlopen

def post(endpoint, body, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    request = Request("http://127.0.0.1:58321/" + endpoint, json.dumps(body).encode(), headers)
    with urlopen(request, timeout=120) as response:
        result = json.load(response)
    if not result["success"]:
        raise RuntimeError(result.get("error"))
    return result["data"]

token = post("request_api_token", {"appName": "My diagram client"})

def controller(method, path, body=None):
    args = json.dumps(json.dumps([method, path, body or {}]))
    code = "JSON.stringify(app.commands.execute('controller:request', ...JSON.parse(" + args + ")))"
    data = post("execute_script", {"code": code}, token)
    if data["error"]:
        raise RuntimeError(data["error"])
    return json.loads(json.loads(data["result"]))

print(controller("GET", "/api/diagrams"))
```

## Commands and limitations

The same command can be used in **View > Script Console** with no HTTP client or token.

```js
app.commands.execute('controller:request', 'GET', '/api/status', {})
app.commands.execute('controller:request', 'GET', '/api/diagrams', {})
```

- The native command lists 871 method/path pairs. The method and path are command arguments. StarUML does not register them as HTTP routes.
- `app.commands.execute('controller:snapshot')` returns an MDJ JSON string. A client can save it to a file. `app.commands.execute('controller:load', mdjText)` loads an MDJ string and **replaces the open project without a save prompt**. Save changes first. StarUML scripts cannot open or save a host path.
- For PNG use the built-in HTTP endpoint `POST /get_diagram_image_by_id` with `{"diagramId":"..."}`. For Mermaid use `POST /generate_diagram` with `{"code":"..."}`. Both require the StarUML token.
- The optional REST bridge provides the original 877 routes on port 12345, including path-based project save/open, image export, bulk export, document export and Mermaid import. JPEG, SVG, PDF and HTML require the StarUML CLI in the bridge environment.
- **Pause Requests** pauses controller commands. It does not revoke tokens or disable StarUML's API Server. Use StarUML Preferences to disable the entire server.
