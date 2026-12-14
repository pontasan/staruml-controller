const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID } = require('node:crypto')

function validateProject(text) {
    const project = JSON.parse(text)
    if (project?._type !== 'Project' || typeof project._id !== 'string' || !project._id) {
        throw new Error('Expected a StarUML project with a project ID.')
    }
}

// A failed write must leave the previous project intact.
async function saveFile(filename, text, mode) {
    validateProject(text)
    const temp = path.join(path.dirname(filename), '.staruml-' + randomUUID() + '.tmp')
    const file = await fs.open(temp, 'wx', mode ?? 0o600)
    try {
        try {
            await file.writeFile(text, 'utf8')
            await file.sync()
        } finally {
            await file.close()
        }
        await fs.rename(temp, filename)
    } catch (err) {
        await fs.unlink(temp).catch(() => {})
        throw err
    }
}

async function projectFile(action, body, execute) {
    const request = { method: 'POST', path: '/api/project/' + action, body }
    const filename = body.path
    const fail = error => ({ success: false, error, request })
    if (Object.keys(body).some(key => key !== 'path')) return fail('Only "path" is supported.')
    if (typeof filename !== 'string' || !path.isAbsolute(filename) ||
        path.extname(filename).toLowerCase() !== '.mdj' || filename.includes('\0')) {
        return fail('Field "path" must be an absolute .mdj path on the controller machine.')
    }
    try {
        const stat = await fs.lstat(filename).catch(err => {
            if (err.code !== 'ENOENT' || action !== 'save') throw err
        })
        if (stat && !stat.isFile()) return fail('Expected a regular .mdj file.')
        if (action === 'save') {
            const snapshot = await execute('app.repository.writeObject(app.project.getProject())')
            if (typeof snapshot !== 'string') return snapshot
            await saveFile(filename, snapshot, stat?.mode)
            return { success: true, message: 'Project saved to "' + filename + '"', request, data: { path: filename } }
        }

        const text = (await fs.readFile(filename, 'utf8')).replace(/^\uFEFF/, '')
        validateProject(text)
        const loaded = await execute('app.project.loadFromJson(' + JSON.stringify(text) + ').name')
        if (typeof loaded !== 'string') return loaded
        return {
            success: true, message: 'Project opened from "' + filename + '"', request,
            data: { path: filename, projectName: loaded }
        }
    } catch (err) {
        return fail('Failed to ' + action + ' project: ' + err.message)
    }
}

module.exports = { projectFile }
