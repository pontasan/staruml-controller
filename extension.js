// Entry point for the single-file StarUML v8 extension. See scripts/build-extension.js.
function init() {
    const route = createControllerRoute()
    let paused = false
    app.commands.register('controller:is-paused', function () {
        return paused
    })
    function dispatch(method, url, body) {
        if (paused) return { success: false, statusCode: 503, error: 'Controller requests paused in StarUML' }
        if (typeof method !== 'string' || typeof url !== 'string') {
            return { success: false, error: 'Expected method, path and optional JSON body.' }
        }
        return route(method, url, body)
    }
    // The optional REST bridge completes file, image and Mermaid operations.
    app.commands.register('controller:bridge-request', dispatch)
    app.commands.register('controller:request', function (method, url, body) {
        if (paused || typeof url !== 'string') return dispatch(method, url, body)
        const path = url.split('?')[0].replace(/\/$/, '')
        const request = { method, path }
        if (method === 'POST') {
            if (path === '/api/project/save' || path === '/api/project/open') {
                return { success: false, request, error: 'File paths require the REST bridge. Use controller:snapshot or controller:load with JSON.' }
            }
            if (path === '/api/mermaid/import') {
                return { success: false, request, error: 'Use the built-in POST /generate_diagram endpoint.' }
            }
            if (path === '/api/project/export-doc' || path === '/api/project/export-all' ||
                /^\/api\/diagrams\/[^/]+\/export$/.test(path)) {
                return { success: false, request, error: 'Use POST /get_diagram_image_by_id for PNG, or the REST bridge for other exports.' }
            }
        }
        const result = dispatch(method, url, body)
        if (result.success && (path === '/api/status' || path === '')) {
            result.data.transport = 'staruml-api'
            result.data.allowedExportFormats = []
            result.data.endpoints = result.data.endpoints.filter(entry =>
                !/^POST\s+\/api\/(project\/(open|save|export-doc|export-all)|mermaid\/import|diagrams\/:id\/export)$/.test(entry))
        }
        return result
    })
    app.commands.register('controller:snapshot', function () {
        if (paused) throw new Error('Controller requests paused in StarUML')
        return app.repository.writeObject(app.project.getProject())
    })
    app.commands.register('controller:load', function (text) {
        if (paused) throw new Error('Controller requests paused in StarUML')
        const project = JSON.parse(text)
        if (project?._type !== 'Project' || !project._id) throw new Error('Invalid MDJ project')
        return app.project.loadFromJson(project).name
    })
    app.commands.register('controller:setup', function () {
        return app.dialogs.showInfoDialog(
            'StarUML Controller is ' + (paused ? 'paused' : 'ready') + '.\n\n' +
            'Built-in API port: ' + app.preferences.get('apiServer.port', 58321) + '\n' +
            'Allow access in StarUML when your client connects.\n\n' +
            'Clients that use the legacy REST port require a separate bridge.'
        )
    }, 'StarUML Controller: Connection Status')
    app.commands.register('controller:pause', function () {
        paused = true
        app.toast.info('StarUML Controller requests paused')
    }, 'StarUML Controller: Pause Requests')
    app.commands.register('controller:resume', function () {
        paused = false
        app.toast.info('StarUML Controller requests enabled')
    }, 'StarUML Controller: Resume Requests')
}

exports.init = init
