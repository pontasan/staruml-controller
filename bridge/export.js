const fs = require('node:fs/promises')
const { existsSync } = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { promisify } = require('node:util')
const execFile = promisify(require('node:child_process').execFile)

function findCli() {
    if (process.env.STARUML_CLI) return process.env.STARUML_CLI
    if (process.platform === 'darwin') {
        const v8 = '/Applications/StarUML8.app/Contents/MacOS/StarUML'
        return existsSync(v8) ? v8 : '/Applications/StarUML.app/Contents/MacOS/StarUML'
    }
    if (process.platform === 'win32') return path.join(process.env.ProgramFiles, 'StarUML', 'StarUML.exe')
    return 'staruml'
}

async function readFiles(root, dir = root) {
    const files = []
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
        const filename = path.join(dir, entry.name)
        if (entry.isDirectory()) files.push(...await readFiles(root, filename))
        if (entry.isFile()) {
            const encoding = /\.(html?|css|js|json|svg|txt|xml|md)$/i.test(filename) ? 'utf8' : 'base64'
            files.push({
                path: path.relative(root, filename).split(path.sep).join('/'),
                encoding,
                content: await fs.readFile(filename, encoding)
            })
        }
    }
    return files
}

// StarUML's selector syntax splits on '=' even inside IDs. Give the diagrams
// temporary plain IDs and update references in the private export copy only.
function printableIds(snapshot, files) {
    const ids = new Map(files.map((file, i) => [file.diagramId, 'controller' + i]))
    return JSON.stringify(JSON.parse(snapshot), (key, value) =>
        key === '_id' || key === '$ref' ? ids.get(value) ?? value : value)
}

async function exportFiles(snapshot, data) {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'staruml-export-'))
    const cli = findCli()
    const format = data.format
    const files = data.files || [data.file]
    // A CLI process writes preferences and recent-file history, so isolate it from the GUI.
    const options = {
        cwd: dir, timeout: 60000,
        env: { ...process.env, HOME: dir, APPDATA: dir, XDG_CONFIG_HOME: dir }
    }
    delete options.env.STARUML_PASSWORD
    try {
        if (format === 'html') {
            await fs.writeFile(path.join(dir, 'model.mdj'), snapshot)
            await execFile(cli, ['html', 'model.mdj', '-o', 'docs'], options)
            data.files = await readFiles(path.join(dir, 'docs'))
            if (!data.files.length) throw new Error('No HTML files were produced.')
            data.count = data.files.length
            return
        }
        await fs.writeFile(path.join(dir, 'model.mdj'), printableIds(snapshot, files))
        for (const [index, file] of files.entries()) {
            const output = 'diagram' + index + '.' + format
            const args = format === 'pdf' ? ['pdf', 'model.mdj'] : ['image', 'model.mdj', '-f', format]
            await execFile(cli, [...args, '-s', '@Diagram[_id=controller' + index + ']', '-o', output], options)
            file.encoding = format === 'svg' ? 'utf8' : 'base64'
            file.content = await fs.readFile(path.join(dir, output), file.encoding)
            if (!file.content) throw new Error('No diagram image was produced.')
            delete file.diagramId
        }
    } catch (err) {
        throw new Error('StarUML CLI export failed. Check STARUML_CLI. ' + err.message.split('\n')[0])
    } finally {
        await fs.rm(dir, { recursive: true, force: true })
    }
}

module.exports = { exportFiles }
