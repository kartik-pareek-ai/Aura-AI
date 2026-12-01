const WORKSPACE_KEY = 'aura_workspace_id'

// Anonymous per-browser workspace id — no accounts, persists in localStorage.
export function getWorkspaceId() {
    let id = localStorage.getItem(WORKSPACE_KEY)
    if (!id) {
        id = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)
        localStorage.setItem(WORKSPACE_KEY, id)
    }
    return id
}
