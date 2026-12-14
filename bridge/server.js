const crypto = require('node:crypto')
const http = require('node:http')
const { createClient } = require('./staruml')
const { createRouter } = require('./router')

function digest(value) {
    return crypto.createHash('sha256').update(value).digest()
}

function createServer(password, route) {
    if (!password || !/^[\x20-\x7e]+$/.test(password) || password !== password.trim()) {
        throw new Error('STARUML_PASSWORD must be nonempty printable ASCII without leading or trailing spaces.')
    }
    const expected = digest('Bearer ' + password)
    return http.createServer(async (req, res) => {
        function send(status, result) {
            res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
            res.end(JSON.stringify(result))
        }
        if (!crypto.timingSafeEqual(expected, digest(req.headers.authorization || ''))) {
            req.resume()
            res.setHeader('WWW-Authenticate', 'Bearer')
            return send(401, { success: false, error: 'Unauthorized: send the server password as "Authorization: Bearer <password>"' })
        }

        const chunks = []
        let size = 0
        let body
        try {
            for await (const chunk of req) {
                size += chunk.length
                if (size > 10 * 1024 * 1024) {
                    return send(413, { success: false, error: 'Request body too large (max 10MB)' })
                }
                chunks.push(chunk)
            }
            body = size ? JSON.parse(Buffer.concat(chunks).toString()) : {}
        } catch {
            return send(400, { success: false, error: 'Invalid JSON in request body' })
        }
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
            return send(400, { success: false, error: 'Request body must be a JSON object' })
        }
        for (const key of ['text', 'documentation']) {
            if (typeof body[key] === 'string') {
                body[key] = body[key].replace(/\\n/g, '\n').replace(/\\t/g, '\t')
            }
        }
        try {
            const result = await route(req.method, req.url, body)
            const status = result.success ? 200 : result.statusCode ||
                (/^([\w ]+)?not found: /i.test(result.error) ? 404 : 400)
            send(status, result)
        } catch (e) {
            send(502, { success: false, error: e.message || 'StarUML API error' })
        }
    })
}

function port(name, fallback) {
    const value = process.env[name] ?? String(fallback)
    if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > 65535) {
        throw new Error(name + ' must be a port between 1 and 65535.')
    }
    return Number(value)
}

async function start() {
    const controllerPort = port('STARUML_PORT', 12345)
    const apiPort = port('STARUML_API_PORT', 58321)
    if (controllerPort === apiPort) throw new Error('The controller and StarUML API ports must differ.')
    const password = process.env.STARUML_PASSWORD ?? crypto.randomUUID()
    const route = createRouter(createClient(apiPort))
    const server = createServer(password, route)
    console.log('Connecting to StarUML. Allow StarUML Controller access if prompted.')
    const status = await route('GET', '/api/status', {})
    if (!status.success) throw new Error(status.error)
    server.on('error', err => {
        console.error(err.message)
        process.exitCode = 1
    })
    const host = process.env.STARUML_DOCKER_DESKTOP === '1' ? '0.0.0.0' : '127.0.0.1'
    server.listen(controllerPort, host, () => {
        console.log('StarUML ' + status.data.starumlVersion + ' connected. Controller at http://127.0.0.1:' + controllerPort)
        if (process.env.STARUML_PASSWORD === undefined) console.log('STARUML_PASSWORD=' + password)
    })
}

if (require.main === module) {
    start().catch(err => {
        console.error(err.message)
        process.exitCode = 1
    })
}

module.exports = { createServer }
