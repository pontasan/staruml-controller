// Never modifies the open project. The temporary MDJ snapshot is removed on exit.
const fs = require('node:fs/promises')
const path = require('node:path')
const os = require('node:os')
const { once } = require('node:events')
const { randomUUID } = require('node:crypto')
const assert = require('node:assert/strict')
const { createClient } = require('../bridge/staruml')
const { createRouter } = require('../bridge/router')
const { createServer } = require('../bridge/server')

async function check() {
    const password = randomUUID()
    const client = createClient(Number(process.env.STARUML_API_PORT || 58321))
    const server = createServer(password, createRouter(client))
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    try {
        const address = 'http://127.0.0.1:' + server.address().port
        const headers = { Authorization: 'Bearer ' + password }
        assert.equal((await fetch(address)).status, 401)
        const get = async url => (await fetch(address + url, { headers })).json()
        const status = await get('/api/status')
        assert.ok(status.success, status.error)
        console.log('StarUML', status.data.starumlVersion, 'Controller', status.data.version)
        const lists = status.data.endpoints.filter(e => /^GET\s+\/api\/(\w+\/)?diagrams$/.test(e))
        assert.equal(lists.length, 26)
        for (const endpoint of lists) {
            const url = endpoint.split(/\s+/)[1]
            const result = await get(url)
            assert.ok(result.success && Array.isArray(result.data), url + ': ' + result.error)
        }
        console.log('Passed', lists.length, 'diagram list endpoints')
        const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'controller-live-'))
        try {
            const filename = path.join(dir, 'copy.mdj')
            const result = await (await fetch(address + '/api/project/save', {
                method: 'POST', headers, body: JSON.stringify({ path: filename })
            })).json()
            assert.ok(result.success, result.error)
            const snapshot = JSON.parse(await fs.readFile(filename, 'utf8'))
            assert.equal(snapshot._type, 'Project')
            assert.equal(snapshot._id, await client.execute('JSON.stringify(app.project.getProject()._id)'))
            console.log('Saved and verified a temporary MDJ project')
        } finally {
            await fs.rm(dir, { recursive: true, force: true })
        }
    } finally {
        server.close()
    }
}

check().catch(err => {
    console.error(err.message)
    process.exitCode = 1
})
