const fs = require('node:fs')
const path = require('node:path')

// Link the controller's static, relative CommonJS imports once at startup.
// Only repository source goes into the bundle. QuickJS has no module loader.
function bundle() {
    const modules = new Map()
    function include(filename) {
        if (modules.has(filename)) return modules.get(filename).id
        const entry = { id: modules.size }
        modules.set(filename, entry)
        const source = fs.readFileSync(filename, 'utf8')
        entry.code = filename.endsWith('.json') ? 'module.exports = ' + source :
            source.replace(/\brequire\(['"](\.\/[^'"]+)['"]\)/g, (_, name) => {
                const file = require.resolve(path.resolve(path.dirname(filename), name))
                return 'load(' + include(file) + ')'
            })
        return entry.id
    }
    include(require.resolve('../api-handler'))
    const factories = Array.from(modules.values(), ({ code }) =>
        'function(module, exports) {\n' + code + '\n}')
    return `(() => {
        const factories = [${factories.join(',\n')}]
        const cache = []
        function load(id) {
            if (!cache[id]) {
                const module = { exports: {} }
                cache[id] = module
                factories[id](module, module.exports)
            }
            return cache[id].exports
        }
        return load(0).route
    })()`
}

module.exports = { bundle }
