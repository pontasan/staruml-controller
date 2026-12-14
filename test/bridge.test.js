const { test } = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const fs = require('node:fs')
const vm = require('node:vm')
const { createClient } = require('../bridge/staruml')
const { createServer } = require('../bridge/server')
const { createRouter } = require('../bridge/router')
const manifest = require('../package.json')

function runtime() {
    const commands = new Map()
    const project = { _type: 'Project', _id: 'project', name: 'new' }
    const elements = new Map()
    class ERDDataModel {}
    const app = {
        version: '8.1.0',
        preferences: { get: (_, fallback) => fallback },
        commands: { register: (id, fn) => commands.set(id, fn), get: id => commands.get(id) },
        dialogs: { showInfoDialog: text => text },
        toast: { info() {} },
        repository: {
            select: selector => selector === '@Project' ? [project] : [...elements.values()],
            get: id => elements.get(id),
            writeObject: elem => JSON.stringify(elem)
        },
        project: {
            getProject: () => project,
            loadFromJson: data => Object.assign(project, JSON.parse(data)),
            importFromJson: (parent, data) => { parent.child = JSON.parse(data) }
        },
        factory: {
            createModel({ id, parent, modelInitializer }) {
                assert.equal(id, 'ERDDataModel')
                assert.equal(parent, project)
                const elem = new ERDDataModel()
                elem._id = 'a/b+c='
                modelInitializer(elem)
                elements.set(elem._id, elem)
                return elem
            }
        },
        engine: { setProperty: (elem, key, value) => { elem[key] = value } }
    }
    const context = vm.createContext({ app, type: { ERDDataModel }, exports: {}, __dirname: '/test' })
    vm.runInContext(fs.readFileSync(require.resolve('../main'), 'utf8'), context)
    context.exports.init()
    const client = {
        execute: async code => JSON.parse(vm.runInContext(code, context)),
        image: async id => { assert.equal(id, 'id'); return 'iVBORw==' }
    }
    return { app, commands, elements, project, context, route: createRouter(client) }
}

test('extension and router run without Node, Electron, DOM or timers', async () => {
    const { commands, route } = runtime()
    assert.equal(manifest.engines.staruml, '>=8.1.0')
    for (const item of require('../menus/menu.json').menu[0].submenu[0].submenu) {
        assert.ok(commands.has(item.command))
    }
    assert.match(commands.get('controller:setup')(), /ready/)
    const status = await route('GET', '/api/status', {})
    assert.equal(status.data.version, manifest.version)
    const native = commands.get('controller:request')
    const direct = native('GET', '/api/status', {})
    assert.equal(direct.data.version, manifest.version)
    assert.equal(direct.data.transport, 'staruml-api')
    assert.equal(direct.data.endpoints.length, 871)
    assert.equal(native('POST', '/api/project/save', {}).success, false)
    assert.equal(native('POST', '/api/mermaid/import', {}).success, false)
    assert.equal(native('POST', '/api/diagrams/abc/export', {}).success, false)
    assert.equal(native('GET', '/api/diagrams').success, true)
    assert.equal(JSON.parse(commands.get('controller:snapshot')())._type, 'Project')
    assert.equal(status.data.starumlVersion, '8.1.0')
    assert.ok(status.data.endpoints.some(e => e.includes('/api/class/classes')))
    commands.get('controller:pause')()
    assert.equal((await route('GET', '/', {})).statusCode, 503)
    commands.get('controller:resume')()
    assert.equal((await route('GET', '/', {})).success, true)
})

test('request data stays literal and encoded IDs work through the bundled router', async () => {
    const { route, context } = runtime()
    const name = 'あ");globalThis.injected=true;//\n\\\u2028'
    const created = await route('POST', '/api/erd/data-models', { name })
    assert.equal(created.data.name, name)
    const url = '/api/erd/data-models/' + encodeURIComponent(created.data._id)
    assert.equal((await route('GET', url, {})).data._type, 'ERDDataModel')
    assert.equal((await route('PUT', url, { name: 'updated' })).data.name, 'updated')
    const unknown = await route('GET', '/");globalThis.injected=true;//', {})
    assert.equal(unknown.success, false)
    assert.equal(context.injected, undefined)
})

test('PNG and fragment transfers use memory, never client paths', async () => {
    const { route, elements, project } = runtime()
    elements.set('id', { _id: 'id', name: 'A/B', ownedViews: [] })
    const png = await route('POST', '/api/diagrams/id/export', {})
    assert.deepEqual(png.data.file, { path: 'A_B.png', encoding: 'base64', content: 'iVBORw==' })
    const all = await route('POST', '/api/project/export-all', {})
    assert.equal(all.data.files[0].content, png.data.file.content)
    const fragment = await route('POST', '/api/project/export', { elementId: 'id' })
    const file = fragment.data.file
    assert.equal(file.path, 'A_B.mfj')
    const input = { ...file, encoding: 'base64', content: Buffer.from(file.content).toString('base64') }
    assert.equal((await route('POST', '/api/project/import', { file: input })).success, true)
    assert.equal(project.child.name, 'A/B')
    assert.equal((await route('POST', '/api/project/import', { file: { ...file, path: '../x' } })).success, false)
    assert.equal((await route('POST', '/api/project/export-doc', { format: 'other' })).success, false)
})

