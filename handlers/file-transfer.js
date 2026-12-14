// File entries are kept in memory. StarUML 8 scripts have no filesystem access.
function isFileName(name) {
    return !!name && name !== '.' && name !== '..' && !/[\\/\0]/.test(name)
}

function textEntry(relPath, text) {
    return { path: relPath, encoding: 'utf8', content: text }
}

/**
 * Validate a file entry received from the client.
 * Returns an error message, or null if valid.
 */
function checkFileEntry(entry, fieldName) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        return 'Field "' + fieldName + '" is required and must be an object { path, encoding, content }'
    }
    if (typeof entry.path !== 'string' || entry.path === '') {
        return 'Field "' + fieldName + '.path" must be a non-empty string (file name)'
    }
    if (!isFileName(entry.path)) {
        return 'Field "' + fieldName + '.path" must be a plain file name without directories'
    }
    if (entry.encoding !== 'utf8' && entry.encoding !== 'base64') {
        return 'Field "' + fieldName + '.encoding" must be "utf8" or "base64"'
    }
    if (typeof entry.content !== 'string') {
        return 'Field "' + fieldName + '.content" must be a string'
    }
    return null
}

module.exports = { isFileName, textEntry, checkFileEntry }
