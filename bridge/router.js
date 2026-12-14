const { bundle } = require('./bundle')
const crypto = require('node:crypto')
const { projectFile } = require('./project')
const { exportFiles } = require('./export')

function createRouter(client) {
    const source = bundle()
    const hash = crypto.createHash('sha256').update(source).digest('hex')
    const key = 'globalThis.__starumlController_' + hash
    const install = `(() => { ${key} = ${source}; return JSON.stringify(true) })()`

    function execute(expression) {
        return client.execute(`(() => {
            const paused = app.commands.get('controller:is-paused')
            if (paused && paused()) return JSON.stringify({success:false,statusCode:503,error:'Controller requests paused in StarUML'})
            return JSON.stringify(${expression})
        })()`)
    }

    async function route(method, url, body) {
        const file = /^\/api\/project\/(save|open)\/?(?:\?|$)/.exec(url)
        if (method === 'POST' && file) return projectFile(file[1], body, execute)

        if (method === 'POST' && /^\/api\/project\/import\/?(?:\?|$)/.test(url) &&
            body?.file?.encoding === 'base64' && typeof body.file.content === 'string') {
            body.file.content = Buffer.from(body.file.content, 'base64').toString('utf8')
            body.file.encoding = 'utf8'
        }
        // Encode user data as a JSON string, never as executable source or object literals.
        const args = JSON.stringify(JSON.stringify([method, url, body]))
        const script = `(app.commands.get('controller:bridge-request') || ${key} || (() => null))(...JSON.parse(${args}))`
        let result = await execute(script)
        // A new StarUML session has no cached router. Never replay an executed mutation.
        if (result === null) {
            await client.execute(install)
            result = await execute(script)
        }
        if (!result) throw new Error('Could not load the controller in StarUML.')
        if (result.success && method === 'POST' && result.request.path === '/api/mermaid/import') {
            await client.mermaid(body.code)
        }
        if (result.success && method === 'POST' && result.data?.format === 'png') {
            for (const file of result.data.files || [result.data.file]) {
                file.content = await client.image(file.diagramId)
                file.encoding = 'base64'
                delete file.diagramId
            }
        }
        if (result.success && method === 'POST' && ['jpeg', 'svg', 'pdf', 'html'].includes(result.data?.format)) {
            const snapshot = await execute('app.repository.writeObject(app.project.getProject())')
            if (typeof snapshot !== 'string') return snapshot
            await exportFiles(snapshot, result.data)
        }
        return result
    }
    return route
}

module.exports = { createRouter }
