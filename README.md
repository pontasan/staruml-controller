# StarUML Controller

[StarUML 8](#staruml-8) · [StarUML 7 and earlier](#staruml-7-and-earlier)

## StarUML 8

On StarUML 8.1.0 or later, the Controller 3 plugin is all you need. It runs inside StarUML and uses the built-in HTTP API.

1. In Tools > Extension Manager > Install From URL, enter the URL of the Controller 3 ZIP for StarUML 8.
2. Restart StarUML and open your project. Tools > StarUML Controller > Connection Status shows the API port (default `58321`).
3. Give the instructions below to an agent that can send HTTP requests on the same machine. Approve the access request in StarUML when prompted.

### AI agent instructions for StarUML 8

Copy this block into your agent's instructions and supply the task separately.

```md
StarUML 8.1+, Controller 3, open project. Use StarUML's built-in HTTP API.
Base http://127.0.0.1:58321 unless configured otherwise. Content-Type: application/json.
POST /request_api_token {"appName":"StarUML Controller client"}. Await approval.
Require response.success. Keep token = response.data in memory only. Never log it.
POST /execute_script with Authorization: Bearer <token>. Renew once on HTTP 401.
Use /api/* only as command arguments. Build the POST body with payload(method, path, body).
const payload = (method, path, body = {}) => ({code: "JSON.stringify(app.commands.execute('controller:request', ...JSON.parse(" + JSON.stringify(JSON.stringify([method, path, body])) + ")))"})
Require response.success && !response.data.error. Parse result = JSON.parse(JSON.parse(response.data.result)). Require result.success.
First send payload("GET", "/api/status"). Require result.data.transport === "staruml-api". Use result.data.endpoints.
List diagrams with payload("GET", "/api/diagrams"). Percent-encode IDs in paths only.
Make only requested edits. Read back affected IDs. On failure report the operation and error. Never blindly retry writes.
```

Example task

```md
List the diagrams in the open project. Report each name, _type and _id. Make no changes.
```

### Native API

The plugin provides 871 operations for diagram and model editing, search, layout, validation and PostgreSQL DDL generation. The [native API guide](docs/native.md) includes a working HTTP client, Script Console examples and file transfer instructions.

StarUML handles authentication and script execution. If the agent cannot connect, check Preferences > API Server > Run on Start and restart StarUML after changing the setting. Pause Requests and Resume Requests affect controller commands only.

Use `controller:snapshot` and `controller:load` to exchange MDJ data with a client. Loading replaces the open project without a save prompt. StarUML also provides `POST /get_diagram_image_by_id` for PNG and `POST /generate_diagram` for Mermaid. Clients that require the original REST URLs on port `12345` can use the optional bridge below.

### Optional legacy REST bridge

#### Docker without a host Node.js installation

On Docker Desktop with Linux containers, run `docker compose up --build`. For native Docker Engine on Linux use `docker compose -f compose.linux.yaml up --build`. Allow access in StarUML. The controller is published on `127.0.0.1:12345`. Press Ctrl+C to stop it. The plugin cannot start Docker itself.

MDJ paths are inside the container. For example, `/projects/example.mdj` maps to `./projects/example.mdj`. Use `STARUML_PROJECTS` to mount a different project directory. Grant the container user (UID 1000) write access to that directory. Files elsewhere in the container are not persistent. The supplied image supports PNG via the built-in API. JPEG, SVG, PDF and HTML require a StarUML CLI and are unavailable in the stock Docker image.

#### Host Node.js 20+ alternative

1. Open StarUML 8.1+ and check **Preferences > API Server**. Enable **Run on Start** and restart StarUML if you changed the setting. The default API port is `58321`.
2. Clone or extract this repository. Run `npm start` in its directory, or double-click `start.command` on macOS. The bridge can also load its own copy of the controller commands.
3. Allow **StarUML Controller** in StarUML’s access dialog. Keep the terminal open. It shows the controller address and a generated password if you did not set one.
4. Set `STARUML_PASSWORD` in your REST client or shell to the same password. Verify the connection with the following command.

```sh
curl -H "Authorization: Bearer $STARUML_PASSWORD" http://127.0.0.1:12345/api/status
```

Press Ctrl+C to stop the bridge. In either mode, pause or resume controller requests from the extension menu.

#### REST bridge configuration

| Environment variable | Default | Purpose |
|---|---|---|
| `STARUML_PASSWORD` | Random UUID per launch | REST password shared with the client. Use printable ASCII without leading or trailing spaces. |
| `STARUML_PORT` | `12345` | Controller REST port |
| `STARUML_API_PORT` | `58321` | Built-in StarUML API port |
| `STARUML_CLI` | Platform default | Optional absolute path to the StarUML 8 executable for JPEG, SVG, PDF and HTML exports |

The controller listens on IPv4 loopback. Each request requires `Authorization: Bearer <password>`. Missing or incorrect credentials return HTTP 401. The bridge keeps the separate StarUML API token in memory. All clients share the current project and undo history.

#### Project files

The bridge uses [StarUML serialization](https://docs.staruml.io/developing-extensions/scripting-api/) to save and open projects. Authenticated clients can read or replace regular `.mdj` files accessible to the bridge. Supply an absolute path. Saving writes a snapshot to a temporary file and then renames it to the destination. It does not update StarUML’s active filename or clear the modified flag. Opening a snapshot replaces the current model without a save prompt. Save changes first. Use **File > Save As** to associate a model with a file in StarUML.

#### StarUML 8 limitations

The [StarUML CLI](https://docs.staruml.io/user-guide/cli-command-line-interface/) renders JPEG, SVG, PDF and HTML from a private snapshot. The bridge removes temporary files after export. On macOS it prefers `/Applications/StarUML8.app/Contents/MacOS/StarUML` when installed alongside v7. Set `STARUML_CLI` if the CLI is installed elsewhere.

The document endpoint supports HTML only. Validation checks IDs and references, since the native UML rule results are unavailable to scripts. Mermaid import uses the native target and does not accept `parentId`. Imported fragments must have IDs that are unique in the destination project.

### Development

After editing `extension.js`, `api-handler.js`, `handlers/`, `ddl-generator.js` or `package.json`, run `npm run build` and include the generated `main.js` in the release. Users install it directly.

### Tests

`npm test` runs isolated tests without touching an open StarUML project. `node test/live-v8.js` checks the running application, reads the diagram lists and verifies a temporary MDJ snapshot. Run the full integration suite only in a disposable project. It replaces the current model and loses the undo history. With the bridge running and `STARUML_PASSWORD` set, use `STARUML_DISPOSABLE=1 bash test/test_all_endpoints.sh`.

#### Compatibility checks

On macOS with StarUML 8.1.0, the native ZIP passed 426 controller checks in a disposable profile. Nine more checks used a test client for MDJ file transfer, built-in PNG and Mermaid APIs, and CLI exports. The 435 checks include verifying the ID and parent of each of the four generated diagram types. The unit suite compares the advertised endpoint list against [the Controller 2.0.0 fixture](test/routes-v2.txt) from commit `1220856` (877 method/path pairs). This checks route coverage. It does not establish identical behavior for every input or platform.

---

## StarUML 7 and earlier

Use [StarUML Controller 2.0.0](https://github.com/pontasan/staruml-controller/tree/2.0.0) for StarUML 7. The installation, Start Server menu and password instructions below apply to that version.

### AI agent instructions for StarUML 7 and earlier

Start the server from Tools > StarUML Controller > Start Server and set `STARUML_PASSWORD` in the agent's environment. Copy this block into the agent's instructions.

```md
StarUML 6/7, Controller 2.0.0, open project. Use the Controller REST API directly.
Base http://127.0.0.1:12345 unless configured otherwise.
Read STARUML_PASSWORD from the environment. Send Authorization: Bearer <password> on every request.
On connection refusal, ask the user to run Tools > StarUML Controller > Start Server.
If unset or HTTP 401, ask the user to update STARUML_PASSWORD. Never request or print passwords in chat.
First GET /api/status. Use data.endpoints for supported methods and paths.
GET /api/diagrams for IDs. Percent-encode IDs in paths only. Send JSON bodies with Content-Type: application/json.
Require HTTP 2xx and success === true. On failure report the operation and error.
Make only requested edits. Read back affected IDs. Never blindly retry writes.
```

Example task

```md
List the diagrams in the open project. Report each name, _type and _id. Make no changes.
```

### Overview

A [StarUML](https://staruml.io/) extension that exposes full diagram CRUD operations for all StarUML diagram types via an HTTP REST API.

Supports UML (class, sequence, use case, activity, state machine, component, deployment, object, communication, composite structure, timing, interaction overview, information flow, profile), BPMN, C4, SysML, Wireframe, MindMap, AWS, Azure, GCP, Flowchart, DFD, and ERD.

Designed for integration with AI tools such as Claude Code (via MCP) to programmatically create and edit any StarUML diagram.

<p align="center">
  <img src="images/image1.gif" alt="AI generating a Web Shopping ER diagram in StarUML via REST API" width="800">
  <br>
  <em>An AI tool creating a complete Web Shopping ER diagram through the StarUML Controller API</em>
</p>

<p align="center">
  <img src="images/image2.jpg" alt="PostgreSQL DDL generated from an ER diagram by StarUML Controller" width="800">
  <br>
  <em>PostgreSQL DDL exported from the ER diagram via the API</em>
</p>

<p align="center">
  <img src="images/image3.gif" alt="AI generating a Login Check sequence diagram from source code in StarUML via REST API" width="800">
  <br>
  <em>An AI tool analyzing source code and generating a Login Check sequence diagram through the API</em>
</p>

### Architecture Overview

<p align="center">
  <img src="images/architecture.svg" alt="Architecture overview: Claude Code communicates with staruml-controller-mcp via MCP protocol, which connects to StarUML's staruml-controller extension via HTTP REST API" width="800">
</p>

### Supported Versions

- Tested on StarUML v7 (should also work on v6)

### Features

- **All diagram types** - UML, BPMN, C4, SysML, Wireframe, MindMap, AWS, Azure, GCP, Flowchart, DFD via generic and dedicated family APIs
- **Dedicated family APIs** - 23 diagram families with type-specific CRUD endpoints (Class, Use Case, Activity, State Machine, Component, Deployment, Object, Communication, Composite Structure, Information Flow, Profile, Timing, Interaction Overview, Flowchart, DFD, BPMN, C4, SysML, Wireframe, MindMap, AWS, Azure, GCP)
- **All element types** - create any node element on any diagram (UMLClass, BPMNTask, C4Person, SysMLRequirement, WFButton, MMNode, AWSService, etc.)
- **All relation types** - UMLAssociation, BPMNSequenceFlow, C4Relationship, SysMLDeriveReqt, MMEdge, AWSArrow, etc.
- **Full CRUD for ERD elements** - data models, diagrams, entities, columns, tags, relationships, sequences, and indexes
- **Full CRUD for sequence diagram elements** - interactions, sequence diagrams, lifelines, messages, combined fragments, operands, state invariants, and interaction uses
- **Shapes** - create and manage view-only elements (Text, TextBox, Rect, RoundRect, Ellipse, Hyperlink, Image, UMLFrame)
- **Notes, note links, and free lines** - annotate any diagram
- **View manipulation** - move/resize views, update styles (fillColor, lineColor, fontColor, fontSize, autoResize, stereotypeDisplay, etc.), reconnect edges, align/distribute views
- **Child elements** - create attributes, operations, enumeration literals, pins, etc. under parent elements
- **Diagram export** - export diagrams to PNG, JPEG, SVG, or PDF; bulk export all diagrams; export project as HTML/Markdown
- **Auto layout** - automatic diagram layout with configurable direction and spacing
- **Undo / Redo** - undo and redo operations programmatically
- **Search** - search elements by keyword with optional type filter
- **Model validation** - validate model integrity
- **Input validation** - unknown fields rejected, type checking, required field enforcement, column type whitelist
- **Referential integrity** - DELETE blocked when other elements reference the target; self-reference prevention
- **Structured responses** - every response includes `success`, `message`/`error`, `request` context, and `data`
- **PostgreSQL DDL generation** - generate DDL from ER diagrams with schema prefix, FK auto-indexes, DEFAULT values (based on [staruml-postgresql](https://github.com/adrianandrei-ca/staruml-postgresql))
- **Mermaid import** - generate StarUML diagrams from Mermaid syntax (class, sequence, flowchart, ER, mindmap, requirement, state)
- **Diagram generation** - auto-generate overview, type hierarchy, or package structure diagrams from model
- **Project management** - save, open, new, close, import/export model fragments
- **Password authentication** - every request must carry the password chosen at server start; a random UUID is proposed automatically, copied to the clipboard, and can be regenerated
- **No writes to client-given paths** - exported files (images, DDL, documents, fragments) are returned in the response, so a remote client receives them on its own machine

### Installation

Clone or copy this repository into the StarUML extensions folder:

```
# macOS
~/Library/Application Support/StarUML/extensions/user/staruml-controller

# Windows
%APPDATA%\StarUML\extensions\user\staruml-controller

# Linux
~/.config/StarUML/extensions/user/staruml-controller
```

Restart StarUML to load the extension.

### Usage

#### Starting the Server

1. **Launch StarUML** and open a project (or create a new one)

2. From the menu bar, select **Tools > StarUML Controller > Start Server...**

<p align="center">
  <img src="images/image4.jpg" alt="Tools menu showing StarUML Controller submenu with Start Server and Stop Server options" width="700">
</p>

3. A dialog asks for the port (default: `12345`) and the password. A random UUID is filled in as the password automatically; keep it, press **Regenerate** for a new one, or type your own (it must not be empty). **Copy** copies it to the clipboard. Click **Start Server**. Invalid input is reported in the dialog without closing it

<p align="center">
  <img src="images/image5.jpg" alt="Start dialog with the port and the password" width="400">
</p>

4. The HTTP server starts and all diagrams become accessible via REST API. The password is copied to the clipboard, because every client needs it

The password is remembered and filled in again at the next start.

#### Authentication

Every request must send the password:

```
Authorization: Bearer <password>
```

A request without the correct password is answered with `401` and `{ "success": false, "error": "Unauthorized: ..." }`. Set `STARUML_PASSWORD` in the agent's environment to the password chosen at server startup.

To copy the password again or to change it, stop the server and open **Start Server...** again. The dialog shows the saved password; **Copy** copies it, and **Regenerate** fills in a new random UUID. A changed password takes effect when the server starts, so update your clients afterwards.

#### Security Notes

- The server listens on all network interfaces, so other machines on the network can reach it. The password is what protects it.
- The connection is plain HTTP. Anyone who can observe the network traffic can read the password and the data, so use it only on a network you trust.
- No CORS headers are sent, so web pages opened in a browser cannot call the API.
- The password is stored in the StarUML preferences without encryption. Other programs running as the same user on the StarUML machine can read it.
- `POST /api/project/save` and `POST /api/project/open` work with `.mdj` paths on the StarUML machine. All other file outputs are returned in the response and nothing is written to a path given by the client.
- Several people can control one StarUML at the same time, but they share one project and one undo history. Coordinating is up to the users.

#### Stopping the Server

Select **Tools > StarUML Controller > Stop Server** from the menu bar.

### API Endpoints

#### General

| Endpoint | Method | Description |
|---|---|---|
| `/api/status` | GET | Health check and endpoint list |
| `/api/elements/:id` | GET / PUT / DELETE | Get, update, or delete any element |
| `/api/elements/:id/tags` | GET / POST | List or create tags |
| `/api/tags/:id` | GET / PUT / DELETE | Get, update, or delete tag |
| `/api/elements/:id/children` | POST | Create child element (attribute, operation, etc.) |
| `/api/elements/:id/relationships` | GET | Get all relationships of an element |
| `/api/elements/:id/views` | GET | Get all views of an element |
| `/api/elements/:id/relocate` | PUT | Move element to a different parent |
| `/api/elements/:id/reorder` | PUT | Reorder element within parent (up/down) |
| `/api/diagrams` | GET / POST | List or create diagrams |
| `/api/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/diagrams/:id/elements` | GET / POST | List or create node elements |
| `/api/diagrams/:id/relations` | POST | Create relations |
| `/api/diagrams/:id/export` | POST | Export diagram (PNG/JPEG/SVG/PDF); the image is returned in the response |
| `/api/diagrams/:id/layout` | POST | Auto-layout diagram |
| `/api/diagrams/:id/open` | POST | Open diagram in editor |
| `/api/diagrams/:id/zoom` | PUT | Set zoom level |
| `/api/diagrams/:id/create-view-of` | POST | Create view of existing model on diagram |
| `/api/diagrams/:id/link-object` | POST | Create UMLLinkObject on object diagram |
| `/api/diagrams/:id/notes` | GET / POST | List or create notes |
| `/api/notes/:id` | GET / PUT / DELETE | Get, update, or delete note |
| `/api/diagrams/:id/note-links` | GET / POST | List or create note links |
| `/api/note-links/:id` | DELETE | Delete note link |
| `/api/diagrams/:id/free-lines` | GET / POST | List or create free lines |
| `/api/free-lines/:id` | DELETE | Delete free line |
| `/api/diagrams/:id/shapes` | GET / POST | List or create shapes |
| `/api/shapes/:id` | GET / PUT / DELETE | Get, update, or delete shape |
| `/api/diagrams/:id/views` | GET | List all views on diagram |
| `/api/views/:id` | PUT | Move/resize view |
| `/api/views/:id/style` | PUT | Update view style (fillColor, lineColor, autoResize, suppressAttributes, suppressOperations, etc.) |
| `/api/views/:id/reconnect` | PUT | Reconnect edge to different source/target |
| `/api/views/align` | POST | Align/distribute views |
| `/api/project/save` | POST | Save project |
| `/api/project/open` | POST | Open project |
| `/api/project/new` | POST | Create new project |
| `/api/project/close` | POST | Close project |
| `/api/project/import` | POST | Import model fragment sent in the request |
| `/api/project/export` | POST | Export model fragment; returned in the response |
| `/api/project/export-all` | POST | Export all diagrams as images; returned in the response |
| `/api/project/export-doc` | POST | Export project as HTML/Markdown; the files are returned in the response. Markdown needs a StarUML that provides a Markdown exporter |
| `/api/undo` | POST | Undo last operation |
| `/api/redo` | POST | Redo last undone operation |
| `/api/search` | GET | Search elements by keyword |
| `/api/validate` | POST | Validate model integrity |
| `/api/mermaid/import` | POST | Generate diagram from Mermaid syntax |
| `/api/diagrams/generate` | POST | Auto-generate diagram from model |

#### ERD

| Endpoint | Method | Description |
|---|---|---|
| `/api/erd/data-models` | GET / POST | List or create data models |
| `/api/erd/data-models/:id` | GET / PUT / DELETE | Get, update, or delete data model |
| `/api/erd/diagrams` | GET / POST | List or create ER diagrams |
| `/api/erd/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/erd/entities` | GET / POST | List (filterable) or create entities |
| `/api/erd/entities/:id` | GET / PUT / DELETE | Get, update, or delete entity |
| `/api/erd/entities/:id/columns` | GET / POST | List or create columns |
| `/api/erd/columns/:id` | GET / PUT / DELETE | Get, update, or delete column |
| `/api/erd/entities/:id/sequences` | GET / POST | List or create sequences |
| `/api/erd/sequences/:id` | GET / PUT / DELETE | Get, update, or delete sequence |
| `/api/erd/entities/:id/indexes` | GET / POST | List or create indexes |
| `/api/erd/indexes/:id` | GET / PUT / DELETE | Get, update, or delete index |
| `/api/erd/relationships` | GET / POST | List (filterable) or create relationships |
| `/api/erd/relationships/:id` | GET / PUT / DELETE | Get, update, or delete relationship |
| `/api/erd/postgresql/ddl` | POST | Generate PostgreSQL DDL; the text is returned in the response |

#### Sequence Diagram

| Endpoint | Method | Description |
|---|---|---|
| `/api/seq/interactions` | GET / POST | List or create interactions |
| `/api/seq/interactions/:id` | GET / PUT / DELETE | Get, update, or delete interaction |
| `/api/seq/diagrams` | GET / POST | List or create sequence diagrams |
| `/api/seq/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete sequence diagram |
| `/api/seq/interactions/:id/lifelines` | GET / POST | List or create lifelines |
| `/api/seq/lifelines/:id` | GET / PUT / DELETE | Get, update, or delete lifeline |
| `/api/seq/interactions/:id/messages` | GET / POST | List or create messages |
| `/api/seq/messages/:id` | GET / PUT / DELETE | Get, update, or delete message |
| `/api/seq/interactions/:id/combined-fragments` | GET / POST | List or create combined fragments |
| `/api/seq/combined-fragments/:id` | GET / PUT / DELETE | Get, update, or delete combined fragment |
| `/api/seq/combined-fragments/:id/operands` | GET / POST | List or add operands |
| `/api/seq/operands/:id` | GET / PUT / DELETE | Get, update, or delete operand |
| `/api/seq/interactions/:id/state-invariants` | GET / POST | List or create state invariants |
| `/api/seq/state-invariants/:id` | GET / PUT / DELETE | Get, update, or delete state invariant |
| `/api/seq/interactions/:id/interaction-uses` | GET / POST | List or create interaction uses |
| `/api/seq/interaction-uses/:id` | GET / PUT / DELETE | Get, update, or delete interaction use |

#### Diagram Family APIs

Each diagram family below provides dedicated CRUD endpoints with type-specific validation. All families share a common pattern: 5 endpoints for diagrams, 5 per resource, 2 per child, and 5 per relation. See the [API Documentation](https://pontasan.github.io/staruml-controller/api.html) for full details including the common CRUD pattern.

##### Class/Package Diagram (`/api/class/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/class/diagrams` | GET / POST | List or create class/package diagrams |
| `/api/class/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/class/classes` | GET / POST | List or create classes |
| `/api/class/classes/:id` | GET / PUT / DELETE | Get, update, or delete class |
| `/api/class/classes/:id/attributes` | GET / POST | List or create attributes |
| `/api/class/classes/:id/operations` | GET / POST | List or create operations |
| `/api/class/classes/:id/receptions` | GET / POST | List or create receptions |
| `/api/class/classes/:id/template-parameters` | GET / POST | List or create template parameters |
| `/api/class/interfaces` | GET / POST | List or create interfaces |
| `/api/class/interfaces/:id` | GET / PUT / DELETE | Get, update, or delete interface |
| `/api/class/interfaces/:id/attributes` | GET / POST | List or create attributes |
| `/api/class/interfaces/:id/operations` | GET / POST | List or create operations |
| `/api/class/enumerations` | GET / POST | List or create enumerations |
| `/api/class/enumerations/:id` | GET / PUT / DELETE | Get, update, or delete enumeration |
| `/api/class/enumerations/:id/literals` | GET / POST | List or create enumeration literals |
| `/api/class/data-types` | GET / POST | List or create data types |
| `/api/class/data-types/:id` | GET / PUT / DELETE | Get, update, or delete data type |
| `/api/class/packages` | GET / POST | List or create packages |
| `/api/class/packages/:id` | GET / PUT / DELETE | Get, update, or delete package |
| `/api/class/associations` | GET / POST | List or create associations |
| `/api/class/associations/:id` | GET / PUT / DELETE | Get, update, or delete association |
| `/api/class/generalizations` | GET / POST | List or create generalizations |
| `/api/class/generalizations/:id` | GET / PUT / DELETE | Get, update, or delete generalization |
| `/api/class/dependencies` | GET / POST | List or create dependencies |
| `/api/class/dependencies/:id` | GET / PUT / DELETE | Get, update, or delete dependency |
| `/api/class/interface-realizations` | GET / POST | List or create interface realizations |
| `/api/class/interface-realizations/:id` | GET / PUT / DELETE | Get, update, or delete interface realization |
| `/api/class/realizations` | GET / POST | List or create realizations |
| `/api/class/realizations/:id` | GET / PUT / DELETE | Get, update, or delete realization |
| `/api/class/template-bindings` | GET / POST | List or create template bindings |
| `/api/class/template-bindings/:id` | GET / PUT / DELETE | Get, update, or delete template binding |

##### Use Case Diagram (`/api/usecase/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/usecase/diagrams` | GET / POST | List or create use case diagrams |
| `/api/usecase/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/usecase/actors` | GET / POST | List or create actors |
| `/api/usecase/actors/:id` | GET / PUT / DELETE | Get, update, or delete actor |
| `/api/usecase/use-cases` | GET / POST | List or create use cases |
| `/api/usecase/use-cases/:id` | GET / PUT / DELETE | Get, update, or delete use case |
| `/api/usecase/use-cases/:id/extension-points` | GET / POST | List or create extension points |
| `/api/usecase/subjects` | GET / POST | List or create subjects |
| `/api/usecase/subjects/:id` | GET / PUT / DELETE | Get, update, or delete subject |
| `/api/usecase/associations` | GET / POST | List or create associations |
| `/api/usecase/associations/:id` | GET / PUT / DELETE | Get, update, or delete association |
| `/api/usecase/includes` | GET / POST | List or create includes |
| `/api/usecase/includes/:id` | GET / PUT / DELETE | Get, update, or delete include |
| `/api/usecase/extends` | GET / POST | List or create extends |
| `/api/usecase/extends/:id` | GET / PUT / DELETE | Get, update, or delete extend |
| `/api/usecase/generalizations` | GET / POST | List or create generalizations |
| `/api/usecase/generalizations/:id` | GET / PUT / DELETE | Get, update, or delete generalization |
| `/api/usecase/dependencies` | GET / POST | List or create dependencies |
| `/api/usecase/dependencies/:id` | GET / PUT / DELETE | Get, update, or delete dependency |

##### Activity Diagram (`/api/activity/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/activity/diagrams` | GET / POST | List or create activity diagrams |
| `/api/activity/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/activity/actions` | GET / POST | List or create actions |
| `/api/activity/actions/:id` | GET / PUT / DELETE | Get, update, or delete action |
| `/api/activity/actions/:id/pins` | GET / POST | List or create input pins |
| `/api/activity/actions/:id/output-pins` | GET / POST | List or create output pins |
| `/api/activity/control-nodes` | GET / POST | List or create control nodes |
| `/api/activity/control-nodes/:id` | GET / PUT / DELETE | Get, update, or delete control node |
| `/api/activity/object-nodes` | GET / POST | List or create object nodes |
| `/api/activity/object-nodes/:id` | GET / PUT / DELETE | Get, update, or delete object node |
| `/api/activity/partitions` | GET / POST | List or create partitions |
| `/api/activity/partitions/:id` | GET / PUT / DELETE | Get, update, or delete partition |
| `/api/activity/regions` | GET / POST | List or create regions |
| `/api/activity/regions/:id` | GET / PUT / DELETE | Get, update, or delete region |
| `/api/activity/control-flows` | GET / POST | List or create control flows |
| `/api/activity/control-flows/:id` | GET / PUT / DELETE | Get, update, or delete control flow |
| `/api/activity/object-flows` | GET / POST | List or create object flows |
| `/api/activity/object-flows/:id` | GET / PUT / DELETE | Get, update, or delete object flow |
| `/api/activity/exception-handlers` | GET / POST | List or create exception handlers |
| `/api/activity/exception-handlers/:id` | GET / PUT / DELETE | Get, update, or delete exception handler |
| `/api/activity/activity-interrupts` | GET / POST | List or create activity interrupts |
| `/api/activity/activity-interrupts/:id` | GET / PUT / DELETE | Get, update, or delete activity interrupt |

##### State Machine Diagram (`/api/statemachine/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/statemachine/diagrams` | GET / POST | List or create state machine diagrams |
| `/api/statemachine/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/statemachine/states` | GET / POST | List or create states |
| `/api/statemachine/states/:id` | GET / PUT / DELETE | Get, update, or delete state |
| `/api/statemachine/states/:id/regions` | GET / POST | List or create regions |
| `/api/statemachine/pseudostates` | GET / POST | List or create pseudostates |
| `/api/statemachine/pseudostates/:id` | GET / PUT / DELETE | Get, update, or delete pseudostate |
| `/api/statemachine/final-states` | GET / POST | List or create final states |
| `/api/statemachine/final-states/:id` | GET / PUT / DELETE | Get, update, or delete final state |
| `/api/statemachine/transitions` | GET / POST | List or create transitions |
| `/api/statemachine/transitions/:id` | GET / PUT / DELETE | Get, update, or delete transition |

##### Component Diagram (`/api/component/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/component/diagrams` | GET / POST | List or create component diagrams |
| `/api/component/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/component/components` | GET / POST | List or create components |
| `/api/component/components/:id` | GET / PUT / DELETE | Get, update, or delete component |
| `/api/component/artifacts` | GET / POST | List or create artifacts |
| `/api/component/artifacts/:id` | GET / PUT / DELETE | Get, update, or delete artifact |
| `/api/component/component-realizations` | GET / POST | List or create component realizations |
| `/api/component/component-realizations/:id` | GET / PUT / DELETE | Get, update, or delete component realization |
| `/api/component/dependencies` | GET / POST | List or create dependencies |
| `/api/component/dependencies/:id` | GET / PUT / DELETE | Get, update, or delete dependency |
| `/api/component/generalizations` | GET / POST | List or create generalizations |
| `/api/component/generalizations/:id` | GET / PUT / DELETE | Get, update, or delete generalization |
| `/api/component/interface-realizations` | GET / POST | List or create interface realizations |
| `/api/component/interface-realizations/:id` | GET / PUT / DELETE | Get, update, or delete interface realization |

##### Deployment Diagram (`/api/deployment/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/deployment/diagrams` | GET / POST | List or create deployment diagrams |
| `/api/deployment/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/deployment/nodes` | GET / POST | List or create nodes |
| `/api/deployment/nodes/:id` | GET / PUT / DELETE | Get, update, or delete node |
| `/api/deployment/node-instances` | GET / POST | List or create node instances |
| `/api/deployment/node-instances/:id` | GET / PUT / DELETE | Get, update, or delete node instance |
| `/api/deployment/artifact-instances` | GET / POST | List or create artifact instances |
| `/api/deployment/artifact-instances/:id` | GET / PUT / DELETE | Get, update, or delete artifact instance |
| `/api/deployment/component-instances` | GET / POST | List or create component instances |
| `/api/deployment/component-instances/:id` | GET / PUT / DELETE | Get, update, or delete component instance |
| `/api/deployment/artifacts` | GET / POST | List or create artifacts |
| `/api/deployment/artifacts/:id` | GET / PUT / DELETE | Get, update, or delete artifact |
| `/api/deployment/deployments` | GET / POST | List or create deployments |
| `/api/deployment/deployments/:id` | GET / PUT / DELETE | Get, update, or delete deployment |
| `/api/deployment/communication-paths` | GET / POST | List or create communication paths |
| `/api/deployment/communication-paths/:id` | GET / PUT / DELETE | Get, update, or delete communication path |
| `/api/deployment/dependencies` | GET / POST | List or create dependencies |
| `/api/deployment/dependencies/:id` | GET / PUT / DELETE | Get, update, or delete dependency |

##### Object Diagram (`/api/object/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/object/diagrams` | GET / POST | List or create object diagrams |
| `/api/object/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/object/objects` | GET / POST | List or create objects |
| `/api/object/objects/:id` | GET / PUT / DELETE | Get, update, or delete object |
| `/api/object/objects/:id/slots` | GET / POST | List or create slots |
| `/api/object/links` | GET / POST | List or create links |
| `/api/object/links/:id` | GET / PUT / DELETE | Get, update, or delete link |

##### Communication Diagram (`/api/communication/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/communication/diagrams` | GET / POST | List or create communication diagrams |
| `/api/communication/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/communication/lifelines` | GET / POST | List or create lifelines |
| `/api/communication/lifelines/:id` | GET / PUT / DELETE | Get, update, or delete lifeline |
| `/api/communication/connectors` | GET / POST | List or create connectors |
| `/api/communication/connectors/:id` | GET / PUT / DELETE | Get, update, or delete connector |

##### Composite Structure Diagram (`/api/composite/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/composite/diagrams` | GET / POST | List or create composite structure diagrams |
| `/api/composite/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/composite/ports` | GET / POST | List or create ports |
| `/api/composite/ports/:id` | GET / PUT / DELETE | Get, update, or delete port |
| `/api/composite/parts` | GET / POST | List or create parts |
| `/api/composite/parts/:id` | GET / PUT / DELETE | Get, update, or delete part |
| `/api/composite/collaborations` | GET / POST | List or create collaborations |
| `/api/composite/collaborations/:id` | GET / PUT / DELETE | Get, update, or delete collaboration |
| `/api/composite/collaboration-uses` | GET / POST | List or create collaboration uses |
| `/api/composite/collaboration-uses/:id` | GET / PUT / DELETE | Get, update, or delete collaboration use |
| `/api/composite/role-bindings` | GET / POST | List or create role bindings |
| `/api/composite/role-bindings/:id` | GET / PUT / DELETE | Get, update, or delete role binding |
| `/api/composite/dependencies` | GET / POST | List or create dependencies |
| `/api/composite/dependencies/:id` | GET / PUT / DELETE | Get, update, or delete dependency |
| `/api/composite/realizations` | GET / POST | List or create realizations |
| `/api/composite/realizations/:id` | GET / PUT / DELETE | Get, update, or delete realization |

##### Information Flow Diagram (`/api/infoflow/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/infoflow/diagrams` | GET / POST | List or create information flow diagrams |
| `/api/infoflow/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/infoflow/info-items` | GET / POST | List or create information items |
| `/api/infoflow/info-items/:id` | GET / PUT / DELETE | Get, update, or delete information item |
| `/api/infoflow/information-flows` | GET / POST | List or create information flows |
| `/api/infoflow/information-flows/:id` | GET / PUT / DELETE | Get, update, or delete information flow |

##### Profile Diagram (`/api/profile/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/profile/diagrams` | GET / POST | List or create profile diagrams |
| `/api/profile/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/profile/profiles` | GET / POST | List or create profiles |
| `/api/profile/profiles/:id` | GET / PUT / DELETE | Get, update, or delete profile |
| `/api/profile/stereotypes` | GET / POST | List or create stereotypes |
| `/api/profile/stereotypes/:id` | GET / PUT / DELETE | Get, update, or delete stereotype |
| `/api/profile/stereotypes/:id/attributes` | GET / POST | List or create stereotype attributes |
| `/api/profile/stereotypes/:id/operations` | GET / POST | List or create stereotype operations |
| `/api/profile/metaclasses` | GET / POST | List or create metaclasses |
| `/api/profile/metaclasses/:id` | GET / PUT / DELETE | Get, update, or delete metaclass |
| `/api/profile/extensions` | GET / POST | List or create extensions |
| `/api/profile/extensions/:id` | GET / PUT / DELETE | Get, update, or delete extension |

##### Timing Diagram (`/api/timing/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/timing/diagrams` | GET / POST | List or create timing diagrams |
| `/api/timing/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/timing/lifelines` | GET / POST | List or create lifelines |
| `/api/timing/lifelines/:id` | GET / PUT / DELETE | Get, update, or delete lifeline |
| `/api/timing/timing-states` | GET / POST | List or create timing states |
| `/api/timing/timing-states/:id` | GET / PUT / DELETE | Get, update, or delete timing state |
| `/api/timing/time-segments` | GET / POST | List or create time segments |
| `/api/timing/time-segments/:id` | GET / PUT / DELETE | Get, update, or delete time segment |

##### Interaction Overview Diagram (`/api/overview/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/overview/diagrams` | GET / POST | List or create interaction overview diagrams |
| `/api/overview/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/overview/interaction-uses` | GET / POST | List or create interaction uses |
| `/api/overview/interaction-uses/:id` | GET / PUT / DELETE | Get, update, or delete interaction use |
| `/api/overview/interactions` | GET / POST | List or create interactions |
| `/api/overview/interactions/:id` | GET / PUT / DELETE | Get, update, or delete interaction |
| `/api/overview/control-nodes` | GET / POST | List or create control nodes |
| `/api/overview/control-nodes/:id` | GET / PUT / DELETE | Get, update, or delete control node |
| `/api/overview/control-flows` | GET / POST | List or create control flows |
| `/api/overview/control-flows/:id` | GET / PUT / DELETE | Get, update, or delete control flow |

##### Flowchart Diagram (`/api/flowchart/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/flowchart/diagrams` | GET / POST | List or create flowchart diagrams |
| `/api/flowchart/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/flowchart/nodes` | GET / POST | List or create nodes |
| `/api/flowchart/nodes/:id` | GET / PUT / DELETE | Get, update, or delete node |
| `/api/flowchart/flows` | GET / POST | List or create flows |
| `/api/flowchart/flows/:id` | GET / PUT / DELETE | Get, update, or delete flow |

##### DFD Diagram (`/api/dfd/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/dfd/diagrams` | GET / POST | List or create DFD diagrams |
| `/api/dfd/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/dfd/external-entities` | GET / POST | List or create external entities |
| `/api/dfd/external-entities/:id` | GET / PUT / DELETE | Get, update, or delete external entity |
| `/api/dfd/processes` | GET / POST | List or create processes |
| `/api/dfd/processes/:id` | GET / PUT / DELETE | Get, update, or delete process |
| `/api/dfd/data-stores` | GET / POST | List or create data stores |
| `/api/dfd/data-stores/:id` | GET / PUT / DELETE | Get, update, or delete data store |
| `/api/dfd/data-flows` | GET / POST | List or create data flows |
| `/api/dfd/data-flows/:id` | GET / PUT / DELETE | Get, update, or delete data flow |

##### BPMN Diagram (`/api/bpmn/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/bpmn/diagrams` | GET / POST | List or create BPMN diagrams |
| `/api/bpmn/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/bpmn/participants` | GET / POST | List or create participants |
| `/api/bpmn/participants/:id` | GET / PUT / DELETE | Get, update, or delete participant |
| `/api/bpmn/participants/:id/lanes` | GET / POST | List or create lanes |
| `/api/bpmn/tasks` | GET / POST | List or create tasks |
| `/api/bpmn/tasks/:id` | GET / PUT / DELETE | Get, update, or delete task |
| `/api/bpmn/sub-processes` | GET / POST | List or create sub-processes |
| `/api/bpmn/sub-processes/:id` | GET / PUT / DELETE | Get, update, or delete sub-process |
| `/api/bpmn/events` | GET / POST | List or create events |
| `/api/bpmn/events/:id` | GET / PUT / DELETE | Get, update, or delete event |
| `/api/bpmn/events/:id/event-definitions` | GET / POST | List or create event definitions |
| `/api/bpmn/gateways` | GET / POST | List or create gateways |
| `/api/bpmn/gateways/:id` | GET / PUT / DELETE | Get, update, or delete gateway |
| `/api/bpmn/data-objects` | GET / POST | List or create data objects |
| `/api/bpmn/data-objects/:id` | GET / PUT / DELETE | Get, update, or delete data object |
| `/api/bpmn/conversations` | GET / POST | List or create conversations |
| `/api/bpmn/conversations/:id` | GET / PUT / DELETE | Get, update, or delete conversation |
| `/api/bpmn/choreographies` | GET / POST | List or create choreographies |
| `/api/bpmn/choreographies/:id` | GET / PUT / DELETE | Get, update, or delete choreography |
| `/api/bpmn/annotations` | GET / POST | List or create annotations |
| `/api/bpmn/annotations/:id` | GET / PUT / DELETE | Get, update, or delete annotation |
| `/api/bpmn/sequence-flows` | GET / POST | List or create sequence flows |
| `/api/bpmn/sequence-flows/:id` | GET / PUT / DELETE | Get, update, or delete sequence flow |
| `/api/bpmn/message-flows` | GET / POST | List or create message flows |
| `/api/bpmn/message-flows/:id` | GET / PUT / DELETE | Get, update, or delete message flow |
| `/api/bpmn/associations` | GET / POST | List or create associations |
| `/api/bpmn/associations/:id` | GET / PUT / DELETE | Get, update, or delete association |
| `/api/bpmn/data-associations` | GET / POST | List or create data associations |
| `/api/bpmn/data-associations/:id` | GET / PUT / DELETE | Get, update, or delete data association |
| `/api/bpmn/message-links` | GET / POST | List or create message links |
| `/api/bpmn/message-links/:id` | GET / PUT / DELETE | Get, update, or delete message link |
| `/api/bpmn/conversation-links` | GET / POST | List or create conversation links |
| `/api/bpmn/conversation-links/:id` | GET / PUT / DELETE | Get, update, or delete conversation link |

##### C4 Diagram (`/api/c4/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/c4/diagrams` | GET / POST | List or create C4 diagrams |
| `/api/c4/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/c4/elements` | GET / POST | List or create elements |
| `/api/c4/elements/:id` | GET / PUT / DELETE | Get, update, or delete element |
| `/api/c4/relationships` | GET / POST | List or create relationships |
| `/api/c4/relationships/:id` | GET / PUT / DELETE | Get, update, or delete relationship |

##### SysML Diagram (`/api/sysml/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/sysml/diagrams` | GET / POST | List or create SysML diagrams |
| `/api/sysml/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/sysml/requirements` | GET / POST | List or create requirements |
| `/api/sysml/requirements/:id` | GET / PUT / DELETE | Get, update, or delete requirement |
| `/api/sysml/blocks` | GET / POST | List or create blocks |
| `/api/sysml/blocks/:id` | GET / PUT / DELETE | Get, update, or delete block |
| `/api/sysml/blocks/:id/properties` | GET / POST | List or create properties |
| `/api/sysml/blocks/:id/operations` | GET / POST | List or create operations |
| `/api/sysml/blocks/:id/flow-properties` | GET / POST | List or create flow properties |
| `/api/sysml/stakeholders` | GET / POST | List or create stakeholders |
| `/api/sysml/stakeholders/:id` | GET / PUT / DELETE | Get, update, or delete stakeholder |
| `/api/sysml/viewpoints` | GET / POST | List or create viewpoints |
| `/api/sysml/viewpoints/:id` | GET / PUT / DELETE | Get, update, or delete viewpoint |
| `/api/sysml/views` | GET / POST | List or create views |
| `/api/sysml/views/:id` | GET / PUT / DELETE | Get, update, or delete view |
| `/api/sysml/parts` | GET / POST | List or create parts |
| `/api/sysml/parts/:id` | GET / PUT / DELETE | Get, update, or delete part |
| `/api/sysml/conforms` | GET / POST | List or create conforms |
| `/api/sysml/conforms/:id` | GET / PUT / DELETE | Get, update, or delete conform |
| `/api/sysml/exposes` | GET / POST | List or create exposes |
| `/api/sysml/exposes/:id` | GET / PUT / DELETE | Get, update, or delete expose |
| `/api/sysml/copies` | GET / POST | List or create copies |
| `/api/sysml/copies/:id` | GET / PUT / DELETE | Get, update, or delete copy |
| `/api/sysml/derive-reqts` | GET / POST | List or create derive requirements |
| `/api/sysml/derive-reqts/:id` | GET / PUT / DELETE | Get, update, or delete derive requirement |
| `/api/sysml/verifies` | GET / POST | List or create verifies |
| `/api/sysml/verifies/:id` | GET / PUT / DELETE | Get, update, or delete verify |
| `/api/sysml/satisfies` | GET / POST | List or create satisfies |
| `/api/sysml/satisfies/:id` | GET / PUT / DELETE | Get, update, or delete satisfy |
| `/api/sysml/refines` | GET / POST | List or create refines |
| `/api/sysml/refines/:id` | GET / PUT / DELETE | Get, update, or delete refine |
| `/api/sysml/connectors` | GET / POST | List or create connectors |
| `/api/sysml/connectors/:id` | GET / PUT / DELETE | Get, update, or delete connector |

##### Wireframe Diagram (`/api/wireframe/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/wireframe/diagrams` | GET / POST | List or create wireframe diagrams |
| `/api/wireframe/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/wireframe/frames` | GET / POST | List or create frames |
| `/api/wireframe/frames/:id` | GET / PUT / DELETE | Get, update, or delete frame |
| `/api/wireframe/widgets` | GET / POST | List or create widgets |
| `/api/wireframe/widgets/:id` | GET / PUT / DELETE | Get, update, or delete widget |

##### MindMap Diagram (`/api/mindmap/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/mindmap/diagrams` | GET / POST | List or create mindmap diagrams |
| `/api/mindmap/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/mindmap/nodes` | GET / POST | List or create nodes |
| `/api/mindmap/nodes/:id` | GET / PUT / DELETE | Get, update, or delete node |
| `/api/mindmap/edges` | GET / POST | List or create edges |
| `/api/mindmap/edges/:id` | GET / PUT / DELETE | Get, update, or delete edge |

##### AWS Diagram (`/api/aws/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/aws/diagrams` | GET / POST | List or create AWS diagrams |
| `/api/aws/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/aws/elements` | GET / POST | List or create elements |
| `/api/aws/elements/:id` | GET / PUT / DELETE | Get, update, or delete element |
| `/api/aws/arrows` | GET / POST | List or create arrows |
| `/api/aws/arrows/:id` | GET / PUT / DELETE | Get, update, or delete arrow |

##### Azure Diagram (`/api/azure/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/azure/diagrams` | GET / POST | List or create Azure diagrams |
| `/api/azure/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/azure/elements` | GET / POST | List or create elements |
| `/api/azure/elements/:id` | GET / PUT / DELETE | Get, update, or delete element |
| `/api/azure/connectors` | GET / POST | List or create connectors |
| `/api/azure/connectors/:id` | GET / PUT / DELETE | Get, update, or delete connector |

##### GCP Diagram (`/api/gcp/`)

| Endpoint | Method | Description |
|---|---|---|
| `/api/gcp/diagrams` | GET / POST | List or create GCP diagrams |
| `/api/gcp/diagrams/:id` | GET / PUT / DELETE | Get, update, or delete diagram |
| `/api/gcp/elements` | GET / POST | List or create elements |
| `/api/gcp/elements/:id` | GET / PUT / DELETE | Get, update, or delete element |
| `/api/gcp/paths` | GET / POST | List or create paths |
| `/api/gcp/paths/:id` | GET / PUT / DELETE | Get, update, or delete path |

For full API specifications including request/response formats, validation rules, error codes, and the 23 diagram family APIs, see the [API Documentation](https://pontasan.github.io/staruml-controller/api.html).

### Examples

Files are exchanged as file entries: `{ "path": "<file name>", "encoding": "utf8" | "base64", "content": "<text or base64>" }`. Text files (`.sql`, `.svg`, `.html`, `.mfj`, ...) use `utf8`, binary files (`.png`, `.jpeg`, `.pdf`, ...) use `base64`.

```bash
# Every request needs the password entered at server start
AUTH="Authorization: Bearer <password>"

# Health check
curl -H "$AUTH" http://localhost:12345/api/status

# Create a data model
curl -H "$AUTH" -X POST http://localhost:12345/api/erd/data-models \
  -H "Content-Type: application/json" \
  -d '{"name": "MyDB"}'

# Create a diagram
curl -H "$AUTH" -X POST http://localhost:12345/api/erd/diagrams \
  -H "Content-Type: application/json" \
  -d '{"parentId": "DATA_MODEL_ID", "name": "Main ER Diagram"}'

# Create entity with diagram placement
curl -H "$AUTH" -X POST http://localhost:12345/api/erd/entities \
  -H "Content-Type: application/json" \
  -d '{"parentId": "DATA_MODEL_ID", "name": "users", "diagramId": "DIAGRAM_ID"}'

# Add column
curl -H "$AUTH" -X POST http://localhost:12345/api/erd/entities/ENTITY_ID/columns \
  -H "Content-Type: application/json" \
  -d '{"name": "email", "type": "VARCHAR", "length": "255", "unique": true}'

# Set foreign key reference
curl -H "$AUTH" -X PUT http://localhost:12345/api/erd/columns/COLUMN_ID \
  -H "Content-Type: application/json" \
  -d '{"foreignKey": true, "referenceToId": "TARGET_COLUMN_ID"}'

# Create relationship
curl -H "$AUTH" -X POST http://localhost:12345/api/erd/relationships \
  -H "Content-Type: application/json" \
  -d '{"parentId": "DATA_MODEL_ID", "diagramId": "DIAGRAM_ID", "end1": {"reference": "ENTITY1_ID", "cardinality": "1"}, "end2": {"reference": "ENTITY2_ID", "cardinality": "0..*"}}'

# Create sequence
curl -H "$AUTH" -X POST http://localhost:12345/api/erd/entities/ENTITY_ID/sequences \
  -H "Content-Type: application/json" \
  -d '{"name": "users_id_seq"}'

# Create index
curl -H "$AUTH" -X POST http://localhost:12345/api/erd/entities/ENTITY_ID/indexes \
  -H "Content-Type: application/json" \
  -d '{"name": "idx_email", "definition": "CREATE INDEX idx_email ON users (email)"}'

# Set default value on a column (via tag)
curl -H "$AUTH" -X POST http://localhost:12345/api/elements/COLUMN_ID/tags \
  -H "Content-Type: application/json" \
  -d '{"name": "default", "kind": 0, "value": "now()"}'

# Generate PostgreSQL DDL
# The DDL text is in data.file.content. A fileName ending with _create.sql / _drop.sql
# limits the output to CREATE / DROP statements.
curl -H "$AUTH" -X POST http://localhost:12345/api/erd/postgresql/ddl \
  -H "Content-Type: application/json" \
  -d '{"fileName": "output.sql"}' | jq -r '.data.file.content' > output.sql

# Save project (the path is on the machine running StarUML)
curl -H "$AUTH" -X POST http://localhost:12345/api/project/save \
  -H "Content-Type: application/json" \
  -d '{"path": "/Users/xxx/my-project.mdj"}'

# Delete entity (blocked if referenced by other elements)
curl -H "$AUTH" -X DELETE http://localhost:12345/api/erd/entities/ENTITY_ID

# --- Generic Diagrams ---

# Create a BPMN diagram
curl -H "$AUTH" -X POST http://localhost:12345/api/diagrams \
  -H "Content-Type: application/json" \
  -d '{"type": "BPMNDiagram", "name": "My Process"}'

# Create a node element on a diagram
curl -H "$AUTH" -X POST http://localhost:12345/api/diagrams/DIAGRAM_ID/elements \
  -H "Content-Type: application/json" \
  -d '{"type": "BPMNTask", "name": "Review Order"}'

# Create a relation between elements
curl -H "$AUTH" -X POST http://localhost:12345/api/diagrams/DIAGRAM_ID/relations \
  -H "Content-Type: application/json" \
  -d '{"type": "BPMNSequenceFlow", "sourceId": "ELEMENT1_ID", "targetId": "ELEMENT2_ID"}'

# Export diagram as PNG
curl -H "$AUTH" -X POST http://localhost:12345/api/diagrams/DIAGRAM_ID/export \
  -H "Content-Type: application/json" \
  -d '{"format": "png"}' | jq -r '.data.file.content' | base64 --decode > diagram.png

# Search elements
curl -H "$AUTH" "http://localhost:12345/api/search?keyword=User&type=UMLClass"

# --- Sequence Diagram ---

# Create an interaction
curl -H "$AUTH" -X POST http://localhost:12345/api/seq/interactions \
  -H "Content-Type: application/json" \
  -d '{"name": "Login Flow"}'

# Create a sequence diagram
curl -H "$AUTH" -X POST http://localhost:12345/api/seq/diagrams \
  -H "Content-Type: application/json" \
  -d '{"parentId": "INTERACTION_ID", "name": "Login Sequence"}'

# Create lifelines with diagram placement
curl -H "$AUTH" -X POST http://localhost:12345/api/seq/interactions/INTERACTION_ID/lifelines \
  -H "Content-Type: application/json" \
  -d '{"name": "Client", "diagramId": "DIAGRAM_ID"}'

# Create a message between lifelines
curl -H "$AUTH" -X POST http://localhost:12345/api/seq/interactions/INTERACTION_ID/messages \
  -H "Content-Type: application/json" \
  -d '{"name": "login()", "messageSort": "synchCall", "source": "LIFELINE1_ID", "target": "LIFELINE2_ID", "diagramId": "DIAGRAM_ID"}'

# Create a combined fragment (alt/opt/loop)
curl -H "$AUTH" -X POST http://localhost:12345/api/seq/interactions/INTERACTION_ID/combined-fragments \
  -H "Content-Type: application/json" \
  -d '{"interactionOperator": "alt", "diagramId": "DIAGRAM_ID"}'

# Add operand to a combined fragment
curl -H "$AUTH" -X POST http://localhost:12345/api/seq/combined-fragments/FRAGMENT_ID/operands \
  -H "Content-Type: application/json" \
  -d '{"guard": "[success]"}'
```

### File Structure

```
staruml-controller/
├── main.js            # Extension entry point (HTTP server management, password authentication)
├── api-handler.js     # REST API routing and handlers
├── ddl-generator.js   # PostgreSQL DDL generation
├── handlers/
│   ├── shared-helpers.js   # Shared validation/serialization utilities
│   ├── crud-factory.js     # CRUD handler factory engine
│   ├── file-transfer.js    # Returns exported files in the response (temporary directory handling)
│   ├── family-class.js     # Class/Package diagram config
│   ├── family-usecase.js   # Use Case diagram config
│   ├── family-activity.js  # Activity diagram config
│   └── ... (21 more family configs)
├── menus/
│   └── menu.json      # StarUML menu definition
├── docs/
│   └── api.html       # API documentation (HTML)
├── images/
│   ├── architecture.svg  # Architecture overview diagram
│   ├── image1.gif     # ER diagram demo animation
│   ├── image2.jpg     # PostgreSQL DDL export screenshot
│   ├── image3.gif     # Sequence diagram demo animation
│   ├── image4.jpg     # Tools menu screenshot
│   └── image5.jpg     # Start dialog (port and password) screenshot
├── test/
│   └── test_all_endpoints.sh  # Integration test script
├── package.json       # Extension metadata
└── README.md
```

## Acknowledgments

The PostgreSQL DDL generation feature is based on [staruml-postgresql](https://github.com/adrianandrei-ca/staruml-postgresql) by Adrian Andrei. The type mapping and DDL output logic were ported from that extension.

## License

MIT