test('native API token is shared, refreshed on 401, and never sent to the REST client', async () => {
    let prompts = 0
    const client = createClient(58321, async (url, options) => {
        if (url.endsWith('/request_api_token')) {
            assert.equal(options.headers.Authorization, undefined)
            return Response.json({ success: true, data: 'token' + ++prompts })
        }
        assert.equal(url, 'http://127.0.0.1:58321/execute_script')
        if (options.headers.Authorization === 'Bearer token1') return new Response(null, { status: 401 })
        assert.equal(options.headers.Authorization, 'Bearer token2')
        return Response.json({ success: true, data: { result: JSON.stringify('{"value":42}') } })
    })
    const results = await Promise.all([client.execute('a'), client.execute('b')])
    assert.deepEqual(results, [{ value: 42 }, { value: 42 }])
    assert.equal(prompts, 2)
})

test('HTTP authentication, validation and routing', async t => {
    const { route } = runtime()
    const server = createServer('test-password', route)
    server.listen(0, '127.0.0.1')
    t.after(() => server.close())
    await once(server, 'listening')
    const base = 'http://127.0.0.1:' + server.address().port
    const headers = { Authorization: 'Bearer test-password' }
    assert.equal((await fetch(base)).status, 401)
    assert.equal((await fetch(base, { headers: { Authorization: 'Bearer wrong' } })).status, 401)
    assert.equal((await fetch(base, { headers })).status, 200)
    assert.equal((await fetch(base + '/unknown', { headers })).status, 404)
    for (const body of ['{', 'null', '[]']) {
        assert.equal((await fetch(base, { method: 'POST', headers, body })).status, 400)
    }
})

test('save and open round-trip an MDJ snapshot with Unicode and quotes', async t => {
    const { route, project, context, commands } = runtime()
    const path = require('node:path')
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'controller-test-'))
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
    const filename = path.join(dir, '日本語.mdj')
    const post = (action, file = filename) => route('POST', '/api/project/' + action, { path: file })
    const name = '例");globalThis.injected=true;//\n'
    project.name = name
    assert.equal((await post('save')).success, true)
    const saved = fs.readFileSync(filename, 'utf8')
    assert.equal(JSON.parse(saved).name, name)
    project.name = 'changed'
    commands.get('controller:pause')()
    assert.equal((await post('save')).statusCode, 503)
    commands.get('controller:resume')()
    assert.equal((await post('open')).data.projectName, name)
    assert.equal(project.name, name)
    assert.equal(context.injected, undefined)
    project._type = 'UMLClass'
    assert.equal((await post('save')).success, false)
    assert.equal(fs.readFileSync(filename, 'utf8'), saved)
    assert.equal((await post('save', 'relative.mdj')).success, false)
    assert.equal((await post('save', filename + '.js')).success, false)
    fs.writeFileSync(filename, '{}')
    assert.equal((await post('open')).success, false)
    assert.equal(project._type, 'UMLClass')
})

// Public method/path pairs advertised by Controller 2.0.0 (1220856).
test('the bridge still advertises every v2 REST route', async () => {
    const { route } = runtime()
    const status = await route('GET', '/api/status', {})
    const paths = fs.readFileSync(require.resolve('./routes-v2.txt'), 'utf8').trim().split('\n')
    const expected = paths.flatMap(line => {
        const [path, ...methods] = line.split(' ')
        return methods.map(method => method + ' ' + path)
    })
    const actual = status.data.endpoints.map(endpoint => endpoint.replace(/\s+/g, ' '))
    assert.deepEqual(actual.sort(), expected.sort())
})

test('model validation reports duplicate IDs and unresolved references', async () => {
    const { project, route } = runtime()
    project.ownedElements = [{ _id: 'same' }, { _id: 'same', reference: { $ref: 'gone' } }]
    const result = await route('POST', '/api/validate', {})
    assert.equal(result.data.length, 2)
    assert.match(result.data[0].message, /Duplicate ID/)
    assert.match(result.data[1].message, /Unresolved reference/)
})

test('the checked-in extension works without a build step and matches the sources', () => {
    const { extensionSource } = require('../scripts/build-extension')
    assert.equal(fs.readFileSync(require.resolve('../main'), 'utf8') === extensionSource(), true, 'Run npm run build')
})

test('standalone bridge can still load its router when the menu is absent', async () => {
    const { commands, route } = runtime()
    commands.clear()
    assert.equal((await route('GET', '/api/status', {})).data.version, manifest.version)
})

test('diagram generation uses the requested package and verifies creation before reporting success', () => {
    const { app, commands, context, elements } = runtime()
    class UMLPackage {
        constructor(id) { this._id = id; this.ownedElements = [] }
    }
    class Diagram {}
    Object.assign(context.type, { UMLPackage, Diagram })
    const original = new UMLPackage('selected')
    const target = new UMLPackage('target')
    elements.set('target', target)
    elements.set('other', { _id: 'other' })
    let selected = original
    app.selections = {
        getSelectedModels: () => selected ? [selected] : [],
        getSelectedViews: () => [],
        getSelected: () => selected,
        selectModel: model => { selected = model },
        select: models => { selected = models[0] }
    }
    app.diagrams = { getCurrentDiagram: () => null }
    const generate = parentId => commands.get('controller:request')('POST', '/api/diagrams/generate', { type: 'overview', parentId })
    let calls = 0
    app.commands.execute = () => { calls++ }
    assert.equal(generate('other').success, false)
    assert.equal(calls, 0)
    assert.equal(generate('target').success, false)
    assert.equal(calls, 1)
    assert.equal(selected, original)
    app.commands.execute = () => {
        selected.ownedElements.push(Object.assign(new Diagram(), { _id: 'new', _parent: selected }))
    }
    const result = generate('target')
    assert.equal(result.data._id, 'new')
    assert.equal(result.data._parentId, 'target')
    assert.equal(selected, original)
    selected = null
    assert.equal(generate().success, false)
    app.diagrams.getCurrentDiagram = () => ({ _parent: original })
    assert.equal(generate().data._parentId, 'selected')
})
