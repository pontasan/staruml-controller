const http = require('node:http')

// Docker Desktop forwards host.docker.internal to the host's loopback services.
// Keep StarUML's local HTTP authority and use the same token exchange as native clients.
function desktopRequest(url, options) {
    const target = new URL(url)
    if (target.protocol !== 'http:' || target.hostname !== '127.0.0.1') {
        throw new Error('Expected the local StarUML API')
    }
    return new Promise((resolve, reject) => {
        const req = http.request({
            hostname: 'host.docker.internal', port: target.port || 80,
            path: target.pathname, method: options.method, signal: options.signal,
            headers: { ...options.headers, Host: target.host, 'Content-Length': Buffer.byteLength(options.body) }
        }, res => {
            const chunks = []
            res.on('data', chunk => chunks.push(chunk))
            res.on('error', reject)
            res.on('end', () => resolve(new Response(Buffer.concat(chunks), { status: res.statusCode })))
        })
        req.on('error', reject)
        req.end(options.body)
    })
}

module.exports = { desktopRequest }
