const WORKSPACE_KEY = 'aura_workspace_id'

// Anonymous per-browser workspace id — no accounts, persists in localStorage.
export function getWorkspaceId() {
    let id = localStorage.getItem(WORKSPACE_KEY)
    if (!id) {
        id = (crypto.randomUUID
            ? crypto.randomUUID()
            : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''))
        localStorage.setItem(WORKSPACE_KEY, id)
    }
    return id
}
