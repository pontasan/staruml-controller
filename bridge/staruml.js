// StarUML 8.1 API Server. Keep the native access token in this process only.
const { desktopRequest } = require('./desktop')

function createClient(port, request = process.env.STARUML_DOCKER_DESKTOP === '1' ? desktopRequest : fetch) {
    const base = 'http://127.0.0.1:' + port
    let pendingToken

    async function post(path, args, token) {
        const headers = { 'Content-Type': 'application/json' }
        if (token) headers.Authorization = 'Bearer ' + token
        try {
            return await request(base + path, {
                method: 'POST', headers, body: JSON.stringify(args),
                redirect: 'error', signal: AbortSignal.timeout(token ? 35000 : 120000)
            })
        } catch (e) {
            throw new Error('Cannot reach StarUML 8.1+ at ' + base + '. Check Preferences > API Server. ' + e.message)
        }
    }

    async function read(response) {
        const json = await response.json().catch(() => null)
        if (!response.ok || !json?.success) {
            throw new Error(json?.error || 'StarUML API error (HTTP ' + response.status + '). Requires StarUML 8.1+.')
        }
        return json.data
    }

    async function authorize() {
        const token = await read(await post('/request_api_token', { appName: 'StarUML Controller' }))
        if (typeof token !== 'string' || !token) throw new Error('StarUML did not grant API access.')
        return token
    }

    async function call(path, args) {
        // Share the authorization dialog and retry only an explicit rejection of an expired token.
        for (let attempt = 0; attempt < 2; attempt++) {
            if (!pendingToken) pendingToken = authorize().catch(e => {
                pendingToken = undefined
                throw e
            })
            const current = pendingToken
            const response = await post(path, args, await current)
            if (response.status !== 401) return read(response)
            await response.body?.cancel()
            if (pendingToken === current) pendingToken = undefined
        }
        throw new Error('StarUML rejected API access.')
    }

    async function execute(code) {
        const data = await call('/execute_script', { code })
        if (data.error) throw new Error(data.error)
        // The Script Console prints the result of JSON.stringify as a quoted string.
        return JSON.parse(JSON.parse(data.result))
    }

    return {
        execute,
        image: diagramId => call('/get_diagram_image_by_id', { diagramId }),
        mermaid: code => call('/generate_diagram', { code })
    }
}

module.exports = { createClient }
